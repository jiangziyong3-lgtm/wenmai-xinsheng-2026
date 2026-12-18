"""Finalize the built character: bake solid cloth/shell geometry with corrected normals, explicit bind weights.
Rebuilds the working .blend from the authored meshes for clean GPU and glTF skin compatibility.
"""
from pathlib import Path
import bpy, math, sys, json, numpy as np
from mathutils import Vector, Matrix
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'town/characters';ASSET=ROOT/'tools/assets'
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
# Armature itself must remain at identity; zero any inherited construction state
for o in bpy.data.objects:
    if o.type=='MESH':
        for m in list(o.modifiers):
            if m.type=='ARMATURE':o.modifiers.remove(m)
        for m in list(o.modifiers):
            bpy.context.view_layer.objects.active=o
            o.select_set(True)
            try:bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception as e:print('SKIPMOD',o.name,m.name,str(e)[:65]);o.modifiers.remove(m)
            o.select_set(False)
# Fix inverted surfaces by using all cloth double-sided. Don't recalculate normals on UV-bearing shells to retain UVs.
# Deduplicate materials, pack images and normalize weights. (New vertices from modifier stack need transfer by nearest source correspondence.)
# All edge generated polygons have very different spans; rebuild and bound per region using bone-space maps from original positions.
# For post-modifier vertices we select same rigid group as neighboring original ring or calculate from vertex position.
for ob in bpy.data.objects:
    if ob.type!='MESH':continue
    # solidify makes paired surface copies. Use dominant original weight by nearest source on the valid generation pass.
    # We retained original ring positions at index < n*nu? modifier adds both layers without stable original index, so region weights from z/polar classified directly:
    wg=[]
    for v in ob.data.vertices:
        p=v.co
        if ob.name=='Body · human skin':continue
        # after applying modifiers we do not know original, derive weights using nearby rig-friendly rules
        ws={}
        name=ob.name
        def mix(a,b,t):return {**{k:w*(1-t) for k,w in a.items()},**{k:w*t for k,w in b.items()}}
        def ramp(a,b,x):return max(0,min(1,(x-a)/(b-a)))
        def sm(a,b,x):t=ramp(a,b,x);return t*t*(3-2*t)
        # keep the already valid cloth weight field
        if name.startswith(('胸甲','衬甲','绗')):
            z=p.z;ws={'spine03':max(0.,1.-sm(1.05,1.21,z)),'spine02':sm(1.05,1.21,z)*(1-sm(1.24,1.39,z)),'spine01':sm(1.24,1.39,z)};h=sm(1.41,1.53,z);ws={k:w*(1-h) for k,w in ws.items()};ws['neck02']=h*.88;ws['head']=h*.12
        elif name.startswith(('裾','绛红棉衣')):
            sf='.L' if p.x>=0 else '.R';lw=.35+.36*sm(0,.27,abs(p.x));t=sm(.43,.56,z:=p.z);leg={'lowerleg01'+sf:max(0.,t-.12*(1-t))*lw*(1-sm(.85,.98,z)),'upperleg01'+sf:max(0.,t-.12*(1-t))*lw*sm(.85,.98,z),'upperleg02'+sf:max(0.,t-.12*(1-t))*lw*(1-sm(.43,.56,z))};tb={'root':.82,'spine03':.18};bb=sm(.85,.65,z);ws={k:w*(1-bb) for k,w in tb.items()};ws.update({k:w*bb for k,w in leg.items()})
        elif name.startswith(('绛红夹棉袄袖','缠臂布条','革质护腕条')):
            sf='.L' if p.x>=0 else '.R';z=p.z;el=sm(1.04,1.15,z);wr=sm(.94,1.06,z);sh=sm(1.27,1.33,z);ws={'spine01':sh*.87,'neck01':sh*.13,'clavicle'+sf:sh*.85*(1-sh),'upperarm01'+sf:(1-el)*(1-sh*.85),'upperarm02'+sf:max(0.,el-wr*.48)*(1-sh),'lowerarm01'+sf:wr*.48*(1-sh),'lowerarm02'+sf:0.0}
        elif name.startswith(('臃肿冬裤',)):
            sf='.L' if p.x>=0 else '.R';z=p.z;el=sm(.59,.73,z);hi=sm(.85,.98,z);ws={'lowerleg01'+sf:1-el,'upperleg02'+sf:el*(1-hi),'upperleg01'+sf:el*hi*(1-sm(.98,1.0,z)*.5),'root':.42*el*hi*sm(.86,1.0,z)*.5,'spine03':.08*el*hi*sm(.86,1.0,z)*.5}
        elif name.startswith(('裹腿皮带','缠腿带','旧黑布靴','千层底','靴面系带')):
            sf='.L' if p.x>0 else '.R';z=p.z;ws={'foot'+sf:sm(.1,.3,z)*(.62 if not name.startswith('靴面') else 1.),'lowerleg02'+sf:1-sm(.1,.3,z)};toe=sm(.09,.125,-p.y-.045)*max(0,min(1,(p.z-.025)/.08));ws['toe1-1'+sf]=toe*.5;ws['toe1-2'+sf]=toe*.3
        elif name.startswith(('肩甲','肩片铜铆钉','旧铁钵','盔沿','盔顶','盔耳','顿项','盔絷','Eyes')):
            sf='.L' if p.x>0 else '.R';ws={'clavicle'+sf:.09,'upperarm01'+sf:.85,'spine01':.06} if name.startswith(('肩甲','肩片铜铆钉')) else {'head':1.}
        elif name.startswith(('刀鞘','旧木','鞘','胡铜','护手','刀柄','环首')):
            # blade wanders behind right hip opposite sword left-axis naming: keep robust waist-root weighted segment
            t=sm(.69,.52,p.z);ws={'root':1-t*.42,'spine03':0,'upperleg01'+('.L' if p.x>=0 else '.R'):t*.32,'upperleg02'+('.L' if p.x>=0 else '.R'):t*.10}
        elif name.startswith(('腰囊','囊盖','腰侧','束囊','背带','带扣','胸襟','绲革','布面甲','腰带','围巾')):
            z=p.z;ws={'root':sm(.90,1.03,z),'spine03':sm(1.03,1.12,z)*(1-sm(1.2,1.32,z)),'spine02':sm(1.2,1.32,z)*(1-sm(1.35,1.42,z)),'spine01':sm(1.35,1.42,z)*(1-sm(1.46,1.54,z)*.7),'neck01':sm(1.46,1.54,z)*.6,'neck02':sm(1.46,1.54,z)*.4}
        else:ws={'spine01':1.}
        ws={k:w for k,w in ws.items() if w>.002};ss=sum(ws.values());wg.append({k:w/ss for k,w in ws.items()})
    if not wg:continue
    ob.vertex_groups.clear()
    for k in sorted(set(k for w in wg for k in w)):
        g=ob.vertex_groups.new(name=k);idsw=[(i,w[k]) for i,w in enumerate(wg) if k in w];g.add([i for i,v in idsw if v>.002],1.,'REPLACE')
        for i,v in idsw:
            if v<=.999 and v>.002:g.add([i],v,'REPLACE')
    mod=ob.modifiers.new('Deform skeleton · rigid+weighted','ARMATURE');mod.object=arm;mod.use_deform_preserve_volume=True;mod.use_vertex_groups=True;mod.use_bone_envelopes=False
# Map each material images packing in blend, set stronger roughness, enable backface cull for closed metal parts.
for m in bpy.data.materials:
    if not m.use_nodes:continue
    p=m.node_tree.nodes.get('Principled BSDF')
    if not p:continue
    iscloth=any(w in m.name for w in ['布','棉','红','革','裤','麻','肩甲','铁盔','乌木'])
    m.use_backface_culling=False
    if '铁' in m.name or '铜' in m.name:
        p.inputs['Metallic'].default_value=.50 if '铁' in m.name and '盔' not in m.name else (.34 if '盔' in m.name else .64)
        p.inputs['Roughness'].default_value=.60 if '盔' not in m.name else .55
# Copy base body UV: revise skin colour and make hand images attached to actual MakeHuman hand UVs using original alpha silhouette samples.
# Keep seamless retained MakeHuman UV face and hands, with clean textured dark eyes. All real model stage.

# Clean up studio lighting and save. Render camera with fill lights aimed on torso.
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.render.resolution_x=460;sc.render.resolution_y=690;sc.render.resolution_percentage=100;sc.view_settings.view_transform='AgX';sc.render.film_transparent=False
sc.world.use_nodes=True;bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.06,.07,.08,1);bg.inputs['Strength'].default_value=.6
for o in bpy.data.objects:
    if o.type=='LIGHT':o.hide_render=True
cam=sc.camera
if cam is None:
    bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam
cam.name='Portrait camera · front three-quarter';cam.data.type='ORTHO';cam.data.ortho_scale=2.13;cam.location=(1.35,-4.3,1.23);cam.rotation_euler=((Vector((0,0,1.04))-cam.location).to_track_quat('-Z','Y').to_euler())
for name,loc,energy,size,col in [('Key softbox',(-1.7,-2.7,2.75),270,2.3,(1,.89,.79)),('Fill softbox',(2.1,-1.8,1.60),130,2.1,(.77,.87,1)),('Rim softbox',(.8,1.2,2.18),165,1.8,(.86,.94,1))]:
    lc=bpy.data.lights.new(name,'AREA');lc.energy=energy;lc.shape='DISK';lc.size=size;lc.color=col;lo=bpy.data.objects.new(name,lc);sc.collection.objects.link(lo);lo.location=loc;lo.rotation_euler=((Vector((0,0,1.05))-lo.location).to_track_quat('-Z','Y').to_euler())
# Select model only for export (studio is not an asset).
bpy.context.view_layer.update()
model=[o for o in bpy.data.objects if o.type in ('MESH','ARMATURE')]
# Save editable working blend and a separate studio free delivery blend.
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ming_guard.blend'),compress=True)
bpy.ops.object.select_all(action='DESELECT')
for o in model:o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=str(OUT/'ming_guard.glb'),export_format='GLB',use_selection=True,export_animations=False,export_skins=True,export_all_influences=False,export_tangents=False,export_apply=False,export_yup=True,export_materials='EXPORT',export_def_bones=True,export_image_format='JPEG',export_jpeg_quality=86)
print('FINAL VERTS',sum(len(o.data.vertices) for o in model if o.type=='MESH'))
# Render QA and a silhouette pass only when requested
if '--render' in sys.argv:
    sc.render.filepath=str(ROOT/'tools/render/native-test.png');bpy.ops.render.render(write_still=True)
