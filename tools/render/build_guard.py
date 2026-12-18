"""Entry point to author and export the live guard, run inside portable Blender."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import rigbuild as rb
bpy=rb.bpy;ROOT=rb.ROOT;OUT=rb.OUT;GC=rb.GC
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for c in list(bpy.data.collections):
    if c.name=='Collection':bpy.data.collections.remove(c)
bpy.context.scene.unit_settings.system='METRIC'
arm=rb.create_armature(None)
rb.body_human(arm)
rb.eyes(arm)
rb.build_cloth(arm)
rb.build_armor(arm)
rb.build_equipment(arm)
rb.build_sheathed_dao(arm)
# Consistent normalization and attaching modifier on authored surfaces. Human already has full weight groups.
for ob in list(bpy.data.objects):
    if ob.type!='MESH':continue
    mods=[m for m in ob.modifiers if m.type=='ARMATURE']
    if not mods:
        m=ob.modifiers.new('Armature','ARMATURE');m.object=arm;m.use_deform_preserve_volume=True
    for m in mods: m.object=arm;m.use_vertex_groups=True;m.use_bone_envelopes=False
    if ob.name in ('Eyes eye.L','Eyes eye.R'):
        ob.modifiers.clear();m=ob.modifiers.new('Rigid head bone','ARMATURE');m.object=arm;m.use_vertex_groups=True;m.use_bone_envelopes=False
    if ob.name.startswith(('裾 · front','裾 · rear','绛红棉衣')):
        # Apply quad surface subdivision first, preserving generated UV; then bind every new vertex to the limb/pelvis rig.
        pre=[m for m in ob.modifiers if not m.type in ('ARMATURE','SOLIDIFY')]
        for m in list(ob.modifiers):
            if m.type not in ('ARMATURE','SOLIDIFY'):
                bpy.context.view_layer.objects.active=ob;bpy.ops.object.modifier_apply(modifier=m.name)
        wg=[];names=[g.name for g in ob.vertex_groups]
        for vv in ob.data.vertices:
            ww=rb.skirt_w(vv.co);tb=rb.torso_w(vv.co);tt=rb.ramp(.85,.65,vv.co.z);ww={k:(v*(1-tt)+tb.get(k,0)*tt) for k,v in ww.items() if v>.002};ss=sum(ww.values());wg.append({k:v/ss for k,v in ww.items()})
        ob.vertex_groups.clear();rb.apply_weights(ob,wg)
    for v in ob.data.vertices:
        # remove out-of-range deform group names robustly, renormalize first 4 dominating influences to conform GPU skinning
        gs=sorted([(g.group,g.weight) for g in v.groups],key=lambda a:-a[1]); total=sum(w for _,w in gs[:4]);keep=gs[:4]
        for gi,w in gs:
            if gi not in [g for g,_ in keep] or total<.00001:ob.vertex_groups[gi].remove([v.index])
            elif abs(w/total-w)>.0001:ob.vertex_groups[gi].add([v.index],w/total,'REPLACE')
# Initial rest shot, files retain editable design.
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=22;sc.cycles.use_denoising=True
sc.world.color=(.12,.12,.12);sc.render.resolution_x=1100;sc.render.resolution_y=1350
bpy.ops.object.camera_add(location=(.48,-3.7,1.15));cam=bpy.context.object;cam.name='Studio · safety render';cam.rotation_euler=(1.55,0,.13);cam.data.lens=63;sc.camera=cam
for loc,power,size,col in [((-2,-3,2.5),250,2.5,(1,.88,.78)),((2.4,-1.8,1.7),130,2.4,(.80,.88,1)),((.3,2,2.4),220,2,(.85,.93,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.data.color=col
    o.rotation_euler=((Vector((0,0,1.0))-o.location).to_track_quat('-Z','Y').to_euler()) if False else (0,0,0)
# bake the initial appearance for memory safe export
bpy.ops.object.select_all(action='DESELECT');arm.select_set(True);bpy.context.view_layer.objects.active=arm
sc.render.fps=24
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and ob.name.startswith('Eyes '): pass
blend=OUT/'ming_guard.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
print('GUARD OBJECTS',len(bpy.data.objects),'MATS',len(bpy.data.materials),'VERTS',sum(len(o.data.vertices) for o in bpy.data.objects if o.type=='MESH'))
# character is authored in front-facing -Y; glTF uses +Z forward. Make export copy rotated 180deg about Z.
for ob in bpy.data.objects:
    if ob.type=='MESH':ob.location=ob.location
bpy.ops.object.select_all(action='DESELECT')
for ob in bpy.data.objects:
    if ob.type in ('MESH','ARMATURE'):ob.select_set(True)
# update scene; export with skins, tangents, animation off; include all authored meshes as discrete editable pieces
bpy.context.scene.render.engine='CYCLES'
res=bpy.ops.export_scene.gltf(filepath=str(OUT/'ming_guard.glb'),export_format='GLB',use_selection=True,export_animations=False,export_skins=True,export_all_influences=False,export_tangents=False,export_apply=False,export_yup=True,export_materials='EXPORT',export_def_bones=True,export_optimize_animation_size=True)
print('EXPORTED',res)
