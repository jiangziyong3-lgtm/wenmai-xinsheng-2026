import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\town\characters\ming_guard.blend');o=bpy.data.objects['胸甲 · dark riveted vest'];o.modifiers[0].show_viewport=False
d=bpy.context.evaluated_depsgraph_get();print('BAD',[(i,tuple(round(x,3) for x in o.evaluated_get(d).data.vertices[i].co), tuple(round(x,3) for x in o.data.vertices[i].co),(o.data.vertices[i].index)) for i in [0,360,720,1,361,721]]);print('MODINPUT',[(n.name,n.type) for n in o.modifiers]);
# test disable arm only
