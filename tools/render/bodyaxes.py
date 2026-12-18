import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');o=bpy.data.objects['Body · human skin'];V=np.array([v.co[:] for v in o.data.vertices]);print('BODY axes',V.min(0),V.max(0));
for y in [.04,.08,.12,.16,.2,.25]:
 m=(V[:,2]>1.4)&(V[:,1]>y-.02)&(V[:,1]<y+.02);print('SLICE',y,V[m].min(0).round(3),V[m].max(0).round(3));
print('top',V[V[:,2]>1.67].min(0),V[V[:,2]>1.67].max(0));print('MATERIAL');m=o.data.materials[0];print([(n.name,n.type,list(n.image.size) if n.type=='TEX_IMAGE' and n.image else None) for n in m.node_tree.nodes]);
