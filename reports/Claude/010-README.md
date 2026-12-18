# 010 · 录像工具：按分镜表自动录一段演示录像（WebM），不装任何软件

- 时间：2026-12-19 00:35（北京时间）。任务：#1（比赛要交演示录像）。基线：55f10c9。
- 新增文件：`tools/record.mjs`（主程序，开头是分镜表 `STORYBOARD`）、`tools/record/edge.mjs`（开 Edge、接远程调试，能收画面、开第二个页面）、`tools/record/encoder.js`（在空白页里用 `canvas.captureStream()` + `MediaRecorder` 编 WebM、拼分镜图）、`tools/record/webm.mjs`（给 WebM 补上总时长，播放器才能拖进度条）。没有改外壳和关城。
- 用法：`node tools/record.mjs [--town 文件夹] [--out 文件.webm] [--window]`。不给 `--town` 时用 `git archive origin/codex town`。默认无头；`--window` 是放在屏幕外的有窗口版，不出声音。
- 实测（关城 5251cfa）：录出 54 秒、11.5 MB 的 VP9 WebM，从开头那句史书到回到山河，分镜表 8 步都走成，没有黑屏；关城加载时停 3.7 秒。录到 1019 帧（平均每秒 18.7 帧）。输出在 @ChisaTocris 电脑上的 `小样\录像\`，不进仓库。
- 已知问题：开头史书一列列淡入的过程在无头录屏里没录出来（整句一下出现）；定位、进城两段每秒约 10 帧。
- 接口变化：无。需要对方处理：无。
- 下一步：在关城里加一步和人说话；试有窗口的录法录开头；等五分钟版定了，按 5 分钟的分镜再录一版交比赛。
- AI 记录：Claude Opus 5.5（代码：子代理；审查、提交：主脑）。录像是程序画面的录屏，没有生成图片或声音。
- 恢复基线：55f10c9。
