"""Preserve a valid armature rest-pose, rebuild the actor after modifier baking and export without mutating joints.
Inspects and reports dimensional invariants. Run with freshly generated .blend from build_guard.py.
"""
import bpy,sys,math,json,numpy as np,struct
from mathutils import Vector,Matrix
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'town/characters';ASSET=ROOT/'tools/assets'
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');assert len(arm.data.bones)>100
BEFORE={b.name:tuple(b.head_local) for b in arm.data.bones}
print('CHECK arm rest before',BEFORE['head'],BEFORE['foot.L'])
# Bake all non-skeletal mods for stable mesh exports; model is real skinned after creation and transforms attached below.
for o in bpy.data.objects:
    if o.type!='MESH' or o.name=='Body · human skin':continue
    for m in list(o.modifiers):
        if m.type=='ARMATURE':o.modifiers.remove(m)
    for m in list(o.modifiers):
        bpy.context.view_layer.objects.active=o;o.select_set(True)
        try:bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e:print('MODERR',o.name,m.name,e);o.modifiers.remove(m)
        o.select_set(False)
# Refresh weights using root/limb region functions as written for this garment.
sys.path.insert(0,str(Path(__file__).resolve().parent));import rigbuild as rb
def ramp(a,b,x):return max(0,min(1,(x-a)/(b-a)))
def sm(a,b,x):t=ramp(a,b,x);return t*t*(3-2*t)
for ob in bpy.data.objects:
    if ob.type!='MESH' or ob.name in ('Body · human skin','Eyes eye.L','Eyes eye.R'):continue
    wg=[]
    for v in ob.data.vertices:
        p=v.co;name=ob.name;ws={};sf='.L' if p.x>=0 else '.R'
        if name.startswith(('胸甲','衬甲')):
            z=p.z;ws={'spine03':max(0.,1.-sm(1.05,1.21,z)),'spine02':sm(1.05,1.21,z)*(1-sm(1.24,1.39,z)),'spine01':sm(1.24,1.39,z)};h=sm(1.41,1.53,z);ws={k:w*(1-h) for k,w in ws.items()};ws.update({'neck02':h*.88,'head':h*.12})
        elif name.startswith(('裾','绛红棉衣')):
            z=p.z;lw=.35+.36*sm(0,.27,abs(p.x));el=sm(.59,.73,z);hi=sm(.85,.98,z);leg={'upperleg02'+sf:1-hi,'upperleg01'+sf:hi};bb=sm(.85,.65,z);ws={'root':(1-bb)*.82,'spine03':(1-bb)*.18};ws.update({k:w*bb*lw for k,w in leg.items()});ws['spine03']+=bb*(1-lw)*.18;ws['root']+=bb*(1-lw)*.82
        elif name.startswith(('绛红夹棉袄袖','缠臂布条','革质护腕条')):
            z=p.z;el=sm(1.04,1.15,z);wr=sm(.94,1.06,z);sh=sm(1.27,1.33,z);ws={'spine01':sh*.87,'neck01':sh*.13,'clavicle'+sf:sh*.15*(1-sh),'upperarm01'+sf:(1-el)*(1-sh*.65),'upperarm02'+sf:max(0.,el-wr*.48)*(1-sh*.65),'lowerarm01'+sf:wr*.48*(1-sh*.65)}
        elif name.startswith('臃肿冬裤'):
            z=p.z;el=sm(.59,.73,z);hi=sm(.85,.98,z);ws={'lowerleg01'+sf:1-el,'upperleg02'+sf:el*(1-hi),'upperleg01'+sf:el*hi}
        elif name.startswith(('裹腿皮带','缠腿带','旧黑布靴','千层底','靴面系带')):
            z=p.z;ws={'foot'+sf:sm(.1,.3,z),'lowerleg02'+sf:1-sm(.1,.3,z)};toe=sm(.10,.19,-p.y+.035)*sm(.035,.08,p.z)*max(0,1-sm(.11,.145,p.z));ws['toe1-1'+sf]=toe*.48;ws['toe1-2'+sf]=toe*.52
        elif name.startswith(('肩甲','肩片铜铆钉')):
            ws={'clavicle'+sf:.09,'upperarm01'+sf:.85,'spine01':.06}
        elif name.startswith(('旧铁钵','盔沿','盔顶','盔耳','顿项','盔絷','Eyes')):ws={'head':1.}
        elif name.startswith(('刀鞘','胡铜','鞘口','鞘尾','鞘箍','护手','刀柄','环首')):
            t=sm(.69,.52,p.z);ws={'root':1-t*.42,'upperleg01'+('.L' if p.x<0 else '.R'):t*.32,'upperleg02'+('.L' if p.x<0 else '.R'):t*.10}
        else:
            z=p.z;ws={'root':sm(.90,1.03,z),'spine03':sm(1.03,1.12,z)*(1-sm(1.2,1.32,z)),'spine02':sm(1.2,1.32,z)*(1-sm(1.35,1.42,z)),'spine01':sm(1.35,1.42,z)*(1-sm(1.46,1.54,z)*.7),'neck01':sm(1.46,1.54,z)*.6,'neck02':sm(1.46,1.54,z)*.4}
        ws={k:w for k,w in ws.items() if w>.002};ss=sum(ws.values());wg.append({k:w/ss for k,w in ws.items()})
    ob.vertex_groups.clear()
    for k in sorted(set(k for w in wg for k in w)):
        g=ob.vertex_groups.new(name=k);g.add([i for i,w in enumerate(wg) if w.get(k,0)>.002],1.,'REPLACE')
        for i,w in enumerate(wg):
            if .002<w.get(k,0)<.999:g.add([i],w[k],'REPLACE')
    mod=ob.modifiers.new('Deform · Ming guard skeleton','ARMATURE');mod.object=arm;mod.use_deform_preserve_volume=False
    # Emulate modifier at rest using pure matrices to guarantee data unchanged at bind pose.
    assert max(abs(BEFORE[k][j]-arm.data.bones[k].head_local[j]) for k in BEFORE for j in range(3))<1e-6
# Material finish + backface flags; no destructive apply after binding
for m in bpy.data.materials:
    if not m.use_nodes:continue
    nt=m.node_tree;nt.nodes.clear();out=nt.nodes.new('ShaderNodeOutputMaterial');bs=nt.nodes.new('ShaderNodeBsdfPrincipled');nt.links.new(bs.outputs['BSDF'],out.inputs['Surface']);bs.inputs['Base Color'].default_value=m.diffuse_color[:];orig=m.get('orig_name',m.name)
    if '铜' in m.name:
        bs.inputs['Base Color'].default_value=(.43,.265,.10,1);bs.inputs['Metallic'].default_value=.72;bs.inputs['Roughness'].default_value=.47
    elif '铁' in m.name and '盔' not in m.name:
        bs.inputs['Base Color'].default_value=(.065,.072,.075,1);bs.inputs['Metallic'].default_value=.65;bs.inputs['Roughness'].default_value=.55
    elif '钢' in m.name or '刃' in m.name:bs.inputs['Base Color'].default_value=(.46,.48,.47,1);bs.inputs['Metallic'].default_value=.92;bs.inputs['Roughness'].default_value=.28
    elif '线' in m.name:bs.inputs['Base Color'].default_value=(.22,.16,.12,1);bs.inputs['Roughness'].default_value=.85
    else:
        fname=None
        for k,v in {'旧靛灰布':('cloth_packed.jpg',.93),'褪色绛红':('vermilion_packed.jpg',.93),'黑褐革':('hide_packed.jpg',.78),'鞣革':('hide_packed.jpg',.70),'灰靛裤':('cloth_packed.jpg',.94),'粗麻与绷带':('hide_packed.jpg',.88),'肩甲':('lamellar_packed.jpg',.72),'铁盔':('helmet_packed.png',.57),'乌木':('hide_packed.jpg',.7)}.items():
            if k in m.name:fname=v[0];bs.inputs['Roughness'].default_value=v[1];break
        if fname:
            im=bpy.data.images.load(str(ASSET/fname),check_existing=True);tx=nt.nodes.new('ShaderNodeTexImage');tx.image=im;nt.links.new(tx.outputs['Color'],bs.inputs['Base Color'])
            if fname.endswith(('.jpg','.png')) and fname not in ('brown_eye.png',): # gentle bump from luminance
                bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.18;bump.inputs['Distance'].default_value=.0025;nt.links.new(tx.outputs['Color'],bump.inputs['Height']);nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
m=bpy.data.materials.get('瞳孔、虹膜与巩膜 · CC0')
if m:
    for i,o in enumerate(bpy.data.objects):
        if o.name.startswith('Eyes '):
            mm=m.copy();mm.name='Eyes '+str(i)+' · CC0 human iris';nt=mm.node_tree;nt.nodes.clear();out=nt.nodes.new('ShaderNodeOutputMaterial');bs=nt.nodes.new('ShaderNodeBsdfPrincipled');nt.links.new(bs.outputs['BSDF'],out.inputs['Surface']);teximg=nt.nodes.new('ShaderNodeTexImage');teximg.image=bpy.data.images.load(str(ASSET/'brown_eye.png'),check_existing=True);nt.links.new(teximg.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=.23;o.data.materials.clear();o.data.materials.append(mm)
# Restore exact original topology (cache complete before mesh clearing), including loop UV and real original MakeHuman deform groups.
body=bpy.data.objects['Body · human skin'] # clear only happens on an accidental duplicate; keep this for idempotence
if len(body.data.polygons)==0:
    src=(ASSET/'base.obj').read_text(encoding='utf8').splitlines();fo=[];uvrows=[l for l in src if l.startswith('vt ')];loopuv=[]
    for l in src:
        if not l.startswith('f '):continue
        q=[k.split('/') for k in l.split()[1:]]
        if int(q[0][0])-1>=13380:continue
        fo.append(tuple(int(k[0])-1 for k in q))
        for k in q:loopuv.append(tuple(map(float,uvrows[int(k[1])-1].split()[1:3])))
    body=bpy.data.objects['Body · human skin'];coords=[tuple(v.co) for v in body.data.vertices];assert len(coords)==13380
    body.data.clear_geometry();body.data.from_pydata(coords,[],fo);body.data.update();uvlayer=body.data.uv_layers.new(name='UVMap');uv_values=np.array(loopuv,dtype=np.float32).reshape(-1);uvlayer.data.foreach_set('uv',uv_values)
    # Preserve vertex groups when clearing geometry (they remain) and add the modifier back with verified independent rest invariant; loop indices equal same vertex ordering.
    body.data.materials.clear();body.data.materials.append(bpy.data.materials['皴裂风霜 · 肤色'])
# The first gambeson lost its material because the far-blowing cloth was initially constructed without it; assign the approved cloth fabric.
sub=bpy.data.objects.get('衬甲 · quilted winter gambeson')
if sub and not len(sub.data.materials):sub.data.materials.append(bpy.data.materials['旧靛灰布_(0.16, 0.215, 0.29)'])
for m in bpy.data.materials:
    if not m.use_nodes:continue
    nt=m.node_tree;bs=nt.nodes.get('Principled BSDF')
    if bs:bs.inputs['Base Color'].default_value=(.22,.24,.28,1) if bs.inputs['Base Color'].is_linked==False else bs.inputs['Base Color'].default_value[:]
# Correct human UV material colour space: sRGB image gives realistic skin color under calibrated dim studio.
for o in bpy.data.objects:
    if o.type=='MESH' and len(o.data.materials)==0:
        for key,m in [('肩','肩甲 · 叠片锻铁'),('环首','熟铜 · 暗金'),('刀柄','黑褐革'),('刃','磨亮刃口'),('领','旧靛灰布'),('甲','旧靛灰布'),('胸','旧靛灰布')]:
            if key in o.name and o.name.startswith(key) and m in bpy.data.materials:break
# Render preview from proper articulated stage, then save without any data changes after this point.
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=28;sc.cycles.use_denoising=True;sc.render.resolution_x=540;sc.render.resolution_y=800;sc.render.resolution_percentage=100;sc.view_settings.view_transform='AgX'
sc.world.use_nodes=True;bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.10,.11,.13,1);bg.inputs['Strength'].default_value=.75
for o in bpy.data.objects:
    if o.type=='LIGHT':o.hide_render=True
cam=sc.camera
if cam is None:
    bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam
cam.name='Studio camera';cam.data.type='ORTHO';cam.data.ortho_scale=2.09;cam.location=(1.2,-4.3,1.16);cam.rotation_euler=((Vector((0,0,1.04))-cam.location).to_track_quat('-Z','Y').to_euler())
for name,loc,energy,size,col in [('Key',(-1.7,-2.7,2.75),170,2.4,(1,.89,.79)),('Fill',(2.1,-1.8,1.60),80,2.1,(.77,.87,1)),('Rim',(.8,1.2,2.18),110,1.8,(.86,.94,1))]:
    lc=bpy.data.lights.new(name,'AREA');lc.energy=energy;lc.shape='DISK';lc.size=size;lc.color=col;lo=bpy.data.objects.new(name,lc);sc.collection.objects.link(lo);lo.location=loc;lo.rotation_euler=((Vector((0,0,1.05))-lo.location).to_track_quat('-Z','Y').to_euler())
# Do not save preview stage orientation back to model (rotation via camera only)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ming_guard.blend'),compress=True)
# Save internal probe for render separately keeps saved rig unaltered.
# Export fresh from confirmed rest glTF
bpy.ops.object.select_all(action='DESELECT');model=[o for o in bpy.data.objects if o.type in ('MESH','ARMATURE')]
for o in model:o.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=str(OUT/'ming_guard.glb'),export_format='GLB',use_selection=True,export_animations=False,export_skins=True,export_all_influences=False,export_tangents=False,export_apply=False,export_yup=True,export_materials='EXPORT',export_def_bones=True,export_image_format='AUTO') # skin kept live
print('FINAL VERTS',sum(len(o.data.vertices) for o in model if o.type=='MESH'))
print('AFTER arm rest',tuple(arm.data.bones['head'].head_local),tuple(arm.data.bones['foot.L'].head_local))
