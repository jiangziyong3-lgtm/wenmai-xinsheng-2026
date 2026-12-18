// =============================================================
// 开头那十秒：页面一打开先铺满一层，底是山河图那张纸的磁青色；上面只有一句史书，竖排，从右往左一列一列淡入，
// 下面一行小字是出处。全部出来以后停 2.5 秒，这几列字缩小、移到时间轴上那一年的位置，变成一个点；
// 同时这一层淡掉、山河图开始播开场。整段约 8.5 秒。在任何地方点一下就跳过，山河图直接到开场的结尾。
// 由 map/app.js 在启动时调用一次（只在打开页面时播；带 ?event=、?settle=、?noprologue=1，或者事件包没装上时，app.js 不调用）。
// 用法：
//   SH.Prologue.play({ quote, ref, start(instant), point() }) → true：开始播了；false：没有可播的字，没播
//     quote、ref：那一句史书和出处（事件包 content.js 的 settle.historyQuote、settle.historyRef）
//     start(false)：缩成点那一刻调用，山河图开始播开场；start(true)：点一下跳过时调用，山河图直接到开场的结尾
//       （开场已经在播的时候被点了，会先后收到 start(false)、start(true)）
//     point()：start(false) 以后调用，时间轴上那一年在页面上的位置 { x, y }；拿不到（null）就缩到画面底部正中
//   SH.Prologue.playing()                 这一层还在不在
//   SH.Prologue.debug.times()             几个时刻（毫秒）：{ refAt, allIn, mapAt, end }
//   SH.Prologue.debug.freeze(ms)          停在第 ms 毫秒（截连拍用）；过了缩点那一刻会先让山河图出来，
//                                         山河图的开场也停在对应的时刻（SH.MapScreen.debug.freeze）。null：接着播
// 动画都用 element.animate()，按真实时间走：机器慢、每秒只有几帧也是这么多秒播完；自测、截图工具“等页面上的动画播完”时，
// 会一直等到这一层收掉。画面上的字只有那一句和出处，不写“点击跳过”。样子在 map/prologue.css。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const FIRST = 300;      // 第一列开始淡入（毫秒）
  const GAP = 500;        // 一列接一列，隔多久
  const FADE = 900;       // 一列淡入用多久
  const REF_FADE = 700;   // 出处那行淡入用多久
  const HOLD = 2500;      // 全部出来以后停多久
  const SHRINK = 1200;    // 缩成点用多久（同时这一层的底淡掉、山河图开场）
  const TAIL = 2300;      // 缩点开始以后多久收掉这一层
  const DOT = [700, 1200, 1500, 2200];   // 点：缩点开始以后，前两个时刻之间淡入，后两个之间淡掉（这时时间轴正好升上来）
  const EASE = 'cubic-bezier(0.33, 0, 0.2, 1)';

  // 按句读分列（和结算页一样）：标点留在列尾
  const columns = text => String(text || '').match(/[^，。；：！？、]+[，。；：！？、]*/g) || [];

  let layer = null, parts = null, opts = null, times = null;
  let first = [], second = [];   // 缩点以前、以后的动画
  let mapStarted = false;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // 第一段的动画都从 0 播到缩点那一刻（mapAt），只是在 at 到 at + dur 之间淡入：停在任意时刻、等它播完都好算
  function fadeIn(e, at, dur, drift) {
    const T = times.mapAt, from = drift ? 'translateY(-6px)' : 'none';
    return e.animate([
      { opacity: 0, transform: from, offset: 0 },
      { opacity: 0, transform: from, offset: at / T, easing: EASE },
      { opacity: 1, transform: 'none', offset: (at + dur) / T },
      { opacity: 1, transform: 'none', offset: 1 }
    ], { duration: T, fill: 'both' });
  }

  function play(o) {
    const cols = columns(o && o.quote);
    if (!cols.length || layer) return false;
    opts = o;
    mapStarted = false;
    const refAt = FIRST + cols.length * GAP + 200;
    const mapAt = refAt + REF_FADE + HOLD;
    times = { refAt: refAt, allIn: refAt + REF_FADE, mapAt: mapAt, end: mapAt + TAIL };

    layer = el('div', 'shp');
    const bg = el('div', 'shp__bg');
    const stage = el('div', 'shp__stage');
    const text = el('div', 'shp__text');
    const quote = el('div', 'shp__quote');
    const colEls = cols.map(c => el('span', 'shp__col', c));
    quote.append(...colEls);
    text.appendChild(quote);
    const ref = o.ref ? el('p', 'sh-small shp__ref', o.ref) : null;
    if (ref) text.appendChild(ref);
    stage.appendChild(text);
    const dot = el('div', 'shp__dot');
    layer.append(bg, stage, dot);
    parts = { bg: bg, text: text, dot: dot };
    layer.addEventListener('pointerdown', skip);
    document.body.appendChild(layer);
    try {
      // 系统设了“减少动态”时，淡入不带往下落的那一点点
      const drift = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      first = colEls.map((c, i) => fadeIn(c, FIRST + i * GAP, FADE, drift));
      if (ref) first.push(fadeIn(ref, refAt, REF_FADE, false));
      first[0].onfinish = shrink;
    } catch (e) {
      finish();
      throw e;
    }
    return true;
  }

  // 缩成点：山河图开始播开场，字缩小、移到时间轴上那一年，变成一个点；这一层的底同时淡掉
  function shrink() {
    if (!layer || mapStarted) return;
    mapStarted = true;
    try { opts.start(false); } catch (e) { console.error(e); }
    let pt = null;
    try { pt = opts.point ? opts.point() : null; } catch (e) { console.error(e); }
    if (!pt) pt = { x: innerWidth / 2, y: innerHeight * 0.94 };
    const { bg, text, dot } = parts;
    const r = text.getBoundingClientRect();
    const dx = pt.x - (r.left + r.width / 2), dy = pt.y - (r.top + r.height / 2);
    dot.style.left = pt.x + 'px';
    dot.style.top = pt.y + 'px';
    const o = { duration: SHRINK, fill: 'both' };
    second = [
      text.animate([{ transform: 'none' }, { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.03)` }],
        Object.assign({ easing: 'cubic-bezier(0.55, 0, 0.3, 1)' }, o)),
      text.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.55 }, { opacity: 0, offset: 1 }], o),
      bg.animate([{ opacity: 1 }, { opacity: 0 }], Object.assign({ easing: 'ease-in' }, o)),
      dot.animate([
        { opacity: 0, offset: 0 },
        { opacity: 0, offset: DOT[0] / TAIL, easing: EASE },
        { opacity: 1, offset: DOT[1] / TAIL },
        { opacity: 1, offset: DOT[2] / TAIL, easing: 'ease-in-out' },
        { opacity: 0, offset: DOT[3] / TAIL },
        { opacity: 0, offset: 1 }
      ], { duration: TAIL, fill: 'both' })
    ];
    second[second.length - 1].onfinish = finish;
  }

  // 收掉这一层（播完了、或者被点了一下）
  function finish() {
    if (!layer) return;
    layer.removeEventListener('pointerdown', skip);
    for (const a of first.concat(second)) {
      a.onfinish = null;
      try { a.cancel(); } catch (e) { /* 已经没了 */ }
    }
    layer.remove();
    layer = null;
    parts = null;
    first = [];
    second = [];
  }

  // 点一下：收掉这一层，山河图直接到开场的结尾
  function skip(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const o = opts;
    finish();
    try { o.start(true); } catch (err) { console.error(err); }
  }

  // 接着播：已经过了头的直接到头（play() 会让播完的动画从头再来）
  function resume(a) {
    if (a.currentTime >= a.effect.getComputedTiming().endTime) a.finish(); else a.play();
  }
  function mapFreeze(ms) {
    const d = SH.MapScreen && SH.MapScreen.debug;
    if (d && typeof d.freeze === 'function') d.freeze(ms);
  }

  SH.Prologue = {
    play: play,
    playing: () => !!layer,
    debug: {
      times: () => (times ? Object.assign({}, times) : null),
      freeze(ms) {
        if (!layer) return false;
        if (ms == null) {
          first.concat(second).forEach(resume);
          if (mapStarted) mapFreeze(null);
          return true;
        }
        ms = Math.max(0, +ms);
        first.forEach(a => a.pause());
        if (ms >= times.mapAt && !mapStarted) shrink();
        first.forEach(a => { a.currentTime = Math.min(ms, times.mapAt); });
        second.forEach(a => { a.pause(); a.currentTime = Math.max(0, ms - times.mapAt); });
        if (mapStarted) mapFreeze(Math.max(0, ms - times.mapAt));
        return true;
      }
    }
  };
})(window.SH);
