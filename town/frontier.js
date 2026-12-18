// Reusable game materials. Each quadrant is a unique, generated surface.
function buildSurfaces(){
 const tiles=Array.from({length:4},()=>{
 const el=document.createElement('canvas');el.width=el.height=600
 const m=new THREE.CanvasTexture(el);m.colorSpace=THREE.SRGBColorSpace;m.wrapS=m.wrapT=THREE.RepeatWrapping;m.anisotropy=8;return m})
 const src=new Image()
 src.onload=()=>tiles.forEach((m,i)=>{
 let a=src.width/2,b=src.height/2
 m.image.getContext('2d').drawImage(src,a*(i%2)+3,b*(i>>1)+3,a-6,b-6,0,0,600,600);m.needsUpdate=true})
 src.src=townAtlas
 const cache=new Map()
 return (idx,u=1,v=1,color=0xffffff)=>{
 const key=[idx,u,v,color].join(',')
 if(!cache.has(key)){
 const map=tiles[idx].clone();map.repeat.set(u,v);map.needsUpdate=true
 const mat=new THREE.MeshStandardMaterial({map,color,bumpMap:map,bumpScale:idx===2?1.3:.6,roughness:.94})
 cache.set(key,mat);src.addEventListener('load',()=>map.needsUpdate=true)
 }
 return cache.get(key)
 }
}
function encampment(){
 const stone=surface(0,2,1),beam=surface(1,1,1,0x92877b)
 function timber(o,x,y,z,w,h,d){const b=part(o,x,y,z,w,h,d,wood);b.material=beam;return b}
 function wagon(x,z,rot){
 const w=group(street,x,0,z);w.rotation.y=rot
 for(let a of [-1,1]){
 const wheel=group(w,a*23,18,0)
 part(wheel,0,0,0,1,1,1,0x392e26,new T.TorusGeometry(17,1.7,6,24)).rotation.y=Math.PI/2
 for(let j=0;j<6;j++)timber(wheel,0,0,0,1.8,33,1.8).rotation.x=j*Math.PI/6
 timber(w,a*18,20,36,3,4,139)
 for(let j=0;j<3;j++)timber(w,a*19,26+j*6,0,3,5,72)
 }
 timber(w,0,18,0,56,5,5);timber(w,0,22,0,40,5,74)
 for(let j=0;j<7;j++)oval(w,j%2?9:-9,34+Math.floor(j/4)*13,-24+Math.floor(j%4/2)*34,23,20,41,0x928066).rotation.z=rand()*.6
 }
 wagon(1120,420,1.68);wagon(470,650,-1.48)
 for(const [x,z] of [[1000,350],[1350,704],[634,350],[1640,349],[319,702],[1190,703]]){
 for(let k=0;k<6;k++){
 const a=x+(k%3)*26,y=13+Math.floor(k/3)*24
 timber(street,a,y,z,25,23,29)
 for(let s of [-8,8])part(street,a+s,y,z,2,24,30,0x403b32)
 }
 }
 for(let [x,z] of [[1180,353],[1370,700],[750,704],[255,350]]){
 for(let j=0;j<8;j++){
 let haft=group(street,x+j*5,0,z);haft.rotation.x=(rand()-.5)*.23;haft.rotation.z=(rand()-.5)*.15
 part(haft,0,42,0,1.25,86,1.25,wood,round)
 part(haft,0,90,0,3.2,12,3.2,0x818585,new T.ConeGeometry(.5,1,5))
 part(haft,0,82,0,2.7,5,2.7,0x632c22,cone)
 }
 }
 for(let j=0;j<1800;j++){
 const x=rand()*1800,z=rand()*424+332
 if(Math.abs(z-543)<120&&rand()>.09)continue
 part(street,x,.36,z,rand()*6+1,rand()*1.7+1,rand()*4+1,j%2?0x716961:0x8d8073,orb)
 }
 for(let side of [-1,1])for(let j=0;j<82;j++){
 let x=j*23,z=531+side*38+Math.sin(j*.18)*7
 part(street,x,.13,z,24,.22,rand()*2+1.7,0x625a50).rotation.y=rand()*.07
 }
}
function frontier(){
 const geo=new T.PlaneGeometry(8800,8800,120,120);geo.rotateX(-Math.PI/2)
 const v=geo.attributes.position
 for(let i=0;i<v.count;i++){
 let x=v.getX(i),z=v.getZ(i),d=Math.hypot(x,z*1.35)
 v.setY(i,Math.max(0,Math.min(1,(d-1070)/590))*(490+180*Math.cos(x*.005)+120*Math.sin(z*.007)+rand()*135+170*Math.sin(x*.001+z*.003))-80)
 }
 geo.computeVertexNormals();let o=new T.Mesh(geo,surface(3,56,56,0x646d75));o.position.set(900,0,550);battle.add(o)
 const fog=new T.BufferGeometry(),coords=[]
 for(let i=0;i<1550;i++)coords.push(rand()*1900,rand()*420,rand()*1300)
 fog.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 const flakes=new T.Points(fog,new T.PointsMaterial({size:1.2,color:0xe6ebef,transparent:true,opacity:.57}));scene.add(flakes)
 return ()=>{flakes.position.y=-(t*24%400);flakes.position.x=Math.sin(t*.6)*28}
}
