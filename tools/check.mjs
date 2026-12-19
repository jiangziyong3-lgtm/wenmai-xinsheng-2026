// =============================================================
// 外壳的自测。不出声、不弹窗口；全在临时文件夹和 127.0.0.1 的随机端口上做，不改仓库里的任何文件。
//
//   node tools/check.mjs [--town <真的 town 文件夹>] [--fallback]
//       把 index.html、map/、packs/、quest/ 复制到临时文件夹，town/ 用 tools/fixtures/stub-town/（假关城），
//       用 file://（双击打开的情况）和本机同源小网站（tools/serve.mjs）各跑一遍第 1–7、9 项（任务书“自测”一节的编号），
//       再核对一次事件包清单（第 8 项，和打开方式无关，只跑一次）。
//       真地图屏另有几项：点时间轴右端的“定位可玩事件”、点“史料”开关史料面板；
//       “统一”几项在事件卡、史料面板、幕布、结算页、出错那一行上，把面板、按钮、标题、小字、底部提示的样子
//       逐项和关城 town/index.html（f7678e4）的 <style> 算出来的样子比（TOWN_CSS）。
//       “后备地图屏”一组：临时站点里不放 B 的文件，在同源网站上打开、点“入关”打完一局（拿掉 B 的脚本时还能用）。
//       “开头和入口”两组（两种打开方式各一组）：开头那十秒（map/prologue.js）出现、自己播完、点一下跳过、回山河不再播；
//       事件卡上“五分钟版”的开关（临时站点里把 content.js 的 ready 拨成 true 再拨回去）；每帧故意卡 300 毫秒时动画仍按真实时间播完。
//       别的几组打开页面时都带 ?noprologue=1（跳过开头）。
//       给了 --town，或者仓库里有 town/index.html，再用真的关城各跑一遍第 10 项（无头浏览器没有 WebGL 时标“跳过”），
//       并核对真关城现在的 <style> 算出来还是 TOWN_CSS 那个样子（不是就是那边改了，map/theme.css 要跟着改）。
//       --fallback：临时文件夹里不放 B 的文件，强制用后备地图屏（只看 A 自己的部分）。
//       逐项打印 ✓/✗，最后一行是总结；没有 ✗ 退出码 0，否则 1（“跳过”不算失败）。
//
//   node tools/check.mjs shot <输出文件夹>
//       对临时站点（同源小网站、假关城）截三张 1280×720、2 倍的图：
//       1-map.png（地图屏首屏）、2-curtain.png（“入关”幕布）、3-settle.png（结算页，?settle=7,12,4）。
// =============================================================
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser, sleep } from './cdp.mjs';
import { startServer } from './serve.mjs';
import { manifestJs } from './pack.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STUB = join(REPO, 'tools', 'fixtures', 'stub-town');
const ID = 'ming-juyong-1449';
// index.html 里加载的 B 的文件（缺了不算错，但要列出来）；--fallback 时这些文件都不放进临时站点
const B_LOADED = ['map/theme.css', 'map/data/eras.js', 'map/data/geo.js', 'map/mapview.js', 'map/timeline.js', 'map/card.js', 'map/screen.js'];
const B_ALL = B_LOADED;
const KEY_EVENTS = ['keydown', 'keyup', 'keypress'];

// ---------- 打印 ✓/✗ ----------
const results = [];
let groupName = '';
function group(name, title) { groupName = name; console.log('\n' + title); }
function check(ok, label, detail) {
  results.push({ group: groupName, ok: !!ok });
  let line = `  ${ok ? '✓' : '✗'} ${label}`;
  if (!ok && detail !== undefined) {
    const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
    line += '\n      ' + (d.length > 1200 ? d.slice(0, 1200) + '……' : d).replace(/\n/g, '\n      ');
  }
  console.log(line);
  return !!ok;
}
function skip(label, why) {
  results.push({ group: groupName, ok: null });
  console.log(`  - 跳过 ${label}：${why}`);
}
const info = s => console.log('      ' + s);

// 一步出错（等不到、页面里执行出错）就记一个 ✗，接着做后面的
async function step(label, fn) {
  try { return await fn(); } catch (e) { check(false, label, e.message); return undefined; }
}

// ---------- 临时站点 ----------
function makeSite(townDir, { withB = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'shanheji-site-'));
  const keep = src => {
    if (basename(src).startsWith('.')) return false;
    const rel = relative(REPO, src).split(sep).join('/');
    return withB || !B_ALL.includes(rel);
  };
  cpSync(join(REPO, 'index.html'), join(dir, 'index.html'));
  cpSync(join(REPO, 'map'), join(dir, 'map'), { recursive: true, filter: keep });
  cpSync(join(REPO, 'packs'), join(dir, 'packs'), { recursive: true, filter: keep });
  // 整局框架（关城的 index.html 用 ../quest/ 加载）
  if (existsSync(join(REPO, 'quest'))) cpSync(join(REPO, 'quest'), join(dir, 'quest'), { recursive: true, filter: keep });
  cpSync(townDir, join(dir, 'town'), { recursive: true, filter: src => !basename(src).startsWith('.') });
  return dir;
}

// 把临时站点里清单的入口改成 entry（假关城的 ?mode= 就是这样带进去的），重新生成 manifest.js
function setEntry(site, entry) {
  const m = JSON.parse(readFileSync(join(site, 'packs', ID, 'manifest.json'), 'utf8'));
  m.entry = entry;
  writeFileSync(join(site, 'packs', ID, 'manifest.js'), manifestJs(m));
}

// ---------- 页面里常用的几样 ----------
const J = JSON.stringify;
const waitReady = b => b.waitFor('window.SH && SH.ready === true', { timeout: 15000, what: 'SH.ready 变成 true' });
const waitState = (b, s, timeout = 6000) => b.waitFor(`SH.state() === ${J(s)}`, { timeout, what: '状态变成 ' + s });
// 结算页左边“你的半天”里三个数（相识、送水、护墙）各是几：读那三句的 data-n（是 0 的那一句里没有数字，也有 data-n）
const nums = b => b.eval(`['contacts', 'pours', 'saves'].map(k => { const e = document.querySelector('.sh-settle__line[data-key="' + k + '"]');
  return e ? e.getAttribute('data-n') : '没有这一句'; }).join(',')`);
// 结算页左边的每一行：{ key, n, job, text, nums（句子里的数字） }
const SETTLE_LINES = `[...document.querySelectorAll('.sh-settle__line')].map(e => ({ key: e.dataset.key, n: e.dataset.n, job: e.dataset.job,
  text: e.textContent, nums: [...e.querySelectorAll('.sh-settle__num')].map(x => x.textContent) }))`;
// 照事件包的句子算出左边应该是哪几行：want 是 [key, n 或 job 名字] 的数组，最后一行自动加上
function wantLines(t, want) {
  const say = (tpl, n) => String(tpl).split('{n}').join(String(n));
  const L = t.lines;
  const text = ([k, v]) => k === 'jobs' ? L.jobs.find(p => p[0] === v)[1]
    : k === 'ate' || k === 'late' ? (v ? L[k].yes : L[k].no)
      : v > 0 ? say(L[k].some, v) : L[k].zero;
  return [...want.map(w => ({ key: w[0], text: text(w) })), { key: 'last', text: t.lastLine }];
}
// 左边的行和应该的一样吗（先后、字、句子里的数字）；返回问题列表
function linesProblems(got, want) {
  const bad = [];
  if (got.length !== want.length) bad.push(`应该 ${want.length} 行，实际 ${got.length} 行`);
  want.forEach((w, i) => {
    const g = got[i];
    if (!g || g.key !== w.key || g.text !== w.text) bad.push(`第 ${i + 1} 行应该是 ${w.key}“${w.text}”，实际是 ${g ? g.key + '“' + g.text + '”' : '没有'}`);
    else if (g.n !== undefined && g.n !== '0' && (g.nums.length !== 1 || g.nums[0] !== g.n)) bad.push(`第 ${i + 1} 行的数字没有单独放大：${J(g)}`);
  });
  if (new Set(got.map(g => g.text)).size !== got.length) bad.push('有重复的行');
  return bad;
}
const frameCount = b => b.eval(`document.querySelectorAll('iframe').length`);
const errorLine = b => b.eval(`(() => { const e = document.querySelector('.sh-error'); return e && !e.hidden ? e.textContent : ''; })()`);
// 定位动画约 3.2 秒；无头浏览器里画得慢（每帧最多往前走 0.1 秒），会拖到 5–8 秒，所以等事件卡要多等一些
const CARD_WAIT = 20000;
const mapState = b => b.eval('SH.MapScreen.debug.state()');
// 页面上的 CSS 动画、过渡都播完了（还在延迟里的也算没播完）
const CSS_IDLE = `document.getAnimations().every(a => a.playState !== 'running')`;

// ---------- 界面元素和关城一样吗 ----------
// 关城 town/index.html（f7678e4）<style> 的原文。map/theme.css、map/shell.css 开头那一块照抄的就是它。
const TOWN_CSS = '\n*{box-sizing:border-box}body{margin:0;background:#15292e;color:#ffe6af;font:18px Georgia,SimSun,serif;overflow:hidden}canvas{width:100vw;height:100vh;display:block}aside,section,footer{position:fixed;background:#10282bf2;border:1px solid #bc985e;border-radius:4px;padding:14px 22px;box-shadow:0 5px 24px #14242655}aside{top:3%;left:3%;line-height:1.7}section{bottom:10%;left:50%;transform:translateX(-50%);width:min(580px,92%);line-height:1.7}footer{bottom:2%;left:50%;transform:translateX(-50%);font-size:15px;white-space:nowrap}button{background:#983e29;color:#fff0d0;border:1px solid #d6af75;padding:8px 14px;font:inherit;margin:6px 8px 0 0;cursor:pointer}b{color:#fff3d1}small{color:#b7cfba}#clock{position:fixed;right:3%;top:3%}\naside,section,footer{background:#11191deb;border-color:#747778;border-radius:0;color:#efeee5}button{background:#532e26;border-color:#926955}footer{border:none;letter-spacing:1px}canvas{filter:contrast(1.08) saturate(.8)}';
// 比哪些样子（位置、外边距这类排版的不比）。我们的 .sh-panel ↔ 关城的 aside，.sh-btn ↔ button，.sh-title ↔ <b>，
// .sh-small ↔ <small>，.sh-panel.sh-hint ↔ footer。标题在面板里时字号也要一样（左上角的“山河纪”不在面板里，不比字号）。
const LOOK = {
  body: ['backgroundColor', 'color', 'fontFamily', 'fontSize'],
  panel: ['backgroundColor', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderBottomColor', 'borderTopLeftRadius', 'color',
    'paddingTop', 'paddingLeft', 'boxShadow', 'fontFamily', 'fontSize', 'lineHeight', 'letterSpacing'],
  button: ['backgroundColor', 'color', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderTopLeftRadius', 'paddingTop', 'paddingLeft',
    'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'cursor'],
  title: ['color', 'fontWeight', 'fontFamily', 'letterSpacing'],
  small: ['color', 'fontSize', 'fontFamily', 'letterSpacing'],
  hint: ['backgroundColor', 'borderTopStyle', 'color', 'paddingTop', 'paddingLeft', 'boxShadow', 'fontFamily', 'fontSize', 'letterSpacing',
    'lineHeight', 'whiteSpace', 'borderTopLeftRadius'],
};
const LOOK_NAME = { body: '页面', panel: '面板', button: '按钮', title: '标题', small: '小字', hint: '底部提示' };
const ALL_PROPS = [...new Set([...Object.values(LOOK).flat(), 'fontSize'])];
// 关城的那几样元素：在一张空白页里放上关城的 <style> 和 aside、button、b、small、footer，算出它们的样子
async function townLook(b, css) {
  await b.goto('about:blank');
  const html = '<!doctype html><html><head><meta charset="utf-8"><style>' + css + '</style></head><body>'
    + '<aside id="panel">字<b id="title">字</b><small id="small">字</small></aside><button id="button">字</button><footer id="hint">字</footer></body></html>';
  return b.eval(`(() => {
    document.open(); document.write(${J(html)}); document.close();
    const pick = e => { const s = getComputedStyle(e); return Object.fromEntries(${J(ALL_PROPS)}.map(p => [p, s[p]])); };
    const out = { body: pick(document.body) };
    for (const k of ['panel', 'button', 'title', 'small', 'hint']) out[k] = pick(document.getElementById(k));
    return out;
  })()`);
}
let TOWN_LOOK = null;   // main() 一开始算一次
// 现在页面上看得见的面板、按钮、标题、小字、底部提示，逐项和关城比；want 是这一屏至少要有的几样，比如 { panel: 1, button: 2 }
async function sameLook(b, label, want) {
  const found = await b.eval(`(() => {
    const shown = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const pick = e => { const s = getComputedStyle(e); return Object.fromEntries(${J(ALL_PROPS)}.map(p => [p, s[p]])); };
    const name = e => '“' + (e.textContent || '').trim().slice(0, 8) + '”（' + e.tagName.toLowerCase() + '.' + [...e.classList].join('.') + '）';
    const out = [{ kind: 'body', name: 'body', style: pick(document.body) }];
    const add = (kind, sel) => { for (const e of document.querySelectorAll(sel)) if (shown(e))
      out.push({ kind, name: name(e), style: pick(e), inPanel: !!(e.parentElement && e.parentElement.closest('.sh-panel')) }); };
    add('panel', '.sh-panel:not(.sh-hint)'); add('hint', '.sh-panel.sh-hint'); add('button', '.sh-btn'); add('title', '.sh-title'); add('small', '.sh-small');
    return out;
  })()`);
  const bad = [], count = {};
  for (const f of found) {
    count[f.kind] = (count[f.kind] || 0) + 1;
    const ref = TOWN_LOOK[f.kind];
    const props = f.kind === 'title' && f.inPanel ? [...LOOK.title, 'fontSize'] : LOOK[f.kind];
    for (const p of props) if (f.style[p] !== ref[p]) bad.push(`${f.name} 的 ${p} 是 ${f.style[p]}，关城是 ${ref[p]}`);
  }
  for (const k of Object.keys(want)) if ((count[k] || 0) < want[k]) bad.push(`这一屏应该至少有 ${want[k]} 个${LOOK_NAME[k]}，只找到 ${count[k] || 0} 个`);
  const said = Object.keys(LOOK_NAME).filter(k => k !== 'body' && count[k]).map(k => LOOK_NAME[k] + ' ' + count[k]).join('、');
  return check(bad.length === 0, `统一 ${label}：界面元素和关城一模一样（${said}）`, bad);
}

// 在页面上找一个真的点得到的、字正好是 text 的按钮（没有按钮就找任意元素），标上 data-check-click；返回它的说明或 null。
// “真的点得到”：自己和外面每一层都不透明、正中那一点点下去就是它、和上一次看的时候位置一样（不在滑动、淡入）。
// 地图屏的事件卡是定位动画最后才滑进来的：滑的时候点不到它，点一下只会让动画直接跳到结尾，所以要等它停稳。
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
    return e.tagName.toLowerCase() + (e.disabled ? '（不能点）' : '');
  })()`;
}
async function clickText(b, text, timeout = CARD_WAIT) {
  await b.waitFor(markJs(text), { timeout, what: `页面上出现写着“${text}”的地方` });
  await b.clickAt('[data-check-click="1"]');
}

// 等结算页的按钮淡入完（真的鼠标点得到）
const waitButtons = b => b.waitFor(`(() => { const a = document.querySelector('.sh-settle__actions'); if (!a) return false;
  const cs = getComputedStyle(a); return cs.visibility === 'visible' && +cs.opacity > 0.95; })()`, { timeout: 9000, what: '结算页按钮出现' });

// 临时站点里缺的 B 的文件
const missingB = site => B_LOADED.filter(p => !existsSync(join(site, ...p.split('/'))));

// 这个网址（file:// 或本机网站上的）对应的文件在临时站点里不存在吗
function absentFile(url, site) {
  try {
    const u = new URL(url);
    const path = u.protocol === 'file:' ? fileURLToPath(u.href.split(/[?#]/)[0])
      : join(site, ...decodeURIComponent(u.pathname).split('/').filter(Boolean));
    return !existsSync(path);
  } catch { return false; }
}

// 控制台问题，去掉“本来就不存在的文件”带出来的那几条（缺的 B 的文件、第 7 项故意移走的包、favicon）：
// 同源网站上缺的文件回 404 + text/plain，浏览器还会再说一句 Refused to execute script / apply style … MIME type。
// 文件明明在、却加载不了或被拦下，照样算问题。
function problemsOf(b, site) {
  const gone = b.failedLoads().filter(f => absentFile(f.url, site)).map(f => "'" + f.url + "'");
  return b.problems().filter(p => !gone.some(u => p.includes(u)));
}

// 加载失败的文件分成：本来就不存在的（不算错，列出来）、文件在却没加载到的（算错）
function splitFailed(failed, site) {
  const shortUrl = u => u.split('?')[0].replace(pathToFileURL(site).href, '…');
  const missing = [], other = [];
  for (const f of failed) {
    if (absentFile(f.url, site)) { if (!missing.includes(shortUrl(f.url))) missing.push(shortUrl(f.url)); }
    else if (!f.canceled) other.push(shortUrl(f.url) + '（' + f.why + '）');
  }
  return { missing, other };
}

// =============================================================
// 第 1–7、9 项：外壳 + 假关城
// =============================================================
async function runShell(b, site, url) {
  const ev0 = () => b.eval(`SH.events().find(e => e.id === ${J(ID)})`);

  // ---- 1 打开 index.html ----
  setEntry(site, 'town/index.html');
  await b.goto(url('noprologue=1'));   // 开头那一层在“开头和入口”一组里测
  const ready = await step('1 SH.ready 变成 true', async () => { await waitReady(b); return true; });
  if (ready) check(true, '1 SH.ready 变成 true');
  check(await b.eval('SH.state()') === 'map', '1 状态是 map', await b.eval('SH.state()'));
  check(problemsOf(b, site).length === 0, '1 没有控制台错误、没有未捕获的异常', problemsOf(b, site));
  const f1 = splitFailed(b.failedLoads(), site);
  check(f1.other.length === 0, '1 除了本来就没有的文件（B 的、favicon），没有加载失败的文件', f1.other);
  const gone = missingB(site);
  info(gone.length ? `B 的文件缺了 ${gone.length} 个（不算错）：${gone.join('、')}` : 'B 的文件都在');
  const real = await b.eval(`!!(window.SH && SH.MapScreen)`);
  info('地图屏：' + (real ? 'B 的 SH.MapScreen' : '后备地图屏（SH.FallbackMap）'));
  check(!(await errorLine(b)), '1 左下角没有“出错了”', await errorLine(b));
  // 真地图屏：开场以后点时间轴右端的“定位可玩事件”
  if (real) await step('1 点“定位可玩事件”', async () => {
    await clickText(b, '定位可玩事件');
    await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '事件卡滑进来、“入关”点得到' });
    const s = await mapState(b);
    const text = await b.eval(`document.querySelector('.shm-card').innerText`);
    check(s.cardOpen && s.focus === ID && s.era === '明' && s.year === 1449 && !s.anim && text.includes('居庸七日'),
      '1 点“定位可玩事件”：时间轴到明 1449、镜头推到居庸关、事件卡滑进来', { state: s, card: text });
  });

  // ---- 2 ?event= → 事件卡 → 入关 ----
  await b.goto(url('event=' + ID));
  await step('2 打开 ?event=', () => waitReady(b));
  const ev = await ev0();
  await step('2 事件卡（或后备列表）里看得到“居庸七日”', async () => {
    await b.waitFor(`document.body.innerText.includes('居庸七日')`, { timeout: 8000, what: '页面上出现“居庸七日”' });
    check(true, '2 事件卡（或后备列表）里看得到“居庸七日”');
  });
  if (real) {
    await step('统一 事件卡', async () => {
      await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '事件卡停稳' });
      await sameLook(b, '事件卡、定位可玩事件、标题', { panel: 1, button: 3, title: 2, small: 2 });
    });
    await step('2 史料', async () => {
      await clickText(b, '史料');
      await b.waitFor(`document.querySelector('.shm-sources.is-on') && ${CSS_IDLE}`, { timeout: 9000, what: '史料面板打开、竖排淡入完' });
      const s = await b.eval(`(() => { const cols = [...document.querySelectorAll('.shm-sources .shm-col')];
        return { text: cols.map(c => c.textContent).join(''), vertical: cols.length > 1 && getComputedStyle(cols[0].parentElement).writingMode === 'vertical-rl' }; })()`);
      check(s.text === ev.sources[0].quote && s.vertical, '2 点“史料”：史料面板打开，引文竖排', s);
      await sameLook(b, '史料面板', { panel: 2, title: 2, small: 2 });
      await b.clickAt('.shm-sources-panel .shm-close');
      await b.waitFor(`!document.querySelector('.shm-sources.is-open')`, { timeout: 3000, what: '史料面板关上' });
      check(true, '2 点史料面板的关闭记号：面板关上');
    });
  }
  await step('2 点“入关”', () => clickText(b, '入关'));
  await step('2 出现 iframe', async () => {
    await b.waitFor(`document.querySelector('iframe.sh-host__frame')`, { timeout: 4000, what: '出现关城的 iframe' });
    const fr = await b.eval(`(() => { const f = document.querySelector('iframe.sh-host__frame');
      return { src: f.getAttribute('src'), allow: f.getAttribute('allow'), sandbox: f.hasAttribute('sandbox') }; })()`);
    const want = `town/index.html?pack=${ID}&v=`;
    check(fr.src.startsWith(want) && fr.src === want + encodeURIComponent(ev.version), `2 出现 iframe，src 是 ${fr.src}`, fr);
    check(fr.allow === 'fullscreen' && !fr.sandbox, '2 iframe 有 allow="fullscreen"、没有 sandbox', fr);
  });
  await step('2 状态变成 event', async () => { await waitState(b, 'event'); check(true, '2 状态变成 event'); });
  await step('2 幕布撤掉', async () => {
    await b.waitFor(`!document.querySelector('.sh-curtain')`, { timeout: 3000, what: '幕布撤掉' });
    const st = await b.eval('SH.Host.status()');
    check(st.revealedBy === 'load', '2 幕布撤掉（关城没发 ready，是等 load 以后撤的）', st);
  });
  await step('2 iframe 上面没叠东西', async () => {
    const top = await b.eval(`(() => { const f = document.querySelector('iframe.sh-host__frame'); const w = innerWidth, h = innerHeight;
      return [[w / 2, h / 2], [5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]].every(([x, y]) => document.elementFromPoint(x, y) === f); })()`);
    check(top, '2 关城 iframe 铺满窗口，上面不叠任何东西');
  });
  check(await b.eval(`document.getElementById('sh-map').hidden === true`), '2 地图屏收起来了（hide）');
  await step('2 父页只转发 WASD', async () => {
    // map/host.js 从 codex 522dd3e 起在 window 上挂 keydown/keyup（捕获阶段），只把 WASD 转给关城（输入法、焦点退回父页时 WASD 不失灵）；
    // 别的键、document 和 body 上都不许有键盘监听。
    const win = await b.listenerTypes('window'), doc = [...await b.listenerTypes('document'), ...await b.listenerTypes('document.body')];
    const extra = win.filter(t => KEY_EVENTS.includes(t) && t !== 'keydown' && t !== 'keyup');
    check(!doc.some(t => KEY_EVENTS.includes(t)) && extra.length === 0, '2 关城运行时父页只在 window 上转发 WASD（document、body 没有键盘监听）', { window: win, document: doc });
    const tab = await b.eval(`(() => { const e = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`);
    check(tab === false, '2 父页不拦 WASD 以外的键（Tab 没被拦下）', tab);
  });
  await step('2 焦点在 iframe 上', async () => {
    await b.key('w');
    await b.waitFor(`keysSeen.includes('w')`, { frame: 'town/index.html', timeout: 2000, what: '假关城收到按键 w' });
    check(true, '2 焦点在 iframe 上（按 w，假关城收到了）');
  });

  // ---- 3 advance(1800) → 结算页 ----
  let settleAt = 0;
  await step('3 advance(1800) 以后状态变成 settle', async () => {
    await b.evalIn('town/index.html', 'advance(1800)');
    await waitState(b, 'settle');
    settleAt = Date.now();
    check(true, '3 在 iframe 里 advance(1800)：状态变成 settle');
  });
  await step('3 结算页的内容', async () => {
    const s = await b.eval(`(() => {
      const q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
      const cols = all('.sh-settle__col');
      return {
        nums: all('.sh-settle__num').map(e => e.textContent).join(','),
        quote: cols.map(c => c.textContent).join(''),
        vertical: cols.length > 1 && cols.every(c => getComputedStyle(c).writingMode === 'vertical-rl'),
        rightToLeft: cols.every((c, i) => i === 0 || c.getBoundingClientRect().left < cols[i - 1].getBoundingClientRect().left),
        ref: q('.sh-settle__ref') && q('.sh-settle__ref').textContent,
        lines: ${SETTLE_LINES},
        headings: all('.sh-settle__heading').map(e => e.textContent),
        historyRight: q('.sh-settle__history').getBoundingClientRect().left > q('.sh-settle__mine').getBoundingClientRect().left,
        frames: document.querySelectorAll('iframe').length
      }; })()`);
    const t = ev.settle;
    check(s.nums === '3,5,2', '3 三个数显示 3、5、2', s.nums);
    // 出处和标题一样时，结算页不再写一遍（map/settle.js 第 224 行）
    const wantRef = t.historyRef && t.historyRef !== t.historyTitle ? t.historyRef : null;
    check(s.quote === t.historyQuote && (s.ref || null) === wantRef, '3 史书那一句在（出处和标题不一样时才另写一行）', s);
    check(s.vertical && s.rightToLeft, '3 那一句是竖排，从右往左一列一列', s);
    const lb = linesProblems(s.lines, wantLines(t, [['contacts', 3], ['pours', 5], ['saves', 2]]));
    check(lb.length === 0, `3 关城只发三个数：左边“${t.mineTitle}”是 4 行（三句加最后一行“${t.lastLine}”），数字单独放大`, { 问题: lb, 实际: s.lines });
    check(s.headings.includes(t.historyTitle) && s.headings.includes(t.mineTitle) && s.historyRight, `3 右边“${t.historyTitle}”、左边“${t.mineTitle}”`, s);
    check(s.frames === 0, '3 iframe 已经移除', s.frames);
  });
  await step('3 先后顺序', async () => {
    await sleep(Math.max(0, settleAt + 1100 - Date.now()));   // 结算页出来约 1.1 秒时看一眼
    const o = await b.eval(`(() => { const op = s => +getComputedStyle(document.querySelector(s)).opacity;
      const cols = [...document.querySelectorAll('.sh-settle__col')].map(c => +getComputedStyle(c).opacity);
      return { history: op('.sh-settle__history'), mine: op('.sh-settle__mine'), first: cols[0], last: cols[cols.length - 1] }; })()`);
    check(o.history > 0.9 && o.first > 0 && o.last === 0 && o.mine === 0, '3 右半边先出现、竖排一列一列淡入，左半边后出现（约 1.1 秒时的样子）', o);
  });
  const last = await b.eval(`SH.lastResult(${J(ID)})`);
  check(last && last.contacts === 3 && last.pours === 5 && last.saves === 2 && !Number.isNaN(Date.parse(last.endedAt)),
    `3 最近一局记进了 localStorage['shanheji:shell:last:${ID}']`, last);

  // ---- 4 回到山河 / 再守一次 ----
  await step('4 回到山河', async () => {
    await waitButtons(b);
    await b.clickAt('.sh-settle__back');
    await waitState(b, 'map', 3000);
    const ok = await b.eval(`!document.querySelector('.sh-settle') && document.getElementById('sh-map').hidden === false`);
    const s = real ? await mapState(b) : null;
    check(ok && (!real || (s.cardOpen && s.focus === ID && !s.anim)),
      '4 点“回到山河”：状态 map，结算页收起、地图屏回来了' + (real ? '，镜头直接停在居庸关、事件卡开着' : ''), s);
  });
  await step('4 再守一次', async () => {
    await clickText(b, '入关');
    await waitState(b, 'event');
    await b.evalIn('town/index.html', 'advance(1800)');
    await waitState(b, 'settle');
    await waitButtons(b);
    await b.clickAt('.sh-settle__again');
    await b.waitFor(`document.querySelector('iframe.sh-host__frame') && !document.querySelector('.sh-settle')`, { timeout: 3000, what: '重新出现关城 iframe' });
    await waitState(b, 'event');
    check(true, '4 点“再守一次”：直接重新进关城（状态 event）');
    await b.evalIn('town/index.html', 'advance(1800)');
    await waitState(b, 'settle');
  });

  // ---- 5 坏情况 ----
  // 进关城（直接用 ?enter=1），在 iframe 里 advance(1800)，返回结算页上的三个数
  const settleWith = async mode => {
    setEntry(site, 'town/index.html?mode=' + mode);
    await b.goto(url(`event=${ID}&enter=1`));
    await waitReady(b);
    await waitState(b, 'event');
    await b.eval(`window.__settles = 0; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes)
      if (n.classList && n.classList.contains('sh-settle')) window.__settles++; }).observe(document.body, { childList: true }); true`);
    await b.evalIn('town/index.html', 'advance(1800)');
    await waitState(b, 'settle');
    await sleep(400);
    return nums(b);
  };
  await step('5 badsummary', async () => {
    const n = await settleWith('badsummary');
    check(n === '0,0,0' && problemsOf(b, site).length === 0, '5 badsummary（summary 是字符串）：三个数都是 0，不出错', { nums: n, problems: problemsOf(b, site) });
  });
  await step('5 negative', async () => {
    const n = await settleWith('negative');
    const text = await b.eval(`document.querySelector('.sh-settle').innerText`);
    check(n === '0,5,9999' && !text.includes('多余的字段'), '5 negative（-2、5.9、123456.7）：负数变 0、小数取整、最多 9999，多余的字段不显示', n);
  });
  await step('5 twice', async () => {
    const n = await settleWith('twice');
    const count = await b.eval('window.__settles');
    check(n === '3,5,2' && count === 1, '5 twice（连发两次）：只结算一次，用第一次的数', { nums: n, settlePages: count });
  });
  await step('5 exit', async () => {
    const before = await b.eval(`JSON.stringify(SH.lastResult(${J(ID)}))`);
    setEntry(site, 'town/index.html?mode=exit');
    await b.goto(url(`event=${ID}&enter=1`));
    await waitReady(b);
    await waitState(b, 'event');
    await waitState(b, 'map', 5000);
    const s = await b.eval(`({ settle: !!document.querySelector('.sh-settle'), frames: document.querySelectorAll('iframe').length,
      map: document.getElementById('sh-map').hidden === false, last: JSON.stringify(SH.lastResult(${J(ID)})) })`);
    check(!s.settle && s.frames === 0 && s.map && s.last === before, '5 exit（发 exitEvent）：不显示结算页，直接回地图，也不记结果', s);
  });
  await step('5 silent', async () => {
    setEntry(site, 'town/index.html?mode=silent');
    await b.goto(url('event=' + ID));
    await waitReady(b);
    const wait0 = await b.eval('SH.Host.timeoutMs');
    check(wait0 === 60000, '5 默认等 60 秒才在幕布上写“关城没有打开”（真关城在这台电脑上要 4 到 38 秒才露出来）', wait0);
    await b.eval('SH.Host.timeoutMs = 1500');   // 只给测试用：把 60 秒缩短
    await clickText(b, '入关');
    await sleep(700);
    const early = await b.eval(`({ phase: SH.Host.status().phase, curtain: !!document.querySelector('.sh-curtain'),
      fail: !document.querySelector('.sh-curtain__fail').hidden, text: document.querySelector('.sh-curtain').innerText.trim() })`);
    check(early.phase === 'curtain' && early.curtain && !early.fail && !/没有打开|出错/.test(early.text),
      '5 silent：没打开之前只有幕布（标题、年份），没有报错的字', early);
    await b.waitFor(`(() => { const f = document.querySelector('.sh-curtain__fail'), k = document.querySelector('.sh-curtain__back');
      return f && !f.hidden && f.textContent === '关城没有打开' && k && !k.hidden && k.textContent === '回到山河'; })()`, { timeout: 4000, what: '出现“关城没有打开”和“回到山河”' });
    check(await b.eval('SH.state()') === 'entering', '5 silent：超时以后出现“关城没有打开”和“回到山河”');
    await sameLook(b, '入关幕布', { panel: 1, title: 1, small: 1, button: 1 });
    await b.clickAt('.sh-curtain__back');
    await waitState(b, 'map', 3000);
    check(await frameCount(b) === 0, '5 silent：点“回到山河”回到地图，iframe 移除了');
  });
  await step('5 ready', async () => {
    setEntry(site, 'town/index.html?mode=ready');
    await b.goto(url('event=' + ID));
    await waitReady(b);
    await clickText(b, '入关');
    await waitState(b, 'event');
    const st = await b.eval('SH.Host.status()');
    check(st.revealedBy === 'ready', '5 ready（关城先发 ready）：收到 ready 就撤幕布', st);
  });
  await step('5 超时以后又打开', async () => {
    setEntry(site, 'town/index.html');
    await b.goto(url('event=' + ID));
    await waitReady(b);
    await b.eval('SH.Host.timeoutMs = 1');   // 一进去就超时，iframe 随后才 load
    await clickText(b, '入关');
    await b.waitFor(`SH.Host.status().phase === 'failed'`, { timeout: 2000, what: '先显示“关城没有打开”' });
    await waitState(b, 'event', 4000);
    await b.waitFor(`!document.querySelector('.sh-curtain')`, { timeout: 2000, what: '幕布撤掉' });
    check(true, '5 显示“关城没有打开”以后关城又打开了：照样撤幕布进去');
  });

  // ---- 6 伪造的消息 ----
  await step('6 伪造的消息', async () => {
    setEntry(site, 'town/index.html');
    await b.goto(url('event=' + ID));
    await waitReady(b);
    await clickText(b, '入关');
    await waitState(b, 'event');
    await b.eval(`window.postMessage({ type: 'finishEvent', summary: { contacts: 99, pours: 99, saves: 99 } }, '*');
      window.postMessage({ type: 'exitEvent' }, '*'); true`);
    await b.eval(`(() => { const f = document.createElement('iframe'); f.id = 'forger'; f.src = 'town/index.html?forger=1';
      f.style.cssText = 'position:fixed;left:0;top:0;width:8px;height:8px;opacity:0;border:0'; document.body.appendChild(f); return true; })()`);
    await b.waitFor(`typeof advance === 'function'`, { frame: 'forger=1', timeout: 4000, what: '另一个 iframe 打开' });
    await b.evalIn('forger=1', `parent.postMessage({ type: 'finishEvent', summary: { contacts: 99, pours: 99, saves: 99 } }, '*');
      parent.postMessage({ type: 'exitEvent' }, '*'); true`);
    await sleep(700);
    const s = await b.eval(`({ state: SH.state(), settle: !!document.querySelector('.sh-settle') })`);
    check(s.state === 'event' && !s.settle, '6 父页自己发的、另一个 iframe 发的 finishEvent / exitEvent 都被忽略', s);
    await b.eval(`document.getElementById('forger').remove(); true`);
    await b.evalIn('pack=' + ID, 'advance(1800)');
    await waitState(b, 'settle');
    check(await nums(b) === '3,5,2', '6 之后关城自己发的结算照常收到（3、5、2，不是 99）', await nums(b));
  });

  // ---- 出错时 ----
  await step('出错时', async () => {
    await b.goto(url('event=' + ID));
    await waitReady(b);
    await b.eval(`SH.Host.start = () => { throw new Error('自测故意抛的错'); }; true`);
    await clickText(b, '入关');
    await sleep(300);
    const s = await b.eval(`({ state: SH.state(), map: document.getElementById('sh-map').hidden === false })`);
    const line = await errorLine(b);
    check(line === '出错了：自测故意抛的错' && s.state === 'map' && s.map && problemsOf(b, site).some(p => p.includes('自测故意抛的错')),
      '出错时：左下角一行“出错了：……”、同时 console.error，页面回到地图（不白屏）', { line, ...s, problems: problemsOf(b, site) });
    await sameLook(b, '出错那一行', { hint: 1 });
  });

  // ---- 7 事件包移走 ----
  const packDir = join(site, 'packs', ID), away = join(site, '_pack-away');
  renameSync(packDir, away);
  try {
    await step('7 事件包移走以后', async () => {
      await b.goto(url('event=' + ID));
      await waitReady(b);
      const e = await ev0();
      check(await b.eval('SH.state()') === 'map' && e && e.installed === false && e.title === '居庸七日',
        '7 移走 packs/' + ID + '/：SH.ready 仍然变 true，事件还在（标成没安装）', e);
      await b.waitFor(`document.body.innerText.includes('未安装')`, { timeout: CARD_WAIT, what: '页面上出现“未安装”' });
      check(true, '7 页面上标“未安装”');
      check(problemsOf(b, site).length === 0, '7 没有未捕获的错误', problemsOf(b, site));
      const f7 = splitFailed(b.failedLoads(), site);
      info('没加载到的（应该的）：' + f7.missing.filter(u => u.includes('/packs/')).join('、'));
      check(f7.other.length === 0, '7 没有别的文件加载失败', f7.other);
      await clickText(b, '未安装');
      await sleep(500);
      const s1 = await b.eval(`({ state: SH.state(), frames: document.querySelectorAll('iframe').length })`);
      await b.goto(url(`event=${ID}&enter=1`));
      await waitReady(b);
      await sleep(300);
      const s2 = await b.eval(`({ state: SH.state(), frames: document.querySelectorAll('iframe').length })`);
      check(s1.state === 'map' && s1.frames === 0 && s2.state === 'map' && s2.frames === 0, '7 点了进不去（点“未安装”、用 ?enter=1 都进不去）', { 点了: s1, enter1: s2 });
      check(problemsOf(b, site).length === 0, '7 用 ?enter=1 也没有未捕获的错误', problemsOf(b, site));
    });
  } finally {
    renameSync(away, packDir);
  }
  await step('7 放回去以后', async () => {
    await b.goto(url('event=' + ID));
    await waitReady(b);
    const e = await ev0();
    await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '出现“入关”' });
    check(e && e.installed === true, '7 放回去以后恢复（已安装，有“入关”）', e);
  });

  // ---- 3 关城多带了 ate、late、jobs、hurt（Issue #4 请对方加的，对方还没答应） ----
  // 从假关城的 iframe 里发一条 finishEvent：走真的 host.js（readSummary 把多的放进 extra）→ settle.js
  const settleFull = async summary => {
    setEntry(site, 'town/index.html');
    await b.goto(url(`event=${ID}&enter=1`));
    await waitReady(b);
    await waitState(b, 'event');
    await b.evalIn('town/index.html', `parent.postMessage({ type: 'finishEvent', summary: ${J(summary)} }, '*'); true`);
    await waitState(b, 'settle');
    return b.eval(SETTLE_LINES);
  };
  await step('3 带全 ate、late、jobs、hurt', async () => {
    const t = ev.settle;
    // 8 句都有：超过 6 句，按规矩先去掉 hurt，再去掉 jobs 的后一件；jobs 按事件包列的先后挑，认不出的（囊、信托、磨刀……）跳过
    const got = await settleFull({ contacts: 7, pours: 12, saves: 4, ate: false, late: true,
      jobs: ['囊', '信托', '信', '信达', '磨刀', '药', '药达', '还桶'], hurt: 2 });
    const bad = linesProblems(got, wantLines(t, [['contacts', 7], ['ate', false], ['jobs', '信达'], ['late', true], ['pours', 12], ['saves', 4]]));
    const p = problemsOf(b, site), line = await errorLine(b);
    check(bad.length === 0 && p.length === 0 && !line,
      '3 带全（8 句）：左边 6 句加最后一行，不重复；去掉的是 hurt 和第二件 jobs；没有报错', { 问题: bad, 实际: got, 控制台: p, 出错: line });
  });
  await step('3 类型不对、有重复、认不出的', async () => {
    const t = ev.settle;
    const got = await settleFull({ contacts: 0, pours: 0, saves: 0, ate: 'yes', late: null, jobs: ['还桶', '磨刀', '还桶', 42, '药达'], hurt: 3.7 });
    const bad = linesProblems(got, wantLines(t, [['contacts', 0], ['jobs', '药达'], ['jobs', '还桶'], ['pours', 0], ['saves', 0], ['hurt', 3]]));
    const p = problemsOf(b, site), line = await errorLine(b);
    check(bad.length === 0 && p.length === 0 && !line,
      '3 三个数都是 0、ate 和 late 不是布尔、jobs 有重复和认不出的、hurt 是小数：0 的那几句换成 zero 那一句，不对的跳过，不重复，没有报错',
      { 问题: bad, 实际: got, 控制台: p, 出错: line });
    await waitButtons(b);   // 都淡入完了再量
    for (const [w, h] of [[1280, 720], [900, 600]]) {
      await b.resize(w, h);
      await sleep(150);
      const lay = await b.eval(LAYOUT_PROBLEMS);
      check(lay.length === 0, `3 最长的几句（7 行）在 ${w}×${h} 上不挤、不出界、不折行`, lay);
    }
    await b.resize(1280, 720);
  });
  await step('3 jobs 不是数组、hurt 是 0', async () => {
    const t = ev.settle;
    const got = await settleFull({ contacts: 2, pours: 1, saves: 1, ate: true, late: false, jobs: '信达', hurt: 0 });
    const bad = linesProblems(got, wantLines(t, [['contacts', 2], ['ate', true], ['late', false], ['pours', 1], ['saves', 1]]));
    check(bad.length === 0 && problemsOf(b, site).length === 0, '3 jobs 是一个字（不是数组）、hurt 是 0：这两句都不出，没有报错', { 问题: bad, 实际: got });
  });

  // ---- 9 ?settle=7,12,4 ----
  await step('9 ?settle=', async () => {
    await b.goto(url(`event=${ID}&settle=7,12,4`));
    await waitReady(b);
    const s = await b.eval(`({ state: SH.state(), frames: document.querySelectorAll('iframe').length })`);
    check(s.state === 'settle' && await nums(b) === '7,12,4' && s.frames === 0, '9 ?event=…&settle=7,12,4：直接显示结算页，三个数是 7、12、4', { ...s, nums: await nums(b) });
    check(problemsOf(b, site).length === 0, '9 没有控制台错误', problemsOf(b, site));
  });
  await step('9 排版', async () => {
    await waitButtons(b);   // 都淡入完了再量
    await sameLook(b, '结算页', { title: 2, button: 2 });   // 题跋样式：没有面板；出处和标题一样时没有小字
    for (const [w, h] of [[1280, 720], [900, 600]]) {
      await b.resize(w, h);
      await sleep(150);
      const bad = await b.eval(LAYOUT_PROBLEMS);
      check(bad.length === 0, `9 结算页在 ${w}×${h} 上不挤、不出界、不重叠`, bad);
    }
    await b.resize(1280, 720);
  });
}

// 结算页排版有没有问题：返回问题列表（空 = 没问题）
const LAYOUT_PROBLEMS = `(() => {
  const r = e => e.getBoundingClientRect(), q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
  const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
  const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const out = [];
  const history = r(q('.sh-settle__history')), mine = r(q('.sh-settle__mine')), bar = r(q('.sh-settle__actions'));
  for (const [name, box] of [['右半边', history], ['左半边', mine], ['按钮', bar]]) if (!inside(box, view)) out.push(name + '出了窗口');
  if (!apart(history, mine)) out.push('左右两半重叠');
  if (!apart(bar, history) || !apart(bar, mine)) out.push('按钮压在面板上');
  all('.sh-settle__history > *, .sh-settle__col').forEach(e => { if (!inside(r(e), history)) out.push('右半边里的“' + e.textContent.slice(0, 8) + '”出了面板'); });
  all('.sh-settle__mine > *, .sh-settle__line').forEach(e => { if (!inside(r(e), mine)) out.push('左半边里的“' + e.textContent.slice(0, 8) + '”出了面板'); });
  // 左边一行一句：不折行；数字比别的字大，是左边最显眼的（字号最大，颜色是 #fff3d1）
  const size = e => parseFloat(getComputedStyle(e).fontSize);
  all('.sh-settle__line').forEach(e => { if (r(e).height > parseFloat(getComputedStyle(e).lineHeight) * 1.5) out.push('“' + e.textContent.slice(0, 8) + '”折成了两行'); });
  const numbers = all('.sh-settle__mine .sh-settle__num'), words = all('.sh-settle__mine .sh-settle__heading, .sh-settle__mine .sh-settle__line');
  const biggest = Math.max(0, ...words.map(size));
  numbers.forEach(e => {
    if (size(e) <= biggest) out.push('数字“' + e.textContent + '”不比左边别的字大（' + size(e) + 'px，别的字最大 ' + biggest + 'px）');
    if (getComputedStyle(e).color !== 'rgb(255, 243, 209)') out.push('数字“' + e.textContent + '”的颜色是 ' + getComputedStyle(e).color + '，应该是 #fff3d1');
  });
  const cols = all('.sh-settle__col').map(r);
  cols.forEach((c, i) => { if (i && !apart(c, cols[i - 1])) out.push('竖排第 ' + (i + 1) + ' 列和前一列重叠'); });
  if (document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1) out.push('页面出现了滚动');
  return out;
})()`;

// =============================================================
// 后备地图屏：临时站点里不放 B 的文件（同源网站上，缺的文件回 404）
// =============================================================
async function runFallback(b) {
  const site = makeSite(STUB, { withB: false });
  let server = null;
  try {
    server = await startServer({ root: site });
    group('后备地图屏', `== 后备地图屏（临时站点里不放 B 的文件），本机同源小网站 ${server.origin}，假关城 ==`);
    setEntry(site, 'town/index.html');
    await b.goto(server.origin + '/?event=' + ID);
    await step('后备 打开', async () => {
      await waitReady(b);
      const s = await b.eval(`({ fallback: !window.SH.MapScreen && !!document.querySelector('.sh-fallback'), state: SH.state(), text: document.body.innerText })`);
      const p = problemsOf(b, site);
      check(s.fallback && s.state === 'map' && s.text.includes('居庸七日') && p.length === 0,
        '后备 B 的文件都没有：用后备地图屏，列着“居庸七日”，没有控制台错误', { ...s, problems: p, missing: missingB(site) });
      // 这里没有 map/theme.css，只靠 map/shell.css 开头那一块：也要是关城那个样子
      await sameLook(b, '没有 theme.css 时的后备地图屏', { panel: 1, button: 1, title: 1, small: 1 });
    });
    await step('后备 入关', async () => {
      await clickText(b, '入关');
      await waitState(b, 'event');
      await b.evalIn('town/index.html', 'advance(1800)');
      await waitState(b, 'settle');
      check(await nums(b) === '3,5,2', '后备 点“入关”进关城，打完到结算页（3、5、2）', await nums(b));
      await waitButtons(b);
      await sameLook(b, '没有 theme.css 时的结算页', { title: 2, button: 2 });
    });
  } finally {
    if (server) await server.close();
    rmSync(site, { recursive: true, force: true });
  }
}

// =============================================================
// 开头和入口：开头那十秒（map/prologue.js）、事件卡上的“五分钟版”（content.js 的 entries）、慢机器上的动画
// =============================================================
const DEMO_RE = /(label: '五分钟版'[^}]*ready: )(true|false)/;
// 临时站点里把 content.js 的“五分钟版”开关拨成 on（不改仓库里的文件）
function setDemo(site, on) {
  const f = join(site, 'packs', ID, 'content.js');
  const s = readFileSync(f, 'utf8');
  if (!DEMO_RE.test(s)) throw new Error('content.js 里找不到“五分钟版”的 ready 开关');
  writeFileSync(f, s.replace(DEMO_RE, '$1' + on));
}
// 开头那一层现在的样子（没有这一层是 null）
const PRO_NOW = `(() => { const l = document.querySelector('.shp'); if (!l) return null;
  const cols = [...l.querySelectorAll('.shp__col')], q = l.querySelector('.shp__quote'), ref = l.querySelector('.shp__ref');
  const probe = document.createElement('div'); probe.className = 'sh-settle__quote'; document.body.appendChild(probe);
  const settleSize = parseFloat(getComputedStyle(probe).fontSize); probe.remove();
  const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2), cs = getComputedStyle(q);
  return {
    quote: cols.map(c => c.textContent).join(''), ref: ref ? ref.textContent : '', text: l.innerText.replace(/\\s+/g, ''),
    vertical: cols.length > 1 && cols.every(c => getComputedStyle(c).writingMode === 'vertical-rl'),
    rightToLeft: cols.every((c, i) => i === 0 || c.getBoundingClientRect().left < cols[i - 1].getBoundingClientRect().left),
    color: cs.color, font: cs.fontFamily, bodyFont: getComputedStyle(document.body).fontFamily,
    size: parseFloat(cs.fontSize), settleSize, spacing: getComputedStyle(cols[0]).letterSpacing,
    opacity: cols.map(c => +(+getComputedStyle(c).opacity).toFixed(2)),
    covers: !!hit && l.contains(hit),
    mapAnim: window.SH.MapScreen ? SH.MapScreen.debug.state().anim : null
  }; })()`;
// 每帧故意卡 300 毫秒（像每秒只有三帧的慢机器）；window.__slowStop = true 停下
const SLOW = `(() => { const block = () => { const t = performance.now(); while (performance.now() - t < 300) {}
  if (!window.__slowStop) requestAnimationFrame(block); }; requestAnimationFrame(block); return true; })()`;
const frameSrc = b => b.eval(`(() => { const f = document.querySelector('iframe.sh-host__frame'); return f ? f.getAttribute('src') : null; })()`);

async function runOpening(b, site, url) {
  setEntry(site, 'town/index.html');
  const real = await (async () => { await b.goto(url('noprologue=1')); await waitReady(b); return b.eval(`!!(window.SH && SH.MapScreen)`); })();
  const ev = await b.eval(`SH.events().find(e => e.id === ${J(ID)})`);
  const t = ev.settle;

  // ---- 开头那一层：出现、自己播完 ----
  await b.goto(url(''));
  const t0 = Date.now();
  await step('开头 出现', async () => {
    await waitReady(b);
    await sleep(Math.max(0, t0 + 1300 - Date.now()));   // 约 1.3 秒时看一眼
    const s = await b.eval(PRO_NOW);
    if (!s) return check(false, '开头 打开页面先铺满开头那一层', '页面上没有 .shp');
    const want = (t.historyQuote + t.historyRef).replace(/\s+/g, '');
    check(s.covers && s.mapAnim === null, '开头 打开页面先铺满开头那一层，山河图的开场还没开始', s);
    check(s.quote === t.historyQuote && s.ref === t.historyRef && s.text === want, '开头 上面只有那一句史书和出处（不写“点击跳过”之类）', s);
    check(s.vertical && s.rightToLeft, '开头 那一句竖排，从右往左一列一列', s);
    check(s.color === 'rgb(255, 243, 209)' && s.font === s.bodyFont && s.size > s.settleSize && (s.spacing === 'normal' || parseFloat(s.spacing) === 0),
      `开头 字是 #fff3d1、和界面同一套字体、比结算页那句大一档（${s.size}px，结算页 ${s.settleSize}px）、字距不拉开`, s);
    check(s.opacity[0] > 0.3 && s.opacity[s.opacity.length - 1] === 0, '开头 一列一列淡入（约 1.3 秒时第一列已经出来、最后一列还没出来）', s.opacity);
  });
  await step('开头 自己播完', async () => {
    let both = false, dot = null, gone = 0;
    for (;;) {
      const s = await b.eval(`({ layer: !!document.querySelector('.shp'), anim: window.SH.MapScreen ? SH.MapScreen.debug.state().anim : null,
        dot: (() => { const d = document.querySelector('.shp__dot'); if (!d || +getComputedStyle(d).opacity < 0.5) return null;
          const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })(),
        year: window.SH.MapScreen ? SH.MapScreen.yearPoint(${ev.year}) : null })`);
      if (s.layer && s.anim === 'intro') both = true;
      if (s.dot && !dot) dot = s;
      if (!s.layer) { gone = Date.now() - t0; break; }
      if (Date.now() - t0 > 20000) throw new Error('20 秒了开头那一层还在');
      await sleep(100);
    }
    check(gone >= 7800 && gone <= 10500, `开头 不点的话自己播完、这一层收掉（${(gone / 1000).toFixed(1)} 秒，要 8 到 10 秒）`, gone);
    if (real) {
      check(both, '开头 字缩成点的时候山河图的开场已经开始（两样同时）', both);
      check(!!dot && !!dot.year && Math.hypot(dot.dot.x - dot.year.x, dot.dot.y - dot.year.y) < 2,
        `开头 字缩成的点落在时间轴上 ${ev.year} 年的位置`, dot);
      await b.waitFor(`!SH.MapScreen.debug.state().anim`, { timeout: 8000, what: '山河图的开场播完' });
      const m = await mapState(b);
      check(!m.anim && !m.focus && !m.cardOpen && (await b.eval('SH.state()')) === 'map', '开头 播完以后是山河图开场播完的样子（全国、没有事件卡）', m);
    }
    check(problemsOf(b, site).length === 0 && !(await errorLine(b)), '开头 播完没有控制台错误、没有“出错了”', problemsOf(b, site));
  });

  // ---- 点一下跳过；跳过以后山河图正常；从结算页回山河不再播 ----
  await step('开头 点一下跳过', async () => {
    await b.goto(url(''));
    await waitReady(b);
    await sleep(1500);
    await b.clickAt({ x: 400, y: 300 });
    await sleep(300);
    const s = await b.eval(`({ layer: !!document.querySelector('.shp'), state: SH.state(), map: document.getElementById('sh-map').hidden === false,
      ms: window.SH.MapScreen ? SH.MapScreen.debug.state() : null })`);
    check(!s.layer && s.state === 'map' && s.map && (!s.ms || (!s.ms.anim && !s.ms.focus && !s.ms.cardOpen)),
      '开头 播到 1.5 秒时在任何地方点一下：这一层马上收掉，山河图直接是开场播完的样子', s);
  });
  if (real) await step('开头 缩点时点一下', async () => {
    await b.goto(url(''));
    await waitReady(b);
    await b.waitFor(`SH.MapScreen.debug.state().anim === 'intro' && !!document.querySelector('.shp')`, { timeout: 12000, what: '缩成点、山河图开场开始' });
    await b.clickAt({ x: 400, y: 300 });
    await sleep(300);
    const s = await b.eval(`({ layer: !!document.querySelector('.shp'), ms: SH.MapScreen.debug.state() })`);
    check(!s.layer && !s.ms.anim && !s.ms.focus, '开头 缩点、山河图开场正在播的时候点一下：这一层收掉，开场直接到结尾', s);
  });
  await step('开头 跳过以后', async () => {
    if (real) {
      await clickText(b, '定位可玩事件');
      await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '事件卡滑进来、“入关”点得到' });
      const m = await mapState(b);
      check(m.cardOpen && m.focus === ID && !m.anim, '开头 跳过以后山河图照常：点“定位可玩事件”，事件卡滑进来', m);
    }
    await clickText(b, '入关');
    await waitState(b, 'event');
    await b.evalIn('town/index.html', 'advance(1800)');
    await waitState(b, 'settle');
    await waitButtons(b);
    await b.clickAt('.sh-settle__back');
    await waitState(b, 'map', 3000);
    await sleep(800);
    const s = await b.eval(`({ layer: !!document.querySelector('.shp'), playing: SH.Prologue.playing(), map: document.getElementById('sh-map').hidden === false })`);
    check(!s.layer && !s.playing && s.map, '开头 进关城打完、从结算页“回到山河”：开头不再播', s);
    check(problemsOf(b, site).length === 0 && !(await errorLine(b)), '开头 这一路没有控制台错误、没有“出错了”', problemsOf(b, site));
  });

  // ---- 事件包移走：拿不到史书原文，不播开头 ----
  const packDir = join(site, 'packs', ID), away = join(site, '_pack-away');
  renameSync(packDir, away);
  try {
    await step('开头 事件包移走', async () => {
      await b.goto(url(''));
      await waitReady(b);
      const s = await b.eval(`({ layer: !!document.querySelector('.shp'), state: SH.state(), map: document.getElementById('sh-map').hidden === false })`);
      check(!s.layer && s.state === 'map' && s.map, '开头 事件包移走（拿不到史书原文）：不播开头，直接进山河图', s);
    });
  } finally {
    renameSync(away, packDir);
  }

  // ---- 事件卡上的“五分钟版” ----
  const base = `town/index.html?pack=${ID}&v=${encodeURIComponent(ev.version)}`;
  setDemo(site, false);   // content.js 里现在默认是开着的（codex f9a42ee 启用了五分钟版），先关上测“关着”
  await step('入口 开关关着', async () => {
    await b.goto(url('event=' + ID));
    await waitReady(b);
    await b.waitFor(markJs('入关'), { timeout: CARD_WAIT, what: '事件卡停稳' });
    const s = await b.eval(`({ text: document.body.innerText, enters: [...document.querySelectorAll('.shm-enter, .sh-fallback__item .sh-btn')].map(e => e.textContent) })`);
    check(!s.text.includes('五分钟版') && s.enters.join(',') === '入关', '入口 “五分钟版”开关关着（ready: false）：只有“入关”，看不到“五分钟版”', s.enters);
  });
  setDemo(site, true);
  try {
    await step('入口 开关开着', async () => {
      await b.goto(url('event=' + ID));
      await waitReady(b);
      await b.waitFor(markJs('五分钟版'), { timeout: CARD_WAIT, what: '事件卡上出现点得到的“五分钟版”' });
      if (real) {
        const s = await b.eval(`(() => { const bs = [...document.querySelectorAll('.shm-card-actions .sh-btn')].filter(e => e.getClientRects().length);
          const look = e => { const c = getComputedStyle(e); return [c.backgroundColor, c.color, c.borderTopColor, c.paddingTop, c.paddingLeft, c.fontSize, c.fontFamily, e.className].join('|'); };
          return { order: bs.map(e => e.textContent), same: bs.length > 2 && look(bs[0]) === look(bs[1]) }; })()`);
        check(s.order.join(',') === '入关,五分钟版,史料' && s.same, '入口 开关开着：“入关”旁边是“五分钟版”，长相和“入关”一模一样', s);
        await sameLook(b, '事件卡（两个入口）', { panel: 1, button: 4 });
      }
      await clickText(b, '五分钟版');
      await b.waitFor(`document.querySelector('iframe.sh-host__frame')`, { timeout: 4000, what: '出现关城的 iframe' });
      const src1 = await frameSrc(b);
      check(src1 === base + '&pace=demo', `入口 点“五分钟版”：iframe 的地址带 pace=demo（${src1}）`, src1);
      await waitState(b, 'event');
      await b.evalIn('town/index.html', 'advance(1800)');
      await waitState(b, 'settle');
      await waitButtons(b);
      await b.clickAt('.sh-settle__again');
      await b.waitFor(`document.querySelector('iframe.sh-host__frame') && !document.querySelector('.sh-settle')`, { timeout: 3000, what: '重新出现关城 iframe' });
      const src2 = await frameSrc(b);
      check(src2 === src1, '入口 “再守一次”用上一次进来时的同一个地址（还带 pace=demo）', src2);
      await waitState(b, 'event');
      await b.evalIn('town/index.html', 'advance(1800)');
      await waitState(b, 'settle');
      await waitButtons(b);
      await b.clickAt('.sh-settle__back');
      await waitState(b, 'map', 3000);
      await clickText(b, '入关');
      await b.waitFor(`document.querySelector('iframe.sh-host__frame')`, { timeout: 4000, what: '出现关城的 iframe' });
      const src3 = await frameSrc(b);
      check(src3 === base, '入口 回到山河再点“入关”：地址不带 pace=demo', src3);
      await waitState(b, 'event');
      check(problemsOf(b, site).length === 0, '入口 这一路没有控制台错误', problemsOf(b, site));
    });
  } finally {
    setDemo(site, false);
  }

  // ---- 慢机器：每帧故意卡 300 毫秒，按时间播的动画仍按真实时间播完 ----
  if (real) await step('慢 定位', async () => {
    await b.goto(url('noprologue=1'));
    await waitReady(b);
    await b.waitFor(`!SH.MapScreen.debug.state().anim`, { timeout: 20000, what: '开场播完' });
    await b.eval(SLOW);
    const t1 = Date.now();
    await b.eval(`SH.MapScreen.locate(${J(ID)}); true`);
    await b.waitFor(`!SH.MapScreen.debug.state().anim`, { timeout: 20000, what: '定位播完' });
    const ms = Date.now() - t1;
    await b.eval('window.__slowStop = true');
    check(ms < 4800, `慢 每帧卡 300 毫秒时，定位（3.2 秒）${(ms / 1000).toFixed(1)} 秒播完（按真实时间走，不被帧数拖长）`, ms);
  });
  await step('慢 开头', async () => {
    await b.goto(url(''));
    const t1 = Date.now();
    await b.eval(SLOW);
    await waitReady(b);
    await b.waitFor(`!document.querySelector('.shp') && (!window.SH.MapScreen || !SH.MapScreen.debug.state().anim)`, { timeout: 30000, what: '开头和山河图的开场都播完' });
    const ms = Date.now() - t1;
    await b.eval('window.__slowStop = true');
    check(ms < 10500, `慢 每帧卡 300 毫秒时，开头加山河图开场 ${(ms / 1000).toFixed(1)} 秒播完（开头约 8.5 秒、开场在它里面开始，不被帧数拖长）`, ms);
  });
}

// “五分钟版”在后备地图屏上（临时站点里不放 B 的文件，同源网站）
async function runEntriesFallback(b) {
  const site = makeSite(STUB, { withB: false });
  let server = null;
  try {
    server = await startServer({ root: site });
    group('入口 后备地图屏', `== “五分钟版”入口，后备地图屏（不放 B 的文件），本机同源小网站 ${server.origin}，假关城 ==`);
    setEntry(site, 'town/index.html');
    setDemo(site, true);
    await step('后备 两个入口', async () => {
      await b.goto(server.origin + '/?event=' + ID);
      await waitReady(b);
      await b.waitFor(markJs('五分钟版'), { timeout: 8000, what: '后备地图屏上出现点得到的“五分钟版”' });
      const s = await b.eval(`(() => { const bs = [...document.querySelectorAll('.sh-fallback__item .sh-btn')], r = bs.map(e => e.getBoundingClientRect());
        return { text: bs.map(e => e.textContent).join(','), apart: r.length === 2 && (r[0].right <= r[1].left || r[1].right <= r[0].left) }; })()`);
      check(s.text === '入关,五分钟版' && s.apart, '后备 开关开着：后备地图屏上也是“入关”“五分钟版”两个，并排不重叠', s);
      await sameLook(b, '后备地图屏（两个入口）', { panel: 1, button: 2 });
      await clickText(b, '五分钟版');
      await b.waitFor(`document.querySelector('iframe.sh-host__frame')`, { timeout: 4000, what: '出现关城的 iframe' });
      const src = await frameSrc(b);
      check(/[?&]pace=demo$/.test(src || ''), '后备 点“五分钟版”：iframe 的地址带 pace=demo', src);
      check(problemsOf(b, site).length === 0, '后备 没有控制台错误', problemsOf(b, site));
    });
  } finally {
    if (server) await server.close();
    rmSync(site, { recursive: true, force: true });
  }
}

// 真关城现在的 <style> 算出来的样子，和照抄的 TOWN_CSS 一样吗（不一样就是那边改了，map/theme.css、shell.css 要跟着改）
async function townLookSame(b, townDir) {
  const html = readFileSync(join(townDir, 'index.html'), 'utf8');
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n');
  const now = await townLook(b, css);
  const bad = [];
  for (const k of Object.keys(LOOK)) for (const p of k === 'title' ? [...LOOK.title, 'fontSize'] : LOOK[k])
    if (now[k][p] !== TOWN_LOOK[k][p]) bad.push(`关城的${LOOK_NAME[k]} ${p} 现在是 ${now[k][p]}，照抄的是 ${TOWN_LOOK[k][p]}`);
  check(bad.length === 0, '统一 真关城现在的面板、按钮、字的样子，和 map/theme.css 照抄的（f7678e4）一样', bad);
}

// =============================================================
// 第 10 项：真的关城
// =============================================================
async function runRealTown(b, site, url) {
  await b.goto(url('noprologue=1'));
  await waitReady(b);
  const gl = await b.eval(`(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); })()`);
  if (!gl) return skip('10 真的关城', '无头 Edge 起不来 WebGL');
  await b.goto(url('event=' + ID));
  await waitReady(b);
  const opened = await step('10 进真的关城', async () => {
    await clickText(b, '入关');
    await waitState(b, 'event', 40000);
    return true;
  });
  if (!opened) return;
  check(true, '10 真的关城打开了（状态 event）');
  const has = await b.evalIn('town/index.html', `(() => { let r = false; try { r = !!renderer; } catch (e) {} return { advance: typeof advance, renderer: r }; })()`);
  if (has.advance !== 'function') return check(false, '10 关城里有 advance(dt)', has);
  if (!has.renderer) return skip('10 真的关城的结算', '关城里的 WebGL 渲染器没有建起来');
  // 整局由 quest/runner.js 推进（倒计时到 0 是整局重来，不再是拨钟到 30:00 结束）：说两句话以后直接跳到“结尾”那一段
  const v = await b.evalIn('town/index.html', `(() => {
    try { request(people[0]); closeBox(); request(people[1]); closeBox(); } catch (e) {}
    const jumped = typeof Quest === 'object' && Quest.jump('结尾');
    return { jumped: jumped, contacts: seen.size, pours: pours, saves: saves, phase: phase, origin: location.origin, selfOrigin: self.origin }; })()`);
  info(`关城里：相识 ${v.contacts}、送水 ${v.pours}、护墙 ${v.saves}（先在关城里和两个人说了话）`);
  let got = true;
  try { await waitState(b, 'settle', 8000); } catch { got = false; }
  if (!got) {
    let hint = '';
    if (v.origin === 'file://' && v.selfOrigin === 'null') hint = '原因多半是：关城用 location.origin 当 postMessage 的目标；file:// 下 location.origin 是 "file://"，'
      + '浏览器把消息丢了。town.js 里写成 location.protocol === "file:" ? "*" : location.origin（或者 self.origin === "null" ? "*" : location.origin）就行。';
    check(false, '10 Quest.jump("结尾") 以后父页收到 finishEvent、显示结算页', `8 秒还没到结算页（状态 ${await b.eval('SH.state()')}，跳到结尾：${v.jumped}）。${hint}`);
  } else {
    const n = await nums(b);
    check(n === `${v.contacts},${v.pours},${v.saves}`, `10 结算页的三个数（${n}）等于关城里的 seen.size、pours、saves`, { 结算页: n, 关城: v });
  }
  // file:// 下浏览器不许加载模块脚本（town/v1.js 是 type=module）：关城退回原来的守卒照常能玩，这一条记作已知限制；别的报错照样算。
  const fileModule = p => /^浏览器日志：Access to script at 'file:\/\/\/[^']*\/town\/v1\.js' from origin 'null' has been blocked by CORS policy/.test(p);
  const probs = problemsOf(b, site).filter(p => !fileModule(p));
  check(probs.length === 0, '10 外壳和关城里都没有控制台错误（file:// 下 v1.js 模块被挡是已知限制，不算）', probs);
}

// =============================================================
// 第 8 项：事件包清单
// =============================================================
function runPack(args) {
  const r = spawnSync(process.execPath, [join(REPO, 'tools', 'pack.mjs'), ...args], { encoding: 'utf8', windowsHide: true });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function packChecks() {
  const r1 = runPack(['--check']);
  check(r1.code === 0, '8 仓库里 node tools/pack.mjs --check：清单和文件一致', r1.out);
  for (const line of r1.out.trim().split('\n')) info(line.trim());
  const tmp = mkdtempSync(join(tmpdir(), 'shanheji-pack-'));
  try {
    const m = JSON.parse(readFileSync(join(REPO, 'packs', ID, 'manifest.json'), 'utf8'));
    cpSync(join(REPO, 'packs'), join(tmp, 'packs'), { recursive: true });
    for (const r of m.roots || []) {
      const src = join(REPO, ...r.split('/'));
      if (existsSync(src) && !existsSync(join(tmp, ...r.split('/')))) cpSync(src, join(tmp, ...r.split('/')), { recursive: true });
    }
    const pack = join(tmp, 'packs', ID);
    check(runPack(['--check', '--root', tmp]).code === 0, '8 复制出来的一份：--check 也一致');

    const flip = (file, what) => {
      const orig = readFileSync(file);
      const buf = Buffer.from(orig);
      buf[0] = buf[0] === 0x2f ? 0x2a : 0x2f;   // 第一个字节：'/' ↔ '*'
      writeFileSync(file, buf);
      const r = runPack(['--check', '--root', tmp]);
      writeFileSync(file, orig);
      check(r.code === 1 && r.out.includes(what), `8 故意改 ${what} 的一个字节：--check 发现了（退出码 1）`, r);
    };
    flip(join(pack, 'content.js'), 'content.js');
    flip(join(pack, 'manifest.js'), 'manifest.js');
    writeFileSync(join(pack, 'extra.txt'), 'x');
    const r4 = runPack(['--check', '--root', tmp]);
    rmSync(join(pack, 'extra.txt'));
    check(r4.code === 1 && r4.out.includes('extra.txt'), '8 多了一个文件：--check 发现了', r4);

    const r5 = runPack(['--root', tmp, '--time', '2026-12-18T10:30:00Z']);
    const m2 = JSON.parse(readFileSync(join(pack, 'manifest.json'), 'utf8'));
    const keep = k => !['files', 'totalBytes', 'generated'].includes(k);
    const same = JSON.stringify(Object.keys(m).filter(keep).map(k => [k, m[k]])) === JSON.stringify(Object.keys(m2).filter(keep).map(k => [k, m2[k]]));
    const r6 = runPack(['--check', '--root', tmp]);
    check(r5.code === 0 && m2.generated === '2026-12-18T10:30:00Z' && same && r6.code === 0 && JSON.stringify(m2.files) === JSON.stringify(m.files),
      '8 重新生成（--time 2026-12-18T10:30:00Z）：别的字段原样保留，files 和仓库里的一样，之后 --check 一致', { r5, r6, generated: m2.generated, same });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// =============================================================
// 截图
// =============================================================
async function shots(outDir) {
  const out = resolve(outDir);
  mkdirSync(out, { recursive: true });
  const site = makeSite(STUB);
  let server = null, b = null;
  try {
    server = await startServer({ root: site });
    b = await openBrowser({ width: 1280, height: 720, scale: 2 });
    const files = [join(out, '1-map.png'), join(out, '2-curtain.png'), join(out, '3-settle.png')];
    setEntry(site, 'town/index.html');
    await b.goto(server.origin + '/?noprologue=1');
    await waitReady(b);
    await sleep(1500);
    await b.shot(files[0]);

    setEntry(site, 'town/index.html?mode=silent');   // 关城一直不 load：幕布停在那里
    await b.goto(server.origin + '/?event=' + ID);
    await waitReady(b);
    await b.eval('SH.Host.timeoutMs = 60000');
    await clickText(b, '入关');
    await b.waitFor(`document.querySelector('.sh-curtain')`, { timeout: 3000, what: '出现幕布' });
    await sleep(1200);
    await b.shot(files[1]);

    setEntry(site, 'town/index.html');
    await b.goto(server.origin + `/?event=${ID}&settle=7,12,4`);
    await waitReady(b);
    await b.waitFor(`!!document.querySelector('.sh-settle__actions') && ${CSS_IDLE}`, { timeout: 15000, what: '结算页都淡入完' });
    await b.shot(files[2]);
    const p = problemsOf(b, site);
    for (const f of files) console.log(f);
    if (p.length) { console.log('截图时有控制台错误：' + JSON.stringify(p)); return 1; }
    return 0;
  } finally {
    if (b) await b.close();
    if (server) await server.close();
    rmSync(site, { recursive: true, force: true });
  }
}

// =============================================================
function parseArgs(argv) {
  const o = { town: null, fallback: false, shot: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === 'shot') { o.shot = argv[++i]; if (!o.shot) throw new Error('shot 后面要跟输出文件夹'); }
    else if (a === '--town') { o.town = argv[++i]; if (!o.town) throw new Error('--town 后面要跟 town 文件夹'); o.town = resolve(o.town); }
    else if (a === '--fallback') o.fallback = true;
    else throw new Error('不认识的参数：' + a);
  }
  return o;
}

async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); return 1; }
  if (o.shot) return shots(o.shot);
  if (o.town && !existsSync(join(o.town, 'index.html'))) { console.error('--town 给的文件夹里没有 index.html：' + o.town); return 1; }
  const town = o.town || (existsSync(join(REPO, 'town', 'index.html')) ? join(REPO, 'town') : null);

  const absentB = missingB(REPO);
  console.log('外壳自测：' + REPO);
  console.log(o.fallback ? 'B 的文件：这次不放进临时站点（--fallback），用后备地图屏'
    : absentB.length ? `仓库里还没有 B 的这些文件：${absentB.join('、')}` : 'B 的文件都在');
  console.log('真的关城：' + (town || '没有（仓库里没有 town/index.html，也没给 --town），第 10 项不跑'));

  const cleanups = [];
  try {
    const site = makeSite(STUB, { withB: !o.fallback });
    cleanups.push(() => rmSync(site, { recursive: true, force: true }));
    const b = await openBrowser({ width: 1280, height: 720 });
    cleanups.push(() => b.close());
    const fileUrl = dir => q => pathToFileURL(join(dir, 'index.html')).href + (q ? '?' + q : '');
    TOWN_LOOK = await townLook(b, TOWN_CSS);

    group('file://', '== file://（双击打开的情况），假关城 ==');
    await runShell(b, site, fileUrl(site));
    group('开头和入口 file://', '== 开头那十秒、“五分钟版”入口、慢机器（file://，假关城） ==');
    await runOpening(b, site, fileUrl(site));

    const server = await startServer({ root: site });
    cleanups.push(() => server.close());
    group('同源网站', `== 本机同源小网站 ${server.origin}，假关城 ==`);
    await runShell(b, site, q => server.origin + '/' + (q ? '?' + q : ''));
    group('开头和入口 同源网站', `== 开头那十秒、“五分钟版”入口、慢机器（本机同源小网站 ${server.origin}，假关城） ==`);
    await runOpening(b, site, q => server.origin + '/' + (q ? '?' + q : ''));

    if (!o.fallback) await runFallback(b);
    if (!o.fallback) await runEntriesFallback(b);

    group('清单', '== 事件包清单（tools/pack.mjs） ==');
    packChecks();

    if (town) {
      const site2 = makeSite(town, { withB: !o.fallback });
      cleanups.push(() => rmSync(site2, { recursive: true, force: true }));
      group('真关城 样子', `== 真的关城（${town}）的界面样子 ==`);
      await step('统一 真关城的样子', () => townLookSame(b, town));
      group('真关城 file://', `== 真的关城（${town}），file:// ==`);
      await runRealTown(b, site2, fileUrl(site2));
      const server2 = await startServer({ root: site2 });
      cleanups.push(() => server2.close());
      group('真关城 同源网站', `== 真的关城，本机同源小网站 ${server2.origin} ==`);
      await runRealTown(b, site2, q => server2.origin + '/' + (q ? '?' + q : ''));
    }
  } catch (e) {
    check(false, '自测没能跑完', (e && e.stack) || e);
  } finally {
    while (cleanups.length) { try { await cleanups.pop()(); } catch { /* 已经关了 */ } }
  }

  const groups = [...new Set(results.map(r => r.group))];
  const part = g => {
    const rs = results.filter(r => r.group === g);
    const pass = rs.filter(r => r.ok === true).length, fail = rs.filter(r => r.ok === false).length, sk = rs.filter(r => r.ok === null).length;
    return `${g} ${rs.length} 项（过 ${pass}${fail ? `，✗ ${fail}` : ''}${sk ? `，跳过 ${sk}` : ''}）`;
  };
  const fail = results.filter(r => r.ok === false).length;
  const pass = results.filter(r => r.ok === true).length;
  const sk = results.filter(r => r.ok === null).length;
  console.log('\n' + groups.map(part).join('；'));
  console.log(`总结：共 ${results.length} 项，通过 ${pass}，失败 ${fail}，跳过 ${sk}。${fail ? '有没通过的，见上面的 ✗。' : '全过。'}`);
  return fail ? 1 : 0;
}

process.exitCode = await main();
