// =============================================================
// 截图：给主脑和做决定的人看的 9 张图，截完再量一次地图的帧数。不出声、不弹窗口。
//   node tools/shot.mjs <输出文件夹>
// 做法：把 index.html、map/、packs/ 复制到临时文件夹，town/ 用 tools/fixtures/stub-town/（假关城），
// 用本机同源小网站（tools/serve.mjs）打开，无头 Edge，窗口 1280×720、像素比 2。
// 都用真的鼠标点页面上的按钮走过去，每张都等动画（地图的开场、定位、时间轴缩放，和 CSS 动画）播完再截：
//   1-山河图.png   开场播完的全览
//   2-明代.png     点时间轴上的“明”
//   3-居庸关.png   点“定位可玩事件”，定位播完、事件卡开着
//   4-史料.png     点“史料”，竖排一列一列淡入完
//   5-入关.png     点“入关”以后的幕布（假关城用 ?mode=silent，一直打不开，幕布停在那里）
//   6-结算页.png   ?event=…&settle=7,12,4
//   7-未安装.png   把 packs/ming-juyong-1449/ 拿走以后定位过去的事件卡
//   定位连拍.png   定位动画停在 0.4、1.0、1.6、2.2、2.8、3.2 秒（SH.MapScreen.debug.freeze），每张缩成 640×360，横排拼成一张
//   山河图-小.png  第 1 张缩成 390×220（看缩小以后认不认得出山、河、海）
// 拼图和缩小是在同一个无头浏览器的空白页里用 canvas 做的（不装别的东西）。
// 最后量帧数：全览上连续拖动加滚轮缩放 5 秒，再什么都不动 5 秒，打印地图每秒画几帧、两帧之间隔多久、
// 重画“不动的那一层”要多久。无头模式没有显卡加速，这些数只作参考。
// 页面上有控制台错误时，最后列出来、退出码 1。
// =============================================================
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser, sleep } from './cdp.mjs';
import { startServer } from './serve.mjs';
import { manifestJs } from './pack.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ID = 'ming-juyong-1449';
const J = JSON.stringify;
const STRIP_TIMES = [400, 1000, 1600, 2200, 2800, 3200];
const BG = '#0b1518';   // 拼图的底色（深色，和页面的底接近）

// ---------- 临时站点（和 tools/check.mjs 的一样：上线的那几样 + 假关城） ----------
function makeSite() {
  const dir = mkdtempSync(join(tmpdir(), 'shanheji-shot-'));
  const keep = src => !basename(src).startsWith('.');
  cpSync(join(REPO, 'index.html'), join(dir, 'index.html'));
  for (const d of ['map', 'packs']) cpSync(join(REPO, d), join(dir, d), { recursive: true, filter: keep });
  cpSync(join(REPO, 'tools', 'fixtures', 'stub-town'), join(dir, 'town'), { recursive: true, filter: keep });
  return dir;
}
// 临时站点里清单的入口改成 entry（假关城的 ?mode= 这样带进去），重新生成 manifest.js
function setEntry(site, entry) {
  const m = JSON.parse(readFileSync(join(site, 'packs', ID, 'manifest.json'), 'utf8'));
  m.entry = entry;
  writeFileSync(join(site, 'packs', ID, 'manifest.js'), manifestJs(m));
}

// ---------- 等 ----------
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;
const MAP_IDLE = `(() => { const s = SH.MapScreen.debug.state(); return !s.anim && !s.moving; })()`;
const waitReady = b => b.waitFor('window.SH && SH.ready === true', { timeout: 15000, what: 'SH.ready 变成 true' });
// cond 连着三次（隔 120 毫秒）都成立才算：无头浏览器的帧来得不匀，看一次不算数
async function waitSteady(b, cond, what, timeout = 30000) {
  const end = Date.now() + timeout;
  for (let n = 0; n < 3;) {
    if (Date.now() > end) throw new Error(`等了 ${timeout / 1000} 秒：${what}`);
    let ok = false;
    try { ok = !!(await b.eval(cond)); } catch { ok = false; }
    n = ok ? n + 1 : 0;
    await sleep(120);
  }
}
// 地图屏的动画和 CSS 动画都播完；地图再多画两帧（画布上是最后的样子）
async function waitMap(b, extra = 'true', what = '地图屏的动画播完') {
  await waitSteady(b, `${MAP_IDLE} && ${CSS_IDLE} && (${extra})`, what);
  await drawn(b, 2);
}
async function drawn(b, n) {
  const f0 = await b.eval('SH.MapScreen.debug.perf().frames');
  await b.waitFor(`SH.MapScreen.debug.perf().frames >= ${f0 + n}`, { timeout: 5000, what: `地图再画 ${n} 帧` });
}
// 用真的鼠标点页面上的一个按钮：要看得见、正中点下去就是它
async function press(b, selector, what) {
  await b.waitFor(`(() => { const e = document.querySelector(${J(selector)}); if (!e || !e.getClientRects().length) return false;
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === e || e.contains(hit)); })()`, { timeout: 15000, what: `“${what}”点得到` });
  await b.clickAt(selector);
}

// ---------- 拼图、缩小：在空白页里用 canvas 画 ----------
const pngSize = buf => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
async function compose(b, W, H, parts) {
  await b.goto('about:blank');
  const list = parts.map(p => ({ src: p.png.toString('base64'), x: p.x, y: p.y, w: p.w, h: p.h }));
  const data = await b.eval(`(async () => {
    const c = document.createElement('canvas'); c.width = ${W}; c.height = ${H};
    const g = c.getContext('2d');
    g.fillStyle = ${J(BG)}; g.fillRect(0, 0, ${W}, ${H});
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (const p of ${J(list)}) {
      const im = new Image(); im.src = 'data:image/png;base64,' + p.src; await im.decode();
      g.drawImage(im, p.x, p.y, p.w, p.h);
    }
    return c.toDataURL('image/png').slice('data:image/png;base64,'.length);
  })()`);
  return Buffer.from(data, 'base64');
}

// ---------- 量帧数 ----------
async function measure(b, origin) {
  await b.goto(origin + '/');
  await waitReady(b);
  await waitMap(b);
  // 页面里记下地图每画一帧的时刻；地图自己记下每次重画“不动的那一层”花了多久
  const START = `window.__fps = { t: [], stop: false }; (() => { const D = SH.MapScreen.debug; let f = D.perf().frames;
    const loop = now => { const n = D.perf().frames; if (n !== f) { __fps.t.push(now); f = n; } if (!__fps.stop) requestAnimationFrame(loop); };
    requestAnimationFrame(loop); })(); SH.MapScreen.debug.profile(true); true`;
  const READ = `(() => { __fps.stop = true; const t = __fps.t, d = t.slice(1).map((v, i) => v - t[i]);
    const p = SH.MapScreen.debug.profileData(); SH.MapScreen.debug.profile(false);
    return { frames: t.length, span: t.length > 1 ? t[t.length - 1] - t[0] : 0,
      avg: d.length ? d.reduce((a, x) => a + x, 0) / d.length : 0, max: d.length ? Math.max(...d) : 0,
      redraws: p.length, redrawAvg: p.length ? p.reduce((a, x) => a + x, 0) / p.length : 0, redrawMax: p.length ? Math.max(...p) : 0 }; })()`;

  await b.eval(START);
  const cx = 560, cy = 300;
  let x = cx, y = cy;
  await b.mouse('mouseMoved', x, y);
  await b.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < 5000; i++) {
    const a = i * 0.11;
    x = cx + Math.cos(a) * 150; y = cy + Math.sin(a * 1.3) * 90;
    await b.mouse('mouseMoved', x, y, { button: 'left', buttons: 1 });
    if (i % 6 === 3) await b.mouse('mouseWheel', x, y, { deltaX: 0, deltaY: (Math.floor(i / 36) % 2 ? 1 : -1) * 120 });
    await sleep(16);
  }
  await b.mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
  const busy = await b.eval(READ);
  await waitSteady(b, MAP_IDLE, '拖动的惯性停下来');
  await sleep(500);
  await b.eval(START);
  await sleep(5000);
  const idle = await b.eval(READ);
  const f = v => v.toFixed(1);
  console.log('\n帧数（无头 Edge、没有显卡加速，只作参考）：');
  console.log(`  拖动加滚轮缩放 5 秒：地图画了 ${busy.frames} 帧（每秒约 ${f(busy.frames / Math.max(0.001, busy.span / 1000))} 帧），`
    + `两帧之间平均 ${f(busy.avg)} 毫秒、最慢 ${f(busy.max)} 毫秒；`
    + `重画不动的那一层 ${busy.redraws} 次，平均 ${f(busy.redrawAvg)} 毫秒、最慢 ${f(busy.redrawMax)} 毫秒`);
  console.log(`  什么都不动 5 秒：地图画了 ${idle.frames} 帧（每秒约 ${f(idle.frames / 5)} 帧），重画不动的那一层 ${idle.redraws} 次`);
  return { busy, idle };
}

// =============================================================
async function main() {
  const outArg = process.argv[2];
  if (!outArg) { console.error('用法：node tools/shot.mjs <输出文件夹>'); return 1; }
  const out = resolve(outArg);
  mkdirSync(out, { recursive: true });
  const site = makeSite();
  const packDir = join(site, 'packs', ID), away = join(site, '_pack-away');
  let server = null, b = null;
  const problems = [];
  const files = [];
  const keepProblems = (ignore = []) => { for (const p of b.problems()) if (!ignore.some(s => p.includes(s))) problems.push(p); };
  const save = (name, buf) => { const f = join(out, name); writeFileSync(f, buf); files.push(f); };
  try {
    server = await startServer({ root: site });
    b = await openBrowser({ width: 1280, height: 720, scale: 2 });
    const go = async q => { await b.goto(server.origin + '/' + (q ? '?' + q : '')); await waitReady(b); };
    setEntry(site, 'town/index.html');

    // 1 山河图：开场播完
    await go('');
    await waitMap(b, 'true', '开场播完');
    save('1-山河图.png', await b.capture());
    const small = await b.capture(0.5);

    // 2 明代：点时间轴上的“明”
    const p = await b.eval(`SH.MapScreen.debug.eraPoint('明')`);
    if (!p) throw new Error('时间轴上没画出“明”这个字');
    await b.clickAt(p);
    await waitMap(b, `SH.MapScreen.debug.state().span < 1000`, '时间轴放大到明代');
    save('2-明代.png', await b.capture());

    // 3 居庸关：点“定位可玩事件”
    await press(b, '.shm-locate', '定位可玩事件');
    await waitMap(b, `SH.MapScreen.debug.state().cardOpen`, '定位播完、事件卡开着');
    save('3-居庸关.png', await b.capture());

    // 4 史料：点“史料”
    await press(b, '.shm-src-btn', '史料');
    await waitMap(b, `!!document.querySelector('.shm-sources.is-on')`, '史料面板淡入完');
    save('4-史料.png', await b.capture());
    keepProblems();

    // 5 入关：幕布（假关城一直打不开，“关城没有打开”要 60 秒以后才出来）
    setEntry(site, 'town/index.html?mode=silent');
    await go('event=' + ID);
    await waitMap(b, `SH.MapScreen.debug.state().cardOpen`, '定位播完、事件卡开着');
    await b.eval('SH.Host.timeoutMs = 60000; true');
    await press(b, '.shm-enter', '入关');
    await waitSteady(b, `!!document.querySelector('.sh-curtain') && ${CSS_IDLE}`, '幕布淡入完');
    save('5-入关.png', await b.capture());
    keepProblems();

    // 6 结算页
    setEntry(site, 'town/index.html');
    await go(`event=${ID}&settle=7,12,4`);
    await waitSteady(b, `!!document.querySelector('.sh-settle') && ${CSS_IDLE}`, '结算页都淡入完', 20000);
    save('6-结算页.png', await b.capture());
    keepProblems();

    // 7 未安装：把事件包拿走
    renameSync(packDir, away);
    try {
      await go('event=' + ID);
      await waitMap(b, `SH.MapScreen.debug.state().cardOpen`, '定位播完、事件卡开着');
      save('7-未安装.png', await b.capture());
      keepProblems([`/packs/${ID}/`]);   // 包拿走了，加载不到是应该的
    } finally {
      renameSync(away, packDir);
    }

    // 定位连拍：从全览开始，定位动画停在这几个时刻
    await go('');
    await waitMap(b, 'true', '开场播完');
    const frames = [];
    await b.eval(`SH.MapScreen.debug.freeze(${STRIP_TIMES[0]}); SH.MapScreen.locate(${J(ID)}); true`);
    for (const t of STRIP_TIMES) {
      await b.eval(`SH.MapScreen.debug.freeze(${t}); true`);
      await drawn(b, 3);
      frames.push(await b.capture(0.5));
    }
    await b.eval('SH.MapScreen.debug.freeze(null); true');
    keepProblems();

    // 帧数
    await measure(b, server.origin);
    keepProblems();

    // 拼图、缩小
    const FW = 640, FH = 360, GAP = 8;
    save('定位连拍.png', await compose(b, FW * frames.length + GAP * (frames.length - 1), FH,
      frames.map((png, i) => ({ png, x: i * (FW + GAP), y: 0, w: FW, h: FH }))));
    save('山河图-小.png', await compose(b, 390, 220, [{ png: small, x: 0, y: 0, w: 390, h: 220 }]));

    console.log('\n截图：');
    for (const f of files) {
      const s = pngSize(readFileSync(f));
      console.log(`  ${f}（${s.w}×${s.h}）`);
    }
    if (problems.length) { console.log('\n截图时有控制台错误：\n  ' + problems.join('\n  ')); return 1; }
    return 0;
  } finally {
    if (b) await b.close();
    if (server) await server.close();
    rmSync(site, { recursive: true, force: true });
  }
}

process.exitCode = await main();
