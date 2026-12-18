import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');d=bpy.context.evaluated_depsgraph_get()
for n in ['Body · human skin','胸甲 · dark riveted vest','旧铁钵盔 · hammered bowl','肩甲 · pauldron .L','腰囊 · weathered satchel','衬甲 · quilted winter gambeson','绀蓝绗棉短袍 · 躯干']:
 o=bpy.data.objects.get(n)
 if o:print('TARGET',n,'POLYS',len(o.data.polygons),'VERT',len(o.data.vertices),'MATS',[m.name if m else None for m in o.data.materials], 'BBOX',[(round(min(v.co[i] for v in o.data.vertices),3),round(max(v.co[i] for v in o.data.vertices),3)) for i in range(3)])
print('ARM',[(a.name,len(a.data.bones),[(b.name,tuple(round(x,3) for x in b.head_local)) for b in a.data.bones if b.name in ['root','head']]) for a in bpy.data.objects if a.type=='ARMATURE']);print('MATSUM',[(m.name,m.users,m.use_nodes) for m in bpy.data.materials][:20]);print('ANIM',[(o.name,o.animation_data) for o in bpy.data.objects if o.type=='ARMATURE'])
