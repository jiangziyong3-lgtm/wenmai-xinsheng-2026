// 时间轴上的时代（map/timeline.js 读）。
// 只标起始年：每个时代到下一个时代的起始年为止。公元前用负数（-1 是公元前 1 年，下一年是公元 1 年，没有公元 0 年）。
// approx: true 的起始年是约数，显示时前面加“约”。内容照任务书抄，不要自己改。
window.SH = window.SH || {};
SH.eras = [
  { name: '上古',   start: -3000, approx: true },
  { name: '夏',     start: -2070, approx: true },
  { name: '商',     start: -1600, approx: true },
  { name: '周',     start: -1046 },
  { name: '秦',     start: -221 },
  { name: '汉',     start: -202 },
  { name: '三国',   start: 220 },
  { name: '晋',     start: 265 },
  { name: '南北朝', start: 420 },
  { name: '隋',     start: 581 },
  { name: '唐',     start: 618 },
  { name: '五代',   start: 907 },
  { name: '宋',     start: 960 },
  { name: '元',     start: 1271 },
  { name: '明',     start: 1368 },
  { name: '清',     start: 1644 },
  { name: '近现代', start: 1912 }
];
SH.timelineRange = { from: -3000, to: 2000 };
