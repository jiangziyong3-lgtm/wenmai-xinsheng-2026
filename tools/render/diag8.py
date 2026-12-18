import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');d=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH' and o.name.startswith(('Body · human','Eyes eye','肩甲 · pauldron .L','裆','胸甲 · dark','旧铁钵')):pass
print('tot',len([o for o in bpy.data.objects if o.type=='MESH']));o=bpy.data.objects['胸甲 · dark riveted vest'];print('VERTCOUNT',len(o.data.vertices),o.evaluated_get(d).dimensions[:],len(o.vertex_groups));print('DATA',[(o.name,o.data.dimensions[:]) for o in bpy.data.objects if o.type=='MESH' and o.name.startswith(('Body','Eyes','胸甲','肩甲 · pauldron .L','臃肿冬裤 1'))])
