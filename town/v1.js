import {FBXLoader} from './motion/r160/FBXLoader.js'
import {AnimationMixer,Box3,Vector3} from './motion/r160/three.module.js'
const loader=new FBXLoader().setPath('./motion/')
const [model,...motions]=await Promise.all(['castle_guard_01','Sword And Shield Idle','Sword And Shield Walk','Sword And Shield Run'].map(n=>loader.loadAsync(n+'.fbx')))
const mixer=new AnimationMixer(model)
const actions=motions.map(m=>{
 const clip=m.animations[0]
 for(const track of clip.tracks)if(track.name.endsWith('.position')){
  const v=track.values
  for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2]}
 }
 return mixer.clipAction(clip)
})
let current=actions[0].play(),last=performance.now()
mixer.update(.1)
model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;for(const m of [].concat(o.material)){if(m.map)m.map.colorSpace='srgb';m.shininess=7}}})
model.updateMatrixWorld(true)
const bounds=new Box3().setFromObject(model,true),size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3())
const s=63/size.y
if(!Number.isFinite(s)||s<=0)throw Error('Invalid guard bounds')
const actor=cast[0],root=actor.r
model.scale.multiplyScalar(s)
model.position.set(-center.x*s,-bounds.min.y*s,-center.z*s)
root.children.forEach(c=>c.visible=false)
root.add(model)
actor.pose=(_,moving)=>{
 const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now
 const next=actions[moving>.12?(keys.has('ShiftLeft')||keys.has('shift')?2:1):0]
 if(next!==current){current.fadeOut(.17);next.reset().fadeIn(.17).play();current=next}
 mixer.update(dt)
}
window.guardReady={size,s}
const panorama=new T.TextureLoader().load('mountains.jpg')
panorama.wrapS=T.MirroredRepeatWrapping
panorama.repeat.set(6,2.76)
panorama.offset.y=-.88
const backdrop=new T.Mesh(new T.CylinderGeometry(15500,15500,32000,96,1,true),new T.MeshBasicMaterial({map:panorama,side:T.BackSide,fog:false,color:0xd1d6d9,depthWrite:false}))
backdrop.renderOrder=-10
backdrop.onBeforeRender=()=>{backdrop.position.set(cam.position.x,cam.position.y+800,cam.position.z)}
backdrop.frustumCulled=false
scene.add(backdrop)
