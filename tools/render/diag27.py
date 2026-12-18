import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\generated_rest.blend')
for n in ['Body · human skin','胸甲 · dark riveted vest','旧铁钵盔 · hammered bowl','肩甲 · pauldron .L']:
 o=bpy.data.objects.get(n);print('G',n,len(o.data.vertices),len(o.data.polygons),[m.name for m in o.data.materials],[m.type for m in o.modifiers])
print('ALLMISSING',[(o.name,len(o.data.vertices),len(o.data.polygons)) for o in bpy.data.objects if o.type=='MESH' and len(o.data.materials)==0][:24]);print('POLYEMPTY',[(o.name,len(o.data.vertices),len(o.data.polygons)) for o in bpy.data.objects if o.type=='MESH' and len(o.data.polygons)==0][:20])
