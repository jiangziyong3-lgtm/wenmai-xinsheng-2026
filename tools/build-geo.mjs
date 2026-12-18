// 生成地图数据 map/data/geo.js（只在开发时跑；网页运行时不联网，只读生成好的 geo.js）。
// 用法：node tools/build-geo.mjs
// 做的事：
//   1. 下载 Natural Earth 1:50m 的陆地、河流、湖泊三个文件（公有领域）到 tools/.cache/（已经有就不重下）。
//   2. 按地图范围（经度 60–150、纬度 0–60）裁剪：陆地和湖是面，裁完仍是闭合的面；贴着范围边上的边加密成 1 度一段，投影以后是弧线。
//   3. 很轻地简化（原始数据本来就稀，平均十来公里一个点，只去掉几乎在一条直线上的点）；放大后的圆滑由网页里再做。
//   4. 坐标量化成整数（千分之一度），每条线第一个点写绝对值、后面写差值，写进 map/data/geo.js。
// 河流：同名的段首尾相接的拼成一条；长江的几段（沱沱河、通天河、金沙江、长江、扬子江）合成一条 'Chang Jiang'。
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'tools', '.cache');
const OUT = join(ROOT, 'map', 'data', 'geo.js');
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const FILES = { land: 'ne_50m_land.geojson', rivers: 'ne_50m_rivers_lake_centerlines.geojson', lakes: 'ne_50m_lakes.geojson' };

const R = { x0: 60, y0: 0, x1: 150, y1: 60 };   // 数据范围：经度 x0–x1，纬度 y0–y1
const Q = 1000;                                   // 量化：1 = 千分之一度
const TOL_KM = 0.25;                              // 简化：离直线不到 0.25 公里的点去掉
const CHANG = new Set(['Tuotuo', 'Tongtian', 'Jinsha', 'Chang Jiang', 'Yangtze']);

// ---------- 1. 下载 ----------
async function load() {
  mkdirSync(CACHE, { recursive: true });
  const ignore = join(CACHE, '.gitignore');          // 下载缓存不进仓库
  if (!existsSync(ignore)) writeFileSync(ignore, '*\n');
  const out = {};
  for (const [key, name] of Object.entries(FILES)) {
    const file = join(CACHE, name);
    if (!existsSync(file)) {
      console.log('下载 ' + BASE + name);
      const res = await fetch(BASE + name);
      if (!res.ok) throw new Error('下载失败 ' + res.status + ' ' + name);
      const text = await res.text();
      JSON.parse(text);                               // 先确认是完整的 JSON 再存
      writeFileSync(file, text);
    }
    out[key] = JSON.parse(readFileSync(file, 'utf8'));
  }
  return out;
}

// ---------- 几何小工具 ----------
const KX = lat => 111.32 * Math.cos(lat * Math.PI / 180);   // 1 度经度多少公里
const KY = 110.57;

function lines(g) {
  if (!g) return [];
  if (g.type === 'LineString') return [g.coordinates];
  if (g.type === 'MultiLineString') return g.coordinates;
  if (g.type === 'Polygon') return g.coordinates;
  if (g.type === 'MultiPolygon') return g.coordinates.flat();
  return [];
}

function bboxHits(pts) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of pts) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return !(c < R.x0 || a > R.x1 || d < R.y0 || b > R.y1);
}

// Sutherland–Hodgman：把一个闭合的环裁到范围里（结果仍闭合；凹的地方可能沿边留下零面积的边，填色看不出来）
function clipRing(ring) {
  let pts = ring.slice(0, -1);   // GeoJSON 的环首尾重复，先去掉
  const edges = [
    [p => p[0] >= R.x0, (a, b) => cutX(a, b, R.x0)],
    [p => p[0] <= R.x1, (a, b) => cutX(a, b, R.x1)],
    [p => p[1] >= R.y0, (a, b) => cutY(a, b, R.y0)],
    [p => p[1] <= R.y1, (a, b) => cutY(a, b, R.y1)],
  ];
  for (const [inside, cut] of edges) {
    if (!pts.length) break;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i], prev = pts[(i + pts.length - 1) % pts.length];
      const ci = inside(cur), pi = inside(prev);
      if (ci) { if (!pi) out.push(cut(prev, cur)); out.push(cur); }
      else if (pi) out.push(cut(prev, cur));
    }
    pts = out;
  }
  return pts;
}
function cutX(a, b, x) { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + t * (b[1] - a[1])]; }
function cutY(a, b, y) { const t = (y - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y]; }

// 折线裁剪（Liang–Barsky 一段一段地裁，出了范围就断开），返回若干条折线
function clipLine(line) {
  const out = [];
  let cur = null;
  for (let i = 1; i < line.length; i++) {
    const seg = clipSeg(line[i - 1], line[i]);
    if (!seg) { cur = null; continue; }
    const [a, b, aIn, bIn] = seg;
    if (!cur || !aIn) { cur = [a]; out.push(cur); }
    cur.push(b);
    if (!bIn) cur = null;
  }
  return out.filter(l => l.length > 1);
}
function clipSeg(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  const p = [-dx, dx, -dy, dy], q = [a[0] - R.x0, R.x1 - a[0], a[1] - R.y0, R.y1 - a[1]];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return null; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy], t0 === 0, t1 === 1];
}

// Douglas–Peucker（公里为单位），keep 标记的点一定保留
function simplify(pts, tol, keep) {
  if (pts.length < 3) return pts;
  const mark = new Uint8Array(pts.length);
  mark[0] = mark[pts.length - 1] = 1;
  if (keep) for (let i = 0; i < pts.length; i++) if (keep(pts[i])) mark[i] = 1;
  const stack = [];
  // 在必须保留的点之间分段做
  let last = 0;
  for (let i = 1; i < pts.length; i++) if (mark[i]) { stack.push([last, i]); last = i; }
  while (stack.length) {
    const [s, e] = stack.pop();
    if (e - s < 2) continue;
    const a = pts[s], b = pts[e], kx = KX((a[1] + b[1]) / 2);
    const ax = a[0] * kx, ay = a[1] * KY, bx = b[0] * kx - ax, by = b[1] * KY - ay;
    const L = Math.hypot(bx, by);
    let best = -1, bi = -1;
    for (let i = s + 1; i < e; i++) {
      const px = pts[i][0] * kx - ax, py = pts[i][1] * KY - ay;
      const d = L === 0 ? Math.hypot(px, py) : Math.abs(px * by - py * bx) / L;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { mark[bi] = 1; stack.push([s, bi], [bi, e]); }
  }
  return pts.filter((_, i) => mark[i]);
}

const onEdge = p => p[0] === R.x0 || p[0] === R.x1 || p[1] === R.y0 || p[1] === R.y1;

// 环：简化（贴边的点保留）→ 贴边的长边加密成 1 度一段
function finishRing(pts) {
  // 环的简化：从离第一个点最远的点断开，两半分别做
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > fd) { fd = d; far = i; }
  }
  const a = simplify(pts.slice(0, far + 1), TOL_KM, onEdge);
  const b = simplify(pts.slice(far).concat([pts[0]]), TOL_KM, onEdge);
  let ring = a.concat(b.slice(1, -1));
  // 贴着范围边的长边：加密，让它投影以后贴着弧线
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    out.push(p);
    const same = (p[0] === q[0] && (p[0] === R.x0 || p[0] === R.x1)) || (p[1] === q[1] && (p[1] === R.y0 || p[1] === R.y1));
    if (same) {
      const n = Math.floor(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])));
      for (let k = 1; k < n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
    }
  }
  return out;
}

// 量化 + 去掉重复点 + 差值编码
function encode(pts, closed) {
  const q = [];
  for (const [x, y] of pts) {
    const X = Math.round(x * Q), Y = Math.round(y * Q);
    const l = q[q.length - 1];
    if (!l || l[0] !== X || l[1] !== Y) q.push([X, Y]);
  }
  if (closed && q.length > 1) {
    const f = q[0], l = q[q.length - 1];
    if (f[0] === l[0] && f[1] === l[1]) q.pop();
  }
  const flat = [];
  for (let i = 0; i < q.length; i++) {
    if (i === 0) flat.push(q[0][0], q[0][1]);
    else flat.push(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  }
  return { flat, n: q.length };
}

// 面积（平方公里，粗算）
function areaKm2(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], kx = KX((a[1] + b[1]) / 2);
    s += a[0] * kx * b[1] * KY - b[0] * kx * a[1] * KY;
  }
  return Math.abs(s / 2);
}

// ---------- 2. 陆地和湖 ----------
function polygons(fc, minArea) {
  const out = [];
  const seen = new Set();
  let pts = 0;
  for (const f of fc.features) {
    for (const ring of lines(f.geometry)) {
      if (!bboxHits(ring)) continue;
      const c = clipRing(ring);
      if (c.length < 3) continue;
      if (areaKm2(c) < minArea) continue;
      const r = finishRing(c);
      const e = encode(r, true);
      if (e.n < 3) continue;
      const key = e.flat.join(',');
      if (seen.has(key)) continue;      // 有的湖在数据里出现两次
      seen.add(key);
      out.push(e.flat);
      pts += e.n;
    }
  }
  return { list: out, pts };
}

// ---------- 3. 河 ----------
function rivers(fc) {
  const groups = new Map();
  for (const f of fc.features) {
    const p = f.properties || {};
    if (p.featurecla !== 'River') continue;          // 湖里的中线不画
    let name = p.name || '';
    if (CHANG.has(name)) name = 'Chang Jiang';
    for (const line of lines(f.geometry)) {
      if (!bboxHits(line)) continue;
      for (const piece of clipLine(line)) {
        if (!groups.has(name)) groups.set(name, { rank: p.scalerank ?? 9, parts: [] });
        const g = groups.get(name);
        g.rank = Math.min(g.rank, p.scalerank ?? 9);
        g.parts.push(piece);
      }
    }
  }
  const out = [];
  let pts = 0;
  const near = (a, b) => Math.abs(a[0] - b[0]) < 0.03 && Math.abs(a[1] - b[1]) < 0.03;
  for (const [name, g] of groups) {
    // 首尾相接的段拼起来：先拼顺着接的（上一段的尾接下一段的头），都拼完了再试把一段倒过来接
    const parts = g.parts.map(l => l.slice());
    const tryJoin = allowReverse => {
      for (let i = 0; i < parts.length; i++) {
        for (let j = 0; j < parts.length; j++) {
          if (i === j) continue;
          const A = parts[i], B = parts[j];
          let merged = null;
          if (near(A[A.length - 1], B[0])) merged = A.concat(B.slice(1));
          else if (allowReverse && near(A[A.length - 1], B[B.length - 1])) merged = A.concat(B.slice(0, -1).reverse());
          else if (allowReverse && near(A[0], B[0])) merged = A.slice().reverse().concat(B.slice(1));
          if (merged) { parts[i] = merged; parts.splice(j, 1); return true; }
        }
      }
      return false;
    };
    while (tryJoin(false) || tryJoin(true)) { /* 一直拼到拼不动 */ }
    for (const l of parts) {
      const e = encode(simplify(l, TOL_KM), false);
      if (e.n < 2) continue;
      out.push({ n: name, r: g.rank, p: e.flat });
      pts += e.n;
    }
  }
  out.sort((a, b) => a.r - b.r || a.n.localeCompare(b.n));
  return { list: out, pts };
}

// ---------- 4. 写文件 ----------
function write(land, lakes, riv) {
  const day = new Date().toISOString().slice(0, 10);
  const L = [];
  L.push('// 自动生成，不要手改。重新生成：node tools/build-geo.mjs');
  L.push('// 地图用的自然地理数据（只有陆地、河、湖；今天的自然地理，只用来定位，不表示任何朝代的疆域）。');
  L.push('// 来源：Natural Earth 1:50m，公有领域，naturalearthdata.com（ne_50m_land、ne_50m_rivers_lake_centerlines、ne_50m_lakes）。');
  L.push('// 格式：坐标是整数，单位千分之一度（经度, 纬度）；每条线第一个点写绝对值，后面每个点写和前一个点的差。');
  L.push('// land、lakes 是闭合的环（首尾不重复）；rivers 是折线，n 是河名，r 是 Natural Earth 的 scalerank（越小越重要）。');
  L.push('window.SH = window.SH || {};');
  L.push('SH.geo = {');
  L.push(`  source: 'Natural Earth 1:50m，公有领域，naturalearthdata.com',`);
  L.push(`  generated: '${day}',`);
  L.push(`  unit: ${1 / Q},`);
  L.push(`  range: [${R.x0}, ${R.y0}, ${R.x1}, ${R.y1}],`);
  L.push('  land: [');
  for (const r of land.list) L.push('    [' + r.join(',') + '],');
  L.push('  ],');
  L.push('  lakes: [');
  for (const r of lakes.list) L.push('    [' + r.join(',') + '],');
  L.push('  ],');
  L.push('  rivers: [');
  for (const r of riv.list) L.push(`    { n: ${JSON.stringify(r.n)}, r: ${r.r}, p: [${r.p.join(',')}] },`);
  L.push('  ]');
  L.push('};');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, L.join('\n') + '\n');
}

const data = await load();
const land = polygons(data.land, 0);
const lakes = polygons(data.lakes, 40);
const riv = rivers(data.rivers);
write(land, lakes, riv);
const kb = statSync(OUT).size / 1024;
console.log(`陆地：${land.list.length} 个环，${land.pts} 个点`);
console.log(`湖：  ${lakes.list.length} 个环，${lakes.pts} 个点`);
console.log(`河：  ${riv.list.length} 条线，${riv.pts} 个点（黄河 ${riv.list.filter(r => r.n === 'Huang').length} 条，长江 ${riv.list.filter(r => r.n === 'Chang Jiang').length} 条）`);
console.log(`写好了 ${OUT}：${kb.toFixed(1)} KB${kb > 400 ? '（超过 400 KB 了）' : ''}`);
if (kb > 900) { console.log('超过 900 KB，不能用'); process.exit(1); }
