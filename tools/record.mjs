// =============================================================
// 自动录一段演示录像（不用装任何软件）：按下面的“分镜表”在 Edge 里把游戏从头走一遍
// （外壳 = 当前工作区；关城 = 队友 origin/codex 的真关城，或者 --town 指定的文件夹），
// 用远程调试的 Page.startScreencast 收画面（JPEG，按时间戳记下）；走完以后在同一个 Edge 里另开一个空白页，
// 按真实的时间间隔把画面一帧帧画到 1280×720 的 canvas 上，用 canvas.captureStream(30) + MediaRecorder 录成 WebM，
// 补上视频时长，再从做好的视频里取几帧拼成一张分镜图。仓库里的文件一个都不改；不提交、不 push。
//
//   node tools/record.mjs [--town <关城文件夹>] [--out <文件.webm>] [--window]
//     --town    关城用这个文件夹（里面要有 index.html）；不给就用 git archive origin/codex town 导出到临时文件夹
//     --out     视频存到哪；不给就是 Competition\小样\录像\演示_<北京时间>.webm。分镜图放在旁边：<同名>_分镜.png
//     --window  不用无头模式，改用有窗口的 Edge，窗口放在屏幕外面（无头下关城太卡时用；这台电脑的无头模式用的就是真显卡）
//
// 步骤：① 临时站点：外壳从工作区复制（index.html、map/、packs/），关城见上；tools/serve.mjs 开同源小网站（随机端口）
//      ② 开 Edge（1280×720、不出声），打开首页的同时开始收画面
//      ③ 照 STORYBOARD 一步步走（hold 是这一步做完以后停多久）
//      ④ 画面编成 WebM（VP9，30 帧/秒），补上时长，写成文件
//      ⑤ 从视频里取 STORYBOARD 里带 shot 的那几步，拼成分镜图（3 列）
//      ⑥ 打印总结：视频时长、文件大小、帧数、每秒几帧、每一步用了多久、哪一步没走成、有没有黑屏和长时间没有新画面
// 同时有人在改 map/mapview.js（可能改到一半）：地图屏出错时，临时站点里换成 git HEAD 那一份 mapview.js 再从头来（工作区不动）。
// 用到的关城自己的东西（和 tools/release/realtown.mjs 一样，只读不改）：t、phase、advance()、keys、p、well、bays、attack()、interact()。
// =============================================================
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { readZip } from './release/zip.mjs';
import { launchEdge, sleep } from './record/edge.mjs';
import { fixWebmDuration } from './record/webm.mjs';

// ---------------- 分镜表（从上往下走） ----------------
// do：做什么（见下面的 ACTIONS）；hold：做完以后停多久（秒）；say：这一步是什么（总结里打印）；
// shot：分镜图取这一步的哪一刻（正数 = 这一步开始以后第几秒，负数 = 这一步结束前几秒；不写就不取）。
// 跳时间的地方视频里不加字。改这张表就能出别的版本。
const STORYBOARD = [
  { do: 'prologue', hold: 2, shot: 5, say: '开头那句史书（约 8.5 秒，照常播完、不跳过），山河图开场播完' },
  { do: 'era', era: '明', hold: 1.5, say: '点时间轴上的“明”' },
  { do: 'locate', hold: 2, shot: -0.5, say: '点“定位可玩事件”，等事件卡滑进来' },
  { do: 'enter', hold: 6, walk: 3, shot: -2, say: '点“入关”，等关城露出来；守卒往前走几步' },
  { do: 'clock', to: 899, hold: 4, say: '跳到 14:59，一秒后军令：全城集合' },
  { do: 'defend', to: 1232, hold: 6, shot: -0.5, say: '跳到守城中段（20:32）：打一桶水泼在要攻的墙段上，等云梯落下' },
  { do: 'settle', hold: 4, shot: -0.5, say: '跳到 30:00，等结算页一行行出完' },
  { do: 'back', hold: 2, shot: -0.3, say: '点“回到山河”' },
];

const W = 1280, H = 720, FPS = 30, BITRATE = 4000000;
const ID = 'ming-juyong-1449';
const TOWN = 'town/index.html';   // 关城 iframe 的网址里一定带这一段
const TOWN_WAIT = 90000;          // 关城十几 MB 的脚本，加载、建场景可能要几十秒
const J = JSON.stringify;
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMP = resolve(REPO, '..');
const OUT_DIR = join(COMP, '小样', '录像');
const GIT = 'C:\\Users\\fqk52\\AppData\\Local\\Programs\\Git\\cmd\\git.exe';

const pad2 = n => String(n).padStart(2, '0');
// 文件名里的时间按北京时间（这台电脑的时区不是北京）
const stamp = () => { const d = new Date(Date.now() + 8 * 3600000); return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}-${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}`; };
const mmss = s => `${Math.floor(s / 60)}:${pad2(Math.floor(s % 60))}`;
const mb = n => (n / 1048576).toFixed(1) + ' MB';
const git = (args, encoding = 'utf8') => spawnSync(GIT, args, { cwd: REPO, encoding, windowsHide: true, maxBuffer: 1024 * 1024 * 1024, timeout: 180000 });

function parseArgs(argv) {
  const o = { town: null, out: null, window: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--town') { o.town = argv[++i]; if (!o.town) throw new Error('--town 后面要跟关城文件夹'); }
    else if (argv[i] === '--out') { o.out = argv[++i]; if (!o.out) throw new Error('--out 后面要跟文件名'); }
    else if (argv[i] === '--window') o.window = true;
    else throw new Error('不认识的参数：' + argv[i]);
  }
  return o;
}

// ---------------- ① 临时站点 ----------------
function copyShell(site) {
  cpSync(join(REPO, 'index.html'), join(site, 'index.html'));
  for (const dir of ['map', 'packs']) {
    cpSync(join(REPO, dir), join(site, dir), {
      recursive: true,
      filter: src => { const name = src.slice(src.lastIndexOf('\\') + 1); return !name.startsWith('.') && !name.endsWith('.mjs'); },
    });
  }
}
function headMapview(site) {
  const r = git(['show', 'HEAD:map/mapview.js'], 'buffer');
  if (r.status !== 0 || !r.stdout || !r.stdout.length) throw new Error('git show HEAD:map/mapview.js 没取到');
  writeFileSync(join(site, 'map', 'mapview.js'), r.stdout);
}
function townFromGit(site) {
  const rev = git(['rev-parse', '--verify', '--quiet', 'origin/codex^{commit}']);
  const commit = (rev.stdout || '').trim();
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('本地没有 origin/codex（先 git fetch origin codex）');
  const ar = spawnSync(GIT, ['-c', 'core.autocrlf=false', 'archive', '--format=zip', commit, 'town'],
    { cwd: REPO, windowsHide: true, maxBuffer: 1024 * 1024 * 1024, timeout: 180000 });
  if (ar.status !== 0) throw new Error('git archive 没成功：' + String(ar.stderr || '').slice(0, 300));
  let n = 0;
  for (const e of readZip(ar.stdout)) {
    const f = join(site, ...e.name.split('/'));
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, e.data);
    n++;
  }
  return 'origin/codex = ' + git(['log', '-1', '--format=%h（%ci）%s', commit]).stdout.trim() + `，${n} 个文件`;
}

// 页面上一个真的点得到的元素的正中：字正好是 text（不给就不看字）、不透明、正中点下去是它、两次看位置一样（停稳了）
function pointJs(selector, text) {
  return `(() => {
    const seen = window.__recRects || (window.__recRects = new WeakMap());
    const opaque = e => { for (let x = e; x; x = x.parentElement) { const cs = getComputedStyle(x); if (+cs.opacity < 0.99 || cs.visibility === 'hidden') return false; } return true; };
    for (const e of document.querySelectorAll(${J(selector)})) {
      if (${J(text || '')} && e.textContent.trim() !== ${J(text || '')}) continue;
      if (!e.getClientRects().length || !opaque(e)) continue;
      const r = e.getBoundingClientRect(), key = [r.left, r.top, r.width, r.height].map(v => v.toFixed(1)).join(',');
      const before = seen.get(e);
      seen.set(e, key);
      const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
      if (before === key && hit && (hit === e || e.contains(hit))) return { x, y };
    }
    return null;
  })()`;
}
const MAP_STATE = `(SH.MapScreen && SH.MapScreen.debug && SH.MapScreen.debug.state ? SH.MapScreen.debug.state() : null)`;
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;

// ---------------- 分镜表里每种 do 怎么做 ----------------
// 每个函数做完“动作”就返回（之后由主循环停 hold 秒）；返回的字是给总结看的补充说明。
const ACTIONS = {
  async prologue(pg) {
    const real = await pg.eval('!!SH.MapScreen');
    await pg.waitFor('!(SH.Prologue && SH.Prologue.playing())', { timeout: 30000, what: '开头那一层播完' });
    if (real) await pg.waitFor(`(() => { const s = ${MAP_STATE}; return !!s && s.anim === null; })()`, { timeout: 20000, what: '山河图开场播完' });
    return real ? '' : '（后备地图屏，没有真地图）';
  },
  async era(pg, step) {
    const pt = await pg.waitFor(`SH.MapScreen.debug.eraPoint(${J(step.era)})`, { timeout: 5000, what: '时间轴上的“' + step.era + '”' });
    const span0 = (await pg.eval(MAP_STATE)).span;
    await pg.click(pt.x, pt.y);
    await sleep(300);
    // 时间轴缩放到这个时代：看得见的那一段年数变少、游标在这个时代里、停稳了
    const s = await pg.waitFor(`(() => { const s = ${MAP_STATE}; return s && !s.moving && s.span < ${span0} / 2 && s.era === ${J(step.era)} ? s : null; })()`,
      { timeout: 8000, what: '时间轴缩放到“' + step.era + '”停稳' });
    return `点在 (${Math.round(pt.x)}, ${Math.round(pt.y)})，时间轴从 ${span0} 年缩到 ${s.span} 年`;
  },
  async locate(pg) {
    const pt = await pg.waitFor(pointJs('.shm-locate, button', '定位可玩事件'), { timeout: 8000, what: '“定位可玩事件”按钮' });
    await pg.click(pt.x, pt.y);
    await sleep(300);
    await pg.waitFor(`(() => { const s = ${MAP_STATE}; return s && s.cardOpen && s.anim === null && s.focus === ${J(ID)}; })()`, { timeout: 20000, what: '定位动画播完、事件卡开着' });
    await pg.waitFor(pointJs('button, [role=button], a', '入关'), { timeout: 8000, what: '事件卡上的“入关”停稳' });
  },
  async enter(pg, step, ctx) {
    const pt = await pg.waitFor(pointJs('button, [role=button], a', '入关'), { timeout: 8000, what: '“入关”按钮' });
    const t0 = Date.now();
    ctx.loading = [t0 / 1000, null];
    await pg.click(pt.x, pt.y);
    await pg.waitFor(`document.querySelector('iframe.sh-host__frame')`, { timeout: 5000, what: '出现关城的 iframe' });
    await pg.waitFor(`SH.state() === 'event'`, { timeout: TOWN_WAIT, every: 250, what: '关城露出来（状态 event）' });
    await pg.waitFor(`(() => { let r = false; try { r = typeof advance === 'function' && typeof keys === 'object' && !!renderer; } catch (e) {} return r; })()`,
      { frame: TOWN, timeout: 30000, what: '关城里有 advance、keys、renderer' });
    await pg.waitFor(`!document.querySelector('.sh-curtain')`, { timeout: 5000, what: '幕布撤掉' });
    ctx.loading[1] = Date.now() / 1000;
    ctx.loadSec = (Date.now() - t0) / 1000;
    // 守卒往前走几步：按住 W（用关城自己的 keys），停 1 秒再走，走 walk 秒
    if (step.walk) {
      ctx.after = async () => {
        await sleep(1000);
        await pg.evalIn(TOWN, `keys.add('w'), true`);
        await sleep(step.walk * 1000);
        await pg.evalIn(TOWN, `keys.delete('w'), [Math.round(p.x), Math.round(p.y)]`);
        return 1000 + step.walk * 1000;
      };
    }
    return `从点“入关”到露出来 ${ctx.loadSec.toFixed(1)} 秒`;
  },
  async clock(pg, step) {
    const r = await pg.evalIn(TOWN, `(() => { if (t < ${step.to}) advance(${step.to} - t); return { t: Math.round(t), phase }; })()`);
    return `关城钟 ${mmss(r.t)}，阶段 ${r.phase}`;
  },
  async defend(pg, step) {
    const r = await pg.evalIn(TOWN, `(() => {
      if (t < ${step.to}) advance(${step.to} - t);
      const r = { t: Math.round(t), phase };
      if (phase === 2) {
        Object.assign(p, well); interact();                          // 井边汲水
        Object.assign(p, { x: bays[attack()], y: 390 }); interact();  // 泼在这一波要攻的那段墙上
        r.pours = pours; r.bay = attack() + 1;
      }
      return r;
    })()`);
    if (r.phase !== 2) throw new Error('跳到 ' + step.to + ' 秒以后不在守城阶段（阶段 ' + r.phase + '）');
    return `关城钟 ${mmss(r.t)}，泼在第 ${r.bay} 段墙上（送水 ${r.pours} 次）`;
  },
  async settle(pg) {
    const r = await pg.evalIn(TOWN, `(() => { advance(1800 - t); return { t: Math.round(t), phase, seen: seen.size, pours, saves }; })()`);
    await pg.waitFor(`SH.state() === 'settle'`, { timeout: 15000, what: '结算页出来（状态 settle）' });
    await pg.waitFor(`(() => { const a = document.querySelector('.sh-settle__actions'); if (!a) return false;
      const cs = getComputedStyle(a); return cs.visibility === 'visible' && +cs.opacity > 0.95 && ${CSS_IDLE}; })()`, { timeout: 20000, what: '结算页一行行都出完' });
    return `关城钟 ${mmss(r.t)}：相识 ${r.seen}、送水 ${r.pours}、护墙 ${r.saves}`;
  },
  async back(pg) {
    const pt = await pg.waitFor(pointJs('.sh-settle__back', ''), { timeout: 8000, what: '“回到山河”按钮' });
    await pg.click(pt.x, pt.y);
    await pg.waitFor(`SH.state() === 'map'`, { timeout: 8000, what: '回到地图（状态 map）' });
  },
};

async function main() {
  const started = Date.now();
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); return 1; }
  const out = o.out ? resolve(o.out) : join(OUT_DIR, `演示_${stamp()}.webm`);
  const sheetFile = out.replace(/\.webm$/i, '') + '_分镜.png';
  mkdirSync(dirname(out), { recursive: true });

  const tmp = mkdtempSync(join(tmpdir(), 'shanheji-rec-'));
  const site = join(tmp, 'site'), frameDir = join(tmp, 'frames');
  mkdirSync(site); mkdirSync(frameDir);
  let server = null, edge = null, code = 1;
  const steps = STORYBOARD.map(s => ({ ...s, start: null, end: null, ok: false, note: '' }));
  const ctx = { loading: null, loadSec: null, after: null };
  const frames = [];   // { ts（秒，浏览器的墙上时间）, file }
  let townDesc = '', mapNote = '工作区', enc = null, videoMs = 0, bytes = 0, startTs = 0, endTs = 0, used = [];
  const say = s => console.log(s);
  try {
    // ---- ① 临时站点 ----
    say('录演示录像：外壳来自工作区 ' + REPO);
    copyShell(site);
    const dirty = git(['diff', '--quiet', 'HEAD', '--', 'map/mapview.js']).status === 1;
    if (dirty) mapNote = '工作区（map/mapview.js 有没提交的改动）';
    if (o.town) {
      const from = resolve(o.town);
      if (!existsSync(join(from, 'index.html'))) throw new Error('--town 的文件夹里没有 index.html：' + from);
      cpSync(from, join(site, 'town'), { recursive: true });
      townDesc = '文件夹 ' + from;
    } else townDesc = townFromGit(site);
    say('关城：' + townDesc);
    server = await startServer({ root: site });
    say('同源小网站：' + server.origin + '/（tools/serve.mjs，随机端口；站点是临时复制 ' + site + '）');

    // ---- ② 浏览器 ----
    edge = await launchEdge({ headless: !o.window, width: W, height: H });
    const pg = await edge.page();
    await pg.goto('about:blank');
    say('浏览器：' + (o.window ? '有窗口的 Edge（放在屏幕外）' : '无头 Edge') + '；WebGL：' + await edge.probeGpu(pg));
    pg.on('Page.screencastFrame', p => {
      pg.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});   // 先回执，浏览器才会接着发下一帧
      const file = join(frameDir, String(frames.length).padStart(6, '0') + '.jpg');
      writeFileSync(file, Buffer.from(p.data, 'base64'));
      frames.push({ ts: (p.metadata && p.metadata.timestamp) || Date.now() / 1000, file });
    });

    // 只靠合成器播的动画（开头那句史书一列列淡入）不会让浏览器发新画面：在主页面角上放一个看不见的 1 像素点，
    // 每一帧换一下颜色，逼浏览器每帧都出一张画面（只在这次录像的页面里，用远程调试加的，不是网站的文件；关城 iframe 里不加）
    await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (window.top === window) addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div'); let k = 0;
      d.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;z-index:2147483647;opacity:0.01';
      document.documentElement.appendChild(d);
      const f = () => { k ^= 1; d.style.background = k ? '#010101' : '#020202'; requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });` });
    // 打开首页、同时开始收画面；地图屏出错就换 HEAD 的 mapview.js 再来一次
    for (let attempt = 0; ; attempt++) {
      await pg.send('Page.stopScreencast').catch(() => {});
      pg.clearProblems();
      const loaded = new Promise(ok => { const off = pg.on('Page.loadEventFired', () => { off(); ok(); }); });
      const committed = new Promise(ok => { const off = pg.on('Page.frameNavigated', p => { if (!p.frame.parentId) { off(); ok(); } }); });
      const nav = await pg.send('Page.navigate', { url: server.origin + '/' });
      if (nav.errorText) throw new Error('打不开首页：' + nav.errorText);
      // 从 about:blank 换到网站时浏览器会换一个渲染进程：等新页面提交了再开始收画面，换进程的那一下收不了就隔 50 毫秒再试
      await committed;
      for (let k = 0; ; k++) {
        try { await pg.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: W, maxHeight: H, everyNthFrame: 1 }); break; }
        catch (e) { if (k > 60) throw e; await sleep(50); }
      }
      await loaded;
      await pg.waitFor('window.SH && SH.ready === true', { timeout: 20000, what: 'SH.ready' });
      const bad = await pg.eval(`(() => { const e = document.querySelector('.sh-error'); return !SH.MapScreen ? '没有真地图屏 SH.MapScreen' : e && !e.hidden ? e.textContent : ''; })()`);
      const errs = pg.problems().filter(s => s.startsWith('未捕获的异常'));
      if ((bad || errs.length) && attempt === 0 && dirty) {
        say('  地图屏出错（' + (bad || errs[0]) + '），换成 git HEAD 的 map/mapview.js 再来一遍');
        headMapview(site);
        mapNote = 'git HEAD 的 map/mapview.js（工作区那一份打开出错：' + (bad || errs[0]).slice(0, 120) + '）';
        continue;
      }
      if (bad || errs.length) say('  ! 地图屏有问题：' + (bad || errs.join('；')));
      // 视频从开头那一层出现那一刻算起（它的第一个动画开始的时刻）
      startTs = await pg.eval(`(() => { const a = document.getAnimations()[0]; const at = a && a.startTime != null ? a.startTime : performance.now();
        return (performance.timeOrigin + at) / 1000 - 0.05; })()`);
      break;
    }
    say('外壳：' + mapNote);

    // ---- ③ 照分镜表走 ----
    say('\n== 照分镜表走 ==');
    let townGone = false;
    for (const [i, s] of steps.entries()) {
      s.start = i === 0 ? startTs : Date.now() / 1000;
      const needTown = ['clock', 'defend', 'settle'].includes(s.do);
      try {
        if (needTown && (townGone || !pg.hasFrame(TOWN))) throw new Error('关城没打开，这一步走不了');
        if (s.do === 'back' && await pg.eval('SH.state()') !== 'settle') throw new Error('不在结算页，这一步走不了');
        ctx.after = null;
        s.note = (await ACTIONS[s.do](pg, s, ctx)) || '';
        let held = 0;
        if (ctx.after) held = await ctx.after();
        await sleep(Math.max(0, s.hold * 1000 - held));
        s.ok = true;
      } catch (e) {
        s.note = '没走成：' + e.message.slice(0, 300);
        if (s.do === 'enter') townGone = true;
      }
      s.end = Date.now() / 1000;
      say(`  ${s.ok ? '✓' : '✗'} ${i + 1} ${s.say}：${(s.end - s.start).toFixed(1)} 秒${s.note ? '；' + s.note : ''}`);
    }
    endTs = Date.now() / 1000;
    await sleep(300);
    await pg.send('Page.stopScreencast').catch(() => {});
    await sleep(300);
    const problems = pg.problems();

    // ---- ④ 编成 WebM ----
    say('\n== 编成 WebM（按真实时间重放一遍，要和视频一样长的时间）==');
    used = frames.filter(f => f.ts >= startTs && f.ts <= endTs);
    const before = frames.filter(f => f.ts < startTs).pop();
    if (before) used.unshift({ ...before, ts: startTs });
    if (!used.length) throw new Error('一帧画面都没收到');
    videoMs = Math.round((endTs - startTs) * 1000);
    enc = await edge.page(true);
    await pg.close();   // 游戏那一页关掉，省下显卡和 CPU 给编码
    await enc.send('Page.bringToFront').catch(() => {});
    await enc.eval(readFileSync(join(REPO, 'tools', 'record', 'encoder.js'), 'utf8'));
    const mime = await enc.eval(`__rec.init(${W}, ${H}, ${FPS}, ${BITRATE})`);
    const at = f => Math.max(0, Math.round((f.ts - startTs) * 1000));
    // 画面先全部送进页面（JPEG 原样），再开始按真实时间播：播的时候不再等远程调试送画面
    for (let k = 0; k < used.length; k += 10) {
      const batch = used.slice(k, k + 10).map(f => ({ at: at(f), b64: readFileSync(f.file).toString('base64') }));
      await enc.eval(`__rec.push(${J(batch)})`);
    }
    await enc.eval(`__rec.start(${videoMs})`);
    for (let shown = 0; ;) {
      const el = await enc.eval('__rec.elapsed()');
      if (el >= videoMs) break;
      if (el >= shown) { say(`  ${mmss(el / 1000)} / ${mmss(videoMs / 1000)}`); shown += 15000; }
      await sleep(500);
    }
    const r = await enc.eval('__rec.finish()', 60000);
    const late = r.lag;
    const parts = [];
    for (let off = 0; off < r.bytes; off += 3 * 1048576) parts.push(Buffer.from(await enc.eval(`__rec.read(${off}, ${3 * 1048576})`), 'base64'));
    let webm = Buffer.concat(parts);
    let durNote = '';
    try { webm = fixWebmDuration(webm, videoMs); durNote = '补上了时长'; } catch (e) { durNote = '没补上时长：' + e.message; }
    writeFileSync(out, webm);
    bytes = webm.length;
    say(`  ${mime}，${mb(bytes)}，${durNote}`);

    // ---- ⑤ 分镜图 ----
    const shots = steps.filter(s => s.shot != null && s.ok).map(s => {
      const a = s.start - startTs, b = s.end - startTs, t = s.shot >= 0 ? a + s.shot : b + s.shot;
      return { t: Math.max(0, Math.min(t, videoMs / 1000 - 0.1)), label: '' };
    });
    steps.filter(s => s.shot != null && s.ok).forEach((s, n) => { shots[n].label = `${n + 1} · ${mmss(shots[n].t)}  ${s.say.split('，')[0].split('（')[0]}`; });
    let sheet = null;
    if (shots.length) {
      for (let off = 0; off < webm.length; off += 3 * 1048576) await enc.eval(`__rec.load(${J(webm.subarray(off, off + 3 * 1048576).toString('base64'))})`);
      try {
        sheet = await enc.eval(`__rec.sheet(${J(shots)}, 3)`, 180000);
        writeFileSync(sheetFile, Buffer.from(sheet.png, 'base64'));
      } catch (e) { say('  ! 分镜图没做成：' + e.message); }
    }

    // ---- ⑥ 总结 ----
    const gaps = [];
    for (let k = 1; k < used.length; k++) {
      const g = used[k].ts - used[k - 1].ts;
      if (g > 3) gaps.push({ from: used[k - 1].ts, g });
    }
    if (used.length && endTs - used[used.length - 1].ts > 3) gaps.push({ from: used[used.length - 1].ts, g: endTs - used[used.length - 1].ts });
    const stepAt = ts => steps.find(s => s.start != null && ts >= s.start && ts <= s.end) || steps[steps.length - 1];
    const inLoading = gp => ctx.loading && ctx.loading[1] && gp.from >= ctx.loading[0] - 0.5 && gp.from + gp.g <= ctx.loading[1] + 1.5;
    say('\n================ 总结 ================');
    say(`视频：${out}`);
    say(`  时长 ${mmss(videoMs / 1000)}（${(videoMs / 1000).toFixed(1)} 秒），${mb(bytes)}，${mime}，canvas 30 帧/秒，码率 ${BITRATE / 1e6} Mbps`);
    say(`  录到 ${used.length} 帧画面（浏览器发来的，平均每秒 ${(used.length / (videoMs / 1000)).toFixed(1)} 帧），编码时画上去 ${r.drawn} 帧`);
    say(`  很暗（像黑屏）的画面：${r.dark.length ? r.dark.map(([a, b]) => `${mmss(a / 1000)}–${mmss(b / 1000)}`).join('、') : '没有'}`);
    say(`  超过 3 秒没有新画面：${gaps.length ? gaps.map(gp => `${mmss(gp.from - startTs)} 起 ${gp.g.toFixed(1)} 秒（${stepAt(gp.from).say.split('，')[0]}${inLoading(gp) ? '，关城加载中' : ''}）`).join('；') : '没有'}`);
    if (late > 100) say(`  编码时画面没送及时（最多晚了 ${(late / 1000).toFixed(1)} 秒）`);
    if (sheet) say(`分镜图：${sheetFile}\n  ${shots.map((s, n) => `${s.label}（亮度 ${sheet.light[n]}）`).join('\n  ')}`);
    say('关城：' + townDesc + '；外壳：' + mapNote + '；浏览器：' + (o.window ? '有窗口（屏幕外）' : '无头') + '，' + edge.gpu());
    say('每一步：');
    for (const [i, s] of steps.entries()) {
      const n = s.start != null ? used.filter(f => f.ts >= s.start && f.ts < s.end).length : 0, sec = s.start != null ? s.end - s.start : 0;
      say(`  ${s.ok ? '✓' : '✗'} ${i + 1} ${s.do}（hold ${s.hold} 秒）实际 ${sec ? sec.toFixed(1) : '-'} 秒、${n} 帧（每秒 ${sec ? (n / sec).toFixed(1) : '-'}）：${s.say}${s.note ? '；' + s.note : ''}`);
    }
    const failed = steps.filter(s => !s.ok);
    say(failed.length ? `没走成 ${failed.length} 步：${failed.map(s => s.do).join('、')}` : '分镜表每一步都走成了');
    if (problems.length) say(`页面上的错误 ${problems.length} 条：` + problems.slice(0, 5).join('；'));
    say(`用时 ${((Date.now() - started) / 1000).toFixed(0)} 秒。`);
    code = failed.length || !sheet ? 1 : 0;
  } catch (e) {
    console.error('录像没做完：' + ((e && e.stack) || e));
    code = 1;
  } finally {
    if (edge) await edge.close();
    if (server) await server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
  return code;
}

process.exitCode = await main();
