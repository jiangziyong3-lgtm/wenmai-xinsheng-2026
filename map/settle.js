// =============================================================
// 结算页：关城打完以后铺满窗口的一层（深色底）。
//   SH.Settle.show(event, summary, { onBack, onReplay })
//       event 来自 SH.events()（字在 event.settle 里，来自事件包的 content.js）；summary 是 { contacts, pours, saves }
//   SH.Settle.hide()
// 右半边先出现：“史书怎么记”，那一句史书原文竖排，按标点分成几列，从右往左一列一列淡入（每列隔 0.5 秒），
//               下面一行小字是出处。
// 左半边后出现：“你这一仗”，三个数（相识几人、送水几次、护墙几次），下面一行小字说明这是这一局的记录。
// 两个按钮在下方靠左、不显眼：回到山河（onBack）、再守一次（onReplay）。
// 这里不写任何讲历史的字；样子在 map/shell.css 的“结算页”一节：面板、按钮、字和关城一样（.sh-panel、.sh-btn、.sh-title、.sh-small），
// 只有竖排那一句和三个数用大一些的字号，三个数最大。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const START = 0.4;        // 第一列开始淡入的时间（秒）
  const COLUMN_GAP = 0.5;   // 每列之间隔多久
  const KEYS = ['contacts', 'pours', 'saves'];
  let layer = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  const count = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(9999, Math.floor(v)) : 0);

  // 把一句话按标点切成几列，标点留在列尾：“天大寒，通汲水……”→ ['天大寒，', '通汲水灌城，', …]
  const columns = text => String(text || '').match(/[^，。；：！？、]+[，。；：！？、]*/g) || [];

  function delay(e, sec) { e.style.animationDelay = sec.toFixed(2) + 's'; }

  function show(event, summary, handlers) {
    hide();
    const t = (event && event.settle) || {};
    const labels = t.labels || {};
    const units = t.units || {};
    const s = summary || {};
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

    // 左半边：你这一仗（右半边的字都出来以后再出现）
    const later = START + cols.length * COLUMN_GAP + 0.5;
    const mine = el('section', 'sh-panel sh-settle__mine');
    delay(mine, later);
    mine.appendChild(el('h2', 'sh-title sh-settle__heading', t.mineTitle || ''));
    const nums = el('dl', 'sh-settle__nums');
    KEYS.forEach(k => {
      const row = el('div', 'sh-settle__row');
      row.setAttribute('data-key', k);
      row.appendChild(el('dt', 'sh-settle__label', labels[k] || ''));
      const dd = el('dd', 'sh-settle__value');
      dd.appendChild(el('span', 'sh-settle__num', String(count(s[k]))));
      dd.appendChild(el('span', 'sh-small sh-settle__unit', units[k] || ''));
      row.appendChild(dd);
      nums.appendChild(row);
    });
    mine.appendChild(nums);
    mine.appendChild(el('p', 'sh-small sh-settle__note', t.note || ''));

    // 下方靠左的两个按钮；点了一个以后两个都不再响应（防止连点）
    const bar = el('div', 'sh-settle__actions');
    delay(bar, later + 0.6);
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
