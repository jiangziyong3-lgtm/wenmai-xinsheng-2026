// =============================================================
// 自测用的无头浏览器：在后台开电脑上的 Edge（找不到就用 Chrome），用远程调试（CDP）控制它。
// 不弹窗口、不出声；用一个新建的临时用户目录；关的时候先让浏览器自己正常退出，
// 等不到再按自己开的进程号强关，最后删掉临时用户目录。只用 Node 自带的模块（Node 22 以上自带 WebSocket）。
//
// 只给 tools/check.mjs 用：
//   import { openBrowser } from './cdp.mjs';
//   const b = await openBrowser({ width: 1280, height: 720, scale: 1 });
//   await b.goto('file:///…/index.html');            // 打开网址，等页面 load
//   await b.eval('SH.state()');                       // 在页面里执行 JS，拿回结果
//   await b.evalIn('town/index.html', 'advance(1)');  // 在网址里带这段字的 iframe 里执行 JS
//   await b.waitFor('SH.ready === true');             // 反复执行，直到结果为真（超时就抛错）
//   await b.clickAt('.sh-btn');                       // 用真的鼠标事件点这个元素的正中
//   await b.key('w');                                 // 往当前有焦点的地方按一下键
//   await b.shot('a.png');                            // 截图
//   await b.capture(0.25);                            // 截图拿回 PNG 的 Buffer（可以按比例缩小）
//   await b.listenerTypes('window');                  // 这个对象上挂着哪些事件监听（['message', 'focus', …]）
//   await b.resize(900, 600);                         // 改窗口大小（第三个参数可以另给像素比，不给就用开的时候的）
//   await b.mouse('mouseMoved', x, y, { buttons: 1 }); // 发一个原始的鼠标事件（拖动、滚轮：'mouseWheel' 加 { deltaY }）
//   b.problems() / b.failedLoads()                    // 控制台错误和未捕获的异常 / 加载失败的文件
//   await b.close();
// 环境变量 BROWSER_PATH 可以指定浏览器在哪。
// =============================================================
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
].filter(Boolean);

function alivePid(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
// 只按自己开的进程号关（连同它的子进程）
function forceKill(pid) {
  if (!pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else { try { process.kill(pid, 'SIGKILL'); } catch { /* 已经退了 */ } }
}

// 远程调试的 WebSocket 连接：一个连接管整个浏览器，页面用 flatten 模式的 sessionId
function connect(url) {
  return new Promise((ok, bad) => {
    const ws = new WebSocket(url);
    let id = 0;
    const waiting = new Map(), listeners = new Set();
    ws.onopen = () => ok({
      send(method, params = {}, sessionId, timeout = 30000) {
        return new Promise((res, rej) => {
          const n = ++id;
          const timer = setTimeout(() => { waiting.delete(n); rej(new Error(`${method}：浏览器 ${timeout / 1000} 秒没回应`)); }, timeout);
          waiting.set(n, { res, rej, timer, method });
          try { ws.send(JSON.stringify(sessionId ? { id: n, method, params, sessionId } : { id: n, method, params })); }
          catch (e) { clearTimeout(timer); waiting.delete(n); rej(e); }
        });
      },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      close() { try { ws.close(); } catch { /* 已经断了 */ } },
    });
    ws.onerror = () => bad(new Error('连不上浏览器的远程调试：' + url));
    ws.onmessage = ev => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id) {
        const w = waiting.get(msg.id);
        if (!w) return;
        waiting.delete(msg.id);
        clearTimeout(w.timer);
        if (msg.error) w.rej(new Error(`${w.method}：${msg.error.message}`)); else w.res(msg.result);
      } else if (msg.method) for (const fn of [...listeners]) fn(msg);
    };
    ws.onclose = () => {
      for (const w of waiting.values()) { clearTimeout(w.timer); w.rej(new Error(`${w.method}：远程调试连接断了`)); }
      waiting.clear();
    };
  });
}

// 普通字母、数字键的按键参数
function keyParams(key) {
  const upper = key.length === 1 ? key.toUpperCase() : key;
  const code = /^[a-z]$/i.test(key) ? 'Key' + upper : /^[0-9]$/.test(key) ? 'Digit' + key : key;
  const vk = key.length === 1 ? upper.charCodeAt(0) : 0;
  return { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
}

// 开一个无头浏览器。返回操作它的一组函数（见文件开头）。
export async function openBrowser({ width = 1280, height = 720, scale = 1, extraArgs = [] } = {}) {
  const exe = BROWSERS.find(p => existsSync(p));
  if (!exe) throw new Error('没找到 Edge 或 Chrome（可以用环境变量 BROWSER_PATH 指定）');
  const profile = mkdtempSync(join(tmpdir(), 'shanheji-browser-'));
  const portFile = join(profile, 'DevToolsActivePort');   // --remote-debugging-port=0：浏览器自己挑端口，写进这个文件
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-sync', '--mute-audio',
    '--disable-background-networking', '--disable-component-update', '--disable-extensions',
    '--disable-domain-reliability', '--no-pings', `--window-size=${width},${height}`, ...extraArgs];
  if (/msedge\.exe$/i.test(exe)) args.push('--edge-skip-compat-layer-relaunch');
  args.push('about:blank');
  const proc = spawn(exe, args, { stdio: 'ignore', windowsHide: true });
  let exited = false;
  proc.once('exit', () => { exited = true; });
  proc.on('error', () => { exited = true; });

  const removeProfile = async () => {
    for (let i = 0; i < 20; i++) {
      try { rmSync(profile, { recursive: true, force: true }); return; } catch { await sleep(250); }   // 文件可能还被占着
    }
  };

  let port = 0, wsPath = '';
  for (let i = 0; i < 300 && !port; i++) {
    try {
      const [p, w] = readFileSync(portFile, 'utf8').split(/\r?\n/);
      if (Number(p) > 0 && w) { port = Number(p); wsPath = w; break; }
    } catch { /* 还没写好 */ }
    if (exited && i > 20) break;
    await sleep(100);
  }
  if (!port) {
    if (!exited) forceKill(proc.pid);
    await removeProfile();
    throw new Error(exited ? '浏览器一开就退出了' : '浏览器 30 秒还没开好');
  }
  const cdp = await connect(`ws://127.0.0.1:${port}${wsPath}`);
  let pid = proc.pid;
  try {
    const r = await cdp.send('SystemInfo.getProcessInfo', {}, undefined, 5000);
    const b = r.processInfo.find(x => x.type === 'browser');
    if (b && b.id) pid = b.id;
  } catch { /* 用 spawn 的进程号 */ }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    cdp.send('Browser.close', {}, undefined, 10000).catch(() => {});   // 先让它自己正常退出
    let normal = false;
    for (let i = 0; i < 100; i++) {
      if (!alivePid(pid) && (exited || !alivePid(proc.pid))) { normal = true; break; }
      await sleep(100);
    }
    cdp.close();
    if (!normal) {
      forceKill(pid);
      if (pid !== proc.pid) forceKill(proc.pid);
      for (let i = 0; i < 50 && (alivePid(pid) || alivePid(proc.pid)); i++) await sleep(100);
    }
    await sleep(300);   // 等子进程也退干净，再删用户目录
    await removeProfile();
  }

  try {
    let targetId = null;
    for (let i = 0; i < 50 && !targetId; i++) {
      const { targetInfos } = await cdp.send('Target.getTargets');
      const t = targetInfos.find(x => x.type === 'page');
      if (t) targetId = t.targetId; else await sleep(100);
    }
    if (!targetId) ({ targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }));
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params = {}, timeout) => cdp.send(method, params, sessionId, timeout);

    // ---- 记下：各个框架（主页面、iframe）的网址和它们的 JS 执行环境；控制台错误；加载失败 ----
    const frames = new Map();     // frameId → { url, parentId }
    const contexts = new Map();   // frameId → 默认执行环境的 id
    const requests = new Map();   // requestId → url
    let mainFrameId = null;
    let problems = [], failed = [];
    const short = s => String(s || '').slice(0, 400);
    cdp.on(msg => {
      if (msg.sessionId !== sessionId) return;
      const p = msg.params || {};
      switch (msg.method) {
        case 'Page.frameNavigated':
          frames.set(p.frame.id, { url: p.frame.url, parentId: p.frame.parentId || null });
          if (!p.frame.parentId) mainFrameId = p.frame.id;
          break;
        case 'Page.frameDetached':
          frames.delete(p.frameId); contexts.delete(p.frameId);
          break;
        case 'Runtime.executionContextCreated': {
          const aux = p.context.auxData || {};
          if (aux.isDefault && aux.frameId) contexts.set(aux.frameId, p.context.id);
          break;
        }
        case 'Runtime.executionContextDestroyed':
          for (const [f, id] of contexts) if (id === p.executionContextId) contexts.delete(f);
          break;
        case 'Runtime.executionContextsCleared':
          contexts.clear();
          break;
        case 'Runtime.exceptionThrown': {
          const d = p.exceptionDetails || {};
          problems.push('未捕获的异常：' + short((d.exception && d.exception.description) || d.text) + (d.url ? ' @ ' + d.url : ''));
          break;
        }
        case 'Runtime.consoleAPICalled':
          if (p.type === 'error' || p.type === 'assert') problems.push('console.error：' + short(p.args.map(a => a.value ?? a.description).join(' ')));
          break;
        case 'Log.entryAdded':
          // 网络类的（文件没找到、404）单独记在 failed 里；别的错误（安全策略拦下的等）算问题
          if (p.entry.level === 'error' && p.entry.source !== 'network') problems.push('浏览器日志：' + short(p.entry.text) + (p.entry.url ? ' @ ' + p.entry.url : ''));
          break;
        case 'Network.requestWillBeSent':
          requests.set(p.requestId, p.request.url);
          break;
        case 'Network.responseReceived':
          if (p.response.status >= 400) failed.push({ url: p.response.url, why: 'HTTP ' + p.response.status });
          break;
        case 'Network.loadingFailed':   // 文件没找到、被拦下（canceled = 页面自己不要了，比如 iframe 被移除）
          failed.push({ url: requests.get(p.requestId) || '?', why: [p.errorText, p.blockedReason].filter(Boolean).join(' '), canceled: !!p.canceled });
          break;
      }
    });

    await page('Page.enable');
    await page('Runtime.enable');
    await page('Log.enable');
    await page('Network.enable');
    await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    await page('Emulation.setFocusEmulationEnabled', { enabled: true });   // 无头模式下也按“窗口有焦点”处理
    try { mainFrameId = (await page('Page.getFrameTree')).frameTree.frame.id; } catch { /* 等 frameNavigated */ }

    const unwrap = (r, what) => {
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error(`${what}执行出错：` + ((d.exception && d.exception.description) || d.text));
      }
      return r.result.value;
    };

    const api = {
      profile,
      // 打开网址，等主页面 load；清掉上一页的错误记录
      async goto(url, timeout = 30000) {
        problems = []; failed = [];
        let off, timer;
        const loaded = new Promise((ok, bad) => {
          off = cdp.on(m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') ok(); });
          timer = setTimeout(() => bad(new Error(`打开 ${url}：${timeout / 1000} 秒还没好`)), timeout);
        });
        try {
          const r = await page('Page.navigate', { url });
          if (r.errorText) throw new Error(`打不开 ${url}：${r.errorText}`);
          await loaded;
        } finally { off(); clearTimeout(timer); }
        await sleep(100);   // 等迟到的事件
      },
      // 在主页面里执行一段 JS（可以返回 Promise），拿回结果
      async eval(expr) {
        return unwrap(await page('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), '页面里');
      },
      // 网址里带 urlPart 的 iframe（不算主页面）现在有没有、网址是什么
      frameUrl(urlPart) {
        let found = null;
        for (const [id, f] of frames) if (id !== mainFrameId && f.url.includes(urlPart) && contexts.has(id)) found = f.url;
        return found;
      },
      // 在网址里带 urlPart 的 iframe 里执行一段 JS
      async evalIn(urlPart, expr) {
        let ctx = null;
        for (const [id, f] of frames) if (id !== mainFrameId && f.url.includes(urlPart) && contexts.has(id)) ctx = contexts.get(id);
        if (ctx == null) throw new Error('找不到网址里带 ' + urlPart + ' 的 iframe');
        return unwrap(await page('Runtime.evaluate', { expression: expr, contextId: ctx, returnByValue: true, awaitPromise: true }), 'iframe 里');
      },
      // 反复执行 expr（主页面里，或 frame 给了就在那个 iframe 里），直到结果为真；返回那个结果
      async waitFor(expr, { timeout = 8000, every = 50, frame = null, what = expr } = {}) {
        const end = Date.now() + timeout;
        let last;
        for (;;) {
          try { last = frame ? await api.evalIn(frame, expr) : await api.eval(expr); if (last) return last; }
          catch (e) { last = e.message; }
          if (Date.now() > end) throw new Error(`等了 ${timeout / 1000} 秒：${what}（最后一次：${JSON.stringify(last)}）`);
          await sleep(every);
        }
      },
      // 用真的鼠标事件点一下：selector 是主页面里的 CSS 选择器（点它的正中），或者 {x, y}
      async clickAt(target) {
        let pt = target;
        if (typeof target === 'string') {
          pt = await api.eval(`(() => { const el = document.querySelector(${JSON.stringify(target)}); if (!el) return null;
            const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
          if (!pt) throw new Error('页面上没有 ' + target);
        }
        const base = { x: pt.x, y: pt.y, button: 'left', clickCount: 1 };
        await page('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
        await page('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
        await page('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base });
      },
      // 往当前有焦点的地方按一下键（字母、数字键）
      async key(k) {
        const kp = keyParams(k);
        await page('Input.dispatchKeyEvent', { type: 'keyDown', ...kp, text: k.length === 1 ? k : undefined });
        await page('Input.dispatchKeyEvent', { type: 'keyUp', ...kp });
      },
      // 改窗口大小（CSS 像素）；s 是像素比，不给就用开浏览器时的
      async resize(w, h, s = scale) {
        await page('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: s, mobile: false });
      },
      // 原始的鼠标事件：type 是 mousePressed / mouseMoved / mouseReleased / mouseWheel，extra 里放 button、buttons、deltaY 等
      async mouse(type, x, y, extra = {}) {
        await page('Input.dispatchMouseEvent', { type, x, y, ...extra });
      },
      // 主页面里 expr 求出的那个对象（比如 window、document）上挂着哪些事件监听：类型名的数组
      async listenerTypes(expr) {
        const r = await page('Runtime.evaluate', { expression: expr, objectGroup: 'listeners' });
        try {
          if (!r.result || !r.result.objectId) return [];
          const { listeners } = await page('DOMDebugger.getEventListeners', { objectId: r.result.objectId });
          return listeners.map(l => l.type);
        } finally {
          await page('Runtime.releaseObjectGroup', { objectGroup: 'listeners' }).catch(() => {});
        }
      },
      // 截图，拿回 PNG 的 Buffer；scale 小于 1 时整个窗口按这个比例缩小了再截（连拍、缩小图用）
      async capture(scale = 1) {
        const p = { format: 'png' };
        if (scale !== 1) {
          const m = await api.eval('({ w: innerWidth, h: innerHeight })');
          p.clip = { x: 0, y: 0, width: m.w, height: m.h, scale };
        }
        const r = await page('Page.captureScreenshot', p, 60000);
        return Buffer.from(r.data, 'base64');
      },
      async shot(file) {
        writeFileSync(file, await api.capture());
      },
      problems: () => problems.slice(),
      failedLoads: () => failed.slice(),
      clearProblems() { problems = []; failed = []; },
      close,
    };
    return api;
  } catch (e) {
    await close();
    throw e;
  }
}
