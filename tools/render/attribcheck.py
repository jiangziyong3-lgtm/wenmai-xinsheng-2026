import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');o=bpy.data.objects['Body · human skin'];print('PCOUNT',len(o.data.polygons));
for a in o.data.attributes:
 print('ATTR',a.name,a.domain,a.data_type,len(a.data),a.data[0].value[:] if hasattr(a.data[0],'value') and a.data_type in ('FLOAT_VECTOR','FLOAT_COLOR') else (a.data[0].vector[:] if a.data_type=='FLOAT_VECTOR' else ''));
for n in ['胸甲 · dark riveted vest','裾 · front left studded panel','札甲 · 护颈叠片 0','旧铁钵盔 · hammered bowl']:
 o=bpy.data.objects.get(n);print('MM',n,[m.name if m else None for m in o.data.materials],[(p.material_index) for p in o.data.polygons[:1]],'colors',[(a.name,a.domain,a.data_type) for a in o.data.color_attributes],'legacy',o.data.materials[:]);
