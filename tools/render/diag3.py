import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');o=bpy.data.objects['Body · human skin'];print('DATA',list(o.data.items()),list(o.items()))
print('ROOT',arm.data.bones['root'].matrix_local, 'roll?')
print('VNAMES',[(g.name,g.index) for g in o.vertex_groups if any(x in g.name for x in ['root','spine','leg','foot','arm'])])
print('HEADLOC',arm.pose.bones['head'].matrix_basis,arm.pose.bones['head'].rotation_mode)
for b in arm.pose.bones:
 if (b.location.length>1e-5 or abs(b.rotation_quaternion.w-1)>1e-5 or abs(b.rotation_euler.x)>1e-5 or b.scale!=b.scale.__class__((1,1,1))):print('BADPOSE',b.name,b.location[:],b.rotation_quaternion[:],b.scale[:])
# test modifier off, reenable
deps=bpy.context.evaluated_depsgraph_get();o.modifiers[0].show_viewport=False;bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(deps);print('NOARM',tuple(round(max(v.co[i] for v in e.data.vertices),3) for i in range(3)));o.modifiers[0].show_viewport=True;bpy.context.view_layer.update();deps=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(deps);print('WITHARM',tuple(round(max(v.co[i] for v in e.data.vertices),3) for i in range(3)))
