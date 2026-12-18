// =============================================================
// 结算页：关城打完以后铺满窗口的一层（深色底）。
//   SH.Settle.show(event, summary, { onBack, onReplay })
//       event 来自 SH.events()（字在 event.settle 里，来自事件包的 content.js）；
//       summary 是 SH.Host.readSummary 读出来的 { contacts, pours, saves, extra }。关城多带的 ate（布尔）、late（布尔）、
//       jobs（字符串数组）、hurt（数）在 extra 里；直接放在 summary 上也认。没有的、类型不对的，那一句就不出，不报错。
//   SH.Settle.hide()
// 右半边先出现：“史书怎么记”，那一句史书原文竖排，按标点分成几列，从右往左一列一列淡入（每列隔 0.5 秒），
//               下面一行小字是出处。
// 左半边后出现：“你的半天”，几行短句，一行一句，一行一行淡入（隔 0.35 秒）；最后一行固定是 settle.lastLine。
//   句子都在 event.settle.lines 里（content.js），这里只挑哪几句、把句子里的 {n} 换成数：
//   从上到下是 contacts、ate、jobs、late、pours、saves、hurt（一天里先后发生的顺序）。
//   contacts、pours、saves 三句一定出（是 0 时用 zero 那一句）；ate、late 是布尔才出；
//   jobs 按 lines.jobs 列的先后最多挑两件，认不出的名字跳过；hurt 大于 0 才出。
//   最多 6 句（不算最后一行）；超了按 DROP 的先后去掉：先 hurt，再 jobs（先去掉后一件），再 late、ate。
// 两个按钮在下方靠左、不显眼：回到山河（onBack）、再守一次（onReplay）。
// 这里不写任何讲历史的字；样子在 map/shell.css 的“结算页”一节：面板、按钮、字和关城一样（.sh-panel、.sh-btn、.sh-title、.sh-small），
// 只有竖排那一句和句子里的数字用大一些的字号，数字是左边最显眼的东西。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const START = 0.4;        // 第一列开始淡入的时间（秒）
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

  function show(event, summary, handlers) {
    hide();
    const t = (event && event.settle) || {};
    handlers = handlers || {};

    layer = el('div', 'sh-layer sh-settle');
    layer.setAttribute('data-event', (event && event.id) || '');

    // 右半边：史书怎么记
    const history = el('section', 'sh-panel sh-settle__history');
    history.appendChild(el('h2', 'sh-title sh-settle__heading', t.historyTitle || ''));
    const quote = el('div', 'sh-settle__quote');
    const cols = columns(t.historyQuote);
    cols.forEach((text, i) => {
      const col = el('span', 'sh-settle__col', text);
      delay(col, START + i * COLUMN_GAP);
      quote.appendChild(col);
    });
    history.appendChild(quote);
    const ref = el('p', 'sh-small sh-settle__ref', t.historyRef || '');
    delay(ref, START + cols.length * COLUMN_GAP);
    history.appendChild(ref);

    // 左半边：你的半天（右半边的字都出来以后再出现，然后一行一行淡入；最后一行前多停一下）
    const later = START + cols.length * COLUMN_GAP + 0.5;
    const lineAt = i => later + 0.3 + i * LINE_GAP;
    const mine = el('section', 'sh-panel sh-settle__mine');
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

    layer.appendChild(history);
    layer.appendChild(mine);
    layer.appendChild(bar);
    document.body.appendChild(layer);
  }

  function hide() {
    if (layer) layer.remove();
    layer = null;
  }

  SH.Settle = { show: show, hide: hide };
})(window.SH);
