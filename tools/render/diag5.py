import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');print('arm scene',[(x.name,x.type) for x in bpy.context.scene.objects if x.type=='ARMATURE'])
a=arm.data;print('mat',arm.matrix_basis); print('R actual',arm.pose.bones['head'].matrix,arm.data.bones['head'].matrix_local)
for n in ['old','new']:
 o=bpy.data.objects['Body · human skin'];o.modifiers[0].name=n
print('HEAD_DEFORM',arm.data.bones['head'].use_deform,arm.data.bones['root'].use_deform,arm.data.bones['head'].hide)
o=bpy.data.objects['旧铁钵盔 · hammered bowl'];print('HELM',[(m.name,tuple(round(x,2) for x in m.matrix_world.translation)) for m in o.modifiers if m.type=='ARMATURE']);print([(g.name,g.index) for g in o.vertex_groups]);vg=o.vertex_groups['head'];print('vgroups',vg.name)
# test in one session deleting then new
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');o=bpy.data.objects['Body · human skin'];o.modifiers[0].object=None;o.modifiers.clear();m=o.modifiers.new('test','ARMATURE');m.object=arm;m.use_vertex_groups=True;m.use_bone_envelopes=False;bpy.context.view_layer.update();d=bpy.context.evaluated_depsgraph_get();print('new',o.evaluated_get(d).dimensions[:],o.matrix_world.translation[:]);print('envelope',o.vertex_groups['head'].name,arm.pose.bones['head'].matrix.to_translation(),arm.data.bones['head'].matrix_local.to_translation())
