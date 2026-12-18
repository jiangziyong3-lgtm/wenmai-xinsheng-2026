import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');d=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
 if o.type=='MESH' and o.name.startswith(('胸甲','旧铁钵','裾 · front left')):
  eo=o.evaluated_get(d);A=np.array([v.co[:] for v in o.data.vertices]);B=np.array([v.co[:] for v in eo.data.vertices]);print('REST_EVAL',o.name,len(A),len(B),A.mean(0),B.mean(0),'MAXDELTA',abs(B[:len(A)]-A).max());print('GROUPS',[(g.name,g.index) for g in o.vertex_groups]);print('FIRST_WEIGHTS',[(o.vertex_groups[g.group].name,round(g.weight,1)) for g in o.data.vertices[0].groups])
print('arm',[(b.name,tuple(round(v,3) for v in b.head)) for b in bpy.data.objects['RIG · Guard'].data.bones if b.name in ['head','root','spine01','spine02','spine03','neck02']])
