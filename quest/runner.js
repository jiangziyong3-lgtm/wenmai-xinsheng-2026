// =============================================================
// 整局框架：照 quest/tasks.js 的数据（window.QUEST_TASKS）一段一段往下走：段落、事项、倒计时、清零重来、
// 情景卡、选择卡（含近看）、字幕、键位卡。这里不认识任何具体的场景：要显示什么、换天色、把人放到哪，
// 都交给场景给的 host（现在是 town/town.js 里的 questHost）；场景只把“走进、走出哪个点，在哪个点按了 F，
// 敌兵冲到挂冰的墙段”报回来。接口（host 要有哪些方法）见 quest/README.md。
//
//   Quest.start(host)              场景准备好以后调一次；下一次 tick 才开始第一段
//   Quest.tick(dt)                 每帧调；dt 是真实时间的秒数（五分钟版也不放快）
//   Quest.arrive(点)、Quest.leave(点)   主人公走进、走出一个点
//   Quest.interact(点)             主人公站在这个点里按了 F；框架用掉了返回 true
//   Quest.report('held', 墙段)     执行者：敌兵冲到的这段墙挂着冰、挡住了（墙段的编号由场景定）
//   Quest.busy()                   情景卡、选择卡开着没有（开着时倒计时停）
//   Quest.status()                 { id, title, task, left, role, admitted, over }：事项、自测用；left 是倒计时剩几秒，null = 不计时
//   Quest.jump(段的 id)            直接跳到某一段（自测用）
// =============================================================
(function () {
  let H = null, segs = [], stretch = 1;
  let si = -1, seg = null, queue = [], step = null;
  let started = false, over = false;
  let task = '', left = null, role = '', admitted = 0;
  let open = false, cardSeq = 0;   // 有没有情景卡、选择卡开着；cardSeq 让关掉以后才到的旧回调作废
  let wait = null;                 // 等主人公到点：{ at, by, press }
  let timer = null;                // 键位卡、字幕、守城完了停的那两秒：{ shown, sec | keys, end }
  let fight = null;                // 执行者守城：{ need, held, say, done }
  const inside = new Set();        // 主人公现在在哪几个点里
  // 这一局真正显示过的情景卡和字幕 { who, text }（字幕的 who 写“字幕”），按先后、同一张只记一次，最多留最后 12 条；
  // 进结尾时随 summary.moments 交给结算页（结尾页背景轮换用）。没有字的卡（近看、选身份）不记
  const moments = [];
  function remember(who, text) {
    text = [].concat(text || '').join('');
    if (!text || moments.some(m => m.who === who && m.text === text)) return;
    moments.push({ who: who, text: text });
    if (moments.length > 12) moments.shift();
  }

  const call = (name, ...args) => (H && typeof H[name] === 'function' ? H[name](...args) : undefined);
  const live = list => (list || []).filter(c => c && !c.hold);

  // ---- 卡：一张一张出，关掉（点按钮、按 F、Esc）才出下一张 ----
  function card(c, labels, cb) {
    const id = ++cardSeq;
    open = true;
    remember(c.who || '', c.text);
    call('card', c, labels, i => { if (id !== cardSeq || over) return; open = false; cb(i); });
  }
  function cards(list, then) {
    const rest = live(list);
    if (!rest.length) return then();
    card(rest[0], [], () => cards(rest.slice(1), then));
  }

  // ---- 段、步 ----
  function setup() {
    if (started) return;
    started = true;
    const data = window.QUEST_TASKS || {};
    segs = Array.isArray(data.segments) ? data.segments : [];
    stretch = call('demo') ? data.demoStretch || 1 : 1;
  }
  function enter(i) {
    si = i; seg = segs[i]; queue = (seg.steps || []).slice();
    left = seg.limit ? seg.limit * stretch : null;
    if (seg.time) call('time', seg.time);
    if (seg.title) call('title', seg.title);
    task = seg.task || '';
    next();
  }
  function next() {
    step = null;
    if (over) return;
    while (queue.length) { const s = queue.shift(); if (s && !s.hold) return begin(s); }
    if (si + 1 < segs.length) enter(si + 1); else over = true;
  }
  function begin(s) {
    step = s;
    if (s.task) task = s.task;
    for (const a of s.act || []) call(...a);
    if (s.hint) call('say', s.hint);
    if (s.at) return waitAt(s, s.by || 'arrive');
    body(s);
  }
  function waitAt(s, by) {
    wait = { at: s.at, by: by, press: s.press || '' };
    call('light', s.at, true);
    if (!inside.has(s.at)) return;
    if (by === 'arrive') reached(); else call('tip', wait.press);
  }
  function reached() {
    const at = wait.at;
    wait = null; call('tip', ''); call('light', at, false);
    body(step);
  }
  function body(s) {
    if (s.keys) {
      timer = { keys: true, walk: s.keys.walk || 3, show: s.keys.show || 8, walked: 0, shown: 0, end: () => { call('tip', ''); next(); } };
      return call('tip', s.keys.text);
    }
    if (s.caption) {
      timer = { sec: s.sec || 2.5, shown: 0, end: () => { call('caption', ''); next(); } };
      remember('字幕', s.caption);
      return call('caption', s.caption);
    }
    if (s.cards) return cards(s.cards, next);
    if (s.ask) return ask(s);
    if (s.branch) return branch(s);
    if (s.battle) {
      fight = { need: s.battle.need || 1, held: new Set(), say: s.battle.say || '', done: s.battle.done || [] };
      return call('battle', fight.need);
    }
    if (s.finish) { over = true; return call('finish', { role: role, admitted: admitted, moments: moments.slice() }); }
    next();
  }
  function ask(s) {
    const q = s.ask;
    card(q.card, q.options.map(o => o.label), i => {
      if (i < 0) return s.at ? waitAt(s, 'press') : ask(s);   // 点了“离开”：回到点上按 F 再问（没有点的就再问一次）
      const o = q.options[i];
      for (const a of o.act || []) call(...a);
      if (!o.ok) return cards(o.cards || q.wrong, () => ask(s));
      if (o.admit) admitted++;
      if (o.say) call('say', o.say);
      cards(o.cards, next);
    });
  }
  function branch(s) {
    const b = s.branch;
    card(b.card, b.options.map(o => o.label), i => {
      if (i < 0) return branch(s);   // 身份一定要选：关掉就再出
      const o = b.options[i];
      role = o.role || o.label;
      queue.unshift(...(o.steps || []));
      next();
    });
  }
  function taskText() {
    return fight ? task.split('{n}').join(String(fight.held.size)).split('{need}').join(String(fight.need)) : task;
  }

  // ---- 每帧 ----
  function tick(dt) {
    if (!H || over) return;
    if (!started) { setup(); if (segs.length) enter(0); else over = true; return; }
    if (!(dt > 0)) return;
    if (timer) {
      timer.shown += dt;
      if (timer.keys && call('moving')) timer.walked += dt;
      if (timer.keys ? timer.walked >= timer.walk || timer.shown >= timer.show : timer.shown >= timer.sec) {
        const t = timer; timer = null; t.end();
      }
    }
    if (left !== null && !open && !over) {
      left -= dt;
      if (left <= 0) { left = 0; over = true; call('reset'); }   // 倒计时到 0：整局清零，回到出生点
    }
  }

  // ---- 场景报来的 ----
  function arrive(at) {
    inside.add(at);
    if (over || !wait || wait.at !== at) return;
    if (wait.by === 'arrive') reached(); else call('tip', wait.press);
  }
  function leave(at) {
    inside.delete(at);
    if (wait && wait.at === at && wait.by === 'press') call('tip', '');
  }
  function interact(at) {
    if (over || open || !wait || wait.by !== 'press' || wait.at !== at || !inside.has(at)) return false;
    reached();
    return true;
  }
  function report(kind, what) {
    if (kind !== 'held' || !fight || over) return;
    fight.held.add(what);
    if (fight.say) call('say', fight.say);
    if (fight.held.size < fight.need) return;
    task = taskText();
    const done = fight.done;
    fight = null;
    call('battle', 0);
    timer = { sec: 2, shown: 0, end: () => cards(done, next) };   // 先让“挡住了”那句露两秒，再出敌退的卡
  }

  function status() {
    return { id: seg ? seg.id : '', title: seg ? seg.title || '' : '', task: taskText(),
      left: left === null ? null : Math.max(0, Math.ceil(left)), role: role, admitted: admitted, over: over };
  }
  function jump(id) {
    if (!H) return false;
    setup();
    const i = segs.findIndex(s => s.id === id);
    if (i < 0) return false;
    cardSeq++; open = false; wait = null; timer = null; fight = null; over = false;
    call('battle', 0); call('tip', ''); call('caption', ''); call('close');
    enter(i);
    return true;
  }

  window.Quest = {
    start: host => { H = host; },
    tick: tick, arrive: arrive, leave: leave, interact: interact, report: report,
    busy: () => open, status: status, jump: jump
  };
})();
