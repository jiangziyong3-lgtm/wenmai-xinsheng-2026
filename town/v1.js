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
const fadeMaterials=new Set()
model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))fadeMaterials.add(m)})
root.userData.fade=alpha=>{
 for(const m of fadeMaterials){
  const blended=alpha<.999
  if(m.transparent!==blended){m.transparent=blended;m.depthWrite=!blended;m.needsUpdate=true}
  m.opacity=alpha
 }
}
// Correct the shield stance around the hips. Aim the two arm chains in character
// space from the opposite leg's stride, preserving the original wrist and finger rig.
const joint=name=>model.getObjectByName(name)
const hips=joint('Hips'),leftHip=joint('LeftUpLeg'),rightHip=joint('RightUpLeg')
const limbs=['Left','Right'].map((side,i)=>({
 upper:joint(side+'Arm'),lower:joint(side+'ForeArm'),hand:joint(side+'Hand'),
 thigh:joint(side+'UpLeg'),shin:joint(side+'Leg'),foot:joint(side+'Foot'),sign:i?-1:1
}))
const scratch=new T.Vector3(),direction=new T.Vector3(),qFix=new T.Quaternion()
const axisY=new T.Vector3(0,1,0),baseRotation=model.quaternion.clone(),hipLocal=new T.Vector3()
function pointBone(bone,child,x,y,z){
 const local=scratch.set(x,y,z).applyAxisAngle(axisY,root.rotation.y)
 const parentRotation=bone.parent.getWorldQuaternion(qFix).invert()
 local.applyQuaternion(parentRotation).normalize()
 direction.copy(child.position).normalize().applyQuaternion(bone.quaternion)
 bone.quaternion.premultiply(qFix.setFromUnitVectors(direction,local))
}
const beforePose=new T.Quaternion(),footWorld=new T.Quaternion()
function naturalPose(walk,run){
 model.quaternion.copy(baseRotation)
 model.position.x=0;model.position.z=0
 const hipSpan=scratch.copy(leftHip.position).sub(rightHip.position).applyQuaternion(hips.quaternion)
 const turn=Math.atan2(hipSpan.z,hipSpan.x)*(1-.86*walk)
 model.quaternion.premultiply(qFix.setFromAxisAngle(axisY,turn))
 hipLocal.copy(hips.position).multiply(model.scale).applyQuaternion(model.quaternion)
 model.position.x=-hipLocal.x;model.position.z=-hipLocal.z;model.position.y=-bounds.min.y*s+3.8*(1-walk)
 for(const a of limbs){
  if(walk<1){
   a.foot.getWorldQuaternion(footWorld)
   beforePose.copy(a.thigh.quaternion)
   pointBone(a.thigh,a.shin,.11*a.sign,-1,.14+.05*a.sign)
   a.thigh.quaternion.slerp(beforePose,walk)
   beforePose.copy(a.shin.quaternion)
   pointBone(a.shin,a.foot,.055*a.sign,-1,-.14+.05*a.sign)
   a.shin.quaternion.slerp(beforePose,walk)
   a.foot.quaternion.copy(a.shin.getWorldQuaternion(qFix).invert().multiply(footWorld))
  }
  const leg=root.worldToLocal(a.foot.getWorldPosition(scratch)).z
  const swing=clamp(-leg*.053,-.86,.86)*walk
  const load=phase===2&&water&&a.sign<0
  pointBone(a.upper,a.lower,a.sign*(load?.32:.14),-1,load?.08:swing-.12-.23*run)
  pointBone(a.lower,a.hand,a.sign*.045,-1,load?.24:swing+.21+run*.91)
 }
}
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
 naturalPose(walk,run)
 footfalls(v)
}
window.guardReady={size,s}
const panorama=new T.TextureLoader().load('mountains.jpg')
panorama.wrapS=T.MirroredRepeatWrapping
panorama.repeat.set(6,8.28)
panorama.offset.y=-3.64
const backdrop=new T.Mesh(new T.CylinderGeometry(15500,15500,96000,96,1,true),new T.MeshBasicMaterial({map:panorama,side:T.BackSide,fog:false,color:0xd1d6d9,depthWrite:false}))
backdrop.renderOrder=-10
backdrop.onBeforeRender=()=>{backdrop.position.set(cam.position.x,cam.position.y+800,cam.position.z)}
backdrop.frustumCulled=false
scene.add(backdrop)

// Trigger short boot impacts from the animated ankle crossing its lowest point.
const feet=['LeftFoot','RightFoot'].map(name=>({bone:model.getObjectByName(name),y:null,dy:0}))
const footPosition=new Vector3()
let audio,noise,master,lastImpact=-1,muted=false
function unlockSound(){
 if(audio){if(audio.state==='suspended')audio.resume().catch(()=>{});return}
 if(!window.AudioContext)return
 audio=new AudioContext()
 master=audio.createGain();master.gain.value=muted?0:.45;master.connect(audio.destination)
 noise=audio.createBuffer(1,Math.floor(audio.sampleRate*.18),audio.sampleRate)
 const data=noise.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
}
window.addEventListener('pointerdown',unlockSound)
window.addEventListener('keydown',e=>{
 unlockSound()
 if(e.code==='KeyV'&&!e.repeat){
  muted=!muted
  if(master)master.gain.setTargetAtTime(muted?0:.45,audio.currentTime,.012)
  say(muted?'脚步声已关':'脚步声已开')
 }
})
function bootImpact(v){
 const now=audio.currentTime
 if(now-lastImpact<.18)return
 lastImpact=now
 const volume=.18+.18*Math.min(v/154,1)
 for(const [hz,delay,level,length] of [[142,0,1,.115],[1080,.017,.22,.075],[3200,.037,.055,.09]]){
  const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
  src.buffer=noise;src.playbackRate.value=.94+Math.random()*.12
  filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=hz<200?1.5:.65
  const start=now+delay
  gain.gain.setValueAtTime(.0001,start)
  gain.gain.exponentialRampToValueAtTime(volume*level,start+.005)
  gain.gain.exponentialRampToValueAtTime(.0001,start+length)
  src.connect(filter).connect(gain).connect(master)
  src.start(start);src.stop(start+length+.01)
 }
}
function footfalls(v){
 if(!audio||muted||paused||document.hidden||phase===5||audio.state!=='running')return
 for(const f of feet){
  if(!f.bone)continue
  const y=f.bone.getWorldPosition(footPosition).y-root.position.y
  const dy=f.y===null?0:y-f.y
  if(v>18&&f.dy<0&&dy>=0&&y<12)bootImpact(v)
  f.dy=dy;f.y=y
 }
}
