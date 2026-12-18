import bpy
from mathutils import Matrix
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');o=bpy.data.objects['胸甲 · dark riveted vest']
print('MOD',[(m.name,m.type) for m in o.modifiers]);print('PRE',[(o.vertex_groups[g.group].name,round(g.weight,2)) for g in o.data.vertices[180].groups]);

# isolate preserve volume effect
bpy.context.view_layer.objects.active=arm;bpy.ops.object.mode_set(mode='EDIT');
for e in arm.data.edit_bones:e.use_connect=False
bpy.ops.object.mode_set(mode='OBJECT');m=o.modifiers.new('test','ARMATURE');m.object=arm;m.use_deform_preserve_volume=False;d=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(d);print('DQA',tuple(e.data.vertices[180].co),'raw',tuple(o.data.vertices[180].co))
for b in arm.data.bones:print('BONE',b.name,'REST',tuple(round(x,3) for x in b.head_local),'CONATTACH',b.use_connect,'inheritscale',b.inherit_scale)

