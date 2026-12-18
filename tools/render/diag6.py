import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');deps=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH' and o.name.startswith(('胸甲 · dark','Eyes eye.L','肩甲 · pauldron .L')):
  print('BEFORE',o.name[:22],list(o.dimensions),'pose',arm.pose.bones['root'].matrix_basis, 'linked bone col',arm.data.collections.keys())
  o.modifiers.clear();m=o.modifiers.new('test','ARMATURE');m.object=arm;bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();print('AFTER',list(o.evaluated_get(deps).dimensions))
