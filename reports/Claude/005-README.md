# 005 · 完整包工具：外壳 + 真关城，打包、解压复测

- 时间：2026-12-18 23:40（北京时间）。任务：#1、#3 第 10 条。基线：9bb0b27。
- 新增文件：`tools/release.mjs`（主程序）、`tools/release/realtown.mjs`（打包专用的真关城检查）、`tools/release/zip.mjs`（压缩包读写）。另改正 004 报告里估错的时间。
- 用法：`node tools/release.mjs [--town-ref <提交号或分支>]`。依次：`git fetch` → 从工作区取外壳（`index.html`、`map/`、`packs/`）→ `git archive origin/codex town` 取关城并逐字节核对 → 包里重新生成事件包清单 → 双击打开、同源网站两种方式各用真关城走一遍 → 打 zip → 解压、逐个文件比对、再测一遍 → 打印总结。输出写在仓库外面（@ChisaTocris 电脑上的 `存档\完整包_<北京时间>\` 和同名 zip），不进仓库。
- 关城不带的文件（运行时不加载）：`guard.glb`、`model.html`、`check.py`、`preview.jpg`、`talk.jpg`、`turn.jpg`、`defense.jpg`，共 4.56 MB。`HISTORY.md`、`SOURCES.md`、`vendor/LICENSE` 带上。
- 实测（f7678e4 的 `town/`）：同源网站 17 项全过（真关城加载、WebGL 画出东西、交谈两人、送水一次、护墙一次、拨到 30:00、收到 `finishEvent`、结算页 2/1/1 对得上、回到山河）。**双击打开：9 项过、1 项不过**——父页收不到 `finishEvent`。原因在 `town/town.js` 第 81 行（发消息的目标用了 `location.origin`，file:// 下是 `"file://"` 而不是 `"null"`），已发 #3 第 10 条请对方改；外壳不改关城。
- 体积：包 34 个文件 16.77 MB（压缩后 11.81 MB）；打开页面先加载 0.27 MB，点「入关」后关城再加载 16.49 MB，其中 15.43 MB 是写在 js 里的贴图。点「入关」到关城露出来测到 4 到 38 秒。
- 接口变化：无。
- 未测：完整包上的 `node tools/check.mjs --town` 没跑（外壳自测另有 122 项）；真机帧数。
- 需要对方处理：#3 第 10 条（一行）；第 9 条（贴图体积）。
- 下一步：对方改好第 81 行后重打包复测；外壳把等关城的时间放长（正在改）。
- AI 记录：Claude Opus 5.5（代码：子代理；审查、提交：主脑）。没有生成图片、声音。
- 恢复基线：9bb0b27。
