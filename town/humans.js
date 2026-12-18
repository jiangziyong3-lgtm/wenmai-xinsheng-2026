const fabrics=new Map()
function skinMap(src){const map=new THREE.TextureLoader().load(src);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;map.anisotropy=4;return map}
const hide=skinMap(brigandine),faces=skinMap(portraits)
function material(color){
 if(typeof color==="number" && [0x673022,0x435658,0x733e34,0x525040,0x384c57,0x604039,0x394041,0x39241b,0x303639].includes(color))return surface(3,1,1,new THREE.Color(color).multiplyScalar(1.65).getHex()); if(!fabrics.has(color))fabrics.set(color,new THREE.MeshStandardMaterial({color:color==='armor'||color==='face'?0xffffff:color,map:color==='armor'?hide:color==='face'?faces:null,roughness:.79,side:T.DoubleSide}))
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
 const cloth=i<0?0x673022:[0x435658,0x733e34,0x525040,0x384c57,0x604039,0x394041][i%6],leather=0x39241b,skin=0xab7052,hair=elder?0x62594d:0x1f1917,steel=0x303639,trim=0x997345
 r.scale.setScalar(i<0?1.06:elder?.92:.97+(i%5)*.023)
 const face=woman?(elder?3:2):i%3===0||[4,5,12].includes(i)?1:0
 sculpt(head,0,face)
 for(let a of [-1,1]){
 const eye=oval(head,a*1.07,3.71,1.77,1.13,1.12,1.11,0x958273)
 oval(head,a*1.07,3.71,2.285,.43,.46,.12,0x271d17)
 }
 oval(head,0,4.33,-1.64,5.4,6.8,4.1,hair)
 oval(head,0,6.42,-.51,5.18,3.34,5.7,hair)
 oval(chest,0,16.9,0,3.77,6.2,3.92,skin)
 if(soldier){
 loft(head,[[4.75,3.95,4.18],[5.04,3.43,3.7],[6.6,3.08,3.18],[7.65,2.41,2.63],[8.42,1.35,1.44],[8.9,.35,.35]],steel)
 loft(head,[[4.69,4.01,4.22],[4.88,4.01,4.22]],trim)
 oval(head,0,8.87,0,1.32,1.6,1.32,trim)
 oval(head,0,10.04,-.7,1.36,3.16,1.74,cloth).rotation.x=-.48
 oval(head,0,2.1,-2.6,6.8,6.47,2.28,steel)
 }else{oval(head,0,7.68,-1.31,3.65,3.17,3.2,hair);oval(head,0,7.03,-1.12,4.32,.76,3.96,cloth)}
 loft(chest,[[-4,6,4],[0,5.8,3.75],[3,5.53,3.61],[8,6.93,4.2],[12,7.37,4.1],[14,6.6,3.66],[15.9,2.8,2.45]],soldier?'armor':cloth,.026)
 loft(chest,[[12.8,5.6,4.08],[14.6,4.62,3.84],[15.1,4.8,3.98],[15.5,3.72,3.2],[16,3.84,3.31],[16.4,3.22,3.14],[17.5,2.69,2.65]],cloth,.045)
 loft(chest,[[-1.65,6.26,4.12],[.52,6.28,4.15]],leather)
 part(chest,0,-.46,4.08,2.5,1.58,.33,trim)
 loft(body,[[woman?8:18,9.27,6.2],[25,7.6,5.1],[31.6,6.1,4.08]],soldier?'armor':cloth,.055)
 loft(body,[[woman?7.4:17.3,9.5,6.29],[woman?8.2:18.2,9.45,6.26]],soldier?0x4b2d23:leather,.05)
 if(soldier){
 kit(chest,head,body,cloth,i);const sheath=group(chest,-6,.1,-.4);sheath.rotation.x=.92;sheath.rotation.z=-.12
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
 for(let j=0;j<4;j++)loft(shin,[[-11+j*1.7,2.2+j*.12,2.61+j*.08],[-10.4+j*1.7,2.21+j*.12,2.6+j*.08]],0x524335)
 if(soldier)loft(arm,[[-4.6,3.26,3.65],[-2,3.29,3.73],[1,3.3,3.6],[2.6,1.2,1.5],[2.72,0,0]],'armor')
 loft(fore,[[-8.38,1.56,1.81],[-5,2.16,2.25],[-1,2.58,2.58],[1.1,2.4,2.39]],soldier?leather:cloth,.055)
 sculpt(fore,1,s)
 if(s===1&&[3,7,9,11,17,18].includes(i)){
 const spear=group(fore,0,-9.2,0);spear.rotation.x=1.15
 part(spear,0,12,0,1.04,76,1.04,wood,round)
 part(spear,0,55,0,2.8,11,2.8,0x696d6e,new T.ConeGeometry(.5,1,6))
 part(spear,0,48,0,2.5,5,2.5,0x672d20,cone)
 }
 legs.push({s,arm,fore,thigh,shin})
 }
 if(i===8||i===15){oval(chest,0,7,-6,17,23,12,0x77674e).material=surface(3,1,1,0x9e8e71)}
 const shadow=part(r,0,.8,0,28,.2,17,0x594434,round);shadow.material=new THREE.MeshBasicMaterial({color:0x312821,transparent:true,opacity:.29})
 return {r,n,tag:i<0?null:label(r,n.name,0,68,0,38),step:0,pose(step,move){
 const breath=Math.sin(t*2.3+i),walk=Math.sin(step)*move
 body.position.y=.38+.56*Math.abs(walk);chest.rotation.x=(elder?.14:.026)+.018*breath+.09*move
 chest.rotation.y=walk*.13+.034*breath;head.rotation.y=-walk*.11+Math.sin(t*.91+i)*.1;head.rotation.x=-chest.rotation.x+.028*breath
 for(const {s,arm,fore,thigh,shin} of legs){
 thigh.rotation.x=s*walk*.55-.09;shin.rotation.x=.13+Math.max(0,s*Math.cos(step))*.82*move
 arm.rotation.z=s*(.145+.017*breath);arm.rotation.x=.1-s*walk*.47;fore.rotation.x=-.32-.38*move+.033*breath
 if(s===1&&[3,7,9,11,17,18].includes(i)){arm.rotation.x=-.08+.08*walk;fore.rotation.x=-1.08+.06*breath}
 if(i===8||i===15){chest.rotation.x=.27;arm.rotation.x=.45;fore.rotation.x=-1.87}
 if(phase===2&&i!==-1){arm.rotation.x=-.75+.42*Math.sin(t*3);fore.rotation.x=-.62;chest.rotation.x=.18+.11*Math.sin(t*3)}
 if(i===-1&&phase===2&&water){arm.rotation.x=-.5;fore.rotation.x=-.73}
 }
 }}
}
