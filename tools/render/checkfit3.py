import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');d=bpy.context.evaluated_depsgraph_get()
for n in ['皱褶棉裤 .L','绛红绗袖 1','皮护腕 1']:
 o=bpy.data.objects[n];co=[v.co[:] for v in o.data.vertices];pr=o.evaluated_get(d).data;cr=[v.co[:] for v in pr.vertices];print('CHECK3',n,'ORIG',[(round(min(x[i] for x in co),3),round(max(x[i] for x in co),3)) for i in range(3)],'EV',[(round(min(x[i] for x in cr),3),round(max(x[i] for x in cr),3)) for i in range(3)],'W',[(o.vertex_groups[g.group].name,round(g.weight,3)) for g in o.data.vertices[0].groups]);
