import bpy, numpy as np
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\pristine.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');o=bpy.data.objects['盔沿 · rolled iron lip'];print('M0',o.name,o.data.materials[0].name,o.data.vertices[0].co[:]);
# remove modifier for armature and evaluate rest
for m in list(o.modifiers):
 if m.type=='ARMATURE':o.modifiers.remove(m)
d=bpy.context.evaluated_depsgraph_get();print('mods0',[(m.type,m.name) for m in o.modifiers]);e=o.evaluated_get(d);print('E0',len(e.data.vertices),np.array([v.co[:] for v in e.data.vertices]).min(0),np.array([v.co[:] for v in e.data.vertices]).max(0));
o.modifiers.clear();bpy.context.view_layer.update();d=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(d);print('E_nosolid',len(e.data.vertices),np.array([v.co[:] for v in e.data.vertices]).min(0));
bpy.ops.object.modifier_add(type='SOLIDIFY');print('NEW',[(m.type,m.name) for m in o.modifiers]);o=o;o.modifiers[0].thickness=.009;o.modifiers[0].offset=-1;d=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(d);print('NEWEVAL',len(e.data.vertices),np.array([v.co[:] for v in e.data.vertices]).min(0),np.array([v.co[:] for v in e.data.vertices]).max(0));
