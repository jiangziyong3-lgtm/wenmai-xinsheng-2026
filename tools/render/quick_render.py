import bpy
bpy.ops.wm.open_mainfile(filepath=r'D:\03_工程项目\261218比赛\tools\render\fixed_probe.blend')
from mathutils import Vector
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=8;sc.render.resolution_x=460;sc.render.resolution_y=690;sc.render.resolution_percentage=100
cam=bpy.data.objects.get('Studio · safety render');cam.location=(.42,-3.8,1.11);cam.rotation_euler=((Vector((0,0,1.04))-cam.location).to_track_quat('-Z','Y').to_euler());cam.data.lens=53;sc.camera=cam
for o in bpy.data.objects:
 if o.type=='LIGHT':o.rotation_euler=((Vector((0,0,1.05))-o.location).to_track_quat('-Z','Y').to_euler())
sc.render.filepath=r'D:\03_工程项目\261218比赛\tools\render\blender-probe.png';bpy.ops.render.render(write_still=True)
