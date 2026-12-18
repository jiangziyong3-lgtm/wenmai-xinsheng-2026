// =============================================================
// 假关城：tools/check.mjs 用它代替真的 town/，模仿 Codex 关城（town/town.js）对外的样子：
//   全局的 t（局内秒数）、phase、paused、advance(dt)；每一帧按真实时间 advance；
//   t 到 1800（30 分钟）时向父页发 { type: 'finishEvent', summary }，同一局只发一次。
// 网址参数：?c=&p=&s= 是 summary 的三个数（默认 3、5、2）；?mode= 是给测试用的几种情况：
//   noready     不发 ready（和 Codex 现在一样；不给 mode 也是这样）
//   ready       一开始先发 { type: 'ready' }
//   badsummary  summary 是一个字符串
//   negative    summary 里有负数、小数、超过上限的数，还有一个多余的字段
//   twice       结算消息连发两次（第二次的数不一样）
//   exit        打开 1.2 秒后发 { type: 'exitEvent' }
//   silent      什么消息都不发，而且用 window.stop() 让父页等不到这个 iframe 的 load：模拟“关城卡住打不开”
// 另外记下收到的按键（keysSeen），测试用它确认键盘焦点在 iframe 里。
// 和 Codex 有一处不同：file:// 下发消息用 '*'。（file:// 页面的 location.origin 是 'file://'，
// 拿它当 postMessage 的目标，浏览器会把消息丢掉；Codex 现在的写法在 file:// 下父页收不到 finishEvent。）
// =============================================================
let t = 0, phase = 0, paused = false, keysSeen = [];
const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'noready';
const limits = [900, 1020, 1440, 1620, 1800];
const target = location.protocol === 'file:' ? '*' : location.origin;
const num = (k, d) => (q.has(k) ? Number(q.get(k)) : d);
const $ = id => document.getElementById(id);

function send(msg) { if (parent !== window) parent.postMessage(msg, target); }

function summary() {
  if (mode === 'badsummary') return 'oops';
  if (mode === 'negative') return { contacts: -2, pours: 5.9, saves: 123456.7, mood: '多余的字段' };
  return { contacts: num('c', 3), pours: num('p', 5), saves: num('s', 2) };
}

function draw() {
  $('clock').textContent = 't = ' + t.toFixed(1);
  $('info').textContent = 'mode=' + mode + '  pack=' + q.get('pack') + '  v=' + q.get('v') + (q.has('at') ? '  at=' + q.get('at') : '') + '  phase=' + phase;
  $('keys').textContent = keysSeen.length ? '收到的键：' + keysSeen.join(' ') : '';
}

function advance(dt) {
  if (paused || document.hidden || phase === 5) return;
  t = Math.min(1800, t + dt);
  while (phase < 5 && t >= limits[phase]) {
    phase++;
    if (phase === 5 && mode !== 'silent') {
      send({ type: 'finishEvent', summary: summary() });
      if (mode === 'twice') send({ type: 'finishEvent', summary: { contacts: 9, pours: 9, saves: 9 } });
    }
  }
  draw();
}

addEventListener('keydown', e => { keysSeen.push(e.key); draw(); });

let last = performance.now();
function frame(now) {
  const dt = Math.max(0, (now - last) / 1000);
  last = now;
  advance(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
draw();

if (mode === 'ready') send({ type: 'ready' });
if (mode === 'exit') addEventListener('load', () => setTimeout(() => send({ type: 'exitEvent' }), 1200));
if (mode === 'silent') window.stop();
