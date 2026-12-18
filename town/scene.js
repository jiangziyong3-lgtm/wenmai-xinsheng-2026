const T=THREE,scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,1,5000),renderer=new T.WebGLRenderer({canvas:c,antialias:true})
const street=new T.Group(),battle=new T.Group(),sky=0xa5b2bb,surface=buildSurfaces()
scene.add(street,battle);scene.background=new T.Color(sky);scene.fog=new T.FogExp2(sky,.00073)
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
for(let side of [-1,1]){
 let r=group(street,900+side*920,0,550);r.rotation.y=-side*Math.PI/2
 for(let a of [-1,1])part(r,a*335,78,0,510,156,58,0x646564).material=surface(0,6,2)
 part(r,0,145,0,220,62,60,0x696966).material=surface(0,3,.8);part(r,0,220,0,218,88,106,red)
 for(let j=-14;j<=14;j++)part(r,j*40,166,22,27,26,20,0x77746b)
 for(let j=-3;j<=3;j++)part(r,j*29,224,56,20,43,4,wood)
 tileRoof(r,238,170,260);label(r,'居庸关',0,148,40,94)
 part(r,0,56,-15,159,112,12,wood)
 for(let i=-3;i<=3;i++)for(let j=1;j<=5;j++)part(r,i*20,j*18,-7,4,4,5,gold,orb)
 part(street,900,68,550+side*570,1900,136,42,0x77756d).material=surface(0,22,2)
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
for(let x of [405,849,1270,1720]){
 for(let z of [289,800]){
 part(street,x,75,z,9,150,9,wood,round)
 part(street,x,145,z,10,8,88,wood)
 part(street,x,115,z,2,53,70,0x4b3029)
 }
}
encampment();batch(street)
const cast=[guard(p,-1),...people.map((n,i)=>[3,4,7,9,11,17,18].includes(i)?guard(n,i):figure(n,i))]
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
part(battle,900,14,735,65,27,65,0x635b52,round);part(battle,900,28,735,52,2,52,0x497789,round)
const marker=label(battle,'敌梯',0,142,300,76)
let yaw=Math.PI/2,pitch=.17,drag=false
c.onpointerdown=e=>{drag=true;c.setPointerCapture(e.pointerId)}
c.onpointerup=c.onpointercancel=()=>drag=false
c.onpointermove=e=>{if(drag&&!paused){yaw+=e.movementX*.005;pitch=clamp(pitch+e.movementY*.004,-.1,.85)}}
function draw(){
 if(c.width!==innerWidth||c.height!==innerHeight){renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 wind();sun.target.position.set(p.x,0,p.y);sun.position.set(p.x-450,710,p.y-530)
 let fight=phase===2;street.visible=!fight;battle.visible=fight;target=null
 if(!fight)for(let n of people)if(dist(n,p)<100&&(!target||dist(n,p)<dist(target,p)))target=n
 cast.forEach(({r,n,limbs,tag},i)=>{
 r.visible=i===0||(!fight&&dist(n,p)<710)
 if(fight&&[4,8,10,12,18].includes(i)){
 const j=[4,8,10,12,18].indexOf(i)
 r.visible=true;r.position.set(bays[j]+50,0,379);r.rotation.y=Math.PI+.18*Math.sin(t+i);cast[i].pose(t,0);if(tag)tag.visible=false;return
 }
 if(!r.visible)return
 let dx=n.x-r.position.x,dz=n.y-r.position.z,d=Math.hypot(dx,dz)
 if(d>.01){r.rotation.y=Math.atan2(dx,dz);cast[i].step+=d*.095}
 else if(i&&dist(n,p)<140)r.rotation.y=Math.atan2(p.x-n.x,p.y-n.y)
 else if(i)r.rotation.y=n.y>580?Math.PI:0
 else r.rotation.y=Math.PI-yaw
 r.position.set(n.x,0,n.y)
 cast[i].pose(cast[i].step,d>.01?1:0)
 if(tag)tag.visible=false
 })
 let sx=Math.sin(yaw),sz=-Math.cos(yaw),radius=102
 for(let i=8;i<=102;i+=4){
 let x=p.x-sx*i,z=p.y-sz*i
 if(x<16||x>1784||z<16||z>1084||(!fight&&houses.some(h=>x>h.x-18&&x<h.x+h.w+18&&z>h.y-27&&z<h.y+h.h+27))){radius=Math.max(8,i-6);break}
 }
 cam.position.set(p.x-sx*radius,53+radius*Math.tan(pitch),p.y-sz*radius)
 cam.lookAt(p.x+sx*54,51-54*Math.tan(pitch),p.y+sz*54)
 cast[0].r.visible=radius>30
 if(fight){
 walls3.forEach((o,i)=>o.material.color.set(ice[i]>t?0xbdeaff:0x9e9e9e))
 marker.position.x=ladder.position.x=bays[attack()];ladder.rotation.z=hit?1.4:0;marker.visible=!hit
 }
 $("hint").hidden=!box.hidden;if(focus&&!box.hidden&&!fight){const o=cast[people.indexOf(focus)+1].r,ang=o.rotation.y+.19,h=cast[people.indexOf(focus)+1].tag?o.scale.y*51:54;cam.position.set(focus.x+Math.sin(ang)*27,h+2,focus.y+Math.cos(ang)*27);cam.lookAt(focus.x,h-1,focus.y);cast[0].r.visible=false;if(cast[people.indexOf(focus)+1].tag)cast[people.indexOf(focus)+1].tag.visible=false}renderer.render(scene,cam)
 let destination=fight?(water?{x:bays[attack()],y:390}:well):flag
 let angle=Math.atan2(destination.x-p.x,p.y-destination.y)-yaw
 let arrow='↑↗→↘↓↙←↖'[(Math.round(angle*4/Math.PI)%8+8)%8]
 $('hud').innerHTML='<small>居 庸 七 日　 /　 '+labels[phase]+'</small><br>'+(fight?(water?'送水至第 '+(attack()+1)+' 段':'井边汲水')+' '+arrow+'　护墙 '+saves:phase===1?'赤旗 '+arrow+'　'+(ready?'已报到':'集合'):money+' 文　相识 '+seen.size+' 人')
 $('hint').textContent=t<until?notice:fight?'E 汲水 / 泼水　·　提前两秒结冰':target?'E 交谈 · '+target.name:phase===1?'东街赤旗 · E 报到':'WASD 移动　拖动视角　Shift 跑　E 互动　I 行囊'
 $('clock').textContent=time(t)+' / 30:00　'+(paused?'继续':'暂停')
}
if(location.search!=='?model')requestAnimationFrame(frame)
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
