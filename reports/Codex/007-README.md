# 007 · 关城交互原型
基线 ca75319。直接打开 town/index.html。WASD 或方向键走，Shift 跑，E 互动或退出，Esc 暂停。西北买卖、北街吃面、西南接信、东街集合。战斗走到水井按 E，再走到受袭墙段按 E。父页可接收 finishEvent。
本次新增 town/index.html、town/town.js、town/check.py。Node 语法检查及 Edge 无头加速冒烟通过，复测需 Python Playwright 和 Edge，运行 python town/check.py。时间跳转由测试注入。未做半小时真人平衡测试、地图联调。程序绘制占位，未定稿；建筑暂不可进入，行为与碰撞为简化版，守城循环、战后内容仍需丰富。
