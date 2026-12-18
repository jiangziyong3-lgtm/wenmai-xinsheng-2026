"""Preview an editable mesh as its static geometry without any skinning; no transform changes."""
import bpy, sys
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=args[0] if args else 'all'
root=r'D:\03_工程项目\261218比赛'
if mode=='onlybody':
 bpy.ops.wm.open_mainfile(filepath=root+r'\tools\render\pristine.blend');o=bpy.data.objects['Body · human skin'];o.modifiers.clear();print('BODY_BOUND',[(round(min(v.co[i] for v in o.data.vertices),3),round(max(v.co[i] for v in o.data.vertices),3)) for i in range(3)],'POLY',len(o.data.polygons));sys.exit()
# inspect original authored mesh data by turn off deformation modifiers (actual static cloth geometry)
bpy.ops.wm.open_mainfile(filepath=root+r'\town\characters\ming_guard.blend')
for o in bpy.data.objects:
 if o.type=='MESH':
  bad=any(v.normal.length<.2 for v in o.data.vertices)
  for m in o.modifiers:m.show_render=False
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=20;sc.render.resolution_x=660;sc.render.resolution_y=920
sc.render.filepath=root+r'\tools\render\static-now.png';bpy.ops.render.render(write_still=True)
