import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend')
for n in ['绀蓝绗棉短袍 · 躯干','胸甲 · dark riveted vest','旧铁钵盔 · hammered bowl','裾 · front left studded panel','Eyes eye.L','臃肿冬裤 1','绀蓝裾 · ']:
 o=bpy.data.objects.get(n)
 if o:print(o.name,[(round(min(v.co[i] for v in o.data.vertices),2),round(max(v.co[i] for v in o.data.vertices),2)) for i in range(3)],len(o.data.vertices),len(o.data.polygons),o.data.materials[:])
# compare body UV orientation: sample face vertex with forehead eye etc. looking at generated face map
