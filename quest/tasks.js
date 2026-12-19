// =============================================================
// 整局的任务数据：有几段、先后、每一步做什么、说什么，全写在这里；quest/runner.js 照着跑，不写死任何一段。
// 台词照任务书 K（和 12-19 09:12 补的第七日）逐字写，只加了标点，不另加；hold: true 的是备选，框架跳过不显示。
// 点的名字（关门外、罗通、城头、汲水处、墙段1–5）由场景给位置，见 quest/README.md。
//
// 一段（segments 里的一项）：
//   id     名字（Quest.jump(id) 用）
//   title  左上角 HUD 和事项里的标题
//   time   这一段的天色，进这一段时交给场景的 time()
//   limit  倒计时，秒（真实时间）；到 0 整局清零重来。不写就不计时。五分钟版乘 demoStretch
//   steps  这一段的几步，按先后做完才进下一段
// 一步（steps 里的一项）：先做 task、act、hint，再等 at（有的话），然后做下面其中一样：
//   task     事项里这一步写什么（{n}、{need} 换成守住几段、要守几段）；不写就沿用上一步的
//   act      开始这一步时依次叫场景做的事：[方法名, 参数…]；场景没有这个方法就跳过
//   hint     开始这一步时底部正中出一句，几秒就淡掉
//   at、by   等主人公到某个点：by 'arrive' 走进去就算；'press' 走进去再按 F（press 是那时右下角那行小字）
//   keys     键位卡：{ text, walk 走满几秒淡掉, show 出现满几秒淡掉 }
//   caption  字幕（一行大字，淡入淡出），sec 停几秒（默认 2.5）
//   cards    情景卡：[{ who, text, img }]，一张关掉出下一张；text 可以是几句的数组（分行）；img 以后放图
//   ask      选择卡：{ card, options: [{ label, ok, admit, say, cards, act }], wrong: [卡] }
//            选对（ok）：admit 记一拨放进来的，say 底部出一句，再出 cards，往下；
//            选错：出这一项的 cards（没有就出 wrong），再选一次。点“离开”：回到点上再按 F 才再问
//   branch   分身份：{ card, options: [{ label, role, steps }] }；选了哪个就接着做它的 steps，role 进结算
//   battle   执行者守城：{ need, say, done }：敌兵冲着的墙段挂着冰、挡住了，算守住一段；
//            守住 need 段（不同的段）就算完。每挡住一次底部出 say，完了停两秒出 done 这几张卡
//   finish   进结尾：交给场景的 finish({ role, admitted, moments })（moments：显示过的情景卡和字幕，见 runner.js）
//   hold     备选：框架跳过
// =============================================================
(function () {
  // 三拨人里选错时，守门老军照敕说的那一句
  const RULE = { who: '老门军', text: '照敕，该回京的放入押送，该回原卫的送回，不许一概放入。' };
  // 近看：别处都看不出毛病
  const PLAIN = { who: '近看', text: '看不出毛病。' };
  // 一拨人：第几拨、说的话、哪个按钮对、对了以后底部那句、对了以后这拨人去哪
  const group = (n, name, text, right, say, go) => ({
    task: '关门外 · 审逃来的人 ' + n + '/3', act: [['group', name, '出现']], at: '关门外', by: 'press', press: 'F 问话',
    ask: {
      card: { who: name, text: text }, wrong: [RULE],
      options: ['放入', '送回原卫', '报上去'].map(label => label === right
        ? { label: label, ok: true, admit: label === '放入', say: say, act: [['group', name].concat(go)] }
        : { label: label })
    }
  });

  window.QUEST_TASKS = {
    demoStretch: 5,   // 五分钟版（?pace=demo）倒计时放宽 5 倍：演示走不到 0
    segments: [
      { id: '开头', title: '第一日 · 守城门', time: '下午', steps: [
        { keys: { text: 'WASD 走 · Shift 跑 · F 交互 · Tab 事项 · M 地图 · B 背包', walk: 3, show: 8 } }
      ] },

      { id: '第一日', title: '第一日 · 守城门', time: '下午', limit: 300, steps: [
        { task: '关门外 · 审逃来的人', caption: '第一日' },
        { cards: [{ who: '老门军', text: '朝廷有敕：逐一审勘，不许一概放入。' }] },
        group(1, '第一拨', '我们是怀来卫的军余，城守不住，带着家小逃来。', '放入', '留关协守', ['走到', '关里']),
        group(2, '第二拨', '我们是京城的军民，要回京去。', '放入', '派人押送赴京', ['走到', '关里']),
        group(3, '第三拨', '宣府守城太苦，我带着家小逃回来了。', '送回原卫', '', ['退走']),
        { task: '关门外 · 有人叫门', act: [['group', '叫门的一队', '出现']], at: '关门外', by: 'arrive',
          cards: [{ who: '关下', text: '大驾回还，速开关门迎驾！' }] },
        { task: '关门外 · 近看叫门的人', at: '关门外', by: 'press', press: 'F 近看',
          ask: { card: { who: '近看', text: '' }, options: [
            { label: '帽子底下', ok: true, cards: [{ who: '近看', text: '帽子底下没有网巾。' }] },
            { label: '衣领', cards: [PLAIN] },
            { label: '腰间', cards: [PLAIN] },
            { label: '鞋', cards: [PLAIN] }] } },
        { task: '上城头，报罗通', hint: '上城头，报罗通', at: '罗通', by: 'arrive', cards: [
          { who: '你', text: '关下有人称大驾回还，要开关。' },
          { who: '罗通', text: ['令谕有言：不分真伪，决不可听虏诈诱。', '关门固，则京师亦固。'] }] }
      ] },

      { id: '当夜', title: '当夜 · 泼水成冰', time: '夜里', limit: 240, steps: [
        { task: '当夜', cards: [{ who: '当夜', text: '别部攻居庸甚急。天大寒。' }] },
        { branch: { card: { who: '当夜', text: '' }, options: [
          { label: '执行者 · 亲手灌城', role: '执行者', steps: [
            { cards: [{ who: '罗通', text: '汲水灌城。' }] },
            { task: '汲水灌城 · 挡住 {n}/{need} 段', battle: { need: 3, say: '水坚，敌兵近不了城。',
              done: [{ who: '城头', text: '城上火器齐发，敌兵退下。' }] } }] },
          { label: '旁观者 · 跟在罗通身边', role: '旁观者', steps: [
            { task: '跟在罗通身边 1/5', act: [['follow', '罗通']], at: '墙段1', by: 'arrive',
              cards: [{ who: '传令', text: '紫荆关破了！' }] },
            { task: '跟在罗通身边 2/5', at: '墙段2', by: 'arrive', act: [['scene', '敌兵攻城']],
              cards: [{ who: '城头', text: '敌兵扛着木板、木头、草捆攻上来。' }] },
            { task: '跟在罗通身边 3/5', at: '城头', by: 'arrive', act: [['scene', '罗通看天']],
              cards: [{ who: '罗通', text: '汲水灌城。' }] },
            { task: '跟在罗通身边 4/5', act: [['ice', '全部', 1]], at: '墙段4', by: 'arrive',
              cards: [{ who: '罗通', text: '关门固，则京师亦固。' }] },
            { hold: true, cards: [
              { who: '城头', text: '杨俊欲引兵退去。罗通斩传话的旗牌官吴良。' },
              { who: '罗通', text: '敢有复言退军者，如良。' }] },
            { task: '跟在罗通身边 5/5', at: '墙段5', by: 'arrive',
              cards: [{ who: '城头', text: '水坚，敌兵近不了城。城上火器齐发，敌兵退下。' }] }] }] } }
      ] },

      // 开关追击（12-19 09:12 定的）：主人公在城头，天亮；见罗通；追击的两张卡
      { id: '第七日', title: '第七日', time: '天亮', steps: [
        { task: '第七日', act: [['place', '墙段1']], caption: '第七日' },
        { cards: [{ who: '城头', text: '天亮，关外敌营已经空了。' }] },
        { hold: true, cards: [{ who: '传令', text: '京师那边，虏已宵遁。' }] },
        { task: '去见罗通', hint: '去见罗通', at: '罗通', by: 'arrive', cards: [
          { who: '你', text: '敌兵退了。' },
          { who: '罗通', text: '开关，追击。' }] },
        { cards: [
          { who: '第七日', text: '都指挥杨俊率官军八百人追击，追回男妇五百余口。' },
          { who: '第七日', text: '七日遁走，追击破之。' }] }
      ] },

      { id: '结尾', steps: [{ finish: true }] }
    ]
  };
})();
