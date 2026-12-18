# 寒关行 · 第三人称 3D 可动试玩 01

打开本目录的 index.html **须通过 HTTP 静态文件服务**，不能直接双击（浏览器限制 ES module + 3D 资源同源加载）。推荐 Edge / Chrome + 台式或游戏本显卡；首次下载松树贴图可能需要几秒。

## 现在能玩什么
- 真正的第三人称角色：披甲 Mixamo 守卫，背面跟随相机、WASD 行走、Shift 奔跑、Space 挥剑，独立动画状态机。
- 可走、可绕看的雪谷：Poly Haven CC0 真实照片扫描海岸岩壁、岩石与幼苗冷杉（1K）。雪、霜与疏林共同构成寒谷，雪粒子与地面凸起为程序生成。该环境是**写意场景**，不声称测量复原 1449 年居庸关。
- 这份是**可动基线**，当前还不是成片，也不是合格的古建历史场景：缺少关楼、街市、对白 NPC、主线任务；美术密度、比例、灯光仍待下一轮改善。请把它当作能继续工作的真人机动基底，而非成品。

## 复现试玩
在仓库根目录执行：
```powershell
python -m http.server 18891 --bind 127.0.0.1 --directory edge/snow
```
然后在浏览器打开 `http://127.0.0.1:18891/index.html`。如端口被占用，换一个未被系统保留的本地端口即可。

## 来源与授权
- 引擎基础：SimonDev [Quick_3D_RPG](https://github.com/simondevyoutube/Quick_3D_RPG)，MIT。原始许可见 LICENSE-Quick3DRPG.txt。使用其第三人称相机、角色状态机、实体碰撞基础；仅在雪谷入口接入鼠标操控，未提交原版的战斗与怪物玩法。
- 原生依赖：Three.js r118.1 core / FBXLoader / GLTFLoader（MIT）；zlib.js inflate（MIT）。依赖局部化，无需 CDN。
- 守卫模型及动画为原引擎引用的 Mixamo 素材；本仓库没有独立证明其许可扩张至其他用途。发布到外部平台前应复核。
- 雪谷扫描物件的名称、作者和逐项直链见 [ASSET-SOURCES.json](ASSET-SOURCES.json) 与 Poly Haven [CC0 政策](https://polyhaven.com/license)（CC0 1.0）。冷杉、岩石等不是历史文物；异国岩壁仅为可动场景的临时真扫描基底。
- 角色与地形均可动只是基线验收，不代表审美验收。
