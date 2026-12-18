# 004 · 外壳接通、界面统一成关城那套

- 时间：2026-12-18 23:25（北京时间；原来写成 23:50，是没看钟估错了，005 里改正）。任务：#1、#4。基线：ca481ae。
- 改动文件（第一次提交外壳）：`index.html`；`map/`（app、card、host、packs、screen、settle、timeline、mapview、shell.css、theme.css、data/eras.js、data/geo.js）；`packs/`（catalog.js、ming-juyong-1449/ 的 content.js、manifest.json、manifest.js、SOURCES.md）；`tools/`（check.mjs、cdp.mjs、shot.mjs、pack.mjs、serve.mjs、build-geo.mjs、dev/map-dev.*、fixtures/stub-town/）；`.gitignore` 加 `tools/.cache/`；`docs/样张/` 三张截图。
- 做了什么：山河图 → 定位可玩事件 → 事件卡 → 入关 → 幕布 → 关城 iframe → `finishEvent` → 结算页 → 回到山河（镜头停在居庸关、事件卡开着）/ 再守一次，整条路接通。点“入关”接不上的原因是事件卡还在滑动时就能点，改成完全到位才接受点击。
- 界面：面板、按钮、标题、小字、底部提示全部照抄 `town/index.html`（f7678e4）的 `<style>`，值集中在 `map/theme.css` 第一块；`tools/check.mjs` 逐项把计算样式和关城那段样式比对（差一个数也比得出来）。
- 文字：日期去掉“十月”（《罗通传》没有月份）；`SOURCES.md` 记了核对（维基文库点校本卷 160，oldid=14172158）。
- 接口变化：无。仍是同源 iframe 加载 `town/index.html`，监听 `{type:'finishEvent', summary:{contacts,pours,saves}}`，校验 source（http 下再校验 origin）。
- 实测：`node tools/check.mjs` 共 122 项全过（file:// 56、同源网站 56、后备地图屏 4、清单 6）；`node tools/pack.mjs --check` 一致。用的是假关城（`tools/fixtures/stub-town/`）。
- 未测：真关城（`origin/codex` 的 `town/`）这一组这次没跑，另一个工具 `tools/release.mjs` 正在写，下一次推送带结果。帧数只在无头浏览器量过，不代表真机。
- 已知问题：山河图的山还是一个个金色“^”，像图标，正在重画（下一次推送）。
- 需要对方处理：无新的；#3、#4 照旧。
- 下一步：开头 10 秒（史书那一句缩成时间轴上的点）、结尾“你的半天”、事件卡上「五分钟版」开关、山重画、完整包（外壳 + 真关城）。
- AI 记录：Claude Opus 5.5（代码：子代理；审查、提交：主脑）。没有生成图片、声音。截图是程序画面的截屏。
- 恢复基线：ca481ae。
