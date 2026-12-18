// 结算页开发页（tools/dev/settle-dev.html）的脚本：用事件包 content.js 里的字，按网址参数造一份 summary，
// 直接调 SH.Settle.show(event, summary)（不经过关城和 SH.Host.readSummary）。
// 这个文件最先加载：先接住 content.js 调的 SH.registerContent，等页面里的脚本都跑完（DOMContentLoaded）再显示结算页。
// 网址参数：
//   （不给）或 ?case=full   关城带全了：ate、late、jobs（夹着认不出的名字）、hurt
//   ?case=three            关城只发三个数（和 index.html?event=ming-juyong-1449&settle=7,12,4 一样）
//   ?case=odd              三个数都是 0；ate、late 类型不对；jobs 里有重复的、认不出的、不是字的；hurt 是小数
//   ?summary=<JSON>        任意的 summary（JSON，记得网址编码）
// 点“再守一次”从头再播一遍；点“回到山河”只在控制台记一行。显示好以后 SH.devReady = true。
window.SH = window.SH || {};
(function (SH) {
  'use strict';
  const ID = 'ming-juyong-1449';
  const contents = {};
  SH.registerContent = (id, c) => { contents[id] = c; };

  // jobs 里的名字照抄关城 town/town.js 的 jobs 集合：信达、救治、药达、还桶 有句子，别的（囊、信托、磨刀……）认不出
  const CASES = {
    three: { contacts: 7, pours: 12, saves: 4 },
    full: { contacts: 7, pours: 12, saves: 4, ate: false, late: true, jobs: ['囊', '信托', '信', '信达', '磨刀', '药', '药达', '还桶'], hurt: 2 },
    odd: { contacts: 0, pours: 0, saves: 0, ate: 'yes', late: null, jobs: ['还桶', '磨刀', '还桶', 42, '药达'], hurt: 3.7 }
  };

  function summaryFromUrl() {
    const q = new URLSearchParams(location.search);
    if (q.has('summary')) {
      try { return JSON.parse(q.get('summary')); } catch (e) { console.error('summary 不是 JSON：' + e.message); return {}; }
    }
    return CASES[q.get('case') || 'full'] || CASES.full;
  }

  function show() {
    const c = contents[ID] || {};
    SH.Settle.show({ id: ID, title: c.title, settle: c.settle }, summaryFromUrl(), {
      onBack() { console.log('点了“回到山河”'); },
      onReplay() { show(); }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    show();
    SH.devReady = true;
  });
})(window.SH);
