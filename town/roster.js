// One fixed costume slot, height in cm, shoulder / waist scale, age, hem row per resident.
const roster=[
 [0,170,1.03,1.05,56,854],[1,153,1.08,1.26,54,830],[2,173,.91,.94,38,634],
 [14,181,1.09,1.02,43,743],[13,166,1.02,1.13,65,714],[3,178,1.23,1.16,46,780],
 [8,169,.95,.99,62,865],[16,183,.91,.87,19,640],[4,167,.93,.86,24,699],
 [17,175,1.16,1.19,45,703],[5,163,1.25,1.36,42,737],[18,179,1.07,1.04,36,738],
 [6,172,1,.93,47,738],[7,148,.93,1.12,74,826],[9,164,1.13,1.08,51,698],
 [10,182,.99,.89,23,662],[11,158,.84,.81,35,944],[19,174,1.04,.96,55,690],
 [15,176,.96,.92,26,710],[12,160,.82,.78,18,620]]
const wardrobe=costumeMaps.map(skinMap)
function tailor(id,soldier){
 const [slot,cm,shoulder,waist,age,hem]=roster[id]
 const center=[159,472,786,1098,158,474,781,1094,157,476,783,1095,157,467,781,1096,157,470,787,1094][slot]
 const cap=[6,18,20,7,9,9,7,49,4,14,5,9,5,6,4,6,5,4,3,6][slot]
 const chin=[100,107,102,104,104,107,103,134,111,99,99,101,94,111,105,104,101,111,98,111][slot]
 const mat=new THREE.MeshStandardMaterial({map:wardrobe[slot>>2],roughness:.94,side:THREE.DoubleSide})
 function dress(mesh,origin,mode){
 const g=mesh.geometry=mesh.geometry.clone(),ps=g.attributes.position,uv=g.attributes.uv
 for(let j=0;j<ps.count;j++){
 let x=ps.getX(j)+origin[0],y=origin[1]-ps.getY(j),z=ps.getZ(j)+origin[2]
 let sy=y*.607,dx=x*.60
 const back=j>=ps.count/2
 if(origin[1]===155){
 sy=cap+Math.max(0,y-5)*(chin-cap)/148
 dx=x*(soldier?.55:.56)
 if(mode==='cap'){ps.setX(j,x*1.02);ps.setZ(j,z*1.04)}
 }else if(mode==='skirt'){
 const pct=(y-422)/253
 ps.setY(j,origin[1]-(422+pct*(hem-422)));sy=(422+pct*(hem-422))*.607
 dx=x*.52
 }else if(origin[1]===418){
 dx=x*.565
 if(y<207)sy=chin+Math.max(0,y-140)*.49
 }else if(origin[1]===214||origin[1]===369){
 const cx=origin[0]>0?1:-1
 const mid=origin[1]===214?119+(y-210)*.14:143+(y-369)*.18
 dx=cx*(Math.min(86,67+(y-210)*.085)+(Math.abs(x)-mid)*.39)
 }else dx=Math.sign(x)*(42+(Math.abs(x)-72)*.39)
 if(back&&y<150)sy=y*.604
 uv.setXY(j,(center+(back?dx:-dx))/1254,1-((back?627:0)+clamp(sy,4,617))/1254)
 }
 g.computeVertexNormals();mesh.material=mat
 }
 return {slot,cm,shoulder,waist,age,hem,dress}
}
