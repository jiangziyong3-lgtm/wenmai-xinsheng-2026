import bpy
from mathutils import Matrix,Vector
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');o=bpy.data.objects['胸甲 · dark riveted vest'];b=arm.pose.bones['spine03'];vi=180;v=o.data.vertices[vi];print('DATA',tuple(v.co),'EVAL',tuple(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices[vi].co));p=v.co;expected=b.matrix@b.bone.matrix_local.inverted()@p;print('EXPECT',expected[:]);print('F',tuple(v.co));print('stretch',arm.pose.bones['spine03'].ik_stretch,arm.data.pose_position)
# replace modifiers order test
mod=o.modifiers[-1];o.modifiers.remove(mod);print('noskin',tuple(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices[vi].co));m=o.modifiers.new('test','ARMATURE');m.object=arm;m.use_deform_preserve_volume=True;print('newvol',tuple(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices[vi].co));m.use_deform_preserve_volume=False;print('newplain',tuple(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices[vi].co));print('use_mult',m.use_multi_modifier)
# actual original vertex coordinate and weights still
print([(o.vertex_groups[g.group].name,g.weight) for g in o.data.vertices[vi].groups])
