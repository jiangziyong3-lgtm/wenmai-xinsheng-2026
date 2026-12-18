// =============================================================
// 只给“山河图上的山”那件活用（任务书 briefs/K_山河图的山.md）：截前后对照图、量帧数。不出声、不弹窗口。
//   node tools/shot-mountains.mjs <mapview.js 文件> <输出文件夹> <标签，比如 前 或 后> [复查图文件夹]
// 环境变量 MAP_DIR 可以另给一份 map/ 文件夹（默认用仓库里的 map/）；改前、改后用同一份，只换 mapview.js，才好对比。
// 做法：把 map/ 和 tools/dev/ 复制到临时文件夹，map/mapview.js 换成给的文件，
// 用无头 Edge（1280×720、像素比 2）以 file:// 打开地图屏开发页 tools/dev/map-dev.html：
//   全览-<标签>.png        ?state=national（开场播完的全览）
//   山河图-小-<标签>.png   全览缩成 390×220
//   居庸关-<标签>.png      ?state=located（定位到居庸关、镜头推近、事件卡开着）
//   开场-0.8秒-<标签>.png、开场-1.2秒-<标签>.png   ?state=intro&at=800 / 1200（开场停在海岸线、河“从西往东画出来”的半路上）
//   台湾菲律宾-<标签>.png  全览上在台湾、菲律宾一带滚轮放大约 2.7 倍（看台湾在、菲律宾被雾盖住）
// 给了复查图文件夹时，再存几张给自己看细节的：全览和居庸关的局部按 1:1 像素裁出来，居庸关推到最大倍率，青藏一带放大 3 倍。
// 最后量帧数（量法和 tools/shot.mjs 一样）：全览上拖动加滚轮缩放 5 秒、再空闲 5 秒。无头模式没有显卡加速，只作对比。
// =============================================================
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser, sleep } from './cdp.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const J = JSON.stringify;
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;
const MAP_IDLE = `(() => { const s = SH.MapScreen.debug.state(); return !!s && !s.anim && !s.moving; })()`;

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
async function drawn(b, n) {
  const f0 = await b.eval('SH.MapScreen.debug.perf().frames');
  await b.waitFor(`SH.MapScreen.debug.perf().frames >= ${f0 + n}`, { timeout: 8000, what: `地图再画 ${n} 帧` });
}
async function open(b, url) {
  await b.goto(url);
  await b.waitFor('window.SH && SH.devReady === true', { timeout: 20000, what: '开发页准备好' });
  await waitSteady(b, `${MAP_IDLE} && ${CSS_IDLE}`, '地图屏的动画播完');
  await drawn(b, 2);
}
// 在空白页里用 canvas 把一张 PNG 的一块（sx, sy, sw, sh）画到 w×h 的新图上
async function crop(b, png, sx, sy, sw, sh, w = sw, h = sh) {
  await b.goto('about:blank');
  const data = await b.eval(`(async () => {
    const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h};
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const im = new Image(); im.src = 'data:image/png;base64,${png.toString('base64')}'; await im.decode();
    g.drawImage(im, ${sx}, ${sy}, ${sw}, ${sh}, 0, 0, ${w}, ${h});
    return c.toDataURL('image/png').slice(22);
  })()`);
  return Buffer.from(data, 'base64');
}
async function wheel(b, x, y, times, dy = -120) {
  for (let i = 0; i < times; i++) { await b.mouse('mouseWheel', x, y, { deltaX: 0, deltaY: dy }); await sleep(60); }
  await waitSteady(b, MAP_IDLE, '滚轮缩放停下来');
  await drawn(b, 2);
}

async function measure(b, url) {
  await open(b, url);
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
  console.log('帧数（无头 Edge、没有显卡加速，只作对比）：');
  console.log(`  拖动加滚轮缩放 5 秒：每秒约 ${f(busy.frames / Math.max(0.001, busy.span / 1000))} 帧（${busy.frames} 帧），两帧之间平均 ${f(busy.avg)} 毫秒、最慢 ${f(busy.max)} 毫秒；`
    + `重画不动的那一层 ${busy.redraws} 次，平均 ${f(busy.redrawAvg)} 毫秒、最慢 ${f(busy.redrawMax)} 毫秒`);
  console.log(`  空闲 5 秒：每秒约 ${f(idle.frames / 5)} 帧，重画不动的那一层 ${idle.redraws} 次`);
}

async function main() {
  const [mv, outArg, tag, reviewArg] = process.argv.slice(2);
  if (!mv || !outArg || !tag) { console.error('用法：node tools/shot-mountains.mjs <mapview.js 文件> <输出文件夹> <标签> [复查图文件夹]'); return 1; }
  const out = resolve(outArg), review = reviewArg ? resolve(reviewArg) : null;
  mkdirSync(out, { recursive: true });
  if (review) mkdirSync(review, { recursive: true });
  const site = mkdtempSync(join(tmpdir(), 'shanheji-mtn-'));
  cpSync(resolve(process.env.MAP_DIR || join(REPO, 'map')), join(site, 'map'), { recursive: true });
  cpSync(join(REPO, 'tools', 'dev'), join(site, 'tools', 'dev'), { recursive: true });
  cpSync(resolve(mv), join(site, 'map', 'mapview.js'));
  const page = pathToFileURL(join(site, 'tools', 'dev', 'map-dev.html')).href;
  let b = null;
  const saved = [];
  const save = (dir, name, buf) => { const f = join(dir, name); writeFileSync(f, buf); saved.push(f); };
  try {
    b = await openBrowser({ width: 1280, height: 720, scale: 2 });
    // 全览
    await open(b, page + '?state=national');
    const st = await b.eval('SH.MapScreen.debug.perf()');
    console.log(`准备数据 ${st.prepMs.toFixed(0)} 毫秒，山 ${st.glyphs} 簇，重画不动的那一层 ${st.staticMs.toFixed(1)} 毫秒`);
    const full = await b.capture();
    const small = await b.capture(0.5);
    // 青藏一带放大 3 倍（复查用）
    let tibet = null;
    if (review) { await wheel(b, 470, 300, 4); tibet = await b.capture(); }
    let problems = b.problems();
    // 台湾和菲律宾那一带推近（看台湾在、菲律宾被雾盖住）
    await open(b, page + '?state=national');
    await wheel(b, 890, 540, 7);
    const taiwan = await b.capture();
    problems = problems.concat(b.problems());
    // 开场停在 0.8、1.2 秒（海岸线、河“从西往东画出来”的半路上）
    const intro = [];
    for (const ms of [800, 1200]) {
      await b.goto(page + '?state=intro&at=' + ms);
      await b.waitFor('window.SH && SH.devReady === true', { timeout: 20000, what: '开发页准备好' });
      await drawn(b, 3);
      await sleep(300);
      intro.push([ms, await b.capture()]);
      problems = problems.concat(b.problems());
    }
    // 居庸关
    await open(b, page + '?state=located');
    const loc = await b.capture();
    let near = null;
    if (review) { await wheel(b, 440, 322, 3); near = await b.capture(); }
    problems = problems.concat(b.problems());
    save(out, `全览-${tag}.png`, full);
    save(out, `居庸关-${tag}.png`, loc);
    save(out, `山河图-小-${tag}.png`, await crop(b, small, 0, 0, 1280, 720, 390, 220));
    for (const [ms, png] of intro) save(out, `开场-${ms / 1000}秒-${tag}.png`, png);
    save(out, `台湾菲律宾-${tag}.png`, taiwan);
    if (review) {
      save(review, `全览-青藏局部-${tag}.png`, await crop(b, full, 600, 380, 1400, 900));
      save(review, `全览-华北局部-${tag}.png`, await crop(b, full, 1500, 300, 900, 900));
      save(review, `居庸关-局部-${tag}.png`, await crop(b, loc, 0, 250, 1700, 1100));
      save(review, `青藏放大-${tag}.png`, tibet);
      save(review, `居庸关最近-${tag}.png`, near);
    }
    await measure(b, page + '?state=national');
    problems = problems.concat(b.problems());
    console.log('截图：\n  ' + saved.join('\n  '));
    if (problems.length) { console.log('控制台错误：\n  ' + problems.join('\n  ')); return 1; }
    return 0;
  } finally {
    if (b) await b.close();
    rmSync(site, { recursive: true, force: true });
  }
}

process.exitCode = await main();
