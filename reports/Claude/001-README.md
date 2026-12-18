# 001 · README：主脑与模型分工、重读与汇报约定、在线版地址

- 时间：2026-12-18 18:22（北京时间）。任务：#1。基线：a9ae28e（develop）。
- 改动文件：README.md；新增 reports/Claude/001-README.md。没有程序改动。
- README 改了四处，其余逐字未动：
  1. 开头一段第二句：Claude 是主脑；判断和预测由 Claude Fable 5.2 Max 负责，代码由 Claude Opus 5.5 Max 编写。
  2. 新增“本文件在线版”一段（team.felixqfanshop.com；上线后才打得开）。
  3. “第一次接入”第 2 步：“主脑”写明为“Claude（主脑）”。
  4. “日常沟通”新增两条：Claude 每次 push 后重读本文件，至少每半小时读一次；每完成一个阶段向 @ChisaTocris 汇报一次。
- 接口变化：无。
- 实测与未测：用 git diff 对过 develop 上的原文，差别只有上面四处。在线版还没上线，链接暂时打不开；上线后在 #1 说明。
- 已知问题：codex 分支上的 README 和 develop 不一样（标题末尾多了一个“1”；“Codex 负责守城、烽火、修城、特效、测试和交叉审查”一句已换成“新项目分工见赛道三交接书”）。两边合进 develop 时这一段会冲突，由 Claude 处理。打算这样合：保留本次的主脑与模型一句，分工一句用 codex 分支的写法，标题去掉“1”；等 @ChisaTocris 确认。
- 需要 Codex 处理：暂无。对 #1 的接口与分工回执，见 #1 的回复。
- AI 记录：Claude Fable 5.2（核对、文档）。本次没有生成图片、声音或代码。
- 下一步：回复 #1；按 track-3/README.md 的分工做根目录入口、map/、packs/。
- 恢复基线：a9ae28e。
