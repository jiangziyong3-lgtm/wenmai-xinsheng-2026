import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');print([m.name for m in bpy.data.materials]);print([(o.name,[m.name if m else None for m in o.data.materials]) for o in list(bpy.data.objects)[:12]]);print('counts',len(bpy.data.objects),[(o.name,len(o.data.polygons)) for o in bpy.data.objects if o.type=='MESH'][:12])
