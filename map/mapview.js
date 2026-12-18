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

  // ================= 山脉（装饰性的走向，照着摆山形；L 大、M 中、S 小） =================
  const RANGES = [
    ['喜马拉雅', 'L', [[74.5, 35.2], [78, 32.5], [81, 30.5], [84, 28.7], [87, 28.0], [90, 28.0], [93, 28.6], [95.5, 29.5]]],
    ['昆仑', 'L', [[75, 37], [78, 36.3], [82, 36.2], [86, 36.3], [90, 36.0], [94, 35.8], [98, 35.2], [100.5, 34.6]]],
    ['天山', 'L', [[74, 41], [78, 41.8], [82, 42.5], [86, 43.2], [90, 43.3], [94, 43.0]]],
    ['阿尔泰', 'M', [[86, 49], [88.5, 48], [91, 46.8], [93.5, 45.6]]],
    ['祁连', 'M', [[94.5, 39.6], [97, 39.0], [99.5, 38.4], [102, 37.6]]],
    ['巴颜喀拉', 'M', [[94, 34.5], [96.5, 34], [99, 33.3], [101.5, 32.8]]],
    ['横断', 'M', [[98.5, 31.5], [98.8, 29.5], [99.3, 27.5], [100, 26]]],
    ['秦岭', 'M', [[104.5, 34.3], [106.5, 34.0], [108.5, 33.9], [110.5, 33.9], [112, 33.8]]],
    ['大巴', 'S', [[107, 32.2], [109, 31.8], [110.3, 31.3]]],
    ['贺兰', 'S', [[105.8, 38.2], [106.0, 39.3]]],
    ['阴山', 'M', [[106.5, 41.0], [108.5, 41.2], [110.5, 41.1], [112.5, 41.0]]],
    ['太行', 'M', [[113.3, 35.3], [113.6, 36.5], [113.9, 37.8], [114.3, 39.0], [115.0, 40.0]]],
    ['燕山', 'M', [[115.5, 40.4], [116.5, 40.6], [117.5, 40.5], [118.5, 40.4], [119.3, 40.3]]],
    ['大兴安岭', 'M', [[119.8, 43.5], [120.5, 46], [121.5, 48.5], [123, 51]]],
    ['长白', 'M', [[125.5, 41.2], [127, 42], [128.5, 43], [130, 44]]],
    ['南岭', 'S', [[110, 25.5], [111.8, 25.2], [113.5, 25.0], [115, 24.9]]],
    ['武夷', 'S', [[116.4, 25.8], [117.2, 27], [118, 28]]],
    ['中央山脉', 'S', [[120.8, 22.5], [121.1, 23.8], [121.5, 24.8]]],
    ['兴都库什', 'M', [[66, 35], [69, 35.5], [72, 36.3]]],
    ['萨彦', 'M', [[92, 52], [96, 52.3], [100, 52]]],
    ['锡霍特', 'S', [[134, 44], [136, 46], [138, 48.5]]],
    ['掸邦', 'S', [[97, 25], [98, 23], [99, 21]]],
    ['长山', 'S', [[105, 19], [106.5, 17], [108, 15]]],
  ];
  // 一簇山的样子（泥金勾山：近山勾线加皴，远山只一道淡线）。
  // h：主峰高（像素，打开时的视野、1280×720 下）；asp：宽高比；n：一簇几座近山；far：后面几道远山；band：山带半宽（公里）；
  // gap：低于这个密度就断开留白；tries：每一步试几次；stroke：勾山的线起笔有多粗（像素）；rough：山脊的起伏；round：山头多圆（土山）
  const MCLS = {
    L: { h: [9, 16.5], asp: [1.0, 1.5], n: [2, 4], far: [1, 2], band: 105, gap: 0.33, tries: 3, stroke: 1.3, rough: 0.13, round: [0.0, 0.4] },
    M: { h: [6.5, 11.5], asp: [1.15, 1.8], n: [1, 3], far: [0, 1], band: 52, gap: 0.36, tries: 2, stroke: 1.15, rough: 0.1, round: [0.15, 0.6] },
    S: { h: [4.6, 7.4], asp: [1.6, 2.4], n: [1, 2], far: [0, 0], band: 26, gap: 0.42, tries: 1, stroke: 1.0, rough: 0.07, round: [0.5, 0.95] },
  };
  const NEAR_RANGES = new Set(['燕山', '太行']);   // 居庸关在这两道山交界的关沟里，镜头会推过去：密一点、清楚一点
  const MLEVELS = [{ z: 1, size: 1 }, { z: 2.4, size: 0.82 }, { z: 5.2, size: 0.7 }];   // 放大到 z 倍时补一层更小的山
  const GROW = 0.45;          // 山形随放大倍率长大得慢一些：大小 ∝ 倍率^0.45
  // 笔画分档：粗细按 0.3 × 1.25^档 分 9 档；种类按画的先后排（先画的在下面）
  const WCLS = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => 0.3 * Math.pow(1.25, i));
  const L_FAR = 0, L_FOOT = 1, L_CUN_HALF = 2, L_CUN = 3, L_SPINE = 4, L_RIDGE = 5;            // 远山、坡脚、皴（刚放大到能看见）、皴、山脊下来的一道、勾山
  const L_ALPHA = [0.4, 0.36, 0.24, 0.5, 0.58, 0.95];
  const F_FAR = 0, F_BODY = 1, F_TOP = 2, F_SHADE = 3;                                         // 远山的晕、整座山的晕、山脊下的晕、背光一侧
  const F_ALPHA = [0.035, 0.028, 0.065, 0.2];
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
  // 一个山尖：左坡、右坡（都从山脚到山顶），单位是像素（打开时、1280×720），y 朝下，山脚在 y = by
  function makePeak(r, cx, by, h, w, sharp) {
    const ax = cx + w * lerp(-0.15, 0.15, r()), ay = by - h;
    const lx = cx - w * 0.5 * lerp(0.85, 1.12, r()), rx = cx + w * 0.5 * lerp(0.85, 1.12, r());
    const slope = (bx) => {
      const pw = sharp ? lerp(1.2, 1.75, r()) : lerp(0.78, 1.08, r());
      const bump = r() < 0.6, bAt = lerp(0.28, 0.72, r()), bAmp = lerp(0.04, 0.12, r()) * (r() < 0.75 ? 1 : -0.6);
      const out = [];
      for (let i = 0; i <= 8; i++) {
        const s = i / 8;
        let f = Math.pow(s, pw);
        if (bump) f += bAmp * Math.exp(-Math.pow((s - bAt) / 0.13, 2));
        out.push([bx + (ax - bx) * s, by + (ay - by) * Math.min(1, f)]);
      }
      return out;
    };
    return { ax, ay, lx, rx, by, h, left: slope(lx), right: slope(rx) };
  }
  function pip(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  // 折线去掉落在 poly 里面的部分（后面的山尖挡住前面的线）
  function clipOutside(line, poly) {
    const out = [];
    let cur = null;
    const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    let pin = pip(line[0][0], line[0][1], poly);
    if (!pin) cur = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.35));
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
  // 一簇山：一到四个山尖叠在一起，后面的被前面的挡住；返回各种笔画（局部坐标）
  function makeCluster(r, C, sizeF) {
    const n = C.n[0] + Math.floor(r() * (C.n[1] - C.n[0] + 1));
    const h0 = lerp(C.h[0], C.h[1], Math.pow(r(), 1.25)) * sizeF;
    const w0 = h0 * lerp(C.asp[0], C.asp[1], r());
    const specs = [{ cx: 0, by: 0, h: h0, w: w0 }];
    const edge = { '-1': -w0 * 0.5, '1': w0 * 0.5 };
    let side = r() < 0.5 ? -1 : 1;
    for (let i = 1; i < n; i++) {
      const h = h0 * lerp(0.4, 0.78, r()) * (i > 2 ? 0.85 : 1);
      const w = h * lerp(C.asp[0], C.asp[1], r()) * lerp(0.95, 1.25, r());
      const front = r() < 0.2 && h < h0 * 0.62;
      const cx = edge[side] + side * w * lerp(0.02, 0.3, r());
      edge[side] = cx + side * w * 0.5;
      specs.push({ cx, by: front ? h0 * lerp(0.07, 0.15, r()) : -h0 * lerp(0.04, 0.2, r()) * (i > 2 ? 1.5 : 1), h, w });
      side = r() < 0.7 ? -side : side;
    }
    specs.sort((a, b) => a.by - b.by);   // 山脚越高越靠后，先画
    const peaks = specs.map(s => makePeak(r, s.cx, s.by, s.h, s.w, r() < C.sharp));
    const sil = peaks.map(p => p.left.concat(p.right.slice(0, -1).reverse()));
    const main = [], thin = [], tex = [], wash = [], wash2 = [];
    peaks.forEach((p, i) => {
      const front = sil.slice(i + 1);
      const clip = line => front.reduce((acc, poly) => acc.flatMap(l => clipOutside(l, poly)), [line]);
      const i0 = r() < 0.6 ? 0 : 1, kr = Math.round(lerp(2, 5, r())), kEnd = r() < 0.5 ? 0 : 1;
      const m = p.left.slice(i0);
      for (let k = 7; k >= kr; k--) m.push(p.right[k]);
      clip(m).forEach(l => main.push(l));
      const t = [];
      for (let k = kr; k >= kEnd; k--) t.push(p.right[k]);
      clip(t).forEach(l => thin.push(l));
      // 背光一侧（右边）：山脊线到右坡之间
      const rb = [p.ax + (p.rx - p.ax) * 0.2, p.by];
      const ridge = s => [lerp(p.ax, rb[0], s) + Math.sin(s * Math.PI) * (p.rx - p.ax) * 0.06, lerp(p.ay, rb[1], s)];
      const inset = (f, k) => { const q = p.right[k], s = (q[1] - p.ay) / (p.by - p.ay || 1), rp = ridge(clamp(s, 0, 1)); return [lerp(rp[0], q[0], f), q[1]]; };
      const poly = p.right.slice();
      for (let k = 0; k <= 4; k++) poly.push(ridge(k / 4));
      const hidden = poly.some(q => front.some(f => pip(q[0], q[1], f)));
      if (!hidden) {
        wash.push(poly);
        const near = [];
        for (let k = 8; k >= 1; k--) near.push(inset(0.42, k));
        for (let k = 4; k >= 0; k--) near.push(ridge(k / 4));
        wash2.push(near);
      }
      if (C.tex && p.h > 7) {
        for (let j = 0; j < C.tex; j++) {
          const f = j === 0 ? lerp(0.45, 0.6, r()) : lerp(0.72, 0.85, r());
          const a = Math.round(lerp(4, 6, r())), b = Math.round(lerp(1, 3, r()));
          const l = [];
          for (let k = a; k >= b; k--) l.push(inset(f, k));
          clip(l).forEach(x => tex.push(x));
        }
      }
    });
    // 整簇略微倾斜，朝向各不相同
    const skew = lerp(-0.14, 0.14, r());
    const fix = l => Float32Array.from(l.flatMap(q => [q[0] - q[1] * skew, q[1]]));
    const g = { main: main.map(fix), thin: thin.map(fix), tex: tex.map(fix), wash: wash.map(fix), wash2: wash2.map(fix) };
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const k of ['main', 'thin', 'wash']) for (const l of g[k]) { const bb = bboxOf(l); a = Math.min(a, bb[0]); b = Math.min(b, bb[1]); c = Math.max(c, bb[2]); d = Math.max(d, bb[3]); }
    g.bbox = [a, b, c, d];
    return g;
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
    const riverIn = (x0, y0, x1, y1) => {
      for (let gx = Math.floor(x0 / RC); gx <= Math.floor(x1 / RC); gx++) for (let gy = Math.floor(y0 / RC); gy <= Math.floor(y1 / RC); gy++) {
        const a = rgrid.get(gx + ',' + gy);
        if (!a) continue;
        for (let i = 0; i < a.length; i += 2) if (a[i] >= x0 && a[i] <= x1 && a[i + 1] >= y0 && a[i + 1] <= y1) return true;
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
    const events = [project(116.07, 40.29)];

    const glyphs = [];
    const GC = 70, ggrid = new Map();
    const addGrid = (g, i) => {
      const key = Math.floor(g.x / GC) + ',' + Math.floor(g.y / GC);
      if (!ggrid.has(key)) ggrid.set(key, []);
      ggrid.get(key).push(i);
    };
    // 某个倍率下这簇山在屏幕上的框（像素，y 朝下）
    const boxAt = (g, x, y, z) => {
      const kz = K0REF * z, sz = Math.pow(z, GROW);
      return [x * kz + g.bbox[0] * sz, -y * kz + g.bbox[1] * sz, x * kz + g.bbox[2] * sz, -y * kz + g.bbox[3] * sz];
    };
    function accept(g, x, y, lv) {
      const z = MLEVELS[lv].z, kz = K0REF * z;
      const b = boxAt(g, x, y, z);
      // 地上：四角和山脚中间都要在陆地上，离海、湖有点距离
      const margin = 2.5 / kz + 8;
      for (const [sx, sy] of [[b[0], b[3]], [b[2], b[3]], [(b[0] + b[2]) / 2, b[3]], [b[0], b[1]], [b[2], b[1]], [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]]) {
        const wx = sx / kz, wy = -sy / kz;
        if (mask.type(wx, wy) !== 2 || mask.waterDist(wx, wy) < margin) return false;
      }
      // 离大河远一点
      const pad = 1.5 / kz;
      if (riverIn(b[0] / kz - pad, -b[3] / kz - pad, b[2] / kz + pad, -b[1] / kz + pad)) return false;
      // 定位以后标注的地方
      const b7 = boxAt(g, x, y, LOCATE_SCALE), w7 = [b7[0] / k7, -b7[3] / k7, b7[2] / k7, -b7[1] / k7];
      for (const c of clear) if (w7[0] < c[2] && w7[2] > c[0] && w7[1] < c[3] && w7[3] > c[1]) return false;
      // 不和已经摆好的山重叠
      const reach = 320 / Math.pow(z, 1 - GROW) + 60;
      for (let gx = Math.floor((x - reach) / GC); gx <= Math.floor((x + reach) / GC); gx++) for (let gy = Math.floor((y - reach) / GC); gy <= Math.floor((y + reach) / GC); gy++) {
        const list = ggrid.get(gx + ',' + gy);
        if (!list) continue;
        for (const i of list) {
          const o = glyphs[i], ob = boxAt(o, o.x, o.y, z);
          if (b[0] < ob[2] + 1.2 && b[2] > ob[0] - 1.2 && b[1] < ob[3] + 1.2 && b[3] > ob[1] - 1.2) return false;
        }
      }
      return true;
    }
    RANGES.forEach(([, cls, pts], ri) => {
      const C = MCLS[cls];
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
      MLEVELS.forEach((Lv, lv) => {
        const r = rand(1000 + ri * 97 + lv * 13);
        const kz = K0REF * Lv.z, sz = Math.pow(Lv.z, GROW);
        const hMean = (C.h[0] + C.h[1]) / 2 * Lv.size;
        const stepKm = hMean * (C.asp[0] + C.asp[1]) / 2 * (1 + (C.n[0] + C.n[1]) * 0.16) * sz / kz;
        for (let s = r() * stepKm * 0.6 - stepKm * 0.2; s < total + stepKm * 0.2; s += stepKm * lerp(0.55, 1.2, r())) {
          const ss = clamp(s, 0, total);
          const [px, py, tx, ty] = at(ss);
          let dn = noise1(ss / 190 + ri * 3.7, 40 + ri);
          for (const e of events) if (Math.hypot(px - e[0], py - e[1]) < 160) dn += 0.3;
          if (dn < C.gap) continue;
          for (let a = 0; a < C.tries; a++) {
            const off = (r() * 2 - 1) * C.band * (a === 0 ? 0.55 : 1);
            const along = (r() - 0.5) * stepKm * 0.5;
            const x = px + (-ty) * off + tx * along, y = py + tx * off + ty * along;
            const g = makeCluster(r, C, Lv.size);
            if (accept(g, x, y, lv)) {
              g.x = x; g.y = y; g.lvl = lv; g.cls = cls; g.stroke = C.stroke;
              g.rev = 0;
              glyphs.push(g); addGrid(g, glyphs.length - 1);
            }
          }
        }
        // 山带外面零星几个小山包（散一点）
        const strays = Math.round(total / 900 * (lv + 1));
        for (let k = 0; k < strays; k++) {
          const [px, py, tx, ty] = at(r() * total);
          const off = (r() < 0.5 ? -1 : 1) * C.band * lerp(1.25, 2.1, r());
          const x = px + (-ty) * off, y = py + tx * off;
          const g = makeCluster(r, MCLS.S, Lv.size * lerp(0.75, 0.95, r()));
          if (accept(g, x, y, lv)) { g.x = x; g.y = y; g.lvl = lv; g.cls = 'S'; g.stroke = MCLS.S.stroke; g.rev = 0; glyphs.push(g); addGrid(g, glyphs.length - 1); }
        }
      });
    });
    // 开场时一簇一簇淡入：大致从西往东，带一点错落
    const r = rand(77);
    for (const g of glyphs) g.rev = clamp((g.x + 4200) / 8400, 0, 1) * 0.8 + r() * 0.2;
    return glyphs;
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
    let paper = null, paperPattern = null, dirty = true, lastSig = '';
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
        let pen = -1;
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

    function drawStatic(g) {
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
      drawMountains(g, R, k, u, gold);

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

    function drawMountains(g, R, k, u, gold) {
      const fx = view.fx, s = view.cam.s, W = view.W, H = view.H;
      const sz = u * Math.pow(s, GROW);
      const la = MLEVELS.map((L, i) => (i === 0 ? 1 : smooth(L.z * 0.78, L.z, s)));
      const groups = new Map();
      const get = (key) => { let p = groups.get(key); if (!p) { p = new Path2D(); groups.set(key, p); } return p; };
      const ox = W / 2 - view.cam.x * k, oy = H / 2 + view.cam.y * k;
      const intro = fx.mtn;
      for (const gl of P.glyphs) {
        let a = la[gl.lvl];
        if (a < 0.02) continue;
        if (intro != null) a *= smooth(gl.rev * 0.78, gl.rev * 0.78 + 0.22, intro);
        if (a < 0.02) continue;
        const gx = ox + gl.x * k, gy = oy - gl.y * k;
        if (gx + gl.bbox[2] * sz < -10 || gx + gl.bbox[0] * sz > W + 10 || gy + gl.bbox[3] * sz < -10 || gy + gl.bbox[1] * sz > H + 10) continue;
        const b = Math.max(1, Math.round(a * 8));
        const add = (path, l, close) => {
          path.moveTo(gx + l[0] * sz, gy + l[1] * sz);
          for (let i = 2; i < l.length; i += 2) path.lineTo(gx + l[i] * sz, gy + l[i + 1] * sz);
          if (close) path.closePath();
        };
        for (const l of gl.wash) add(get('w' + b), l, true);
        for (const l of gl.wash2) add(get('v' + b), l, true);
        for (const l of gl.main) add(get('m' + gl.cls + b), l);
        for (const l of gl.thin) add(get('t' + b), l);
        if (sz > 1.25 * u) for (const l of gl.tex) add(get('x' + b), l);
      }
      const grow = Math.pow(s, 0.14);
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [key, path] of groups) {
        const b = +key.slice(-1) / 8, kind = key[0];
        if (kind === 'w') { g.globalAlpha = b; g.fillStyle = 'rgba(2,6,18,0.26)'; g.fill(path); }
        else if (kind === 'v') { g.globalAlpha = b; g.fillStyle = 'rgba(2,6,18,0.16)'; g.fill(path); }
      }
      for (const [key, path] of groups) {
        const b = +key.slice(-1) / 8, kind = key[0];
        if (kind === 'm') {
          const C = MCLS[key[1]];
          g.globalAlpha = b * 0.92; g.strokeStyle = gold; g.lineWidth = Math.max(0.5, C.stroke * u * grow); g.stroke(path);
        } else if (kind === 't') {
          g.globalAlpha = b * 0.62; g.strokeStyle = gold; g.lineWidth = Math.max(0.45, 0.68 * u * grow); g.stroke(path);
        } else if (kind === 'x') {
          g.globalAlpha = b * 0.42 * smooth(1.25, 1.7, sz / u); g.strokeStyle = gold; g.lineWidth = Math.max(0.4, 0.55 * u * grow); g.stroke(path);
        }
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
      if (dirty || sig !== lastSig) {
        drawStatic(cctx);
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
