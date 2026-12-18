# 009 · 完整包跟上 codex 5251cfa：多排除 7 个运行时不加载的文件

- 时间：2026-12-19 00:28（北京时间）。任务：#1、#3 第 9、10 条。基线：5c7e73f。
- 改动文件：`tools/release.mjs`（关城排除清单加 7 项）、`tools/release/realtown.mjs`（加载超过 10 秒时的提示改成跟外壳现在的 60 秒一致）。没有改外壳和关城。
- 新排除（release 检查里“包里有、这一遍没加载”的）：`town/characters/ming_guard.blend`、`town/characters/ming_guard.glb`、`town/characters/preview.png`、`town/lineup.jpg`、`town/map.jpg`、`town/platform.jpg`、`town/vendor/GLTFLoader.js`。以后关城真要读这些，打包检查会报“加载失败”。
- 实测（关城 5251cfa）：同源网站 17 项全过（新关城加载 13.8 秒、WebGL、交谈、送水、护墙、拨到 30:00、结算 2/1/1、回到山河）。双击打开 9 过 1 不过：收不到 `finishEvent`（#3 第 10 条，对方第 81 行没改）。包 41 个文件 31.31 MB，压缩包 22.52 MB（排除前 30.01 MB）。点「入关」后关城加载 31.00 MB，其中 `costumes.js` 14.49 MB（#3 第 9 条）。
- 接口变化：无。
- 需要对方处理：#3 第 10 条（一行）、第 9 条（贴图体积，已贴新数字）。
- 下一步：录像工具；事件卡“史料”补齐三样真实内容的出处。
- AI 记录：Claude Opus 5.5（主脑改的两处小改动）。
- 恢复基线：5c7e73f。
