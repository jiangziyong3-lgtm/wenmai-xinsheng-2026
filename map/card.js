// 事件卡（贴在画面右侧的窄面板）和史料面板（盖在地图上的一层，引文竖排、一列一列淡入）。由 map/screen.js 驱动。
// 用法：
//   const card = SH.Card.create(root, { onEnter(id, { at, query }), onSources(id), onClose() });
//   card.setEvent(ev)            按 events 里的一项填字（字全部来自 ev）。入口按钮按 ev.entries（[{ label, query }]，map/app.js 从事件包
//                                content.js 的 entries 里挑出 ready 的那几个）一个一个排，长相都和“入关”一样；没有 ev.entries 就只有“入关”。
//                                点了哪个，onEnter 就带上它的 query（“入关”没有 query）
//   card.setProgress(p)          0 收起 → 1 完全滑进来（定位动画逐帧调用，没有过渡）
//   card.open()、card.close()    带过渡的滑进、滑出；card.isOpen()、card.event()
//   card.openSources()、card.closeSources()、card.sourcesOpen()；card.settle()：史料的淡入直接到头
// 画面上的字只有：events 里来的字（包括入口按钮上的字）、入关、史料、未安装。关闭记号是两条细线，不是字。
// 样子和关城一样（map/theme.css 第一块）：卡片和史料是 .sh-panel，标题 .sh-title，次要的字 .sh-small，两个按钮都是普通的 .sh-btn。
window.SH = window.SH || {};
(function () {
  'use strict';
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  // 引文按句读分列：每个分句一列；太长的再切开
  function columns(q) {
    const parts = String(q || '').match(/[^，。；：！？、]+[，。；：！？、]*/g) || [String(q || '')];
    const out = [];
    for (const p of parts) {
      if (p.length <= 13) out.push(p);
      else for (let i = 0; i < p.length; i += 12) out.push(p.slice(i, i + 12));
    }
    return out;
  }

  function create(root, opts) {
    opts = opts || {};
    // ----- 事件卡 -----
    const box = el('div', 'sh-panel shm-card');
    const close = el('button', 'shm-close');
    close.type = 'button';
    const title = el('div', 'sh-title shm-card-title');
    const flag = el('div', 'sh-small shm-card-flag', '未安装');
    const date = el('div', 'shm-card-date');
    const place = el('div', 'sh-small shm-card-line');
    const role = el('div', 'sh-small shm-card-line');
    const chapters = el('div', 'shm-card-chapters');
    const actions = el('div', 'shm-card-actions');
    const src = el('button', 'sh-btn shm-src-btn', '史料');
    src.type = 'button';
    actions.append(src);
    let enters = [];   // 入口按钮（setEvent 时重排），排在“史料”前面
    box.append(close, title, flag, date, place, role, chapters, actions);
    root.appendChild(box);

    // ----- 史料面板 -----
    const layer = el('div', 'shm-sources');
    const dim = el('div', 'shm-sources-dim');
    const panel = el('div', 'sh-panel shm-sources-panel');
    const pclose = el('button', 'shm-close');
    pclose.type = 'button';
    const body = el('div', 'shm-sources-body');
    panel.append(pclose, body);
    layer.append(dim, panel);
    root.appendChild(layer);

    let ev = null, progress = 0, sel = 0, srcOpen = false, hideTimer = 0;
    const card = {};

    card.setEvent = function (e) {
      ev = e;
      sel = 0;
      title.textContent = e.title || '';
      flag.style.display = e.installed ? 'none' : '';
      date.textContent = e.dateText || '';
      date.style.display = e.dateText ? '' : 'none';
      const p = e.place || {};
      place.textContent = [p.name, p.today].filter(Boolean).join(' · ');
      const r = [];
      if (e.role) r.push(e.role);
      if (e.minutes) r.push('约 ' + e.minutes + ' 分钟');
      role.textContent = r.join(' · ');
      role.style.display = r.length ? '' : 'none';
      // 章节：只有一个时不显示
      chapters.textContent = '';
      const ch = Array.isArray(e.chapters) ? e.chapters : [];
      chapters.style.display = e.installed && ch.length > 1 ? '' : 'none';
      if (ch.length > 1) {
        ch.forEach((c, i) => {
          const b = el('button', 'shm-chip' + (i === 0 ? ' is-on' : ''), c.label);
          b.type = 'button';
          b.addEventListener('click', () => {
            sel = i;
            [...chapters.children].forEach((x, j) => x.classList.toggle('is-on', j === i));
          });
          chapters.appendChild(b);
        });
      }
      enters.forEach(b => b.remove());
      const list = !e.installed ? [] : Array.isArray(e.entries) ? e.entries : [{ label: '入关' }];
      enters = list.map(x => {
        const b = el('button', 'sh-btn sh-btn--primary shm-enter', x.label);
        b.type = 'button';
        b.addEventListener('click', () => go(x.query));
        actions.insertBefore(b, src);
        return b;
      });
      src.style.display = Array.isArray(e.sources) && e.sources.length ? '' : 'none';
    };
    card.event = () => ev;

    function apply(p, tween) {
      progress = p;
      box.classList.toggle('is-tween', !!tween);
      box.style.transform = `translate(${((1 - p) * 112).toFixed(2)}%, -50%)`;
      box.style.opacity = String(Math.min(1, p * 1.6));
      clearTimeout(hideTimer);
      if (p > 0) box.style.visibility = 'visible';
      else if (tween) hideTimer = setTimeout(() => { if (progress === 0) box.style.visibility = 'hidden'; }, 420);
      else box.style.visibility = 'hidden';
      // 完全滑到位才能点：滑的时候点一下是“跳到结尾”（screen.js），卡片会一下子跳到终点，
      // 按下和松开就落在两个地方，“入关”点不中，甚至点到旁边的“史料”
      box.style.pointerEvents = p >= 1 ? 'auto' : 'none';
    }
    card.setProgress = p => apply(Math.max(0, Math.min(1, p)), false);
    card.open = () => apply(1, true);
    card.close = () => apply(0, true);
    card.isOpen = () => progress > 0.5;
    apply(0, false);

    close.addEventListener('click', () => { card.close(); opts.onClose && opts.onClose(); });
    function go(query) {
      if (!ev || !ev.installed) return;
      const ch = Array.isArray(ev.chapters) ? ev.chapters : [];
      const at = ch.length > 1 ? (ch[sel] && ch[sel].at) || 0 : 0;
      opts.onEnter && opts.onEnter(ev.id, query ? { at, query } : { at });
    }
    src.addEventListener('click', () => card.openSources());

    // ----- 史料 -----
    function onKey(e) { if (e.key === 'Escape') card.closeSources(); }
    card.openSources = function () {
      if (!ev || !Array.isArray(ev.sources) || !ev.sources.length) return;
      body.textContent = '';
      let col = 0;
      for (const s of ev.sources) {
        const item = el('div', 'shm-src');
        if (s.title) item.appendChild(el('div', 'sh-title shm-src-title', s.title));
        const wrap = el('div', 'shm-src-wrap');
        const quote = el('div', 'shm-src-quote');
        for (const c of columns(s.quote)) {
          const d = el('div', 'shm-col', c);
          d.style.animationDelay = (0.25 + col * 0.4).toFixed(2) + 's';
          col++;
          quote.appendChild(d);
        }
        wrap.appendChild(quote);
        item.appendChild(wrap);
        if (s.ref) {
          const ref = el('div', 'sh-small shm-src-ref', s.ref);
          ref.style.animationDelay = (0.25 + col * 0.4 + 0.2).toFixed(2) + 's';
          item.appendChild(ref);
        }
        body.appendChild(item);
      }
      panel.classList.remove('is-settled');
      layer.classList.add('is-open');
      void layer.offsetWidth;          // 让淡入的过渡从头开始
      layer.classList.add('is-on');
      srcOpen = true;
      window.addEventListener('keydown', onKey);
      opts.onSources && opts.onSources(ev.id);
    };
    card.closeSources = function () {
      if (!srcOpen) return;
      srcOpen = false;
      window.removeEventListener('keydown', onKey);
      layer.classList.remove('is-on');
      setTimeout(() => { if (!srcOpen) layer.classList.remove('is-open'); }, 320);
    };
    card.sourcesOpen = () => srcOpen;
    dim.addEventListener('click', () => card.closeSources());
    pclose.addEventListener('click', () => card.closeSources());
    card.settle = function () { panel.classList.add('is-settled'); };
    return card;
  }

  SH.Card = { create, columns };
})();
