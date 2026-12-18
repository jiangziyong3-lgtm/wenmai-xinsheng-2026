# 《山河纪 · 居庸七日》换 AI 交接 README

2026-12-18 ｜ 文脉新生 · 游戏赛道三「大明风骨」｜ 项目负责人要求暂停当前美术方案，交给新 AI 接手。

**第一件事：看下方的目标原图和当前模型对照。用户只认可守卒的写实全身三视图，不认可现有游戏人物。现有三维模型、街景、地图均未通过美术验收。** 先保护本地未提交文件。不要凭旧报告、已推送状态或自动测试宣布成品合格。

## 1. 在哪里接手

| 项目 | 位置 |
|---|---|
| Windows 工作目录 | `D:\03_工程项目\261218比赛` |
| 私有仓库 | [jiangziyong3-lgtm/wenmai-xinsheng-2026](https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026) |
| 工作分支 | [codex](https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026/tree/codex)，勿假定 main 是最新版 |
| 最后已推送的游戏代码 | [cd37b53](https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026/commit/cd37b53d052c3e4a54a3fd862b321ab866c94850)，仅作恢复基线 |
| 双方交流 | [Issue #1](https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026/issues/1)，队友 @ChisaTocris，仓库所有者 @jiangziyong3-lgtm |
| 玩法、时钟与接口 | [track-3/README.md](track-3/README.md) |
| 试玩 | [town/index.html](town/index.html)，本地浏览器打开，需 WebGL。GitHub 网页只显示源码 |
| 模型检查 | [town/model.html](town/model.html) 可旋转、缩放、切换站走跑；[guard.glb](town/guard.glb) 可导入 Blender |

原分工为队友 Claude 主控全国地图、五千年时间轴、事件包入口、结算与整合；本侧负责 town/。接手后先在 #1 核对队友现状和目录边界。未验证对方已实现或已联调。项目根 README 是协作约定，曾经的赛道一与二维方案均已取消。

### 本机与 GitHub 不同，尤其注意

本机还有一轮被否决的角色和地形试验，**没有推到 codex**。只有 GitHub 的接手者无法取得这些本机改动。请先运行下面的只读检查，再决定保留哪些逻辑。

~~~powershell
git status --short --branch
git log -1 --oneline
git diff --stat
git ls-files --others --exclude-standard
~~~

- 本机已改：town/frontier.js、guard.js、index.html、preview.jpg、scene.js、talk.jpg、town.js。
- 本机未跟踪：town/arch.js、costumes.js、lineup.jpg、map.jpg、platform.jpg、radar.js、roster.js、valley.js。
- 截止交接，未删除这些文件、未强推、未清空工作区。换电脑前可在原电脑新建专门的备份分支并只提交上述项目路径，或单独传输 town/。仅导出 git diff 会漏掉全部未跟踪文件。不要把聊天、密钥、微信目录、.env 或 .codex-model-router 放进仓库。
- 只想查看干净基线时，可在项目外新目录运行 `git clone --branch codex https://github.com/jiangziyong3-lgtm/wenmai-xinsheng-2026.git`，在新副本执行 `git switch --detach cd37b53`。不要在原目录 reset --hard 或 clean。

## 2. 用户认可的唯一人物标杆

**目标是下图的具体人物、体型、衣料和装备。** 原图左为正面，中间为侧面，右为背面。成年中国明军守卒，疲惫、风霜、旧铁盔、活动护颈、分层肩甲、暗红围巾、布面甲、交叉背带、左胯佩刀、腰包、绑腿、布靴。战时边关，克制、粗粝。避免玩偶、夸张盔甲、艳丽滤镜和旅游街景。

![认可的设定原图，非实机](docs/guard-reference.png)

如果只收到了这份 Markdown，可在仓库根目录从已提交的 guard-map.js 还原同一张 PNG。它是原始三视图贴图，不是模型截图。

~~~powershell
$src = Get-Content -Raw -LiteralPath town/guard-map.js
if ($src -match 'base64,([A-Za-z0-9+/=]+)') {
  [IO.File]::WriteAllBytes((Join-Path (Get-Location) 'guard-reference.png'), [Convert]::FromBase64String($Matches[1]))
}
~~~

**以下仅供排错，用户没有认可。** [当前网格三视渲染](town/turn.jpg) · [街景](town/preview.jpg) · [交谈](town/talk.jpg) · [本机 20 人排查图](town/lineup.jpg) · [本机地图](town/map.jpg) · [本机云台](town/platform.jpg)。如从远端打开，后三张不在该版本，街景与交谈也可能是较早截图。

用户要能绕看、走跑、跟随、交谈、上城的真实三维角色。不要用静态肖像、立绘、广告片或生成图冒充实际模型。可以先做全身及动作参考，再照参考建模。所有角色都要有辨识度，年龄、性别、身材、职业、动作各异，不能换头复制。房屋、地面、山体、战场同样需要精细建模。

## 3. 为什么现有版本不合格

- guard.js 以截面环和参考图投影生成盔甲及身体，分件旋转。侧面纹理拉伸、衣甲接缝、手腕比例、动作僵硬仍明显。guard.glb 是导出快照，约 1.77 米，33 个网格、Idle/Walk/Run 三段节点动画。**游戏没有直接加载它，替换 GLB 不会改变游戏人物。**
- 本机 roster.js 借同一守卒结构套入 20 个不同服装槽，靠参数改变体型。仍有面部投影错位、头型和服装不匹配、不同人的轮廓雷同。不要继续把调随机数当作解决方案。
- arch.js、radar.js、valley.js 是未验收地形实验。小地图虚线画成矩形，和山脊不符，文字有重叠。外围街巷和山体为估算，部分墙体、道具、地形边界缺碰撞，远处可穿越。城墙总长没有按测绘线验证。战斗仍是独立小场景，部分事件靠计时结算，缺少完整攻防动作。不要宣称 1:1。
- 现有测试调用内部函数、移动到测试坐标并快进，并非实走完整地图或真人玩满三十分钟。尚未验证最终演示设备帧率、全地图寻路和与队友的最终打包。

## 4. 建议新 AI 的第一轮交付

1. 保留游戏逻辑和入口，在独立分支重做一个守卒。用真实人体拓扑与可变形骨骼，独立建模盔、肩片、颈甲、围巾、靴、腰带、刀鞘。裁片有厚度，处理腋下、手腕、膝盖和胯部，检查转头和蹲身。使用可编辑源文件、完整 UV 与材质贴图，保留源工程。
2. 做真实 GLB 加载路径与骨骼动画，避免离线 file:// 跨域问题。把同一模型放进游戏，用正、侧、背、三分之四和正常跟随机位截图，再录一段转身、走跑、停步、提桶。逐项与目标图对照，角色得到认可后再批量制作。
3. 分别制作守军、老卒、铁匠、面摊妇人、老妇、学徒等。检验眼睑与眼球、手指、衣物穿插、脚底打滑、身高差。做远近细节分级和材质复用，避免集显掉帧。
4. 对照真实平面图重做关沟。关城以南北古道串联，西金柜山、东翠屏山、河道弧顶向东，城内建筑集中于河西。结合门洞、水门、云台、山墙、墩台、补给点组织可行走路线。沿路要有人事和任务，不能只放大坐标。
5. 比赛紧时，先证明一个角色、一段真实街区、一个军令转场、一轮汲水灌城可连续玩。每轮留下真实截图、测试、未完成项、素材出处和独立 reports/<接手方>/NNN-README.md。推送前核对远端更新，在 #1 同步给队友。

## 5. 不能丢的玩法与史实

全国地图与上下五千年时间轴是入口，比赛只做一个事件包。玩家是 1449 年居庸关普通守卒。WASD 移动、Shift 跑、拖动镜头、E 交互、I 行囊、Esc 暂停；本机 M 打开区域地图。所有可接近人物可交谈，生活可自由安排，军令与历史结局不随玩家改变。

| 游戏时间 | 内容 |
|---|---|
| 0–15 分钟 | 关城生活，吃饭、买卖、兵器铺、打铁、送信送药、帮老妇修桶 |
| 15–17 分钟 | 固定军令，打断交易、同袍集合，迟到不锁死 |
| 17–24 分钟 | 跟队汲水灌城、结冰御敌，七日压缩演绎 |
| 24–30 分钟 | 回城找故人、查看个人经历与史书对照、结算 |

同源 iframe 加载 town/index.html。事件时钟只由 town 推进，父页监听 `{type:'finishEvent',summary:{contacts,pours,saves}}`，校验 origin 和 source。不要让地图端再走一只时钟。

- [《明史》卷160 罗通传](https://zh.wikisource.org/wiki/明史_(維基文庫點校本)/卷160) 记载也先别部攻关、严寒灌城、七日后敌退追击。普通士兵、街坊、交易、对话和五段墙属于演绎。
- [北京市文物局资料 · 李德仲《居庸关长城的特点及其修复》](https://wwj.beijing.gov.cn/bjww/resource/cms/article/bjww_362762/10861804/2020090816551232929.pdf#page=99) 有平面图和分段数据，四段合计 4167.5 米，不能当作 1449 年精确测绘。另见 [史料边界](town/HISTORY.md) 和 [素材来源](town/SOURCES.md)。
- 现场手册第 11、14、16、18、20、21 页。核心体验 10–30 分钟，12 月 19 日 10:00 中期核验、23:00 截止，现场讲玩 5 分钟，另备 4 分钟版。保留 AI 提示词、来源与人工修改记录。提交前复核现场更新。
- [游戏代码说明和原始提示词](reports/Codex/011-README.md)。MakeHuman 提取的头手、Three.js 许可及生成素材需要保留出处。官方手册、队友原压缩包在本机微信收到的文件里，不属于仓库。

## 6. 启动与验证

~~~powershell
node --check town/scene.js
node --check town/guard.js
python town/check.py
~~~

运行游戏不依赖 Python。自动测试需要 Python Playwright 和本机 Edge。游戏是普通 HTML 和经典 JS，Three.js 已在 town/vendor/。优先看 town/index.html 脚本顺序。town.js 控制任务、输入、事件时钟；people.js 为 NPC 对话；scene.js 为镜头、场景与逐帧更新；guard.js、rig.js、humans.js 是建模和动作；frontier.js 为环境。大体积 base64 文件只作资源，不要全文塞进模型上下文。

外部文本服务经本人指定为 znbcode 的 deepseek-v4.1-flash-1214，已验证文本调用。其生成的小地图和云台代码做过本地调整。原机器的调度参数为 -Force deepseek -Znb1214，仅适用原机。密钥不随文档传递，不复制任何凭据或聊天记录。请由账户本人在新环境配置，建议轮换曾经在聊天中粘贴过的密钥。
