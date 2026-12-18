import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');d=bpy.context.evaluated_depsgraph_get();a=next(x for x in bpy.data.objects if x.type=='ARMATURE')
for o in bpy.data.objects:
 if o.type!='MESH':continue
 V=np.array([v.co[:] for v in o.evaluated_get(d).data.vertices]);lo=V.min(0);hi=V.max(0)
 if lo[2]<-.01 or hi[2]>1.95 or abs(lo[0])>.55 or abs(hi[0])>.55 or abs(lo[1])>.52 or abs(hi[1])>.52:print('OUT',o.name[:34],[round(x,2) for x in lo],[round(x,2) for x in hi],'groups',[(g.name) for g in o.vertex_groups][:7])
