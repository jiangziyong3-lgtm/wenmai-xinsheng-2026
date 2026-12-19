// =============================================================
// 本机的同源小网站：自测（tools/check.mjs）和本机预览用。只监听 127.0.0.1，外面打不开。
//   node tools/serve.mjs [文件夹，默认是仓库根目录] [端口，默认随便找一个空着的]
// 只给出上线要用的东西：index.html，以及 map/、packs/、town/ 下的文件；
// 名字以 . 开头的、带 .. 的、文件夹本身，一律 404。只接受 GET 和 HEAD。
// 每个回应都带内容安全策略 script-src 'self'（和上线的网站一样：页面里不能有内联脚本、不能 eval），
// 并且 Cache-Control: no-cache（浏览器每次都来问有没有新的）。
// 不用这些端口（正在跑的网站或留着的）：3000、3190、3400、3500、3600、3700。
// 在别的脚本里用：import { startServer } from './serve.mjs';
//   const s = await startServer({ root });   // s.port、s.origin；用完 await s.close()
// =============================================================
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RESERVED_PORTS = new Set([3000, 3190, 3400, 3500, 3600, 3700]);
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOP = new Set(['map', 'packs', 'quest', 'town']);   // 除了 index.html，只给出这几个文件夹里的东西（quest/ 是任务框架，12-19 加）

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

const HEADERS = {
  'Cache-Control': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "script-src 'self'",
};

function send(res, code, text, extra) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(code, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length, ...extra });
  res.end(body);
}

// 网址 → 要给出的文件（相对 root，用 / 分隔）；不给的返回 null
export function fileFor(url) {
  let path;
  try { path = decodeURIComponent(String(url || '/').split('?')[0].split('#')[0]); } catch { return null; }
  if (!path.startsWith('/') || path.includes('\\') || path.includes('\0')) return null;
  const rel = path === '/' ? 'index.html' : path.slice(1);
  const parts = rel.split('/');
  if (parts.some(s => s === '' || s === '.' || s === '..' || s.startsWith('.'))) return null;
  if (parts.length === 1) return rel === 'index.html' ? rel : null;
  return TOP.has(parts[0]) ? rel : null;
}

// 开一个网站。port = 0（默认）就随便找一个空着的端口（避开上面那几个）。返回 Promise<{ port, origin, close() }>
export async function startServer({ root = REPO, port = 0, host = '127.0.0.1', log = false } = {}) {
  const ROOT = resolve(root);
  if (RESERVED_PORTS.has(Number(port))) throw new Error(`端口 ${port} 留给别的网站了，换一个`);
  const server = http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '只能看，不能改。\n', { Allow: 'GET, HEAD' });
      const rel = fileFor(req.url);
      if (!rel) return send(res, 404, '没有这个文件。\n');
      const file = join(ROOT, ...rel.split('/'));
      if (!file.startsWith(ROOT + sep)) return send(res, 404, '没有这个文件。\n');
      let st;
      try { st = statSync(file); } catch { return send(res, 404, '没有这个文件。\n'); }
      if (!st.isFile()) return send(res, 404, '没有这个文件。\n');
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch (e) {
      if (log) console.error('出错了：', req.method, req.url, (e && e.stack) || e);
      if (!res.headersSent) { try { send(res, 500, '出错了。\n'); } catch { res.destroy(); } } else res.destroy();
    }
  });
  for (let tries = 0; ; tries++) {
    const real = await new Promise((ok, bad) => {
      server.once('error', bad);
      server.listen(port, host, () => { server.off('error', bad); ok(server.address().port); });
    });
    if (!RESERVED_PORTS.has(real) || port !== 0 || tries > 20) {
      if (log) console.log(`网站开好了：http://${host}:${real}/ （给出 ${ROOT} 里的 index.html、map/、packs/、town/）`);
      return {
        port: real,
        origin: `http://${host}:${real}`,
        close: () => new Promise(r => { server.close(() => r()); server.closeAllConnections(); }),
      };
    }
    await new Promise(r => server.close(() => r()));   // 随机到了留着的端口：换一个
  }
}

// 直接运行这个文件时：开网站（本机预览）
const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && same(resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  const root = process.argv[2] || REPO;
  const port = Number(process.argv[3]) || 0;
  startServer({ root, port, log: true }).catch(e => { console.error('开不起来：' + e.message); process.exit(1); });
}
