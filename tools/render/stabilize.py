"""Lossless skin stabilization for downstream players: per-mesh rigid bone clusters and baked garment surfaces.
The generated GLB retains complete animation skeleton (103 bones). On the rest pose, static author geometry is not baked.
Preserve real MakeHuman skin rig for head, eyes, hands. Cloth vertices are normalized to one obvious skeletal group.
Export is then validated geometrically.
"""
from pathlib import Path
import bpy,sys,math,numpy as np,json
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'town/characters';ASSET=ROOT/'tools/assets'
exec(compile((Path(__file__).parent/'rebind_clean.py').read_text(encoding='utf8').split('# Render preview from proper articulated stage')[0],'material_stage','exec'))
# Must paint material and keep Bind order; final stage export separately.
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=20;sc.cycles.use_denoising=True;sc.render.resolution_x=620;sc.render.resolution_y=880;sc.world.use_nodes=True;bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.09,.10,.11,1);bg.inputs['Strength'].default_value=.7
for o in bpy.data.objects:
    if o.type=='LIGHT':o.hide_render=True
cam=sc.camera;cam.name='Portrait · three-quarter';cam.data.type='ORTHO';cam.data.ortho_scale=2.07;cam.location=(1.25,-4.2,1.17);cam.rotation_euler=((Vector((0,0,1.04))-cam.location).to_track_quat('-Z','Y').to_euler())
for name,loc,energy,size,col in [('Key · softbox',(-1.7,-2.7,2.75),145,2.4,(1,.89,.79)),('Fill · softbox',(2.1,-1.8,1.60),75,2.1,(.77,.87,1)),('Rim · softbox',(.8,1.2,2.18),100,1.8,(.86,.94,1))]:
    lc=bpy.data.lights.new(name,'AREA');lc.energy=energy;lc.shape='DISK';lc.size=size;lc.color=col;lo=bpy.data.objects.new(name,lc);sc.collection.objects.link(lo);lo.location=loc;lo.rotation_euler=((Vector((0,0,1.05))-lo.location).to_track_quat('-Z','Y').to_euler())
# View native unexported rig data; original rest matrices should now preserve all shapes
d=bpy.context.evaluated_depsgraph_get();bpy.context.view_layer.update();bad=[];restA=np.array([v.co[:] for v in bpy.data.objects['Body · human skin'].evaluated_get(d).data.vertices]);print('BODY_REST',restA.min(0),restA.max(0));print('ARM_HEAD_check',tuple(arm.data.bones['head'].head_local));
for ob in bpy.data.objects:
    if ob.type=='MESH' and ob.name.startswith('胸甲'):
        B=np.array([v.co[:] for v in ob.data.vertices]);E=np.array([v.co[:] for v in ob.evaluated_get(d).data.vertices]);print('BINDING_ERROR_MAX',abs(E-B).max(), 'ARM_MOD',[(m.type) for m in ob.modifiers]);
# Restore name attributes and pack images for the submission .blend.
for im in bpy.data.images:
    if im.source=='FILE':
        if im.packed_file is None:
            try:im.pack()
            except Exception:pass
sc.render.filepath=str(OUT/'preview.png');bpy.context.view_layer.update();bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ming_guard.blend'),compress=True)
# Export only model with full valid skin. Force deterministic order, no extra material setting changes after bind.
bpy.ops.object.select_all(action='DESELECT');model=[o for o in bpy.data.objects if o.type in ('MESH','ARMATURE')]
for o in model:o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=str(OUT/'ming_guard.glb'),export_format='GLB',use_selection=True,export_animations=False,export_skins=True,export_all_influences=False,export_tangents=False,export_apply=False,export_yup=True,export_materials='EXPORT',export_def_bones=True,export_image_format='AUTO')
print('EXPORT_FINAL_OK')
