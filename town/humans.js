const fabrics=new Map()
function skinMap(src){const map=new THREE.TextureLoader().load(src);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;map.anisotropy=4;return map}
const hide=skinMap(brigandine),faces=skinMap(portraits)
function material(color){
 if(!fabrics.has(color))fabrics.set(color,new THREE.MeshStandardMaterial({color:color==='armor'||color==='face'?0xffffff:color,map:color==='armor'?hide:color==='face'?faces:null,roughness:.79,side:T.DoubleSide}))
 return fabrics.get(color)
}
// Profile rings [height, lateral radius, depth radius, forward shift].
function loft(parent,rows,color,fold=0,face=-1){
 const pos=[],uv=[],ix=[],N=face<0?24:48
 rows.forEach(([y,w,d,f=0],j)=>{
 for(let k=0;k<=N;k++){
 const a=(k/N-.5)*Math.PI*2,q=1+fold*(Math.sin(a*11+.15*y)+.38*Math.sin(17*a-y*.23))
 let x=Math.sin(a)*w*q,z=Math.cos(a)*d*q+f
 if(face>=0){
 const bell=(u,v,s,h)=>Math.exp(-(((x-u)/s)**2+((y-v)/h)**2))
 if(Math.cos(a)>0)z+=.54*bell(0,2.8,.52,1.28)+.48*bell(0,2.3,.65,.43)+.18*bell(0,1.39,1.14,.36)-.23*bell(Math.abs(x)*2,3.8,.8,.38)
 uv.push(((face%2)+clamp(.5+x/6.5,.025,.975))/2,1-(Math.floor(face/2)+clamp(1-y/6.05,.015,.99))/2)
 }else uv.push(k/N*2,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]))
 pos.push(x,y,z)
 if(k&&j){const b=j*(N+1)+k;ix.push(b-N-2,b-N-1,b,b-N-2,b,b-1)}
 }})
 const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geom.setIndex(ix);geom.computeVertexNormals()
 const m=new THREE.Mesh(geom,material(color));parent.add(m);return m
}
const smoothOrb=new THREE.SphereGeometry(.5,16,12)
function oval(r,x,y,z,w,h,d,col){const m=part(r,x,y,z,w,h,d,col,smoothOrb);m.material=material(col);return m}
function figure(n,i){
 const r=group(scene,n.x,0,n.y),body=group(r,0,0,0),chest=group(body,0,33,0),head=group(chest,0,17,0),legs=[]
 const soldier=[-1,3,4,7,9,11,17,18].includes(i),woman=[1,13,16].includes(i),elder=[1,13].includes(i)
 const cloth=i<0?0x81251e:[0x435658,0x733e34,0x525040,0x384c57,0x604039,0x394041][i%6],leather=0x39241b,skin=0xab7052,hair=elder?0x62594d:0x1f1917,steel=0x303639,trim=0x997345
 r.scale.setScalar(i<0?1.06:elder?.92:.97+(i%5)*.023)
 const face=woman?(elder?3:2):i%3===0||[4,5,12].includes(i)?1:0
 loft(head,[[0,.72,.93,1.26],[.38,1.5,1.68,.69],[1.2,2.16,2.21,.25],[2.28,2.45,2.59,.05],[3,2.63,2.67],[3.75,2.56,2.57],[4.2,2.54,2.67],[5.3,2.55,2.54],[6.1,2.37,2.23],[7,1.7,1.5],[7.45,.1,.1]],'face',0,face)
 oval(head,0,4.26,-1.12,5.74,7.2,4.7,hair)
 oval(head,0,6.25,-.2,5.51,3.64,5.58,hair)
 for(const s of [-1,1]){oval(head,s*2.55,3.18,-.1,.8,1.84,.94,skin);oval(head,s*2.36,4.65,.37,.62,2.74,1.55,hair)}
 oval(chest,0,16.9,0,4.32,6.4,4.14,skin)
 if(soldier){
 loft(head,[[4.75,3.95,4.18],[5.04,3.43,3.7],[6.6,3.08,3.18],[7.65,2.41,2.63],[8.42,1.35,1.44],[8.9,.35,.35]],steel)
 loft(head,[[4.69,4.01,4.22],[4.88,4.01,4.22]],trim)
 oval(head,0,8.87,0,1.32,1.6,1.32,trim)
 oval(head,0,10.04,-.7,1.36,3.16,1.74,cloth).rotation.x=-.48
 oval(head,0,2.1,-2.6,6.8,6.47,2.28,steel)
 }else{oval(head,0,7.68,-1.31,3.65,3.17,3.2,hair);oval(head,0,7.03,-1.12,4.32,.76,3.96,cloth)}
 loft(chest,[[-4,6,4],[0,5.8,3.75],[3,5.53,3.61],[8,6.93,4.2],[12,7.37,4.1],[14,6.6,3.66],[15.9,2.8,2.45]],soldier?'armor':cloth,.026)
 loft(chest,[[14.1,4.35,3.7],[16.5,2.94,2.75],[17,2.61,2.6]],cloth,.045)
 loft(chest,[[-1.65,6.26,4.12],[.52,6.28,4.15]],leather)
 part(chest,0,-.46,4.08,2.5,1.58,.33,trim)
 loft(body,[[woman?8:18,9.27,6.2],[25,7.6,5.1],[31.6,6.1,4.08]],soldier?'armor':cloth,.055)
 loft(body,[[woman?7.4:17.3,9.5,6.29],[woman?8.2:18.2,9.45,6.26]],soldier?0x81251e:leather,.05)
 if(soldier){
 const sheath=group(chest,-6,.1,-.4);sheath.rotation.x=.92;sheath.rotation.z=-.12
 part(sheath,0,-11,0,1.24,23,2,leather);part(sheath,0,3,0,1.1,6,1.2,0x251e19);part(sheath,0,.3,0,2,.6,4,trim)
 for(const y of [-21,-4,5.9])part(sheath,0,y,0,1.45,.8,2.14,trim)
 const strap=part(chest,0,7,-4.14,1.82,18,.62,leather);strap.rotation.z=-.71
 }
 for(const s of [-1,1]){
 const thigh=group(body,3.14*s,29,0),shin=group(thigh,0,-13,0),arm=group(chest,s*7.2,12.5,0),fore=group(arm,0,-10,0)
 loft(thigh,[[-14,2.44,2.74],[-11,2.8,3.1],[-5,3.31,3.82],[1,3.3,3.61]],0x343338,.056)
 loft(shin,[[-14,1.86,2.44],[-10,1.84,2.22],[-5,2.45,2.77],[-2,2.6,2.85],[.8,2.49,2.89]],leather,.034)
 oval(shin,0,-14,1.27,4.42,3.87,8.26,0x261f1d)
 loft(arm,[[-11,2.44,2.44],[-8,2.53,2.69],[-2,2.93,3.27],[.5,2.62,2.85],[2.2,.65,1]],cloth,.048)
 if(soldier)loft(arm,[[-4.6,3.51,3.82],[-2,3.45,3.98],[1,3.3,3.6],[2.6,1.2,1.5],[2.72,0,0]],'armor')
 loft(fore,[[-8.38,1.56,1.81],[-5,2.16,2.25],[-1,2.58,2.58],[1.1,2.4,2.39]],soldier?leather:cloth,.055)
 oval(fore,0,-9.64,0,2.22,4.23,2.94,skin);oval(fore,-s*.86,-9.35,.86,1.09,2.02,1.04,skin)
 legs.push({s,arm,fore,thigh,shin})
 }
 const shadow=part(r,0,.8,0,28,.2,17,0x594434,round);shadow.material=new THREE.MeshBasicMaterial({color:0x312821,transparent:true,opacity:.29})
 return {r,n,tag:i<0?null:label(r,n.name,0,68,0,38),step:0,pose(step,move){
 const breath=Math.sin(t*2.3+i),walk=Math.sin(step)*move
 body.position.y=.38+.56*Math.abs(walk);chest.rotation.x=(elder?.14:.026)+.018*breath+.09*move
 chest.rotation.y=walk*.13+.034*breath;head.rotation.y=-walk*.11+Math.sin(t*.91+i)*.1;head.rotation.x=-chest.rotation.x+.028*breath
 for(const {s,arm,fore,thigh,shin} of legs){
 thigh.rotation.x=s*walk*.55-.09;shin.rotation.x=.13+Math.max(0,s*Math.cos(step))*.82*move
 arm.rotation.z=s*(.145+.017*breath);arm.rotation.x=.1-s*walk*.47;fore.rotation.x=-.27-.32*move+.033*breath
 }
 }}
}
