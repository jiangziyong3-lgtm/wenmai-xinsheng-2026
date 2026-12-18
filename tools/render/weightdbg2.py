import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');d=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH' and any(x in o.name for x in ['绛红绗袖','皮护腕','皱褶棉裤']):
  print('G',o.name,'BB',[(round(min(v.co[i] for v in o.data.vertices),2),round(max(v.co[i] for v in o.data.vertices),2)) for i in range(3)],'GR',[(g.name,g.index) for g in o.vertex_groups],'w0',[(o.vertex_groups[g.group].name,round(g.weight,2)) for g in o.data.vertices[0].groups]);e=o.evaluated_get(d);print('EVAL',[(round(x,2) for x in e.dimensions)])
