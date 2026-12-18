import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');d=bpy.context.evaluated_depsgraph_get();out=[]
for o in bpy.data.objects:
 if o.type!='MESH':continue
 V=np.array([v.co[:] for v in o.data.vertices]);lo=V.min(0);hi=V.max(0)
 if lo[2]<-.02 or hi[2]>1.96 or abs(lo[0])>.56 or abs(hi[0])>.56 or abs(lo[1])>.46 or abs(hi[1])>.46:out.append((o.name[:33],[round(x,2) for x in lo],[round(x,2) for x in hi]))
print('OUTCOUNT',len(out));print('NONRIVET',[a for a in out if '铆钉' not in a[0]][:40]);print('RESTPARTS',[(o.name,[(round(min(v.co[i] for v in o.data.vertices),2),round(max(v.co[i] for v in o.data.vertices),2)) for i in range(3)]) for o in bpy.data.objects if o.type=='MESH' and o.name.startswith(('胸甲','袖','臃肿','盔沿','肩甲'))][:20])
