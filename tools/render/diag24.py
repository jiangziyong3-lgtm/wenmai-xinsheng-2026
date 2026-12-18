import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');
for name in ['衬甲 · quilted winter gambeson','胸甲 · dark riveted vest','Body · human skin','旧铁钵盔 · hammered bowl']:
 o=bpy.data.objects.get(name);print('M',name,'MAT',len(o.data.materials),[(m.name if m else None) for m in o.data.materials], 'polymat',set(p.material_index for p in o.data.polygons));print('  vcount',len(o.data.vertices),'bounds',tuple(round(x,2) for x in o.dimensions))
print('PRIN',[(m.name,m.diffuse_color[:],m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value[:]) for m in bpy.data.materials][:9]);print('IMAGES',[(i.name,i.filepath) for i in bpy.data.images][:8]);
for n in ['胸甲 · dark riveted vest','衬甲 · quilted winter gambeson']:
 o=bpy.data.objects[n];print('weights',[(o.vertex_groups[g.group].name,round(g.weight,2)) for g in o.data.vertices[0].groups],'V0',tuple(o.data.vertices[0].co));print('UVMINMAX',[min(d.uv[i] for d in o.data.uv_layers[0].data) for i in [0,1]],[max(d.uv[i] for d in o.data.uv_layers[0].data) for i in [0,1]])
