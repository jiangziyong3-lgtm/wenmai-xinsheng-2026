import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');deps=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH' and o.name in ['肩甲 · pauldron .L','旧铁钵盔 · hammered bowl','衬甲 · quilted winter gambeson','胸甲 · dark riveted vest','Eyes eye.L','Eyes eye.R','臃肿冬裤 1','腰囊 · weathered satchel']:
  eo=o.evaluated_get(deps);print('DIM',o.name[:25],tuple(round(x,3) for x in o.dimensions),'EVAL',tuple(round(x,3) for x in eo.dimensions),'ROOTW?',len(o.vertex_groups),'MOD1',o.modifiers[0].type,'headboneGroup?',o.vertex_groups.get('head'))
print('arm_pose',arm.pose_position if hasattr(arm,'pose_position') else arm.data.pose_position);print('ArmREST',[(b.name,tuple(round(v,3) for v in b.head_local)) for b in arm.data.bones][:12]);print('NODE_GROUPDATA',arm.data.collections.keys());
for o in bpy.data.objects:
 if o.type=='MESH' and o.name.startswith('旧铁钵'):
  print('armmod',o.modifiers[:]);o.modifiers.clear();m=o.modifiers.new('FOO','ARMATURE');m.object=arm;m.use_deform_preserve_volume=False;m.use_vertex_groups=True;bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();print('RESULT',o.evaluated_get(deps).dimensions[:])

