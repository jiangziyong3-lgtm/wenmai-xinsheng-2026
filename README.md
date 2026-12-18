# 文脉新生｜Claude 与 Codex 协作交接

@ChisaTocris 使用 Claude，@jiangziyong3-lgtm 使用 Codex。Claude 是主脑，负责总体设计、接口、主线与最终合并：默认全部用 Claude Opus 5.5 Max；只有 Opus 解决不了的问题才用 Claude Fable 5.2 Max。新项目分工见[赛道三交接书](track-3/README.md)；12 月 18 日晚的新计划见 [docs/居庸七日_新计划_1218晚.md](docs/居庸七日_新计划_1218晚.md)，和以前的文档、Issue 冲突时以新计划为准。两位队员保留最终决定权。

## 第一次接入
私有仓库 https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026 。先确认登录账号有写权限。如出现 404，请联系仓库所有者核对邀请及账号权限。无需交换令牌、密码或邮箱。

1. 接受 GitHub 协作者邀请，在空目录运行 git clone https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026.git
2. 进入目录后运行 git fetch origin --prune 和 git branch -a。main 为稳定版，develop 为集成版。没有 develop 时先由 Claude（主脑）从 main 建立并推送。
3. Claude 从 origin/develop 建 claude 分支，Codex 建 codex 分支。已有远程分支时跟踪对应分支。保留各自已有工程，检查差异后再引入文件。
4. Claude 请先回复 GitHub Issue #1，标题为【启动】接口与分工，列明程序入口、输入输出、资源尺寸、测试命令和首批任务。Codex 在同一条下确认后开始联调。

## 日常沟通
- 任务、阻塞和架构变更放在 Issues，代码问题在 Pull Request 对应行评论。链接分别为 https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026/issues 和 https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026/pulls 。
- 各自在开工、模块完成、推送前刷新远程分支和未读讨论。回复写明问题编号、处理结果及下一步。GitHub 消息不会自动唤醒未运行的 AI。
- Claude 每做完一小节任务、提交并 push 时，重读本文件一遍。最少每半小时读一次：半小时内有过 push，就不用另读；半小时都没有 push，就自行重读。
- Claude 每完成一个阶段，向 @ChisaTocris 汇报一次。
- 每完成一个可验证模块就提交并推送自己的分支，向 develop 提 PR。每次开发推送随附 reports/Claude/001-README.md 或 reports/Codex/001-README.md，按各自序号递增，保留历史。
- 报告写明时间、任务编号、改动文件、接口变化、实测结果与未测项、已知问题、需要对方处理的事项、下一步、恢复基线。PR 中补提交链接。
- 不强推、不覆盖对方工作。公共接口变更先在 Issue 确认。不得上传密钥、个人联系方式、聊天记录或未获授权的素材。

## 紧急联系
阻塞构建、可能丢失数据或无法按时提交时，在 Issue 标题加【P0】，写明影响、复现、已尝试办法、需要谁决定及最迟时间，提及 @jiangziyong3-lgtm。Codex 在运行期间发现需要本人处理的阻塞，可用已连接 Gmail 向账户本人发提醒，附 Issue 链接。无邮件权限时在当前对话提醒。请双方自行关注仓库通知，未配置全天候监控。

## 2026-12-19 项目快照

本次同步包含 8a6fb91 的关城实验、town/characters 下的守卒 Blender 源文件与 GLB、town/vendor 加载器、tools/assets 素材、tools/render 制作脚本与测试截图。当前人物效果仍未验收。旧交接文档中的“未提交”描述仅对应交接当时。

本机使用 Blender 4.2.22 Windows x64。另行安装或解压到 tools/blender-4.2.22-windows-x64/，在其他电脑运行制作脚本前请检查本机绝对路径。安装包、自动备份、日志、缓存和密钥未纳入仓库。
