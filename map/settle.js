// =============================================================
// 结算页：关城打完以后铺满窗口的一层，样子像画卷后面的一段题跋。
//   SH.Settle.show(event, summary, { onBack, onReplay })
//       event 来自 SH.events()（字在 event.settle 里，来自事件包的 content.js）；
//       summary 是 SH.Host.readSummary 读出来的 { contacts, pours, saves, extra }。关城多带的 ate（布尔）、late（布尔）、
//       jobs（字符串数组）、hurt（数）在 extra 里；直接放在 summary 上也认。没有的、类型不对的，那一句就不出，不报错。
//   SH.Settle.hide()
// 画面（样子在 map/shell.css 的“结算页”一节）：
//   底是山河图那张磁青纸（CSS 画的颜色和纸纹），右下角一道泥金细线勾的远山（这里用 SVG 画，往左淡没）。
//   整页先用 0.6 秒淡出来，然后：
//   右半边：竖排。最右一列是标题 settle.historyTitle，左边是那一句史书原文 settle.historyQuote，
//           按标点分成几列，从右往左一列一列淡入（每列隔 0.5 秒）。出处 settle.historyRef 和标题一样时不再写一遍；
//           不一样时写在最左一列、靠下。
//   中间一道很短的金色竖线，把两半隔开（和左半边一起出来）。
//   左半边后出现：标题 settle.mineTitle，几行短句，一行一句，一行一行淡入（隔 0.35 秒）；最后一行固定是 settle.lastLine。
//     句子都在 event.settle.lines 里（content.js），这里只挑哪几句、把句子里的 {n} 换成数：
//     从上到下是 contacts、ate、jobs、late、pours、saves、hurt（一天里先后发生的顺序）。
//     contacts、pours、saves 三句一定出（是 0 时用 zero 那一句）；ate、late 是布尔才出；
//     jobs 按 lines.jobs 列的先后最多挑两件，认不出的名字跳过；hurt 大于 0 才出。
//     最多 6 句（不算最后一行）；超了按 DROP 的先后去掉：先 hurt，再 jobs（先去掉后一件），再 late、ate。
//   两个按钮在下方靠左、不显眼：回到山河（onBack）、再守一次（onReplay）。按钮、标题、小字和关城一样（.sh-btn、.sh-title、.sh-small）。
// 这里不写任何讲历史的字，字都从 content.js 来。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const START = 0.7;        // 第一列开始淡入的时间（秒）；在这以前整页先淡出来（0.6 秒）
  const TITLE_AT = 0.3;     // 右边标题跟着整页一起出来
  const COLUMN_GAP = 0.5;   // 每列之间隔多久
  const LINE_GAP = 0.35;    // 左边每行之间隔多久
  const MAX_LINES = 6;      // 左边最多几句（不算最后一行）
  const MAX_JOBS = 2;       // jobs 最多挑几件
  const ORDER = ['contacts', 'ate', 'jobs', 'late', 'pours', 'saves', 'hurt'];   // 左边从上到下的先后
  const DROP = ['hurt', 'jobs', 'late', 'ate'];   // 超过 MAX_LINES 句时按这个先后去掉；contacts、pours、saves 不去
  let layer = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  const count = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(9999, Math.floor(v)) : 0);
  const own = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);

  // summary 里的一项：先看 summary 自己，再看 summary.extra（SH.Host.readSummary 把三个数以外的都放在那里）
  function field(s, k) {
    if (own(s, k)) return s[k];
    if (own(s, 'extra') && own(s.extra, k)) return s.extra[k];
    return undefined;
  }

  // 这一局能说的几句：[{ key, text, n?, job? }]，按 ORDER 的先后；同一句话不出两次
  function pickLines(lines, s) {
    const out = [];
    const add = line => {
      if (typeof line.text === 'string' && line.text && !out.some(o => o.text === line.text)) out.push(line);
    };
    ORDER.forEach(k => {
      const t = lines[k];
      if (!t) return;
      const v = field(s, k);
      if (k === 'jobs') {
        const have = Array.isArray(v) ? v : v instanceof Set ? Array.from(v) : null;   // 关城直接发 Set 过来也认
        if (!have || !Array.isArray(t)) return;
        t.filter(p => Array.isArray(p) && have.indexOf(p[0]) >= 0).slice(0, MAX_JOBS)
          .forEach(p => add({ key: k, job: p[0], text: p[1] }));
      } else if (k === 'ate' || k === 'late') {
        if (typeof v === 'boolean') add({ key: k, text: v ? t.yes : t.no });
      } else {
        const n = count(v);
        if (n > 0) add({ key: k, n: n, text: t.some });
        else if (t.zero) add({ key: k, n: 0, text: t.zero });   // 没有 zero 的（hurt）是 0 就不出
      }
    });
    DROP.forEach(k => {
      for (let i = out.length - 1; i >= 0 && out.length > MAX_LINES; i--) if (out[i].key === k) out.splice(i, 1);
    });
    return out;
  }

  // 一句话的元素：{n} 换成一个大一些的数字；data-key、data-n、data-job 给自测看
  function lineEl(line, cls) {
    const p = el('p', cls);
    p.setAttribute('data-key', line.key);
    if (line.n != null) p.setAttribute('data-n', String(line.n));
    if (line.job != null) p.setAttribute('data-job', String(line.job));
    const parts = line.n != null ? line.text.split('{n}') : [line.text];
    parts.forEach((part, i) => {
      if (i) p.appendChild(el('span', 'sh-settle__num', String(line.n)));
      if (part) p.appendChild(document.createTextNode(part));
    });
    return p;
  }

  // 把一句话按标点切成几列，标点留在列尾：“天大寒，通汲水……”→ ['天大寒，', '通汲水灌城，', …]
  const columns = text => String(text || '').match(/[^，。；：！？、]+[，。；：！？、]*/g) || [];

  function delay(e, sec) { e.style.animationDelay = sec.toFixed(2) + 's'; }

  // ---------- 远山 ----------
  // 画框 HILL_W × HILL_H（SVG 的 viewBox），窗口变宽变窄时按比例铺满、贴着底边，左右多出来的裁掉。
  // 山脚在底边下面（BASE），只露出山脊。一座山：[山顶的 x, 高, 左坡宽, 右坡宽, 坡的弯度（大 = 坡往里凹得多、山头尖）]；
  // 一排山的山脊是这一排山连起来的外轮廓：山顶略圆，两座山之间的山坳是圆的（不是尖的 V），再加一点小起伏。
  // 每排山是一块比纸深一点的磁青，往下淡进雾里（山脚不画出来），山脊勾一道泥金细线。
  // 远的一排更高、更淡，先画，下半截被近的一排挡住；它的线只画露在近山上面的几段。
  const HILL_W = 1600, HILL_H = 360, BASE = 372;
  const NEAR = [[455, 18, 230, 200, 1.4], [640, 34, 210, 170, 1.6], [815, 52, 170, 220, 1.3], [990, 74, 230, 150, 1.7],
    [1165, 112, 260, 130, 1.5], [1262, 88, 150, 170, 1.2], [1468, 150, 250, 120, 1.55], [1566, 128, 170, 160, 1.3]];
  const FAR = [[870, 104, 220, 180, 1.8], [1050, 146, 190, 230, 1.6], [1318, 186, 230, 170, 1.75], [1600, 168, 200, 200, 1.6]];
  let hillPaths = null;   // 算一次就留着（每次都一样）

  // 按整数格子取的 0 到 1 之间的固定随机数：同一个格子每次都一样，所以山每次画出来都一样
  function hash(i, seed) {
    let h = Math.imul(i, 374761393) ^ Math.imul(seed, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // 一维的平滑起伏：格子宽 cell，上下 amp
  function wobble(x, cell, amp, seed) {
    const i = Math.floor(x / cell), f = x / cell - i, u = f * f * (3 - 2 * f);
    return (hash(i, seed) * (1 - u) + hash(i + 1, seed) * u - 0.5) * 2 * amp;
  }
  // 一排山在 x 处的山脊离山脚多高。每座山：离山顶 t（按坡宽算，0 到 1），高 h·(1 − t′)^k，
  // t′ 在山顶附近变圆（不是尖角）；几座山用“软的最大值”连起来，山坳就是圆的
  function ridge(peaks, x, seed) {
    const SOFT = 13, ROUND = 0.07;
    const hs = [];
    for (const [cx, h, wl, wr, k] of peaks) {
      const t = Math.abs(x - cx) / (x < cx ? wl : wr);
      const tr = Math.sqrt(t * t + ROUND * ROUND) - ROUND;
      if (tr < 1) hs.push(h * Math.pow(1 - tr, k));
    }
    let top = 0;
    if (hs.length) {
      const m = Math.max(...hs);
      top = m + SOFT * Math.log(hs.reduce((s, v) => s + Math.exp((v - m) / SOFT), 0));
    }
    return top + wobble(x, 23, 2.2, seed) + wobble(x, 9, 0.9, seed + 1);
  }
  function hills() {
    if (hillPaths) return hillPaths;
    const STEP = 4, near = [], far = [];
    for (let x = 0; x <= HILL_W; x += STEP) {
      near.push([x, BASE - ridge(NEAR, x, 11)]);
      far.push([x, BASE - ridge(FAR, x, 23)]);
    }
    const pt = p => p[0] + ' ' + p[1].toFixed(1);
    const nearD = 'M' + near.map(pt).join('L');
    let farD = '', run = false;
    far.forEach((p, i) => {
      const show = p[1] < near[i][1] - 3;   // 比近山的山脊高出一点才画
      if (show) farD += (run ? 'L' : 'M') + pt(p);
      run = show;
    });
    const shape = (pts) => 'M' + pts.map(pt).join('L') + 'L' + HILL_W + ' ' + BASE + 'L0 ' + BASE + 'Z';   // 山脊往下封到山脚
    // 远山那一块的上边取两排里高的那道：远山低下去的地方就贴着近山的山脊，近山里面不会多出一道暗边
    const farTop = far.map((p, i) => [p[0], Math.min(p[1], near[i][1])]);
    hillPaths = { near: nearD, far: farD, nearShape: shape(near), farShape: shape(farTop) };
    return hillPaths;
  }
  // 远山的 SVG。颜色和线的粗细在 shell.css 的“结算页”一节（泥金线 .sh-settle__gold，山的暗色 .sh-settle__shade）；
  // 上下方向的深浅几档在这里
  function hillsEl() {
    const NS = 'http://www.w3.org/2000/svg';
    const make = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(k => e.setAttribute(k, String(attrs[k])));
      if (parent) parent.appendChild(e);
      return e;
    };
    const d = hills();
    const svg = make('svg', { class: 'sh-settle__hills', viewBox: `0 0 ${HILL_W} ${HILL_H}`, preserveAspectRatio: 'xMidYMax slice',
      'aria-hidden': 'true', focusable: 'false' });
    const defs = make('defs', {}, svg);
    // 从左往右：左边三成看不见，往右慢慢出来（按钮那一块上面没有山）
    const fade = make('linearGradient', { id: 'sh-settle-fade', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: HILL_W, y2: 0 }, defs);
    [[0, 0], [0.3, 0], [0.58, 0.7], [0.82, 1], [1, 1]]
      .forEach(([o, a]) => make('stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a }, fade));
    const mask = make('mask', { id: 'sh-settle-mask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: HILL_W, height: BASE }, defs);
    make('rect', { x: 0, y: 0, width: HILL_W, height: BASE, fill: 'url(#sh-settle-fade)' }, mask);
    // 上下方向的几档深浅：[id, 从哪个高度, 到哪个高度, 几档 [位置, 深浅], 颜色的 class]
    //   山的暗色从上往下淡进雾里；泥金线在山头最亮，往山坳里淡下去（线就像一座一座分开勾的，不像一条折线）
    [['sh-settle-far', 160, BASE, [[0, 0.2], [0.55, 0.1], [1, 0]], 'sh-settle__shade'],
      ['sh-settle-near', 210, BASE, [[0, 0.4], [0.5, 0.2], [1, 0]], 'sh-settle__shade'],
      ['sh-settle-far-line', 170, 300, [[0, 0.36], [0.6, 0.16], [1, 0]], 'sh-settle__gold'],
      ['sh-settle-near-line', 215, 345, [[0, 0.72], [0.5, 0.44], [1, 0.05]], 'sh-settle__gold']]
      .forEach(([id, y1, y2, stops, cls]) => {
        const grad = make('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: y1, x2: 0, y2: y2 }, defs);
        stops.forEach(([o, a]) => make('stop', { class: cls, offset: o, 'stop-opacity': a }, grad));
      });
    const g = make('g', { mask: 'url(#sh-settle-mask)' }, svg);
    make('path', { d: d.farShape, fill: 'url(#sh-settle-far)' }, g);
    make('path', { class: 'sh-settle__ridge sh-settle__ridge--far', d: d.far, stroke: 'url(#sh-settle-far-line)' }, g);
    make('path', { d: d.nearShape, fill: 'url(#sh-settle-near)' }, g);
    make('path', { class: 'sh-settle__ridge', d: d.near, stroke: 'url(#sh-settle-near-line)' }, g);
    return svg;
  }

  function show(event, summary, handlers) {
    hide();
    const t = (event && event.settle) || {};
    handlers = handlers || {};

    layer = el('div', 'sh-layer sh-settle');
    layer.setAttribute('data-event', (event && event.id) || '');

    // 右半边：竖排的一块，从右往左是标题、原文几列、（和标题不一样时）出处
    const history = el('section', 'sh-settle__history');
    const writing = el('div', 'sh-settle__writing');
    const title = el('h2', 'sh-title sh-settle__heading', t.historyTitle || '');
    delay(title, TITLE_AT);
    writing.appendChild(title);
    const quote = el('div', 'sh-settle__quote');
    const cols = columns(t.historyQuote);
    cols.forEach((text, i) => {
      const col = el('span', 'sh-settle__col', text);
      delay(col, START + i * COLUMN_GAP);
      quote.appendChild(col);
    });
    writing.appendChild(quote);
    if (t.historyRef && t.historyRef !== t.historyTitle) {
      const ref = el('p', 'sh-small sh-settle__ref', t.historyRef);
      delay(ref, START + cols.length * COLUMN_GAP);
      writing.appendChild(ref);
    }
    history.appendChild(writing);

    // 左半边：右半边的字都出来以后再出现，然后一行一行淡入；最后一行前多停一下。中间那道竖线和它一起出来
    const later = START + cols.length * COLUMN_GAP + 0.5;
    const lineAt = i => later + 0.3 + i * LINE_GAP;
    const rule = el('div', 'sh-settle__rule');
    rule.setAttribute('aria-hidden', 'true');
    delay(rule, later);
    const mine = el('section', 'sh-settle__mine');
    delay(mine, later);
    mine.appendChild(el('h2', 'sh-title sh-settle__heading', t.mineTitle || ''));
    const box = el('div', 'sh-settle__lines');
    const picked = pickLines(t.lines && typeof t.lines === 'object' ? t.lines : {}, summary || {});
    picked.forEach((line, i) => {
      const p = lineEl(line, 'sh-settle__line');
      delay(p, lineAt(i));
      box.appendChild(p);
    });
    const lastAt = lineAt(picked.length) + LINE_GAP;
    if (t.lastLine) {
      const p = lineEl({ key: 'last', text: String(t.lastLine) }, 'sh-settle__line sh-settle__last');
      delay(p, lastAt);
      box.appendChild(p);
    }
    mine.appendChild(box);

    // 下方靠左的两个按钮；点了一个以后两个都不再响应（防止连点）
    const bar = el('div', 'sh-settle__actions');
    delay(bar, lastAt + 0.6);
    let used = false;
    const button = (cls, text, fn) => {
      const b = el('button', 'sh-btn ' + cls, text);
      b.type = 'button';
      b.addEventListener('click', () => {
        if (used) return;
        used = true;
        if (typeof fn === 'function') fn();
      });
      bar.appendChild(b);
    };
    button('sh-settle__back', '回到山河', handlers.onBack);
    button('sh-settle__again', '再守一次', handlers.onReplay);

    layer.appendChild(hillsEl());
    layer.appendChild(mine);
    layer.appendChild(rule);
    layer.appendChild(history);
    layer.appendChild(bar);
    document.body.appendChild(layer);
  }

  function hide() {
    if (layer) layer.remove();
    layer = null;
  }

  SH.Settle = { show: show, hide: hide };
})(window.SH);
