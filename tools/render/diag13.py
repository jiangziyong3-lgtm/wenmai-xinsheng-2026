import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
for m in arm.data.bones['spine03'].parent_recursive:print('CHAIN',m.name)
for name in ['root','spine01','spine02','spine03','neck01','neck02','neck03','head','pelvis.L']:
 b=arm.data.bones[name];print('CH',name,b.parent.name if b.parent else None)
# simple test transfer
import mathutils
bl=bpy.data.objects['Body · human skin'];print('BLM',bl.type,bl.modifiers[0].object,bl.modifiers[0].name);mb=bl.data;print('body firstweight',[(bl.vertex_groups[g.group].name,g.weight) for g in mb.vertices[12950].groups]);print('TESTBS',arm.type, arm.library, arm.data.override_library)
# object level matrix and pose channels
for n in ['root','spine03']:
 for prop in ['location','rotation_euler','rotation_quaternion','scale','rotation_mode']:
  print('PROP',n,prop,getattr(arm.pose.bones[n],prop))
