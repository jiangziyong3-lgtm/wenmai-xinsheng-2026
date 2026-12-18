const T=THREE,scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,1,36000),renderer=new T.WebGLRenderer({canvas:c,antialias:true})
const street=new T.Group(),battle=new T.Group(),sky=0xa5b2bb,surface=buildSurfaces()
scene.add(street,battle);scene.background=new T.Color(sky);scene.fog=new T.FogExp2(sky,.000091)
scene.add(new T.HemisphereLight(0xdce6f4,0x9c8b79,1.85))
const sun=new T.DirectionalLight(0xffefd9,2.35);sun.position.set(-500,800,400);scene.add(sun,sun.target);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);Object.assign(sun.shadow.camera,{left:-420,right:420,top:420,bottom:-420,near:10,far:2100});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.6;sun.shadow.bias=-.00025
const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),cone=new T.CylinderGeometry(.32,.5,1,10),orb=new T.SphereGeometry(.5,12,9),mats=new Map()
function part(parent,x,y,z,w,h,d,col,geo=cube){
 if(!mats.has(col))mats.set(col,new T.MeshLambertMaterial({color:col,flatShading:true}))
 const o=new T.Mesh(geo,mats.get(col));o.scale.set(w,h,d);o.position.set(x,y,z);parent.add(o);return o
}
function group(parent,x,y,z){let o=new T.Group();o.position.set(x,y,z);parent.add(o);return o}
function label(parent,s,x,y,z,width){
 const el=document.createElement('canvas');el.width=512;el.height=128;const ctx=el.getContext('2d')
 ctx.fillStyle='#29211a';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#d6ab64';ctx.lineWidth=5;ctx.fillStyle='#ffe5ad';ctx.font='bold 76px SimSun,serif';ctx.textAlign='center';ctx.fillText(s,256,90,485)
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace
 const o=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex}));o.position.set(x,y,z);o.scale.set(width,width/4,1);parent.add(o);return o
}
let seed=17;function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const wood=0x693b29,red=0x693d31,roof=0x394950,gold=0xdca55d
function tileRoof(r,w,d,h){
 for(let side of [-1,1]){
 for(let x=-w/2;x<w/2;x+=7){
 let rib=part(r,x,h+32,side*d*.25,4.5,d*.54,4.5,0x414343,round);rib.rotation.x=-side*1.18
 }
 for(let j=0;j<9;j++){
 const z=side*(j+.5)*d/18,y=h+52-6.5*j+Math.max(0,j-6)**2*1.3
 part(r,0,y,z,w+j*6,8,d/9+2,j%2?roof:0x445760).rotation.x=side*.32
 for(let edge of [-1,1])part(r,edge*(w/2+j*3),y+6,z,8,10,d/9+3,0x677278)
 }
 }
 part(r,0,h+59,0,w+30,10,12,roof)
 for(let side of [-1,1])part(r,side*w/2,h+65,0,20,11,12,roof).rotation.z=side*.47
}
const wind=frontier()
const earth=part(scene,900,-5.1,550,3800,10,2600,0xffffff);earth.material=surface(3,22,15,0x756d64);earth.receiveShadow=true
const road=part(street,900,-1,544,1850,2,352,0xffffff);road.material=surface(2,12,2.5,0xb4b3ae)
for(const [i,b] of houses.entries()){
 let r=group(street,b.x+145,0,b.y+100);if(i>=4)r.rotation.y=Math.PI
 part(r,0,55,0,288,110,196,0xd5b78e).material=i%3===0?surface(0,3,1):surface(3,2,1,0xbbb7ad);part(r,0,8,0,299,16,202,0x716c61).material=surface(0,3,.24)
 for(let x of [-135,-43,43,135]){part(r,x,65,99,9,125,9,red,round);part(r,x,9,99,15,18,15,0x80796d,round)}
 for(let x of [-88,88]){
 part(r,x,59,99,72,56,4,0x302c25)
 for(let j=-32;j<=32;j+=8)part(r,x+j,59,103,3,58,3,wood)
 for(let j=-27;j<=27;j+=13.5)part(r,x,59+j,104,72,3,3,wood)
 if(i%3===2||x<0&&i%2===0)for(let l=0;l<5;l++)part(r,x,38+l*11,108,76,10,4,wood).material=surface(1,1,.32,0x8c897f)
 }
 for(let x of [-18,18]){part(r,x,47,100,35,83,6,wood);part(r,x/3,48,105,3,3,2,0x6b5740,orb)}
 part(r,0,113,103,315,15,16,wood);tileRoof(r,276,254,122);label(r,b.name,0,105,128,61);r.scale.y=[1,.82,.94,1.14,.97,.91,1.04,.85][i]
 for(let x of [-115,115]){part(r,x,16,78,32,32,32,wood);part(r,x,32,78,34,4,34,gold)}
}
function banner(parent,x,z){
 part(parent,x,75,z,3,150,3,wood);part(parent,x+23,120,z,46,64,3,red);part(parent,x+23,120,z,20,20,4,gold).rotation.z=.785
}
const pole=group(street,flag.x,0,flag.y);pole.rotation.y=-1.15;banner(pole,0,0)
for(let i=0;i<30;i++){
 const x=rand()*1800,z=i%2?60:1040
 part(street,x,55,z,12,110,12,wood,round)
 for(let j=0;j<4;j++)part(street,x,90+j*24,z,95-j*14,65,90-j*14,0x3f594b,cone)
}
function batch(root){
 const sets=new Map();root.updateMatrixWorld(true)
 root.traverse(o=>{if(o.isMesh){if(!o.material.map&&[wood,red].includes(o.material.color.getHex()))o.material=surface(1,1,1,0x857a70)
 let key=o.geometry.uuid+(o.material.map?o.material.uuid:'');if(!sets.has(key))sets.set(key,[]);sets.get(key).push(o)}})
 for(let list of sets.values()){
 let mesh=new T.InstancedMesh(list[0].geometry,list[0].material.map?list[0].material:new T.MeshLambertMaterial({flatShading:true}),list.length)
 list.forEach((o,i)=>{mesh.setMatrixAt(i,o.matrixWorld);if(!o.material.map)mesh.setColorAt(i,o.material.color);o.removeFromParent()});mesh.castShadow=mesh.receiveShadow=true;root.add(mesh)
 }
}
for(const [i,b] of houses.entries()){
 const a=i<4?1:-1
 for(let u of [30,254]){
 const x=b.x+u,z=b.y+100+a*111
 part(street,x,13,z,27,26,26,wood,round)
 for(let h of [5,20])part(street,x,h,z,29,3,29,roof,round)
 for(let m=-1;m<=1;m++)part(street,x+m*5,32,z,4,16,4,0xc49b55,round)
 }
}
for(let x of [405,1270,1720]){
 for(let z of [289,800]){
 part(street,x,75,z,9,150,9,wood,round)
 part(street,x,145,z,10,8,88,wood)
 part(street,x,115,z,2,53,70,0x4b3029)
 }
}
encampment();landscape();batch(street)
street.updateMatrixWorld(true)
street.traverse(o=>{if(o.isInstancedMesh){o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false}})
setupRadar()
const cast=[guard(p,-1),...people.map((n,i)=>guard(n,i))]
for(const actor of cast)actor.r.traverse(m=>{if(m.isMesh&&!m.material.transparent){m.castShadow=true;m.receiveShadow=true}})
const walls3=bays.map(x=>{
 const m=part(battle,x,34,302,294,70,57,0x68787a);m.material=surface(0,3,1).clone();m.receiveShadow=true
 for(let j=-2;j<=2;j++)part(battle,x+j*55,80,302,31,25,55,0x788581).material=surface(0,.45,.35)
 return m
})
const deck=part(battle,900,0,575,2000,1,760,0x798082);deck.material=surface(2,13,5,0xa3a9af);deck.receiveShadow=true
const ladder=group(battle,0,0,260)
for(let a of [-18,18])part(ladder,a,56,0,5,150,5,wood)
for(let i=0;i<9;i++)part(ladder,0,i*15,0,41,4,5,gold)
const cistern=group(battle,900,0,735)
for(let row=0;row<4;row++)for(let j=0;j<16;j++){
 const a=(j+row%2*.5)*Math.PI/8,r=row===3?30:29
 const stone=part(cistern,Math.sin(a)*r,4+row*8,Math.cos(a)*r,11.6,7.7,row===3?11:8,0x847c6c)
 stone.rotation.y=a;stone.material=surface(0,.22,.17,0xaba191)
}
part(cistern,0,21,0,52,1,52,0x344950,round)
for(const side of [-1,1]){
 part(cistern,0,44,side*33,5,88,5,0x493223)
 for(const h of [36,76,80])part(cistern,0,h,side*33,5.6,2,5.6,0x231e19)
}
part(cistern,0,85,0,7,7,78,0x503522)
part(cistern,0,66,0,9,84,9,0x664a32,round).rotation.x=Math.PI/2
part(cistern,0,44,0,1,45,1,0x9d8157,round)
for(let j=-5;j<=5;j++)part(cistern,0,66,j*1.3,10,1.1,10,0x94734b,round).rotation.x=Math.PI/2

// Bucket hangs in world space so the handle follows the wrist without inheriting its twist.
const bucket=group(battle,0,0,0),wrist=new T.Vector3()
const tub=new T.Mesh(new T.CylinderGeometry(6.5,5,12,16),surface(1,1,.6,0x977352))
tub.position.y=-13;bucket.add(tub)
for(const y of [-9,-17])part(bucket,0,y,0,y===-9?13.2:11.5,1.2,y===-9?13.2:11.5,0x333330,round)
part(bucket,0,-6.9,0,12,.4,12,0x759ba1,round)
const handle=new T.Mesh(new T.TorusGeometry(6.4,.44,5,18,Math.PI),new T.MeshStandardMaterial({color:0x594738}))
handle.position.y=-6.5;bucket.add(handle)
const drops=new T.InstancedMesh(new T.SphereGeometry(1,5,4),new T.MeshBasicMaterial({color:0xc4e8ee,transparent:true,opacity:.8}),84)
drops.frustumCulled=false;battle.add(drops)
const drop=new T.Object3D(),source=new T.Vector3()
let lastPour=0,splashTime=-1,landing=0
const frost=bays.map(x=>{
 const mat=new T.MeshStandardMaterial({color:0xbce1eb,roughness:.22,transparent:true,opacity:0,depthWrite:false})
 const sheet=new T.Mesh(new T.PlaneGeometry(286,67),mat)
 sheet.position.set(x,35,331);battle.add(sheet);return sheet
})
function drawDefense(){
 const hand=cast[0].r.getObjectByName('RightHand')
 if(hand)hand.getWorldPosition(wrist)
 else wrist.set(p.x+15,39,p.y)
 bucket.visible=!!water&&cast[0].r.visible
 bucket.position.copy(wrist);bucket.rotation.y=gait.face
 bucket.rotation.z=.12*Math.sin(t/battleRate*8)*Math.min(1,gait.actual/100)
 if(lastPour!==pours){
  lastPour=pours;splashTime=t;source.copy(wrist)
  landing=bays.reduce((a,b)=>Math.abs(b-p.x)<Math.abs(a-p.x)?b:a)
 }
 const elapsed=(t-splashTime)/battleRate
 drops.visible=splashTime>=0&&elapsed<.95
 if(drops.visible){
  for(let j=0;j<drops.count;j++){
   const u=clamp((elapsed-j*.003)/.68,0,1),spread=Math.sin(j*83.71)
   drop.position.set(source.x+(landing-source.x+spread*45)*u,source.y+(72-source.y)*u+Math.sin(u*Math.PI)*(32+12*Math.sin(j*7)),source.z+(308-source.z)*u)
   drop.scale.setScalar(u===0||u===1?0:1.2+.6*spread);drop.updateMatrix();drops.setMatrixAt(j,drop.matrix)
  }
  drops.instanceMatrix.needsUpdate=true
 }
 frost.forEach((m,i)=>{
  m.visible=ice[i]>t
  if(!m.visible)return
  const k=ease01(1+(t-frostAt[i])/(2*battleRate))
  m.scale.y=.02+.98*k;m.position.y=68-33*m.scale.y
  m.material.opacity=(.12+.36*k)*clamp((ice[i]-t)/battleRate,0,1)
 })
}
const marker=label(battle,'敌梯',0,142,300,76)
let yaw=Math.PI/2,pitch=-.095,drag=false
let followDistance=166,zoomTarget=166
c.onwheel=e=>{
 if(paused||!box.hidden)return
 e.preventDefault()
 zoomTarget=clamp(zoomTarget+Math.sign(e.deltaY)*15,105,218)
 if(camRig.intro<3)camRig.intro=3
}
c.onpointerdown=e=>{drag=true;c.setPointerCapture(e.pointerId)}
c.onlostpointercapture=()=>drag=false
window.addEventListener('blur',()=>drag=false)
c.onpointerup=c.onpointercancel=()=>drag=false
c.onpointermove=e=>{if(drag&&!paused){if(camRig.intro<3&&(e.movementX||e.movementY))camRig.intro=3;yaw+=e.movementX*.005;pitch=clamp(pitch+e.movementY*.004,-.1,.85);camRig.lastDrag=performance.now()/1000}}
// 镜头（照第三人称游戏的常见做法）：
// 跟随——镜头绕的那个点用弹簧追主人公（略滞后、不抖），鼠标拖动转镜头照旧；走动时没在拖鼠标，镜头慢慢转回人物身后；
//   被房子挡住立刻拉近、挡的东西过去再慢慢退回；镜头不低于地面。
// 对话——focus（说话的人）一出现，约 0.6 秒平滑过渡到主人公肩后、对着说话人脸的过肩镜头；说完再平滑回到跟随。
// 开场——valley.js 导出了 YONG_GATE 时，头 3 秒镜头在主人公背后低处往上看城楼，再平滑接到跟随。
const camRig={x:p.x,y:0,z:p.y,vx:0,vy:0,vz:0,radius:102,talk:0,side:1,open:null,fov:58,clock:0,lastDrag:-9,scene:-1,intro:null,
 F:{pos:new T.Vector3(),look:new T.Vector3()},D:{pos:new T.Vector3(),look:new T.Vector3()},O:{pos:new T.Vector3(),look:new T.Vector3()},q:new T.Quaternion(),q2:new T.Quaternion(),v:new T.Vector3()}
const ease01=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const inHouse=(x,z)=>houses.some(h=>x>h.x-8&&x<h.x+h.w+8&&z>h.y-8&&z<h.y+h.h+8)
// 过肩镜头：站在主人公 side 一侧肩后，看说话人的脸，把说话人放在画面三分线上
function talkShot(o,side,fight){
 const n=focus,a=cast[people.indexOf(n)+1],g=fight?0:groundY(p.x,p.y),gn=fight?0:groundY(n.x,n.y)
 let ux=n.x-p.x,uz=n.y-p.y,d=Math.hypot(ux,uz)||1;ux/=d;uz/=d
 const rx=-uz,rz=ux,back=42+d*.1,wide=32+d*.07
 let x=p.x-ux*back+rx*side*wide,z=p.y-uz*back+rz*side*wide
 const y=g+cast[0].faceHeight+4,fx=n.x,fy=gn+a.faceHeight-1,fz=n.y
 const look=Math.atan2(fx-x,fz-z)+side*.095
 const far=Math.hypot(fx-x,fz-z)
 o.pos.set(x,y,z);o.look.set(x+Math.sin(look)*far,fy,z+Math.cos(look)*far)
}
const crowdView=new T.Frustum(),viewProjection=new T.Matrix4(),bodyBounds=new T.Sphere(new T.Vector3(),57)
const hudCache={}
function paintText(id,value){
 if(hudCache[id]===value)return
 hudCache[id]=value
 if(id==='hud')$(id).innerHTML=value
 else $(id).textContent=value
}
function draw(){
 if(c.width!==innerWidth||c.height!==innerHeight){renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 wind();sun.target.position.set(p.x,groundY(p.x,p.y),p.y);sun.position.set(p.x-450,groundY(p.x,p.y)+710,p.y-530)
 let fight=phase===2;street.visible=!fight;battle.visible=fight;target=null
 const clock=performance.now()/1000;camRig.dt=camRig.clock?Math.min(.1,Math.max(0,clock-camRig.clock)):0;camRig.clock=clock
 if(camRig.scene!==phase){camRig.scene=phase;camRig.x=p.x;camRig.z=p.y;camRig.y=fight?0:groundY(p.x,p.y);camRig.vx=camRig.vy=camRig.vz=0;camRig.talk=0;gait.face=Math.PI-yaw;gait.speed=gait.actual=0}
 if(!fight)for(let n of people)if(dist(n,p)<100&&(!target||dist(n,p)<dist(target,p)))target=n
 cast.forEach(({r,n,limbs,tag},i)=>{
 r.visible=i===0||(!fight&&dist(n,p)<710)
 if(fight&&[4,8,10,12,18].includes(i)){
 const j=[4,8,10,12,18].indexOf(i)
 r.visible=true;r.position.set(bays[j]+50,0,379);r.rotation.y=Math.PI+.18*Math.sin(t+i);cast[i].pose(t,0);if(tag)tag.visible=false;return
 }
 if(!r.visible)return
 let dx=n.x-r.position.x,dz=n.y-r.position.z,d=Math.hypot(dx,dz),jump=d>200
 if(!i){
 // 主人公：朝向用 move() 算好的 gait.face；步子大小跟实际速度走（走到跑步幅加大），
 // 相位按走过的路程推进、和步幅对上，脚不打滑；相位往回走，膝盖才在腿往前摆的时候弯（不拖脚）
 r.rotation.y=gait.face
 const v=gait.actual,amp=v<138?1.15*v/138:1.15+.4*Math.min(1,(v-138)/97)
 if(!jump)cast[0].step-=d*Math.PI/(2*29.9*Math.sin(.52*Math.max(amp,.4)))
 r.position.set(n.x,fight?0:groundY(n.x,n.y),n.y)
 cast[0].pose(cast[0].step,amp)
 }else{
 // 别的人：转身按角度差平滑转过去，不一下扭过去；起步停步时步子大小也渐变
 let face=r.rotation.y
 if(d>.01&&!jump){face=Math.atan2(dx,dz);cast[i].step+=d*.095}
 else if(dist(n,p)<140)face=Math.atan2(p.x-n.x,p.y-n.y)
 else face=n.y>580?Math.PI:0
 r.rotation.y=jump?face:r.rotation.y+angleGap(face,r.rotation.y)*(1-Math.exp(-9*camRig.dt))
 cast[i].amp=(cast[i].amp||0)+((d>.01&&!jump?1:0)-(cast[i].amp||0))*(1-Math.exp(-8*camRig.dt))
 r.position.set(n.x,fight?0:groundY(n.x,n.y),n.y)
 cast[i].pose(cast[i].step,cast[i].amp)
 }
 if(tag)tag.visible=false
 })
 const R=camRig,dt=R.dt,talkNow=!!(focus&&!box.hidden&&!fight&&people.includes(focus))
 // 开场：有城楼位置就先让主人公面朝城楼
 const G=window.YONG_GATE
 if(R.intro===null){R.intro=G&&!fight?0:99;if(R.intro===0){gait.face=Math.atan2(G.x-p.x,G.z-p.y);yaw=Math.PI-gait.face}}
 if(R.intro<99&&!paused){R.intro+=dt;if(R.intro<3&&gait.speed>15)R.intro=3}
 // 跟随点：弹簧追主人公；瞬移（换场、被拉去井边）直接跟上
 const ground=fight?0:groundY(p.x,p.y)
 if(Math.hypot(p.x-R.x,p.y-R.z)>220){R.x=p.x;R.z=p.y;R.y=ground;R.vx=R.vy=R.vz=0}
 R.x=spring(R.x,p.x,R,'vx',.11,dt);R.z=spring(R.z,p.y,R,'vz',.11,dt);R.y=spring(R.y,ground,R,'vy',.18,dt)
 // 走动时慢慢转回人物身后：横着走转得最快，朝镜头走不转
 if(!talkNow&&!drag&&clock-R.lastDrag>1&&R.intro>=3&&gait.actual>20)yaw+=Math.sin(angleGap(Math.PI-gait.face,yaw))*.6*Math.min(1.7,gait.actual/90)*dt
 followDistance+=(zoomTarget-followDistance)*(1-Math.exp(-12*dt))
 let sx=Math.sin(yaw),sz=-Math.cos(yaw),radius=followDistance
 for(let i=8;i<=followDistance;i+=4){
 let x=R.x-sx*i,z=R.z-sz*i
 if(!fight&&(inHouse(x,z)||gateSolid(x,z))){radius=Math.max(8,i-6);break}
 }
 R.radius=radius<R.radius?radius:R.radius+(radius-R.radius)*(1-Math.exp(-2.5*dt));radius=R.radius
 const F=R.F;F.pos.set(R.x-sx*radius,R.y+53+radius*Math.tan(pitch),R.z-sz*radius)
 if(!fight)F.pos.y=Math.max(F.pos.y,groundY(F.pos.x,F.pos.z)+10)
 F.look.set(R.x+sx*54,R.y+46-54*Math.tan(pitch),R.z+sz*54)
 // 对话：约 0.6 秒过渡到过肩镜头（站在离当前镜头近的那一侧肩后，房子挡住就换一侧），说完再回来
 if(talkNow){
 if(R.open!==focus){R.open=focus;const ux=focus.x-p.x,uz=focus.y-p.y;R.side=(cam.position.x-p.x)*-uz+(cam.position.z-p.y)*ux>=0?1:-1
 talkShot(R.D,R.side,fight);if(houses.some(h=>R.D.pos.x>h.x-22&&R.D.pos.x<h.x+h.w+22&&R.D.pos.z>h.y-34&&R.D.pos.z<h.y+h.h+34)||gateSolid(R.D.pos.x,R.D.pos.z))R.side=-R.side}
 talkShot(R.D,R.side,fight)
 }else R.open=null
 R.talk=clamp(R.talk+(talkNow?dt:-dt)/.6,0,1)
 // 开场机位：主人公背后偏一侧、低处往上看，人物背影在左下，城楼在前面
 let intro=0
 if(R.intro<4.3&&G){
 const ux0=G.x-p.x,uz0=G.z-p.y,gd=Math.hypot(ux0,uz0)||1,ux=ux0/gd,uz=uz0/gd,k=ease01(R.intro/3),back=78-16*k
 const ox=p.x-ux*back-uz*20,oz=p.y-uz*back+ux*20,oy=ground+8+6*k
 const top=(fight?0:groundY(G.x,G.z))+(G.height||300),up=Math.atan2(top-oy,gd+back),head=Math.atan2(ground+64-oy,back)
 const tilt=clamp((Math.min(up,.6)+head)/2,.12,.55),ahead=Math.atan2(G.x-ox,G.z-oz)
 R.O.pos.set(ox,oy,oz);R.O.look.set(ox+Math.sin(ahead)*100,oy+Math.tan(tilt)*100,oz+Math.cos(ahead)*100)
 intro=R.intro<3?1:1-ease01((R.intro-3)/1.3)
 }
 // 三个机位按权重混：位置线性插值，朝向球面插值，视角跟着变
 const w=ease01(R.talk),base=intro>0?R.O:F
 cam.position.copy(base.pos);cam.lookAt(base.look);R.q.copy(cam.quaternion)
 if(intro>0&&intro<1){cam.position.copy(F.pos);cam.lookAt(F.look);R.q.slerp(cam.quaternion,1-intro);R.v.lerpVectors(F.pos,R.O.pos,intro)}else R.v.copy(base.pos)
 if(w>0){cam.position.copy(R.D.pos);cam.lookAt(R.D.look);R.q2.copy(cam.quaternion);R.q.slerp(R.q2,w);R.v.lerp(R.D.pos,w)}
 // Test the actual blended camera path, including dialogue transitions.
 if(!fight){
  const dx=R.v.x-p.x,dz=R.v.z-p.y,len=Math.hypot(dx,dz)
  const steps=Math.ceil(len/4)
  for(let j=1;j<=steps;j++){
   const u=j/steps,x=p.x+dx*u,z=p.y+dz*u
   if(inHouse(x,z)||gateSolid(x,z)){
    const safe=Math.max(0,(j-2)/steps)
    R.v.x=p.x+dx*safe;R.v.z=p.y+dz*safe
    R.v.y=ground+55+(R.v.y-ground-55)*safe
    if(w>0){
     cam.position.copy(R.v);cam.lookAt(R.D.look);R.q.slerp(cam.quaternion,w)
    }
    break
   }
  }
  R.v.y=Math.max(R.v.y,groundY(R.v.x,R.v.z)+10)
 }
 cam.position.copy(R.v);cam.quaternion.copy(R.q)
 const fov=62-20*w-10*intro;if(Math.abs(cam.fov-fov)>.01){cam.fov=fov;cam.updateProjectionMatrix()}
 const separation=Math.hypot(cam.position.x-p.x,cam.position.z-p.y)
 const opacity=ease01((separation-19)/26)
 const hero=cast[0].r
 if(hero.userData.fade)hero.userData.fade(opacity)
 hero.visible=hero.userData.fade?opacity>.005:separation>32
 if(fight){
 walls3.forEach((o,i)=>o.material.color.set(ice[i]>t?(frostAt[i]<=t?0xbdeaff:0x587783):0x9e9e9e))
 marker.position.x=ladder.position.x=bays[attack()];const fall=ease01(-impactIn()/.8)
 ladder.rotation.z=fall*1.45;ladder.position.y=-45*(1-ease01((t-1020)%waveDuration/battleRate/2))-45*fall
 marker.visible=!hit;drawDefense()
 }
 cam.updateMatrixWorld()
 crowdView.setFromProjectionMatrix(viewProjection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 for(let i=1;i<cast.length;i++){
  const root=cast[i].r
  if(!root.visible)continue
  const range=root.position.distanceToSquared(cam.position)
  const low=range>(root.userData.low?240:280)**2&&cast[i].n!==focus
  if(low!==root.userData.low){
   root.userData.low=low
   for(const item of root.userData.lods||[])item.mesh.geometry=low?item.coarse:item.full
  }
  bodyBounds.center.copy(root.position);bodyBounds.center.y+=32
  if(!crowdView.intersectsSphere(bodyBounds)&&range>220*220)root.visible=false
 }
 if($("hint").hidden===box.hidden)$("hint").hidden=!box.hidden
 renderer.render(scene,cam)
 let destination=fight?(water?{x:bays[attack()],y:390}:well):flag
 let angle=Math.atan2(destination.x-p.x,p.y-destination.y)-yaw
 let arrow='↑↗→↘↓↙←↖'[(Math.round(angle*4/Math.PI)%8+8)%8]
 paintText('hud','<small>居 庸 七 日　 /　 '+labels[phase]+'</small><br>'+(fight?(water?'送水至第 '+(attack()+1)+' 段':'井边汲水')+' '+arrow+'　护墙 '+saves+'<br><small>'+(hit?'敌梯已退':('第 '+(attack()+1)+' 段 · '+Math.ceil(impactIn())+' 秒后架梯'))+'</small>':phase===1?'赤旗 '+arrow+'　'+(ready?'已报到':'集合'):money+' 文　相识 '+seen.size+' 人'))
 const march=marchHint()
 paintText('hint',(march?march+'　·　':'')+(t<until?notice:fight?'E 汲水 / 泼水　·　提前两秒结冰':target?'E 交谈 · '+target.name:phase===1?'东街赤旗 · E 报到':'WASD 移动　M 地图　Shift 跑　E 互动　I 行囊'))
 paintText('clock',(demoPace?time(t/6)+' / 05:00':time(t)+' / 30:00　')+(paused?'继续':'暂停'))
}
if(location.search!=='?model'){
 // The parent reveals the iframe after its curtain has faded. Start the clock there.
 let started=false
 function beginTown(){
  if(started)return
  started=true
  window.removeEventListener('message',onShown)
  last=performance.now()
  requestAnimationFrame(frame)
 }
 function onShown(e){
  if(e.source===parent&&e.origin===self.origin&&e.data?.type==='shown')beginTown()
 }
 if(parent===window)beginTown()
 else{
  window.addEventListener('message',onShown)
  window.addEventListener('load',()=>setTimeout(beginTown,3500),{once:true})
 }
}
if(location.search==='?model'){
 const stage=new T.Scene(),actor=cast[0],camera=new T.PerspectiveCamera(32,1,.1,800)
 stage.background=new T.Color(0x88817b);stage.add(actor.r,new T.HemisphereLight(0xfff9f4,0xc8c0bb,2.2))
 actor.r.position.set(0,0,0);const keyLight=new T.DirectionalLight(0xfff6ef,2.2);keyLight.position.set(-30,85,45);stage.add(keyLight)
 $('hud').innerHTML='<b>居庸关守卒</b><br>拖动旋转 · 滚轮缩放'
 $('clock').hidden=true
 $('hint').innerHTML='<button>正面</button><button>侧面</button><button>背面</button><button>站立</button><button>行走</button><button>跑步</button>'
 let rotate=0,zoom=132,speed=0
 Array.from($('hint').children).forEach((b,i)=>b.onclick=()=>{if(i<3)rotate=i*Math.PI/2;else speed=[0,6,10][i-3]})
 c.onpointermove=e=>{if(drag)rotate+=e.movementX*.012}
 c.onwheel=e=>zoom=clamp(zoom+e.deltaY*.12,31,190)
 function inspect(now){
 t=now/1000;const height=32+Math.max(0,(125-zoom)*.255)
 if(c.width!==innerWidth||c.height!==innerHeight){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
 camera.position.set(0,height,zoom);camera.lookAt(0,height,0);actor.r.rotation.y=rotate;actor.pose(t*speed,speed/9)
 renderer.render(stage,camera);requestAnimationFrame(inspect)
 }
 requestAnimationFrame(inspect)
}
