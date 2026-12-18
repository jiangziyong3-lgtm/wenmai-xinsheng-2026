// Modern geography informs the arrangement. Coordinates outside the core are illustrative.
const roadX=z=>849-1450*(Math.max(0,Math.abs(z-550)-800)/10800)**2
const riverX=z=>4480-2200*((z-550)/11600)**2
const westLine=[[-2100,-11000],[-6600,-9700],[-8900,-7500],[-13200,-7200],[-15600,-3800],[-16700,-1100],[-15400,1200],[-17000,3100],[-13000,5700],[-12600,8100],[-7200,10500],[-2200,12100]]
const eastLine=[[6400,-11000],[8250,-8300],[12300,-6850],[13200,-4050],[14700,-2400],[13500,500],[15000,1900],[11900,5200],[12100,8100],[8100,10100],[6400,12100]]
const POI=[['北关',roadX(-11000),-11000],['云台',roadX(3100),3100],['南关',roadX(12100),12100],['关市',900,550],['西山敌楼',-15600,-3800],['东山敌楼',13500,500],['校场',-1060,-4520]]
function groundY(x,z){
 const u=x<0?(-2100-x)/14800:(x-6400)/8800,m=clamp(u,0,1),h=m*m*(3-2*m)
 return h*(x<0?6200:4100)+h*(1-h)*(420*Math.sin(z*.0019+x*.0013)+250*Math.sin(z*.0043-x*.0021))
}
function valleySolid(x,z){
 if(Math.abs(z-3100)<315&&Math.abs(x-roadX(3100))>88&&Math.abs(x-roadX(3100))<540)return true
 if(Math.abs(x-riverX(z))<490&&Math.min(Math.abs(z+4800),Math.abs(z-5300))>100)return true
 return compounds.some(([a,b])=>Math.abs(x-a)<202&&Math.abs(z-b)<144)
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
 for(let z of [-11000,12100]){
 const cx=roadX(z)
 for(let [a,b] of [[-2100,cx-106],[cx+106,6400]])run(a,z,b,z,166,242,120,surface(0,2,Math.max(2,(b-a)/120)))
 const gate=group(street,cx,0,z);gate.scale.set(1.4,1.4,1.4)
 part(gate,0,149,0,284,62,125,0x636364).material=surface(0,3,1)
 part(gate,0,223,0,234,88,124,wood);tileRoof(gate,260,196,268)
 for(let s of [-1,1]){let sign=label(gate,z<0?'北关':'南关',0,149,s*64,72);if(s<0)sign.rotation.y=Math.PI}
 }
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
 for(let j=0;j<480;j++){
 const x=(rand()-.51)*32500,z=rand()*21600-10300
 if(x>-1800&&x<6100)continue
 const h=groundY(x,z);part(street,x,h+100,z,14,210,14,wood,round)
 for(let a=0;a<3;a++)part(street,x,h+148+a*48,z,126-24*a,110,126-24*a,0x35443d,cone)
 }
}
