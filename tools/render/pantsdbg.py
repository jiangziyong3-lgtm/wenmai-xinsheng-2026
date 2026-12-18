import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend')
for o in bpy.data.objects:
 if o.type=='MESH' and o.name.startswith('臃肿冬裤'):
  print('PANTS',o.name,'BB',[(round(min(v.co[i] for v in o.data.vertices),2),round(max(v.co[i] for v in o.data.vertices),2)) for i in range(3)],'GROUPS',[(g.name,g.index) for g in o.vertex_groups[:8]],'w',[(o.vertex_groups[g.group].name,round(g.weight,2)) for g in o.data.vertices[50].groups])
