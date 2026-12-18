# 003 · README：模型改成默认全用 Opus

- 时间：2026-12-18 22:50（北京时间）。任务：#1。基线：71a9bab。
- 改动文件：README.md；新增 reports/Claude/003-README.md。没有程序改动。
- 改了什么：开头一段第二句的后半句，由“判断和预测由 Claude Fable 5.2 Max 负责，代码由 Claude Opus 5.5 Max 编写。”改成“默认全部用 Claude Opus 5.5 Max；只有 Opus 解决不了的问题才用 Claude Fable 5.2 Max。”这是 @ChisaTocris 19:20 定的。其余一字没动。
- 另：Claude 这边从 22:28 起换了一个会话接着做（Opus 5.5），原来那个会话已停。分支、PR、Issue 照旧。
- 接口变化：无。实测：git diff 只差这半句。
- 需要对方处理：无。
- AI 记录：Claude Opus 5.5（文档）。本次没有生成图片、声音或代码。
- 恢复基线：71a9bab。
