# 009 · 第三人称 3D 关城
基线 be76cc0。town/index.html 离线打开，需 WebGL。鼠标按住拖动转向，左右方向键转身，WASD 移动，Shift 跑，E 互动，I 行囊，Esc 暂停。入口与 finishEvent 保持不变。
town/scene.js 使用原创程序几何搭建楼阁、门窗、城墙、人物和装备，town/town.js 依镜头方向移动，track-3/README.md 已同步。渲染库 Three.js 0.160.0 来自 npm three，MIT 许可随 vendor/LICENSE。无外部模型。preview.jpg 为 Edge 实机截图。
验证：Node 语法、Edge 无头测试 town/check.py、鼠标转向、移动、20人对话邻点、交易、加速时钟、守城与结算。模型为低多边形原型，室内未开放，碰撞为平面足迹与跟随镜头避障，非实测复原。未做全时长或目标机性能验收。
