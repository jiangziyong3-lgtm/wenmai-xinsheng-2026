// 地图屏 SH.MapScreen：把山河图（map/mapview.js）、时间轴（map/timeline.js）、事件卡（map/card.js）拼在一起。
// 接口（和任务书一致）：
//   SH.MapScreen.mount(el, { events, onEnter(id, { at }), onSources(id) })   只调用一次
//   SH.MapScreen.show({ focus, instant })   第一次 show 且没有 instant：播开场；instant + focus：直接停在那个事件上、卡片开着
//   SH.MapScreen.hide()                     停止一切绘制和计时并隐藏
//   SH.MapScreen.locate(id)                 播“定位到这个事件”（约 3.2 秒），结束时事件卡开着
//   SH.MapScreen.yearPoint(year)            时间轴上这一年在页面上的位置 { x, y }（给开头那一层 map/prologue.js 用）
//   SH.MapScreen.debug = { settle(), state(), freeze(毫秒), era(名字), eraPoint(名字), sources(), perf() }   测试和截图用
//     state() 里的 anim 是正在播的动画名（'intro' / 'locate' / null），moving 是地图或时间轴还在动（惯性、缩放），
//     span 是时间轴上看得见的那一段有多少年
// 动画都写成“时间 → 样子”，所以能停在任意时刻（截连拍），播的时候玩家一点就跳到结尾。
// 不动的时候每秒只画 20 帧左右（河上的流光和涟漪）；hide() 以后什么都不画。
window.SH = window.SH || {};
(function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const TL_H = 112, MAP_BOTTOM = 100, CARD_SPACE = 400;   // 设计尺寸（1280×720 时的像素）
  const INTRO_MS = 2400, LOCATE_MS = 3200;

  let el = null, root, mapCv, title, tlWrap, tlCv, locBtn;
  let view, tl, card;
  let events = [], cb = {};
  let visible = false, firstShow = true, pendingFocus = null;
  let raf = 0, timer = 0, last = 0, u = 1;
  let anim = null, frozen = null, moving = false;

  function evById(id) { return events.find(e => e.id === id) || null; }
  function firstInstalled() { return events.find(e => e.installed) || null; }
  function defaultYear() { const e = firstInstalled() || events[0]; return e ? e.year : 2000; }

  // ---------- 装 ----------
  function mount(container, opts) {
    if (root) return;
    opts = opts || {};
    el = container;
    events = (opts.events || []).slice().sort((a, b) => a.year - b.year);
    cb = { onEnter: opts.onEnter, onSources: opts.onSources };
    root = document.createElement('div');
    root.className = 'shm-root';
    mapCv = document.createElement('canvas');
    mapCv.className = 'shm-map';
    title = document.createElement('div');
    title.className = 'sh-title shm-title';
    title.textContent = '山河纪';
    tlWrap = document.createElement('div');
    tlWrap.className = 'shm-tl';
    tlCv = document.createElement('canvas');
    locBtn = document.createElement('button');
    locBtn.type = 'button';
    locBtn.className = 'sh-btn shm-locate';
    locBtn.textContent = '定位可玩事件';
    tlWrap.append(tlCv, locBtn);
    root.append(mapCv, title, tlWrap);
    el.appendChild(root);
    root.style.display = 'none';

    const css = getComputedStyle(root);
    const font = (name, fb) => (css.getPropertyValue(name) || '').trim() || fb;
    const fonts = {
      kai: font('--sh-font-kai', '"Kaiti SC","STKaiti","KaiTi",serif'),
      song: font('--sh-font', '"Songti SC","STSong","SimSun",serif'),
      num: font('--sh-font-num', '"Palatino Linotype","Book Antiqua",Palatino,Georgia,serif'),
    };
    view = SH.MapView.create(mapCv, { events, fontKai: fonts.kai, onPick: pick, onWake: wake });
    tl = SH.Timeline.create(tlCv, { eras: SH.eras, range: SH.timelineRange, events, fonts, onPick: pick, onWake: wake });
    tl.setCursor(tl.astro(defaultYear()));
    card = SH.Card.create(root, {
      onEnter: (id, o) => { if (cb.onEnter) cb.onEnter(id, o); },
      onSources: id => { if (cb.onSources) cb.onSources(id); },
      onClose: wake,
    });
    locBtn.style.display = firstInstalled() ? '' : 'none';
    locBtn.addEventListener('click', () => { const e = firstInstalled(); if (e) pick(e.id); });   // 已经停在那里、卡片开着就不再飞一遍

    // 播动画的时候，点一下（或滚一下）直接跳到结尾
    const skip = e => {
      if (!anim || frozen != null) return;
      settleAnim();
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      wake();
    };
    root.addEventListener('pointerdown', skip, true);
    root.addEventListener('wheel', skip, { capture: true, passive: false });
    window.addEventListener('resize', () => { if (visible) layout(); });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (visible) layout(); }).observe(el);
  }

  let lastSize = '';
  function layout() {
    const W = Math.max(1, el.clientWidth || window.innerWidth), H = Math.max(1, el.clientHeight || window.innerHeight);
    const dpr = window.devicePixelRatio || 1;
    const key = W + 'x' + H + '@' + dpr;
    if (key === lastSize) return;
    lastSize = key;
    u = Math.min(W / 1280, H / 720);
    root.style.setProperty('--shm-u', u.toFixed(4));
    view.resize(W, H, dpr, { u, bottom: MAP_BOTTOM * u, right: CARD_SPACE * u });
    tl.resize(W, TL_H * u, dpr, u);
    wake();
  }

  function pick(id) {
    const ev = evById(id);
    if (!ev) return;
    // 已经停在这个事件上、卡片也开着：不用再飞一遍
    if (view.fx.focusId === id && card.isOpen() && !anim) {
      const c = view.focusCam(ev.place.lon, ev.place.lat);
      if (Math.abs(Math.log(view.cam.s / c.s)) < 0.05 && Math.hypot(view.cam.x - c.x, view.cam.y - c.y) * view.k0 * view.cam.s < 8) return;
    }
    locate(id);
  }

  // ---------- 几种状态 ----------
  function setNational() {
    const fx = view.fx;
    Object.assign(fx, { paper: 1, wash: 1, front: null, mtn: null, waves: 1, markers: 1, labels: 0, focusId: null, spot: 0, ripple: 0 });
    view.setCam(view.homeCam(), true);
    view.invalidate();
    tl.setView([tl.astro(SH.timelineRange.from), tl.astro(SH.timelineRange.to)]);
    tl.setCursor(tl.astro(defaultYear()));
    title.style.opacity = '1';
    tlWrap.style.transform = 'none';
    tlWrap.style.opacity = '1';
  }
  function setLocated(ev) {
    const fx = view.fx;
    Object.assign(fx, { paper: 1, wash: 1, front: null, mtn: null, waves: 1, markers: 1, labels: 1, focusId: ev.id, spot: 1, ripple: 1 });
    view.setCam(view.focusCam(ev.place.lon, ev.place.lat), true);
    view.invalidate();
    const a = tl.astro(ev.year);
    tl.setView(tl.eraView(tl.eraAt(a)));
    tl.setCursor(a);
    title.style.opacity = '1';
    tlWrap.style.transform = 'none';
    tlWrap.style.opacity = '1';
    if (card.event() !== ev) card.setEvent(ev);
    card.setProgress(1);
  }

  // ---------- 动画 ----------
  // 开场（约 2.4 秒）：纸先暗着亮起来 → 海岸线和河从西往东画出来 → 山一簇一簇淡入 → 时间轴从底下升上来、标题淡入
  function introAnim() {
    const home = view.homeCam();
    tl.setView([tl.astro(SH.timelineRange.from), tl.astro(SH.timelineRange.to)]);
    tl.setCursor(tl.astro(defaultYear()));
    return {
      name: 'intro', dur: INTRO_MS, t: 0,
      apply(t) {
        const fx = view.fx;
        fx.paper = 1 - Math.pow(1 - clamp(t / 650, 0, 1), 2);
        fx.wash = smooth(80, 850, t);
        fx.front = t >= 1640 ? null : clamp((t - 150) / 1450, 0, 1);
        fx.mtn = t >= 2180 ? null : clamp((t - 780) / 1380, 0, 1);
        fx.waves = smooth(1150, 2050, t);
        fx.markers = smooth(1750, 2350, t);
        fx.labels = 0; fx.spot = 0; fx.ripple = 0; fx.focusId = null;
        const z = easeOut(clamp(t / INTRO_MS, 0, 1));
        view.setCam({ x: home.x, y: home.y, s: lerp(0.9, 1, z) }, true);
        view.invalidate();
        const r = easeOut(clamp((t - 1400) / 800, 0, 1));
        tlWrap.style.transform = `translate3d(0, ${((1 - r) * 48 * u).toFixed(2)}px, 0)`;
        tlWrap.style.opacity = r.toFixed(3);
        title.style.opacity = smooth(1600, 2350, t).toFixed(3);
      },
      done() {
        setNational();
        if (pendingFocus) { const id = pendingFocus; pendingFocus = null; locate(id); }
      },
    };
  }
  // 定位（约 3.2 秒）：时间轴放大到这个事件的时代、游标滑过去 → 镜头飞过去（先略微拉远再推近，约 7 倍）
  //   → 地名标注淡入、涟漪亮起来、一束光落在这里 → 事件卡滑进来
  function locateAnim(ev) {
    const cam0 = { x: view.cam.x, y: view.cam.y, s: view.cam.s };
    const v0 = tl.view(), c0 = tl.cursor();
    const a1 = tl.astro(ev.year), v1 = tl.eraView(tl.eraAt(a1));
    const cam1 = view.focusCam(ev.place.lon, ev.place.lat);
    const T = SH.MapView.project(ev.place.lon, ev.place.lat);
    const fly = view.flight(cam0, cam1, T, view.focusPoint());
    const fx0 = { labels: view.fx.focusId === ev.id ? view.fx.labels : 0, spot: view.fx.focusId === ev.id ? view.fx.spot : 0 };
    const cardWasOpen = card.isOpen() && card.event() === ev;
    if (!cardWasOpen) { card.setEvent(ev); card.setProgress(0); }
    card.closeSources();
    view.fx.focusId = ev.id;
    return {
      name: 'locate', dur: LOCATE_MS, t: 0,
      apply(t) {
        const a = easeInOut(clamp(t / 1200, 0, 1));
        tl.setView(tl.mixView(v0, v1, a));
        tl.setCursor(lerp(c0, a1, a));
        view.setCam(fly(clamp((t - 1050) / 1600, 0, 1)), true);
        const fx = view.fx;
        Object.assign(fx, { paper: 1, wash: 1, front: null, mtn: null, waves: 1, markers: 1, focusId: ev.id });
        const c = smooth(2300, 3000, t);
        fx.labels = Math.max(fx0.labels * (1 - smooth(0, 500, t)), c);
        fx.spot = Math.max(fx0.spot * (1 - smooth(0, 900, t)), smooth(2150, 3000, t));
        fx.ripple = c;
        view.invalidate();
        if (!cardWasOpen) card.setProgress(easeOut(clamp((t - 2700) / 500, 0, 1)));
      },
      done() { setLocated(ev); },
    };
  }

  function startAnim(a) {
    if (anim) settleAnim();
    anim = a;
    anim.apply(frozen != null ? Math.min(frozen, anim.dur) : 0);
    wake();
  }
  function settleAnim() {
    if (!anim) return;
    const a = anim;
    anim = null;
    a.t = a.dur;
    a.apply(a.dur);
    a.done && a.done();
  }

  // ---------- 循环：在动的时候每帧画，不动的时候每秒 20 帧 ----------
  // 开场、定位这些按时间播的动画（anim.t）用真实经过的时间：机器慢、每秒只有两三帧时也按原来的秒数播完
  // （最多算 0.5 秒一帧，切到后台再回来不至于一下跳完）；拖动惯性、滚轮缓动这些物理的仍用夹到 0.1 秒的 dt。
  function wake() {
    if (!visible) return;
    if (timer) { clearTimeout(timer); timer = 0; }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (!visible) return;
    const real = last ? clamp((now - last) / 1000, 0, 0.5) : 1 / 60;
    const dt = Math.min(real, 0.1);
    last = now;
    if (anim) {
      if (frozen != null) anim.apply(Math.min(frozen, anim.dur));
      else {
        anim.t += real * 1000;
        if (anim.t >= anim.dur) settleAnim(); else anim.apply(anim.t);
      }
    }
    const busyMap = view.update(dt);
    const busyTl = tl.update(dt);
    // 拉远回到全国以后（卡片也关了），不再算“停在事件上”
    const fx = view.fx;
    if (!anim && fx.focusId && view.cam.s < 1.6 && !card.isOpen()) { fx.focusId = null; fx.labels = 0; fx.spot = 0; fx.ripple = 0; view.invalidate(); }
    view.draw(frozen != null ? 20000 + frozen : now);
    tl.draw();
    const busy = (anim && frozen == null) || busyMap || busyTl;
    moving = busyMap || busyTl;
    if (busy) raf = requestAnimationFrame(frame);
    else timer = setTimeout(() => { timer = 0; last = 0; raf = requestAnimationFrame(frame); }, 50);
  }

  // ---------- 接口 ----------
  function show(opts) {
    if (!root) return;
    opts = opts || {};
    visible = true;
    root.style.display = '';
    layout();
    const ev = opts.focus ? evById(opts.focus) : null;
    if (opts.instant) {
      settleAnim();
      if (ev) setLocated(ev); else if (firstShow) setNational();
    } else if (firstShow) {
      pendingFocus = ev ? ev.id : null;
      startAnim(introAnim());
    } else if (ev) {
      locate(ev.id);
    }
    firstShow = false;
    last = 0;
    wake();
  }
  function hide() {
    if (!root) return;
    visible = false;
    if (raf) cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    raf = 0; timer = 0;
    settleAnim();
    card.closeSources();
    view.stop();
    root.style.display = 'none';
  }
  function locate(id) {
    const ev = evById(id);
    if (!ev || !root) return;
    if (anim && anim.name === 'intro') settleAnim();
    view.stop();
    startAnim(locateAnim(ev));
  }

  // 时间轴上这一年在页面上的位置 { x, y }（刻尺上那一点）。时间轴正在从底下升上来时，给的是它停稳以后的位置。
  // 还没 show 过、这一年不在看得见的那一段里：null
  function yearPoint(year) {
    const p = tl && lastSize && tl.yearPoint(year);
    if (!p) return null;
    const r = tlCv.getBoundingClientRect(), tf = getComputedStyle(tlWrap).transform;
    const m = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf) : null;
    return { x: r.left - (m ? m.e : 0) + p.x, y: r.top - (m ? m.f : 0) + p.y };
  }

  SH.MapScreen = {
    mount, show, hide, locate, yearPoint,
    debug: {
      // 正在播的动画（开场、定位、时间轴缩放、镜头惯性）直接跳到结尾；史料面板的淡入也直接到头
      settle() {
        frozen = null;
        settleAnim();
        if (view) { view.settle(); tl.settle(); card.settle(); }
        wake();
      },
      state() {
        if (!view) return null;
        const c = view.center(), e = tl.eraAt(tl.cursor()), v = tl.view();
        return {
          year: tl.year(), era: e.name, focus: view.fx.focusId, cardOpen: card.isOpen(),
          scale: +view.cam.s.toFixed(4), center: [+c[0].toFixed(4), +c[1].toFixed(4)],
          anim: anim ? anim.name : null, moving, span: Math.round(v[1] - v[0]),
        };
      },
      // 时间轴上这个时代的名字在页面上的位置（正中）；没画出来是 null
      eraPoint(name) {
        const p = tl && tl.labelPoint(name);
        if (!p) return null;
        const r = tlCv.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y };
      },
      // 把正在播的动画停在第 ms 毫秒（截连拍用）；null 取消
      freeze(ms) { frozen = ms == null ? null : Math.max(0, +ms); if (anim && frozen != null) anim.apply(Math.min(frozen, anim.dur)); wake(); },
      era(name) { const e = tl && tl.eraByName(name); if (e) { tl.zoomToEra(e); tl.settle(); wake(); } return !!e; },
      sources() { card.openSources(); card.settle(); },
      perf() { return view ? Object.assign({}, view.stats) : null; },
      profile(on) { if (view) view.profile = on ? [] : null; },
      profileData() { return view && view.profile ? view.profile.slice() : []; },
    },
  };
})();
