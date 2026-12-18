// =============================================================
// 事件包的登记和加载。
// 每个事件包是 packs/<id>/ 下的两个脚本：
//   manifest.js：清单（由 tools/pack.mjs 从 manifest.json 生成），里面调用 SH.registerPack({...})
//   content.js ：地图、事件卡、结算页上的字，里面调用 SH.registerContent('<id>', {...})
// 这里用动态 <script> 把它们加载进来（双击打开时是 file://，不能用 fetch 读文件）。
// 用法：
//   SH.loadPacks() → Promise：packs/catalog.js 里 SH.catalog 列的每个包都有了结果（装上了或没装上）才完成，从不失败。
//   SH.events()    → 给地图用的事件描述数组；没装上的包 installed: false，字用 SH.catalogInfo 里写死的那几样。
// 加载失败不算出错：那个包记成“没安装”，地图照常打开。
// =============================================================
window.SH = window.SH || {};
(function (SH) {
  'use strict';

  const manifests = {};   // id → 清单
  const contents = {};    // id → 内容
  const installed = {};   // id → true / false（loadPacks 以后才有）
  const TIMEOUT_MS = 15000;   // 一个脚本这么久还没结果，就当没装上（网很慢时不至于一直卡在空白页）

  // 这个文件自己网址上的 ?v=（和 index.html 里的一样）：加载包里的脚本时也带上，换版本时浏览器不会用旧的
  const VERSION = (function () {
    try { return new URL(document.currentScript.src).searchParams.get('v') || '1'; } catch (e) { return '1'; }
  })();

  const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(id);

  // 入口只能是相对仓库根目录的路径（可以带 ?参数）：不许是别的网站、javascript: 之类，也不许用 .. 跳出去
  function safeEntry(entry) {
    if (typeof entry !== 'string' || !entry) return false;
    if (/^[a-z][a-z0-9+.\-]*:/i.test(entry) || /^[\/\\]/.test(entry) || entry.indexOf('\\') >= 0) return false;
    return entry.split(/[?#]/)[0].split('/').every(s => s !== '' && s !== '.' && s !== '..');
  }

  SH.registerPack = function (m) {
    if (!m || typeof m !== 'object' || !validId(m.id) || !safeEntry(m.entry)) {
      console.warn('事件包清单不对，没有登记：', m && m.id);
      return;
    }
    manifests[m.id] = m;
  };

  SH.registerContent = function (id, content) {
    if (!validId(id) || !content || typeof content !== 'object') {
      console.warn('事件包内容不对，没有登记：', id);
      return;
    }
    contents[id] = content;
  };

  // 加载一个脚本；结果是 true（加载到了）或 false（没找到、出错、超时）
  function loadScript(src) {
    return new Promise(resolve => {
      const s = document.createElement('script');
      let timer = 0;
      const done = ok => { clearTimeout(timer); s.onload = s.onerror = null; if (!ok) s.remove(); resolve(ok); };
      s.onload = () => done(true);
      s.onerror = () => done(false);
      timer = setTimeout(() => done(false), TIMEOUT_MS);
      s.src = src;
      document.head.appendChild(s);
    });
  }

  // 先加载清单，清单登记上了再加载内容；两样都登记上了才算装上
  function loadOne(id) {
    const base = 'packs/' + id + '/';
    return loadScript(base + 'manifest.js?v=' + encodeURIComponent(VERSION))
      .then(() => manifests[id] ? loadScript(base + 'content.js?v=' + encodeURIComponent(VERSION)) : false)
      .then(() => {
        installed[id] = !!(manifests[id] && contents[id]);
        if (!installed[id]) console.warn('事件包没有安装：' + id);
      });
  }

  SH.loadPacks = function () {
    const ids = (Array.isArray(SH.catalog) ? SH.catalog : []).filter(validId);
    return Promise.all(ids.map(loadOne)).then(() => {});
  };

  // 给地图的事件描述。除了任务书列的字段，装上的事件还带 entry（关城入口）和 settle（结算页的字），给 host.js、settle.js 用。
  SH.events = function () {
    const ids = (Array.isArray(SH.catalog) ? SH.catalog : []).filter(validId);
    const info = SH.catalogInfo || {};
    return ids.map(id => {
      const ok = installed[id] === true;
      const c = ok ? contents[id] : (info[id] || {});
      const ev = {
        id: id,
        installed: ok,
        title: c.title || id,
        year: c.year,
        dateText: c.dateText,
        place: c.place,
        sources: ok && Array.isArray(c.sources) ? c.sources : [],
        chapters: ok && Array.isArray(c.chapters) ? c.chapters : []
      };
      if (ok) {
        ev.version = manifests[id].version;
        ev.entry = manifests[id].entry;
        ev.role = c.role;
        ev.minutes = c.minutes;
        ev.settle = c.settle;
      }
      return ev;
    });
  };
})(window.SH);
