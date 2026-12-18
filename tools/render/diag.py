import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');deps=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH' and o.name.startswith(('Body','Eyes','胸甲','裾 · front left','衬甲','绛红夹棉袄袖','肩甲','旧铁钵')):
    eo=o.evaluated_get(deps);me=eo.to_mesh();co=[eo.matrix_world@v.co for v in me.vertices];print('RESTBOUND',o.name,tuple(round(min(q[i] for q in co),4) for i in range(3)),tuple(round(max(q[i] for q in co),4) for i in range(3)), 'M',o.matrix_world[:]);eo.to_mesh_clear()
