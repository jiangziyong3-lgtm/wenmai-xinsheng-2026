// =============================================================
// 关城的“宿主”：把事件包的入口页（关城）装进一个铺满窗口的 iframe，等它结束，再交回给流程（map/app.js）。
//   SH.Host.start(event, { at, query, onReveal }) → Promise，结果是下面两种之一：
//       { type: 'finish', summary: { contacts, pours, saves, extra } }   关城打完了（同一局只认第一次）
//       { type: 'exit' }       玩家中途回地图；或者关城没打开，玩家点了“回到山河”
//     event 来自 SH.events()（要有 id、version、entry、title）；at 不是 0 时网址上加 &at=；
//     query 是事件卡上那个入口的参数（content.js 的 entries，比如“五分钟版”的 'pace=demo'），不是空的就接在网址最后；
//     onReveal() 在撤掉幕布、关城露出来的那一刻调用。
//     event.loadingLines（可以没有）：幕布上标题、年份下面一句一句淡入的几句引导字（事件包 content.js 的 loadingLines，
//     map/app.js 登记内容时记下来）；样子在 map/theme.css 的 .sh-curtain__line。
//   幕布淡完、完全收起的那一刻，给关城发一条 {type:'shown'}（关城收到它才开始播开场镜头）。
//   SH.Host.stop()           立刻收掉这一局（结果当成 exit）
//   SH.Host.status()         现在的样子（给自测看）：{ phase: 'idle'|'curtain'|'failed'|'running'|'ending', revealedBy: null|'ready'|'load' }
//   SH.Host.timeoutMs        多久既没收到 ready 也没等到 load，就显示“关城没有打开”（默认 60000：真关城的贴图写在 js 里，
//                            这台电脑上从点“入关”到露出来要 4 到 38 秒；等的时候幕布上只有标题、年份和几句引导字，不出报错的字。自测可以改小）
//   SH.Host.readSummary(x)   把关城发来的 summary 读成三个非负整数，别的字段放进 extra
// 进去之前先盖一层“入关”幕布；收到 {type:'ready'} 或 iframe load 之后再过 600 毫秒（哪个先到用哪个）撤掉。
// 超时显示了“关城没有打开”以后，如果关城又打开了，照样撤幕布让玩家进去（网慢时不至于白白卡住）。
// 只认这个 iframe 发来的消息：event.source 必须是它；父页是 http(s) 时 event.origin 还必须是本站。
// 关城运行时 iframe 上面不叠任何东西，父页不监听键盘；焦点交给 iframe（load 时、窗口重新获得焦点时、点了父页时）。
// 结束时先把 iframe 藏起来、换成 about:blank，再移除，释放 WebGL。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const REVEAL_DELAY = 600;   // load 以后再等这么久才撤幕布（让关城先画出第一帧）
  const FADE_MS = 450;        // 幕布淡出用多久（和 shell.css 里 .sh-curtain 的 transition 一样）
  const BLANK_WAIT = 300;     // 换成 about:blank 以后最多等这么久再移除
  let session = null;         // 正在进行的这一局

  // 关城报来的数：不是有限数、是负数、不是数字的都当 0；小数向下取整；最多 9999
  function toCount(v) {
    if (typeof v !== 'number' || !isFinite(v) || v < 0) return 0;
    return Math.min(9999, Math.floor(v));
  }

  function readSummary(raw) {
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const extra = {};
    Object.keys(obj).forEach(k => {
      if (k === 'contacts' || k === 'pours' || k === 'saves') return;
      Object.defineProperty(extra, k, { value: obj[k], enumerable: true, writable: true, configurable: true });
    });
    return { contacts: toCount(obj.contacts), pours: toCount(obj.pours), saves: toCount(obj.saves), extra: extra };
  }

  // 入口 + ?pack=…&v=…(&at=…)(&query)；入口自己带了 ? 就接在后面。query 按网址的写法重新编码一次
  function buildSrc(event, at, query) {
    let entry = String(event.entry || '');
    let hash = '';
    const i = entry.indexOf('#');
    if (i >= 0) { hash = entry.slice(i); entry = entry.slice(0, i); }
    const extra = query ? new URLSearchParams(String(query)).toString() : '';
    const q = 'pack=' + encodeURIComponent(event.id) + '&v=' + encodeURIComponent(event.version || '')
      + (at ? '&at=' + encodeURIComponent(at) : '') + (extra ? '&' + extra : '');
    return entry + (entry.indexOf('?') >= 0 ? '&' : '?') + q + hash;
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function giveFocus(s) {
    if (s.done || !s.frame) return;
    try { if (s.frame.contentWindow) s.frame.contentWindow.focus(); } catch (e) { /* 拿不到就算了 */ }
  }

  function clearTimers(s) {
    clearTimeout(s.failTimer);
    clearTimeout(s.revealTimer);
  }

  // 幕布完全收起：告诉关城“已经看得见了”（同源；双击打开时 origin 是 'null'，只能用 '*'）
  function tellShown(s) {
    if (s.done || !s.frame) return;
    try { s.frame.contentWindow.postMessage({ type: 'shown' }, self.origin === 'null' ? '*' : location.origin); }
    catch (e) { /* 关城已经没了 */ }
  }

  // 撤幕布，关城露出来
  function reveal(s, why) {
    if (s.done || s.phase === 'running') return;
    clearTimers(s);
    s.phase = 'running';
    s.revealedBy = why;
    const c = s.curtain;
    c.classList.add('is-leaving');
    setTimeout(() => { c.remove(); giveFocus(s); tellShown(s); }, FADE_MS);
    giveFocus(s);
    if (s.onReveal) {
      try { s.onReveal(); } catch (e) { console.error(e); }
    }
  }

  // 太久没打开：幕布上显示“关城没有打开”和“回到山河”
  function fail(s) {
    if (s.done || s.phase !== 'curtain') return;
    s.phase = 'failed';
    s.failText.hidden = false;
    s.backBtn.hidden = false;
  }

  // 这一局结束：收掉 iframe 和幕布，交出结果。sync = true 时立刻移除（stop 用）
  function end(s, result, sync) {
    if (s.done) return;
    s.done = true;
    s.phase = 'ending';
    clearTimers(s);
    window.removeEventListener('message', s.onMessage);
    window.removeEventListener('focus', s.onFocus);
    window.removeEventListener('keydown',s.onMoveKey,true);
    window.removeEventListener('keyup',s.onMoveKey,true);
    document.removeEventListener('pointerdown', s.onFocus, true);
    const frame = s.frame;
    frame.removeEventListener('load', s.onLoad);
    frame.style.visibility = 'hidden';
    let finished = false;
    const finishUp = () => {
      if (finished) return;
      finished = true;
      frame.removeEventListener('load', finishUp);
      s.root.remove();
      if (session === s) session = null;
      s.resolve(result);
    };
    try { frame.src = 'about:blank'; } catch (e) { /* 照样移除 */ }
    if (sync) finishUp();
    else {
      frame.addEventListener('load', finishUp);
      setTimeout(finishUp, BLANK_WAIT);
    }
  }

  function start(event, opts) {
    opts = opts || {};
    if (session) end(session, { type: 'exit' }, true);   // 上一局没收掉的先收掉
    return new Promise(resolve => {
      const s = {
        done: false, phase: 'curtain', revealedBy: null, resolve: resolve,
        onReveal: typeof opts.onReveal === 'function' ? opts.onReveal : null
      };
      session = s;

      const root = el('div', 'sh-layer sh-host');
      const frame = document.createElement('iframe');
      frame.className = 'sh-host__frame';
      frame.setAttribute('allow', 'fullscreen');
      frame.setAttribute('title', event.title || '');

      const curtain = el('div', 'sh-curtain');
      const inner = el('div', 'sh-panel sh-curtain__inner');   // 和关城的面板一样
      inner.appendChild(el('div', 'sh-title sh-curtain__title', event.title || ''));
      if (event.dateText) inner.appendChild(el('div', 'sh-small sh-curtain__date', event.dateText));
      // 几句引导字：关城的小字，一句一句淡入（第几句写进 --i，theme.css 按它排先后）
      const lines = (Array.isArray(event.loadingLines) ? event.loadingLines : []).filter(t => typeof t === 'string' && t);
      if (lines.length) {
        const box = el('div', 'sh-curtain__lines');
        lines.forEach((t, i) => {
          const p = el('p', 'sh-small sh-curtain__line', t);
          p.style.setProperty('--i', String(i));
          box.appendChild(p);
        });
        inner.appendChild(box);
      }
      const failText = el('p', 'sh-curtain__fail', '关城没有打开');
      failText.hidden = true;
      inner.appendChild(failText);
      curtain.appendChild(inner);
      const backBtn = el('button', 'sh-btn sh-curtain__back', '回到山河');
      backBtn.type = 'button';
      backBtn.hidden = true;
      backBtn.addEventListener('click', () => end(s, { type: 'exit' }));
      curtain.appendChild(backBtn);
      Object.assign(s, { root: root, frame: frame, curtain: curtain, failText: failText, backBtn: backBtn });

      s.onMessage = e => {
        if (s.done || e.source !== frame.contentWindow) return;
        if (/^https?:$/.test(location.protocol) && e.origin !== location.origin) return;
        const d = e.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'ready') reveal(s, 'ready');
        else if (d.type === 'finishEvent') end(s, { type: 'finish', summary: readSummary(d.summary) });
        else if (d.type === 'exitEvent') end(s, { type: 'exit' });
      };
      s.onFocus = () => giveFocus(s);
      // A parent control can retain focus after the curtain or an app switch.
      s.onMoveKey = e => {
        if(s.done || s.phase!=='running' || !/^Key[WASD]$/.test(e.code))return;
        if(e.altKey||e.metaKey||e.ctrlKey||e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return;
        e.preventDefault();
        if(e.type==='keydown')giveFocus(s);
        frame.contentWindow?.postMessage({type:'moveKey',code:e.code,down:e.type==='keydown',repeat:e.repeat},self.origin==='null'?'*':location.origin);
      };
      window.addEventListener('keydown',s.onMoveKey,true);
      window.addEventListener('keyup',s.onMoveKey,true);
      s.onLoad = () => {
        if (s.done) return;
        clearTimeout(s.failTimer);
        giveFocus(s);
        if (s.phase === 'curtain' || s.phase === 'failed') {
          clearTimeout(s.revealTimer);
          s.revealTimer = setTimeout(() => reveal(s, 'load'), REVEAL_DELAY);
        }
      };
      window.addEventListener('message', s.onMessage);
      window.addEventListener('focus', s.onFocus);
      document.addEventListener('pointerdown', s.onFocus, true);
      frame.addEventListener('load', s.onLoad);

      frame.src = buildSrc(event, opts.at, opts.query);
      root.appendChild(frame);
      root.appendChild(curtain);
      document.body.appendChild(root);
      s.failTimer = setTimeout(() => fail(s), SH.Host.timeoutMs);
    });
  }

  SH.Host = {
    timeoutMs: 60000,
    start: start,
    stop: function () { if (session) end(session, { type: 'exit' }, true); },
    status: function () {
      return session ? { phase: session.phase, revealedBy: session.revealedBy } : { phase: 'idle', revealedBy: null };
    },
    readSummary: readSummary
  };
})(window.SH);
