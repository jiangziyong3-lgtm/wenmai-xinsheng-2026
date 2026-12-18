import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');o=bpy.data.objects['胸甲 · dark riveted vest'];d=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(d);print('BBOX',list(o.dimensions),list(e.dimensions));print('PICK',[(i,tuple(round(x,3) for x in o.data.vertices[i].co),tuple(round(x,3) for x in e.data.vertices[i].co)) for i in range(3,len(o.data.vertices),177)]);print('MATWS',e.matrix_world[:], 'PARENT',o.parent)
# determine camera matrices
print('CAM',bpy.context.scene.camera.matrix_world, bpy.context.scene.camera.location[:]);print('MESH_VIS',[(k,getattr(bpy.data.objects['胸甲 · dark riveted vest'],k,None)) for k in ['visible_camera','visible_shadow','hide_render','is_holdout','show_in_front']]);print('RENDER',bpy.context.scene.render.engine, bpy.context.scene.frame_current)
print('MODRENDER',[(m.name,m.type,getattr(m,'show_render',None)) for m in o.modifiers]);
for o2 in bpy.data.objects:
 if o2.type=='MESH' and any(m.type=='ARMATURE' for m in o2.modifiers) and o2.name.startswith(('旧铁钵','裾','胸甲','Eyes','Body')):pass
