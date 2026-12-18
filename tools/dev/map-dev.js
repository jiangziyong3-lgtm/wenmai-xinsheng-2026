// 地图屏开发页（tools/dev/map-dev.html）的脚本：用一份示例事件挂上 SH.MapScreen，按网址参数停在某个样子。
// 不进关城、不加载事件包：点“入关”“史料”只在控制台里记一行。
// 网址参数：
//   （不给）               播开场
//   ?state=national       开场播完的全览
//   ?state=era&name=明     时间轴放大到这个时代（名字见 map/data/eras.js）
//   ?state=located        定位播完，事件卡开着
//   ?state=sources        定位播完，史料面板开着
//   ?state=notinstalled   事件标成没安装，定位过去
//   ?state=intro&at=毫秒   开场停在这一刻
//   ?state=locate&at=毫秒  定位动画停在这一刻（从全览开始）
// 好了以后 SH.devReady = true。
window.SH = window.SH || {};
(function (SH) {
  'use strict';
  const q = new URLSearchParams(location.search);
  const state = q.get('state') || '';
  const at = Math.max(0, Number(q.get('at')) || 0);
  const ID = 'ming-juyong-1449';

  // 示例事件：字和 packs/ming-juyong-1449/content.js、packs/catalog.js 一样；没安装时和 map/packs.js 给的一样，只有最少的几样
  const info = {
    id: ID,
    title: '居庸七日',
    year: 1449,
    dateText: '明正统十四年（1449）',
    place: { name: '居庸关', today: '今北京市昌平区', lon: 116.07, lat: 40.29 }
  };
  const event = state === 'notinstalled'
    ? Object.assign({ installed: false, sources: [], chapters: [] }, info)
    : Object.assign({
      installed: true,
      version: '0.1.0',
      role: '守关士卒',
      minutes: 30,
      sources: [{
        title: '《明史》卷一百六十 · 罗通传',
        quote: '也先犯京师，别部攻居庸甚急。天大寒，通汲水灌城，水坚不得近。七日遁走，追击破之。',
        ref: '《明史》卷一百六十，列传第四十八，罗通传'
      }],
      chapters: [{ label: '从头开始', at: 0 }]
    }, info);

  const M = SH.MapScreen, D = M.debug;
  M.mount(document.getElementById('map'), {
    events: [event],
    onEnter: (id, o) => console.log('入关：', id, o),
    onSources: id => console.log('史料：', id)
  });

  if (state === 'intro') { D.freeze(at); M.show({}); }
  else {
    M.show({});
    if (state) D.settle();   // 别的样子都从开场播完开始
    if (state === 'era') D.era(q.get('name') || '明');
    else if (state === 'located' || state === 'notinstalled') { M.locate(ID); D.settle(); }
    else if (state === 'sources') { M.locate(ID); D.settle(); D.sources(); }
    else if (state === 'locate') { D.freeze(at); M.locate(ID); }
  }
  SH.devReady = true;
})(window.SH);
