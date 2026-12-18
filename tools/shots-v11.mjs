// V1.1 检查截图（只截图，不改仓库）：根目录 index.html → 开头 → 山河图定位居庸关 → 点“五分钟版”进关城，按玩家的路截：
//   单张：出生 1 秒、2 秒；远看整座南关（门外两个距离）；结算页。
//   连拍：起步、停步、原地转 180°、走着转 90°、穿过南关门洞（进洞、出洞各一组）、走近一个人到对话框弹出。
// 连拍用浏览器 screencast 连续收 640×360 的画面，按时间挑每 0.1 秒最近的一格，拼两张横排图：每格 320×180（png）、每格 640×360（jpg）。
// 格上标的是离这一组开头的秒数和按键。
// 用法：node v11shots.mjs <网站根目录> <old|new>
//   根目录是某次提交的快照（git archive 出来的 index.html map packs town）；new 只截和城门有关的几张，文件名带“新尺寸”。
//   存进 Competition\小样\V1.1检查\，记录写在本目录 v11shots-log-<old|new>.txt。本机小网站（随机端口，避开 3600、3700）和无头 Edge 自己开、自己关。
import { openBrowser, sleep } from 'file:///C:/Users/fqk52/Desktop/Competition/wenmai-xinsheng-2026/tools/cdp.mjs';
import { startServer } from 'file:///C:/Users/fqk52/Desktop/Competition/wenmai-xinsheng-2026/tools/serve.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [ROOT, MODE = 'old'] = process.argv.slice(2);
if (!ROOT) throw new Error('要给网站根目录');
const FULL = MODE !== 'new', TAG = FULL ? '' : '_新尺寸';
const OUT = 'C:\\Users\\fqk52\\Desktop\\Competition\\小样\\V1.1检查';
const TOWN = 'town/index.html', J = JSON.stringify;
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;
const MAP_IDLE = `(() => { const s = SH.MapScreen.debug.state(); return !!s && !s.anim && !s.moving; })()`;
mkdirSync(OUT, { recursive: true });
const notes = []; const note = s => { console.log(s); notes.push(s); };
const until = async t => { const d = t - Date.now(); if (d > 0) await sleep(d); };
async function waitSteady(b, cond, what, timeout = 30000) {
  const end = Date.now() + timeout;
  for (let n = 0; n < 3;) {
    if (Date.now() > end) throw new Error(`等了 ${timeout / 1000} 秒：${what}`);
    let ok = false; try { ok = !!(await b.eval(cond)); } catch { ok = false; }
    n = ok ? n + 1 : 0; await sleep(120);
  }
}

// 第二条远程调试连接，只用来收 screencast 画面（cdp.mjs 不改，从它的临时用户目录里读端口）
async function recorder(profile) {
  const [port, path] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0; const wait = new Map(); let frames = [], sid = null, on = false;
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const n = ++id; wait.set(n, { res, rej }); ws.send(J(sessionId ? { id: n, method, params, sessionId } : { id: n, method, params }));
  });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id) { const w = wait.get(m.id); if (w) { wait.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } return; }
    if (m.method === 'Page.screencastFrame' && m.sessionId === sid) {
      if (on) frames.push({ data: m.params.data, ts: m.params.metadata.timestamp * 1000 });
      send('Page.screencastFrameAck', { sessionId: m.params.sessionId }, sid).catch(() => {});
    }
  };
  const { targetInfos } = await send('Target.getTargets');
  const t = targetInfos.find(x => x.type === 'page');
  sid = (await send('Target.attachToTarget', { targetId: t.targetId, flatten: true })).sessionId;
  await send('Page.enable', {}, sid);
  await send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 640, maxHeight: 360, everyNthFrame: 1 }, sid);
  return {
    start() { frames = []; on = true; },
    stop() { on = false; return frames; },
    async close() { try { await send('Page.stopScreencast', {}, sid); } catch { /* 已经关了 */ } ws.close(); },
  };
}
// 从 t0 起每 every 毫秒挑一格：时间最近的那一帧；marks 的 at 是离 t0 的毫秒数
function pick(list, t0, n, every, marks = []) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const want = t0 + i * every;
    let best = null; for (const f of list) if (!best || Math.abs(f.ts - want) < Math.abs(best.ts - want)) best = f;
    if (!best) break;
    const at = best.ts - t0;
    const mk = marks.filter(m => m.at >= i * every - every / 2 && m.at < i * every + every / 2).map(m => m.text).join(' ');
    out.push({ data: best.data, label: (at / 1000).toFixed(2) + 's' + (mk ? ' ' + mk : ''), off: Math.round(best.ts - want) });
  }
  return out;
}

const server = await startServer({ root: ROOT });
const b = await openBrowser({ width: 1280, height: 720, scale: 1 });
note(`本机小网站 ${server.origin}，根目录 ${ROOT}，${FULL ? '全套' : '只截城门几张（新尺寸）'}`);
let rec = null, G = null;
const strips = [];
const tw = e => b.evalIn(TOWN, e);
const ST = `JSON.stringify({t:Math.round(t),phase,x:Math.round(p.x),z:Math.round(p.y),yaw:+yaw.toFixed(2),pitch:+pitch.toFixed(2),face:+gait.face.toFixed(2),v:Math.round(gait.actual),intro:+(+camRig.intro).toFixed(2),talk:+camRig.talk.toFixed(2),r:Math.round(camRig.radius),box:!box.hidden})`;
const st = async (tag = '') => { const s = await tw(ST); note('    ' + tag + ' ' + s); return JSON.parse(s); };
const down = k => tw(`dispatchEvent(new KeyboardEvent('keydown',{key:${J(k)}}));1`);
const up = k => tw(`dispatchEvent(new KeyboardEvent('keyup',{key:${J(k)}}));1`);
const shot = async name => { writeFileSync(join(OUT, name), await b.capture()); note('  存了 ' + name); };
async function step(name, fn) { note('== ' + name); try { await fn(); } catch (e) { note('  !! 没成：' + e.message); } }
function keep(file, title, list, t0, n, marks) {
  const fr = pick(list, t0, n, 100, marks);
  strips.push({ file, frames: fr });
  note(`  ${title}：收到 ${list.length} 帧，挑 ${fr.length} 格；离整 0.1 秒差（毫秒）${fr.map(f => f.off).join(',')}；${fr.map(f => f.label).join(' | ')}`);
}
async function compose(frames, W, H, jpg) {
  const GAP = 4, n = frames.length, FS = Math.round(H / 13.8);
  const list = frames.map((f, i) => ({ src: f.data, x: i * (W + GAP), label: f.label }));
  const data = await b.eval(`(async () => {
    const c = document.createElement('canvas'); c.width = ${n * W + (n - 1) * GAP}; c.height = ${H};
    const g = c.getContext('2d'); g.fillStyle = '#0b1518'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (const p of ${J(list)}) {
      const im = new Image(); im.src = 'data:image/jpeg;base64,' + p.src; await im.decode();
      g.drawImage(im, p.x, 0, ${W}, ${H});
      g.font = '${FS}px sans-serif'; const w = g.measureText(p.label).width + 8;
      g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(p.x, 0, w, ${FS + 5}); g.fillStyle = '#fff'; g.fillText(p.label, p.x + 4, ${FS});
    }
    return ${jpg ? `c.toDataURL('image/jpeg', .9).slice(23)` : `c.toDataURL('image/png').slice(22)`};
  })()`);
  return Buffer.from(data, 'base64');
}

try {
  // ---- 进关城：开头 → 山河图定位 → 点“五分钟版”；露出来（幕布开始收）以后 1 秒、2 秒 ----
  await step('进关城、出生 1 秒 2 秒', async () => {
    await b.goto(server.origin + '/');
    await b.waitFor('window.SH && SH.ready === true', { timeout: 20000 });
    try { await b.waitFor('!SH.Prologue.playing()', { timeout: 15000 }); }
    catch { note('  开头 15 秒没收，点一下跳过'); await b.clickAt({ x: 640, y: 360 }); }
    await waitSteady(b, `SH.state() === 'map' && ${MAP_IDLE} && ${CSS_IDLE}`, '地图开场播完');
    await b.clickAt('.shm-locate');
    await waitSteady(b, `${MAP_IDLE} && ${CSS_IDLE} && SH.MapScreen.debug.state().cardOpen`, '定位播完、事件卡开着');
    note('  卡上的入口：' + J(await b.eval(`[...document.querySelectorAll('.shm-enter')].map(e => e.textContent.trim())`)));
    const pt = await b.eval(`(() => { const el = [...document.querySelectorAll('.shm-enter')].find(e => e.textContent.trim() === '五分钟版');
      if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!pt) throw new Error('卡上没有“五分钟版”');
    const tClick = Date.now(); await b.clickAt(pt);
    await b.waitFor(`SH.Host.status().phase === 'running'`, { timeout: 90000, every: 25, what: '关城露出来' });
    const tReveal = Date.now();
    note(`  点了以后 ${((tReveal - tClick) / 1000).toFixed(1)} 秒幕布开始收；关城网址 ${b.frameUrl(TOWN)}`);
    await st('幕布开始收那一刻');
    for (const [ms, name] of [[1000, `01_出生1秒${TAG}.png`], [2000, `02_出生2秒${TAG}.png`]]) {
      await until(tReveal + ms); await shot(name); await st(`幕布开始收以后 ${ms / 1000} 秒`);
      note('    幕布还在吗：' + await b.eval(`!!document.querySelector('.sh-curtain')`));
    }
    await b.waitFor('camRig.intro >= 4.4', { timeout: 10000, frame: TOWN });
    await sleep(300);
    rec = await recorder(b.profile);
    await sleep(500);
  });
  if (!rec) throw new Error('没进成关城，后面不截了');

  if (FULL) {
    await step('连拍 1 起步（站着按住 W 1.2 秒）', async () => {
      await st('起步前');
      rec.start(); await sleep(150);
      const t0 = Date.now(); await down('w');
      await until(t0 + 1300); await up('w');
      keep('连拍_1_起步_站着按住W_1.2秒', '起步', rec.stop(), t0, 13, [{ at: 0, text: 'W按下' }]);
      await st('起步完'); await sleep(1300);
    });
    await step('连拍 2 停步（跑着松开 W 后 1 秒）', async () => {
      await down('shift'); await down('w'); await sleep(1500); await st('跑了 1.5 秒');
      rec.start(); await sleep(150);
      const t0 = Date.now(); await up('w');
      await until(t0 + 1100);
      keep('连拍_2_停步_跑着松开W后1秒', '停步', rec.stop(), t0, 11, [{ at: 0, text: 'W松开' }]);
      await up('shift'); await st('停步完'); await sleep(800);
    });
    await step('连拍 3 原地转 180°（站着按住 S 1 秒）', async () => {
      await st('转身前');
      rec.start(); await sleep(150);
      const t0 = Date.now(); await down('s');
      await until(t0 + 1050); await up('s');
      keep('连拍_3_原地转180度_站着按住S_1秒', '转 180°', rec.stop(), t0, 11, [{ at: 0, text: 'S按下' }]);
      await st('转身完'); await sleep(900);
    });
    await step('连拍 4 走着转 90°（按住 W 走稳，再换成按住 D，1 秒）', async () => {
      await down('w'); await sleep(1450);
      rec.start(); await sleep(150); await st('按住 W 走了 1.6 秒');
      const t0 = Date.now(); await up('w'); await down('d');
      await until(t0 + 1050); await up('d');
      keep('连拍_4_走着转90度_W走着换按D_1秒', '走着转 90°', rec.stop(), t0, 11, [{ at: 0, text: 'W松开 D按下' }]);
      await st('转完'); await sleep(900);
    });
  }
  await step('连拍 5 穿过南关门洞（跑过去，进洞、出洞各 2 秒）', async () => {
    G = JSON.parse(await tw('JSON.stringify({x:YONG_GATE.x,z:YONG_GATE.z,depth:YONG_GATE.depth,width:YONG_GATE.width,facing:YONG_GATE.facing,height:YONG_GATE.height,M:YONG_GATE.M})'));
    note('  南关：' + J(G));
    const z0 = G.z - G.depth / 2, z1 = G.z + G.depth / 2;
    await tw(`p.x=${G.x};p.y=${z0 - 330};yaw=${G.facing};pitch=-.028;gait.face=Math.PI-yaw;gait.speed=gait.actual=gait.rate=0;1`);
    await sleep(1500); await st('挪到门洞口前 330 单位（约 9 米）、正对门洞');
    rec.start(); await sleep(150);
    const tRun = Date.now(); await down('shift'); await down('w');
    let tIn = null, tOut = null, last = { z: -1e9, at: Date.now() }, minR = 999;
    while (Date.now() < tRun + 15000) {
      const s = JSON.parse(await tw(`JSON.stringify({x:Math.round(p.x),z:Math.round(p.y),v:Math.round(gait.actual),r:Math.round(camRig.radius)})`));
      const at = Date.now();
      if (s.z >= z0 && s.z <= z1) minR = Math.min(minR, s.r);
      if (tIn === null && s.z >= z0) { tIn = at; note('    进门洞 ' + J(s)); }
      if (tOut === null && s.z >= z1) { tOut = at; note('    出门洞 ' + J(s)); }
      if (s.z > last.z + 2) last = { z: s.z, at }; else if (at - last.at > 1500) { note('    卡住了 ' + J(s)); break; }
      if (tOut !== null && at - tOut > 800) break;
      await sleep(25);
    }
    await up('w'); await up('shift'); await sleep(300);
    const list = rec.stop();
    if (tIn === null) throw new Error('没跑进门洞');
    note(`    从起跑到进洞 ${((tIn - tRun) / 1000).toFixed(2)} 秒；洞里 ${tOut ? ((tOut - tIn) / 1000).toFixed(2) + ' 秒' : '没跑出来'}；洞里镜头臂最短 ${minR} 单位`);
    const marks = t0 => [{ at: tIn - t0, text: '进洞' }].concat(tOut ? [{ at: tOut - t0, text: '出洞' }] : []);
    keep(`连拍_5_穿过南关门洞_进洞前0.5秒起2秒${TAG}`, '进门洞', list, tIn - 500, 21, marks(tIn - 500));
    if (tOut) keep(`连拍_5b_穿过南关门洞_出洞前1.5秒起2秒${TAG}`, '出门洞', list, tOut - 1500, 21, marks(tOut - 1500));
    await st('跑出门洞停下');
  });
  await step('远看整座南关（门外，主人公面朝城门、背对镜头）', async () => {
    if (!G) throw new Error('没拿到南关位置');
    for (const [i, out] of [[3, 1800], [4, 3200]]) {
      await tw(`p.x=${G.x};p.y=${G.z + G.depth / 2 + out};yaw=0;pitch=-.1;gait.face=Math.PI;gait.speed=gait.actual=gait.rate=0;1`);
      await sleep(1400);
      const m = Math.round(await tw(`Math.hypot(p.x-(${G.x}),p.y-(${G.z}))/${G.M}`));   // 按挪过去以后的真位置算（地图南边界会把人卡在 z=15500）
      await shot(`0${i}_远看整座南关_离城门中心约${m}米${TAG}.png`); await st(`离南关中心约 ${m} 米`);
    }
  });
  if (FULL) {
    await step('连拍 6 走近一个人停下、对话框弹出、镜头转过去（2 秒）', async () => {
      const NPC = 0, DIST = `Math.round(Math.hypot(p.x-people[${NPC}].x,p.y-people[${NPC}].y))`;
      note('  搭话对象：' + await tw(`people[${NPC}].name+' @ '+Math.round(people[${NPC}].x)+','+Math.round(people[${NPC}].y)`) + '（先把主人公挪到他东边 230 单位、面朝他，再按住 W 走过去，离他约 105 单位时松开）');
      await tw(`p.x=people[${NPC}].x+230;p.y=people[${NPC}].y;yaw=-Math.PI/2;pitch=-.028;gait.face=-Math.PI/2;gait.speed=gait.actual=gait.rate=0;1`);
      await sleep(1300); await st('挪到起点');
      rec.start(); await down('w');
      await b.waitFor(`${DIST} <= 150`, { timeout: 6000, frame: TOWN, every: 15 });
      const t0 = Date.now(), marks = [];
      let released = false, popped = false, relD = null;
      while (Date.now() < t0 + 2150) {
        const [d, open] = JSON.parse(await tw(`JSON.stringify([${DIST},!box.hidden])`));
        if (!released && d <= 105) { await up('w'); released = true; relD = d; marks.push({ at: Date.now() - t0, text: 'W松开' }); }
        if (open && !popped) { popped = true; marks.push({ at: Date.now() - t0, text: '框出' }); }
        await sleep(15);
      }
      if (!released) await up('w');
      keep('连拍_6_走近一个人停下到对话框弹出_2秒', '走近搭话', rec.stop(), t0, 21, marks);
      note(`    松开 W 时离他 ${relD} 单位；标记 ${J(marks)}`);
      await st('搭话连拍完');
    });
    await step('结算页（用 advance 拨到结束）', async () => {
      const ph = await tw('advance(1800);phase');
      note('  advance(1800) 以后 phase=' + ph);
      await waitSteady(b, `!!document.querySelector('.sh-settle__actions') && ${CSS_IDLE}`, '结算页都淡入完', 30000);
      await shot('05_结算页.png');
    });
  }
  const probs = b.problems(), fails = b.failedLoads().filter(f => !/favicon/.test(f.url));
  if (probs.length) note('控制台错误：\n  ' + [...new Set(probs)].slice(0, 10).join('\n  '));
  if (fails.length) note('加载失败：' + J(fails.slice(0, 10)));
  if (rec) { await rec.close(); rec = null; }
  await step('拼连拍', async () => {
    await b.goto('about:blank');
    for (const s of strips) {
      writeFileSync(join(OUT, s.file + '_每格320.png'), await compose(s.frames, 320, 180, false));
      writeFileSync(join(OUT, s.file + '_每格640.jpg'), await compose(s.frames, 640, 360, true));
      note('  存了 ' + s.file + '（320 png、640 jpg）');
    }
  });
} finally {
  if (rec) await rec.close();
  await b.close();
  await server.close();
  writeFileSync(new URL(`./v11shots-log-${MODE}.txt`, import.meta.url), notes.join('\n'));
}
