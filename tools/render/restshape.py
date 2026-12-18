import bpy,numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend');d=bpy.context.evaluated_depsgraph_get();D=bpy.context.evaluated_depsgraph_get()
for name in ['Body · human skin','Eyes eye.L','旧铁钵盔 · hammered bowl','盔沿 · rolled iron lip','胸甲 · dark riveted vest','肩甲 · pauldron .L']:
 o=bpy.data.objects[name];v=[o.matrix_world@Vector(c) for c in o.bound_box];print('SRC',name,len(o.data.vertices),[(round(min(x[i] for x in v),3),round(max(x[i] for x in v),3)) for i in range(3)], 'MODS',[(m.name,m.type) for m in o.modifiers]);print('  vis',o.hide_render,o.hide_viewport,o.visible_get())
print('OTHER NONMODEL',[(o.name,o.type) for o in bpy.data.objects if o.type not in ['MESH','ARMATURE','CAMERA','LIGHT']]);print('LIGHTS',[(o.name,o.type) for o in bpy.data.objects if o.type=='LIGHT'])
