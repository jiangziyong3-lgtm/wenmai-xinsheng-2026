// 居庸关关城所在的山谷：地形、道路、关沟河、两侧山脊上的长城、南北两座关门（城台、券门门洞、城楼、两边城墙）、沿路的院落。
// 怎么用：index.html 在 scene.js 之前引入。scene.js 调 landscape() 把东西摆进 street；town.js 每走一步用 valleySolid(x,z) 判断能不能走。
// 尺寸：关门和城墙按“米”写在下面的 GATE 里，乘 M（1 米 = M 单位）摆进去；M 从人物模型的身高换算，人物是真人身高。
// 出生点：SPAWN_GATE 那座关门的正前方（关里一侧）SPAWN_DIST 米、面朝城门；关城摆好以后在 landscape() 末尾设 town.js 的 p。
// 给开场镜头用：window.YONG_GATE = { x, z, width, height, facing, ... }，单位和 town.js 一样（x 东西，z 南北，y 向上）；
//   facing 是 scene.js 里 yaw 的值：站在出生点用这个 yaw，镜头正对城门（镜头朝 sin(yaw), -cos(yaw)）。
// Modern geography informs the arrangement. Coordinates outside the core are illustrative.
const roadX=z=>849-1450*(Math.max(0,Math.abs(z-550)-800)/10800)**2
const riverX=z=>4480-2200*((z-550)/11600)**2
const westLine=[[-2100,-11000],[-6600,-9700],[-8900,-7500],[-13200,-7200],[-15600,-3800],[-16700,-1100],[-15400,1200],[-17000,3100],[-13000,5700],[-12600,8100],[-7200,10500],[-2200,12100]]
const eastLine=[[6400,-11000],[8250,-8300],[12300,-6850],[13200,-4050],[14700,-2400],[13500,500],[15000,1900],[11900,5200],[12100,8100],[8100,10100],[6400,12100]]
const POI=[['北关',roadX(-11000),-11000],['云台',roadX(3100),3100],['南关',roadX(12100),12100],['关市',900,550],['西山敌楼',-15600,-3800],['东山敌楼',13500,500],['校场',-1060,-4520]]

// 1 米 = M 单位。人物模型从头顶到脚底 1014 个图样像素，身高 cm 厘米时缩放 cm×0.000356（guard.js、roster.js），
// 所以 1 米 = 1014×0.000356×100 ≈ 36.1 单位（主人公模型约 1.77 米；arch.js 的云台也是 36 单位一米）。
const M=1014*.000356*100
// 关门和城墙的尺寸，单位：米。
const GATE={
 platformH:13.4, // 城台高
 platformW:34,   // 城台面宽，顺着城墙的方向
 platformD:22,   // 城台进深，也就是门洞长
 batter:.06,     // 城台两侧收分：每高 1 米往里收多少米
 doorW:6.0,      // 门洞宽
 doorH:7.2,      // 门洞高，地面到券顶；半圆券
 towerW:22,      // 城楼面阔（五间）
 towerD:12,      // 城楼进深
 towerH:21,      // 城楼高，城台面到屋脊
 wallH:13.4,     // 城墙高，地面到墙顶走道
 wallTop:5.7,    // 城墙顶宽
 wallBase:8.0,   // 城墙底宽
 merlonH:1.6,    // 垛口墙高（外侧），走道面算起
 parapetH:1,     // 宇墙高（内侧矮墙）
}
// 城台和城墙顶下的砖檐：两层砖，每层 [下沿, 上沿, 挑出墙面多少]，高度从墙顶算起（往下是负的），单位已乘过 M
const CORNICE=[[-.3*M,-.15*M,.07*M],[-.15*M,-.01*M,.14*M]]
const SPAWN_GATE='南关' // 出生点在哪座关门前：'南关' 或 '北关'；以后照做决定的人的照片改
const SPAWN_DIST=19     // 出生点离城台关里那一面多少米：眼前是门洞和两边的门军，开场镜头抬头是整座城台和城楼
const GATE_Z={北关:-11000,南关:12100},WALL_X=[-2100,6400] // 两道关墙的南北位置和东西两端（和山脊长城的端点对上）
window.YONG_GATE=(()=>{
 const z=GATE_Z[SPAWN_GATE],x=roadX(z),inward=-Math.sign(z),face=z+inward*GATE.platformD*M/2
 return {name:SPAWN_GATE,x,z,width:GATE.platformW*M,height:(GATE.platformH+GATE.towerH)*M,depth:GATE.platformD*M,
  platformHeight:GATE.platformH*M,door:{width:GATE.doorW*M,height:GATE.doorH*M},facing:z>0?Math.PI:0,face,
  spawn:{x,z:face+inward*SPAWN_DIST*M},M}
})()
// 门军：people.js 里带 post 的两人，站在出生那座关门关里一面的门洞口两边（门边往外 0.6 米、离墙 1.4 米），不走动。
// scene.js 让离主人公远的人朝关里站着（南关朝北、北关朝南），走近了转过来看他。
// roster.js 只给原来 20 人配了身形，这两人按序号补上：服装用两个穿甲军士的那两套（槽 19、16），身高 177、172 厘米。
const GUARD_LOOK=[[19,177,1.04,.96,31,690],[16,172,.98,1,56,640]]
people.filter(n=>n.post).forEach((n,k)=>{
 const g=window.YONG_GATE,id=people.indexOf(n)
 if(!roster[id])roster[id]=GUARD_LOOK[k%GUARD_LOOK.length]
 n.x=g.x+n.post*(GATE.doorW/2+.6)*M;n.y=g.face-Math.sign(g.z)*1.4*M
})
// 门军手里各拄一杆枪（枪尾着地，2.6 米），立在离门洞远的那只手边。挂在人物的根节点上，人转身枪跟着转。
// landscape() 末尾排上，等 scene.js 把人物（cast）建好再挂。
function postSpears(){
 if(typeof cast==='undefined')return
 const tip=new T.ConeGeometry(.5,1,6),out=Math.sign(window.YONG_GATE.z),len=2.4*M
 for(const n of people){
 if(!n.post)continue
 const id=people.indexOf(n),a=cast[id+1],look=roster[id];if(!a||!look)continue
 a.r.rotation.y=out>0?Math.PI:0 // 一开始就朝关里站好，免得开场时原地转半圈
 const x=-n.post*out*172*look[1]*.000356*look[2] // 手离身体中线多远：肩宽 172 图样像素 × 身高缩放 × 肩宽系数
 for(const o of [part(a.r,x,len/2,2.5,1.3,len,1.3,wood,round),part(a.r,x,len+.12*M,2.5,1.7,.24*M,1.7,0x616467,tip)])o.castShadow=true
 }
}

function groundY(x,z){
 const u=x<0?(-2100-x)/14800:(x-6400)/8800,m=clamp(u,0,1),h=m*m*(3-2*m)
 return h*(x<0?6200:4100)+h*(1-h)*(420*Math.sin(z*.0019+x*.0013)+250*Math.sin(z*.0043-x*.0021))
}
function valleySolid(x,z){
 if(Math.abs(z-3100)<315&&Math.abs(x-roadX(3100))>88&&Math.abs(x-roadX(3100))<540)return true
 if(Math.abs(x-riverX(z))<490&&Math.min(Math.abs(z+4800),Math.abs(z-5300))>100)return true
 return compounds.some(([a,b])=>Math.abs(x-a)<202&&Math.abs(z-b)<144)||gateSolid(x,z)
}
// 关门的碰撞：门洞里能走；城台、两边城墙走不过去（多留 0.6 米，算人的身宽）
function gateSolid(x,z){
 const pad=.6*M
 for(const z0 of [GATE_Z.北关,GATE_Z.南关]){
 const dz=Math.abs(z-z0);if(dz>GATE.platformD*M/2+pad)continue
 const dx=Math.abs(x-roadX(z0))
 if(dx<GATE.doorW*M/2-pad)return false
 if(dx<GATE.platformW*M/2+pad)return true
 if(dz<GATE.wallBase*M/2+pad&&x>WALL_X[0]-pad&&x<WALL_X[1]+pad)return true
 }
 return false
}
const compounds=[]
function landscape(){
 const grid=new T.PlaneGeometry(41000,28000,256,186);grid.rotateX(-Math.PI/2)
 const at=grid.attributes.position
 for(let j=0;j<at.count;j++)at.setY(j,groundY(at.getX(j),at.getZ(j))-.8)
 grid.computeVertexNormals()
 const floor=new T.Mesh(grid,surface(3,136,95,0x837b70));floor.receiveShadow=true;street.add(floor)
 function run(x1,z1,x2,z2,width,thick,h,mat){
 const dx=x2-x1,dz=z2-z1,o=part(street,(x1+x2)/2,h,(z1+z2)/2,width,thick,Math.hypot(dx,dz)+3,0xffffff)
 o.rotation.y=Math.atan2(dx,dz);o.material=mat;return o
 }
 for(let z=-11000;z<12100;z+=150){
 run(roadX(z),z,roadX(z+150),z+150,270,1,-.28,surface(2,1.7,1,0xb6b1a6))
 run(riverX(z),z,riverX(z+150),z+150,970,1,.1,surface(3,3,1,0x426982))
 }
 for(let z of [-4800,5300]){
 const x=riverX(z)
 run(roadX(z),z,6400,z,210,2,.2,surface(2,1,20,0xaeb4b6))
 for(let s of [-1,1])for(let j=-5;j<=5;j++){
 part(street,x+100*j,26,z+s*105,12,52,12,wood);part(street,x+100*j,43,z+s*105,103,7,7,wood)
 }}
 function curtain(line){
 for(let k=1;k<line.length;k++){
 const [a,b]=line[k-1],[x,z]=line[k],steps=Math.ceil(Math.hypot(x-a,z-b)/150)
 for(let j=0;j<steps;j++){
 const X=a+(x-a)*j/steps,Z=b+(z-b)*j/steps,dx=(x-a)/steps,dz=(z-b)/steps,h=groundY(X,Z),h2=groundY(X+dx,Z+dz)
 const piece=run(X,Z,X+dx,Z+dz,144,382,(h+h2)/2+22,surface(0,1.3,3))
 piece.rotation.order='YXZ';piece.rotation.x=-Math.atan2(h2-h,Math.hypot(dx,dz))
 for(let s of [-1,1])part(street,X+s*55*Math.cos(piece.rotation.y),h+233,Z-s*55*Math.sin(piece.rotation.y),26,45,92,0x606562).rotation.y=piece.rotation.y
 }
 const top=groundY(x,z);part(street,x,top+168,z,270,356,279,0x757575).material=surface(0,3,3)
 for(let a=-2;a<=2;a++)for(let d of [-1,1])part(street,x+a*53,top+365,z+d*127,32,40,22,0x5b5e5b)
 }}
 curtain(westLine);curtain(eastLine)
 // 北关两头原来没有敌台，关墙和山脊长城在这里接上，补一座和山脊上一样的
 for(const x of WALL_X){
 const top=groundY(x,GATE_Z.北关);part(street,x,top+168,GATE_Z.北关,270,356,279,0x757575).material=surface(0,3,3)
 for(let a=-2;a<=2;a++)for(let d of [-1,1])part(street,x+a*53,top+365,GATE_Z.北关+d*127,32,40,22,0x5b5e5b)
 }
 for(const name of ['北关','南关'])yongGate(name)
 cloudPlatform(roadX(3100),3100)
 for(let z=-9750;z<11200;z+=680){
 if(Math.abs(z)<1600||Math.abs(z-3100)<780||Math.min(Math.abs(z+4800),Math.abs(z-5300))<420)continue
 for(let s of [-1,1]){
 if(rand()<.22)continue
 const x=roadX(z)+s*(405+rand()*412),r=group(street,x,0,z)
 r.rotation.y=-s*Math.PI/2;compounds.push([x,z])
 part(r,0,67,0,315,136,237,wood).material=surface(0,3,1.3)
 tileRoof(r,310,275,135)
 part(r,0,47,122,58,94,8,wood)
 for(let x of [-95,95]){part(r,x,65,122,62,52,6,0x231e1c);for(let k=-3;k<=3;k++)part(r,x+8*k,65,127,3,53,4,wood)}
 }}
 // Crossed cutouts share a single material and are batched by scene.js.
 let forestSeed=47
 const forestRand=()=>((forestSeed=forestSeed*16807%2147483647)/2147483647)
 const sheet=document.createElement('canvas');sheet.width=384;sheet.height=640
 const brush=sheet.getContext('2d')
 function twig(x,y,u,v,width,color){
  brush.lineWidth=width;brush.strokeStyle=color;brush.beginPath();brush.moveTo(x,y);brush.lineTo(u,v);brush.stroke()
 }
 twig(192,635,192,20,9,'#463c31')
 for(let i=0;i<135;i++){
  const f=forestRand(),y=23+f*488,side=i%2?1:-1,len=side*(8+f*161)*(.42+forestRand()*.58)
  const sag=12+f*47,tone=['#23342f','#2c3e35','#394c42','#415047'][i%4]
  twig(192,y,192+len,y+sag,3,tone)
  for(let j=0;j<38;j++){
   const t=forestRand(),x=192+len*t,v=y+sag*t+forestRand()*11
   twig(x,v,x+side*(4+forestRand()*19),v-forestRand()*(18+27*f),2+forestRand()*3,tone)
  }
 }
 const pineGeo=new T.PlaneGeometry(1,1),pineMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(sheet),side:T.DoubleSide,alphaTest:.32})
 for(let j=0;j<480;j++){
 const x=(rand()-.51)*32500,z=rand()*21600-10300
 if(x>-1800&&x<6100)continue
 const h=groundY(x,z),height=170+110*forestRand()
 for(let k=0;k<2;k++){
  const pine=new T.Mesh(pineGeo,pineMat)
  pine.scale.set(height*.63,height,1);pine.position.set(x,h+height*.44,z)
  pine.rotation.y=j*2.39+k*Math.PI/2;street.add(pine)
 }
 }
 // 出生点：关城摆好以后放到 SPAWN_GATE 正前方；scene.js 跑完再把镜头转向城门（yaw 是 scene.js 里的，那时才有）
 const s=window.YONG_GATE.spawn;p.x=s.x;p.y=s.z
 queueMicrotask(()=>{if(typeof yaw==='number')yaw=window.YONG_GATE.facing})
 queueMicrotask(postSpears)
}

// ===== 关门：城台（砖砌、两侧收分、半圆券门洞）+ 城台上的重檐歇山城楼 + 两边城墙。尺寸都从 GATE（米）乘 M 来 =====
let gateKit=null
function yongGate(name){
 const z0=GATE_Z[name],cx=roadX(z0),out=Math.sign(z0)
 const W=GATE.platformW*M,D=GATE.platformD*M,H=GATE.platformH*M,r=GATE.doorW*M/2,spring=(GATE.doorH-GATE.doorW/2)*M
 const K=gateKit||(gateKit=buildGateKit())
 const G=group(street,cx,0,z0);if(out<0)G.rotation.y=Math.PI // 本地 +z 朝关外
 for(const [geo,mat,y,z] of K.meshes){const o=new T.Mesh(geo,mat);o.position.set(0,y||0,z||0);G.add(o)}
 const B=(x,y,z,w,h,d,mat,geo)=>{const o=part(G,x,y,z,w,h,d,mat&&mat.isMaterial?0xffffff:mat,geo);if(mat&&mat.isMaterial)o.material=mat;return o}
 // 条石基座、券脸两侧的立柱石、门洞地面、开着的两扇城门
 // 基座里侧比门洞墙面凸出 4 厘米（和墙面在同一个面上会来回闪）；立柱石从城台面往外贴，不伸进门洞；
 // 门洞地面比门前广场高 3 厘米（两个面叠在门槛那一条上也会闪）
 const plinth=surface(2,6,.5,0xc4bcae),stone=surface(2,.5,2,0xc9c2b5),pin=r-.04*M,pout=W/2+.3*M
 for(const s of [-1,1]){
 B(s*(pin+pout)/2,.6*M,0,pout-pin,1.2*M,D+.6*M,plinth)
 for(const f of [-1,1])B(s*(r+.4*M),spring/2,f*(D/2+.07*M),.8*M,spring,.14*M,stone)
 B(s*(r-.16*M),(spring-.2*M)/2,D/2-1.3*M-r/2,.26*M,spring-.2*M,r-.1*M,wood).rotation.y=s*.04
 }
 B(0,1.3,0,2*r,1,D+.4*M,surface(2,1.4,6,0xa9a59d))
 // 门额：北关、南关两块牌子，两面各一块（匾上的字照旧，不加别的）
 for(const f of [-1,1]){const sign=label(G,name,0,spring+r+1.55*M,f*(D/2+.08*M),3.6*M);if(f<0)sign.rotation.y=Math.PI}
 // 城台顶：外侧垛口墙，内侧和两侧宇墙
 const topW=W-2*H*GATE.batter
 parapets(G,-topW/2,topW/2,H,D/2,1,true)
 parapets(G,-topW/2,topW/2,H,-D/2,-1,false)
 for(const s of [-1,1])B(s*(topW/2-.22*M),H+GATE.parapetH*M/2,0,.44*M,GATE.parapetH*M,D-1.2*M,K.brickS)
 // 城台顶下的砖檐：两层砖，上层比下层多挑出一点，绕城台四面。和底下的条石基座一起，把城台面分出上下几段
 const t2=topW/2
 for(const [y1,y2,p] of CORNICE){
 for(const f of [-1,1])slab(G,-t2-p,t2+p,H+y1,H+y2,f*(D/2-.05*M),f*(D/2+p),0)
 for(const s of [-1,1])slab(G,s*(t2-.05*M),s*(t2+p),H+y1,H+y2,-D/2+.05*M,D/2-.05*M,0)
 }
 gateTower(G,H)
 // 两边城墙：从山脚的长城端点一直接进城台里面一点（城台收分，墙头要埋进去）
 const inset=(W/2-H*GATE.batter-.4*M)
 wallRun(z0,out,WALL_X[0],cx-inset);wallRun(z0,out,cx+inset,WALL_X[1])
 // 城墙两面：墙顶下同样两层砖檐（从城台砖檐外沿接出去），墙脚一道条石（从城台基座外沿接出去），墙面也分出上下几段
 const wt=GATE.wallTop*M/2,wb=GATE.wallBase*M/2,wh=GATE.wallH*M,ce=t2+CORNICE[1][2]
 for(const [x1,x2,b1,b2] of [[WALL_X[0],cx-ce,WALL_X[0],cx-pout],[cx+ce,WALL_X[1],cx+pout,WALL_X[1]]])for(const f of [-1,1]){
 for(const [y1,y2,p] of CORNICE)slab(street,x1,x2,wh+y1,wh+y2,z0+f*(wt-.05*M),z0+f*(wt+p),0)
 slab(street,b1,b2,-1,1.2*M,z0+f*(wb-.2*M),z0+f*(wb+.3*M),2)
 }
 // 关里一侧城门前的石铺广场，出生点就在这上面
 const fw=40*M,fd=46*M,face=z0-out*D/2
 part(street,cx,.3,face-out*fd/2,fw,1,fd,0xffffff).material=surface(2,10,11,0xb3aea4)
}
// 两座关门共用的几何体和材质（只建一次）
function buildGateKit(){
 const W=GATE.platformW*M,D=GATE.platformD*M,H=GATE.platformH*M,r=GATE.doorW*M/2,spring=(GATE.doorH-GATE.doorW/2)*M,b=GATE.batter
 const uvGen={ // 贴图按真实尺寸铺：竖着的面砖缝横着走，平的面按 x、z 铺
 generateTopUV:(g,v,a,b2,c)=>[a,b2,c].map(i=>new T.Vector2(v[i*3],v[i*3+1])),
 generateSideWallUV:(g,v,a,b2,c,d)=>{const flat=Math.abs(v[a*3+1]-v[b2*3+1])<Math.abs(v[a*3]-v[b2*3])
 return [a,b2,c,d].map(i=>flat?new T.Vector2(v[i*3],v[i*3+2]):new T.Vector2(v[i*3+2],v[i*3+1]))}
 }
 const brick=surface(0,1/(2*M),1/(1.8*M),0xd9d4cb),lining=surface(0,1/(2*M),1/(1.8*M),0x8a857d)
 // 城台：外形是梯形（两侧收分），底下挖出半圆券门洞，顺着门洞方向拉出进深
 const sh=new T.Shape()
 sh.moveTo(-W/2,0);sh.lineTo(-r,0);sh.lineTo(-r,spring);sh.absarc(0,spring,r,Math.PI,0,true);sh.lineTo(r,0);sh.lineTo(W/2,0);sh.lineTo(W/2-H*b,H);sh.lineTo(-W/2+H*b,H);sh.lineTo(-W/2,0)
 const body=new T.ExtrudeGeometry(sh,{depth:D,bevelEnabled:false,curveSegments:20,UVGenerator:uvGen});body.translate(0,0,-D/2)
 const [outer,vault]=splitGeo(body,(x,y)=>Math.abs(x)<r+1&&y<spring+r+1)
 // 券脸：门洞口一圈凸出来的砖券
 const ring=new T.Shape();ring.absarc(0,0,r+.8*M,0,Math.PI,false);ring.absarc(0,0,r,Math.PI,0,true)
 const face=new T.ExtrudeGeometry(ring,{depth:.14*M,bevelEnabled:false,curveSegments:20,UVGenerator:uvGen})
 const arch=surface(2,1/(1.6*M),1/(1.6*M),0xc9c2b5)
 const meshes=[[outer,brick],[vault,lining],[face,arch,spring,D/2],[face,arch,spring,-D/2-.14*M]]
 const brickS=surface(0,4,.6,0xd2cdc4)
 return {meshes,brickS,roofMat:roofMaterial(),lattice:latticeMaterial(),gable:(()=>{const m=surface(1,3,1.2,0xa86a55);m.side=T.DoubleSide;return m})()}
}
// 按三角形中心把一个几何体分成两份（test 为真的放第二份），用来给门洞里换深一点的材质
function splitGeo(geo,test){
 const P=geo.attributes.position.array,U=geo.attributes.uv.array,pos=[[],[]],uv=[[],[]]
 for(let i=0;i<P.length;i+=9){
 const k=test((P[i]+P[i+3]+P[i+6])/3,(P[i+1]+P[i+4]+P[i+7])/3,(P[i+2]+P[i+5]+P[i+8])/3)?1:0
 for(let j=0;j<9;j++)pos[k].push(P[i+j])
 for(let j=0;j<6;j++)uv[k].push(U[i/3*2+j])
 }
 return pos.map((p,k)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv[k],2));g.computeVertexNormals();return g})
}
// 一条横着的砖或条石：x、y、z 各给两头（顺序不论）。idx 0 是砖（一块贴图 2 米 × 1.8 米），2 是条石（2.4 米见方，和城台基座一样）
function slab(parent,x1,x2,y1,y2,z1,z2,idx){
 const w=Math.abs(x2-x1),h=Math.abs(y2-y1),d=Math.abs(z2-z1),tu=idx===2?2.4*M:2*M,tv=idx===2?2.4*M:1.8*M
 if(w<1||h<.1||d<.1)return null
 const o=part(parent,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,w,h,d,0xffffff)
 o.material=surface(idx,+(Math.max(w,d)/tu).toFixed(2),+(h/tv).toFixed(3),idx===2?0xc4bcae:0xc9c3b9);return o
}
// 墙头：外侧垛口墙（下半截连着，上半截一个个垛子），内侧宇墙。z 是墙边，dir 是往外的方向
function parapets(parent,x1,x2,y,z,dir,crenel){
 const len=x2-x1,th=(crenel?.55:.44)*M,zc=z-dir*th/2,mat=gateKit.brickS
 if(!crenel){const o=part(parent,(x1+x2)/2,y+GATE.parapetH*M/2,zc,len,GATE.parapetH*M,th,0xffffff);o.material=mat;return}
 const low=1*M,o=part(parent,(x1+x2)/2,y+low/2,zc,len,low,th,0xffffff);o.material=mat
 const pitch=1.9*M,n=Math.max(1,Math.floor(len/pitch)),gap=(len-n*pitch)/2
 for(let i=0;i<n;i++)part(parent,x1+gap+(i+.5)*pitch,y+low+(GATE.merlonH*M-low)/2,zc,1.45*M,GATE.merlonH*M-low,th,0x6f7070).material=gateKit.merlon||(gateKit.merlon=surface(0,.75,.45,0xd2cdc4))
}
// 一段城墙：截面是梯形（底宽 wallBase、顶宽 wallTop），顺着 x 从 xa 拉到 xb；墙头外侧垛口、内侧宇墙
function wallRun(z0,out,xa,xb){
 if(xb-xa<1)return
 const h=GATE.wallH*M,bw=GATE.wallBase*M/2,tw=GATE.wallTop*M/2,sh=new T.Shape()
 sh.moveTo(-bw,0);sh.lineTo(bw,0);sh.lineTo(tw,h);sh.lineTo(-tw,h);sh.lineTo(-bw,0)
 const uvGen={generateTopUV:(g,v,a,b,c)=>[a,b,c].map(i=>new T.Vector2(v[i*3],v[i*3+1])),
 generateSideWallUV:(g,v,a,b,c,d)=>{const flat=Math.abs(v[a*3+1]-v[b*3+1])<Math.abs(v[a*3]-v[b*3]);return [a,b,c,d].map(i=>flat?new T.Vector2(v[i*3],v[i*3+2]):new T.Vector2(v[i*3+2],v[i*3+1]))}}
 const geo=new T.ExtrudeGeometry(sh,{depth:xb-xa,bevelEnabled:false,UVGenerator:uvGen});geo.rotateY(Math.PI/2)
 const o=new T.Mesh(geo,surface(0,1/(2*M),1/(1.8*M),0xd9d4cb));o.position.set(xa,0,z0);street.add(o)
 parapets(street,xa,xb,h,z0+out*tw,out,true)
 parapets(street,xa,xb,h,z0-out*tw,-out,false)
}
// 城楼：两层，周围廊，一层腰檐 + 顶上歇山顶（重檐歇山）。y0 是城台面高。竖向尺寸按 towerH 等比缩放
function gateTower(G,y0){
 const k=GATE.towerH/15.8,X=GATE.towerW/2,Z=GATE.towerD/2,vd=GATE.towerD/6,CX=X-vd,CZ=Z-vd,Kit=gateKit
 const at=v=>y0+v*k*M,m=v=>v*M
 const LAC=0x7a2c22,TEAL=0x2e4f58,GREEN=0x3d5a4b,TILE=0x3b4144
 const B=(x,y,z,w,h,d,col,geo)=>part(G,x,y,z,w,h,d,col,geo)
 B(0,at(.3),0,m(2*X+1.8),.6*k*M,m(2*Z+1.8),0xffffff).material=surface(2,5,.4,0xbdb6a9) // 台明
 const xs=[-X,...[0,1,2,3,4,5].map(i=>-CX+i*CX*2/5),X]
 const col=(x,z,y1,y2)=>{B(m(x),(y1+y2)/2,m(z),m(.62),y2-y1,m(.62),LAC,round);B(m(x),y1+m(.12),m(z),m(.9),m(.24),m(.9),0x8d8a83,round)}
 for(const x of xs)for(const z of [-Z,Z])col(x,z,at(.6),at(4.6))
 for(const x of [-X,X])for(const z of [-CZ,0,CZ])col(x,z,at(.6),at(4.6))
 // 一层：前后两面隔扇门窗，两山是红墙
 for(const z of [-CZ,CZ])B(0,at(2.6),m(z),m(2*CX),4*k*M,m(.3),0xffffff).material=Kit.lattice
 for(const x of [-CX,CX])B(m(x),at(2.6),0,m(.5),4*k*M,m(2*CZ),0x7a3328)
 // 额枋（青绿）和斗拱带
 band(B,X,Z,at(4.6),at(5.6),TEAL,GREEN)
 // 一层腰檐：从檐柱外 2 米的檐口坡上去，收到二层墙根
 const skirt=roofShell(m(X+2),m(Z+2),m(CX+.1),m(CZ+.1),1.6*k*M,1,m(.55),m(.5),1.25)
 const s1=new T.Mesh(skirt.roof,Kit.roofMat);s1.position.y=at(4.85);G.add(s1);ridges(B,skirt,at(4.85),TILE)
 // 二层：前后隔扇，两山红墙，檐柱在墙线上
 for(const z of [-CZ,CZ])B(0,at(8.05),m(z),m(2*CX),3.7*k*M,m(.3),0xffffff).material=Kit.lattice
 for(const x of [-CX,CX])B(m(x),at(8.05),0,m(.5),3.7*k*M,m(2*CZ),0x7a3328)
 for(const x of [-CX,-CX*.6,-CX*.2,CX*.2,CX*.6,CX])for(const z of [-CZ,CZ])B(m(x),at(8.18),m(z),m(.52),3.45*k*M,m(.52),LAC,round)
 band(B,CX,CZ,at(9.9),at(10.6),TEAL,GREEN)
 // 顶：歇山顶。侧坡停在 0.45 处，上面是山花；坡度前后和两侧一样
 const tb=.45,xe=m(CX+2.4),ze=m(CZ+2.4),rise=4.4*k*M
 const top=roofShell(xe,ze,xe-ze*tb,0,rise,tb,m(.75),m(.7),1.6)
 const s2=new T.Mesh(top.roof,Kit.roofMat);s2.position.y=at(9.8);G.add(s2)
 const g2=new T.Mesh(top.gable,Kit.gable);g2.position.y=at(9.8);G.add(g2);ridges(B,top,at(9.8),TILE)
 // 正脊、正吻
 const yr=at(9.8)+rise,xr=xe-ze*tb
 B(0,yr+.37*k*M,0,2*xr+m(.6),.75*k*M,m(.55),TILE)
 for(const s of [-1,1]){B(s*(xr+m(.1)),yr+.8*k*M,0,m(.5),1.6*k*M,m(.9),0x34393b);B(s*(xr-m(.25)),yr+1.45*k*M,0,m(.6),.35*k*M,m(.55),0x34393b)}
}
// 额枋和斗拱带：上下两道枋子绕一圈，枋子上一排斗拱（一间两朵）
function band(B,X,Z,y1,y2,c1,c2){
 const h=y2-y1,m=v=>v*M
 for(const z of [-Z,Z]){B(0,y1+h*.22,m(z),m(2*X+.5),h*.44,m(.4),c1);B(0,y1+h*.62,m(z),m(2*X+.9),h*.18,m(.55),c2)}
 for(const x of [-X,X]){B(m(x),y1+h*.22,0,m(.4),h*.44,m(2*Z+.5),c1);B(m(x),y1+h*.62,0,m(.55),h*.18,m(2*Z+.9),c2)}
 const n=Math.round(2*X/1.8)
 for(let i=0;i<=n;i++)for(const z of [-Z,Z]){const x=-X+i*2*X/n;B(m(x),y1+h*.86,m(z),m(.5),h*.28,m(.7),0x5b4632);B(m(x),y1+h*.86,m(z)+Math.sign(z)*m(.3),m(.9),h*.12,m(.4),0x4a5a4c)}
 const nz=Math.round(2*Z/1.8)
 for(let i=1;i<nz;i++)for(const x of [-X,X]){const z=-Z+i*2*Z/nz;B(m(x),y1+h*.86,m(z),m(.7),h*.28,m(.5),0x5b4632)}
}
// 一层檐的四面坡（腰檐或歇山顶），檐口在 y=0。单位都已乘过 M。
// xe、ze：檐口半宽、半深；xt、zt：坡顶收到的半宽、半深；rise：檐口到坡顶的高；
// tb：两侧坡停在哪（1 = 四面都收到顶，腰檐；小于 1 = 歇山，侧坡停在这里，上面是山花）；
// lift、flare：檐角起翘的高、往外伸的长；pw：坡面的弯（1 是直坡，越大越凹）。返回坡面、山花、脊线
function roofShell(xe,ze,xt,zt,rise,tb,lift,flare,pw){
 const zl=t=>ze+(zt-ze)*t,xl=t=>t<tb?xe+(xt-xe)*t/tb:xt,yl=t=>rise*t**pw,wt=t=>Math.max(0,1-t/tb)**2
 const front=(s,t)=>{const a=Math.abs(s)**4*wt(t);return [s*xl(t)+Math.sign(s)*flare*a,yl(t)+lift*a,zl(t)+flare*a]}
 const side=(s,t)=>{const a=Math.abs(s)**4*wt(t);return [xl(t)+flare*a,yl(t)+lift*a,s*zl(t)+Math.sign(s)*flare*a]}
 const pos=[],uv=[],idx=[],TL=2.64*M
 function sheet(fn,ns,nt,tEnd,fx,fz,alongX){
 const base=pos.length/3
 for(let j=0;j<=nt;j++)for(let i=0;i<=ns;i++){
 const t=j/nt*tEnd,[x,y,z]=fn(i/ns*2-1,t)
 pos.push(x*fx,y,z*fz);uv.push((alongX?x:z)/TL,(y+(alongX?ze-zl(t):xe-xl(t)))/TL)
 }
 for(let j=0;j<nt;j++)for(let i=0;i<ns;i++){const a=base+j*(ns+1)+i,c=a+ns+1;idx.push(a,c,a+1,a+1,c,c+1)}
 }
 for(const f of [1,-1]){sheet(front,30,12,1,1,f,true);sheet(side,14,Math.max(4,Math.round(12*tb)),tb,f,1,false)}
 const roof=new T.BufferGeometry();roof.setAttribute('position',new T.Float32BufferAttribute(pos,3));roof.setAttribute('uv',new T.Float32BufferAttribute(uv,2));roof.setIndex(idx);roof.computeVertexNormals()
 const hips=[],line=(fn,t0,t1,fx,fz)=>{const q=[];for(let j=0;j<=8;j++){const [x,y,z]=fn(1,t0+(t1-t0)*j/8);q.push([x*fx,y,z*fz])}return q}
 for(const fx of [1,-1])for(const fz of [1,-1]){hips.push(line(front,0,tb,fx,fz));if(tb<1)hips.push(line(front,tb,1,fx,fz))}
 let gable=null
 if(tb<1){ // 山花：两山竖着的三角墙，下边在侧坡顶，上边顺着前后坡
 const g=[],yb=yl(tb),K=8,xg=xt-.05*M
 for(const fx of [1,-1])for(const fz of [1,-1])for(let j=0;j<K;j++){
 const t1=tb+(1-tb)*j/K,t2=tb+(1-tb)*(j+1)/K,A=[fx*xg,yl(t1),fz*zl(t1)],B2=[fx*xg,yl(t2),fz*zl(t2)],C=[fx*xg,yb,fz*zl(t2)],D2=[fx*xg,yb,fz*zl(t1)]
 g.push(...A,...B2,...C,...A,...C,...D2)
 }
 gable=new T.BufferGeometry();gable.setAttribute('position',new T.Float32BufferAttribute(g,3))
 gable.setAttribute('uv',new T.Float32BufferAttribute(g.flatMap((v,i)=>i%3===0?[]:[v/(2*M)]),2));gable.computeVertexNormals()
 }
 return {roof,gable,hips}
}
// 戗脊、垂脊：顺着脊线摆一节节小方块
function ridges(B,shell,y0,col){
 const up=new T.Vector3(0,0,1),dir=new T.Vector3()
 for(const q of shell.hips)for(let j=1;j<q.length;j++){
 const [a,b]=[q[j-1],q[j]];dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const len=dir.length();dir.normalize()
 const o=B((a[0]+b[0])/2,y0+(a[1]+b[1])/2+.18*M,(a[2]+b[2])/2,.42*M,.42*M,len+.1*M,col);o.quaternion.setFromUnitVectors(up,dir)
 }
}
// 瓦面：一垄垄筒瓦（灰瓦），2.64 米一个循环
function roofMaterial(){
 const el=document.createElement('canvas');el.width=el.height=256;const g=el.getContext('2d')
 g.fillStyle='#2b3033';g.fillRect(0,0,256,256)
 for(let i=0;i<8;i++){
 const x=i*32,gr=g.createLinearGradient(x+5,0,x+27,0);gr.addColorStop(0,'#363c3f');gr.addColorStop(.42,'#6a7275');gr.addColorStop(1,'#2a2f31')
 g.fillStyle=gr;g.fillRect(x+5,0,22,256)
 for(let y=(i%2)*16;y<256;y+=32){g.fillStyle='rgba(10,12,14,.45)';g.fillRect(x+5,y,22,2);g.fillStyle='rgba(160,168,170,.18)';g.fillRect(x+6,y+2,20,2)}
 }
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8
 return new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:1,roughness:.88,side:T.DoubleSide})
}
// 隔扇：一间四扇，上半截方格心、下半截裙板，朱红边框
function latticeMaterial(){
 const el=document.createElement('canvas');el.width=256;el.height=256;const g=el.getContext('2d')
 g.fillStyle='#5e2219';g.fillRect(0,0,256,256)
 for(let i=0;i<4;i++){
 const x=i*64
 g.fillStyle='#1e1714';g.fillRect(x+8,12,48,140)
 g.strokeStyle='#8a4632';g.lineWidth=2.5
 for(let a=x+8;a<=x+56;a+=8){g.beginPath();g.moveTo(a,12);g.lineTo(a,152);g.stroke()}
 for(let b=12;b<=152;b+=10){g.beginPath();g.moveTo(x+8,b);g.lineTo(x+56,b);g.stroke()}
 g.fillStyle='#4b1a13';g.fillRect(x+10,166,44,40);g.fillRect(x+10,214,44,32)
 g.fillStyle='#2a1410';g.fillRect(x,0,3,256)
 }
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(5,1)
 return new T.MeshStandardMaterial({map:tex,roughness:.9})
}
