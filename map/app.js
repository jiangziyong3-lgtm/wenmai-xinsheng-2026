// =============================================================
// 总流程：读事件包 → 地图 → “入关”幕布 → 关城（iframe）→ 结算页 → 回地图。index.html 里最后加载这个文件。
// 状态：loading → map → entering → event → settle → map。SH.state() 返回现在的状态名；启动完成后 SH.ready = true。
// 地图屏用 B 写的 SH.MapScreen（mount / show / hide / locate）；它没加载到、缺方法、或者启动时出错，
// 就用这里自带的后备地图屏 SH.FallbackMap：深色底上列出事件名和“入关”按钮，没安装的标“未安装”。
// 网址参数（演示和测试用，别的参数不管）：
//   ?event=<id>                  启动后直接定位到这个事件（打开事件卡）
//   ?event=<id>&enter=1          启动后直接进关城
//   ?event=<id>&settle=7,12,4    直接显示结算页，三个数依次是相识、送水、护墙（只给截图和排版用）
// 最近一局的结果记在 localStorage['shanheji:shell:last:<id>']：{ contacts, pours, saves, endedAt }；
// SH.lastResult(id) 读它（读不到、坏了、用不了都返回 null）。
// 史料面板由地图屏自己打开（map/card.js），这里不另外盖一层，所以不传 onSources。
// 任何一步出错：左下角一行小字“出错了：……”，同时 console.error，页面照常能用。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const LAST_KEY = 'shanheji:shell:last:';
  let state = 'loading';
  let events = [];
  let screen = null;    // 正在用的地图屏
  let mapEl = null;     // 地图屏的容器（铺满窗口）
  let round = 0;        // 第几次进关城；用来丢掉过时的结果

  SH.ready = false;
  SH.state = () => state;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // ---------- 出错时左下角的一行小字 ----------
  function showLine(text) {
    let line = document.querySelector('.sh-error');
    if (!line) {
      line = el('div', 'sh-panel sh-hint sh-error');   // 样子是关城的底部提示
      line.setAttribute('role', 'status');
      document.body.appendChild(line);
    }
    line.textContent = '出错了：' + text;
    line.hidden = false;
  }
  function report(err) {
    console.error('出错了：', err);
    showLine((err && err.message) || String(err));
  }
  // 没被接住的错误（浏览器已经在控制台里记过了，这里只显示那行字）
  window.addEventListener('error', e => { if (e.message) showLine(e.message); });
  window.addEventListener('unhandledrejection', e => {
    const r = e.reason;
    showLine((r && r.message) || String(r));
  });

  // ---------- 后备地图屏 ----------
  SH.FallbackMap = (function () {
    let root = null;
    const items = {};   // id → { li, btn }
    function mark(id, animate) {
      Object.keys(items).forEach(k => items[k].li.classList.remove('is-focus', 'is-locating'));
      const it = items[id];
      if (!it) return null;
      it.li.classList.add('is-focus');
      if (animate) {
        void it.li.offsetWidth;   // 让动画从头再播一次
        it.li.classList.add('is-locating');
      }
      return it;
    }
    return {
      mount(container, opts) {
        opts = opts || {};
        root = el('div', 'sh-fallback');
        const list = el('ul', 'sh-fallback__list');
        (opts.events || []).forEach(ev => {
          const li = el('li', 'sh-panel sh-fallback__item' + (ev.installed ? '' : ' is-missing'));
          li.setAttribute('data-id', ev.id);
          li.appendChild(el('span', 'sh-title sh-fallback__name', ev.title));
          li.appendChild(el('span', 'sh-small sh-fallback__date', ev.dateText || ''));
          const btn = el('button', 'sh-btn sh-fallback__enter' + (ev.installed ? ' sh-btn--primary' : ''), ev.installed ? '入关' : '未安装');
          btn.type = 'button';
          btn.disabled = !ev.installed;
          btn.addEventListener('click', () => { if (opts.onEnter) opts.onEnter(ev.id, { at: 0 }); });
          li.appendChild(btn);
          list.appendChild(li);
          items[ev.id] = { li: li, btn: btn };
        });
        root.appendChild(list);
        container.appendChild(root);
      },
      show(o) {
        o = o || {};
        root.hidden = false;
        mark(o.focus, !o.instant);
      },
      hide() { root.hidden = true; },
      locate(id) {
        root.hidden = false;
        const it = mark(id, true);
        if (it && !it.btn.disabled) it.btn.focus({ preventScroll: true });
      }
    };
  })();

  // ---------- 地图屏 ----------
  function realScreen() {
    const m = SH.MapScreen;
    const ok = m && ['mount', 'show', 'hide', 'locate'].every(k => typeof m[k] === 'function');
    if (m && !ok) console.warn('SH.MapScreen 少了 mount / show / hide / locate 里的某个，改用后备地图屏');
    return ok ? m : null;
  }

  function callMap(method, arg) {
    try {
      if (method === 'show' || method === 'locate') mapEl.hidden = false;
      screen[method](arg);
      if (method === 'hide') mapEl.hidden = true;
    } catch (e) { report(e); }
  }

  function mountMap() {
    mapEl = el('div', 'sh-layer sh-map');
    mapEl.id = 'sh-map';
    document.body.insertBefore(mapEl, document.body.firstChild);
    const opts = { events: events, onEnter: onEnter };
    const real = realScreen();
    if (real) {
      try {
        real.mount(mapEl, opts);
        real.show({});
        screen = real;
        return;
      } catch (e) {
        report(e);
        try { real.hide(); } catch (e2) { /* 停不下来也换后备地图屏 */ }
        mapEl.textContent = '';
      }
    }
    screen = SH.FallbackMap;
    screen.mount(mapEl, opts);
    screen.show({});
  }

  const find = id => events.find(ev => ev.id === id) || null;

  // ---------- 进关城、结算、回地图 ----------
  function backToMap(id) {
    callMap('show', { focus: id, instant: true });
    state = 'map';
  }

  function saveResult(id, s) {
    try {
      localStorage.setItem(LAST_KEY + id, JSON.stringify({
        contacts: s.contacts, pours: s.pours, saves: s.saves, endedAt: new Date().toISOString()
      }));
    } catch (e) { /* 用不了就当没有 */ }
  }
  SH.lastResult = function (id) {
    try {
      const v = JSON.parse(localStorage.getItem(LAST_KEY + id));
      return v && typeof v === 'object' ? v : null;
    } catch (e) { return null; }
  };

  function showSettle(ev, summary) {
    try {
      SH.Settle.show(ev, summary, {
        onBack() { SH.Settle.hide(); backToMap(ev.id); },
        onReplay() { SH.Settle.hide(); enter(ev.id, { at: 0 }); }
      });
      state = 'settle';
    } catch (e) {
      report(e);
      SH.Settle.hide();
      backToMap(ev.id);
    }
  }

  function enter(id, opts) {
    const ev = find(id);
    if (!ev || !ev.installed) return;                    // 没安装的不进
    if (state !== 'map' && state !== 'settle') return;   // 已经在进了、或者在关城里
    const my = ++round;
    callMap('hide');
    state = 'entering';
    let p;
    try {
      p = SH.Host.start(ev, {
        at: (opts && opts.at) || 0,
        onReveal() { if (my === round && state === 'entering') state = 'event'; }
      });
    } catch (e) {
      report(e);
      backToMap(id);
      return;
    }
    p.then(r => {
      if (my !== round) return;
      if (r && r.type === 'finish') {
        saveResult(id, r.summary);
        showSettle(ev, r.summary);
      } else backToMap(id);
    }).catch(e => {
      if (my !== round) return;
      report(e);
      backToMap(id);
    });
  }

  function onEnter(id, opts) {
    try { enter(id, opts); } catch (e) { report(e); }
  }

  // ---------- 网址参数 ----------
  function handleParams() {
    const q = new URLSearchParams(location.search);
    const ev = find(q.get('event'));
    if (!ev) return;
    const settle = q.get('settle');
    if (settle !== null && ev.installed) {
      const n = settle.split(',').map(x => (x.trim() === '' ? NaN : Number(x)));
      callMap('hide');
      showSettle(ev, SH.Host.readSummary({ contacts: n[0], pours: n[1], saves: n[2] }));
    } else if (q.get('enter') === '1') {
      enter(ev.id, { at: 0 });
    } else {
      callMap('locate', ev.id);
    }
  }

  // ---------- 启动 ----------
  function boot() {
    Promise.resolve()
      .then(() => SH.loadPacks())
      .catch(report)
      .then(() => {
        try { events = SH.events(); } catch (e) { report(e); events = []; }
        try { mountMap(); state = 'map'; } catch (e) { report(e); }
        try { handleParams(); } catch (e) { report(e); }
      })
      .catch(report)
      .then(() => { SH.ready = true; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.SH);
