// =============================================================
// 打包用的小检查，只给 tools/release.mjs 用：在一个已经合好的完整包文件夹上，用真的关城从头走到尾。
// （tools/check.mjs 只能把仓库工作区里的外壳复制到临时文件夹再测，不能对着一个现成的文件夹测，
//   也不走“真关城 → 结算 → 回到山河”和截图，所以另写了这一个。check.mjs、cdp.mjs、serve.mjs 都只用不改。）
//
//   import { checkFolder } from './release/realtown.mjs';
//   const r = await checkFolder(文件夹, { mode: 'file' | 'http', title: '……', shots: { enter, settle } 或 null });
//   r = { pass, fail, items: [{ ok, label }], bytes }   bytes：页面实际加载了哪些文件（见 loadedFiles）
//
// 走的步骤（每一步打印 ✓/✗；一步不过，依赖它的后面几步就不做了）：
//   打开 index.html（mode=file 是双击打开的 file://；mode=http 是 tools/serve.mjs 开的同源小网站，随机端口）
//   → 山河图出来（SH.ready）→ 点“定位可玩事件”→ 事件卡滑进来 → 点“入关”→ 真关城的 iframe 加载出来，
//   WebGL 真的画出了东西（读回几个像素，不是一片同色）→（shots 给了就截“进城”图）
//   → 在关城里和两个人说话、打一桶水泼在要攻的墙段上（用关城自己的 request / interact）
//   → 用关城自己的 advance() 把钟拨到 30:00 → 父页收到 finishEvent、显示结算页、三个数和关城里的一样
//   →（截“结算”图）→ 点“回到山河”回到地图；从头到尾外壳和关城都没有控制台错误、没有加载失败的文件。
// =============================================================
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser, sleep } from '../cdp.mjs';
import { startServer } from '../serve.mjs';

const ID = 'ming-juyong-1449';
const TOWN = 'town/index.html';   // 关城 iframe 的网址里一定带这一段
const J = JSON.stringify;
const CARD_WAIT = 20000;          // 地图的定位动画在无头浏览器里会拖到 5–8 秒
const TOWN_WAIT = 90000;          // 关城十几 MB 的脚本，加载、建场景可能要几十秒
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;

// 找一个真的点得到的、字正好是 text 的按钮（和 tools/check.mjs 的 markJs 同一个办法：不透明、正中点下去是它、位置停稳了）
function markJs(text) {
  return `(() => {
    for (const e of document.querySelectorAll('[data-check-click]')) e.removeAttribute('data-check-click');
    const want = ${J(text)};
    const seen = window.__checkRects || (window.__checkRects = new WeakMap());
    const opaque = e => { for (let x = e; x; x = x.parentElement) { const cs = getComputedStyle(x); if (+cs.opacity < 0.99 || cs.visibility === 'hidden') return false; } return true; };
    const ready = e => {
      if (!e.getClientRects().length || !opaque(e)) return false;
      const r = e.getBoundingClientRect(), key = [r.left, r.top, r.width, r.height].map(v => v.toFixed(1)).join(',');
      const before = seen.get(e);
      seen.set(e, key);
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return before === key && !!hit && (hit === e || e.contains(hit));
    };
    let found = [...document.querySelectorAll('button, [role=button], a')].filter(e => e.textContent.trim() === want && ready(e));
    if (!found.length) found = [...document.querySelectorAll('body *')].filter(e => !e.children.length && e.textContent.trim() === want && ready(e));
    const e = found[0];
    if (!e) return null;
    e.setAttribute('data-check-click', '1');
    return e.tagName.toLowerCase();
  })()`;
}

// 页面上的网址 → 包里的相对路径（不是包里的文件就返回 null）
function pathOf(url, dir, origin) {
  try {
    const clean = String(url).split(/[?#]/)[0];
    if (clean.startsWith('file:')) {
      const rel = relative(dir, fileURLToPath(clean));
      return rel && !rel.startsWith('..') ? rel.split(sep).join('/') : null;
    }
    if (origin && clean.startsWith(origin + '/')) {
      const rel = decodeURIComponent(clean.slice(origin.length + 1));
      return rel === '' ? 'index.html' : rel;
    }
  } catch { /* 不是包里的 */ }
  return null;
}

// 页面（主页面或关城 iframe）实际加载过的文件网址：导航本身 + 所有资源
const ENTRIES_JS = `[...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].map(e => e.name)`;

// 这一次实际加载了哪些包里的文件：{ shell: [{ path, bytes }], town: [...] }，大小按磁盘上的文件算；town/ 下的算关城的。
// 只在同源小网站上量（file:// 下浏览器的资源计时里没有子资源，量不出来）。
function loadedFiles(dir, origin, urls) {
  const out = new Map();
  for (const u of urls) {
    const p = pathOf(u, dir, origin);
    if (!p || out.has(p)) continue;
    const f = join(dir, ...p.split('/'));
    if (existsSync(f) && statSync(f).isFile()) out.set(p, statSync(f).size);
  }
  const all = [...out].map(([path, bytes]) => ({ path, bytes }));
  const shell = all.filter(f => !f.path.startsWith('town/')), town = all.filter(f => f.path.startsWith('town/'));
  // 关城的大贴图：脚本里直接写着 data:image/…;base64 的那几个文件
  for (const f of town) {
    if (!f.path.endsWith('.js') || f.bytes < 100000) continue;
    const head = readFileSync(join(dir, ...f.path.split('/'))).subarray(0, 4096).toString('latin1');
    if (/data:image\/[a-z+]+;base64,/i.test(head)) f.texture = true;
  }
  return { shell, town };
}

export async function checkFolder(dir, { mode, title, shots = null }) {
  const items = [];
  const check = (ok, label, detail) => {
    items.push({ ok: !!ok, label });
    let line = `  ${ok ? '✓' : '✗'} ${label}`;
    if (!ok && detail !== undefined) {
      const d = typeof detail === 'string' ? detail : J(detail);
      line += '\n      ' + (d.length > 1500 ? d.slice(0, 1500) + '……' : d).replace(/\n/g, '\n      ');
    }
    console.log(line);
    return !!ok;
  };
  const info = s => console.log('      ' + s);
  console.log('\n' + title);

  let server = null, b = null, bytes = null;
  try {
    if (mode === 'http') server = await startServer({ root: dir });
    const origin = server ? server.origin : null;
    const url = q => (server ? origin + '/' : pathToFileURL(join(dir, 'index.html')).href) + (q ? '?' + q : '');
    if (server) info('同源小网站：' + origin + '/（tools/serve.mjs，随机端口）');
    b = await openBrowser({ width: 1280, height: 720 });

    // 控制台错误；加载失败的文件（只有包里本来就没有 favicon 时，浏览器自己去要的 /favicon.ico 不算）
    const noFavicon = !existsSync(join(dir, 'favicon.ico'));
    // 双击打开（file://）时浏览器不许加载模块脚本：town/v1.js 是 type=module，被挡以后关城退回原来的守卒照常能玩。
    // 这一条记作已知限制（tools/check.mjs 第 10 项同样处理），只放过 file:// 下的 v1.js，别的照样算。
    const fileV1 = s => mode !== 'http' && /^file:\/\/\/.*\/town\/v1\.js(\?|$)/.test(s);
    const failedNow = () => b.failedLoads().filter(f => !f.canceled && !(noFavicon && /\/favicon\.ico(\?|$)/.test(f.url)) && !fileV1(f.url));
    const problemsNow = () => {
      const gone = b.failedLoads().filter(f => noFavicon && /\/favicon\.ico(\?|$)/.test(f.url)).map(f => f.url);
      return b.problems().filter(p => !gone.some(u => p.includes(u)))
        .filter(p => !(mode !== 'http' && /^浏览器日志：Access to script at 'file:\/\/\/[^']*\/town\/v1\.js' from origin 'null' has been blocked by CORS policy/.test(p)));
    };
    const state = () => b.eval('SH.state()');
    const waitState = (s, timeout = 6000) => b.waitFor(`SH.state() === ${J(s)}`, { timeout, what: '状态变成 ' + s });
    const clickText = async (text, timeout = CARD_WAIT) => {
      await b.waitFor(markJs(text), { timeout, what: `页面上出现点得到的“${text}”` });
      await b.clickAt('[data-check-click="1"]');
    };

    // ---- 1 山河图 ----
    await b.goto(url(''));
    try { await b.waitFor('window.SH && SH.ready === true', { timeout: 15000, what: 'SH.ready 变成 true' }); }
    catch (e) { check(false, '1 山河图打开（SH.ready）', e.message); return finish(); }
    const real = await b.eval('!!(window.SH && SH.MapScreen)');
    check(await state() === 'map', `1 山河图打开了（状态 map，${real ? '真地图屏 SH.MapScreen' : '后备地图屏'}）`, await state());
    const gl = await b.eval(`(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); })()`);
    if (!check(gl, '1 这个无头浏览器有 WebGL', '没有 WebGL 就没法测真关城（是测试环境的问题，不是包的问题）')) return finish();

    // ---- 2 事件卡 ----
    let viaParam = false;
    if (real) {
      try {
        await clickText('定位可玩事件');
        await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '事件卡滑进来、“入关”点得到' });
        const s = await b.eval('SH.MapScreen.debug && SH.MapScreen.debug.state ? SH.MapScreen.debug.state() : null');
        const text = await b.eval(`(document.querySelector('.shm-card') || document.body).innerText`);
        check(text.includes('居庸七日') && (!s || (s.cardOpen && s.focus === ID)), '2 点“定位可玩事件”：事件卡滑进来，写着“居庸七日”', { state: s, card: text.slice(0, 200) });
      } catch (e) {
        check(false, '2 点“定位可玩事件”打开事件卡', e.message);
        viaParam = true;
      }
    } else {
      try { await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '后备地图屏上的“入关”' }); check(true, '2 后备地图屏列着“居庸七日”和“入关”'); }
      catch (e) { check(false, '2 后备地图屏上有“入关”', e.message); viaParam = true; }
    }
    if (viaParam) {   // 点不出事件卡：改用 ?event= 直接打开事件卡，接着测后面的真关城
      info('改用 ?event=' + ID + ' 打开事件卡，接着测后面的');
      await b.goto(url('event=' + ID));
      await b.waitFor('window.SH && SH.ready === true', { timeout: 15000, what: 'SH.ready' });
    }

    // ---- 3 入关 → 真关城 ----
    const t0 = Date.now();
    try { await clickText('入关'); }
    catch (e) { check(false, '3 点“入关”', e.message); return finish(); }
    try {
      await b.waitFor(`document.querySelector('iframe.sh-host__frame')`, { timeout: 4000, what: '出现关城的 iframe' });
      const src = await b.eval(`document.querySelector('iframe.sh-host__frame').getAttribute('src')`);
      check(src.startsWith(`${TOWN}?pack=${ID}&v=`), '3 点“入关”：出现关城的 iframe，src 是 ' + src, src);
      await waitState('event', TOWN_WAIT);
    } catch (e) { check(false, '3 关城打开了（状态 event）', e.message + '；问题：' + J(problemsNow())); return finish(); }
    const openSec = (Date.now() - t0) / 1000;
    check(true, `3 关城打开了（状态 event，从点“入关”到露出来 ${openSec.toFixed(1)} 秒）`);
    if (openSec > 60) info('超过 60 秒：玩家会先在幕布上看到“关城没有打开”，等它加载完再进去（map/host.js 的 timeoutMs）');
    else if (openSec > 10) info('超过 10 秒：幕布上要等这么久（不报错；map/host.js 等到 60 秒）');
    let townOk = false;
    try {
      await b.waitFor(`(() => { let r = false; try { r = typeof advance === 'function' && !!renderer && typeof draw === 'function'; } catch (e) {} return r; })()`,
        { frame: TOWN, timeout: 30000, what: '关城里有 advance、renderer、draw' });
      // 关城自己画一帧，马上读回几个像素：不是一片同色，才算 WebGL 真的画出了东西
      const g = await b.evalIn(TOWN, `(() => {
        try {
          const gl = renderer.getContext();
          if (!gl || gl.isContextLost()) return { ok: false, why: 'WebGL 上下文丢了' };
          draw();
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4), colors = new Set();
          for (const [fx, fy] of [[.5,.5],[.25,.3],[.75,.3],[.25,.7],[.75,.7],[.5,.12],[.5,.88],[.1,.5],[.9,.5]]) {
            gl.readPixels(Math.floor(w * fx), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            colors.add(px.join(','));
          }
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          return { ok: colors.size >= 3, colors: colors.size, size: w + '×' + h, webgl: gl.getParameter(gl.VERSION),
            gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '' };
        } catch (e) { return { ok: false, why: String(e) }; }
      })()`);
      townOk = check(g.ok, `3 真关城的 WebGL 起来了，画出了东西（${g.size || '?'}，读回 9 个点有 ${g.colors || 0} 种颜色）`, g);
      if (g.webgl) info(`WebGL：${g.webgl}；${g.gpu}`);
    } catch (e) { check(false, '3 真关城的 WebGL 起来了', e.message); }
    try { await b.waitFor(`!document.querySelector('.sh-curtain')`, { timeout: 4000, what: '幕布撤掉' }); }
    catch (e) { check(false, '3 幕布撤掉', e.message); }
    check(problemsNow().length === 0, '3 进关城时外壳和关城都没有控制台错误', problemsNow());
    check(failedNow().length === 0, '3 没有加载失败的文件（排除掉的文件关城真的用不上）', failedNow());
    // 这一次加载了哪些文件（只在同源小网站上量）
    if (server) try {
      bytes = loadedFiles(dir, origin, [...await b.eval(ENTRIES_JS), ...await b.evalIn(TOWN, ENTRIES_JS)]);
      const sum = list => list.reduce((a, f) => a + f.bytes, 0);
      info(`加载了：山河图 ${bytes.shell.length} 个文件 ${sum(bytes.shell)} 字节；关城 ${bytes.town.length} 个文件 ${sum(bytes.town)} 字节`);
    } catch (e) { info('没量到加载了哪些文件：' + e.message); }
    if (shots && shots.enter && townOk) {
      await sleep(1500);   // 让关城多画几帧、提示淡出
      await b.shot(shots.enter);
      check(statSync(shots.enter).size > 20000, '3 截图：' + shots.enter, statSync(shots.enter).size + ' 字节');
    }
    if (!townOk) return finish();

    // ---- 4 在关城里玩一点，再把钟拨到 30:00 ----
    const v = await b.evalIn(TOWN, `(() => {
      const r = { did: [] };
      try { request(people[0]); closeBox(); request(people[1]); closeBox(); r.did.push('和两个人说了话'); } catch (e) { r.talk = String(e); }
      try {
        advance(1020.5 - t);   // 拨到守城开始（17:00 多一点）
        if (phase === 2) {
          Object.assign(p, well); interact();                          // 井边汲水
          Object.assign(p, { x: bays[attack()], y: 390 }); interact();  // 泼在这一波要攻的那段墙上
          advance(17);                                                   // 云梯落下的那一刻，墙已经结冰
          r.did.push('打了一桶水泼在要攻的墙段上');
        }
      } catch (e) { r.fight = String(e); }
      try { advance(1800 - t); } catch (e) { r.advance = String(e); }
      return Object.assign(r, { contacts: seen.size, pours: pours, saves: saves, phase: phase, clock: t,
        origin: location.origin, selfOrigin: self.origin, protocol: location.protocol });
    })()`);
    info(`关城里：${v.did.join('、') || '没玩成'}；钟 ${v.clock}，阶段 ${v.phase}；相识 ${v.contacts}、送水 ${v.pours}、护墙 ${v.saves}`
      + (v.talk || v.fight ? `（出错：${v.talk || ''} ${v.fight || ''}）` : ''));
    check(!v.advance && v.phase === 5 && v.clock === 1800, '4 用关城自己的 advance() 把钟拨到 30:00（阶段 5“七日之后”）', v);

    // ---- 5 结算 ----
    let got = true;
    try { await waitState('settle', 10000); } catch { got = false; }
    if (!got) {
      let why = `10 秒还没到结算页（状态 ${await state()}）。`;
      if (v.protocol === 'file:' && v.origin !== 'null' && v.selfOrigin === 'null') {
        const town = readFileSync(join(dir, 'town', 'town.js'), 'utf8').split('\n');
        const at = town.findIndex(l => l.includes('finishEvent'));
        why += `多半是关城的问题：town/town.js 第 ${at + 1} 行发 finishEvent 时，目标写成 location.origin==='null'?'*':location.origin；`
          + `双击打开时关城里 location.origin 是 ${J(v.origin)}、self.origin 是 "null"，浏览器按 "file://" 去比父页（"null"），不同源，`
          + `消息被悄悄丢掉（控制台不报错）。改成 self.origin==='null'?'*':location.origin 就能收到。`;
      }
      check(false, '5 父页收到 finishEvent、显示结算页', why);
      return finish();
    }
    const s = await b.eval(`({ nums: [...document.querySelectorAll('.sh-settle__num')].map(e => e.textContent).join(','),
      frames: document.querySelectorAll('iframe').length, last: SH.lastResult(${J(ID)}) })`);
    const want = `${v.contacts},${v.pours},${v.saves}`;
    check(s.nums === want, `5 收到 finishEvent，结算页三个数 ${s.nums} 和关城里的相识、送水、护墙（${want}）一样`, s);
    check(s.frames === 0, '5 关城的 iframe 已经移除', s.frames);
    check(s.last && `${s.last.contacts},${s.last.pours},${s.last.saves}` === want, '5 这一局记进了 localStorage（SH.lastResult）', s.last);
    try {
      await b.waitFor(`(() => { const a = document.querySelector('.sh-settle__actions'); if (!a) return false;
        const cs = getComputedStyle(a); return cs.visibility === 'visible' && +cs.opacity > 0.95 && ${CSS_IDLE}; })()`, { timeout: 12000, what: '结算页都淡入完' });
    } catch (e) { check(false, '5 结算页都淡入完、按钮出来', e.message); }
    if (shots && shots.settle) {
      await b.shot(shots.settle);
      check(statSync(shots.settle).size > 20000, '5 截图：' + shots.settle, statSync(shots.settle).size + ' 字节');
    }

    // ---- 6 回到山河 ----
    try {
      await b.clickAt('.sh-settle__back');
      await waitState('map', 4000);
      const m = await b.eval(`({ settle: !!document.querySelector('.sh-settle'), map: document.getElementById('sh-map').hidden === false,
        s: window.SH.MapScreen && SH.MapScreen.debug && SH.MapScreen.debug.state ? SH.MapScreen.debug.state() : null })`);
      check(!m.settle && m.map && (!real || !m.s || (m.s.cardOpen && m.s.focus === ID)),
        '6 点“回到山河”：结算页收起、回到地图' + (real ? '，镜头停在居庸关、事件卡开着' : ''), m);
    } catch (e) { check(false, '6 点“回到山河”回到地图', e.message); }

    check(problemsNow().length === 0, '6 从头到尾外壳和关城都没有控制台错误', problemsNow());
    check(failedNow().length === 0, '6 从头到尾没有加载失败的文件', failedNow());
  } catch (e) {
    check(false, '检查没能跑完', (e && e.stack) || String(e));
  } finally {
    if (b) await b.close();
    if (server) await server.close();
  }
  return finish();

  function finish() {
    const pass = items.filter(i => i.ok).length, fail = items.filter(i => !i.ok).length;
    return { pass, fail, items, bytes };
  }
}
