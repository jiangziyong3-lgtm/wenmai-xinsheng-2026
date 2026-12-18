import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');b=next(x for x in bpy.data.objects if x.type=='ARMATURE').data.bones
for k in ['upperarm01.L','upperarm02.L','lowerarm01.L','lowerarm02.L','wrist.L','upperleg01.L','upperleg02.L','lowerleg01.L','lowerleg02.L','foot.L','spine03']:
 print('AB',k,'H',tuple(round(x,3) for x in b[k].head_local),'T',tuple(round(x,3) for x in b[k].tail_local))
