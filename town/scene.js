const T=THREE,scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,1,5000),renderer=new T.WebGLRenderer({canvas:c,antialias:true})
const street=new T.Group(),battle=new T.Group(),sky=0xf3e2c8
scene.add(street,battle);scene.background=new T.Color(sky);scene.fog=new T.FogExp2(sky,.00083)
scene.add(new T.HemisphereLight(0xfff5dc,0xc8a78e,1.8))
const sun=new T.DirectionalLight(0xffe6ba,2.1);sun.position.set(-500,800,400);scene.add(sun)
const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),cone=new T.CylinderGeometry(.32,.5,1,10),orb=new T.SphereGeometry(.5,12,9),mats=new Map()
function part(parent,x,y,z,w,h,d,col,geo=cube){
 if(!mats.has(col))mats.set(col,new T.MeshLambertMaterial({color:col,flatShading:true}))
 const o=new T.Mesh(geo,mats.get(col));o.scale.set(w,h,d);o.position.set(x,y,z);parent.add(o);return o
}
function group(parent,x,y,z){let o=new T.Group();o.position.set(x,y,z);parent.add(o);return o}
function label(parent,s,x,y,z,width){
 const el=document.createElement('canvas');el.width=512;el.height=128;const ctx=el.getContext('2d')
 ctx.fillStyle='#241e18';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#d6ab64';ctx.lineWidth=5;ctx.strokeRect(6,6,500,116);ctx.fillStyle='#ffe5ad';ctx.font='bold 76px SimSun,serif';ctx.textAlign='center';ctx.fillText(s,256,90,485)
 const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace
 const o=new T.Sprite(new T.SpriteMaterial({map:tex}));o.position.set(x,y,z);o.scale.set(width,width/4,1);parent.add(o);return o
}
let seed=17;function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const wood=0x693b29,red=0x9a3524,roof=0x394950,gold=0xdca55d
function tileRoof(r,w,d,h){
 for(let side of [-1,1]){
 for(let j=0;j<9;j++){
 const z=side*(j+.5)*d/18,y=h+52-6.5*j+Math.max(0,j-6)**2*1.3
 part(r,0,y,z,w+j*6,8,d/9+2,j%2?roof:0x445760).rotation.x=side*.32
 for(let edge of [-1,1])part(r,edge*(w/2+j*3),y+6,z,8,10,d/9+3,0x677278)
 }
 }
 part(r,0,h+59,0,w+30,10,12,roof)
 for(let side of [-1,1])part(r,side*w/2,h+65,0,20,11,12,roof).rotation.z=side*.47
}
function lantern(r,x,y,z){
 part(r,x,y+23,z,2,24,2,wood);part(r,x,y,z,21,30,21,0xd6411c,orb)
 for(let a of [-13,13])part(r,x,y+a,z,13,4,13,gold,round)
 part(r,x,y-23,z,3,16,3,red)
}
for(let i=0;i<65;i++){
 let angle=i*2.4,h=180+rand()*390
 part(scene,900+1600*Math.cos(angle),h/2-80,550+1350*Math.sin(angle),740,h,710,0x627675,new T.SphereGeometry(.5,9,6))
}
part(scene,900,-6,550,4000,10,3500,0xbda17c)
for(let j=0;j<17;j++)for(let i=0;i<31;i++)part(street,i*61+(j%2)*30,-1,350+j*21,60,2,20,[0xb1a28b,0xb9a994,0xad9e88,0xc1b099][Math.floor(rand()*4)])
for(const [i,b] of houses.entries()){
 let r=group(street,b.x+145,0,b.y+100);if(i>=4)r.rotation.y=Math.PI
 part(r,0,55,0,288,110,196,0xd5b78e);part(r,0,8,0,299,16,202,0x716c61)
 for(let x of [-135,-43,43,135]){part(r,x,65,99,9,125,9,red,round);part(r,x,9,99,15,18,15,0x80796d,round)}
 for(let x of [-88,88]){
 part(r,x,59,99,72,56,4,0xf2c780)
 for(let j=-32;j<=32;j+=8)part(r,x+j,59,103,3,58,3,wood)
 for(let j=-27;j<=27;j+=13.5)part(r,x,59+j,104,72,3,3,wood)
 lantern(r,x,91,127)
 }
 for(let x of [-18,18]){part(r,x,47,100,35,83,6,wood);part(r,x/3,48,105,5,5,4,gold,orb)}
 part(r,0,113,103,315,15,16,wood);tileRoof(r,276,254,122);label(r,b.name,0,107,135,86)
 for(let x of [-115,115]){part(r,x,16,78,32,32,32,wood);part(r,x,32,78,34,4,34,gold)}
}
for(let side of [-1,1]){
 let r=group(street,900+side*920,0,550);r.rotation.y=-side*Math.PI/2
 for(let a of [-1,1])part(r,a*335,78,0,510,156,58,0x646564)
 part(r,0,145,0,220,62,60,0x696966);part(r,0,220,0,218,88,106,red)
 for(let j=-14;j<=14;j++)part(r,j*40,166,22,27,26,20,0x77746b)
 for(let j=-3;j<=3;j++)part(r,j*29,224,56,20,43,4,wood)
 tileRoof(r,238,170,260);label(r,'居庸关',0,148,40,94)
 part(r,0,56,-15,159,112,12,wood)
 for(let i=-3;i<=3;i++)for(let j=1;j<=5;j++)part(r,i*20,j*18,-7,4,4,5,gold,orb)
 part(street,900,68,550+side*570,1900,136,42,0x77756d)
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
 root.traverse(o=>{if(o.isMesh){let key=o.geometry.uuid;if(!sets.has(key))sets.set(key,[]);sets.get(key).push(o)}})
 for(let list of sets.values()){
 let mesh=new T.InstancedMesh(list[0].geometry,new T.MeshLambertMaterial({flatShading:true}),list.length)
 list.forEach((o,i)=>{mesh.setMatrixAt(i,o.matrixWorld);mesh.setColorAt(i,o.material.color);o.removeFromParent()});root.add(mesh)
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
 lantern(street,x,112,z+34);lantern(street,x,112,z-34)
 }
}
batch(street)
function figure(n,i){
 const r=group(scene,n.x,0,n.y),coat=i===-1?0x933225:[0x46646a,0x945949,0x51614e,0x435469,0x725156][i%5],armor=[-1,3,4,7,9,11,17,18].includes(i),limbs=[]
 part(r,0,29,0,22,23,16,armor?0x38454b:coat,cone)
 part(r,0,20,0,24,14,19,coat,cone);part(r,0,25,0,22,4,16,wood,round)
 part(r,0,25,8,6,4,2,gold);part(r,0,46,0,14,17,14,0xd69f72,orb)
 part(r,0,50,-1,15,11,15,armor?roof:i===13?0xaaa49c:0x352d29,orb)
 if(armor){part(r,0,49,0,19,2,19,roof,round);part(r,0,55,0,5,8,5,red,cone)
 for(let j=0;j<3;j++)part(r,0,29+4*j,0,20-j,1,16,0x977d59,round)}
 else part(r,0,54,-3,7,7,7,wood,orb)
 for(let a of [-1,1]){
 part(r,3*a,46,6,2,1,1,wood);let leg=group(r,a*5,18,0),arm=group(r,a*11,38,0)
 part(leg,0,-8,0,7,15,8,0x30363a);part(leg,0,-15,2,8,6,12,0x332d29)
 part(arm,0,-8,0,8,17,10,coat);part(arm,0,-17,0,6,7,6,0xd69f72,orb);limbs.push(leg,arm)
 }
 if(i<0){part(r,0,34,-9,18,10,6,0x67412d);part(r,0,32,-12,3,46,4,wood).rotation.z=.64}
 const shadow=part(r,6,.65,-4,42,.4,27,0x8a7560,round);shadow.rotation.y=.5; if(i===13||i===1)part(r,11,16,5,2,32,2,wood,round); if(i===5){part(r,14,24,7,3,28,3,wood);part(r,14,37,7,14,7,7,roof)}
 return {r,limbs,n,tag:i<0?null:label(r,n.name,0,74,0,57),step:0}
}
const cast=[figure(p,-1),...people.map(figure)]
const walls3=bays.map(x=>{
 const m=part(battle,x,34,302,294,70,57,0x68787a);m.material=m.material.clone()
 for(let j=-2;j<=2;j++)part(battle,x+j*55,80,302,31,25,55,0x788581)
 return m
})
part(battle,900,0,575,2000,1,760,0x798082)
const ladder=group(battle,0,0,260)
for(let a of [-18,18])part(ladder,a,56,0,5,150,5,wood)
for(let i=0;i<9;i++)part(ladder,0,i*15,0,41,4,5,gold)
part(battle,900,14,735,65,27,65,0x635b52,round);part(battle,900,28,735,52,2,52,0x497789,round)
const marker=label(battle,'敌梯',0,142,300,76)
let yaw=Math.PI/2,pitch=.26,drag=false
c.onpointerdown=e=>{drag=true;c.setPointerCapture(e.pointerId)}
c.onpointerup=c.onpointercancel=()=>drag=false
c.onpointermove=e=>{if(drag&&!paused){yaw+=e.movementX*.005;pitch=clamp(pitch+e.movementY*.004,-.1,.85)}}
function draw(){
 if(c.width!==innerWidth||c.height!==innerHeight){renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
 let fight=phase===2;street.visible=!fight;battle.visible=fight;target=null
 if(!fight)for(let n of people)if(dist(n,p)<100&&(!target||dist(n,p)<dist(target,p)))target=n
 cast.forEach(({r,n,limbs,tag},i)=>{
 r.visible=!fight||i===0
 if(!r.visible)return
 let dx=n.x-r.position.x,dz=n.y-r.position.z,d=Math.hypot(dx,dz)
 if(d>.01){r.rotation.y=Math.atan2(dx,dz);cast[i].step+=d*.095}
 else if(i&&dist(n,p)<140)r.rotation.y=Math.atan2(p.x-n.x,p.y-n.y)
 else if(i)r.rotation.y=n.y>580?Math.PI:0
 else r.rotation.y=Math.PI-yaw
 r.position.set(n.x,0,n.y)
 limbs.forEach((o,j)=>o.rotation.x=(d>.01?.69*Math.sin(cast[i].step):0)*([0,3].includes(j)?1:-1))
 if(tag)tag.visible=n===target
 })
 let sx=Math.sin(yaw),sz=-Math.cos(yaw),radius=154
 for(let i=8;i<=154;i+=4){
 let x=p.x-sx*i,z=p.y-sz*i
 if(x<16||x>1784||z<16||z>1084||(!fight&&houses.some(h=>x>h.x-18&&x<h.x+h.w+18&&z>h.y-27&&z<h.y+h.h+27))){radius=Math.max(8,i-6);break}
 }
 cam.position.set(p.x-sx*radius,53+radius*Math.tan(pitch),p.y-sz*radius)
 cam.lookAt(p.x+sx*54,51-54*Math.tan(pitch),p.y+sz*54)
 cast[0].r.visible=radius>30
 if(fight){
 walls3.forEach((o,i)=>o.material.color.set(ice[i]>t?0x9ceaff:0x596569))
 marker.position.x=ladder.position.x=bays[attack()];ladder.rotation.z=hit?1.4:0;marker.visible=!hit
 }
 renderer.render(scene,cam)
 let destination=fight?(water?{x:bays[attack()],y:390}:well):flag
 let angle=Math.atan2(destination.x-p.x,p.y-destination.y)-yaw
 let arrow='↑↗→↘↓↙←↖'[(Math.round(angle*4/Math.PI)%8+8)%8]
 $('hud').innerHTML='<small>居 庸 七 日　 /　 '+labels[phase]+'</small><br>'+(fight?(water?'送水至第 '+(attack()+1)+' 段':'井边汲水')+' '+arrow+'　护墙 '+saves:phase===1?'赤旗 '+arrow+'　'+(ready?'已报到':'集合'):money+' 文　相识 '+seen.size+' 人')
 $('hint').textContent=t<until?notice:fight?'E 汲水 / 泼水　·　提前两秒结冰':target?'E 交谈 · '+target.name:phase===1?'东街赤旗 · E 报到':'WASD 移动　拖动视角　Shift 跑　E 互动　I 行囊'
 $('clock').textContent=time(t)+' / 30:00　'+(paused?'继续':'暂停')
}
