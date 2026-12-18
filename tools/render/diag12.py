import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');print('ARM_MAT',arm.matrix_world[:]);print('BONES',[(b.name,tuple(round(x,3) for x in b.matrix_local.to_translation())) for b in arm.data.bones if 'spine' in b.name or b.name in ['root','head']]);o=bpy.data.objects['胸甲 · dark riveted vest'];print('GROUPNAMES',[(g.name,g.index) for g in o.vertex_groups]);d=bpy.context.evaluated_depsgraph_get();print('ANIMS',arm.animation_data);print('BLENDMETHOD',o.display_type,arm.display_type)
for m in arm.modifiers:print('MOD arm',m.name,m.type)
for n in ['root','spine01','spine02','spine03']:
 b=arm.data.bones[n];print('MAT',n,"head",tuple(b.head_local),'tail',tuple(b.tail_local),'MATRIXLOC',str(b.matrix_local).replace('\n',' '))
