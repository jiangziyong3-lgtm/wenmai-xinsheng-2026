import bpy
from pathlib import Path
s=Path(r'D:\03_工程项目\261218比赛\tools\assets\base.obj').read_text(encoding='utf8').splitlines();print('ORDER',[(i,l[:30]) for i,l in enumerate(s) if l.startswith(('f ','v '))][-4:]);
