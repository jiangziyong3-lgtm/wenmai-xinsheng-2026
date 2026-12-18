// =============================================================
// 录像工具 tools/record.mjs 专用的浏览器：开电脑上的 Edge（找不到就用 Chrome），用远程调试（CDP）控制它。
// 和 tools/cdp.mjs 不一样的两处（所以另写了这一个，cdp.mjs 只用不改）：
//   ① 可以开“有窗口、但窗口放在屏幕外面”的 Edge（无头模式下 WebGL 走软件、关城一顿一顿时用）；
//   ② 把原始的 CDP 交出来：录像要用 Page.startScreencast 收画面，还要另开一个页面把画面编成视频。
// 不出声（--mute-audio）；用新建的临时用户目录；关的时候先让浏览器自己正常退出，等不到再按自己开的进程号强关，
// 最后删掉临时用户目录。只用 Node 自带的模块（Node 22 以上自带 WebSocket）。
//
//   import { launchEdge } from './record/edge.mjs';
//   const edge = await launchEdge({ headless: true, width: 1280, height: 720 });   // headless: false = 屏幕外的窗口
//   const pg = await edge.page();                  // 浏览器开出来的第一个页面；edge.page(true) 另开一个新页面
//   await pg.goto(url);  await pg.eval('1+1');  await pg.evalIn('town/index.html', 'advance(1)');
//   await pg.waitFor('SH.ready === true', { timeout, frame });  await pg.click(x, y);
//   pg.send('Page.startScreencast', {...});  pg.on('Page.screencastFrame', p => …);  pg.problems();  await pg.close();
//   edge.gpu()                                     // WebGL 用的是什么（显卡名字），开好以后问一次
//   await edge.close();
// =============================================================
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

function alivePid(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
function forceKill(pid) {   // 只按自己开的进程号关（连同它的子进程）
  if (pid) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
}

// 屏幕外的位置：所有显示器拼起来的最左边再往左一个窗口宽、再空 400 像素
function offscreenX(width) {
  const r = spawnSync('powershell', ['-NoProfile', '-Command',
    'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SystemInformation]::VirtualScreen.Left'],
  { encoding: 'utf8', windowsHide: true, timeout: 20000 });
  const left = Number.parseInt((r.stdout || '').trim(), 10);
  return (Number.isFinite(left) ? left : 0) - width - 400;
}

function connect(url) {
  return new Promise((ok, bad) => {
    const ws = new WebSocket(url);
    let id = 0;
    const waiting = new Map(), listeners = new Set();
    ws.onopen = () => ok({
      send(method, params = {}, sessionId, timeout = 60000) {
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

export async function launchEdge({ headless = true, width = 1280, height = 720 } = {}) {
  const exe = BROWSERS.find(p => existsSync(p));
  if (!exe) throw new Error('没找到 Edge 或 Chrome（可以用环境变量 BROWSER_PATH 指定）');
  const profile = mkdtempSync(join(tmpdir(), 'shanheji-record-'));
  const portFile = join(profile, 'DevToolsActivePort');
  const args = ['--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-sync', '--mute-audio',
    '--disable-background-networking', '--disable-component-update', '--disable-extensions',
    '--disable-domain-reliability', '--no-pings', '--autoplay-policy=no-user-gesture-required',
    // 不让浏览器因为“看不见”就放慢计时器和画面（窗口在屏幕外、页面在后台时）
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion,Translate,msEdgeSidebarV2', '--force-device-scale-factor=1'];
  if (headless) args.push('--headless=new', `--window-size=${width},${height}`);
  else args.push(`--window-position=${offscreenX(width + 40)},0`, `--window-size=${width + 40},${height + 160}`);
  if (/msedge\.exe$/i.test(exe)) args.push('--edge-skip-compat-layer-relaunch');
  args.push('about:blank');
  const proc = spawn(exe, args, { stdio: 'ignore', windowsHide: true });
  let exited = false;
  proc.once('exit', () => { exited = true; });
  proc.on('error', () => { exited = true; });

  const removeProfile = async () => {
    for (let i = 0; i < 20; i++) {
      try { rmSync(profile, { recursive: true, force: true }); return; } catch { await sleep(250); }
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
    cdp.send('Browser.close', {}, undefined, 10000).catch(() => {});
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
    await sleep(300);
    await removeProfile();
  }

  // 一个页面（target）：记下各个框架和它们的 JS 执行环境（evalIn 用）、控制台错误
  async function attach(targetId) {
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params = {}, timeout) => cdp.send(method, params, sessionId, timeout);
    const frames = new Map(), contexts = new Map();
    let mainFrameId = null, problems = [];
    const short = s => String(s || '').slice(0, 300);
    const off = cdp.on(msg => {
      if (msg.sessionId !== sessionId) return;
      const p = msg.params || {};
      switch (msg.method) {
        case 'Page.frameNavigated':
          frames.set(p.frame.id, { url: p.frame.url, parentId: p.frame.parentId || null });
          if (!p.frame.parentId) mainFrameId = p.frame.id;
          break;
        case 'Page.frameDetached': frames.delete(p.frameId); contexts.delete(p.frameId); break;
        case 'Runtime.executionContextCreated': {
          const aux = p.context.auxData || {};
          if (aux.isDefault && aux.frameId) contexts.set(aux.frameId, p.context.id);
          break;
        }
        case 'Runtime.executionContextDestroyed':
          for (const [f, id] of contexts) if (id === p.executionContextId) contexts.delete(f);
          break;
        case 'Runtime.executionContextsCleared': contexts.clear(); break;
        case 'Runtime.exceptionThrown': {
          const d = p.exceptionDetails || {};
          problems.push('未捕获的异常：' + short((d.exception && d.exception.description) || d.text) + (d.url ? ' @ ' + d.url : ''));
          break;
        }
        case 'Runtime.consoleAPICalled':
          if (p.type === 'error' || p.type === 'assert') problems.push('console.error：' + short(p.args.map(a => a.value ?? a.description).join(' ')));
          break;
      }
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    try { mainFrameId = (await send('Page.getFrameTree')).frameTree.frame.id; } catch { /* 等 frameNavigated */ }
    const unwrap = (r, what) => {
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error(`${what}执行出错：` + ((d.exception && d.exception.description) || d.text));
      }
      return r.result.value;
    };
    const pg = {
      send,
      on(method, fn) { return cdp.on(m => { if (m.sessionId === sessionId && m.method === method) fn(m.params || {}); }); },
      async goto(url, timeout = 30000) {
        problems = [];
        let stop, timer;
        const loaded = new Promise((ok, bad) => {
          stop = pg.on('Page.loadEventFired', ok);
          timer = setTimeout(() => bad(new Error(`打开 ${url}：${timeout / 1000} 秒还没好`)), timeout);
        });
        try {
          const r = await send('Page.navigate', { url });
          if (r.errorText) throw new Error(`打不开 ${url}：${r.errorText}`);
          await loaded;
        } finally { stop(); clearTimeout(timer); }
      },
      async eval(expr, timeout) {
        return unwrap(await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, timeout), '页面里');
      },
      hasFrame(urlPart) {
        for (const [id, f] of frames) if (id !== mainFrameId && f.url.includes(urlPart) && contexts.has(id)) return true;
        return false;
      },
      async evalIn(urlPart, expr) {
        let ctx = null;
        for (const [id, f] of frames) if (id !== mainFrameId && f.url.includes(urlPart) && contexts.has(id)) ctx = contexts.get(id);
        if (ctx == null) throw new Error('找不到网址里带 ' + urlPart + ' 的 iframe');
        return unwrap(await send('Runtime.evaluate', { expression: expr, contextId: ctx, returnByValue: true, awaitPromise: true }), 'iframe 里');
      },
      // 反复执行 expr，直到结果为真；返回那个结果。超时抛错
      async waitFor(expr, { timeout = 10000, every = 100, frame = null, what = expr } = {}) {
        const end = Date.now() + timeout;
        let last;
        for (;;) {
          try { last = frame ? await pg.evalIn(frame, expr) : await pg.eval(expr); if (last) return last; }
          catch (e) { last = e.message; }
          if (Date.now() > end) throw new Error(`等了 ${timeout / 1000} 秒：${what}（最后一次：${JSON.stringify(last)}）`);
          await sleep(every);
        }
      },
      // 真的鼠标：先移过去，停一下，再按下、松开
      async click(x, y) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await sleep(120);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
        await sleep(60);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
      },
      problems: () => problems.slice(),
      clearProblems() { problems = []; },
      async close() {
        off();
        await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
      },
    };
    return pg;
  }

  try {
    let first = null;
    for (let i = 0; i < 50 && !first; i++) {
      const { targetInfos } = await cdp.send('Target.getTargets');
      const t = targetInfos.find(x => x.type === 'page');
      if (t) first = t.targetId; else await sleep(100);
    }
    let gpu = '';
    const api = {
      profile, headless,
      async page(fresh = false) {
        let targetId = first;
        if (fresh || !targetId) ({ targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }));
        else first = null;
        return attach(targetId);
      },
      async probeGpu(pg) {
        try {
          gpu = await pg.eval(`(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl');
            if (!gl) return '没有 WebGL'; const d = gl.getExtension('WEBGL_debug_renderer_info');
            return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })()`);
        } catch (e) { gpu = '问不到：' + e.message; }
        return gpu;
      },
      gpu: () => gpu,
      close,
    };
    return api;
  } catch (e) {
    await close();
    throw e;
  }
}
