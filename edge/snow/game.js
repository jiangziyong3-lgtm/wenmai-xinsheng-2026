import * as THREE from './vendor/r118/namespace.js';
import {entity_manager} from './orig-engine/entity-manager.js';
import {entity} from './orig-engine/entity.js';
import {player_entity} from './orig-engine/player-entity.js';
import {player_input} from './orig-engine/player-input.js';
import {third_person_camera} from './orig-engine/third-person-camera.js';
import {gltf_component} from './orig-engine/gltf-component.js';
import {spatial_hash_grid} from './orig-engine/spatial-hash-grid.js';
import {spatial_grid_controller} from './orig-engine/spatial-grid-controller.js';
class Winter {
 constructor(){this.renderer=new THREE.WebGLRenderer({canvas:document.querySelector('#view'),antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});this.renderer.outputEncoding=THREE.sRGBEncoding;this.renderer.gammaFactor=2.2;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.setPixelRatio(1);this.renderer.setSize(innerWidth,innerHeight);this.renderer.physicallyCorrectLights=true;
 this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0xb7c8d4);this.scene.fog=new THREE.FogExp2(0xc3d2db,.0062);this.camera=new THREE.PerspectiveCamera(56,innerWidth/innerHeight,.10,1100);this.camera.position.set(0,4,-11);window.addEventListener('resize',()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight)});
 this.hemi=new THREE.HemisphereLight(0xb7d3ec,0x8f999d,1.55);this.scene.add(this.hemi);let sun=new THREE.DirectionalLight(0xffedda,2.3);sun.position.set(-35,48,-30);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-38,right:38,top:34,bottom:-34,near:.1,far:140});sun.shadow.bias=-.0003;this.scene.add(sun,sun.target);sun.target.position.set(0,0,1);this.sun=sun;let rim=new THREE.DirectionalLight(0x98c3df,.82);rim.position.set(30,18,25);this.scene.add(rim);
 this.ground=new THREE.PlaneBufferGeometry(700,700,72,72);let gp=this.ground.attributes.position;for(let i=0;i<gp.count;i++){let x=gp.getX(i),y=gp.getY(i),d=Math.hypot(x,y);gp.setZ(i,Math.min(10,d*d*.0032)+Math.sin(x*.112)*Math.cos(y*.119)*.6*Math.min(1,d/18)+Math.sin(x*.31+y*.262)*.16*Math.min(1,d/13));}this.ground.computeVertexNormals();let snow=new THREE.Mesh(this.ground,new THREE.MeshStandardMaterial({color:0xa7becd,roughness:.94}));snow.rotation.x=-Math.PI/2;snow.receiveShadow=true;this.scene.add(snow);
 this.manager=new entity_manager.EntityManager();this.grid=new spatial_hash_grid.SpatialHashGrid([[-1000,-1000],[1000,1000]],[100,100]);this.loadControllers();this.loadModels();this.snow();this.flakes();this.clock=new THREE.Clock();this.loop();
 }
 loadControllers(){let g=new entity.Entity();g.AddComponent(new spatial_grid_controller.SpatialGridController({grid:this.grid}));this.manager.Add(g,'grid');let player=new entity.Entity();player.SetPosition(new THREE.Vector3(0,0,-8));player.AddComponent(new player_input.BasicCharacterControllerInput({camera:this.camera}));player.AddComponent(new spatial_grid_controller.SpatialGridController({grid:this.grid}));player.AddComponent(new player_entity.BasicCharacterController({scene:this.scene,camera:this.camera,grid:this.grid,startPos:new THREE.Vector3(0,0,-8)}));this.manager.Add(player,'player');this.player=player;this.pc=player.GetComponent('BasicCharacterController');let cam=new entity.Entity();cam.AddComponent(new third_person_camera.ThirdPersonCamera({camera:this.camera,target:player}));this.manager.Add(cam,'third-person-camera');}
 loadModels(){
  let cache={};this.pending=[];
 let mount=(name,x,y,z,scale,rot=0,opt={})=>{
  let e=new entity.Entity();e.SetPosition(new THREE.Vector3(x,y,z));
  let params={scene:this.scene,resourcePath:'./assets/'+name+'/',resourceName:'model.gltf',scale,receiveShadow:true,castShadow:true};
  let c=new gltf_component.StaticModelComponent(params);
  c._OnLoaded=(o)=>{
   o.position.copy(e._position);o.scale.setScalar(scale);o.rotation.y=rot;
   o.traverse((m)=>{
    if(!m.isMesh)return;m.receiveShadow=true;m.castShadow=true;if(!m.material)return;
    for(let mat of [].concat(m.material)){
     if(mat.map)mat.map.encoding=THREE.sRGBEncoding;
     mat.metalness=0;mat.roughness=Math.max(.68,mat.roughness||1);mat.color.multiplyScalar(opt.snow?1.35:.84);mat.needsUpdate=true;
    }
   });
   this.scene.add(o);
   if(opt.collider){this.colliders=this.colliders||[];this.colliders.push({x,z,r:opt.collider});}
   this.loaded=(this.loaded||0)+1;
  };
  e.AddComponent(c);this.manager.Add(e,name+'-'+x+'-'+z+'-'+Math.random());
 };
  this.mount=mount;this.count=0;this.failed=0;
  // An actual photoscanned coast cliff gives a grounded rock wall. Rotate/scale it as landscape art, not measured Gubei geography.
  this.count++;this.mount('coastal_cliff_01',-1,-2.1,-24.5,.90,.07,{snow:true});
  this.count++;this.mount('coastal_cliff_01',-29,-1,-30,1.04,-1.25,{snow:true});
  this.count++;this.mount('coastal_cliff_01',28,-2.6,-31,1.12,1.32,{snow:true});
  for(let [n,x,y,z,s,r] of [['rock_face_01',-12,0,-9,1.3,1.2],['rock_face_01',11,0,-11,1.15,2.9],['rock_face_02',-8,0,-15,.98,2.2],['rock_face_02',7,0,-17,1.28,-.5],['rock_face_01',-20,0,-16,2.1,1.4],['rock_face_02',18,0,-18,1.4,1.1]]){this.count++;this.mount(n,x,y,z,s,r,{snow:true});}
  for(let [n,x,z,s,r] of [['boulder_01',-6,-2,1.1,1.2],['boulder_01',6,-2,.68,2.6],['namaqualand_boulder_02',-8.2,2,1.2,.33],['namaqualand_boulder_02',8.5,1,.8,2.1],['rock_07',-4.3,-4,.19,.85],['rock_07',5.4,-3.6,.14,1.8],['rock_07',2.9,-2.4,.16,2],['rock_07',-11,5,.32,2.1],['rock_07',11,5,.32,1.4],['rock_07',-2.8,1,.15,1]]){this.count++;this.mount(n,x,0,z,s,r,{snow:true});}
  // Photoscanned 1k fir patches: many individuals and mixed sizes, high contrast of dark fine needles against snow.
  for(let i=0;i<12;i++){let right=i%2===0;let x=(right?1:-1)*(4.8+(i%5)*1.55+.4*Math.sin(i*5.3)),z=-10+(i%4)*3.7+.8*Math.cos(i*5.7);this.count++;this.mount('fir_sapling',x,-.05,z,1.15+(i%3)*.3,1.1+i*.45,{snow:true});}
  for(let i=0;i<8;i++){let x=(i%2?1:-1)*(7+(i%3)*2.1),z=5+(i%4)*2.9;this.count++;this.mount('fir_sapling',x,.12,z,.95+(i%3)*.36,i*.4,{snow:true});}
 }
 snowcap(x,z,s){let geo=new THREE.SphereGeometry(.52,16,8);let mat=new THREE.MeshStandardMaterial({color:0xe8eff2,roughness:.99});let mesh=new THREE.Mesh(geo,mat);let y0=s*.43;mesh.scale.set(s*1.30,s*.28,s*1.19);mesh.position.set(x,y0+.045,z);mesh.receiveShadow=true;mesh.castShadow=true;this.scene.add(mesh)}
 snow(){let g=new THREE.BufferGeometry();let n=900;let base=new Float32Array(n*3);for(let i=0;i<n;i++){let r=4+Math.sqrt(Math.random())*55,t=Math.random()*Math.PI*2;base[i*3]=Math.cos(t)*r;base[i*3+1]=Math.random()*28;base[i*3+2]=Math.sin(t)*r}g.setAttribute('position',new THREE.BufferAttribute(base,3));g.setAttribute('aPhase',new THREE.BufferAttribute(Float32Array.from({length:n},()=>Math.random()*6.28),1));let mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uTime:{value:0}},vertexShader:`attribute float aPhase; uniform float uTime; varying float vA; void main(){vec3 p=position; float fall=mod(p.y-uTime*(.98+sin(aPhase)*.36),28.0);p.x=p.x+sin(aPhase+uTime*.22)*.7;p.y=fall+.12;p.z=p.z+cos(aPhase)*.4;vA=clamp(fall*.5,0.,1.)*clamp((28.-fall)*.45,0.,1.);vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=min(24.0,11.0/max(1.0,-mv.z));}`,fragmentShader:`varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.0,.99,.95,smoothstep(.5,.05,d)*vA*.7);}`});this.precip=new THREE.Points(g,mat);this.precip.frustumCulled=false;this.scene.add(this.precip);}
 flakes(){this.lastT=0;}
 loop(t=0){requestAnimationFrame(t=>this.loop(t));if(!this.t0)this.t0=t;let dt=Math.min(this.clock.getDelta(),.05);this.manager.Update(dt);if(!this.mounted){this.mounted=true;const m=this.pc._target;this.renderer.setSize(960,600);const base=this.player._position.clone();this.anchor=base.clone();if(m){this.player._target=m;this.player._target.position.copy(base);this.pc._target.position.copy(base);this.pc._target.rotation.y=0;}}if(this.pc._target){let p=this.player._position;if(!this.lastPos)this.lastPos=p.clone();let dx=p.x-this.lastPos.x,dz=p.z-this.lastPos.z;if(dx*dx+dz*dz<1){this.anchor.x+=dx;this.anchor.z+=dz;p.copy(this.anchor)}this.lastPos.copy(p);let moving=Math.abs(this.pc._velocity.z)>.15;this.pc._target.position.copy(this.anchor);this.pc._target.position.y=.02+ ((!this.pc._stateMachine._currentState||this.pc._stateMachine._currentState.Name==='idle')?0:Math.abs(Math.sin((this.animT=(this.animT||0)+dt)*7.0))*.025);}
 if(this.precip)this.precip.material.uniforms.uTime.value=(t-this.t0)*.001;if(this.frameCount=(this.frameCount||0)+1,this.frameCount===2)this.renderer.setSize(innerWidth,innerHeight);this.renderer.render(this.scene,this.camera);if(!this.ready&&this.mounted&&this.pc._target&&this.pc._stateMachine._currentState&&!window.__winter){this.ready=true;window.__winter=this;document.querySelector('#loading').remove();}
 }
}
window.__gate=new Winter();
