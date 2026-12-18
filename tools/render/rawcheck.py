import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend')
o=bpy.data.objects['Body · human skin'];print('BODYRAW',len(o.data.vertices),len(o.data.polygons),len(o.data.edges),'UV',len(o.data.uv_layers),'MOD',[(m.type,m.show_viewport) for m in o.modifiers]);print('BODYFIRST',o.data.vertices[0].co[:],[p.vertices[:] for p in o.data.polygons[:2]]);print(o.data.materials[:]);print('VMODS',bpy.data.objects['胸甲 · dark riveted vest'].modifiers.keys());
