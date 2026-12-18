import bpy
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.glb');d=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH':
  co=[o.matrix_world@Vector(v) for v in o.bound_box];mn=[min(v[i] for v in co) for i in range(3)];mx=[max(v[i] for v in co) for i in range(3)]
  if mx[0]>1 or mn[0]<-1 or mx[2]>2.1 or mn[2]<-.15 or mx[1]-mn[1]>.85:print('OUT','NAME',o.name[:30],'SIZE',[round(mx[i]-mn[i],3) for i in range(3)],'MIN',[round(x,2) for x in mn],'MAT',[m.name for m in o.data.materials][:1]); 
print('SCENE');print('FACES body',len(bpy.data.objects['Body · human skin'].data.polygons));print('POSE',[(p.name,tuple(p.location),tuple(p.rotation_quaternion)) for a in bpy.data.objects if a.type=='ARMATURE' for p in a.pose.bones if p.location.length>.001][:12]);print('ARMworld',[(a.name,a.matrix_world.translation[:]) for a in bpy.data.objects if a.type=='ARMATURE']);
