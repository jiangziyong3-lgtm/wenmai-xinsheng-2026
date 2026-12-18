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
let last=performance.now()
actions.forEach((a,i)=>a.setEffectiveWeight(i?0:1).play())
const stride=actions[1].getClip().duration, sprint=actions[2].getClip().duration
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
 // Drive blend weights from actual ground speed, including deceleration and collisions.
 const v=Math.max(0,gait.actual)
 const walk=T.MathUtils.smoothstep(v,1,24)
 const run=T.MathUtils.smoothstep(v,56,108)
 actions[0].setEffectiveWeight(1-walk)
 actions[1].setEffectiveWeight(walk-run)
 actions[2].setEffectiveWeight(run)
 // Median planted-foot travel sampled from the two clips at the fitted scale.
 const distance=(1-run)*44.47*stride+run*109.99*sprint
 const cadence=Math.max(v,16)/distance
 actions[1].timeScale=stride*cadence
 actions[2].timeScale=sprint*cadence
 const dtActive=paused||document.hidden?0:dt
 mixer.update(dtActive)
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
