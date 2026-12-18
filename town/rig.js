const anatomyCache=new Map()
function sculpt(parent,kind,id){
 const key=kind+':'+id
 if(!anatomyCache.has(key)){
 const [vertices,indices]=anatomy[kind],p=[],uv=[],tri=[]
 for(const [x,y,z] of vertices){
 if(!kind){
 p.push(x*3.47,(y-6.18)*3.36,(z-.68)*3.32)
 const h=clamp(1-(y-6.16)/1.74,.016,.985)
 uv.push((id%2+clamp(.5+x*.527,.024,.976))/2,1-(Math.floor(id/2)+h)/2)
 }else{
 let a=Math.abs(x)-4.04,b=y-2.65,d=z-1.47
 p.push(id*(a*.84-d*.51)*3.2,-7.5+(-.48*a+.53*b-.7*d)*3.28,(.26*a+.84*b+.46*d)*3.25)
 }
 }
 for(let j=0;j<indices.length;j+=3){
 const v=vertices[indices[j]]
 if(!kind||v[0]*id>0)tri.push(indices[j],indices[j+1],indices[j+2])
 }
 const geo=new THREE.BufferGeometry();geo.setIndex(tri);geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
 if(!kind)geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 geo.computeVertexNormals();anatomyCache.set(key,geo)
 }
 const o=new THREE.Mesh(anatomyCache.get(key),material(kind?0xb77e5d:'face'));parent.add(o)
}
function kit(chest,head,body,cloth,i){
 const dark=0x372b23,brass=0x90754c
 for(let a of [-1,1]){
 for(let j=0;j<4;j++){
 const l=oval(head,a*2.63,3.93-j*.85,-.82,.92,1.48,3.67,0x393b39)
 l.rotation.z=a*.17
 }
 for(let j=0;j<5;j++)oval(chest,a*(1.3+j*.97),-.35,-4.21+j*.29,.35,.35,.38,brass)
 }
 for(let j=0;j<3;j++)loft(head,[[.1+j*.93,3.42,1.8,-2.03],[1.2+j*.93,3.22,1.77,-2.08]],0x393a35,.018)
 const pouch=group(chest,4.02,-1.1,-3.42)
 pouch.rotation.y=-.41;oval(pouch,0,0,0,5.37,5.76,2.87,dark);oval(pouch,0,.86,-.72,5.4,2.87,1.92,0x543c27)
 oval(pouch,0,.06,-1.82,.65,.65,.45,brass)
 const roll=group(chest,0,10.8,-4.65);roll.rotation.z=.11
 const m=part(roll,0,0,0,4.8,14,4.8,0x5c5140,round);m.rotation.z=1.57;m.material=surface(3,1,1,0x706859)
 for(let a of [-1,1])part(roll,a*4,0,0,5,1,5,dark,round).rotation.z=1.57
}
