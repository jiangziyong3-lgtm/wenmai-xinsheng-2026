import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');d=bpy.context.evaluated_depsgraph_get()
for n in ['皱褶棉裤 .L','绛红绗袖 1','皮护腕 1']:
 o=bpy.data.objects[n];V=np.array([v.co[:] for v in o.evaluated_get(d).data.vertices]);print('RAW',list(np.round(V.min(0),3)),list(np.round(V.max(0),3)));e=o.evaluated_get(d);Ws=np.array([sum(g.weight for g in v.groups) for v in e.data.vertices]);print('WS',Ws.min(),Ws.max());print('Wnames',[(o.vertex_groups[g.group].name,round(g.weight,2)) for g in o.data.vertices[0].groups]);print('MOD',[(m.name,m.type,m.object.name) for m in o.modifiers]);print('BASES',[(a.name,len(a.data.polygons)) for a in bpy.data.objects if a.name=='RIG · Guard'])
