import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
for o in bpy.data.objects:
 if o.type=='MESH' and any(x in o.name for x in ['绗袖','皮护腕','皱褶棉裤','Eyes eye']):
  print('I',o.name,[(round(min(v.co[i] for v in o.data.vertices),2),round(max(v.co[i] for v in o.data.vertices),2)) for i in range(3)],[(m.name if m else None) for m in o.data.materials], 'MOD',[(m.type,m.object.name if m.object else None) for m in o.modifiers]);m=o.data.materials[0];print(' NODES',[(n.type,n.name) for n in m.node_tree.nodes] if m else None);print('  UV',[(min(d.uv[k] for d in o.data.uv_layers[0].data),max(d.uv[k] for d in o.data.uv_layers[0].data)) for k in [0,1]])
