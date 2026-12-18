// =============================================================
// 截图：开头那十秒、事件卡上的两个入口，给主脑看。不出声、不弹窗口。
//   node tools/shot-prologue.mjs [输出文件夹]      不给就存到 Competition\小样\开头结尾\
// 做法和 tools/shot.mjs 一样：把 index.html、map/、packs/ 复制到临时文件夹，town/ 用 tools/fixtures/stub-town/（假关城），
// 本机同源小网站，无头 Edge，1280×720、像素比 2。临时站点里把 content.js 的“五分钟版”开关拨成 true（仓库里的不动）。
//   开头连拍.png         开头停在 0.5、2、4、6、7.5、9 秒（SH.Prologue.debug.freeze；过了缩点那一刻山河图的开场也停在对应时刻），
//                        每张缩成 640×360，横排拼成一张
//   开头_字全出来.png    竖排那一句和出处都出来了、还没缩的时候（5 秒）
//   事件卡_两个入口.png  ?event=…，定位播完、事件卡开着：“入关”“五分钟版”“史料”
// 拼图在同一个无头浏览器的空白页里用 canvas 做（不装别的东西）。页面上有控制台错误时，最后列出来、退出码 1。
// =============================================================
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser, sleep } from './cdp.mjs';
import { startServer } from './serve.mjs';
import { manifestJs } from './pack.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ID = 'ming-juyong-1449';
const TIMES = [500, 2000, 4000, 6000, 7500, 9000];   // 连拍的几个时刻（毫秒）
const ALL_IN = 5000;                                 // “字全出来”那一张
const BG = '#0b1518';                                // 拼图的底色（和 tools/shot.mjs 一样）
const J = JSON.stringify;

function makeSite() {
  const dir = mkdtempSync(join(tmpdir(), 'shanheji-shotp-'));
  const keep = src => !basename(src).startsWith('.');
  cpSync(join(REPO, 'index.html'), join(dir, 'index.html'));
  for (const d of ['map', 'packs']) cpSync(join(REPO, d), join(dir, d), { recursive: true, filter: keep });
  cpSync(join(REPO, 'tools', 'fixtures', 'stub-town'), join(dir, 'town'), { recursive: true, filter: keep });
  const m = JSON.parse(readFileSync(join(dir, 'packs', ID, 'manifest.json'), 'utf8'));
  m.entry = 'town/index.html';
  writeFileSync(join(dir, 'packs', ID, 'manifest.js'), manifestJs(m));
  const f = join(dir, 'packs', ID, 'content.js'), s = readFileSync(f, 'utf8');
  const re = /(label: '五分钟版'[^}]*ready: )false/;
  if (!re.test(s)) throw new Error('content.js 里找不到“五分钟版”的 ready: false');
  writeFileSync(f, s.replace(re, '$1true'));
  return dir;
}

const waitReady = b => b.waitFor('window.SH && SH.ready === true', { timeout: 15000, what: 'SH.ready 变成 true' });
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;
const MAP_IDLE = `(() => { const s = SH.MapScreen.debug.state(); return !s.anim && !s.moving; })()`;
// 页面再画 n 帧
const frames = (b, n) => b.eval(`new Promise(r => { let k = 0; const f = () => (++k >= ${n} ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
// 地图再画 n 帧（地图屏已经出来时）
async function mapDrawn(b, n) {
  const f0 = await b.eval('SH.MapScreen.debug.perf().frames');
  await b.waitFor(`SH.MapScreen.debug.perf().frames >= ${f0 + n}`, { timeout: 10000, what: `地图再画 ${n} 帧` });
}
// cond 连着三次（隔 120 毫秒）都成立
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

async function main() {
  const out = resolve(process.argv[2] || join(REPO, '..', '小样', '开头结尾'));
  mkdirSync(out, { recursive: true });
  const site = makeSite();
  let server = null, b = null;
  const files = [], problems = [];
  const save = (name, buf) => { const f = join(out, name); writeFileSync(f, buf); files.push(f); };
  try {
    server = await startServer({ root: site });
    b = await openBrowser({ width: 1280, height: 720, scale: 2 });

    // 开头：打开就停住，再一个时刻一个时刻往后拨
    await b.goto(server.origin + '/');
    await waitReady(b);
    if (!await b.eval('SH.Prologue.debug.freeze(0)')) throw new Error('开头那一层没有出现');
    const strip = [];
    for (const t of [...TIMES.filter(x => x < ALL_IN), ALL_IN, ...TIMES.filter(x => x > ALL_IN)]) {
      await b.eval(`SH.Prologue.debug.freeze(${t})`);
      await frames(b, 3);
      if (t >= (await b.eval('SH.Prologue.debug.times().mapAt'))) await mapDrawn(b, 3);
      if (t === ALL_IN) save('开头_字全出来.png', await b.capture());
      if (TIMES.includes(t)) strip.push(await b.capture(0.5));
    }
    problems.push(...b.problems());

    // 事件卡：两个入口
    await b.goto(server.origin + '/?event=' + ID);
    await waitReady(b);
    await waitSteady(b, `${MAP_IDLE} && ${CSS_IDLE} && SH.MapScreen.debug.state().cardOpen`, '定位播完、事件卡开着');
    await mapDrawn(b, 2);
    save('事件卡_两个入口.png', await b.capture());
    problems.push(...b.problems());

    const FW = 640, FH = 360, GAP = 8;
    save('开头连拍.png', await compose(b, FW * strip.length + GAP * (strip.length - 1), FH,
      strip.map((png, i) => ({ png, x: i * (FW + GAP), y: 0, w: FW, h: FH }))));
    console.log('截图（开头连拍是 ' + TIMES.map(t => t / 1000).join('、') + ' 秒）：');
    for (const f of files) console.log('  ' + f);
    if (problems.length) { console.log('\n截图时有控制台错误：\n  ' + [...new Set(problems)].join('\n  ')); return 1; }
    return 0;
  } finally {
    if (b) await b.close();
    if (server) await server.close();
    rmSync(site, { recursive: true, force: true });
  }
}

process.exitCode = await main();
