import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');o=bpy.data.objects['盔沿 · rolled iron lip'];print('NORM',max(v.normal.length for v in o.data.vertices),min(v.normal.length for v in o.data.vertices));print('POLY',[(tuple(round(x,2) for x in p.normal),round(p.area,6)) for p in list(o.data.polygons)[:3]]);print('SOLID',[(m.name,m.thickness,m.offset,m.use_even_offset) for m in o.modifiers]);print('UV',max(len(u.vertex_indices) for u in []) if False else len(o.data.uv_layers[0].data));
for f in ['use_even_offset','use_quality_normals','use_rim','use_rim_only']:
 print(f,getattr(o.modifiers[0],f));
