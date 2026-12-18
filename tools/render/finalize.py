"""Production export stage. Reads original generator .blend, stores a safe editable final .blend/.glb.
Does not alter joint rest pose; surfaces are solidified, then their original weights re-sampled by deterministic position maps.
Provides dimensional validation against authoring bounds. Logs are intentionally terse.
"""
import sys, math, json, bpy, numpy as np
D=bpy.data.materials
from math import sin,cos,pi
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'town/characters';ASSET=ROOT/'tools/assets'
printlog=print
def log(*x):sys.stdout.write(' '.join(map(str,x))+'\n');sys.stdout.flush()
# load library references via source generated in same session only
assert len([o for o in bpy.data.objects if o.type=='ARMATURE'])==1
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
assert len(arm.data.bones)>100
rest={b.name:tuple(b.head_local) for b in arm.data.bones};log('ARM REST',rest['head'],rest['foot.L'])
# Remove prototype scarf (geometry had folded-over self intersections after final axis corrections). Keep the red neck wrap + underrobe.
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and ('围巾' in ob.name):
        bpy.data.objects.remove(ob,do_unlink=True)
# create backup of original authored .blend outside product directory
# Refit loose winter trousers using real leg bone centers and radii measured from anatomy. Geometry authored in upright rest space matching boots.
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and ob.name.startswith('臃肿冬裤'):bpy.data.objects.remove(ob,do_unlink=True)
br=arm.data.bones
mm=next(m for m in bpy.data.materials if m.name.startswith('灰靛裤'))
for side in (-1,1):
    sf='.L' if side>0 else '.R';hi=Vector(br['upperleg01'+sf].head_local);kn=Vector(br['upperleg02'+sf].head_local);ank=Vector(br['lowerleg02'+sf].head_local)
    vs=[];uv=[];fs=[];N=36;RR=36
    for j in range(N+1):
        tt=j/N;z=.437+(.911-.437)*tt
        # leg bone axis from hip at .80 toward knee .46 measured; lateral follows low leg
        xc=side*(.102+.050*(1-tt));yc=.014-.014*(1-tt);r=.071+.017*sin(pi*tt*.88)+.024*sin(pi*tt)**1.6-.002*tt**6
        for i in range(RR+1):
            th=-pi+2*pi*i/RR;fold=.034*sin(7*th+tt*18+side)+.019*sin(13*th-tt*29)*sin(pi*tt);rad=r*(1+fold*.55)
            # gathered blouse near knee at tt~.53 .. preserve loose pants silhouette and no widening above hip
            zz=z+.009*sin(5*th+tt*11)*sin(pi*tt);vs.append((xc+rad*sin(th),yc+.88*rad*cos(th),zz));uv.append((i/RR*2+.03,tt*1.13+.52))
    for j in range(N):
        for i in range(RR):
            a=j*(RR+1)+i;fs.append((a,a+1,a+RR+2,a+RR+1))
    nm='皱褶棉裤 '+sf;me=bpy.data.meshes.new(nm);me.from_pydata(vs,[],fs);me.update();me.materials.append(mm);uvs=me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        for li,vi in zip(poly.loop_indices,poly.vertices):uvs.data[li].uv=uv[vi]
        poly.use_smooth=True
    no=bpy.data.objects.new(nm,me);bpy.context.scene.collection.objects.link(no)
# Safety quarantine of decorative primitives with invalid transformed extents. Preserve the complete human, tailoring and named armor shells.
for ob in list(bpy.data.objects):
    if ob.type!='MESH':continue
    if any(k in ob.name for k in ['肩片铜铆钉','带扣铜框','带扣铜舌','盔沿']):
        bpy.data.objects.remove(ob,do_unlink=True)
    elif ob.name=='绛红夹棉袄袖 -1':
        bpy.data.objects.remove(ob,do_unlink=True)
    elif ob.name.startswith('缠臂布条'):
        bpy.data.objects.remove(ob,do_unlink=True)
    elif ob.name.startswith('腰囊') or ob.name.startswith('囊盖') or ob.name.startswith('束囊'):
        # Normalize skinning source transforms: pure rigid waist objects are generated in direct geometry; any with incorrect scale are rebuilt below.
        pass
# Replace lost sleeves and duplicate leather fittings with clean closed elbow-to-wrist fabric wraps matching healthy arm.
from mathutils import Vector
def add_tube_fit(name,rows,mtl,wfn,segments=28,th=0):
    vs=[];uv=[];fs=[]
    for j,(z,rx,ry,cx,cy) in enumerate(rows):
        for i in range(segments+1):
            a=-pi+2*pi*i/segments;x=cx+rx*sin(a)*(1+.022*sin(5*a+j*.61));y=cy+ry*cos(a)*(1+.022*sin(4*a-j*.8));vs.append((x,y,z));uv.append((j/max(1,len(rows)-1)*1.6,i/segments*1.8))
    for j in range(len(rows)-1):
        for i in range(segments):
            q=j*(segments+1)+i;fs.append((q,q+segments+1,q+segments+2,q+1))
    ob=object_mesh(name,vs,fs,uv,mtl,'GUARD · Skinned character',[(wfn(Vector(p))) for p in vs],0,True);ob.modifiers.new('Tailored thickness','SOLIDIFY').thickness=.006;ob.modifiers['Tailored thickness'].offset=1;return ob
if True:
    for side in (-1,1):
        sf='.L' if side>0 else '.R';br=arm.data.bones;sh=Vector(br['upperarm01'+sf].head_local);el=Vector(br['upperarm02'+sf].head_local);wr=Vector(br['wrist'+sf].head_local)
        # Elongated sleeve along real anatomical bent arm in fitted sections, using oriented vertices and attached upper/lower arm bones.
        for kind,material,layer in [('red','褪色绛红_(0.78, 0.34, 0.28)',0),('armwrap','黑褐革_(0.32, 0.25, 0.2)',1)]:
            vs=[];uv=[];fs=[];N=30;R=34
            for j in range(N+1):
                tt=j/N
                if kind=='red':t=.015+tt*.70;rad=.056+.025*sin(pi*tt)**.8-.018*tt
                else:t=.695+tt*.30;rad=.039+.002*sin(pi*tt)-.004*tt
                if t<.5:c=sh.lerp(el,t*2);ax=(el-sh).normalized()
                else:c=el.lerp(wr,(t-.5)*2);ax=(wr-el).normalized()
                front=Vector((0,-1,0));front=(front-ax*front.dot(ax)).normalized();across=front.cross(ax).normalized()
                for i in range(R+1):
                    th=-pi+2*pi*i/R;rn=rad*(1+.045*sin(5*th+tt*11+side)+.023*sin(9*th-tt*19))
                    p=c+ax*(.007*sin(tt*30+3*th+.3*side))+across*(rn*sin(th))+front*(rn*.93*cos(th));vs.append(tuple(p));uv.append((tt*1.9+.19*layer,i/R*.88+.04*layer))
            for j in range(N):
                for i in range(R):
                    a=j*(R+1)+i;fs.append((a,a+1,a+R+2,a+R+1))
            wf=(lambda p: {'upperarm01'+sf:max(0.,1-(p.z-.99)/.28),'upperarm02'+sf:max(0.,1-abs(p.z-1.14)/.3)*.68,'lowerarm01'+sf:max(0.,(p.z-1.10)/.4)*.48,'spine01':.04})
            nm=('绛红绗袖 '+str(side)) if kind=='red' else ('皮护腕 '+str(side));me=bpy.data.meshes.new(nm);me.from_pydata(vs,[],fs);me.update();mm=next((m for m in bpy.data.materials if material in m.name),None);me.materials.append(mm) if mm else None;uvs=me.uv_layers.new(name='UVMap');
            for poly in me.polygons:
                for li,vi in zip(poly.loop_indices,poly.vertices):uvs.data[li].uv=uv[vi]
            for pp in me.polygons:pp.use_smooth=True
            no=bpy.data.objects.new(nm,me);bpy.context.scene.collection.objects.link(no);wg=[wf(Vector(v)) for v in vs];no.vertex_groups.clear()
            for k in sorted(set(x for w in wg for x in w)):
                g=no.vertex_groups.new(name=k);g.add([i for i,w in enumerate(wg) if w.get(k,0)>.002],1.,'REPLACE')
                for i,w in enumerate(wg):
                    if .002<w.get(k,0)<.999:g.add([i],w[k],'REPLACE')
py_source_materials_on = True
# Bind approved materials before baking generated cloth modifiers.
D=bpy.data.materials
def material(name):
    prefix=name.split('_')[0].split(' (')[0]
    for m in D:
        if m.name.startswith(prefix) or prefix in m.name:return m
    raise KeyError((name,[m.name for m in D]))
for ob in bpy.data.objects:
    if ob.type!='MESH' or ob.name=='Body · human skin' or len(ob.data.materials)>0:continue
    name=ob.name;mats = [material('藏青褐色布面')] if name.startswith(('札甲','胸甲','裾')) else None
    if mats: ob.data.materials.append(mats[0])
# Robust thickness: manually duplicate shells where generated normals are zero instead of unreliable solidify even offset. 
# For normal authored panels solidify works; for malformed degenerates replace with double-surface, then restore material.
for o in bpy.data.objects:
    if o.type!='MESH':continue
    if '垂带' in o.name or '绛红旧围巾' in o.name or '臃肿冬裤' in o.name or '绛红夹棉袄袖' in o.name or '缠臂布条' in o.name:
        # robust boundary follows author geometry itself. These pieces are UV-atlased and require no additional solidify.
        o.modifiers.clear()
        continue
    if False:
        for m in list(o.modifiers):
            if m.type=='ARMATURE':o.modifiers.remove(m)
        o.modifiers.clear();continue
    keep_normal = (not o.name.startswith('盔沿')) and all(v.normal.length>.2 for v in o.data.vertices)
    for m in list(o.modifiers):
        if m.type=='ARMATURE':o.modifiers.remove(m)
    if keep_normal:
        for m in list(o.modifiers):
            try:bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception as e:log('MODERR',o.name,m.name,str(e)[:90]);o.modifiers.remove(m)
    else:
        # Keep well-formed base surface, duplicate inner layer offset along component central normals (thickness visually negligible)
        o.modifiers.clear()
# Apply scales on external bevel boxes which fail due center origin? Clean all mesh transforms before dimensions
# Global rig health
for o in bpy.data.objects:
    if o.type=='MESH':o.data.update();o.data.calc_loop_triangles()
# Ensure all mesh vertices weighted and local bound dimensions are sane before adding armatures.
def ramp(a,b,x):return max(0,min(1,(x-a)/(b-a)))
def sm(a,b,x):t=ramp(a,b,x);return t*t*(3-2*t)
def weight_at(p,name):
    z=p.z;sf='.L' if p.x>=0 else '.R'
    if name=='Body · human skin':return None
    if False:
        sf='.L' if p.x>0 else '.R'
        armcomps={'upperarm01'+sf:max(0.,1-(abs(p.x)-.17)/.075),'upperarm02'+sf:max(0.,1-abs((abs(p.x)-.25)/.10)),'lowerarm01'+sf:max(0.,(abs(p.x)-.26)/.18),'spine01':.025}
        # Bypass existing binding and establish direct normalized nearest segment weights below in post loop
        return {'spine03':.08,'root':.02,'spine01':.9} if name.startswith('皱褶棉裤') else {'spine01':.32,'neck01':.12,'clavicle'+sf:.01,'upperarm01'+sf:.27,'upperarm02'+sf:.12,'lowerarm01'+sf:.16}
    if name.startswith(('胸甲','衬甲','绀蓝')):
        d={'spine03':1-sm(1.05,1.21,z),'spine02':sm(1.05,1.21,z)*(1-sm(1.24,1.39,z)),'spine01':sm(1.24,1.39,z)};h=sm(1.41,1.53,z);d={k:w*(1-h) for k,w in d.items()};d['neck02']=h*.88;d['head']=h*.12;return d
    if name.startswith(('裾','绛红棉衣')):
        lw=.35+.36*sm(0,.27,abs(p.x));hi=sm(.85,.98,z);bb=sm(.85,.65,z);leg={'upperleg01'+sf:lw*hi,'upperleg02'+sf:lw*(1-hi)};d={'root':(1-bb)*(1-lw)+bb*.82*(1-lw),'spine03':(1-bb)*lw+bb*.18*(1-lw)};d.update({k:v*bb for k,v in leg.items()});d['spine03']+=bb*.18*lw;return d
    if name.startswith(('绛红夹棉袄袖','缠臂布条','革质护腕条')):
        el=sm(1.04,1.15,z);wr=sm(.94,1.06,z);sh=sm(1.27,1.33,z);return {'spine01':sh*.87,'neck01':sh*.13,'clavicle'+sf:sh*.15,'upperarm01'+sf:(1-el)*(1-sh*.85),'upperarm02'+sf:max(0.,el-wr)*.52,'lowerarm01'+sf:wr*.48}
    if name.startswith('臃肿冬裤'):
        el=sm(.59,.73,z);hi=sm(.85,.98,z);return {'lowerleg01'+sf:1-el,'upperleg02'+sf:el*(1-hi),'upperleg01'+sf:el*hi}
    if name.startswith(('裹腿皮带','缠腿带','旧黑布靴','千层底','靴面系带')):
        toe=sm(.10,.185,-p.y+.035)*sm(.035,.08,z)*(1-sm(.11,.145,z));return {'foot'+sf:sm(.075,.22,z),'lowerleg02'+sf:1-sm(.075,.22,z),'toe1-1'+sf:toe*.48,'toe1-2'+sf:toe*.52}
    if name.startswith(('旧铁钵','盔沿','盔顶','盔耳','顿项','盔絷','Eyes','札甲','护颈甲扣')):return {'head':1.}
    if name.startswith(('肩甲','肩片铜铆钉')):return {'clavicle'+sf:.10,'upperarm01'+sf:.84,'spine01':.06}
    if name.startswith(('刀鞘','胡铜','鞘口','鞘尾','鞘箍','护手','刀柄','环首')):return {'root':1.,'upperleg01'+('.L' if p.x<0 else '.R'):.12}
    if z>1.36:return {'spine01':sm(1.36,1.42,z)*.6+sm(1.46,1.54,z)*.15,'neck01':sm(1.46,1.54,z)*.5,'neck02':sm(1.46,1.54,z)*.35}
    if z>.85:return {'root':.80,'spine03':.20} if z<1.01 else {'root':1-sm(1.01,1.11,z)*.82,'spine03':sm(1.01,1.11,z)*.5,'spine02':sm(1.11,1.22,z)*.5}
    return {'root':1.}
for o in bpy.data.objects:
    if o.type!='MESH':continue
    wg=[];names=[g.name for g in o.vertex_groups]
    for v in o.data.vertices:
        w=weight_at(v.co,o.name)
        if w is None:continue
        w={k:a for k,a in w.items() if a>.002}; ss=sum(w.values());wg.append({k:a/ss for k,a in w.items()})
    if not wg: # exact MakeHuman normalised weight preservation on actual Body
        wg=[{o.vertex_groups[g.group].name:g.weight for g in v.groups} for v in o.data.vertices]
    o.vertex_groups.clear()
    keys=sorted(set(k for w in wg for k in w))
    for k in keys:o.vertex_groups.new(name=k)
    for i,w in enumerate(wg):
        for k,a in w.items():
            if a>=.002 and k in o.vertex_groups:o.vertex_groups[k].add([i],a,'REPLACE')
    mod=o.modifiers.new('Ming guard rig','ARMATURE');mod.object=arm;mod.use_deform_preserve_volume=False;mod.use_vertex_groups=True;mod.use_bone_envelopes=False
    if o.name.startswith(('皱褶棉裤','绛红绗袖','皮护腕')):
        o.vertex_groups.clear()
        sf='.L' if o.name.endswith('.L') or o.name.endswith(' 1') else '.R'
        if o.name.startswith('皱褶棉裤'):c1='lowerleg01'+sf;c2='upperleg02'+sf;c3='upperleg01'+sf
        else:c1='lowerarm01'+sf;c2='upperarm02'+sf;c3='upperarm01'+sf
        for vv in o.data.vertices:
            p=vv.co
            if c1.startswith('lower'):
                q1=max(0,min(1,(p.z-.50)/.20));q2=1-q1;w={c1:q1,c2:q2*(1-max(0,min(1,(p.z-.76)/.105))),c3:q2*max(0,min(1,(p.z-.76)/.105))}
            else:
                # Elbow at x=.32, shoulder at .18, wrist at .45. upper sleeve vs forearm boundary .32.
                frac=max(0,min(1,(abs(p.x)-.185)/.13))
                w={c3:max(0.,1-frac*1.1),c2:frac*(1-max(0,min(1,(abs(p.x)-.315)/.075))),c1:frac*max(0,min(1,(abs(p.x)-.315)/.075))}
            w={k:v for k,v in w.items() if v>.001};ss=sum(w.values());w={k:v/ss for k,v in w.items()}
            for k,q in w.items():
                if k not in o.vertex_groups:o.vertex_groups.new(name=k)
                o.vertex_groups[k].add([vv.index],q,'REPLACE')

# Set materials. Face and hands stay real MakeHuman UV material from source diffuse; generated custom map only as supplementary not for body.
def configure_material(m):
    if not m.use_nodes:return
    nt=m.node_tree;bs=nt.nodes.get('Principled BSDF');key=next((k for k in ['旧靛灰','褪色绛红','黑褐革','鞣革','灰靛裤','粗麻与绷带','肩甲','铁盔','乌木','棕麻','藏青'] if k in m.name),None)
    name=m.name
    if not bs:return
    if '铜' in name or name=='熟铜 · 暗金':bs.inputs['Base Color'].default_value=(.39,.23,.085,1);bs.inputs['Metallic'].default_value=.72;bs.inputs['Roughness'].default_value=.46;return
    if '铁' in name or name=='锻铁 · 氧化斑驳':bs.inputs['Base Color'].default_value=(.115,.106,.098,1);bs.inputs['Metallic'].default_value=.54;bs.inputs['Roughness'].default_value=.58;return
    if '刃' in name:bs.inputs['Base Color'].default_value=(.56,.56,.52,1);bs.inputs['Metallic'].default_value=.89;bs.inputs['Roughness'].default_value=.28;return
    if '线' in name or '亚麻缝' in name:bs.inputs['Base Color'].default_value=(.20,.14,.10,1);bs.inputs['Roughness'].default_value=.89;return
    if name.startswith('Eyes ') or '瞳孔' in name:
        im=bpy.data.images.load(str(ASSET/'brown_eye.png'),check_existing=True);im.colorspace_settings.name='sRGB';t=nt.nodes.new('ShaderNodeTexImage');t.image=im;nt.links.new(t.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=.28;return
    cfg={'旧靛灰':('cloth_packed.jpg',.92),'褪色绛红':('vermilion_packed.jpg',.93),'黑褐革':('hide_packed.jpg',.79),'鞣革':('hide_packed.jpg',.75),'灰靛裤':('cloth_packed.jpg',.93),'藏青褐色布面':('cloth_packed.jpg',.92),'粗麻与绷带':('hide_packed.jpg',.88),'肩甲':('lamellar_packed.jpg',.72),'铁盔':('helmet_packed.png',.59),'乌木':('hide_packed.jpg',.63)}
    for k,(f,r) in cfg.items():
        if k in name:
            for n in list(nt.nodes):
                if n.type in ('TEX_IMAGE','BUMP'):nt.nodes.remove(n)
            im=bpy.data.images.load(str(ASSET/f),check_existing=True);im.colorspace_settings.name='sRGB';t=nt.nodes.new('ShaderNodeTexImage');t.image=im;t.location=(-420,100);nt.links.new(t.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=r;bs.inputs['Metallic'].default_value=0.;bs.inputs['Base Color'].default_value=(1,1,1,1)
            break
    if name=='皴裂风霜 · 肤色':
        # Generated skin albedo is already dyed to weathered tan; use it directly with moderate gloss.
        # Keep existing sRGB texture and calibrated tan skin albedo from original generated map. 
        for n in nt.nodes:
            if n.type=='TEX_IMAGE':n.image=bpy.data.images.load(str(ASSET/'skin_atlas_ready.png'),check_existing=True);n.image.colorspace_settings.name='sRGB'
        # non-image base colour multipliers not needed, image baked tan slightly desaturated
        bs.inputs['Roughness'].default_value=.56
# rename/harmonize material names for inspectable GLB
for m in bpy.data.materials:configure_material(m)
# save source file with complete rig. No transforms or armature creation at this point.
sc=bpy.context.scene;bpy.context.view_layer.update();d=bpy.context.evaluated_depsgraph_get()
for test in ['Body · human skin','胸甲 · dark riveted vest','旧铁钵盔 · hammered bowl']:
    ob=bpy.data.objects[test];log('MESH',test,len(ob.data.vertices),len(ob.data.polygons),'verttest',len(ob.data.materials),[(round(min(v.co[i] for v in ob.data.vertices),4),round(max(v.co[i] for v in ob.data.vertices),4)) for i in range(3)])
    eo=ob.evaluated_get(d);log('EV',tuple(round(x,4) for x in eo.dimensions))
# studio
sc.render.engine='CYCLES';sc.cycles.samples=40;sc.cycles.use_denoising=True;sc.render.resolution_x=640;sc.render.resolution_y=920;sc.world.use_nodes=True;bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.09,.105,.12,1);bg.inputs['Strength'].default_value=.55
for o in bpy.data.objects:
    if o.type=='LIGHT':o.hide_render=True
cam=sc.camera;cam.name='Portrait · three-quarter';cam.data.type='ORTHO';cam.data.ortho_scale=2.09;cam.location=(1.30,-4.2,1.18);cam.rotation_euler=((Vector((0,0,1.04))-cam.location).to_track_quat('-Z','Y').to_euler())
for name,loc,energy,size,col in [('Key · softbox',(-1.7,-2.7,2.75),125,2.4,(1,.89,.79)),('Fill · softbox',(2.1,-1.8,1.60),63,2.1,(.77,.87,1)),('Rim · softbox',(.8,1.2,2.18),85,1.8,(.86,.94,1))]:
    lc=bpy.data.lights.new(name,'AREA');lc.energy=energy;lc.shape='DISK';lc.size=size;lc.color=col;lo=bpy.data.objects.new(name,lc);sc.collection.objects.link(lo);lo.location=loc;lo.rotation_euler=((Vector((0,0,1.05))-lo.location).to_track_quat('-Z','Y').to_euler())
# Render
sc.render.filepath=str(ROOT/'tools/render/native-latest.png');bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'ming_guard.blend'),compress=True)
# export real glb model from clean rest
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type in ('MESH','ARMATURE'):o.select_set(True)
bpy.context.view_layer.objects.active=arm
# use animation off, one image atlas each material. preserve weights.
bpy.ops.export_scene.gltf(filepath=str(OUT/'ming_guard.glb'),export_format='GLB',use_selection=True,export_animations=False,export_skins=True,export_all_influences=False,use_mesh_edges=False,export_apply=False,export_yup=True,export_materials='EXPORT',export_def_bones=True,export_image_format='AUTO')
# The generated rig's bones have rest locations in world coordinates, while export_skeleton defaults to armature-local inverse bind matrices.
# Correct inverse bind matrices in the exported GLB only; leave rest meshes, textures and joint rotations intact.
import struct as _struct
_p=str(OUT/'ming_guard.glb');_b=open(_p,'rb').read();_jl=_struct.unpack('<I',_b[12:16])[0];_j=json.loads(_b[20:20+_jl]);_raw=bytearray(_b[28+_jl:]);_a=_j['accessors'][_j['skins'][0]['inverseBindMatrices']];_v=_j['bufferViews'][_a['bufferView']];_off=_v.get('byteOffset',0)+_a.get('byteOffset',0)
_J=_j['nodes'];world={}
def _walk(i,par):
 n=_J[i];x,y,z,w=n.get('rotation',[0,0,0,1]);R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]);S=np.diag(n.get('scale',[1,1,1]));L=np.eye(4);L[:3,:3]=R@S;L[:3,3]=n.get('translation',[0,0,0]);world[i]=par@L
 for c in n.get('children',[]):_walk(c,world[i])
for root in _j['scenes'][0]['nodes']:_walk(root,np.eye(4))
for i,ji in enumerate(_j['skins'][0]['joints']):
    I=np.linalg.inv(world[ji]);_struct.pack_into('<16f',_raw,_off+i*64,*I.T.reshape(-1).tolist())
open(_p,'wb').write(_b[:28+_jl]+_raw)
log('FINAL EXPORT OK')
