import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');ev=arm.evaluated_get(bpy.context.evaluated_depsgraph_get());print('W',ev.matrix_world[:]);
for n in ['root','spine03','spine02']:
 b=ev.pose.bones[n];print('DP',n,'MAT',b.matrix.translation[:],'rest',b.bone.matrix_local.translation[:]);print('ORIGMAT',arm.pose.bones[n].matrix[:])
for b in arm.pose.bones:
 m=b.matrix.copy();r=b.bone.matrix_local;diff=(m.translation-r.translation).length
 if diff>.001:print('DRIFT',b.name,round(diff,3),'BASIS_T',tuple(round(x,3) for x in b.matrix_basis.translation),'BASIS_rot',tuple(round(x,3) for x in b.matrix_basis.to_euler()))
