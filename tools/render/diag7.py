import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');deps=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type!='MESH':continue
 for m in o.modifiers:
  if m.type=='ARMATURE':m.object=None;m.object=arm
bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();bad=[]
for o in bpy.data.objects:
 if o.type!='MESH':continue
 eo=o.evaluated_get(deps);vs=eo.bound_box;mn=[min(v[i] for v in vs) for i in range(3)];mx=[max(v[i] for v in vs) for i in range(3)];
 if mn[2]<-.05 or mx[2]>1.97 or max(abs(mn[0]),abs(mx[0]))>.54 or max(abs(mn[1]),abs(mx[1]))>.46:bad.append((o.name,[round(x,2) for x in mn],[round(x,2) for x in mx]))
print('BAD',len(bad),bad[:25]);print('BODY',[(round(x,2) for x in bpy.data.objects['Body · human skin'].evaluated_get(deps).dimensions)])
bpy.ops.wm.save_as_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\fixed_probe.blend')
