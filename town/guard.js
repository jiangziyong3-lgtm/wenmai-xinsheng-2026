// Orthographic tailoring. Coordinates in pattern pixels; Y runs from helmet to sole.
// Each profile describes a full cross section [row, lateral radius, sagittal
// radius, centre X, centre Z, front texture centre, back texture centre, UV radius].
const guardTex=skinMap(guardSheet), guardMeshes=new Map()
function guard(n,id){
 const soldier=[-1,3,4,7,9,11,17,18].includes(id),fit=id>=0?tailor(id,soldier):null;const r=group(scene,n.x,0,n.y),base=group(r,0,0,0)
 base.rotation.y=0;const scale=id<0?.063:fit.cm*.000356
 base.scale.set(-scale*(fit?.shoulder||1),scale,scale*(fit?.waist||1))
 const root=group(base,0,1014,0),body=group(root,0,-418,0),skull=group(body,0,263,0)
 const joints=[],panels=[],mt=new T.MeshStandardMaterial({map:guardTex,roughness:.86,side:T.DoubleSide,color:id===-1?0xffffff:[0xe2ddd3,0xcdd8e1,0xe3d6bc][id%3]})
 const shell=mt.clone()
 shell.onBeforeCompile=shader=>{
 shader.vertexShader='attribute vec3 profile; varying vec3 sideView;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsideView=profile;')
 shader.fragmentShader='varying vec3 sideView;\n'+shader.fragmentShader.replace('#include <map_fragment>','diffuseColor *= mix(texture2D(map,vMapUv),texture2D(map,sideView.xy),sideView.z);')
 }
 function form(parent,origin,rows,wrinkle=0,mode='',segments=36){
 const hash=JSON.stringify([origin,rows,wrinkle,mode,segments])
 if(!guardMeshes.has(hash)){
 const vertices=[],tex=[],indices=[],profile=[]
 for(let back=0;back<2;back++){
 const off=vertices.length/3
 rows.forEach(([y,w,d,cx=0,cz=0,front=268-cx,rear=1263+cx,span=w*.972],j)=>{
 for(let k=0;k<=segments;k++){
 const a=(k/segments-.5)*Math.PI,si=Math.sin(a),co=Math.cos(a),side=back?-1:1
 const noise=wrinkle*(.54*Math.sin(11*a+.024*y)+.33*Math.sin(17*a-.038*y)+.24*Math.cos(y*.13+si*3))
 let x=cx+si*w*(1+noise),z=cz+side*d*co*(1+noise)
 if(mode==='face'&&!back){
 const gauss=(x0,y0,rx,ry)=>Math.exp(-(((Math.abs(x)-x0)/rx)**2+((y-y0)/ry)**2))
 z+=co*(10*gauss(0,99,6,18)+7*gauss(0,109,9,5)-4*gauss(15,88,9,5)+3*gauss(0,125,15,4)+4*gauss(19,103,11,9))
 }
 if(mode==='skirt')z+=side*Math.max(0,y-500)*.025*Math.sin(7*a)
 vertices.push(x-origin[0],origin[1]-y,z-origin[2])
 tex.push(((back?rear:front)-side*si*span)/1536,1-y/1024)
 const limb=origin[0]!==0
 const ref= y<150?773:y<200?774:limb?(y<260?755:y<400?761:y<510?789:y<800?748:y<950?736:733):771
 const az=Math.abs(si)
 const gain=y<150?.87:limb?(y<275?1.05:y<510?.96:.86):.88
 const blend=Math.max(0,Math.min(1,(az-.67)/.27))
 profile.push(clamp(ref+z*gain, y<155?717:706,y<155?844:854)/1536,1-(mode==="skirt"&&y>490&&y<600?y+88:y)/1024,blend*blend*(3-2*blend))
 
 if(k&&j){const q=off+j*(segments+1)+k,l=q-segments-1
 indices.push(...(back?[l-1,l,q,l-1,q,q-1]:[l-1,q,l,l-1,q-1,q]))}
 }
 })
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));geo.setAttribute("profile",new T.Float32BufferAttribute(profile,3));geo.setIndex(indices);geo.computeVertexNormals();guardMeshes.set(hash,geo)
 }
 const mesh=new T.Mesh(guardMeshes.get(hash),shell);if(fit)fit.dress(mesh,origin,mode)
 // Keep the tailored UVs and all vertical seams. Distant figures share vertex buffers.
 if(id>=0&&segments>=16){
  const coarse=new T.BufferGeometry(),idx=[]
  for(const [name,attr] of Object.entries(mesh.geometry.attributes))coarse.setAttribute(name,attr)
  for(let side=0;side<2;side++)for(let row=1;row<rows.length;row++){
   const base=(side*rows.length+row)*(segments+1)
   for(let k=0;k<segments;k+=3){
    const a=base+k,b=base+Math.min(k+3,segments),c=a-segments-1,d=b-segments-1
    idx.push(...(side?[c,d,b,c,b,a]:[c,b,d,c,a,b]))
   }
  }
  coarse.setIndex(idx)
  ;(r.userData.lods??=[]).push({mesh,full:mesh.geometry,coarse})
 }
 parent.add(mesh);return mesh
 }
 const torso=[0,418,0],head=[0,155,0]
 form(body,torso,[[158,45,37],[174,88,55],[191,106,62],[217,103,73],[244,94,79],[271,90,82],[302,88,79],[342,86,74],[369,87,75],[387,89,72],[406,83,72],[433,85,73],[445,86,73]],.017)
 form(body,torso,[[397,86,74],[405,89,77],[427,90,77],[435,86,73]])
 form(body,torso,[[139,42,44],[149,62,59],[158,76,65],[168,83,71],[180,86,76],[191,77,78],[203,48,68]],.045)
 form(skull,head,[[40,32,44],[55,38,46],[73,42,51],[81,41,52],[88,41,52],[94,42,53],[102,42,54],[108,40,54],[114,38,54],[120,36,53],[126,35,52],[134,33,51],[142,26,45,0,5],[149,17,33,0,12],[153,7,18,0,19]],0,'face',56)
 oval(skull,0,-2,0,54,54,55,0x754a36)
 // Domed iron cap with a rolled brim and brass finial.
 const helm=form(skull,head,[[5,.4,.4],[7,5,5],[12,6,6],[18,10,11],[22,15,15],[26,23,26],[36,33,37],[47,40,44],[57,43,50],[65,45,54],[71,55,64],[76,63,72],[80,65,74],[84,61,71],[85,44,54]],0,'',56)
 helm.position.y=3;if(!soldier||[7,17].includes(id)){helm.visible=false;form(skull,head,[[6,1,1],[11,19,24],[19,31,34],[30,40,43],[42,43,48],[60,44,50],[69,43,49]],0,"cap")};for(let j=0;j<(soldier?3:0);j++){
 const ring=group(skull,0,0,0)
 const geo=new T.CylinderGeometry(49+j*4,55+j*5,30,36,1,true,1.03,4.22)
 geo.scale(1,1,1.15)
 const uv=geo.attributes.uv
 for(let k=0;k<uv.count;k++)uv.setXY(k,(1208+uv.getX(k)*108)/1536,1-(94+j*17+(1-uv.getY(k))*19)/1024)
 const plate=new T.Mesh(geo,mt);plate.position.set(0,57-j*21,-5);ring.add(plate)
 }
 for(const s of [-1,1]){
 const hip=group(root,s*60,-540,0),knee=group(hip,0,-215,0),arm=group(body,s*104,204,0),elbow=group(arm,s*39,-155,0)
 const A=[s*104,214,0],B=[s*143,369,0],H=[s*60,540,0],K=[s*60,755,0]
 const armRows=(rows)=>rows.map(([y,x,w,d,z=0])=>[y,w,d,s*x,z,268-s*x,1263+s*x,w*.91])
 form(arm,A,armRows([[197,99,16,33],[216,109,32,48],[244,114,34,54],[270,120,33,51],[300,127,31,45],[320,132,30,44],[333,133,36,47],[343,136,30,40],[361,140,35,41],[379,142,34,40],[389,144,31,36]]),.064)
 for(let j=0;j<3;j++){
 const y=183+j*17
 form(arm,A,armRows([[y,89+j*9,9,24],[y+13,102+j*8,22,44],[y+28,113+j*8,27,52],[y+31,113+j*8,24,51]]),.025)
 }
 form(elbow,B,armRows([[349,141,24,38],[369,144,34,42],[389,148,33,38],[400,151,29,34],[413,154,25,29],[437,161,23,26],[457,166,22,24],[482,171,19,21],[500,172,18,20]]),.049)
 const hand=group(elbow,s*29,-126,0);hand.scale.set(13.4,11.6,12.4);hand.position.y+=91;hand.rotation.y=s*.45;hand.rotation.z=-s*.06;sculpt(hand,1,s)
 const legRows=rows=>rows.map(([y,x,w,d,z=0])=>[y,w,d,s*x,z,268-s*x,1266+s*x,w*.86])
 form(hip,H,legRows([[535,58,53,64],[600,66,55,67],[665,68,57,68],[706,72,59,62],[729,72,55,59],[750,74,50,55],[765,75,57,56],[780,75,54,55]]),.046)
 form(knee,K,legRows([[729,73,47,48],[753,74,52,56],[768,74,56,53],[784,75,51,49],[796,76,37,41],[812,77,35,40],[840,78,34,38],[892,79,28,30],[922,80,26,29],[954,80,25,32],[979,80,29,59,19],[994,81,34,76,33],[1009,81,34,78,35],[1014,81,31,74,34]]),.034)
 const panel=group(body,0,0,0)
 const skirtRows=[[422,87,74],[451,94,81],[495,102,85],[548,111,90],[603,123,95],[648,134,101],[660,136,103],[675,137,104]]
 const panelMesh=form(panel,torso,skirtRows,.025,'skirt')
 // Split the hem at the centreline, so each side follows its own thigh.
 if(!guardMeshes.has('split'+id+':'+s)){
 const geo=panelMesh.geometry.clone(),idx=geo.index.array,cut=[]
 for(let k=0;k<idx.length;k+=3)if(s*(geo.attributes.position.getX(idx[k])+geo.attributes.position.getX(idx[k+1])+geo.attributes.position.getX(idx[k+2]))>=0)cut.push(idx[k],idx[k+1],idx[k+2])
 geo.setIndex(cut);guardMeshes.set('split'+id+':'+s,geo)}
 panelMesh.geometry=guardMeshes.get('split'+id+':'+s)
 panels.push(panel);joints.push({s,hip,knee,arm,elbow,panel})
 }
 if(soldier){const scabbard=group(body,-93,-6,47);scabbard.rotation.x=.46;scabbard.rotation.z=-.19
 const iron=0x887355
 part(scabbard,0,-128,0,17,265,23,0x39291e,round);part(scabbard,0,41,0,14,87,16,0x261d18,round);for(let band=0;band<13;band++)part(scabbard,0,band*5.8+5,0,15.3,2.8,17,0x524634,round).rotation.z=.19
 for(const h of [-254,-170,-26,81])part(scabbard,0,h,0,19,9,25,iron,round)
 part(scabbard,0,0,0,37,7,45,iron,round)
 

 for(const [sign,y,z] of [[1,460,74],[-1,461,-72]]){
 const pouch=form(body,torso,[[422,27,3,sign*69,z,192,1200,27],[441,35,12,sign*69,z,192,1200,34],[474,36,17,sign*69,z,192,1200,34],[499,31,10,sign*69,z,192,1200,30],[506,21,2,sign*69,z,192,1200,21]],.023)
 }
 }const spear=id>=0&&soldier?group(body,-143,-72,86):null
 if(spear){part(spear,0,201,0,15,1050,15,wood,round);part(spear,0,773,0,42,115,42,0x616467,new T.ConeGeometry(.5,1,6))}
 return {r,n,faceHeight:scale*917,tag:null,step:0,pose(step,move){
 const walk=Math.sin(step*(fit?175/fit.cm:1))*move*(fit?.age>60?.66:1),breath=Math.sin(t*1.6+id)
 root.position.y=1014+Math.abs(walk)*12
 body.rotation.x=(fit?.age>60?.15:.013)+.008*breath+.115*move;body.rotation.y=.105*walk+.022*breath
 skull.rotation.y=-.12*walk+.08*Math.sin(t*.82+id);skull.rotation.x=-body.rotation.x+.014*breath
 for(const {s,hip,knee,arm,elbow,panel} of joints){
 hip.rotation.x=.52*s*walk-.055;knee.rotation.x=.11+Math.max(0,s*Math.cos(step))*.76*move
 arm.rotation.x=.08-.43*walk*s;arm.rotation.z=s*(-.033+.02*breath)
 elbow.rotation.x=-.32-.33*move+.025*breath;panel.rotation.x=.22*s*walk-.012
 if(spear&&s<0){arm.rotation.x=-.15;elbow.rotation.x=-.8;spear.rotation.x=-.055+.055*walk}
 if(phase===2&&id>=0){arm.rotation.x=-.72+.33*Math.sin(t*3);elbow.rotation.x=-.58;spear.rotation.x=-.75+.5*Math.sin(t*3)}
 }
 }}
}
