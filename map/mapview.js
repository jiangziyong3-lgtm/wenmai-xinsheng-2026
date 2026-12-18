// 山河图（地图画布）：磁青纸上的泥金线图。由 map/screen.js 驱动，自己不开计时器。
// 用法：
//   const view = SH.MapView.create(canvas, { events, onPick(id) });
//   view.resize(cssW, cssH, dpr, { u, bottom, right })  u：界面缩放（1280×720 时是 1）；bottom：底下时间轴的高；right：右边卡片占的宽
//   view.cam = { x, y, s }   镜头：x、y 是投影坐标（公里），s 是相对“打开时视野”的倍率（1 = 打开时，最大 12）
//   view.homeCam()、view.focusCam(lon, lat, s)、view.flight(a, b, 目标点, 目标点最后在屏幕上的位置) → (t => 镜头)、view.flyTo(lon, lat, s, 毫秒)
//   view.fx：开场、定位动画用的参数（见 create 里的说明），改完调 view.invalidate()
//   view.update(dt) → 还在动吗（拖动惯性、滚轮缓动、flyTo）；view.draw(毫秒)
// 投影：阿尔伯斯等积圆锥，标准纬线 25°N、47°N，中央经线 105°E。
// 只画山、河、湖、海岸和极淡的经纬网；不画任何疆界、不写国名省名；镜头推到事件上以后才写事件地名和“京师”。
// 性能：每帧画的东西不用 filter、不用 shadowBlur；纸只画一次；不动的时候把存好的画面贴上去，只重画流光和涟漪。
window.SH = window.SH || {};
(function () {
  'use strict';

  // ================= 投影 =================
  const D2R = Math.PI / 180, EARTH = 6371;
  const PHI1 = 25 * D2R, PHI2 = 47 * D2R, LAM0 = 105 * D2R;
  const NN = (Math.sin(PHI1) + Math.sin(PHI2)) / 2;
  const CC = Math.cos(PHI1) * Math.cos(PHI1) + 2 * NN * Math.sin(PHI1);
  const RHO0 = Math.sqrt(CC) / NN;              // 纬度原点取赤道
  const APEX = EARTH * RHO0;                     // 圆锥顶点在投影坐标里的 y（x = 0）

  function project(lon, lat) {
    const th = NN * (lon * D2R - LAM0);
    const rho = Math.sqrt(CC - 2 * NN * Math.sin(lat * D2R)) / NN;
    return [EARTH * rho * Math.sin(th), EARTH * (RHO0 - rho * Math.cos(th))];
  }
  function unproject(x, y) {
    const X = x / EARTH, Y = RHO0 - y / EARTH;
    const rho = Math.hypot(X, Y), th = Math.atan2(X, Y);
    const s = (CC - rho * rho * NN * NN) / (2 * NN);
    return [(LAM0 + th / NN) / D2R, Math.asin(Math.max(-1, Math.min(1, s))) / D2R];
  }
  const rhoAt = lat => EARTH * Math.sqrt(CC - 2 * NN * Math.sin(lat * D2R)) / NN;

  // ================= 小工具 =================
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function rand(seed) {                                    // 带种子的随机数（每次打开都一样）
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(a, b, c) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function noise1(x, seed) {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(hash(i, seed, 17), hash(i + 1, seed, 17), u);
  }
  function noise2(x, y, seed) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash(i, j, seed), hash(i + 1, j, seed), ux), lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), ux), uy);
  }
  function bboxOf(p) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < a) a = p[i]; if (p[i] > c) c = p[i];
      if (p[i + 1] < b) b = p[i + 1]; if (p[i + 1] > d) d = p[i + 1];
    }
    return [a, b, c, d];
  }

  // ================= 颜色 =================
  const GOLD = [[0, '#fbe9bb'], [0.3, '#efcf8c'], [0.62, '#cfa463'], [1, '#9a693b']];  // 亮金 → 旧金（偏红）
  const SILVER = [[0, '#f5f8f9'], [0.45, '#c9d5dc'], [1, '#8195a7']];
  const INK = '#f1e4c6', CINNABAR = '#c4462c', GOLD_DIM = '#8f774c';

  // ================= 山脉（装饰性的走向；只画几道主脉，山脉之间大片留白。L 大、M 中） =================
  // 太行从西南上来，到居庸关西南收住；燕山从居庸关东北起往东去：关口正好在两道山之间的缺口上（关沟在燕山和太行之间）
  const RANGES = [
    ['天山', 'L', [[74, 41], [78, 41.8], [82, 42.5], [86, 43.2], [90, 43.3], [94, 43.0]]],
    ['昆仑', 'L', [[75, 37], [78, 36.3], [82, 36.2], [86, 36.3], [90, 36.0], [94, 35.8], [98, 35.2], [100.5, 34.6]]],
    ['祁连', 'M', [[94.5, 39.6], [97, 39.0], [99.5, 38.4], [102, 37.6]]],
    ['秦岭', 'M', [[104.5, 34.3], [106.5, 34.0], [108.5, 33.9], [110.5, 33.9], [112, 33.8]]],
    ['阴山', 'M', [[106.5, 41.0], [108.5, 41.2], [110.5, 41.1], [112.5, 41.0]]],
    ['太行', 'M', [[113.2, 35.2], [113.5, 36.4], [113.8, 37.6], [114.3, 38.8], [115.1, 39.7], [115.75, 40.15]]],
    ['燕山', 'M', [[116.4, 40.45], [117.2, 40.55], [118.0, 40.45], [118.8, 40.3], [119.5, 40.1]]],
    ['大兴安岭', 'M', [[119.8, 43.5], [120.5, 46], [121.5, 48.5], [123, 51]]],
    ['长白', 'M', [[125.5, 41.2], [127, 42], [128.5, 43], [130, 44]]],
  ];
  // 一道山脉画成几段连着的山（泥金勾山：近山勾线加皴，远山只一道淡线）。
  // H：主峰高（像素，打开时的视野、1280×720 下）；seg：一段多长（像素）；asp：宽高比；stroke：勾山的线起笔有多粗（像素）；
  // rough：山脊的起伏；round：山头多圆（土山）。山跟着地图一起放大（推近时山也大，笔画按新精度重画，线只略微变粗）
  const MCLS = {
    L: { H: 19, seg: 78, asp: [0.95, 1.45], stroke: 1.35, rough: 0.13, round: [0.0, 0.4] },
    M: { H: 14, seg: 62, asp: [1.05, 1.6], stroke: 1.2, rough: 0.11, round: [0.1, 0.55] },
  };
  // 笔画的种类按画的先后排（先画的在下面）。每一笔画成一条两头尖、中间按笔压变粗细的细带（填色，不用描边，快）
  const L_FAR = 0, L_FOOT = 1, L_CUN_HALF = 2, L_CUN = 3, L_SPINE = 4, L_RIDGE = 5;            // 远山、坡脚、皴（刚放大到能看见）、皴、山脊下来的一道、勾山
  const L_ALPHA = [0.42, 0.36, 0.26, 0.52, 0.6, 0.95];
  const F_FAR = 0, F_TOP = 1, F_SHADE = 2;                                                     // 远山的晕、山脊下的晕、背光一侧
  const F_ALPHA = [0.04, 0.075, 0.2];
  const CONTEXT = [{ text: '京师', lon: 116.40, lat: 39.91 }];   // 推到事件上以后一起淡入的小标注
  const LOCATE_SCALE = 7;

  // ================= 打开时的视野 =================
  const HOME_BOX = [72, 17, 136, 54];   // 经度 72–136、纬度约 15–55（两头各收一点，让陆地主体在时间轴上方）
  function homeFit(W, H, bottom) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i <= 32; i++) {
      for (const [lo, la] of [[lerp(HOME_BOX[0], HOME_BOX[2], i / 32), HOME_BOX[1]], [lerp(HOME_BOX[0], HOME_BOX[2], i / 32), HOME_BOX[3]],
        [HOME_BOX[0], lerp(HOME_BOX[1], HOME_BOX[3], i / 32)], [HOME_BOX[2], lerp(HOME_BOX[1], HOME_BOX[3], i / 32)]]) {
        const p = project(lo, la);
        if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
      }
    }
    const availH = H - bottom;
    const k0 = Math.min(W / (x1 - x0), availH / (y1 - y0));
    // 盒子的中心放在时间轴上方那块地方的中间、略偏上
    const cxw = (x0 + x1) / 2, cyw = (y0 + y1) / 2;
    const targetY = availH * 0.49;
    return { k0, x: cxw, y: cyw + (targetY - H / 2) / k0 };
  }
  const K0REF = homeFit(1280, 720, 100).k0;   // 生成山形、水纹时用的基准比例（像素/公里）

  // ================= 准备数据（第一次用时做一次） =================
  let PREP = null;
  function prepare() {
    if (PREP) return PREP;
    const t0 = performance.now();
    const geo = SH.geo;
    if (!geo) throw new Error('没有地图数据 SH.geo（map/data/geo.js）');
    const unit = geo.unit, rg = geo.range;
    const qx0 = Math.round(rg[0] / unit), qy0 = Math.round(rg[1] / unit), qx1 = Math.round(rg[2] / unit), qy1 = Math.round(rg[3] / unit);

    function decode(flat, withCode) {
      const n = flat.length >> 1, pts = new Float64Array(n * 2), code = withCode ? new Uint8Array(n) : null;
      let X = 0, Y = 0;
      for (let i = 0; i < n; i++) {
        X += flat[2 * i]; Y += flat[2 * i + 1];
        const p = project(X * unit, Y * unit);
        pts[2 * i] = p[0]; pts[2 * i + 1] = p[1];
        if (code) code[i] = (X === qx0 ? 1 : 0) | (X === qx1 ? 2 : 0) | (Y === qy0 ? 4 : 0) | (Y === qy1 ? 8 : 0);
      }
      return { pts, code };
    }
    // Chaikin 磨圆（贴着范围边的点不动）
    function chaikin(pts, code, closed, iters) {
      for (let it = 0; it < iters; it++) {
        const n = pts.length >> 1, out = [], oc = [];
        for (let i = 0; i < n; i++) {
          const fixed = code ? code[i] : 0;
          if (fixed || (!closed && (i === 0 || i === n - 1))) { out.push(pts[2 * i], pts[2 * i + 1]); oc.push(fixed); continue; }
          const a = (i - 1 + n) % n, b = (i + 1) % n;
          out.push(0.75 * pts[2 * i] + 0.25 * pts[2 * a], 0.75 * pts[2 * i + 1] + 0.25 * pts[2 * a + 1]); oc.push(0);
          out.push(0.75 * pts[2 * i] + 0.25 * pts[2 * b], 0.75 * pts[2 * i + 1] + 0.25 * pts[2 * b + 1]); oc.push(0);
        }
        pts = Float64Array.from(out); code = Uint8Array.from(oc);
      }
      return { pts, code };
    }
    // 环 → 海岸线（去掉贴着范围边的边）
    function coastOf(pts, code) {
      const n = pts.length >> 1, edge = i => (code[i] & code[(i + 1) % n]) !== 0;
      let start = -1;
      for (let i = 0; i < n; i++) if (edge(i)) { start = i; break; }
      const lines = [];
      if (start < 0) {
        const p = new Float64Array(n * 2 + 2);
        p.set(pts); p[n * 2] = pts[0]; p[n * 2 + 1] = pts[1];
        lines.push(p);
        return lines;
      }
      let cur = null;
      for (let k = 1; k <= n; k++) {
        const i = (start + k) % n;
        if (edge(i)) { if (cur && cur.length > 2) lines.push(Float64Array.from(cur)); cur = null; continue; }
        if (!cur) cur = [pts[2 * i], pts[2 * i + 1]];
        const j = (i + 1) % n;
        cur.push(pts[2 * j], pts[2 * j + 1]);
      }
      if (cur && cur.length > 2) lines.push(Float64Array.from(cur));
      return lines;
    }
    // 一条线按长度给每一段分档（粗细、浓淡像笔画出来的）
    function styleLine(pts, seed, waveKm, classes) {
      const n = pts.length >> 1, cls = new Uint8Array(Math.max(1, n - 1)), cum = new Float64Array(n);
      for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
      for (let i = 0; i < n - 1; i++) {
        const v = noise1((cum[i] + cum[i + 1]) / 2 / waveKm + seed * 7.13, seed) * 0.7 + noise1((cum[i] + cum[i + 1]) / 2 / (waveKm * 0.31), seed + 9) * 0.3;
        cls[i] = clamp(Math.floor(v * classes * 1.08 - 0.04 * classes), 0, classes - 1);
      }
      return { pts, cls, cum, bbox: bboxOf(pts), len: cum[n - 1] };
    }

    // ----- 陆地 -----
    const land = { lo: [], hi: [] }, coast = { lo: [], hi: [] };
    geo.land.forEach((flat, ri) => {
      const d = decode(flat, true);
      const h = chaikin(d.pts, d.code, true, 2);
      land.lo.push({ pts: d.pts, bbox: bboxOf(d.pts) });
      land.hi.push({ pts: h.pts, bbox: bboxOf(h.pts) });
      coastOf(d.pts, d.code).forEach((l, k) => coast.lo.push(styleLine(l, ri * 31 + k, 230, 4)));
      coastOf(h.pts, h.code).forEach((l, k) => coast.hi.push(styleLine(l, ri * 31 + k, 230, 4)));
    });
    // ----- 湖 -----
    const lakes = { lo: [], hi: [] };
    for (const flat of geo.lakes) {
      const d = decode(flat, false), h = chaikin(d.pts, null, true, 2);
      lakes.lo.push({ pts: d.pts, bbox: bboxOf(d.pts) });
      lakes.hi.push({ pts: h.pts, bbox: bboxOf(h.pts) });
    }
    // ----- 数据范围（扇形） -----
    const rp = [];
    for (let lo = rg[0]; lo <= rg[2]; lo++) rp.push(project(lo, rg[1]));
    for (let la = rg[1] + 1; la <= rg[3]; la++) rp.push(project(rg[2], la));
    for (let lo = rg[2] - 1; lo >= rg[0]; lo--) rp.push(project(lo, rg[3]));
    for (let la = rg[3] - 1; la > rg[1]; la--) rp.push(project(rg[0], la));
    const rangePoly = Float64Array.from(rp.flat());
    const rangeBox = bboxOf(rangePoly);
    const range = {
      poly: rangePoly, box: rangeBox,
      rIn: rhoAt(rg[3]), rOut: rhoAt(rg[1]),
      thW: NN * (rg[0] * D2R - LAM0), thE: NN * (rg[2] * D2R - LAM0),
    };

    // ----- 陆地、海、湖的格子（找海岸远近、摆山、摆水纹用） -----
    const mask = buildMask(land.lo, lakes.lo, rangePoly, rangeBox);

    // ----- 河 -----
    const rivers = { lo: [], hi: [] };
    geo.rivers.forEach((rv, ri) => {
      const d = decode(rv.p, false);
      let pts = d.pts;
      const n = pts.length >> 1;
      // 方向：离海近的一头是下游；看不出来就照数据原来的方向（Natural Earth 基本是从源头画到河口）
      const a = mask.seaDist(pts[0], pts[1]), b = mask.seaDist(pts[2 * n - 2], pts[2 * n - 1]);
      if (a < b - 150) { const r = new Float64Array(pts.length); for (let i = 0; i < n; i++) { r[2 * i] = pts[2 * (n - 1 - i)]; r[2 * i + 1] = pts[2 * (n - 1 - i) + 1]; } pts = r; }
      const main = rv.n === 'Huang' || rv.n === 'Chang Jiang';
      const h = chaikin(pts, null, false, 2);
      for (const [lvl, p] of [['lo', pts], ['hi', h.pts]]) {
        const L = styleLine(p, 500 + ri, 300, 3);
        const m = p.length >> 1;
        // 黄河、长江：从上游到下游越来越粗、越来越亮（5 档）；别的河按 Natural Earth 的重要程度分 3 档
        for (let i = 0; i < m - 1; i++) {
          if (main) L.cls[i] = 3 + clamp(Math.floor((L.cum[i] / L.len) * 4.6), 0, 4);
          else L.cls[i] = rv.r <= 2 ? 2 : rv.r <= 4 ? 1 : 0;
        }
        L.main = main; L.rank = rv.r; L.name = rv.n;
        rivers[lvl].push(L);
      }
    });

    // ----- 山形 -----
    const glyphs = buildMountains(mask, rivers.lo);

    // ----- 流光：大河上一两处小亮点 -----
    const glints = [];
    rivers.lo.forEach((L, i) => {
      if (!(L.main || L.rank <= 4) || L.len < 260) return;
      const n = L.main ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const r = rand(9100 + i * 13 + k);
        glints.push({ i, speed: lerp(42, 64, r()), span: Math.min(L.len * 0.55, lerp(700, 1300, r())), pause: lerp(1.5, 5.5, r()), off: r() * 40, seed: i * 7 + k });
      }
    });

    PREP = { land, coast, lakes, rivers, range, mask, glyphs, glints, ms: performance.now() - t0 };
    return PREP;
  }

  // 格子：0 范围外、1 海、2 陆地、3 湖。另外算三张“离最近的 X 多远”（公里）
  function buildMask(landRings, lakeRings, rangePoly, box) {
    const cell = 10;
    const nx = Math.ceil((box[2] - box[0]) / cell) + 2, ny = Math.ceil((box[3] - box[1]) / cell) + 2;
    const ox = box[0] - cell, oy = box[3] + cell;   // 左上角（北在上）
    const cv = document.createElement('canvas');
    cv.width = nx; cv.height = ny;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const path = (list, closed) => {
      g.beginPath();
      for (const r of list) {
        const p = r.pts || r;
        g.moveTo((p[0] - ox) / cell, (oy - p[1]) / cell);
        for (let i = 2; i < p.length; i += 2) g.lineTo((p[i] - ox) / cell, (oy - p[i + 1]) / cell);
        if (closed) g.closePath();
      }
    };
    g.fillStyle = '#000'; g.fillRect(0, 0, nx, ny);
    path([rangePoly], true); g.fillStyle = 'rgb(80,0,0)'; g.fill();
    path(landRings, true); g.fillStyle = 'rgb(160,0,0)'; g.fill('evenodd');
    path(lakeRings, true); g.fillStyle = 'rgb(240,0,0)'; g.fill('evenodd');
    const px = g.getImageData(0, 0, nx, ny).data;
    const N = nx * ny, type = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const v = px[i * 4]; type[i] = v < 40 ? 0 : v < 120 ? 1 : v < 200 ? 2 : 3; }
    function dist(isSource) {
      const d = new Float32Array(N), INF = 1e9, D = Math.SQRT2;
      for (let i = 0; i < N; i++) d[i] = isSource(type[i]) ? 0 : INF;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x; let v = d[i];
        if (x > 0 && d[i - 1] + 1 < v) v = d[i - 1] + 1;
        if (y > 0) {
          if (d[i - nx] + 1 < v) v = d[i - nx] + 1;
          if (x > 0 && d[i - nx - 1] + D < v) v = d[i - nx - 1] + D;
          if (x < nx - 1 && d[i - nx + 1] + D < v) v = d[i - nx + 1] + D;
        }
        d[i] = v;
      }
      for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) {
        const i = y * nx + x; let v = d[i];
        if (x < nx - 1 && d[i + 1] + 1 < v) v = d[i + 1] + 1;
        if (y < ny - 1) {
          if (d[i + nx] + 1 < v) v = d[i + nx] + 1;
          if (x < nx - 1 && d[i + nx + 1] + D < v) v = d[i + nx + 1] + D;
          if (x > 0 && d[i + nx - 1] + D < v) v = d[i + nx - 1] + D;
        }
        d[i] = v;
      }
      for (let i = 0; i < N; i++) d[i] *= cell;
      return d;
    }
    const toLand = dist(t => t === 2 || t === 3);      // 海上的点离陆地多远
    const toSea = dist(t => t === 1 || t === 0);       // 陆上的点离海多远（范围外也算海）
    const toWater = dist(t => t !== 2);                // 陆上的点离水（海、湖、范围外）多远
    const idx = (x, y) => {
      const gx = Math.floor((x - ox) / cell), gy = Math.floor((oy - y) / cell);
      return gx < 0 || gy < 0 || gx >= nx || gy >= ny ? -1 : gy * nx + gx;
    };
    return {
      cell,
      type(x, y) { const i = idx(x, y); return i < 0 ? 0 : type[i]; },
      landDist(x, y) { const i = idx(x, y); return i < 0 ? 0 : toLand[i]; },
      seaDist(x, y) { const i = idx(x, y); return i < 0 ? 0 : toSea[i]; },
      waterDist(x, y) { const i = idx(x, y); return i < 0 ? 0 : toWater[i]; },
      // 海上一点离陆地远近的变化方向（用来让近岸的水纹顺着海岸走）
      landGrad(x, y) {
        const c = cell * 1.5;
        return [this.landDist(x + c, y) - this.landDist(x - c, y), this.landDist(x, y + c) - this.landDist(x, y - c)];
      },
    };
  }

  // ================= 山形 =================
  // 一座山的山脊线：从左山脚经过主峰（常带一两个肩、次峰，脊上有细的起伏）到右山脚。
  // 单位是像素（打开时、1280×720），y 朝下，山脚在 y = by。far：远山（矮、圆、起伏小）。
  function makePeak(r, cx, by, h, w, C, far) {
    const N = far ? 9 : h >= 11 ? 16 : 12;                     // 山脊线分几段（小山少一点，省得画）
    const tp = lerp(0.34, 0.66, r());                         // 主峰偏左还是偏右
    const round = far ? lerp(0.55, 0.95, r()) : lerp(C.round[0], C.round[1], r());
    const pwL = lerp(1.0, 1.8, r()), pwR = lerp(1.0, 1.8, r());
    const bumps = [];
    const nb = far ? (r() < 0.5 ? 1 : 0) : (r() < 0.75 ? (r() < 0.35 ? 2 : 1) : 0);
    for (let k = 0; k < nb; k++) {
      const left = r() < 0.5;
      const at = left ? tp * lerp(0.28, 0.72, r()) : tp + (1 - tp) * lerp(0.28, 0.72, r());
      bumps.push([at, lerp(0.07, 0.2, r()) * (far ? 0.6 : 1), lerp(0.05, 0.1, r())]);
    }
    const ph = r() * 50, rough = C.rough * (far ? 0.45 : 1) * lerp(0.6, 1.35, r());
    const pts = [];
    let ip = 0, best = -1;
    for (let i = 0; i <= N; i++) {
      const t = i / N, s = t <= tp ? t / tp : (1 - t) / (1 - tp), pw = t <= tp ? pwL : pwR;
      let f = lerp(Math.pow(s, pw), 1 - Math.pow(1 - s, 1.5 + pw * 0.5), round);
      for (const [at, amp, wd] of bumps) f += amp * Math.exp(-Math.pow((t - at) / wd, 2));
      f += ((noise1(t * 5 + ph, 71) - 0.5) + (noise1(t * 13 + ph, 72) - 0.5) * 0.55) * rough * Math.sin(Math.PI * t);
      f = i === 0 || i === N ? 0 : Math.max(0.02, f);
      if (f > best) { best = f; ip = i; }
      pts.push([cx + (t - 0.5) * w, f]);
    }
    for (const q of pts) q[1] = by - h * q[1] / best;          // 最高处正好是 h
    return { pts, ip, N, cx, by, h, w, far, ax: pts[ip][0], ay: pts[ip][1] };
  }
  // 一笔的粗细：起笔重、收笔轻，转折处略顿。pts 是 [x, y]，返回 [x, y, 粗细]（像素，打开时的视野）
  function pressure(pts, r, w0, w1) {
    const n = pts.length, cum = [0];
    for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[n - 1] || 1, ph = r() * 40;
    return pts.map((q, i) => {
      const t = cum[i] / L;
      let w = t < 0.12 ? lerp(w0 * 0.78, w0, t / 0.12) : lerp(w0, w1, Math.pow((t - 0.12) / 0.88, 0.8));
      w *= 0.84 + 0.32 * noise1(t * 4 + ph, 73);
      if (i > 0 && i < n - 1) {
        const ax = q[0] - pts[i - 1][0], ay = q[1] - pts[i - 1][1], bx = pts[i + 1][0] - q[0], by = pts[i + 1][1] - q[1];
        w *= 1 + Math.min(0.4, Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) * 0.5);
      }
      return [q[0], q[1], w];
    });
  }
  function pip(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  // 折线去掉落在 poly 里面的部分（前面的山挡住后面的线）。点可以带第三个数（粗细），切开的地方按比例算
  function clipOutside(line, poly, pb) {
    if (pb) {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const q of line) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
      if (a > pb[2] || c < pb[0] || b > pb[3] || d < pb[1]) return [line];
    }
    const out = [];
    let cur = null;
    const at = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
    let pin = pip(line[0][0], line[0][1], poly);
    if (!pin) cur = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
      let prevT = 0;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, p = at(a, b, t), qin = pip(p[0], p[1], poly);
        if (qin !== pin) {
          let lo = prevT, hi = t;
          for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2, q = at(a, b, m); if (pip(q[0], q[1], poly) === pin) lo = m; else hi = m; }
          const c = at(a, b, (lo + hi) / 2);
          if (pin) cur = [c]; else { cur.push(c); if (cur.length > 1) out.push(cur); cur = null; }
          pin = qin;
        }
        prevT = t;
      }
      if (!pin) cur.push(b);
    }
    if (cur && cur.length > 1) out.push(cur);
    return out;
  }
  // 一段山脉：沿着方向 (dx, dy)（屏幕上的单位向量）排一串山，主峰高 H、长 len（局部像素，打开时的视野，原点在这段的中点）。
  // 中间一两座主峰最高，往两头低下去（taperA、taperB：这一头是山脉的头尾、或者挨着留白，就收得更低）；
  // 主峰前面常有一座矮的（山脚更靠前，挡住主峰的山脚），后面有时露出一道远山。前后的山互相挡，后面的线不画。
  function planChain(r, C, H, len, dx, dy, taperA, taperB) {
    const nx = -dy, ny = dx;
    const m1 = lerp(0.25, 0.75, r()), m2 = r() < 0.5 ? lerp(0.1, 0.9, r()) : -1;
    const specs = [];
    for (let t = 0; t < len;) {
      const u = t / len;
      const tap = Math.min(taperA ? smooth(0, 0.35, u) : 1, taperB ? smooth(0, 0.35, 1 - u) : 1);
      const bump = Math.max(Math.exp(-Math.pow((u - m1) / 0.22, 2)), m2 >= 0 ? 0.85 * Math.exp(-Math.pow((u - m2) / 0.2, 2)) : 0);
      const h = H * lerp(0.4, 1, tap) * lerp(0.6, 1, bump) * lerp(0.82, 1.06, r());
      const w = h * lerp(C.asp[0], C.asp[1], r());
      const c = t - len / 2, j = (r() - 0.5) * h * 0.25;
      const cx = dx * c + nx * j, cy = dy * c + ny * j;
      specs.push({ cx, by: cy - h * 0.06, h, w, far: false });
      if (r() < 0.6) {
        const hf = h * lerp(0.36, 0.6, r());
        specs.push({ cx: cx + w * lerp(-0.45, 0.45, r()), by: cy + h * lerp(0.1, 0.22, r()), h: hf, w: hf * lerp(C.asp[0], C.asp[1], r()) * lerp(1.1, 1.5, r()), far: false });
      }
      if (r() < 0.35) {
        const hb = h * lerp(0.3, 0.48, r());
        specs.push({ cx: cx + w * lerp(-0.5, 0.5, r()), by: cy - h * lerp(0.3, 0.5, r()), h: hb, w: hb * lerp(2.2, 3.2, r()), far: true });
      }
      t += w * lerp(0.42, 0.62, r());
    }
    specs.sort((a, b) => a.by - b.by);   // 山脚越高越靠后，先画
    return { C, h0: H, peaks: specs.map(s => makePeak(r, s.cx, s.by, s.h, s.w, C, s.far)), skew: 0, foot: null, bbox: null };
  }

  // 再勾笔画：近山两笔（从峰顶往两边山脚，起笔重、收笔轻，不到山脚就收，坡上偶尔断一下），
  // 峰顶往背光一侧（右边）下来一道，背光一侧几道顺着山势的短皴（上密下疏），山里面从山脊往下淡开的一层金、背光一侧深一点的磁青；
  // 远山只一道细淡的脊线和极淡的晕。后面的山被前面的挡住的部分不画。返回局部坐标的笔画（打开时的视野、像素）。
  function inkCluster(r, plan) {
    const { C, peaks, skew } = plan;
    const sil = peaks.map(p => { const bb = bboxOf(p.pts.flat()); return { poly: p.pts, bb }; });
    const lines = [], fills = [];
    const fix = (x, y) => [x - y * skew, y];
    // 一笔：点、每个点的法线（画细带用）、粗细；j 是这一笔在这座山的皴里排第几（放大到够大才一道道加上去）
    const addLine = (k, h, pts3, j = 0) => {
      const n = pts3.length;
      if (n < 2) return;
      const p = new Float32Array(n * 2), nv = new Float32Array(n * 2), w = new Float32Array(n);
      pts3.forEach((q, i) => { const f = fix(q[0], q[1]); p[2 * i] = f[0]; p[2 * i + 1] = f[1]; w[i] = q[2]; });
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        let tx = p[2 * b] - p[2 * a], ty = p[2 * b + 1] - p[2 * a + 1];
        const L = Math.hypot(tx, ty) || 1;
        nv[2 * i] = -ty / L; nv[2 * i + 1] = tx / L;
      }
      lines.push({ k, h, p, nv, w, j });
    };
    const addFill = (k, h, pts) => {
      const p = new Float32Array(pts.length * 2);
      pts.forEach((q, i) => { const f = fix(q[0], q[1]); p[2 * i] = f[0]; p[2 * i + 1] = f[1]; });
      fills.push({ k, h, p });
    };
    const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    peaks.forEach((p, i) => {
      const pb = sil[i].bb;   // 只和框碰得上的前面的山比
      const front = sil.slice(i + 1).filter(s => s.bb[0] < pb[2] && s.bb[2] > pb[0] && s.bb[1] < pb[3] && s.bb[3] > pb[1]);
      const clip = line => front.reduce((acc, s) => acc.flatMap(l => clipOutside(l, s.poly, s.bb)), [line]);
      const hidden = q => front.some(s => pip(q[0], q[1], s.poly));
      const N = p.N, pts = p.pts;
      const dec = pts.filter((q, k) => k % 2 === 0 || k === p.ip || k === N);   // 晕用的山脊线，点少一半
      if (p.far) {
        // 远山：一道细脊线，两头都轻
        const a0 = Math.round(N * lerp(0.05, 0.2, r())), a1 = N - Math.round(N * lerp(0.05, 0.22, r()));
        const seg = pts.slice(a0, a1 + 1).map((q, k, arr) => [q[0], q[1], lerp(0.3, 0.62, Math.sin(Math.PI * k / Math.max(1, arr.length - 1)))]);
        clip(seg).forEach(l => addLine(L_FAR, p.h, l));
        addFill(F_FAR, p.h, dec);
        return;
      }
      const base = C.stroke;
      // 勾山：从峰顶往左、往右各一笔；坡上可能断一下，断开以后再起一笔（略轻）
      const flank = (dir) => {
        const end = dir < 0 ? Math.round(N * lerp(0.0, 0.16, r())) : N - Math.round(N * lerp(0.0, 0.2, r()));
        const seq = [];
        for (let k = p.ip; dir < 0 ? k >= end : k <= end; k += dir) seq.push(pts[k]);
        if (seq.length < 2) return;
        const pieces = [];
        if (seq.length > 6 && r() < 0.5) {
          const j = 2 + Math.floor(r() * (seq.length - 5));
          pieces.push([seq.slice(0, j + 1), 1], [seq.slice(j + 2), lerp(0.7, 0.85, r())]);
        } else pieces.push([seq, 1]);
        for (const [s, f] of pieces) {
          if (s.length < 2) continue;
          clip(pressure(s, r, base * f * lerp(1.0, 1.15, r()), base * lerp(0.24, 0.36, r()))).forEach(l => addLine(L_RIDGE, p.h, l));
        }
      };
      flank(-1); flank(1);
      // 峰顶往背光一侧下来的那一道（分开向阳、背光两面），和背光一侧的范围
      const foot = [p.ax + (pts[N][0] - p.ax) * lerp(0.12, 0.34, r()), p.by - p.h * lerp(0.0, 0.1, r())];
      const bow = (r() - 0.3) * p.w * 0.09;
      const S = u => { const q = lerpP([p.ax, p.ay], foot, u); return [q[0] + bow * Math.sin(Math.PI * u), q[1]]; };
      const F = u => { const t = p.ip + u * (N - p.ip), k = Math.min(N - 1, Math.floor(t)); return lerpP(pts[k], pts[k + 1], t - k); };
      if (p.h >= 4.5) {
        const u0 = lerp(0.05, 0.16, r()), u1 = lerp(0.42, 0.85, r()), sp = [];
        for (let k = 0; k <= 4; k++) sp.push(S(lerp(u0, u1, k / 4)));
        clip(pressure(sp, r, base * lerp(0.5, 0.65, r()), base * 0.22)).forEach(l => addLine(L_SPINE, p.h, l));
      }
      // 皴：背光一侧，顺着山势往下的短线；靠山脊和靠外边的多，下面少
      if (p.h >= 4.5) {
        const n = clamp(Math.round(p.h * lerp(0.45, 0.7, r())), 2, 14);
        for (let j = 0; j < n; j++) {
          const f0 = lerp(0.18, 0.95, Math.pow(r(), 0.65)), u0 = 0.05 + Math.pow(r(), 1.5) * 0.62;
          const du = lerp(0.15, 0.34, r()), drift = lerp(-0.25, 0.12, r()), cp = [];
          for (let k = 0; k <= 3; k++) {
            const u = Math.min(1, u0 + du * k / 3);
            cp.push(lerpP(S(u), F(u), clamp(f0 + drift * k / 3, 0.08, 0.97)));
          }
          clip(pressure(cp, r, base * lerp(0.42, 0.58, r()), base * 0.2)).forEach(l => addLine(L_CUN, p.h, l, j));
        }
      }
      // 晕：山脊下面一层淡金（下边缘不齐，往下就没了），背光一侧深一点的磁青
      const ph = r() * 30, top = dec.map(q => q.slice());
      for (let k = dec.length - 1; k >= 0; k--) {
        const q = dec[k], fr = 0.36 * (0.7 + 0.6 * noise1(k * 0.7 + ph, 74));
        top.push([q[0], q[1] + fr * (p.by - q[1])]);
      }
      addFill(F_TOP, p.h, top);
      const shade = [];
      for (let k = 0; k <= 4; k++) shade.push(S(k / 4));
      for (let k = 4; k >= 0; k--) shade.push(F(k / 4));
      if (!shade.some(hidden)) addFill(F_SHADE, p.h, shade);
    });
    // 坡脚
    const ft = plan.foot;
    if (ft) {
      const seq = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        seq.push([lerp(ft.x0, ft.x1, t), ft.y + ft.amp * Math.sin(t * 5.2 + ft.ph), lerp(0.28, 0.6, Math.sin(Math.PI * t))]);
      }
      const j = 2 + Math.floor(r() * 3);
      if (r() < 0.5) { addLine(L_FOOT, plan.h0, seq.slice(0, j + 1)); addLine(L_FOOT, plan.h0, seq.slice(j + 1)); }
      else addLine(L_FOOT, plan.h0, seq);
    }
    return { lines, fills, bbox: plan.bbox };
  }

  function buildMountains(mask, riverLines) {
    // 河上取点（离河太近的地方不摆山）
    const RC = 60, rgrid = new Map();
    for (const L of riverLines) {
      if (!(L.main || L.rank <= 4)) continue;
      const p = L.pts;
      for (let i = 0; i + 2 < p.length; i += 2) {
        const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.max(1, Math.ceil(len / 4));
        for (let k = 0; k < n; k++) {
          const x = lerp(p[i], p[i + 2], k / n), y = lerp(p[i + 1], p[i + 3], k / n);
          const key = Math.floor(x / RC) + ',' + Math.floor(y / RC);
          if (!rgrid.has(key)) rgrid.set(key, []);
          rgrid.get(key).push(x, y);
        }
      }
    }
    // 山（局部像素，这段山的中点在投影坐标 x, y）的框，投影坐标（公里）。山跟着地图一起放大，所以在哪个倍率下都一样
    const worldBox = (p, x, y) => {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const q of p.pts) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
      return [x + a / K0REF, y - d / K0REF, x + c / K0REF, y - b / K0REF];
    };
    // 大河从这座山身上穿过去没有（只看山的轮廓里面，河从山脚下、山和山之间过去不算）
    const riverHit = (p, x, y, wb) => {
      for (let gx = Math.floor(wb[0] / RC); gx <= Math.floor(wb[2] / RC); gx++) for (let gy = Math.floor(wb[1] / RC); gy <= Math.floor(wb[3] / RC); gy++) {
        const a = rgrid.get(gx + ',' + gy);
        if (!a) continue;
        for (let i = 0; i < a.length; i += 2) {
          if (a[i] < wb[0] || a[i] > wb[2] || a[i + 1] < wb[1] || a[i + 1] > wb[3]) continue;
          if (pip((a[i] - x) * K0REF, -(a[i + 1] - y) * K0REF, p.pts)) return true;
        }
      }
      return false;
    };
    // 事件点和定位后标注的地方留空（事件点位、“居庸关”在点位左边、“京师”在小点右边）
    const clear = [];
    const k7 = K0REF * LOCATE_SCALE;
    for (const c of [{ lon: 116.07, lat: 40.29, kind: 'event' }].concat(CONTEXT.map(c => ({ lon: c.lon, lat: c.lat, kind: 'ctx' })))) {
      const [x, y] = project(c.lon, c.lat);
      if (c.kind === 'event') { clear.push([x - 62 / k7 - 14, y - 15 / k7, x + 16 / k7, y + 15 / k7]); clear.push([x - 20, y - 20, x + 20, y + 20]); }
      else clear.push([x - 6 / k7, y - 13 / k7, x + 46 / k7, y + 12 / k7]);
    }
    const glyphs = [];
    // 已经摆好的山（每座一个框，投影坐标）：前一段、别的山脉的山不和它叠（叠一点点可以）
    const PC = 80, pgrid = new Map();
    const cells = (b, fn) => { for (let gx = Math.floor(b[0] / PC); gx <= Math.floor(b[2] / PC); gx++) for (let gy = Math.floor(b[1] / PC); gy <= Math.floor(b[3] / PC); gy++) fn(gx + ',' + gy); };
    const area = b => (b[2] - b[0]) * (b[3] - b[1]);
    const overlaps = b => {
      let hit = false;
      cells(b, key => {
        for (const o of pgrid.get(key) || []) {
          const ix = Math.min(b[2], o[2]) - Math.max(b[0], o[0]), iy = Math.min(b[3], o[3]) - Math.max(b[1], o[1]);
          if (ix > 0 && iy > 0 && ix * iy > 0.12 * Math.min(area(b), area(o))) hit = true;
        }
      });
      return hit;
    };
    const addPlaced = b => cells(b, key => { if (!pgrid.has(key)) pgrid.set(key, []); pgrid.get(key).push(b); });
    // 这座山能不能留：山脚、山顶、两坡都在陆地上（离海、湖有点距离），大河不从它身上穿过，不挡定位后的标注，不压别的山
    function peakOk(p, x, y) {
      const wb = worldBox(p, x, y), N = p.N;
      for (const q of [p.pts[0], p.pts[N], [p.cx, p.by], [p.ax, p.ay], p.pts[N >> 2], p.pts[(3 * N) >> 2]]) {
        const wx = x + q[0] / K0REF, wy = y - q[1] / K0REF;
        if (mask.type(wx, wy) !== 2 || mask.waterDist(wx, wy) < 8) return false;
      }
      if (riverHit(p, x, y, wb)) return false;
      for (const c of clear) if (wb[0] < c[2] && wb[2] > c[0] && wb[1] < c[3] && wb[3] > c[1]) return false;
      return !overlaps(wb);
    }
    RANGES.forEach(([, cls, pts], ri) => {
      const C = MCLS[cls], r = rand(1000 + ri * 97);
      const P = pts.map(([lo, la]) => project(lo, la));
      const cum = [0];
      for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const total = cum[cum.length - 1];
      const at = s => {
        let i = 1;
        while (i < P.length - 1 && cum[i] < s) i++;
        const t = clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1]), 0, 1);
        const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dy) || 1;
        return [P[i - 1][0] + dx * t, P[i - 1][1] + dy * t, dx / L, dy / L];
      };
      // 一道山脉分成几段，一段挨一段连下去；长的山脉中间空一段（留白）。每座山单独看能不能留，留不下的空着
      const n = Math.max(1, Math.round(total * K0REF / C.seg)), step = total / n;
      const skip = n >= 4 ? 1 + Math.floor(r() * (n - 2)) : -1;
      const H = C.H * lerp(0.92, 1.08, r());
      for (let i = 0; i < n; i++) {
        if (i === skip) continue;
        const [px, py, tx, ty] = at((i + 0.5) * step);
        const plan = planChain(r, C, H, step * K0REF * 1.02, tx, -ty, i === 0 || i === skip + 1, i === n - 1 || i === skip - 1);
        plan.peaks = plan.peaks.filter(p => peakOk(p, px, py));
        if (!plan.peaks.length) continue;
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
        for (const p of plan.peaks) for (const q of p.pts) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
        plan.bbox = [a, b, c, d];
        const g = inkCluster(r, plan);
        g.x = px; g.y = py; g.cls = cls; g.rev = 0;
        glyphs.push(g);
        for (const p of plan.peaks) addPlaced(worldBox(p, px, py));
      }
    });
    // 开场时一簇一簇淡入：大致从西往东，带一点错落
    const r = rand(77);
    for (const g of glyphs) g.rev = clamp((g.x + 4200) / 8400, 0, 1) * 0.8 + r() * 0.2;
    return glyphs;
  }

  // ================= 迷雾：菲律宾那一片不画，盖一层雾 =================
  // 边界大约是东经 119.5° 以东、北纬 21° 以南；西边往里收一点，把巴拉望岛也盖住（婆罗洲不盖）；
  // 北边停在 21°，离台湾南端（约 21.9°）还有一段，加上边缘渐隐的那 60 公里也碰不到台湾。南海不盖。
  function makeFog() {
    const rg = SH.geo.range, S = rg[1] - 3, E = rg[2] + 3;
    let ring = [[119.4, S], [119.4, 7.4], [117.3, 7.6], [116.6, 8.6], [116.5, 10.6], [118.2, 12.6], [119.5, 13.5],
      [119.6, 19.6], [119.9, 20.6], [120.6, 21.0], [124, 21.05], [128, 20.95], [E, 21.0], [E, S]];
    // 边像云头一样起伏：西边、北边每隔约 0.6° 往雾里面收进去一点（只往里收，不往台湾那边伸）
    const wavy = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 0.6));
      const edge = !(a[1] === S && b[1] === S) && !(a[0] === E && b[0] === E) && a[0] < 130 && b[0] < 130;
      for (let k = 0; k < m; k++) {
        const t = k / m, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
        if (!edge || k === 0) { wavy.push([x, y]); continue; }
        const d = 0.5 * noise1(i * 7.3 + k * 0.9, 93), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;   // 环是顺时针走的，右手边 (nx, ny) 是雾里面
        wavy.push([x + nx * d, y + ny * d]);
      }
    }
    ring = wavy;
    for (let it = 0; it < 3; it++) {   // 磨圆
      const out = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
      }
      ring = out;
    }
    const poly = Float64Array.from(ring.flatMap(([lo, la]) => project(lo, la)));
    // 要渐隐的只有地图里面那两条边（西边、北边）；南边、东边在数据范围外面，不用描
    const edge = Float64Array.from(ring.filter(([lo, la]) => lo < E - 1 && la > S + 1).flatMap(([lo, la]) => project(lo, la)));
    return { poly, edge, box: bboxOf(poly) };
  }

  // ================= 纸 =================
  function makePaper(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const r = rand(2026);
    const grd = g.createRadialGradient(w * 0.46, h * 0.42, 0, w * 0.46, h * 0.42, Math.hypot(w, h) * 0.62);
    grd.addColorStop(0, '#183466');
    grd.addColorStop(0.5, '#132a56');
    grd.addColorStop(1, '#0c1d40');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    // 染色不匀：大块的深浅
    const mw = 40, mh = 24, m = document.createElement('canvas');
    m.width = mw; m.height = mh;
    const mg = m.getContext('2d'), md = mg.createImageData(mw, mh);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      const v = noise2(x / 5, y / 5, 5) * 0.65 + noise2(x / 2.2, y / 2.2, 6) * 0.35;
      const i = (y * mw + x) * 4;
      md.data[i] = md.data[i + 1] = md.data[i + 2] = Math.round(v * 255); md.data[i + 3] = 255;
    }
    mg.putImageData(md, 0, 0);
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.22;
    g.drawImage(m, 0, 0, w, h);
    g.restore();
    // 细颗粒
    const T = 256, tile = document.createElement('canvas');
    tile.width = tile.height = T;
    const tg = tile.getContext('2d'), td = tg.createImageData(T, T);
    for (let i = 0; i < T * T; i++) {
      const v = r() < 0.5 ? 0 : 255;
      td.data[i * 4] = v; td.data[i * 4 + 1] = v; td.data[i * 4 + 2] = v; td.data[i * 4 + 3] = Math.round(r() * 13);
    }
    tg.putImageData(td, 0, 0);
    g.fillStyle = g.createPattern(tile, 'repeat');
    g.fillRect(0, 0, w, h);
    // 纤维
    const unit = Math.max(1, w / 1280);
    const count = Math.round(w * h / (2300 * unit * unit));
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI * 2, len = (5 + Math.pow(r(), 2) * 38) * unit;
      const bend = (r() - 0.5) * len * 0.5;
      const light = r() < 0.72;
      g.strokeStyle = light ? `rgba(178,198,236,${(0.022 + r() * 0.035).toFixed(3)})` : `rgba(2,6,18,${(0.04 + r() * 0.05).toFixed(3)})`;
      g.lineWidth = (0.45 + r() * 0.55) * unit;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * len / 2 - Math.sin(a) * bend, y + Math.sin(a) * len / 2 + Math.cos(a) * bend, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    for (let i = 0; i < count / 25; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI * 2, len = (60 + r() * 110) * unit, bend = (r() - 0.5) * len * 0.35;
      g.strokeStyle = `rgba(170,192,232,${(0.012 + r() * 0.018).toFixed(3)})`;
      g.lineWidth = (0.5 + r() * 0.5) * unit;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * len / 2 - Math.sin(a) * bend, y + Math.sin(a) * len / 2 + Math.cos(a) * bend, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    return cv;
  }

  // ================= 地图 =================
  function create(canvas, opts) {
    opts = opts || {};
    const P = prepare();
    const ctx = canvas.getContext('2d', { alpha: false });
    const cache = document.createElement('canvas');
    const cctx = cache.getContext('2d', { alpha: false });
    const fonts = { kai: opts.fontKai || '"Kaiti SC","STKaiti","KaiTi",serif' };

    const view = {
      W: 1280, H: 720, dpr: 1, ui: { u: 1, bottom: 100, right: 380 },
      k0: K0REF,
      cam: { x: 0, y: 0, s: 1 },
      // 动画参数：
      //   paper 纸从暗到亮；wash 陆地和海的底色；front 开场“从西往东画”的进度（null = 全画出来）；
      //   mtn 山的淡入（null = 全部；数字 = 开场进度 0–1）；waves 水纹和经纬网；markers 事件点位；
      //   labels 地名标注；focusId 镜头推到的事件；spot 落在事件上的光；ripple 涟漪加强
      fx: { paper: 1, wash: 1, front: null, mtn: null, waves: 1, markers: 1, labels: 0, focusId: null, spot: 0, ripple: 0 },
      events: [],
      stats: { staticMs: 0, frames: 0, prepMs: P.ms, glyphs: P.glyphs.length },
      profile: null,          // 设成数组时，每次重画不动的画面都把耗时记进去（量帧数用）
    };
    let paper = null, paperPattern = null, fogPattern = null, dirty = true, lastSig = '', liteShown = false, movedAt = 0;
    const FOG = makeFog();
    let anim = null;        // flyTo
    let inertia = null;     // { vx, vy } 像素/秒
    let wheel = null;       // { s, ax, ay }

    view.setEvents = function (evs) {
      view.events = (evs || []).map(e => {
        const p = project(e.place.lon, e.place.lat);
        return { id: e.id, installed: !!e.installed, name: e.place.name, x: p[0], y: p[1], src: e };
      });
      dirty = true;
    };
    view.setEvents(opts.events);

    // ----- 尺寸、镜头 -----
    view.resize = function (w, h, dpr, ui) {
      view.W = w; view.H = h; view.ui = Object.assign({}, view.ui, ui || {});
      const r = Math.min(dpr || 1, 1920 / w);
      view.dpr = r;
      const bw = Math.max(1, Math.round(w * r)), bh = Math.max(1, Math.round(h * r));
      canvas.width = cache.width = bw; canvas.height = cache.height = bh;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      const fit = homeFit(w, h, view.ui.bottom);
      const first = !view._sized;
      view.k0 = fit.k0;
      // 窗口变了：镜头中心和相对倍率不变（地图跟着窗口等比放大缩小）
      if (first) { view.cam = { x: fit.x, y: fit.y, s: 1 }; view._sized = true; }
      else view.cam = clampCam(view.cam);
      paper = makePaper(bw, bh);
      paperPattern = cctx.createPattern(paper, 'no-repeat');
      if (paperPattern.setTransform && typeof DOMMatrix !== 'undefined') paperPattern.setTransform(new DOMMatrix([1 / r, 0, 0, 1 / r, 0, 0]));
      // 迷雾用的纸：同一张纸，压一层比海浅一点的磁青
      const fog = document.createElement('canvas');
      fog.width = bw; fog.height = bh;
      const fg = fog.getContext('2d');
      fg.drawImage(paper, 0, 0);
      fg.fillStyle = 'rgba(2,7,22,0.32)'; fg.fillRect(0, 0, bw, bh);
      fg.fillStyle = 'rgba(170,190,226,0.035)'; fg.fillRect(0, 0, bw, bh);
      fogPattern = cctx.createPattern(fog, 'no-repeat');
      if (fogPattern.setTransform && typeof DOMMatrix !== 'undefined') fogPattern.setTransform(new DOMMatrix([1 / r, 0, 0, 1 / r, 0, 0]));
      dirty = true;
    };
    view.homeCam = function () { const f = homeFit(view.W, view.H, view.ui.bottom); return { x: f.x, y: f.y, s: 1 }; };
    view.focusPoint = function () { return [(view.W - view.ui.right) * 0.5, (view.H - view.ui.bottom) * 0.52]; };
    view.focusCam = function (lon, lat, s) {
      s = s || LOCATE_SCALE;
      const [x, y] = project(lon, lat), [fx, fy] = view.focusPoint(), k = view.k0 * s;
      return { x: x - (fx - view.W / 2) / k, y: y + (fy - view.H / 2) / k, s };
    };
    view.minScale = function () {
      const b = P.range.box;
      return Math.min(view.W / (b[2] - b[0]), view.H / (b[3] - b[1])) / view.k0;
    };
    function clampCam(c) {
      const s = clamp(c.s, view.minScale(), 12), k = view.k0 * s, b = P.range.box;
      const hw = view.W / 2 / k, hh = view.H / 2 / k;
      const x = b[2] - b[0] > 2 * hw ? clamp(c.x, b[0] + hw, b[2] - hw) : (b[0] + b[2]) / 2;
      const y = b[3] - b[1] > 2 * hh ? clamp(c.y, b[1] + hh, b[3] - hh) : (b[1] + b[3]) / 2;
      return { x, y, s };
    }
    view.setCam = function (c, noClamp) { view.cam = noClamp ? { x: c.x, y: c.y, s: c.s } : clampCam(c); dirty = true; };
    view.toScreen = function (x, y) { const k = view.k0 * view.cam.s; return [view.W / 2 + (x - view.cam.x) * k, view.H / 2 - (y - view.cam.y) * k]; };
    view.toWorld = function (sx, sy) { const k = view.k0 * view.cam.s; return [view.cam.x + (sx - view.W / 2) / k, view.cam.y - (sy - view.H / 2) / k]; };
    view.center = function () { return unproject(view.cam.x, view.cam.y); };
    view.invalidate = function () { dirty = true; };

    // 镜头飞过去：目标点 T 在屏幕上从现在的位置平滑地移到 end（默认屏幕中间），倍率缓入缓出，路上先略微拉远再推近
    view.flight = function (a, b, T, end) {
      T = T || [b.x, b.y];
      const W = view.W, H = view.H;
      const ka = view.k0 * a.s;
      const p0 = [W / 2 + (T[0] - a.x) * ka, H / 2 - (T[1] - a.y) * ka];
      const kb = view.k0 * b.s;
      const p1 = end || [W / 2 + (T[0] - b.x) * kb, H / 2 - (T[1] - b.y) * kb];
      const za = Math.log(a.s), zb = Math.log(b.s);
      const far = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / Math.hypot(W, H);
      const lift = 0.1 + 0.22 * clamp(far * 2.5, 0, 1) + 0.12 * clamp(Math.abs(zb - za) / 2, 0, 1);
      return function (t) {
        t = clamp(t, 0, 1);
        const e = easeInOut(t);
        const z = za + (zb - za) * e - lift * Math.pow(Math.sin(Math.PI * t), 1.2) * Math.pow(1 - t, 0.6);
        const s = Math.exp(z), k = view.k0 * s;
        const px = lerp(p0[0], p1[0], e), py = lerp(p0[1], p1[1], e);
        return { x: T[0] - (px - W / 2) / k, y: T[1] + (py - H / 2) / k, s };
      };
    };
    view.flyTo = function (lon, lat, s, ms, end) {
      const T = project(lon, lat), b = { x: T[0], y: T[1], s };
      if (end) { const k = view.k0 * s; b.x = T[0] - (end[0] - view.W / 2) / k; b.y = T[1] + (end[1] - view.H / 2) / k; }
      anim = { f: view.flight(view.cam, b, T, end), t: 0, dur: (ms || 1600) / 1000 };
      inertia = null; wheel = null;
    };
    view.stop = function () { anim = null; inertia = null; wheel = null; };
    view.settle = function () {
      if (anim) { view.cam = anim.f(1); anim = null; }
      inertia = null;
      if (wheel) { zoomAround(wheel.s, wheel.ax, wheel.ay); wheel = null; }
      dirty = true;
    };

    function zoomAround(s, ax, ay) {
      const [wx, wy] = view.toWorld(ax, ay);
      s = clamp(s, view.minScale(), 12);
      const k = view.k0 * s;
      view.cam = clampCam({ x: wx - (ax - view.W / 2) / k, y: wy + (ay - view.H / 2) / k, s });
      dirty = true;
    }

    view.update = function (dt) {
      let busy = false;
      if (anim) {
        anim.t += dt;
        view.cam = anim.f(anim.t / anim.dur);
        if (anim.t >= anim.dur) anim = null;
        dirty = true; busy = true;
      }
      if (inertia) {
        const k = view.k0 * view.cam.s;
        view.cam = clampCam({ x: view.cam.x - inertia.vx * dt / k, y: view.cam.y + inertia.vy * dt / k, s: view.cam.s });
        const f = Math.exp(-dt / 0.24);
        inertia.vx *= f; inertia.vy *= f;
        if (Math.hypot(inertia.vx, inertia.vy) < 6) inertia = null;
        dirty = true; busy = true;
      }
      if (wheel) {
        const cur = Math.log(view.cam.s), tgt = Math.log(wheel.s);
        const next = Math.abs(tgt - cur) < 0.002 ? tgt : cur + (tgt - cur) * (1 - Math.exp(-dt / 0.085));
        zoomAround(Math.exp(next), wheel.ax, wheel.ay);
        if (next === tgt) wheel = null;
        busy = true;
      }
      return busy || pointers.size > 0;
    };

    // ----- 操作：拖动（带惯性）、滚轮以鼠标为中心缩放、双击放大、触屏单指拖双指缩放、点事件点位 -----
    const pointers = new Map();
    let drag = null, pinch = null, track = [];
    const local = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    view.pick = function (sx, sy) {
      const u = view.ui.u;
      let best = null, bd = 16 * u;
      for (const ev of view.events) {
        const [x, y] = view.toScreen(ev.x, ev.y), d = Math.hypot(x - sx, y - sy);
        if (d < bd) { bd = d; best = ev.id; }
      }
      return best;
    };
    canvas.addEventListener('pointerdown', e => {
      const [x, y] = local(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 有的浏览器不让抓 */ }
      pointers.set(e.pointerId, { x, y });
      anim = null; inertia = null; wheel = null;
      if (pointers.size === 1) {
        drag = { x, y, cx: view.cam.x, cy: view.cam.y, moved: false };
        track = [[performance.now(), x, y]];
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: view.cam.s, w: view.toWorld(mx, my) };
        drag = null;
      }
      opts.onWake && opts.onWake();
    });
    canvas.addEventListener('pointermove', e => {
      const [x, y] = local(e);
      if (!pointers.has(e.pointerId)) {
        canvas.style.cursor = view.pick(x, y) ? 'pointer' : '';
        return;
      }
      pointers.set(e.pointerId, { x, y });
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const s = clamp(pinch.s * d / pinch.d, view.minScale(), 12), k = view.k0 * s;
        view.cam = clampCam({ x: pinch.w[0] - (mx - view.W / 2) / k, y: pinch.w[1] + (my - view.H / 2) / k, s });
        dirty = true;
      } else if (drag) {
        if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > 4) { drag.moved = true; canvas.style.cursor = 'grabbing'; }
        if (drag.moved) {
          const k = view.k0 * view.cam.s;
          view.cam = clampCam({ x: drag.cx - (x - drag.x) / k, y: drag.cy + (y - drag.y) / k, s: view.cam.s });
          dirty = true;
          const now = performance.now();
          track.push([now, x, y]);
          while (track.length > 2 && now - track[0][0] > 90) track.shift();
        }
      }
      opts.onWake && opts.onWake();
    });
    const up = e => {
      if (!pointers.has(e.pointerId)) return;
      const [x, y] = local(e);
      pointers.delete(e.pointerId);
      if (drag && pointers.size === 0) {
        if (!drag.moved) {
          const id = view.pick(x, y);
          if (id && opts.onPick) opts.onPick(id);
        } else if (track.length > 1) {
          const a = track[0], b = track[track.length - 1], dt = (b[0] - a[0]) / 1000;
          if (dt > 0.008 && performance.now() - b[0] < 80) {
            const vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt;
            if (Math.hypot(vx, vy) > 60) inertia = { vx: clamp(vx, -2600, 2600), vy: clamp(vy, -2600, 2600) };
          }
        }
        canvas.style.cursor = '';
      }
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 1) {
        const [p] = [...pointers.values()];
        drag = { x: p.x, y: p.y, cx: view.cam.x, cy: view.cam.y, moved: true };
        track = [[performance.now(), p.x, p.y]];
      } else if (pointers.size === 0) drag = null;
      opts.onWake && opts.onWake();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const [x, y] = local(e);
      const dy = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const base = wheel ? wheel.s : view.cam.s;
      anim = null; inertia = null;
      wheel = { s: clamp(base * Math.exp(-dy * 0.0021), view.minScale(), 12), ax: x, ay: y };
      opts.onWake && opts.onWake();
    }, { passive: false });
    canvas.addEventListener('dblclick', e => {
      const [x, y] = local(e);
      if (view.pick(x, y)) return;
      wheel = { s: clamp(view.cam.s * 2, view.minScale(), 12), ax: x, ay: y };
      opts.onWake && opts.onWake();
    });

    // ================= 画 =================
    function grad(g, stops, x, y, r) {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      for (const [o, c] of stops) gr.addColorStop(o, c);
      return gr;
    }
    // 视野（投影坐标），外扩 m 像素
    function viewRect(m) {
      const k = view.k0 * view.cam.s, hw = (view.W / 2 + m) / k, hh = (view.H / 2 + m) / k;
      return [view.cam.x - hw, view.cam.y - hh, view.cam.x + hw, view.cam.y + hh];
    }
    const hit = (b, R) => b[0] <= R[2] && b[2] >= R[0] && b[1] <= R[3] && b[3] >= R[1];
    // 环裁到矩形里（Sutherland–Hodgman）
    function clipRing(p, R) {
      let inp = p;
      for (let e = 0; e < 4; e++) {
        const out = [], n = inp.length >> 1;
        if (!n) return out;
        const ins = (x, y) => (e === 0 ? x >= R[0] : e === 1 ? x <= R[2] : e === 2 ? y >= R[1] : y <= R[3]);
        let px = inp[2 * n - 2], py = inp[2 * n - 1], pin = ins(px, py);
        for (let i = 0; i < n; i++) {
          const cx = inp[2 * i], cy = inp[2 * i + 1], cin = ins(cx, cy);
          if (cin !== pin) {
            const t = e < 2 ? ((e === 0 ? R[0] : R[2]) - px) / (cx - px) : ((e === 2 ? R[1] : R[3]) - py) / (cy - py);
            out.push(px + (cx - px) * t, py + (cy - py) * t);
          }
          if (cin) out.push(cx, cy);
          px = cx; py = cy; pin = cin;
        }
        inp = out;
      }
      return inp;
    }
    function ringsPath(list, R, path) {
      const k = view.k0 * view.cam.s, ox = view.W / 2 - view.cam.x * k, oy = view.H / 2 + view.cam.y * k;
      path = path || new Path2D();
      for (const ring of list) {
        if (!hit(ring.bbox, R)) continue;
        const inside = ring.bbox[0] >= R[0] && ring.bbox[2] <= R[2] && ring.bbox[1] >= R[1] && ring.bbox[3] <= R[3];
        const p = inside ? ring.pts : clipRing(ring.pts, R);
        if (p.length < 6) continue;
        path.moveTo(ox + p[0] * k, oy - p[1] * k);
        for (let i = 2; i < p.length; i += 2) path.lineTo(ox + p[i] * k, oy - p[i + 1] * k);
        path.closePath();
      }
      return path;
    }
    // 折线 → 各档的路径；front：开场时只画到“笔尖”为止
    function linesPaths(list, R, nCls, front, fresh) {
      const k = view.k0 * view.cam.s, ox = view.W / 2 - view.cam.x * k, oy = view.H / 2 + view.cam.y * k;
      const paths = [];
      for (let c = 0; c < nCls; c++) paths.push(new Path2D());
      const freshPath = new Path2D();
      for (const L of list) {
        if (!hit(L.bbox, R)) continue;
        const p = L.pts, n = p.length >> 1, all = L.bbox[0] >= R[0] && L.bbox[2] <= R[2] && L.bbox[1] >= R[1] && L.bbox[3] <= R[3];
        let pen = -2;   // -2：这条线还没下笔（不能用 -1：-1 是“笔尖”那一档，用了它新的一条线会从上一条线的笔尖直接连过来）
        let ax = ox + p[0] * k, ay = oy - p[1] * k;
        for (let i = 0; i < n - 1; i++) {
          const x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * i + 2], y1 = p[2 * i + 3];
          const bx = ox + x1 * k, by = oy - y1 * k;
          let vis = all || !((x0 < R[0] && x1 < R[0]) || (x0 > R[2] && x1 > R[2]) || (y0 < R[1] && y1 < R[1]) || (y0 > R[3] && y1 > R[3]));
          let target = nCls === 1 ? 0 : L.cls[i];
          if (vis && front) {
            const f = front(ax, ay);
            if (ax > f) vis = false;
            else if (fresh && ax > f - fresh) target = -1;
          }
          if (!vis) { pen = -2; ax = bx; ay = by; continue; }
          const path = target < 0 ? freshPath : paths[target];
          if (pen !== target) path.moveTo(ax, ay);
          path.lineTo(bx, by);
          pen = target;
          ax = bx; ay = by;
        }
      }
      paths.fresh = freshPath;
      return paths;
    }

    function drawStatic(g, lite) {
      const t0 = performance.now();
      const W = view.W, H = view.H, u = view.ui.u, fx = view.fx, s = view.cam.s, k = view.k0 * s;
      const lvl = s >= 2.2 ? 'hi' : 'lo';
      const R = viewRect(40);
      const lw = v => Math.max(0.45, v * u);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#02060f';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.globalAlpha = fx.paper;
      g.drawImage(paper, 0, 0);
      g.globalAlpha = 1;
      g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      // 光：主光落在画面中间偏左上；推到事件上以后移到事件那里
      const fp = focusScreen();
      const spot = fx.spot * (fx.focusId ? 1 : 0);
      const lx = lerp(W * 0.47, fp ? fp[0] : W * 0.47, spot), ly = lerp(H * 0.43, fp ? fp[1] : H * 0.43, spot);
      const diag = Math.hypot(W, H);
      const goldR = diag * lerp(0.66, 0.52, spot);
      const gold = grad(g, GOLD, lx, ly, goldR);
      const silver = grad(g, SILVER, lx, ly, goldR);

      // 海：比陆地深
      const landPath = ringsPath(P.land[lvl], R);
      const sea = new Path2D();
      const rr = clipRing(P.range.poly, R);
      if (rr.length >= 6) {
        sea.moveTo(W / 2 + (rr[0] - view.cam.x) * k, H / 2 - (rr[1] - view.cam.y) * k);
        for (let i = 2; i < rr.length; i += 2) sea.lineTo(W / 2 + (rr[i] - view.cam.x) * k, H / 2 - (rr[i + 1] - view.cam.y) * k);
        sea.closePath();
      }
      sea.addPath(landPath);
      g.globalAlpha = fx.wash;
      g.fillStyle = 'rgba(2,7,22,0.40)';
      g.fill(sea, 'evenodd');

      // 经纬网：每 10° 一条极淡的点线
      if (fx.waves > 0) {
        g.globalAlpha = fx.waves * 0.11;
        g.strokeStyle = '#c8d6e8';
        g.lineWidth = lw(1.05);
        g.lineCap = 'round';
        g.setLineDash([0.01, 5.5 * u]);
        const gp = new Path2D();
        for (let lo = 60; lo <= 150; lo += 10) {
          const a = view.toScreen(...project(lo, 0)), b = view.toScreen(...project(lo, 60));
          gp.moveTo(a[0], a[1]); gp.lineTo(b[0], b[1]);
        }
        for (let la = 0; la <= 60; la += 10) {
          for (let lo = 60; lo <= 150; lo += 1) {
            const a = view.toScreen(...project(lo, la));
            if (lo === 60) gp.moveTo(a[0], a[1]); else gp.lineTo(a[0], a[1]);
          }
        }
        g.stroke(gp);
        g.setLineDash([]);
      }

      // 水纹
      if (fx.waves > 0) drawWaves(g, R, k, u);

      // 陆地：比海略亮、略暖；沿海岸往里一圈很淡的晕
      g.globalAlpha = fx.wash;
      g.fillStyle = 'rgba(226,196,140,0.06)';
      g.fill(landPath, 'evenodd');
      const coastAll = linesPaths(P.coast[lvl], R, 1, null);
      // linesPaths 只有一档时，把所有段都放进第 0 档
      g.save();
      g.clip(landPath, 'evenodd');
      g.strokeStyle = 'rgba(238,212,158,1)';
      g.lineJoin = 'round';
      for (const [w, a] of [[22, 0.016], [14, 0.018], [8, 0.02], [3.5, 0.024]]) {
        g.globalAlpha = a * fx.wash;
        g.lineWidth = w * u;
        g.stroke(coastAll[0]);
      }
      g.restore();

      // 湖：淡银色的小面，细金边
      const lakePath = ringsPath(P.lakes[lvl], R);
      g.globalAlpha = fx.wash;
      g.fillStyle = 'rgba(200,216,228,0.16)';
      g.fill(lakePath, 'evenodd');

      const front = fx.front == null ? null : frontFn(fx.front);
      const fresh = 26 * u;
      // 河：偏银白，黄河、长江粗一点亮一点
      const RIV = [[0.55, 0.26], [0.7, 0.38], [0.85, 0.5], [0.8, 0.62], [1.0, 0.7], [1.25, 0.78], [1.55, 0.86], [1.85, 0.92]];
      const rp = linesPaths(P.rivers[lvl], R, RIV.length, front, fresh);
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = silver;
      const grow = Math.pow(s, 0.12);
      RIV.forEach(([w, a], i) => { g.globalAlpha = a; g.lineWidth = lw(w * grow); g.stroke(rp[i]); });
      g.globalAlpha = 0.95; g.lineWidth = lw(1.3); g.strokeStyle = '#ffffff'; g.stroke(rp.fresh);

      g.globalAlpha = fx.wash * (front ? 0.6 : 1) * 0.6;
      g.strokeStyle = gold; g.lineWidth = lw(0.7);
      g.stroke(lakePath);

      // 海岸线：细金线，粗细和深浅略有变化
      const COAST = [[0.7, 0.62], [0.9, 0.76], [1.1, 0.88], [1.35, 0.97]];
      const cp = linesPaths(P.coast[lvl], R, COAST.length, front, fresh);
      g.strokeStyle = gold;
      COAST.forEach(([w, a], i) => { g.globalAlpha = a; g.lineWidth = lw(w * grow); g.stroke(cp[i]); });
      g.globalAlpha = 1; g.lineWidth = lw(1.6); g.strokeStyle = '#fff6d8'; g.stroke(cp.fresh);

      // 山
      drawMountains(g, R, k, u, gold, lite);

      // 菲律宾那一片盖迷雾（海岸、河、水纹都被盖住）；台湾岛和南海不盖
      drawFog(g, k);

      // 数据范围的边：淡回纸色（只有拉远或拖到边上才看得见）
      drawRangeFade(g, k);

      // 四周略暗、中间略亮
      g.globalAlpha = 1;
      const vg = g.createRadialGradient(lx, ly, 0, lx, ly, diag * 0.62);
      vg.addColorStop(0, 'rgba(255,236,200,0.055)');
      vg.addColorStop(0.4, 'rgba(255,236,200,0)');
      vg.addColorStop(0.62, 'rgba(1,4,12,0)');
      vg.addColorStop(1, 'rgba(1,4,12,0.5)');
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
      if (spot > 0.01 && fp) {
        const sg = g.createRadialGradient(fp[0], fp[1], 0, fp[0], fp[1], 300 * u);
        sg.addColorStop(0, `rgba(255,230,184,${(0.09 * spot).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(255,230,184,0)');
        g.fillStyle = sg;
        g.fillRect(0, 0, W, H);
      }
      view.stats.staticMs = performance.now() - t0;
      if (view.profile) view.profile.push(view.stats.staticMs);
    }

    // 开场的“笔尖”：从西往东，略微斜一点、有一点起伏
    function frontFn(p) {
      const W = view.W, H = view.H;
      const base = lerp(-0.12 * W, 1.16 * W, p);
      return (x, y) => base + (y - H / 2) * 0.16 + Math.sin(y / H * 5.1) * 0.025 * W;
    }

    function focusScreen() {
      const id = view.fx.focusId;
      if (!id) return null;
      const ev = view.events.find(e => e.id === id);
      return ev ? view.toScreen(ev.x, ev.y) : null;
    }

    function drawWaves(g, R, k, u) {
      const m = P.mask, box = P.range.box;
      const fx = view.fx;
      const cell0 = 56 / K0REF;
      const ALPHA = [0.24, 0.16, 0.1];
      const levelPaths = [];
      for (let l = 0; l < 6; l++) {
        const cw = cell0 / Math.pow(2, l), scr = cw * k;
        if (scr < 22 * u) break;
        const la = smooth(22 * u, 36 * u, scr);
        const lp = [new Path2D(), new Path2D(), new Path2D()];
        levelPaths.push([la, lp]);
        const i0 = Math.floor((R[0] - box[0]) / cw), i1 = Math.floor((R[2] - box[0]) / cw);
        const j0 = Math.floor((R[1] - box[1]) / cw), j1 = Math.floor((R[3] - box[1]) / cw);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const r = rand(Math.floor(hash(i, j, 31 + l) * 4294967296));
          const r0 = r();
          const x = box[0] + (i + r()) * cw, y = box[1] + (j + r()) * cw;
          if (m.type(x, y) !== 1) continue;
          const d = m.landDist(x, y);
          if (d < Math.max(12, 9 * u / k)) continue;
          const dens = (0.3 + 0.7 * Math.exp(-d / 260)) * (0.35 + 0.9 * noise2(x / 650, y / 650, 3));
          if (r0 > dens * 0.68) continue;
          const len = (15 + 46 * Math.pow(r(), 1.3)) * u, amp = (0.7 + 0.6 * r()) * u, wl = (6.5 + 4.5 * r()) * u, ph = r() * Math.PI * 2;
          let th = (r() - 0.5) * 0.22;
          if (d < 320) {
            const gr = m.landGrad(x, y);
            if (gr[0] || gr[1]) {
              let ct = Math.atan2(-gr[0], -gr[1]);
              const w = smooth(70, 320, d);
              // 两个方向按“对折”的角度平均（波线没有正反）
              const ax = (1 - w) * Math.cos(2 * ct) + w * Math.cos(2 * th), ay = (1 - w) * Math.sin(2 * ct) + w * Math.sin(2 * th);
              th = Math.atan2(ay, ax) / 2;
            }
          }
          const cs = Math.cos(th), sn = Math.sin(th);
          // 两头也要在海上
          const ex = cs * len / 2 / k, ey = -sn * len / 2 / k;
          const mg = Math.max(8, 5 * u / k);
          if (m.type(x + ex, y + ey) !== 1 || m.type(x - ex, y - ey) !== 1 || m.landDist(x + ex, y + ey) < mg || m.landDist(x - ex, y - ey) < mg) continue;
          const cx = view.W / 2 + (x - view.cam.x) * k, cy = view.H / 2 - (y - view.cam.y) * k;
          const cls = d < 120 ? 0 : d < 420 ? 1 : 2;
          const p = lp[cls];
          const steps = Math.max(4, Math.ceil(len / (wl / 6)));
          for (let q = 0; q <= steps; q++) {
            const t = -len / 2 + len * q / steps;
            const env = Math.pow(Math.sin(Math.PI * (q / steps)), 0.85);
            const off = amp * env * Math.sin(2 * Math.PI * t / wl + ph);
            const px = cx + cs * t - sn * off, py = cy + sn * t + cs * off;
            if (q === 0) p.moveTo(px, py); else p.lineTo(px, py);
          }
        }
      }
      g.strokeStyle = '#b4c8de';
      g.lineWidth = Math.max(0.45, 0.72 * u);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [la, lp] of levelPaths) {
        for (let c = 0; c < 3; c++) {
          g.globalAlpha = ALPHA[c] * la * fx.waves;
          g.stroke(lp[c]);
        }
      }
    }

    // lite：镜头正在动，只勾山的那两笔（皴、晕、远山、坡脚停下来再补）
    function drawMountains(g, R, k, u, gold, lite) {
      const fx = view.fx, s = view.cam.s, W = view.W, H = view.H;
      const sz = k / K0REF;   // 山跟着地图一起放大：局部像素 → 屏幕像素
      const groups = new Map();
      const get = (key) => { let p = groups.get(key); if (!p) { p = new Path2D(); groups.set(key, p); } return p; };
      const ox = W / 2 - view.cam.x * k, oy = H / 2 + view.cam.y * k;
      const intro = fx.mtn;
      // 看得见多大才画（山在屏幕上的高，像素）：第 j 道皴 9.5 + 2.6j（刚过的那 2.6 像素里淡一半）；山脊下来那一道 6；
      // 背光一侧的深色 5；山脊下的淡金 6；远山 4（打开时的全览里远山大多太小，推近了才出来）
      const cunMin = 9.5 * u, cunStep = 2.6 * u, spineMin = 6 * u, shadeMin = 5 * u, topMin = 6 * u, farMin = 4 * u;
      const hw = 0.5 * u * Math.pow(s, 0.14);   // 笔画的半宽（像素）跟着放大长得很慢
      // 分组的键：层（0 晕、1 线）× 种类 × 浓淡（淡入时 1–8）
      const key = (layer, kind, b) => (layer * 8 + kind) * 16 + b;
      for (const gl of P.glyphs) {
        let a = 1;
        if (intro != null) a *= smooth(gl.rev * 0.78, gl.rev * 0.78 + 0.22, intro);
        if (a < 0.02) continue;
        const gx = ox + gl.x * k, gy = oy - gl.y * k;
        if (gx + gl.bbox[2] * sz < -10 || gx + gl.bbox[0] * sz > W + 10 || gy + gl.bbox[3] * sz < -10 || gy + gl.bbox[1] * sz > H + 10) continue;
        const b = Math.max(1, Math.round(a * 8));
        if (!lite) for (const f of gl.fills) {
          const hf = f.h * sz;
          if (f.k === F_SHADE ? hf < shadeMin : f.k === F_TOP ? hf < topMin : hf < farMin) continue;
          const path = get(key(0, f.k, b)), p = f.p;
          path.moveTo(gx + p[0] * sz, gy + p[1] * sz);
          for (let i = 2; i < p.length; i += 2) path.lineTo(gx + p[i] * sz, gy + p[i + 1] * sz);
          path.closePath();
        }
        for (const l of gl.lines) {
          let kind = l.k;
          if (lite && kind !== L_RIDGE) continue;
          const hp = l.h * sz;
          if (kind === L_CUN) { const need = cunMin + l.j * cunStep; if (lite || hp < need) continue; if (hp < need + cunStep) kind = L_CUN_HALF; }
          else if ((kind === L_SPINE && hp < spineMin) || (kind === L_FAR && hp < farMin)) continue;
          // 细带：沿一边走过去、沿另一边走回来，两头各收成一个尖
          const p = l.p, nv = l.nv, w = l.w, n = w.length, path = get(key(1, kind, b));
          const h0 = Math.max(0.2, w[0] * hw), h1 = Math.max(0.2, w[n - 1] * hw);
          path.moveTo(gx + p[0] * sz - nv[1] * h0, gy + p[1] * sz + nv[0] * h0);
          for (let i = 0; i < n; i++) { const r = Math.max(0.2, w[i] * hw); path.lineTo(gx + p[2 * i] * sz + nv[2 * i] * r, gy + p[2 * i + 1] * sz + nv[2 * i + 1] * r); }
          path.lineTo(gx + p[2 * n - 2] * sz + nv[2 * n - 1] * h1, gy + p[2 * n - 1] * sz - nv[2 * n - 2] * h1);
          for (let i = n - 1; i >= 0; i--) { const r = Math.max(0.2, w[i] * hw); path.lineTo(gx + p[2 * i] * sz - nv[2 * i] * r, gy + p[2 * i + 1] * sz - nv[2 * i + 1] * r); }
          path.closePath();
        }
      }
      for (const kk of [...groups.keys()].sort((x, y) => x - y)) {
        const path = groups.get(kk), b = (kk & 15) / 8, kind = (kk >> 4) & 7, layer = kk >> 7;
        g.globalAlpha = b * (layer === 0 ? F_ALPHA[kind] : L_ALPHA[kind]);
        g.fillStyle = layer === 0 && kind === F_SHADE ? '#02060f' : gold;
        g.fill(path);
      }
    }

    function rangeVisible(band) {
      const R = viewRect(0), a = P.range;
      const nx = clamp(0, R[0], R[2]), ny = clamp(APEX, R[1], R[3]);
      if (Math.hypot(nx, APEX - ny) < a.rIn + band) return true;
      for (const [x, y] of [[R[0], R[1]], [R[2], R[1]], [R[0], R[3]], [R[2], R[3]]]) {
        const rho = Math.hypot(x, APEX - y), th = Math.atan2(x, APEX - y);
        if (rho > a.rOut - band) return true;
        if (th < a.thW + band / rho || th > a.thE - band / rho) return true;
      }
      return false;
    }
    // 迷雾：先用底色和雾纸把里面整个盖住，再沿边描几道越来越窄的雾纸，边缘就渐渐隐掉（半宽 60 公里，碰不到台湾）
    function drawFog(g, k) {
      if (!hit(FOG.box, viewRect(80))) return;
      const W = view.W, H = view.H, p = FOG.poly, path = new Path2D();
      path.moveTo(W / 2 + (p[0] - view.cam.x) * k, H / 2 - (p[1] - view.cam.y) * k);
      for (let i = 2; i < p.length; i += 2) path.lineTo(W / 2 + (p[i] - view.cam.x) * k, H / 2 - (p[i + 1] - view.cam.y) * k);
      path.closePath();
      g.globalAlpha = 1; g.fillStyle = '#02060f'; g.fill(path);
      g.globalAlpha = view.fx.paper; g.fillStyle = fogPattern; g.fill(path);
      const e = FOG.edge, ep = new Path2D();
      ep.moveTo(W / 2 + (e[0] - view.cam.x) * k, H / 2 - (e[1] - view.cam.y) * k);
      for (let i = 2; i < e.length; i += 2) ep.lineTo(W / 2 + (e[i] - view.cam.x) * k, H / 2 - (e[i + 1] - view.cam.y) * k);
      g.strokeStyle = fogPattern; g.lineJoin = 'round';
      const n = 6, band = 70;
      for (let i = 0; i < n; i++) {
        g.globalAlpha = 0.27 * view.fx.paper;
        g.lineWidth = 2 * band * k * (1 - i / n);
        g.stroke(ep);
      }
      g.globalAlpha = 1;
    }
    function drawRangeFade(g, k) {
      const band = 420;
      if (!rangeVisible(band)) return;
      const W = view.W, H = view.H, p = P.range.poly;
      const edge = new Path2D();
      edge.moveTo(W / 2 + (p[0] - view.cam.x) * k, H / 2 - (p[1] - view.cam.y) * k);
      for (let i = 2; i < p.length; i += 2) edge.lineTo(W / 2 + (p[i] - view.cam.x) * k, H / 2 - (p[i + 1] - view.cam.y) * k);
      edge.closePath();
      const outside = new Path2D();
      outside.rect(-10, -10, W + 20, H + 20);
      outside.addPath(edge);
      g.fillStyle = paperPattern;
      g.globalAlpha = view.fx.paper;
      g.fill(outside, 'evenodd');
      g.strokeStyle = paperPattern;
      g.lineJoin = 'round';
      const n = 9;
      for (let i = 0; i < n; i++) {
        g.globalAlpha = 0.16 * view.fx.paper;
        g.lineWidth = 2 * band * k * (1 - i / n);
        g.stroke(edge);
      }
    }

    // ----- 每帧都画的：流光、事件点位和涟漪、标注 -----
    function drawDynamic(g, now) {
      const fx = view.fx, u = view.ui.u, s = view.cam.s, k = view.k0 * s, W = view.W, H = view.H;
      g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      const lvl = s >= 2.2 ? 'hi' : 'lo';
      // 河上的流光：很慢、很轻
      if (fx.waves > 0) {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = '#fff3d6';
        const t = now / 1000;
        for (const gl of P.glints) {
          const L = P.rivers[lvl][gl.i];
          const T = gl.span / gl.speed, period = T + gl.pause;
          const tt = t + gl.off, cyc = Math.floor(tt / period), lt = tt - cyc * period;
          if (lt > T) continue;
          const s0 = hash(cyc, gl.seed, 5) * Math.max(1, L.len - gl.span);
          const a = Math.pow(Math.sin(Math.PI * lt / T), 1.5) * fx.waves;
          const head = s0 + lt * gl.speed;
          for (let q = 0; q < 6; q++) {
            const pos = pointAt(L, head - q * 3.2 * u / k);
            if (!pos) break;
            const x = W / 2 + (pos[0] - view.cam.x) * k, y = H / 2 - (pos[1] - view.cam.y) * k;
            if (x < -5 || x > W + 5 || y < -5 || y > H + 5) break;
            const ed = Math.hypot((x - W * 0.47) / W, (y - H * 0.43) / H);
            g.globalAlpha = a * (q === 0 ? 0.55 : 0.32 * (1 - q / 6)) * clamp(1.25 - ed * 1.2, 0.25, 1);
            g.beginPath();
            g.arc(x, y, (q === 0 ? 1.35 : 1.05 * (1 - q / 8)) * u * Math.pow(s, 0.1), 0, Math.PI * 2);
            g.fill();
          }
        }
        g.globalCompositeOperation = 'source-over';
      }
      // 事件点位
      if (fx.markers > 0) {
        for (const ev of view.events) {
          const [x, y] = view.toScreen(ev.x, ev.y);
          if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
          const a = fx.markers;
          if (ev.installed) {
            const per = 3600, boost = ev.id === fx.focusId ? fx.ripple : 0;
            g.lineWidth = (0.9 + 0.35 * boost) * u;
            for (let q = 0; q < 2; q++) {
              const ph = ((now + q * per / 2) % per) / per;
              const rr = (5 + (26 + 10 * boost) * (1 - Math.pow(1 - ph, 2.2))) * u;
              g.globalAlpha = Math.pow(1 - ph, 1.7) * (0.5 + 0.4 * boost) * a;
              g.strokeStyle = '#e8c887';
              g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke();
            }
            g.globalAlpha = 0.75 * a;
            g.strokeStyle = '#efd192';
            g.lineWidth = 0.8 * u;
            g.beginPath(); g.arc(x, y, 5.4 * u, 0, Math.PI * 2); g.stroke();
            g.globalAlpha = a;
            g.fillStyle = CINNABAR;
            g.beginPath(); g.arc(x, y, 3.2 * u, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,214,170,0.55)';
            g.beginPath(); g.arc(x - 0.9 * u, y - 0.9 * u, 1.1 * u, 0, Math.PI * 2); g.fill();
          } else {
            g.globalAlpha = 0.5 * a;
            g.strokeStyle = GOLD_DIM;
            g.lineWidth = 0.8 * u;
            g.beginPath(); g.arc(x, y, 5 * u, 0, Math.PI * 2); g.stroke();
            g.globalAlpha = a;
            g.fillStyle = GOLD_DIM;
            g.beginPath(); g.arc(x, y, 3 * u, 0, Math.PI * 2); g.fill();
          }
        }
      }
      // 标注：推到事件上以后才出现
      const la = fx.labels * smooth(2.4, 3.8, s);
      if (la > 0.01 && fx.focusId) {
        const ev = view.events.find(e => e.id === fx.focusId);
        if (ev) {
          g.textBaseline = 'middle';
          const label = (text, x, y, align, size) => {
            g.font = `${size * u}px ${fonts.kai}`;
            g.textAlign = align;
            g.globalAlpha = la * 0.8;
            g.strokeStyle = 'rgba(8,18,40,0.9)';
            g.lineWidth = 3.4 * u;
            g.lineJoin = 'round';
            g.strokeText(text, x, y);
            g.globalAlpha = la;
            g.fillStyle = INK;
            g.fillText(text, x, y);
          };
          for (const c of CONTEXT) {
            const [x, y] = view.toScreen(...project(c.lon, c.lat));
            g.globalAlpha = la * 0.9;
            g.fillStyle = '#e8c887';
            g.beginPath(); g.arc(x, y, 2.2 * u, 0, Math.PI * 2); g.fill();
            label(c.text, x + 8 * u, y + 0.5 * u, 'left', 14);
          }
          const [x, y] = view.toScreen(ev.x, ev.y);
          label(ev.name, x - 12 * u, y + 0.5 * u, 'right', 15);
        }
      }
      g.globalAlpha = 1;
    }

    function pointAt(L, d) {
      if (d < 0 || d > L.len) return null;
      const c = L.cum;
      let lo = 0, hi = c.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
      const t = (d - c[lo]) / ((c[hi] - c[lo]) || 1), p = L.pts;
      return [p[2 * lo] + (p[2 * hi] - p[2 * lo]) * t, p[2 * lo + 1] + (p[2 * hi + 1] - p[2 * lo + 1]) * t];
    }

    view.draw = function (now) {
      if (!paper) return;
      const c = view.cam, f = view.fx;
      const sig = [c.x.toFixed(3), c.y.toFixed(3), c.s.toFixed(5), f.paper, f.wash, f.front, f.mtn, f.waves, f.focusId, f.spot.toFixed(3)].join('|');
      // 镜头或开场参数一直在变（拖动、缩放、飞过去、开场）时，每帧都要重画不动的那一层：这时山只勾轮廓（省时间），
      // 停下来 0.2 秒以后再补画一次全的（拖动时鼠标事件和帧对不齐，中间偶尔一帧没动，不算停）
      const moving = lastSig !== '' && sig !== lastSig, t = performance.now();   // 用真的时钟（截图时 now 是停住的）
      if (moving) movedAt = t;
      if (dirty || moving || (liteShown && t - movedAt > 200)) {
        const lite = moving || (liteShown && t - movedAt <= 200);
        drawStatic(cctx, lite);
        liteShown = lite;
        lastSig = sig; dirty = false;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(cache, 0, 0);
      drawDynamic(ctx, now);
      view.stats.frames++;
    };
    return view;
  }

  SH.MapView = { create, project, unproject, LOCATE_SCALE };
})();
