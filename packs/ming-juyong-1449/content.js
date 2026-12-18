// =============================================================
// 事件包“居庸七日”的字：地图、事件卡、史料、结算页都从这里取。
// 讲历史的字都是草稿，等定稿；每一句的出处和状态见同一文件夹的 SOURCES.md。
// 改了这个文件以后要运行 node tools/pack.mjs（清单里记着它的大小和校验值）。
// =============================================================
window.SH = window.SH || {};
SH.registerContent('ming-juyong-1449', {
  title: '居庸七日',
  year: 1449,
  dateText: '明正统十四年（1449）',
  place: { name: '居庸关', today: '今北京市昌平区', lon: 116.07, lat: 40.29 },
  role: '守关士卒',
  minutes: 30,
  sources: [
    {
      title: '《明史》卷一百六十 · 罗通传',
      quote: '也先犯京师，别部攻居庸甚急。天大寒，通汲水灌城，水坚不得近。七日遁走，追击破之。',
      ref: '《明史》卷一百六十，列传第四十八，罗通传'
    }
  ],
  settle: {
    historyTitle: '史书怎么记',
    historyQuote: '天大寒，通汲水灌城，水坚不得近。七日遁走，追击破之。',
    historyRef: '《明史 · 罗通传》',
    mineTitle: '你这一仗',
    labels: { contacts: '相识', pours: '送水', saves: '护墙' },
    units: { contacts: '人', pours: '次', saves: '次' },
    note: '这是你这一局的记录，不是史书上的数字。'
  },
  chapters: [ { label: '从头开始', at: 0 } ]
});
