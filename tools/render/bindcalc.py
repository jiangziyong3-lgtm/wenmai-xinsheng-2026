import bpy,numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');a=next(o for o in bpy.data.objects if o.type=='ARMATURE');print('RESTL',a.matrix_world@a.data.bones['root'].matrix_local);b=a.data.bones['root'];print('head',b.head_local,'tail',b.tail_local,'axis',b.matrix_local.to_3x3());print('M4inv',(a.matrix_world@b.matrix_local).inverted());print('Head-only inv',np.linalg.inv(np.array([[1,0,0,b.head_local.x],[0,1,0,b.head_local.y],[0,0,1,b.head_local.z],[0,0,0,1]])));print('Other meshes arm origin',a.location[:])

