// 五千年时间轴：画面底部的一条泥金刻尺（约公元前 3000 年到公元 2000 年）。由 map/screen.js 驱动，自己不开计时器。
// 用法：
//   const tl = SH.Timeline.create(canvas, { eras, range, events, fonts, onPick(id), onWake() });
//   tl.resize(cssW, cssH, dpr, u)；tl.update(dt) → 还在动吗；tl.draw()（有变化才真的画）
//   tl.view() / tl.setView([a, b])：刻尺上看得见的那一段；tl.cursor() / tl.setCursor(t)：游标；tl.year()：游标所在年份（显示用）
//   tl.eraAt(t)、tl.eraByName(名字)、tl.eraView(时代)、tl.zoomToEra(时代)、tl.settle()（正在播的缩放直接到头）
// 年份：显示用的年份公元前是负数、没有 0 年；刻尺内部用天文纪年（公元前 1 年 = 0、公元前 2 年 = -1），量距离不会差一年。
// 操作：拖动刻尺粗选；滚轮或双指放大细选（放大后出现百年、十年、一年的刻度）；点时代名放大到这个时代；点朱砂点等于定位那个事件。
// 颜色和界面元素同一套（map/theme.css 第一块，照抄关城）：刻线用页面字色 #ffe6af，游标、年份、当前时代用强调字色 #fff3d1，
// 别的时代名、刻度年份、“本版暂无事件”用小字色 #b7cfba；事件点和地图上一样是朱砂色。
// 字下面都垫一道和纸一样深的边（haloText），压在地图的线和山上也看得清。游标正停在事件点上时，点旁边不再写年份。
window.SH = window.SH || {};
(function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const astro = y => (y < 0 ? y + 1 : y);                    // 显示年份 → 天文纪年
  const display = a => { const r = Math.round(a); return r <= 0 ? r - 1 : r; };   // 天文纪年 → 显示年份
  const MIN_SPAN = 24;

  function create(canvas, opts) {
    const ctx = canvas.getContext('2d');
    const fonts = Object.assign({ kai: 'serif', song: 'serif', num: 'serif' }, opts.fonts || {});
    const D0 = astro(opts.range.from), D1 = astro(opts.range.to);
    const eras = opts.eras.map((e, i, all) => ({
      name: e.name, approx: !!e.approx, start: e.start,
      a0: astro(e.start), a1: i + 1 < all.length ? astro(all[i + 1].start) : D1,
    }));
    let events = [];
    const tl = {
      W: 1280, H: 112, dpr: 1, u: 1,
      fx: { alpha: 1 },
    };
    let view = [D0, D1], cursor = astro(1449);
    let target = null;          // 滚轮缓动的目标视野
    let tween = null;           // 点时代名时的平滑缩放 { v0, v1, c0, c1, t, dur }
    let dirty = true, labels = [], dots = [];
    let drag = null;
    const pointers = new Map();
    let pinch = null;

    tl.setEvents = function (evs) {
      events = (evs || []).map(e => ({ id: e.id, a: astro(e.year), year: e.year, installed: !!e.installed }));
      dirty = true;
    };
    tl.setEvents(opts.events);
    tl.astro = astro; tl.display = display;

    const geom = () => {
      const u = tl.u;
      return { xL: 64 * u, xR: tl.W - 236 * u, base: 74 * u, u };
    };
    const X = (a, G) => G.xL + (a - view[0]) / (view[1] - view[0]) * (G.xR - G.xL);
    const T = (x, G) => view[0] + (x - G.xL) / (G.xR - G.xL) * (view[1] - view[0]);

    function fixView(v) {
      let span = clamp(v[1] - v[0], MIN_SPAN, D1 - D0), a = v[0];
      if (a < D0) a = D0;
      if (a + span > D1) a = D1 - span;
      return [a, a + span];
    }
    tl.view = () => view.slice();
    tl.setView = v => { view = fixView(v); target = null; dirty = true; };
    tl.cursor = () => cursor;
    tl.setCursor = c => { cursor = clamp(c, D0, D1); dirty = true; };
    tl.year = () => display(cursor);
    tl.eraAt = a => { let e = eras[0]; for (const x of eras) if (Math.round(a) >= x.a0) e = x; return e; };
    tl.eraByName = n => eras.find(e => e.name === n) || null;
    tl.eraView = e => {
      const len = Math.max(e.a1 - e.a0, MIN_SPAN * 0.7), span = len / 0.7, pad = (span - len) / 2;
      return fixView([e.a0 - pad, e.a1 + pad]);
    };
    tl.zoomToEra = (e, cursorTo) => {
      tween = { v0: view.slice(), v1: tl.eraView(e), c0: cursor, c1: cursorTo == null ? e.a0 : cursorTo, t: 0, dur: 0.65 };
      target = null; dirty = true;
      opts.onWake && opts.onWake();
    };
    tl.settle = () => {
      if (tween) { view = tween.v1; cursor = tween.c1; tween = null; }
      if (target) { view = target; target = null; }
      dirty = true;
    };
    tl.invalidate = () => { dirty = true; };
    // 这个时代的名字现在画在哪（画布里的坐标，名字的正中）；挤得没画出来就是 null。给自测、截图点它用
    tl.labelPoint = n => { const l = labels.find(x => x.era.name === n); return l ? { x: (l.x0 + l.x1) / 2, y: (l.y0 + l.y1) / 2 } : null; };
    // 这一年（显示用的年份）现在在刻尺上的哪一点（画布里的坐标）；不在看得见的那一段里是 null。给开头那一层（map/prologue.js）用
    tl.yearPoint = y => { const G = geom(), x = X(astro(y), G); return x >= G.xL - 1 && x <= G.xR + 1 ? { x, y: G.base } : null; };

    tl.resize = function (w, h, dpr, u) {
      tl.W = w; tl.H = h; tl.u = u;
      const r = Math.min(dpr || 1, 1920 / w);
      tl.dpr = r;
      canvas.width = Math.max(1, Math.round(w * r)); canvas.height = Math.max(1, Math.round(h * r));
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      dirty = true;
    };

    // 两个视野之间按“对数跨度”插值，缩放看起来匀
    function mixView(a, b, t) {
      const ca = (a[0] + a[1]) / 2, cb = (b[0] + b[1]) / 2;
      const sa = Math.log(a[1] - a[0]), sb = Math.log(b[1] - b[0]);
      const span = Math.exp(lerp(sa, sb, t)), c = lerp(ca, cb, t);
      return [c - span / 2, c + span / 2];
    }
    tl.mixView = mixView;

    tl.update = function (dt) {
      let busy = false;
      if (tween) {
        tween.t += dt;
        const e = easeInOut(clamp(tween.t / tween.dur, 0, 1));
        view = fixView(mixView(tween.v0, tween.v1, e));
        cursor = lerp(tween.c0, tween.c1, e);
        if (tween.t >= tween.dur) tween = null;
        dirty = true; busy = true;
      }
      if (target) {
        const f = 1 - Math.exp(-dt / 0.09);
        const nv = mixView(view, target, f);
        if (Math.abs(nv[0] - target[0]) + Math.abs(nv[1] - target[1]) < 0.05) { view = target; target = null; } else view = fixView(nv);
        dirty = true; busy = true;
      }
      if (drag && drag.edge) {
        // 拖到刻尺两头以外：刻尺跟着往那边走
        const G = geom(), span = view[1] - view[0];
        const shift = drag.edge * span * 0.9 * dt;
        view = fixView([view[0] + shift, view[1] + shift]);
        cursor = clamp(T(drag.x, G), D0, D1);
        dirty = true; busy = true;
      }
      return busy || pointers.size > 0;
    };

    // ----- 画 -----
    tl.draw = function () {
      if (!dirty) return;
      dirty = false;
      const g = ctx, W = tl.W, H = tl.H, G = geom(), u = G.u;
      g.setTransform(tl.dpr, 0, 0, tl.dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.globalAlpha = tl.fx.alpha;
      // 底：往下渐深，让刻尺在地图上看得清
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, 'rgba(3,9,24,0)');
      bg.addColorStop(0.42, 'rgba(3,9,24,0.38)');
      bg.addColorStop(1, 'rgba(2,7,19,0.8)');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);

      const span = view[1] - view[0], ppy = (G.xR - G.xL) / span;
      // 刻尺的线：一根细金线，两头淡出去
      const ag = g.createLinearGradient(G.xL - 34 * u, 0, G.xR + 34 * u, 0);
      ag.addColorStop(0, 'rgba(255,230,175,0)');
      ag.addColorStop(0.05, 'rgba(255,230,175,0.62)');
      ag.addColorStop(0.95, 'rgba(255,230,175,0.62)');
      ag.addColorStop(1, 'rgba(255,230,175,0)');
      g.fillStyle = ag;
      g.fillRect(G.xL - 34 * u, G.base - 0.5, G.xR - G.xL + 68 * u, Math.max(1, 0.9 * u));

      // 刻度：千年、百年、十年、一年，间距够了才慢慢出现
      const eraStarts = new Set(eras.map(e => e.a0));
      const LEVELS = [[1000, 6, 0], [100, 4.5, 5], [10, 3, 5], [1, 2, 4.5]];
      g.fillStyle = '#ffe6af';
      let labelStep = 0;
      for (const [L, hgt, minPx] of LEVELS) {
        const sp = L * ppy;
        const vis = L === 1000 ? 1 : smooth(minPx * u, minPx * u * 2.4, sp);
        if (vis < 0.03) continue;
        if (!labelStep && sp >= 70 * u && span < 1800) labelStep = L;
        const y0 = display(view[0]), y1 = display(view[1]);
        const first = Math.ceil(y0 / L) * L;
        for (let Y = first; Y <= y1; Y += L) {
          if (Y === 0) continue;
          let coarser = false;
          for (const [M] of LEVELS) if (M > L && Y % M === 0) { coarser = true; break; }
          if (coarser) continue;
          const a = astro(Y);
          if (eraStarts.has(a)) continue;
          const x = X(a, G);
          if (x < G.xL - 1 || x > G.xR + 1) continue;
          const h = hgt * u * (0.45 + 0.55 * vis);
          g.globalAlpha = tl.fx.alpha * vis * (L >= 100 ? 0.75 : 0.55);
          g.fillRect(Math.round(x * tl.dpr) / tl.dpr - 0.5, G.base - h, Math.max(1 / tl.dpr, 0.8 * u), h);
        }
      }
      // 放大以后，较粗一级的刻度旁边写年份（小、淡）
      if (labelStep) {
        const sp = labelStep * ppy, a = smooth(70 * u, 110 * u, sp) * smooth(1800, 1300, span);
        if (a > 0.02) {
          g.textBaseline = 'alphabetic';
          const y0 = display(view[0]), y1 = display(view[1]);
          for (let Y = Math.ceil(y0 / labelStep) * labelStep; Y <= y1; Y += labelStep) {
            if (Y === 0) continue;
            const x = X(astro(Y), G);
            if (x < G.xL + 10 * u || x > G.xR - 10 * u) continue;
            if (Math.abs(x - X(cursor, G)) < 46 * u) continue;
            g.globalAlpha = tl.fx.alpha * a * 0.55;
            haloText(g, Y < 0 ? '前 ' + -Y : String(Y), x, G.base - 10 * u, `${10.5 * u}px ${fonts.num}`, '#b7cfba', 2.6 * u, 'center');
          }
        }
      }
      // 时代：起始年刻一道，名字挤得下才写
      const cur = tl.eraAt(cursor);
      g.font = `${13 * u}px ${fonts.kai}`;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      labels = [];
      let lastRight = -Infinity;
      for (const e of eras) {
        const x0 = X(e.a0, G), x1 = X(e.a1, G);
        if (x1 < G.xL - 2 || x0 > G.xR + 2) continue;
        if (x0 >= G.xL - 1 && x0 <= G.xR + 1) {
          g.globalAlpha = tl.fx.alpha * 0.85;
          g.fillStyle = '#ffe6af';
          g.fillRect(Math.round(x0 * tl.dpr) / tl.dpr - 0.5, G.base - 9 * u, Math.max(1 / tl.dpr, 0.9 * u), 12.5 * u);
        }
        const vx0 = Math.max(x0, G.xL), vx1 = Math.min(x1, G.xR);
        const w = g.measureText(e.name).width;
        const cx = (vx0 + vx1) / 2;
        if (vx1 - vx0 < w + 7 * u || cx - w / 2 < lastRight + 6 * u) continue;
        lastRight = cx + w / 2;
        const isCur = e === cur;
        g.globalAlpha = tl.fx.alpha * (isCur ? 1 : 0.8);
        haloText(g, e.name, cx, G.base + 21 * u, `${13 * u}px ${fonts.kai}`, isCur ? '#fff3d1' : '#b7cfba', 3 * u, 'center');
        labels.push({ era: e, x0: cx - w / 2 - 5 * u, x1: cx + w / 2 + 5 * u, y0: G.base + 6 * u, y1: G.base + 28 * u });
      }
      // 有事件的年份：小朱砂点；放大到看得清时旁边写年份
      dots = [];
      for (const ev of events) {
        const x = X(ev.a, G);
        if (x < G.xL - 4 || x > G.xR + 4) continue;
        g.globalAlpha = tl.fx.alpha;
        g.fillStyle = ev.installed ? '#c4462c' : '#8f774c';
        g.beginPath(); g.arc(x, G.base, 3.3 * u, 0, Math.PI * 2); g.fill();
        g.globalAlpha = tl.fx.alpha * 0.7;
        g.strokeStyle = ev.installed ? '#fff3d1' : '#8f774c';
        g.lineWidth = 0.8 * u;
        g.beginPath(); g.arc(x, G.base, 5.6 * u, 0, Math.PI * 2); g.stroke();
        // 游标正停在这个点上时不写：上面的大年份已经是它了
        const la = smooth(0.85, 1.6, ppy) * smooth(6 * u, 12 * u, Math.abs(x - X(cursor, G)));
        if (la > 0.02) {
          g.globalAlpha = tl.fx.alpha * la * 0.9;
          haloText(g, ev.year < 0 ? '前 ' + -ev.year : String(ev.year), x + 8 * u, G.base - 7 * u, `${11.5 * u}px ${fonts.num}`, '#fff3d1', 3 * u);
        }
        dots.push({ id: ev.id, x });
      }
      // 游标：细金针，上面是年份
      const cx = clamp(X(cursor, G), G.xL, G.xR);
      g.globalAlpha = tl.fx.alpha;
      const ng = g.createLinearGradient(0, G.base - 36 * u, 0, G.base + 10 * u);
      ng.addColorStop(0, 'rgba(255,243,209,0)');
      ng.addColorStop(0.25, 'rgba(255,243,209,0.95)');
      ng.addColorStop(1, 'rgba(255,243,209,0.85)');
      g.fillStyle = ng;
      g.fillRect(cx - 0.5 * Math.max(1 / tl.dpr, 0.9 * u), G.base - 36 * u, Math.max(1 / tl.dpr, 0.9 * u), 46 * u);
      g.fillStyle = '#fff3d1';
      g.beginPath();
      g.moveTo(cx, G.base - 3.6 * u); g.lineTo(cx + 3.2 * u, G.base); g.lineTo(cx, G.base + 3.6 * u); g.lineTo(cx - 3.2 * u, G.base);
      g.closePath(); g.fill();

      const Y = display(cursor);
      const approx = cur.approx;
      const pre = Y < 0 ? (approx ? '约前' : '前') : (approx ? '约' : '');
      const num = String(Math.abs(Y));
      g.textBaseline = 'alphabetic';
      g.font = `${34 * u}px ${fonts.num}`;
      const nw = g.measureText(num).width;
      g.font = `${17 * u}px ${fonts.song}`;
      const pw = pre ? g.measureText(pre).width + 5 * u : 0;
      g.font = `${15 * u}px ${fonts.kai}`;
      const ew = g.measureText(cur.name).width;
      const hasEvent = events.some(ev => ev.a >= cur.a0 && ev.a < cur.a1);
      g.font = `${12 * u}px ${fonts.song}`;
      const hint = hasEvent ? '' : '本版暂无事件';
      const hw = hint ? g.measureText(hint).width + 12 * u : 0;
      let left = cx - (pw + nw) / 2;
      const total = pw + nw + 10 * u + ew + hw;
      left = clamp(left, 10 * u, W - 10 * u - total);
      const by = 38 * u;
      if (pre) haloText(g, pre, left, by, `${17 * u}px ${fonts.song}`, '#fff3d1', 3.4 * u);
      haloText(g, num, left + pw, by, `${34 * u}px ${fonts.num}`, '#fff3d1', 5 * u);
      haloText(g, cur.name, left + pw + nw + 10 * u, by, `${15 * u}px ${fonts.kai}`, '#efeee5', 3.4 * u);
      if (hint) {
        g.globalAlpha = tl.fx.alpha * 0.75;
        haloText(g, hint, left + pw + nw + 10 * u + ew + 12 * u, by - 0.5 * u, `${12 * u}px ${fonts.song}`, '#b7cfba', 3 * u);
      }
      g.globalAlpha = 1;
    };
    // 字下面先垫一道和纸一样深的边（和地图上“居庸关”“京师”的写法一样），时间轴上的字压在地图的线、山上也看得清；不是发光的描边
    function haloText(g, s, x, y, font, color, halo, align) {
      g.font = font;
      g.textAlign = align || 'left';
      g.lineJoin = 'round';
      g.lineWidth = halo;
      g.strokeStyle = 'rgba(8,18,40,0.82)';
      g.strokeText(s, x, y);
      g.fillStyle = color;
      g.fillText(s, x, y);
    }

    // ----- 操作 -----
    const local = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    function hitAt(x, y) {
      const G = geom(), u = G.u;
      if (Math.abs(y - G.base) < 14 * u) for (const d of dots) if (Math.abs(x - d.x) < 10 * u) return { dot: d.id };
      for (const l of labels) if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1) return { era: l.era };
      if (y > 26 * u && x > G.xL - 30 * u && x < G.xR + 30 * u) return { ruler: true };
      return null;
    }
    function scrubTo(x) {
      const G = geom();
      drag.x = x;
      drag.edge = x < G.xL ? -smooth(0, 60 * G.u, G.xL - x) : x > G.xR ? smooth(0, 60 * G.u, x - G.xR) : 0;
      if (view[1] - view[0] >= D1 - D0 - 1) drag.edge = 0;
      cursor = clamp(T(clamp(x, G.xL, G.xR), G), D0, D1);
      dirty = true;
    }
    canvas.addEventListener('pointerdown', e => {
      const [x, y] = local(e);
      pointers.set(e.pointerId, { x, y });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.abs(a.x - b.x) || 1, v: view.slice() };
        drag = null;
        return;
      }
      const h = hitAt(x, y);
      if (!h) return;
      if (h.dot) { opts.onPick && opts.onPick(h.dot); return; }
      if (h.era) { tl.zoomToEra(h.era); return; }
      tween = null;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 没关系 */ }
      drag = { x, edge: 0 };
      scrubTo(x);
      opts.onWake && opts.onWake();
    });
    canvas.addEventListener('pointermove', e => {
      const [x, y] = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x, y });
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const f = pinch.d / (Math.abs(a.x - b.x) || 1);
        const c = cursor;
        view = fixView([c - (c - pinch.v[0]) * f, c + (pinch.v[1] - c) * f]);
        dirty = true;
        opts.onWake && opts.onWake();
        return;
      }
      if (drag) { scrubTo(x); opts.onWake && opts.onWake(); return; }
      const h = hitAt(x, y);
      canvas.style.cursor = h ? (h.ruler ? 'ew-resize' : 'pointer') : '';
    });
    const up = e => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) drag = null;
      opts.onWake && opts.onWake();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const base = target || view, f = Math.exp(dy * 0.0016);
      const G = geom();
      // 以游标为中心放大缩小（游标看不见时以鼠标为中心）
      const cx = X(cursor, G);
      const anchor = cx >= G.xL && cx <= G.xR ? cursor : T(local(e)[0], G);
      target = fixView([anchor - (anchor - base[0]) * f, anchor + (base[1] - anchor) * f]);
      tween = null;
      opts.onWake && opts.onWake();
    }, { passive: false });

    return tl;
  }

  SH.Timeline = { create, astro, display };
})();
