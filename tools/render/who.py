import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend')
for o in bpy.data.objects:
 if o.type!='MESH':continue
 V=np.array([v.co[:] for v in o.data.vertices]);
 if V[:,2].max()>1.77 and o.name not in ('旧铁钵盔 · hammered bowl',) and not any(w in o.name for w in ['盔','顶','顿','红绗袖']):print('HIGH',o.name[:30],[round(min(v.co[i] for v in o.data.vertices),2) for i in range(3)],[round(max(v.co[i] for v in o.data.vertices),2) for i in range(3)],'poly',len(o.data.polygons))
for nm in ['裾 · front left studded panel','胸甲 · dark riveted vest','旧铁钵盔 · hammered bowl']:
 o=bpy.data.objects[nm];print('RANGE',nm,[round(min(v.co[i] for v in o.data.vertices),2) for i in range(3)],[round(max(v.co[i] for v in o.data.vertices),2) for i in range(3)])
