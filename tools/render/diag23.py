import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');print('ACTION',arm.animation_data);print('PZERO',[(p.name,tuple(p.matrix_basis.to_translation())) for p in arm.pose.bones if p.matrix_basis.to_translation().length>.0001][:30]);print('RB',[(b.name,tuple(round(x,3) for x in b.head_local),tuple(round(x,3) for x in b.tail_local)) for b in arm.data.bones if b.name in ['root','spine01','spine02','spine03','neck01','neck02','head']]);
for o in bpy.data.objects:
 if o.type=='MESH':
  for m in o.modifiers:
   if m.type=='ARMATURE' and (m.object!=arm or not m.use_vertex_groups or m.use_bone_envelopes): print('MODWEIRD',o.name,m.type,m.object,m.use_vertex_groups,m.use_bone_envelopes)
