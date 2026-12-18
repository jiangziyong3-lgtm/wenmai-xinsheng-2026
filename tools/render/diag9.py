import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');d=bpy.context.evaluated_depsgraph_get()
for name in ['胸甲 · dark riveted vest','裾 · front left studded panel','Eyes eye.L','旧铁钵盔 · hammered bowl','腰囊 · weathered satchel','肩甲 · pauldron .L','Body · human skin']:
 o=bpy.data.objects[name];e=o.evaluated_get(d);me=e.to_mesh();co=[e.matrix_world@v.co for v in me.vertices];BB=[(round(min(x[i] for x in co),3),round(max(x[i] for x in co),3)) for i in range(3)];orig=[o.matrix_world@v.co for v in o.data.vertices];ob=[(round(min(x[i] for x in orig),3),round(max(x[i] for x in orig),3)) for i in range(3)];print('OBJECT',name,'EVALBB',BB,'ORIGBB',ob);e.to_mesh_clear()
 if name.startswith('胸甲'):print('VGROUPS',[(g.name,g.index) for g in o.vertex_groups]);print('VV0',[(o.vertex_groups[g.group].name,round(g.weight,3)) for g in o.data.vertices[0].groups]);print('MODS',[(m.type,m.name,getattr(m,'object',None)) for m in o.modifiers])

for k in ['head','root','spine03','spine02','upperarm01.L','upperleg02.L','foot.L']:
 b=arm.pose.bones[k];print('BONE',k,'headLOC',tuple(round(v,4) for v in b.location),'basis',tuple(round(v,3) for v in b.matrix_basis.to_translation()),'quat',tuple(round(v,4) for v in b.rotation_quaternion),'ABS',tuple(round(v,3) for v in b.matrix.to_translation()),'expectedrest',tuple(round(v,3) for v in b.bone.matrix_local.to_translation()),'scale',tuple(round(v,3) for v in b.scale));
for o in bpy.data.objects:
 if o.type=='MESH':
  for m in o.modifiers:
   if m.type=='ARMATURE' and m.object!=arm:print('WRONGARMTARGET',o.name,m.name,m.object)
