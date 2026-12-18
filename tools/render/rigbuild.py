"""Author the editable Ming frontier character in Blender. Run via bundled Blender 4.2 Python.
The body topology/weights are CC0 MakeHuman hm08. Cloth, armour, weapons and rig helpers are authored here.
"""
import bpy, bmesh, math, random, os, sys, json
from mathutils import Vector, Matrix, Euler, Quaternion
from math import pi, sin, cos, radians, sqrt, exp
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
ASSET=ROOT/'tools/assets'
OUT=ROOT/'town/characters'; OUT.mkdir(exist_ok=True)
R=random.Random(1449)
# ---------- utilities ----------
def coll(name):
    if name not in bpy.data.collections:
        c=bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return bpy.data.collections[name]
def srgb(h):
    h=h.lstrip('#'); a=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in a)
def mat(name,tex=None,color=(.5,.4,.3),metal=0,rough=.68,bump=.25,double=False):
    if name in bpy.data.materials:return bpy.data.materials[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; p=n.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if tex:
        f=Path(tex);im=bpy.data.images.load(str(f),check_existing=True)
        t=n.new('ShaderNodeTexImage');t.image=im;t.location=(-550,200);l.new(t.outputs['Color'],p.inputs['Base Color'])
        if bump:
            nz=n.new('ShaderNodeBump');nz.location=(-250,-100);nz.inputs['Strength'].default_value=bump;nz.inputs['Distance'].default_value=.012;l.new(t.outputs['Color'],nz.inputs['Height']);l.new(nz.outputs['Normal'],p.inputs['Normal'])
    m.use_backface_culling=not double
    return m
def texmat(name,filename,tint=(1,1,1),rough=.72,bump=.22,metal=0,double=False):
    key=name+'_'+str(tint)
    if key in bpy.data.materials:return bpy.data.materials[key]
    m=mat(key,str(ASSET/'maps'/filename),tint,metal,rough,bump,double);return m

def recalc(mesh):
    bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(mesh);bm.free();mesh.update()

def object_mesh(name,verts,faces,uvs=None,mat=None,collection='Guard',weights=None,sub=None,recalc_norm=False):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    if recalc_norm:recalc(mesh)
    ob=bpy.data.objects.new(name,mesh);coll(collection).objects.link(ob)
    if mat:mesh.materials.append(mat)
    if uvs is not None:
        for layer_name,data in (uvs if isinstance(uvs,dict) else {'UVMap':uvs}).items():
            uv=mesh.uv_layers.new(name=layer_name)
            for poly in mesh.polygons:
                for li,vi in zip(poly.loop_indices,poly.vertices):uv.data[li].uv=data[vi] if isinstance(data,dict) else data[vi]
    for p in mesh.polygons:p.use_smooth=True
    if weights:apply_weights(ob,weights)
    if sub:
        mod=ob.modifiers.new('Surface subdivision','SUBSURF');mod.levels=sub;mod.render_levels=sub
    return ob

def norm(v):
    ll=len(v);return [tuple(p/ll for p in x) for x in v]

def make_grid(name,nu,nv,fn,uvfn,mat,collection='Guard',weightfn=None,sub=1,closed=False):
    # fn row,column -> xyz. rows are v, columns u. Closed adds straight-unwrapped seam strip (first col repeated).
    verts=[];uv=[];faces=[]
    for j in range(nv+1):
        for i in range(nu+1):
            u=i/nu;v=j/nv;verts.append(fn(u,v,j,i));uv.append(uvfn(u,v,j,i))
    for j in range(nv):
        for i in range(nu):
            a=j*(nu+1)+i;faces.append((a,a+nu+1,a+nu+2,a+1))
    w=[weightfn(p) for p in verts] if weightfn else None
    return object_mesh(name,verts,faces,uv,mat,collection,w,sub)

def solidify(ob,t=.008,bevel=0,sub=0,offset=-1):
    m=ob.modifiers.new('Thickness','SOLIDIFY');m.thickness=t;m.offset=offset;m.use_even_offset=True
    if bevel:
        b=ob.modifiers.new('Rounded edges','BEVEL');b.width=bevel;b.segments=3
    if sub:
        m=ob.modifiers.new('Subdivision','SUBSURF');m.levels=sub;m.render_levels=sub
    return ob

def apply_mods(ob):
    bpy.context.view_layer.objects.active=ob
    for m in list(ob.modifiers):
        try:bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e: print('MODFAIL',ob.name,m.name,str(e)[:60])

def apply_mesh_mix(a,b,v,next_v=False):
    """mix of normalized weight dictionaries"""
    vv=v if next_v else 1-v
    o={k:w*vv for k,w in a.items()}
    for k,w in b.items():o[k]=o.get(k,0)+w*v
    o={k:w for k,w in o.items() if w>.0001};s=sum(o.values());return {k:w/s for k,w in o.items()}
def apply_weights(ob,weights):
    if not weights:return
    groups={}
    # weights is vertex dictionary (rest space transformed labels)
    for i,w in enumerate(weights):
        for k,val in w.items():
            if val<1e-5:continue
            if k not in groups:groups[k]=ob.vertex_groups.new(name=k)
            groups[k].add([i],val,'REPLACE')

# ---------- source coordinates to Blender, x width, negative y front, z up ----------
# All authored pieces use x right, y depth(front negative), z up in metres
MM=.1025
def cv(p):return Vector((p[0]*MM,.028-p[2]*MM,(p[1]+8.14)*MM))

def bone_point(k):return cv(np.mean(SKinned[d['joints'][B[k]['head']]],axis=0)) if k in B else Vector((0,0,0))

from math import atan2
import numpy as np
# ---------- load base and targets ----------
def targets():
    # make natural silhouettes: adult East Asian, rugged mature face, lower muscle ratio, slightly heavier
    def addt(a,path,alpha):
        for line in open(path,encoding='utf8'):
            q=line.split()
            if len(q)==4 and q[0].isdigit() and int(q[0])<13380:a[int(q[0])]+=np.array(list(map(float,q[1:])))*alpha
    # hm08 is natively symmetric; keep its real anatomical proportions, use age/muscle targets below.
    for f,c in [('asian-male-young.target',1),('asian-male-old.target',.30),('universal-male-young-maxmuscle-averageweight.target',.27),('universal-male-old-minmuscle-averageweight.target',.17)]:addt(a,ASSET/f,c)
    # rest-space bone positions recomputed from targets below in armature construction
    return a
L=(ASSET/'base.obj').read_text(encoding='utf8').splitlines();a=np.array([list(map(float,l.split()[1:4])) for l in L if l.startswith('v ')]);a=targets()
SKinned=a; d=json.loads((ASSET/'default.mhskel').read_text(encoding='utf8')); B=d['bones'];W=json.loads((ASSET/'default_weights.mhw').read_text(encoding='utf8'))['weights']
# select a few larger regions used for garment placement
def region(y0,y1,xabs=10,minz=-9):return [i for i in range(13380) if y0<=SKinned[i,1]<y1 and (abs(SKinned[i,0])<xabs if xabs else True) and SKinned[i,2]>minz]

# Build reusable form sections with proportional detail, following human rest pose
def tube_mesh(rows,sides=48,name='cloth',mat=None,uvbox=(0,0,1,1),cap=False,collection='Guard',wfn=None,phase=0,wrinkle=.015,profile=None):
    if len(rows[0])==4:rows=[(z,rx,ry,c,.004) for z,rx,ry,c in rows]
    """rows: [(z, rx, ry, cx, cy),...] ascending or descending.
    tubular grid, front at angles -pi/2, y = cy+ry*cos(theta). Front seam hidden in overlap.
    """
    verts=[];uv=[];faces=[];n=len(rows);u0,v0,u1,v1=uvbox
    for j,(z,rx,ry,cx,cy) in enumerate(rows):
        for i in range(sides+1):
            th=-pi+2*pi*i/sides
            m=1+wrinkle*(.55*sin(5*th+2.7*z+phase)+.35*sin(11*th-7.3*z+.5*phase)+.4*sin(14*z+3*th))
            x=cx+rx*sin(th)*m;y=cy+ry*cos(th)*m
            if profile:
                pp=profile(x,y,z,th);x,y=pp[0],pp[1]
                if len(pp)>2:z=pp[2]
            verts.append((x,y,z));uv.append((u0+(u1-u0)*i/sides,v0+(v1-v0)*j/(n-1)))
    for j in range(n-1):
        for i in range(sides):
            q=j*(sides+1)+i;faces.append((q,q+1,q+sides+2,q+sides+1))
    if cap:faces.extend([tuple(reversed(range(sides+1))),tuple((n-1)*(sides+1)+i for i in range(sides+1))])
    weights=[wfn(Vector(p)) for p in verts] if wfn else None
    return object_mesh(name,verts,faces,uv,mat,collection,weights,None,True)

def smooth_path(ctrl,steps=4):
    steps=int(steps) if steps>=1 else 4
    # Catmull-Rom for profile rows interpolated between designer control points
    ans=[];n=len(ctrl)
    for i in range(n-1):
        a,b,c,d=[ctrl[k] for k in [max(0,i-1),i,i+1,min(n-1,i+2)]]
        for j in range(steps):
            t=j/steps;ans.append(tuple(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in range(len(b))))
    ans.append(tuple(ctrl[-1]));return ans

def outline_profile(ctrl,z0):
    """piecewise linear lookup for width by height, control (z,width,depth) used to make wrap panels from body conforming sections"""
    zs=[c[0] for c in ctrl]
    def f(z):
        if z<=zs[0]:return ctrl[0][1],ctrl[0][2]
        if z>=zs[-1]:return ctrl[-1][1],ctrl[-1][2]
        for a,b in zip(ctrl,ctrl[1:]):
            if a[0]<=z<=b[0]:
                t=(z-a[0])/(b[0]-a[0]);return a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t
    return f

# ---------- structured clothing weights ----------
def clamp(x,a=0.,b=1.):return max(a,min(b,x))
def ramp(a,b,x):return clamp((x-a)/(b-a))
def smooth(a,b,x):t=ramp(a,b,x);return t*t*(3-2*t)
def torso_w(p):
    z=p if isinstance(p,(int,float)) else p[2] if isinstance(p,(tuple,list)) else p.z;t=smooth(1.02,1.25,z);h=smooth(1.41,1.53,z)
    head={'head':h*ramp(1.44,1.51,z)}; head['neck02']=1-head['head']
    n={'neck01':smooth(1.32,1.43,z),'neck02':smooth(1.24,1.34,z),'neck03':smooth(1.15,1.25,z)}
    # Blended gradually across waist, ribcage, mantle
    if z>1.30:return apply_mesh_mix(n,head,smooth(1.44,1.53,z))
    def base(q):return {'spine03':max(0,1-smooth(1.05,1.21,q)),'spine02':smooth(1.05,1.21,q)*(1-smooth(1.24,1.39,q)),'spine01':smooth(1.24,1.39,q)}
    return base(z)
def limbs_w(s):
    sfx='.L' if s>0 else '.R'
    def f(p):
        xabs=abs(p.x);z=p.z
        # thigh to shin gradual at knee
        if z<.91:
            t=smooth(.43,.56,z);return {'lowerleg02'+sfx:t,'lowerleg01'+sfx:1-t}
        return {'upperleg02'+sfx:1.0}
    return f
def skirt_w(p):
    # skirt anchored on pelvis and upper legs, soft splits according to front/back position
    s='.L' if p.x>0 else '.R';t=smooth(.48,.78,p.z);side=abs(p.x)/max(.001,math.hypot(p.x,p.y*.7));lw=.36+.36*smooth(0,.27,abs(p.x));leg={k:v*lw for k,v in limbs_w(1 if p.x>0 else -1)(p).items()};pel={'root':(1-lw)*.82,'spine03':(1-lw)*.18};return {**leg,**pel}
def arm_w(s):
    sfx='.L' if s>0 else '.R';shoulder=bone_point('upperarm01'+sfx)
    def f(p):
        z=p.z
        a=smooth(1.27,1.38,z);e=smooth(1.04,1.15,z);wr=smooth(.785,.88,z)
        return {('clavicle'+sfx):a*.45,('spine01'):a*.45,('neck01'):a*.10} if z>1.33 else {**{'upperarm01'+sfx:1-e,'upperarm02'+sfx:(e-smooth(.94,1.06,z))*.7,'lowerarm01'+sfx:wr*.20},'spine01':.12*(1-a)}
    return f

def create_armature(S):
    arm=bpy.data.armatures.new('GuardSkeleton');ob=bpy.data.objects.new('RIG · Guard',arm);coll('GUARD · Skinned character').objects.link(ob);bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
    # Preserve central, arm, leg, fingers; simplify unused facial helper bones.
    for name,b in B.items():
        if not any(name.startswith(pre) for pre in ['root','pelvis','spine','neck','head','upperarm','lowerarm','clavicle','upperleg','lowerleg','foot','toe','wrist','metacarpal','finger','eye']):continue
        eb=arm.edit_bones.new(name);h=cv(np.mean(SKinned[d['joints'][b['head']]],axis=0));t=cv(np.mean(SKinned[d['joints'][b['tail']]],axis=0))
        if (t-h).length<.0005:t=h+Vector((0,0,.005));eb.use_deform=True
        if (t-h).length<.03:t=h+Vector((0,0,.09)) if name in ('head','neck01','neck02','neck03') else h+Vector((0,0,.025)) if name=='root' else h+Vector((0,-.035 if name in ('foot.L','foot.R') else 0,-(.08 if name.startswith(('foot','toe')) else .09)))
        eb.head=h;eb.tail=t
    # root sits at ground under pelvis
    footpt=bone_point('foot.L');heelz=min([p.z for p in [cv(x) for x in SKinned[:13380]]]);
    for e in arm.edit_bones:
        e.use_connect=False
        par=B[e.name]['parent']
        if par and par in arm.edit_bones:
            try:e.parent=arm.edit_bones[par]
            except:pass
    for e in arm.edit_bones:
        # put roll relative to front axis in global matrix, not arbitrary view
        if e.name.startswith(('finger','metacarpal','toe')):e.roll=0
        elif e.name.startswith(('upperarm','lowerarm','wrist')):e.roll=0
        elif e.name.startswith(('upperleg','lowerleg','foot')):e.roll=0
    bpy.ops.object.mode_set(mode='OBJECT');ob.show_in_front=True;arm.display_type='STICK'
    ob['role']='Shared rig for the live Ming-era town characters';return ob
# Material instances
plaster=texmat('灰泥墙 · 水渍','plastered_wall.jpg',(1.,1,1),bump=.26)
brick=texmat('青砖 · 风化','brick_wall_001.jpg',(1,1,1),bump=.5)
cobble=texmat('青石铺地','cobblestone_floor_08.jpg',(1,1,1),bump=.42)
wood=texmat('榆木','oak_wood_planks.jpg',(.51,.37,.27),bump=.34)
darkwood=texmat('乌木','oak_wood_planks.jpg',(.18,.13,.10),bump=.28)
leather=texmat('鞣革','brown_leather.jpg',(.69,.59,.49),bump=.27)
leatherdark=texmat('黑褐革','brown_leather.jpg',(.32,.25,.20),bump=.3)
fabric=texmat('粗麻与绷带','fabric_leather_01.jpg',(.64,.54,.44),bump=.3)
iron=mat('锻铁 · 氧化斑驳',None,(.085,.085,.078),.73,.55,.24)
steel=mat('磨亮刃口',None,(.33,.35,.35),.89,.30,.13)
brass=mat('熟铜 · 暗金',None,(.42,.26,.105),.66,.48,.26)
thread=mat('亚麻缝线',None,(.19,.125,.083),.0,.9)
cloth=texmat('藏青褐色布面','blue_plaster_weathered.jpg',(.30,.28,.29),rough=.91,bump=.18)
clothblue=texmat('旧靛灰布','blue_plaster_weathered.jpg',(.16,.215,.29),rough=.91,bump=.20)
red=texmat('褪色绛红','fabric_leather_01.jpg',(.78,.34,.28),rough=.93,bump=.24)
pants=texmat('灰靛裤','oak_wood_planks.jpg',(.35,.31,.27),rough=.95,bump=.3)

# ---------- main figure, cloth, armor ----------
GC='GUARD · Skinned character'
# Additional linen, cotton and quilted silk material maps.
def clone_mat(src,name,tint,rough=.75,metal=0):
    m=src.copy();m.name=name;m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    for n in m.node_tree.nodes:
        if n.type=='TEX_IMAGE':
            n.image=n.image.copy();n.image.name=name+' · 材质';base=n.image.colors;n.image=n.image;n.image.reload() if n.image.packed_file is None else None
    return m

def skin_source_mat():
    return mat('皴裂风霜 · 肤色',str(ASSET/'skin_packed_final.png'),(.64,.54,.48),0,.58,.19,double=False)

def coords(x,y,z):return Vector((x,y,z))

def body_human(arm,bake_skin=True):
    """Real topologically continuous human body with authored deform weights."""
    # Region groups are read from OBJ face definitions. Only continuous skin and garment hidden body are exported.
    # Transform into front-facing rest pose. Base symmetrical body uses .L for positive x.
    s=(ASSET/'base.obj').read_text(encoding='utf8').splitlines();faces=[];faceidx={}
    for l in s:
        if not l.startswith('f '):continue
        vs=[int(k.split('/')[0])-1 for k in l.split()[1:]]
        vi=vs[0]
        if vi>=13380:continue
        faces.append(vs)
    uvrows=[l for l in s if l.startswith('vt')]
    # reconstruct texcoords from faces (vt indices may be shared across split seams)
    used=list(range(0,0));tex=[]
    vuv=[]
    # for every vertex determine first valid uv. Keep per-loop seam explicitly through split verts for UV islands.
    mesh=bpy.data.meshes.new('守卫 · 真人拓扑躯干、手掌与眼睑');vs=[tuple(cv(p)) for p in SKinned]
    groupfaces={}
    for i,p in enumerate(vs):
        if i<len(SKinned):pass
    # Only first 13380 verts are original body. Separate retained UV seams by using a loop uv.
    mesh.from_pydata(vs[:13380],[],faces)
    ob=bpy.data.objects.new('Body · human skin',mesh);coll(GC).objects.link(ob)
    skin=skin_source_mat();mesh.materials.append(skin)
    uv=mesh.uv_layers.new(name='UVMap')
    # faces were read in source order (body+helpers first; face index assigned sequentially)
    lc=0
    for l in s:
        if l.startswith('f '):
            vals=[k.split('/') for k in l.split()[1:]]
            idx=int(vals[0][0])-1
            if idx>=13380:continue
            for k in vals:
                if len(k)>1 and k[1]:
                    a=int(k[1])-1;t=tuple(map(float,uvrows[a].split()[1:3]));uv.data[lc].uv=t;lc+=1
                else:lc+=1
    for p in mesh.polygons:p.use_smooth=True
    # Vertex membership weights from MakeHuman normalized imported map. Use x sign for symmetry side.
    wts=[]
    for i in range(13380):
        w={}
        for k,lst in W.items():
            for j,v in lst:
                if j==i:w[k]=v
        # split weighted limbs naturally from source sides; central maps retain
        wts.append(w)
    # apply all valid groups, not only optimized export subset, because face, wrists, neck flex
    groups={}
    for i,w in enumerate(wts):
        for k,v in w.items():
            if v<.003:continue
            if k not in groups:groups[k]=ob.vertex_groups.new(name=k)
            groups[k].add([i],float(v),'REPLACE')
    mod=ob.modifiers.new('Bound to full human rig','ARMATURE');mod.object=arm;mod.use_deform_preserve_volume=True
    if bake_skin:
        # author UDIM/albedo maps in paint stage after atlasing. Using common skin image now.
        skin.use_nodes=True;texnode=next((n for n in skin.node_tree.nodes if n.type=='TEX_IMAGE'),None)
        if texnode:texnode.image=bpy.data.images.load(str(ASSET/'skin_packed_final.png'),check_existing=True)
    return ob

def eyes(arm):
    # Real MakeHuman hm08 high-poly CC0 eyeballs, remove non-face joint helper verts until the last f.
    rows=(ASSET/'high-poly.obj').read_text(encoding='utf8').splitlines();v=[];uvs=[];fc=[];tu=[]
    for l in rows:
        if l.startswith('v '):v.append(list(map(float,l.split()[1:4])))
        if l.startswith('vt '):uvs.append(tuple(map(float,l.split()[1:3])))
        if l.startswith('f '):
            q=[k.split('/') for k in l.split()[1:]]
            if all(int(k[0])<=1064 for k in q):fc.append(tuple(int(k[0])-1 for k in q));tu+=[uvs[int(k[1])-1] for k in q]
    # hm08 eye vertices have source y coordinates; transform to metric coordinates consistent with body
    coord=[tuple(cv(x)) for x in v];cx0=(max(p[0] for p in coord)+min(p[0] for p in coord))/2;cy0=(max(p[1] for p in coord)+min(p[1] for p in coord))/2;cz0=(max(p[2] for p in coord)+min(p[2] for p in coord))/2
    eyeMat=mat('瞳孔、虹膜与巩膜 · CC0',str(ASSET/'brown_eye.png'),(.84,.8,.75),0,.27,0)
    eyeMat.use_nodes=True;p=eyeMat.node_tree.nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=.25
    for eyename in ['eye.L','eye.R']:
        pos=bone_point(eyename);pos=Vector(((1 if 'L' in eyename else -1)*.0315,-.097,1.585))
        ob=object_mesh('Eyes '+eyename, [(a-cx0+pos.x,b-cy0+pos.y,c-cz0+pos.z) for a,b,c in coord],fc,tu,eyeMat,GC,[{'head':1}]*len(coord),0,True)
        # careful: eye source is in absolute unit space, align to rest pose iris sockets
    return ob

def build_cloth(arm):
    L=GC;objects=[]
    # Heavy charcoal-blue padded hanfu under the brigandine. Shape hugs rounded ribcage.
    body_secs=[(0.77,.176,.130,.010),(.87,.177,.134,.012),(1.00,.173,.129,.006),(1.12,.193,.143,.001),(1.24,.217,.155,0),(1.345,.223,.141,.006),(1.408,.213,.120,.01),(1.437,.156,.102,.005),(1.459,.092,.088,.008)]
    def frontshape(x,y,z,th):
        if cos(th)<0 and z>1.1:y+=.0025*cos(16*x+4*z)
        return x,y
    def shapebody(x,y,z,th):
        m=1+wrinkle*(.55*sin(5*th+2.7*z)+.35*sin(11*th-7.3*z)+.4*sin(14*z+3*th));x=cx+rx*sin(th)*m;y=cy+ry*cos(th)*m
        return frontshape(x,y,z,th)
    ob=tube_mesh(smooth_path(body_secs,4),64,'绀蓝绗棉短袍 · 躯干',cloth,(0,0,3,2.8),False,L,torso_w,wrinkle=.020)
    solidify(ob,.013,.004,0);ob.name='衬甲 · quilted winter gambeson';objects.append(ob)
    # Flare split skirt panels front, back and sides with open walk gap. High waist under the belt.
    def skirt_panel(name, start, end, mat, layer=0, tilt=0,back=False,hem=.522):
        # ellipse fraction around body, unwrap width/rise
        nu=24;nv=28;verts=[];uv=[];faces=[]
        for j in range(nv+1):
            v=j/nv;z=.805-v*(.805-hem);w=.198+ (v**1.7)*.062 +.018*sin(v*3.14159)
            dep=.157+ (v**1.45)*.064 +.016*sin(v*pi)
            for i in range(nu+1):
                u=i/nu;theta=start+(end-start)*u
                fold=sin(u*18+v*.9)*(.003+.010*v)+sin(u*37-v*2)*.004*v +.008*sin(u*pi)*v
                rad=1+fold+w*.28
                # Front walking cleft is natural; skirt follows thighs, split between left/right panels.
                xx=w*sin(theta)*(1+rad*.37); yy=.018+(dep+layer)*cos(theta)*(1+rad*.47)
                if not back:yy+=.016*sin(pi*u)**2*v + tilt
                if v>.73:
                    zz=z + .0025*sin(u*26)*sin(v*40)
                else: zz=z
                verts.append((xx,yy,zz));uv.append(((u*.995),1-v));
        for j in range(nv):
            for i in range(nu):
                q=j*(nu+1)+i;faces.append((q,q+1,q+nu+2,q+nu+1))
        ww=[skirt_w(Vector(p)) for p in verts]
        # When still high at waist blend to torso support for no shearing across legs
        for p,w in zip(verts,ww):
            tb=torso_w(Vector((0,p[1],p[2])));tt=ramp(.85,.65,p[2]);w.update({k:tb[k]*(1-tt) if k in tb else v*(1-tt) for k,v in w.items()});
            # don't share wrong central root left/right for seam
        ob=object_mesh(name,verts,faces,uv,mat,L,ww,0,True);solidify(ob,.011,.004,0);objects.append(ob);return ob
    objects.append(skirt_panel('裾 · front left studded panel',radians(184),radians(359.3),cloth,0))
    objects.append(skirt_panel('裾 · front right studded panel',radians(0.62),radians(176),cloth,0))
    objects.append(skirt_panel('裾 · rear left studded panel',radians(184),radians(359.1),cloth,0,back=True))
    objects.append(skirt_panel('裾 · rear right studded panel',radians(.75),radians(176),cloth,0,back=True))
    # red underrobe lining, ragged hem folds
    objects.append(skirt_panel('绛红棉衣下裾',radians(-4),radians(184),red,layer=-.009,back=True,hem=.513))
    objects.append(skirt_panel('绛红棉衣前裾',radians(182),radians(358),red,layer=-.009,hem=.506))
    # ---------- sleeves ----------
    def arm_surface(side,rows,name,material,wfn,uvbox=(0,0,1,1),wr=.025,wr2=0.0,offset=0,nu=48):
        sfx='.L' if side>0 else '.R';shoulder=bone_point('upperarm01'+sfx);elbow=bone_point('upperarm02'+sfx);wrist=bone_point('wrist'+sfx+'____head') if False else bone_point('wrist'+sfx)
        # upper arm basis: along shoulder to elbow, front perpendicular toward original z+ (negative y here)
        cs=[(z,rad,depth) for z,rad,depth in rows];verts=[];uv=[];faces=[];nv=len(cs)-1
        for j,(t,rad,depth) in enumerate(cs):
            # shoulder-to-elbow-to-hand chain linear segments with smooth circular around wrist
            if t<=.5:
                tt=t*2;c=shoulder.lerp(elbow,tt);up=(elbow-shoulder).normalized()
            else:
                tt=(t-.5)*2;c=elbow.lerp(wrist,tt);up=(wrist-elbow).normalized()
            axis=Vector((0,-1,0));axis=(axis-up*axis.dot(up)).normalized();sideax=up.cross(axis).normalized()*side
            for i in range(nu+1):
                a=2*pi*i/nu;m=1+wr*(.56*sin(6*a+9*t+side)+.36*sin(13*a-12*t)+.29*sin(23*t+2.6*a))
                offsetz=wr2*(.72*sin(17*t+5*a+1)+.27*sin(37*t-6*a))
                pt=c+(sideax*cos(a)*rad+axis*sin(a)*depth)*m+axis*offsetz+axis*offset
                if t>.92:pt.x=side*(abs(pt.x)-.006*ramp(.92,.96,t))
                verts.append(tuple(pt));uv.append((i/nu,t))
        for j in range(nv):
            for i in range(nu):
                a=j*(nu+1)+i;faces.append((a,a+nu+1,a+nu+2,a+1))
        weights=[wfn(Vector(p)) for p in verts]
        ob=object_mesh(name,verts,faces,uv,material,L,weights,0,True);return ob
    for side in (-1,1):
        wfn=arm_w(side)
        redrows=[]
        # natural folds / fat bicep, fades into elbow curl, gathered cuff
        for t,r,d in [(0,.105,.120),(.12,.106,.105),(.24,.088,.085),(.39,.078,.073),(.52,.073,.065),(.63,.065,.064),(.75,.056,.056),(.86,.045,.047),(1,.040,.043)]:
            redrows.append((t,r,d))
        ob=arm_surface(side,redrows,'绛红夹棉袄袖 '+str(side),red,wfn,(0,0,1,1),wr=.058);solidify(ob,.010,.0);apply_mods(ob)
        # wrapped cloth bindings on forearm, slightly asymmetric spiral overlap on the inner arm
        ob=arm_surface(side,[(.44+.52*t,r,d) for t,r,d in [ (0,.082,.075),(.18,.075,.070),(.36,.066,.062),(.57,.056,.056),(.78,.048,.047),(1.03,.043,.046)]],'缠臂布条 '+str(side),leatherdark,wfn,(0,0,1,1),wr=.040,wr2=.006,nu=40);solidify(ob,.006,0);objects.append(ob)
        for j in range(6):
            t=.465+j*.073
            ob=arm_surface(side,[(t,.079-.034*(t-.465)/.44,.073-.030*(t-.465)/.44),(t+.011,.085-.032*(t-.465)/.44,.079-.031*(t-.465)/.44)],'革质护腕条 '+str(side)+str(j),leather,wfn,wr=.021,wr2=.004,nu=36);solidify(ob,.004);objects.append(ob)
        # pants gathered below knee in a relaxed, heavy winter fold pattern
        sf='.L' if side>0 else '.R';hip=bone_point('upperleg01'+sf);kn=bone_point('upperleg02'+sf);ank=bone_point('lowerleg02'+sf)
        rr=[(.48,.090,.10,.48),(.65,.106,.123,.54),(.83,.111,.134,.57),(1.01,.108,.126,.60),(1.18,.116,.144,.65),(1.41,.122,.151,.68),(1.60,.127,.156,.70),(1.77,.115,.125,.725),(1.90,.076,.080,.74)] # z, rx, ry, cx
        def pantprof(x,y,z,th):
            # gathering below the knee: pull leg fabric in then out, creating irregular ring folds
            bulk= .018*sin(z*31+side)*exp(-((z-.86)/.11)**2)+.014*sin(z*49+3*th+side)*exp(-((z-.81)/.065)**2)
            return x+sin(th)*bulk,y+cos(th)*bulk*1.05
        rows=[(2.36-z, rx*.54, ry*.58, side*(.090+.014*smooth(.85,1.90,z)),.014) for z,rx,ry,cx in rr];ob=tube_mesh(rows,52,'臃肿冬裤 '+str(side),pants,(0,0,1.55,1),False,L,None,phase=side,wrinkle=.030,profile=pantprof)
        pants_weights=[]
        for vv in ob.data.vertices:
            p=vv.co; wfnk=limbs_w(side);w={'upperleg02'+sf:ramp(.59,.73,p.z),'upperleg01'+sf:ramp(.85,.98,p.z)*(1-ramp(.59,.73,p.z)), 'lowerleg01'+sf:1-ramp(.59,.73,p.z)};w['lowerleg01'+sf]*=(1-ramp(.85,.98,p.z)); # simplify normalised
            # Move skirts blend into upper legs/pelvis
            if p.z>.86:w={**{k:v*ramp(.86,1.0,p.z) for k,v in w.items()},'root':.42*(1-ramp(.86,1.0,p.z)),'spine03':.08*(1-ramp(.86,1.0,p.z))};w={k:v for k,v in w.items() if v>.005};ss=sum(w.values());w={k:v/ss for k,v in w.items()}
            pants_weights.append(w)
        apply_weights(ob,pants_weights)
        solidify(ob,.012,0);objects.append(ob)
        # leather wrapped shins, every row winds in opposing spirals
        def legwrap(x,y,z,th):
            f=.004*sin(z*145+th*3)+.006*sin(z*79-2*th+side*.8);return x+sin(th)*f,y+cos(th)*f
        rows=smooth_path([(.125,.049,.050,side*.143,.019),(.162,.043,.044,side*.144,.022),(.27,.047,.052,side*.146,.024),(.42,.060,.063,side*.145,.027),(.55,.067,.070,side*.141,.028),(.60,.069,.071,side*.139,.024)],.5)
        wfun=lambda p:{'lowerleg02':1-ramp(.12,.30,p.z),'foot'+('.L' if side>0 else '.R'):ramp(.12,.30,p.z)}
        ob=tube_mesh(rows,40,'裹腿皮带 '+str(side),leather,(0,0,1.3,1.7),False,L,wfun,phase=side,wrinkle=.026,profile=legwrap);solidify(ob,.006,0);objects.append(ob)
        # Shin wrap leather integrated, lower leg fabric weathered tan.
        # boots · shaped last, heel, creased vamp, layered sole. Laces are separate tiny strips.
        rr=[(.004,.058,.121,side*.14,.008),(.012,.064,.128,side*.14,.008),(.027,.061,.125,side*.14,.008),(.05,.058,.116,side*.141,.014),(.074,.053,.089,side*.143,.029),(.108,.049,.058,side*.145,.026),(.15,.050,.052,side*.145,.019),(.19,.047,.048,side*.145,.017)]
        footsf='.L' if side>0 else '.R'
        def bootprofile(x,y,z,th):
            if z<.11 and cos(th)<-.1:
                y-=.007*sin(z*180+th*8)*ramp(.12,.04,z)*max(0,-cos(th)); x+=side*.006*ramp(.11,.035,z)
            return x,y
        wb=lambda p:{('foot'+footsf):ramp(.10,.18,p.z)*.54,('lowerleg02'+footsf):1-ramp(.10,.18,p.z)*.54,'toe1-1'+footsf:ramp(.10,.032,.078-p.z)*max(0,-cos(atan2((p.x-side*.14),.058-(p.y-.008))))*.35}
        # Use smoother shifting between heel and toe weight modifiers, run through bone vectors.
        def wfoot(p):
            t=ramp(.027,.095,p.z);th=atan2((p.x-side*.14),.058-(p.y-.008));toe=max(0,cos(th))*ramp(.06,.115,-p.y+0.08)*.62
            return {'foot'+footsf:1-toe*.4,'toe1-1'+footsf:toe*.48, 'toe1-2'+footsf:toe*.52}
        ob=tube_mesh(smooth_path(rr,4),40,'旧黑布靴 '+footsf,leatherdark,(0,0,2.2,1.45),False,L,wfoot,phase=side,wrinkle=.029,profile=bootprofile);solidify(ob,.008);objects.append(ob)
        soleRows=[(.004,.063,.127,side*.14,.009),(.016,.067,.128,side*.14,.008),(.031,.064,.125,side*.14,.011),(.036,.060,.122,side*.14,.012)]
        ob=tube_mesh(soleRows,40,'千层底 '+footsf,leatherdark,(0,0,1,1),False,L,wfoot,0,.024);solidify(ob,.009,.002);objects.append(ob)
        for j in range(5):
            h=.050+j*.014
            # leather strips crossing boot instep
            pts=[(side*.14-.047,h+.002,.080+j*.017),(side*.14,h+.007,.050+j*.017),(side*.14+.047,h+.002,.080+j*.017)]
            verts=[];faces=[]
            for x,y,z in pts:
                for di in [-.005,.005]:verts.append((x,y,z+di))
            for a in range(len(pts)-1):faces.append((2*a,2*a+1,2*a+3,2*a+2));faces.append((2*a+2,2*a+3,2*a+1,2*a))
            object_mesh('靴面系带 '+str(side)+'_'+str(j),verts,faces,None,leather,L,[{'foot'+footsf:1} for _ in verts],0,True)
    return objects

# ---------- authentic garment details, styled after the approved costume study ----------
def ellipsoid(name,loc,scale,mat,collection=GC,rings=12,seg=24,rot=None,weights=None):
    vs=[];fs=[];uv=[];loc=Vector(loc);sc=Vector(scale)
    for j in range(rings+1):
        ph=pi*(j+.005)/rings
        for i in range(seg+1):
            th=2*pi*i/seg;a=Vector((sin(ph)*cos(th)*sc.x,sin(ph)*sin(th)*sc.y,cos(ph)*sc.z));p=a+loc
            vs.append(tuple(p));uv.append((i/seg,1-j/rings))
    for j in range(rings):
        for i in range(seg):
            a=j*(seg+1)+i;fs.append((a,a+seg+1,a+seg+2,a+1))
    return object_mesh(name,vs,fs,uv,mat,collection,[weights]*len(vs) if isinstance(weights,dict) else weights,0,True)

def add_disk(name,loc,scale,mat,weights,collection=GC):
    # forged rivets / domed nail heads, low shallow dome in YZ local normal front or back
    v=[];fc=[];uv=[];loc=Vector(loc);sc=Vector(scale);n=10
    for j in range(4):
        rr=[0,.45,.80,1][j];z=[.52,.43,.22,0][j]
        for i in range(n):
            th=2*pi*i/n;v.append(tuple(loc+Vector((cos(th)*rr*sc.x,sin(th)*z*sc.y,rr*sin(th)*sc.z))))
    for j in range(3):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;fc.append((a,b,b+n,a+n))
    return object_mesh(name,v,fc,None,mat,collection,[weights]*len(v),0,True)

def surface_basis(rows,z):
    for a,b in zip(rows,rows[1:]):
        if a[0]<=z<=b[0]:return a[1]+(b[1]-a[1])*(z-a[0])/(b[0]-a[0]),a[2]+(b[2]-a[2])*(z-a[0])/(b[0]-a[0])
    t=rows[0] if z<rows[0][0] else rows[-1];return t[1],t[2]

def build_armor(arm):
    objs=[];L=GC
    def at_body(th,z,extra=.01,rows=None,cx=0,cy=0):
        rx,ry=surface_basis(rows or [(0.7,.167,.128),(.84,.175,.134),(.98,.173,.13),(1.10,.19,.155),(1.2,.214,.164),(1.31,.226,.164),(1.39,.225,.129),(1.44,.155,.096),(1.5,.083,.075)],z)
        return Vector((cx+(rx+extra)*sin(th),cy+(ry+extra)*cos(th),z))
    # Riveted front brigandine: thick tailored plate of dark blue-grey quilt, edge binding, centre closure & brass fasteners
    rows=smooth_path([(.816,.181,.150,.004),(.825,.186,.156,.004),(.86,.186,.159,.003),(.95,.185,.158,.003),(1.05,.197,.165,.002),(1.14,.216,.170,0),(1.23,.231,.169,.003),(1.32,.239,.155,.003),(1.38,.231,.130,.006),(1.416,.183,.111,.006),(1.443,.130,.090,.005)],2)
    qmain=tube_mesh(rows,72,'胸甲 · dark riveted vest',cloth,(0,0,3.97,3.56),False,L,torso_w,phase=1.1,wrinkle=.025,profile=lambda x,y,z,th:(x+sin(th)*.006*sin(z*21+th*4),y+cos(th)*.006*cos(z*28+2*th)))
    solidify(qmain,.015,.004,0);objs.append(qmain)
    # rolled buttons down centre and worn leather belt seam around hem
    for k in range(9):
        z=1.438-k*.046;rx,ry=surface_basis(rows,z);pt=(0,-ry-.018,z)
        add_disk('胸襟铜扣',pt,(.014,.0038,.014),brass,torso_w(pt),L)
    for z in (.833, .841, 1.397):
        rx,ry=surface_basis(rows,z)
        pts=[at_body(-pi+2*pi*i/96,z+.004*sin(2*pi*i/96*5),.012,rows) for i in range(97)]
        verts=[];faces=[];uv=[]
        for i,p in enumerate(pts):verts.extend([tuple(p+Vector((0,0,-.009))),tuple(p+Vector((0,0,.009)))]);uv.extend([(i/96,0),(i/96,1)])
        for i in range(96):faces.append((2*i,2*i+1,2*i+3,2*i+2))
        ob=object_mesh('绲革包边',verts,faces,uv,leatherdark,L,[torso_w(p) for p in verts],0,True);solidify(ob,.006);objs.append(ob)
    # many cast studs & domed nails placed on real shells; small hanging fabric ties along slit
    for row in range(12):
        z=.878+row*.043
        rx,ry=surface_basis(rows,z);N=int(22+(z-.86)*13)
        for i in range(N):
            th=2*pi*(i+.5*(row%2))/N; p=at_body(th,z+.004*sin(th*21+z*30),.013,rows)
            if i==0:continue
            add_disk('布面甲铜钉',p,(.0095 if (i+row*3)%11 else .011,.0040,.0095),brass if (i+7*row)%18!=0 else iron,torso_w(p),L)
    # shoulder scales (convex, forge hammered, staggered). Thin articulated plates interleaved over arms.
    lamellar=mat('肩甲 · 叠片锻铁',str(ASSET/'lamellar_packed.jpg'),(.84,.88,.95),.53,.61,.27,double=True)
    for side in [-1,1]:
        sf='.L' if side>0 else '.R';sh=bone_point('upperarm01'+sf);el=bone_point('upperarm02'+sf);up=(el-sh).normalized();fwd=Vector((0,-1,0));ax=(fwd-up*fwd.dot(up)).normalized();lat=up.cross(ax).normalized()*side
        def make_lame(name,center,axis1,axis2,width,height,mat,w,bend=.015,detail=6,crest=.003):
            # rounded trapezoid plate curved along axis 1; thickness and rolled lip
            vs=[];uv=[];face=[];n=detail;m=4
            for j in range(m+1):
                t=j/m
                for i in range(n+1):
                    u=i/n;w=.5*width*(1.12-.34*t)*(.84+.16*sin(pi*u)**1.5)
                    p=center+axis1*((u-.5)*w)+axis2*(-height*.5+t*height)+ax*bend*(1-abs(2*u-1)**1.8)*(1-.12*t)+ax*crest*sin(t*pi)
                    p=p+Vector((0,0,-.012*t*t))
                    p=p+lat*(side*(.006*(1-t)))
                    vs.append(tuple(p));uv.append((u,t))
            for j in range(m):
                for i in range(n):
                    q=j*(n+1)+i;face.append((q,q+1,q+n+2,q+n+1))
            ob=object_mesh(name,vs,face,uv,mat,L,[wgt]*len(vs),0,True);solidify(ob,.0045,.0015,0);return ob
        for layer in range(6):
            val=layer/5
            center=sh+up*(.006+layer*.027)+lat*(.056+sin(layer*.77)*.018)+ax*(.016+.002*cos(layer))
            wgt=torso_w(center);wgt={k:v*.28 for k,v in wgt.items()};wgt['clavicle'+sf]=.02; wgt['upperarm01'+sf]=.70;wgt={k:v/sum(wgt.values()) for k,v in wgt.items()}
            axis2=up;axis1=lat
            ob=make_lame('肩甲 · pauldron '+sf,center,axis1,axis2,.134+.023*layer,.088,lamellar if layer%2 else iron,wgt,.021,7);objs.append(ob)
            # two staggered raised rivets per shoulder lame flanking crest
            for k in [-1,1]:
                pp=center+axis1*k*.033+axis2*(.020+.001*k)+ax*(.0245+.006*(1-.5))
                # project outward normal approximated front
                vv=[];ff=[];r=.0075;nn=8;out=(ax*.68+lat*k*.73).normalized()
                vv=[tuple(pp+out*.003),tuple(pp+out+.0001*up)]+[tuple(pp+out*.004+(lat*cos(a)+up*sin(a))*r) for a in [2*pi*i/nn+.13 for i in range(nn)]]
                for i in range(nn):ff.append((0,2+(i+1)%nn,2+i))
                object_mesh('肩片铜铆钉',vv,ff,None,brass if k==1 else iron,L,[wgt]*len(vv),0,True)
        # wide collar protecting nape with articulated, slightly flared overlapping segments
        for layer in range(4):
            z=1.450+layer*.020;fl=.010-layer*.001
            verts=[];uv=[];face=[];n=40;nv=4
            for j in range(nv+1):
                v=j/nv
                for i in range(n+1):
                    th=radians(-143+286*i/n) # wrap back and sides, open at neck front
                    rr=.083+layer*.012+fl*(.4+v*.7)
                    x=(rr+.010)*sin(th);y=-.013-(rr+.017)*cos(th)+.007*ramp(1.53,1.59,z+.028)
                    zz=z+(v*0.036)+.002*cos(th*2)
                    # individual little pebbles on each lame
                    verts.append((x,y,zz));uv.append((i/n,v))
            for j in range(nv):
                for i in range(n):
                    a=j*(n+1)+i;face.append((a,a+n+1,a+n+2,a+1))
            wg={'neck01':.55,'neck02':.42,'spine01':.03};ob=object_mesh('札甲 · 护颈叠片 '+str(layer),verts,face,uv,cloth,L,[wg]*len(verts),0,True);solidify(ob,.007);objs.append(ob)
            for i in range(12):
                th=radians(-118+236*i/11);rr=.083+layer*.012;rr+=.020;pp=(rr*sin(th),-.013-rr*cos(th),z+.018)
                add_disk('护颈甲扣',pp,(.007,.003,.007),brass,wg,L)
    # crossed back harness: two long curved leather bands following the convex back.
    def strap(name,ctrlrows,width,mat,w):
        vs=[];uv=[];faces=[];n=30
        for j in range(n+1):
            t=j/n;z=ctrlrows[0][0]*(1-t)+ctrlrows[-1][0]*t;th=ctrlrows[0][1]*(1-t)+ctrlrows[-1][1]*t;rx,ry=surface_basis(rows,z);p=Vector(((rx+.021)*sin(th),(ry+.021)*cos(th),z))
            # tangent across back surface, width perpendicular to diagonal
            rx2,ry2=surface_basis(rows,z+.006);p2=Vector(((rx2+.021)*sin(th),(ry2+.021)*cos(th),z+.006));T=(p2-p).normalized();N=Vector((sin(th),cos(th),0));S=T.cross(N).normalized()
            for k in [-1,1]:vs.append(tuple(p+S*width*.5*k+N*.003));uv.append((.5+.5*k,t))
        for j in range(n):faces.append((2*j,2*j+1,2*j+3,2*j+2))
        ob=object_mesh(name,vs,faces,uv,mat,L,[w(p) for p in vs],0,True);solidify(ob,.005,.0015);return ob
    wb=torso_w
    for name,pr in [('左背交叉带',[(.842,-pi-.38),(.97,-pi-.73),(1.12,-pi-.83),(1.27,-pi-.53),(1.394,-pi-.14)]),('右背交叉带',[(.842,-pi+.38),(.97,-pi+.73),(1.12,-pi+.83),(1.27,-pi+.53),(1.394,-pi+.14)])]:
        objs.append(strap(name,pr,.034,leather,wb))
        for tr in [ .08,.89]:
            a,b=pr[0],pr[-1];z=a[0]*(1-tr)+b[0]*tr;th=a[1]*(1-tr)+b[1]*tr;rx,ry=surface_basis(rows,z);p=Vector(((rx+.023)*sin(th),(ry+.023)*cos(th),z))
            # oriented as shallow disk along normal
            nn=14;vv=[tuple(p+Vector((sin(th),cos(th),0))*.0035)];ff=[]
            for q in range(1,4):
                for k in range(nn):
                    aa=2*pi*k/nn;rr=.012*q/3;vv.append(tuple(p+Vector((sin(th),cos(th),0))*.004+Vector((cos(th)*rr, -sin(th)*rr,.011*q/3))))
            for q in range(nn):ff.append((0,1+q,1+(q+1)%nn))
            for i in range(1,3):
                for k in range(nn):
                    a=1+(i-1)*nn+k;b=1+(i-1)*nn+(k+1)%nn;ff.append((a,b,b+nn,a+nn))
            object_mesh('背带铜铆',vv,ff,None,brass,L,[wb(p)]*len(vv),0,True)
    # broad waist belt and rectangular cast buckle with hammered border, prong and eyelets
    def belt(name,z,width,radd,material):
        pts=[at_body(-pi+2*pi*i/128,z+.005*sin(2*pi*i/128*2+.1),radd,rows)+Vector((0,0,width*.5*cos(2*pi*i/128))) for i in range(129)]
        vs=[];faces=[];uv=[]
        for i,p in enumerate(pts):
            for h in (-1,1):vs.append(tuple(p+Vector((0,0,h*width*.5))));uv.append((.5-h*.5,i/128*6))
        for i in range(128):faces.append((2*i,2*i+2,2*i+3,2*i+1))
        ob=object_mesh(name,vs,faces,uv,material,L,[wb(p) for p in vs],0,True);solidify(ob,.013,.002);return ob
    objs.append(belt('腰带 · grained belt',.825,.048,.009,leatherdark))
    rx,ry=surface_basis(rows,.83)
    # Buckle four cast interlocking rounded bars
    bc=Vector((0,-ry-.035,.826))
    for x in (-.031,.031):
        vs=[];fs=[]
        for j in range(4):
            for i in range(4):
                rr=.005;cx=x+(-.004 if i<2 else .004);cz=(j/3-.5)*.055
                vs.append((cx+cos(i*pi/1.5)*rr*.6,-(ry+.035-j*.0015),.826+cz)); 
        # use bevel boxes for frame for proper metal sheen
    def rbox(name,center,size,material,w,bevel=.006,rotation=None):
        # chamfered solid bar by bevel modifier
        bpy.ops.mesh.primitive_cube_add(size=1,location=center);ob=bpy.context.object;ob.name=name;ob.scale=size;ob.data.materials.append(material);ob.select_set(True)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);ob.select_set(False)
        for c in list(ob.users_collection):c.objects.unlink(ob)
        coll(L).objects.link(ob);be=ob.modifiers.new('Worn chamfer','BEVEL');be.width=bevel;be.segments=3
        for p in ob.data.polygons:p.use_smooth=True
        ob.vertex_groups.new(name='root').add(list(range(len(ob.data.vertices))),1.,'REPLACE');ob.vertex_groups['root'].add(list(range(len(ob.data.vertices))),1.,'REPLACE')
        try:g=ob.vertex_groups['root'];g.remove(list(range(len(ob.data.vertices))));g.add(list(range(len(ob.data.vertices))),1.,'REPLACE')
        except:pass
        return ob
    for k in (-1,1):
        objs.append(rbox('带扣铜框',bc+Vector((k*.031,0,.001)),(.010,.012,.062),brass,torso_w(.831),.004))
        objs.append(rbox('带扣铜框',bc+Vector((0,k*.0,.0295)),(.064,.012,.010),brass,torso_w(.831),.004))
        objs.append(rbox('带扣铜框',bc+Vector((0,0,-.0295)),(.064,.012,.010),brass,torso_w(.831),.004))
    objs.append(rbox('带扣铜舌',bc+Vector((.009,-.008,.006)),(.034,.006,.006),steel,torso_w(.831),.002))
    for k in range(9):
        x=-.108-k*.025;pt=Vector((x,-ry-.024,.830));add_disk('腰带铜眼',pt,(.006,.002,.006),brass,torso_w(.831),L)
    # leather belt keepers, pouches · folded flap, pocket body, stitched outline, rivet studs
    for side in (-1,1):
        ang=-pi+(side*.47 if side<0 else side*.47) if False else (pi-.60 if side>0 else -pi+.60)
        p0=Vector((sin(ang)*(.204 if side>0 else .206),cos(ang)*.187+.004,.802))
        # boxes oriented radially toward side/front; slight hanging cant
        # pouch local space mapped on side of hip; box width, thickness, height
        def transform(local):
            x,y,z=local;v=Vector((x*cos(ang)*side - y*sin(ang)*.6, -x*sin(ang)*side - y*cos(ang),z));return p0+v
        def pouchbox(name,center,size,material,bev=.014):
            x,y,z=center;sx,sy,sz=size;vs=[transform((x+a*sx/2,y+b*sy/2,z+c*sz/2)) for a,b,c in [(-1,-1,-1),(-1,-1,1),(-1,1,-1),(-1,1,1),(1,-1,-1),(1,-1,1),(1,1,-1),(1,1,1)]];fs=[(0,2,6,4),(1,5,7,3),(0,4,5,1),(2,3,7,6),(0,1,3,2),(4,6,7,5)];ob=object_mesh(name,vs,fs,None,material,L,[{'root':1}]*len(vs),0,True);be=ob.modifiers.new('Soft stitched corners','BEVEL');be.width=bev;be.segments=4;ob.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL');return ob
        objs.append(pouchbox('腰囊 · weathered satchel',(0,-.008,-.048),(.128,.065,.115),leather,.019))
        objs.append(pouchbox('腰囊翻盖 · pointed flap',(-.002,-.018,.011),(.137,.072,.062),leather,.017))
        objs.append(pouchbox('腰囊系绊',(0,-.043,-.042),(.022,.024,.108),leatherdark,.007))
        # brass button on flap
        pp=transform((0,-.060,-.033));vv=[];ff=[];n=12;rr=.012
        vv=[tuple(pp+Vector((0,-.005,0)))]+[tuple(pp+Vector((rr*cos(2*pi*i/n),-.0003,rr*sin(2*pi*i/n)))) for i in range(n)]
        for i in range(n):ff.append((0,1+i,1+(i+1)%n))
        object_mesh('囊盖铜纽',vv,ff,None,brass,L,[{'root':1}]*len(vv),0,True)
        for i in range(26):
            th=2*pi*i/26;# contrasting fine stitches along front perimeter of pouch
            x=(-.5+.038*cos(th))* .124;z=-.049+.041*sin(th);p=transform((x,-.047,z));add_disk('腰囊缝线',p,(.0028,.0017,.0028),thread,{'root':1},L)
    # Layered scarf. Structured turned-down collar with crossed rolls, low drape and short wrapped tail along front.
    for k,(z,rz,rw,rd) in enumerate([(1.494,.029,.127,.111),(1.507,.030,.124,.109),(1.520,.025,.120,.106),(1.532,.022,.115,.103),(1.40,.036,.151,.132),(1.422,.043,.143,.122)]):
        rows=smooth_path([(z-rz, rw*.84,rd*.82,0,.01),(z-rz*.4,rw*.98,rd*.96,.002,.01),(z+rz*.4,rw,rd,.001,.008),(z+rz,rw*.83,rd*.84,0,.008)],2)
        def profile(x,y,qq,th):
            wave=.005*sin(th*6+qq*75+k*.7)+.007*sin(th*2+3*qq+k)
            return x+sin(th)*wave,y+cos(th)*wave*(.91+.1*sin(th*3+k))
        ob=tube_mesh(rows,64,'绛红旧围巾 · fold '+str(k),red,(0,.02*k,.97,.12+.1*k),False,L,lambda p:{'neck01':.65,'neck02':.20,'spine01':.15},phase=k*.64,wrinkle=.022,profile=profile);solidify(ob,.004);objs.append(ob)
    # knotted wrap across left collarbone, flat band from shoulder to waist; both sides sculpted with wrinkles
    for k,(x0,x1,length) in enumerate([(-.085,-.025,.30),(-.102,-.015,.23)]):
        vs=[];uv=[];fa=[];ns=28;nt=12
        for j in range(ns+1):
            v=j/ns;z=1.506-v*length;xc=x0+(x1-x0)*(v**.8);w=(.038-.006*k)*(.92+.12*sin(pi*v));yc=-.143-.031*sin(v*pi*.96)-.009*sin(v*12)*(1-v*.3)
            for i in range(nt+1):
                u=i/nt-.5;x=xc+u*w*2+.004*sin(v*10+u*4+k)*abs(u);yy=yc+.016*(1-(2*u)**2)+.004*sin(v*15+u*2+k)+.003*sin(u*11+v*8);zz=z+.006*sin(v*4.4+k*1.3)+.005*sin(v*10+u*4)*v-.004*abs(u)*v
                if j==ns:zz-=.013*abs(2*u)**1.7+.004*sin(u*14)
                vs.append((x,yy,zz));uv.append((.06+.5*abs(u)*k+.33*(u+.5)+k*.07,.15+v*.66+.28*k))
        for j in range(ns):
            for i in range(nt):
                q=j*(nt+1)+i;fa.append((q,q+nt+1,q+nt+2,q+1))
        ob=object_mesh('绛红围巾 · 垂带 '+str(k),vs,fa,uv,red,L,[{'neck01':.48*(1-(j/ns)),'spine01':.44,'spine02':.08+(j/ns)*.46} for j in range(ns+1) for i in range(nt+1)],0,True);solidify(ob,.004);objs.append(ob)
    # Belt hung drawstring bag, folds modelled round a plump body and cinched neck.
    verts=[];uv=[];fa=[];n=36;nz=18;cx=.105;cy=-.195
    for j in range(nz+1):
        v=j/nz;z=.815-v*.151
        rr=.027+.036*sin(pi*(.10+v*.89))**.83 +.010*sin(v*22)*v
        for i in range(n+1):
            t=2*pi*i/n;wd=1+.12*sin(4*t+v*7)*v;vv=sin(5*t+v*13)*.007*v
            verts.append((cx+cos(t)*(rr*vv+rr)*wd,cy+sin(t)*(rr*.8+vv),z+.003*sin(t*4+v*16)))
            uv.append((i/n,v))
    for j in range(nz):
        for i in range(n):
            a=j*(n+1)+i;fa.append((a,a+n+1,a+n+2,a+1))
    wg=[{'root':.68,'spine03':.32}]*len(verts);ob=object_mesh('腰侧束口皮囊',verts,fa,list(uv),leather,L,wg,0,True);solidify(ob,.005);objs.append(ob)
    # cinch cord wraps near its neck
    for k in range(3):
        ob=tube_mesh([(.682+k*.007,.012,.012,cx,cy),(.679+k*.007,.013,.013,cx,cy),(.690+k*.007,.013,.013,cx,cy)],24,'束囊细绳',leatherdark,(0,0,1,1),False,L,lambda p:{'root':1},0,.06)
        objs.append(ob);ob.modifiers.new('Armature','ARMATURE').object=arm
    for s in (-1,1):
        # draw cords curling at the bag flank
        crv=[(cx+s*.017,cy-.014,.681),(cx+s*.033,cy-.018,.637),(cx+s*.042,cy-.006,.589),(cx+s*.027,cy-.022,.553+s*.013)]
        rows=[];tang=[]
        for p in smooth_path([(x,y,z,0) for x,y,z in crv],5):rows.append((p[2],.0026,.0026,p[0],p[1]))
        ob=tube_mesh(rows,7,'束囊垂绳',leatherdark,wrinkle=.03,wfn=lambda p:{'root':1},collection=L);objs.append(ob)
    return objs

# Use painted cloth, lamellar and scarf textures on respective shells.
p=mat('藏青褐色布面 · 铜钉织棉',str(ASSET/'cloth_packed.jpg'),(.9,.9,.9),0,.75,.25)
# Rebind the material used by the already-built cloth objects to the richer painted atlas.
for m in bpy.data.materials:
    if m.name.startswith('藏青褐色布面'):
        nt=m.node_tree
        for n in nt.nodes:
            if n.type=='TEX_IMAGE':n.image=bpy.data.images.load(str(ASSET/'cloth_packed.jpg'),check_existing=True)
            if n.type=='BUMP':n.inputs['Strength'].default_value=.22;n.inputs['Distance'].default_value=.004
    if m.name.startswith('褪色绛红'):
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE':n.image=bpy.data.images.load(str(ASSET/'vermilion_packed.jpg'),check_existing=True)
            if n.type=='BUMP':n.inputs['Strength'].default_value=.22;n.inputs['Distance'].default_value=.004
    if m.name.startswith('鞣革'):
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE':n.image=bpy.data.images.load(str(ASSET/'hide_packed.jpg'),check_existing=True)
    if m.name.startswith('粗麻与绷带'):
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE':n.image=bpy.data.images.load(str(ASSET/'hide_packed.jpg'),check_existing=True)

# ---------- authentic modeled iron cap, lamellar neck lames, sword and pouch sling ----------
def build_equipment(arm):
    objs=[];L=GC;hatT=mat('铁盔 · 锤碟暗纹',str(ASSET/'helmet_packed.png'),(.73,.71,.67),.58,.51,.25,double=True)
    headw=lambda p:{'head':1.0}
    # Spoon domed bowl with subtly flattened military ridge, overlapping rolled brim and separate fitted cast brass finial.
    def curve(t):return 1-t**1.92
    nosec=24;segs=96;vs=[];uv=[];fa=[]
    hatz=1.735
    for j in range(nosec+1):
        t=j/nosec;z=hatz+.008+ .122*curve(t);rad=.124*(t**.725)
        for i in range(segs+1):
            th=2*pi*i/segs;rr=rad*(1+.010*sin(6*th+.2)+.014*cos(2*th)*(t**3)+.020*sin(th*1.3)*t**4)
            # flatten edges slightly at the bottom; shallow vertical smith ribs are in normal shape and paint
            yy=.010+rr*cos(th)*1.052;xx=rr*sin(th)*.97
            zz=z+.0028*cos(8*th)*(1-t)**5
            vs.append((xx,yy,zz));u=(sin(th)*rad/.124+1)*.5;v=(cos(th)*rad/.124+1)*.5;uv.append((.045+u*.91,.05+v*.90))
    for j in range(nosec):
        for i in range(segs):
            a=j*(segs+1)+i;fa.append((a,a+1,a+segs+2,a+segs+1))
    ob=object_mesh('旧铁钵盔 · hammered bowl',vs,fa,uv,hatT,L,[headw(p) for p in vs],0,True);recalc(ob.data);solidify(ob,.0055,.0013);objs.append(ob)
    # brim rolled outward, hand forged thickness, concave-up well rounded edge
    for zz,br,bt,m in [(1.736,.125,.009,iron),(1.7345,.131,.004,iron),(1.729,.131,.003,steel),(1.749,.121,.006,brass)]:
        v=[];f=[];tex=[]
        for i in range(segs+1):
            th=2*pi*i/segs;r=br*(1+.009*sin(6*th)+.004*sin(th*13));z=zz+(.004*cos(4*th)+.0018*sin(th*7+.1));v+= [(r*.97*sin(th),.009+r*1.052*cos(th),z+.003),(r*.97*sin(th),.009+r*1.052*cos(th),z+.003+bt)];tex+=[(i/segs,.15),(i/segs,.83)]
        for i in range(segs):f.append((2*i,2*i+2,2*i+3,2*i+1));f.append((2*i+1,2*i+3,2*i+2,2*i))
        ob=object_mesh('盔沿 · rolled iron lip',v,f,tex,m,L,[{'head':1}]*len(v),0,True);recalc(ob.data);solidify(ob,.003);objs.append(ob)
    # low finial with stepped turned brass base, golden bead and dark rim
    finZ=hatz+.131
    rr=[(0,.025),(.012,.025),(.016,.018),(.017,.016),(.028,.013),(.041,.012),(.047,.016),(.054,.018),(.064,.014),(.071,.006),(.074,0.002)]
    ob=tube_mesh([(finZ+z,r,r,0,.012) for z,r in rr],32,'盔顶铜摩尼珠',brass,(0,0,1,1),True,L,lambda p:{'head':1},0,.025);objs.append(ob)
    # flanging rib line at finial base
    rim=[(finZ+.002,.028,.028,0,.012),(finZ+.008,.029,.029,0,.012),(finZ+.013,.026,.026,0,.012)]
    ob=tube_mesh(rim,32,'盔顶座',iron,(0,0,1,1),False,L,lambda p:{'head':1},0,.015);objs.append(ob)
    # chain of articulated browguard protectors, four descending rings of tiny riveted dark iron squares
    # curved strips intentionally gently bell outward
    for layer in range(5):
        basez=1.739-layer*.025; nx=91;ny=5;v=[];uv=[];f=[]
        for j in range(ny+1):
            t=j/ny;z=basez-t*(.003+.023+(.004 if layer==0 else 0));fl=.015+.002*layer
            for i in range(nx+1):
                th=radians(-175+ t*0 +335*i/nx) +pi # behind ear, centered around nape
                rad=.110+layer*.0048 +t*fl +.0032*sin(th*24+layer)
                x=rad*sin(th)*.91;y=.019-rad*cos(th)*1.00 + .015*max(0,-cos(th))
                zz=z+.0024*sin(th*11+layer*.61)+.002*cos(th*5+2*j)
                v.append((x,y,zz));uv.append(((.62+.38*(.5+.5*cos(th)+.16*t)),(.985-t*.174-.055*(layer%2)*0)))
        for j in range(ny):
            for i in range(nx):
                a=j*(nx+1)+i;f.append((a,a+nx+1,a+nx+2,a+1))
        ob=object_mesh('顿项 · riveted neck lames '+str(layer),v,f,uv,hatT,L,[{'head':1}]*len(v),0,True);recalc(ob.data);solidify(ob,.004,.0012);objs.append(ob)
        # alternating iron join straps & brass stitch studs (placed as small spheres to be visible even in extreme profile)
        for i in [11,26,40,52,64,78,89]:
            th=radians(-175+335*i/nx)+pi;rad=.110+layer*.0048+.012+.003*sin(th);pt=(rad*sin(th)*.91,.019-rad*cos(th)*1+.015*max(0,-cos(th))-0.002,basez-.008)
            ob=ellipsoid('顿项暗铆',pt,(.0048,.0042,.0048),brass if i%3==0 else iron,L,5,8,weights={'head':1});objs.append(ob)
    # ear flaps longer narrow side protectors, slightly carved scale surface; part of shell.
    for s in (-1,1):
        th0=(-pi/2 if s>0 else pi/2);vs=[];uv=[];fa=[]
        for j in range(18):
            t=j/17;z=1.747-t*.143
            for i in range(6):
                a=th0+s*(.31+.84*i/5)+.035*t;rx=.119+.025*t;ry=.128+.006*t
                x=rx*sin(a);y=.014+ry*cos(a)
                vs.append((x,y,z+.004*sin(a*10+t*8)));uv.append((.62+(.13+.07*i),.92-.15*t+.035*sin(j*.8)))
        for j in range(17):
            for i in range(5):
                q=j*6+i;fa.append((q,q+6,q+7,q+1))
        ob=object_mesh('盔耳护片',vs,fa,uv,hatT,L,[{'head':1}]*len(vs),0,True);recalc(ob.data);solidify(ob,.004,.0014);objs.append(ob)
    # Suspension ties: two knotted brown cords on the side and below helmet, tucked under scarf
    for s in (-1,1):
        rows=[(1.385,.005,.005,s*.106,-.081),(1.429,.0047,.005,s*.089,-.123),(1.48,.0043,.004,s*.084,-.122),(1.53,.0035,.0035,s*.104,-.082),(1.58,.0035,.0035,s*.119,-.041)]
        wts=lambda p:{'head':ramp(1.43,1.48,p.z),'neck02':.48*(1-ramp(1.43,1.48,p.z)),'neck01':.52*(1-ramp(1.43,1.48,p.z))}
        ob=tube_mesh(rows,10,'盔絷',leatherdark,(0,0,1,1),False,L,wts,50,.035);objs.append(ob);ob=ellipsoid('盔絷打结',(s*.085,-.118,1.471),(.013,.011,.010),leatherdark,L,6,12,weights={'head':.75,'neck02':.25});objs.append(ob)
    return objs

def build_sheathed_dao(arm):
    # A plain Ming-style single-edged waist saber suspended on the wearer's left hip. All parts are separate for editing.
    objs=[];L=GC
    # local longitudinal axis: tip low-right, grip rises above left hip. Rotated along body side.
    pivot=Vector((-.171,-.033,.765));axis=Vector((-.145,-.108,-.635)).normalized();upw=-axis;sideaxis=Vector((axis.z,0,-axis.x)).normalized();normal=sideaxis.cross(axis).normalized()
    def w(p):
        # mostly belt; tip articulated with near thigh by half weight to move when stride
        it=ramp(.19,.82,(p-pivot).dot(axis)/.635);sf='.R';return {'root':.78+.22*(1-it),'upperleg01'+sf:.22*(1-it),'upperleg02'+sf:.14*it}
    def along(name,t0,t1,r0,r1,th0,th1,m,rounding=10,cap=True,uvscale=3):
        # oval and slightly curved crosssection; t in metres from pivot along down axis
        vs=[];uv=[];fa=[];n=24
        for i in range(rounding+1):
            t=t0+(t1-t0)*i/rounding;r=r0+(r1-r0)*i/rounding;th=th0+(th1-th0)*i/rounding
            for j in range(n+1):
                a=2*pi*j/n;bend=sin(a)*(r*.24+.05*t*t)
                p=pivot+axis*t+sideaxis*(r*cos(a))+normal*(th*sin(a)+bend)
                vs.append(tuple(p));uv.append((j/n*uvscale,i/rounding*uvscale))
        for i in range(rounding):
            for j in range(n):
                a=i*(n+1)+j;fa.append((a,a+n+1,a+n+2,a+1))
        if cap:fa.extend([tuple(reversed(range(n+1))),tuple(rounding*(n+1)+j for j in range(n+1))])
        ob=object_mesh(name,vs,fa,uv,m,L,[w(Vector(p)) for p in vs],0,True);return ob
    # gently curved lacquered sheath, brass throat / suspension / scabbard chape. Total 0.72m.
    scmat=mat('刀鞘 · 熟漆与木纹',str(ASSET/'maps/oak_wood_planks.jpg'),(.106,.073,.053),.04,.48,.24)
    sc=along('刀鞘 · 曲木胎',.115,.748,.027,.012,.024,.008,darkwood,25);solidify(sc,.006,.002);objs.append(sc)
    objs.append(along('鞘尾铜彗',.71,.759,.0145,.009,.009,.006,brass,12));objs.append(along('鞘口铜吞',.095,.148,.0305,.029,.025,.024,brass,9))
    for t,r,th in [(.245,.031,.023),(.368,.029,.021),(.495,.027,.018),(.625,.023,.014)]:
        objs.append(along('胡铜鞘箍',t,t+.023,r+.0018,r+.0005,th+.0017,th+.0007,brass,7))
    for t in [.245,.368,.495,.625]:
        ax=axis;pt=pivot+ax*t+normal*(.024);ob=ellipsoid('刀鞘铜钉',tuple(pt),(.006,.006,.006),brass,L,5,10,weights={'root':.78,'upperleg01.R':.22});objs.append(ob)
    # wrapping bands on sheath: stacked small rings of old leather cord
    for k in range(9):
        t=.39+k*.007
        ob=along('鞘口缠绳',t,t+.0055,.031,.031,.023,.023,leatherdark,2,False);objs.append(ob)
    # tsuba guard · ornamental oval brass collar (3 disks, chiselled rim)
    for k,(t,rad) in enumerate([(.088,.047),(.097,.047),(.103,.042),(.080,.040)]):
        ob=along('护手铜镡',t,t+.008,rad-.008,rad-.008,.036,.036,brass,4);objs.append(ob)
    # grip wrapped around a hexagonal wood core; tightly spaced overlapping dark leather turns with bright edge highlights
    core=along('刀柄 · 硬木',-.068,.094,.019,.019,.016,.017,leatherdark,11);objs.append(core)
    for k in range(19):
        t=-.066+k*.0082
        ob=along('刀柄缠革',t,t+.0075,.0215-.003*t,.0215-.003*(t+.007),.0188,.0188,leather,2,False);objs.append(ob)
    # ring pommel brass with inner opening, riveted through peg
    for a in range(32):
        ang0=2*pi*a/32;ang1=2*pi*(a+1)/32;v=[]
        for i in range(11):
            an=2*pi*i/10
            for aa in (ang0,ang1):
                rr=.014;rad=.025
                p=pivot+axis*(-.080)+sideaxis*(rad*cos(aa)+rr*cos(an)*cos(aa))+normal*(rr*sin(an))
                v.append(tuple(p))
        face=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(10)]
        ob=object_mesh('环首',v,face,None,brass,L,[w(Vector(p)) for p in v],0,True);objs.append(ob)
    return objs
