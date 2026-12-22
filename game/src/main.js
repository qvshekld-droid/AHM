import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ba9b6);
scene.fog = new THREE.Fog(0x9ba9b6, 105, 320);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, .1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
$('canvas-host').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xdce9ff, 0x40382e, 1.65));
const sun = new THREE.DirectionalLight(0xffd5a5, 3.2);
sun.position.set(-80, 110, 75);
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 110;
sun.shadow.camera.bottom = -110;
sun.shadow.bias = -0.00015;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x9eb9d0, .8);
fill.position.set(80, 45, -70);
scene.add(fill);

const loader = new GLTFLoader();
const collisionBoxes = [];
const vehicles = [];
const state = {
  ready:false, started:false, mode:'walk', keys:new Set(),
  player:new THREE.Vector3(0,0,-13), yaw:0, pitch:.16,
  joyX:0, joyY:0, sprint:false, hasKey:false,
  activeVehicle:null, prompt:null, elapsed:0, stepClock:0,
  mixer:null, actions:{}, audio:null, master:null,
  engineOsc:null, engineGain:null, finish:false
};
let playerRig = null;
let keyModel = null;

const mat = (color, roughness=.8, metalness=0, extras={}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extras });
const M = {
  grass:mat(0x526448,.98), stone:mat(0x999387,.92),
  pale:mat(0xc9c0ad,.82), marble:mat(0xd7d0c1,.34,.08),
  gold:mat(0xb68b4c,.25,.66), dark:mat(0x20272a,.86),
  glass:mat(0x29424d,.17,.18,{transparent:true,opacity:.84}),
  water:mat(0x4d9baf,.14,.26,{transparent:true,opacity:.84}),
  hedge:mat(0x314d37,.98), bark:mat(0x59402d,.95),
  tile:mat(0x235c72,.4,.08)
};
function progress(value,label){
  $('boot-progress').style.width=Math.max(0,Math.min(100,value))+'%';
  $('boot-status').textContent=label;
}
function toast(message){
  const node=$('toast');node.textContent=message;node.classList.remove('hidden');
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.classList.add('hidden'),2200);
}
function mission(title,detail){$('stage-label').textContent=title;$('mission-text').textContent=detail;}
function fail(message){
  $('boot-screen').classList.add('hidden');$('error-screen').classList.remove('hidden');
  $('error-message').textContent=message;window.__GAME_BOOT_STATE__.failed=true;
}
function addMesh(geo,material,x,y,z,parent=scene){
  const object=new THREE.Mesh(geo,material);object.position.set(x,y,z);
  object.castShadow=true;object.receiveShadow=true;parent.add(object);return object;
}
function box(x,y,z,w,h,d,material,parent=scene){
  return addMesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
}
function cylinder(x,y,z,rt,rb,h,material,parent=scene,n=32){
  return addMesh(new THREE.CylinderGeometry(rt,rb,h,n),material,x,y,z,parent);
}
function plane(x,z,w,d,material){
  const object=addMesh(new THREE.PlaneGeometry(w,d),material,x,.01,z);
  object.rotation.x=-Math.PI/2;return object;
}
function addCollision(x,z,w,d){collisionBoxes.push({x,z,hx:w/2,hz:d/2});}
function pavingTexture(){
  const c=document.createElement('canvas');c.width=c.height=1024;
  const g=c.getContext('2d');g.fillStyle='#77736b';g.fillRect(0,0,1024,1024);
  for(let i=0;i<23000;i++){
    const x=Math.random()*1024,y=Math.random()*1024,n=75+Math.floor(Math.random()*90);
    g.fillStyle='rgba('+n+','+(n-5)+','+(n-12)+','+(Math.random()*.16)+')';
    g.fillRect(x,y,1+Math.random()*3,1+Math.random()*3);
  }
  g.strokeStyle='rgba(40,40,40,.16)';
  for(let y=0;y<1024;y+=64)for(let x=0;x<1024;x+=64)g.strokeRect(x+1,y+1,62,62);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(10,10);t.anisotropy=8;
  return new THREE.MeshStandardMaterial({map:t,roughness:.94});
}
function addTree(x,z,scale=1){
  const group=new THREE.Group();group.position.set(x,0,z);group.scale.setScalar(scale);scene.add(group);
  cylinder(0,2.1,0,.24,.34,4.2,M.bark,group,16);
  for(let i=0;i<4;i++)addMesh(new THREE.ConeGeometry(1.7-i*.2,3.8,12),M.hedge,0,4.2+i*1.5,0,group);
  addCollision(x,z,1.45*scale,1.45*scale);
}
function addHedge(x,z,w,d){box(x,.65,z,w,1.3,d,M.hedge);addCollision(x,z,w,d);}
function addLamp(x,z){
  cylinder(x,2.5,z,.085,.11,4.8,M.dark);cylinder(x,4.9,z,.32,.38,.48,M.gold);
  addMesh(new THREE.SphereGeometry(.21,18,14),mat(0xffd69a,.2,0,{emissive:0xffa848,emissiveIntensity:1.4}),x,4.9,z);
  const light=new THREE.PointLight(0xffbd79,2.2,17);light.position.set(x,4.7,z);scene.add(light);
}
function addFountain(x,z,scale=1){
  const group=new THREE.Group();group.position.set(x,0,z);group.scale.setScalar(scale);scene.add(group);
  cylinder(0,.35,0,3.8,4.1,.7,M.marble,group,48);
  cylinder(0,.73,0,3.25,3.4,.15,M.gold,group,48);
  cylinder(0,.84,0,3.08,3.08,.12,M.water,group,48);
  cylinder(0,1.28,0,.45,.65,.82,M.pale,group,32);
  cylinder(0,1.75,0,.98,1.08,.18,M.gold,group,32);
  const top=addMesh(new THREE.CircleGeometry(2.94,48),M.water,0,.93,0,group);top.rotation.x=-Math.PI/2;
  addCollision(x,z,8*scale,8*scale);
}
function createEnvironment(){
  const ground=addMesh(new THREE.PlaneGeometry(460,460),M.grass,0,-.2,36);ground.rotation.x=-Math.PI/2;
  const paving=pavingTexture();plane(0,3,86,86,paving);plane(0,86,38,116,paving);
  plane(0,94,15,116,mat(0x30363a,.95));
  for(const [x,z,w,d] of [[-31,-10,1.4,57],[31,-10,1.4,57],[-22,31,20,1.35],[22,31,20,1.35]])addHedge(x,z,w,d);
  for(const x of [-26,-18,18,26])for(const z of [-25,25])addTree(x,z,1.2);
  for(const x of [-30,30])for(let z=-5;z<115;z+=18)addTree(x,z,1.06);
  for(const x of [-16,16])for(let z=-28;z<119;z+=17)addLamp(x,z);
  addFountain(-17,-5,1.12);
  for(const x of [-22,22]){
    box(x,.15,18,8,.3,18,M.marble);box(x,.34,18,7.5,.16,17.5,M.hedge);
    for(let i=0;i<7;i++)addMesh(new THREE.SphereGeometry(.22,12,10),mat(i%2?0xa64a52:0xd9b96d,.7),x-2.8+i*.92,.72,18+Math.sin(i)*2);
  }
  for(let z=39;z<118;z+=12)for(const x of [-10.5,10.5]){
    cylinder(x,2.7,z,.45,.56,5.4,M.pale,scene,20);
    cylinder(x,5.55,z,.74,.78,.28,M.gold,scene,20);box(x,5.8,z,1.35,.2,1.35,M.pale);
  }
  for(const x of [-12,12]){
    box(x,7,128,2,14,2,M.pale);box(x,13.2,128,2.4,.38,2.3,M.gold);
    box(x,3.5,127.6,1.5,.28,2.2,M.tile);
  }
  const arch=addMesh(new THREE.TorusGeometry(11,.6,18,72,Math.PI),M.pale,0,13.2,127.3);
  arch.rotation.z=Math.PI;arch.scale.y=1.1;box(0,15,127,23,.5,2.8,M.gold);
  collisionBoxes.push(
    {x:-29,z:0,hx:1.1,hz:29},{x:29,z:0,hx:1.1,hz:29},
    {x:0,z:-29,hx:29,hz:1.1},{x:-20,z:29,hx:9,hz:1.1},{x:20,z:29,hx:9,hz:1.1}
  );
  for(let i=0;i<24;i++){
    const x=(i%2?1:-1)*(65+Math.random()*45),z=80+Math.random()*100,h=12+Math.random()*34;
    const tower=box(x,h/2,z,12+Math.random()*12,h,12+Math.random()*12,mat(0x777a79,.92));
    tower.castShadow=false;
  }
}
function normalizeVehicle(model,targetLength=4.55){
  model.updateMatrixWorld(true);let bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
  if(size.x>size.z){model.rotation.y=Math.PI/2;model.updateMatrixWorld(true);bounds=new THREE.Box3().setFromObject(model);size=bounds.getSize(new THREE.Vector3());}
  const scale=targetLength/Math.max(.001,size.z);model.scale.setScalar(scale);model.updateMatrixWorld(true);
  bounds=new THREE.Box3().setFromObject(model);const center=bounds.getCenter(new THREE.Vector3());
  model.position.x-=center.x;model.position.z-=center.z;model.position.y-=bounds.min.y;
  return {width:size.x*scale,length:targetLength};
}
async function loadPalace(){
  const sources=['/assets/palace-arabian.glb','/assets/palace-versailles.glb'];let last=null;
  for(const url of sources){
    try{
      const gltf=await loader.loadAsync(url),model=gltf.scene;model.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
      const factor=58/Math.max(size.x,size.z);model.scale.setScalar(factor);model.updateMatrixWorld(true);
      const scaled=new THREE.Box3().setFromObject(model),center=scaled.getCenter(new THREE.Vector3());
      model.position.set(-center.x,-scaled.min.y,-center.z);
      model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      scene.add(model);console.info('Palace GLB loaded',url);return model;
    }catch(error){last=error;console.warn('Palace source unavailable',url,error);}
  }
  throw new Error('مدل قصر بارگذاری نشد: '+(last?.message||'منبع در دسترس نیست'));
}
async function loadCharacter(){
  const gltf=await loader.loadAsync('/assets/explorer.glb'),model=gltf.scene;
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model);
  const scale=1.78/Math.max(.001,bounds.getSize(new THREE.Vector3()).y);
  model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;model.rotation.y=Math.PI;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const group=new THREE.Group();group.add(model);
  if(gltf.animations?.length){
    const clips=gltf.animations,find=r=>clips.find(c=>r.test(c.name));
    const idle=find(/idle|stand/i)||clips[0],walk=find(/walk|move/i)||idle,run=find(/run|sprint/i)||walk;
    state.mixer=new THREE.AnimationMixer(model);
    state.actions={idle:state.mixer.clipAction(idle),walk:state.mixer.clipAction(walk),run:state.mixer.clipAction(run)};
    playCharacter('idle');
  }
  return group;
}
function playCharacter(name){
  if(!state.mixer||!state.actions[name])return;const next=state.actions[name];
  for(const action of new Set(Object.values(state.actions))){
    if(action===next)action.reset().fadeIn(.18).play();else if(action.isRunning())action.fadeOut(.16);
  }
}
async function loadVehicle(path,name,position){
  const gltf=await loader.loadAsync(path),model=gltf.scene,measured=normalizeVehicle(model);
  const group=new THREE.Group();group.add(model);group.position.set(position.x,0,position.z);
  group.rotation.y=position.yaw||0;group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  scene.add(group);
  const vehicle={name,group,model,speed:0,length:measured.length,width:Math.max(1.9,measured.width),home:{x:position.x,z:position.z,yaw:position.yaw||0}};
  vehicles.push(vehicle);console.info('Full vehicle GLB loaded',name,measured);return vehicle;
}
function buildKey(){
  const group=new THREE.Group(),gold=new THREE.MeshPhysicalMaterial({color:0xc9a25d,metalness:.78,roughness:.22});
  const ring=addMesh(new THREE.TorusGeometry(.24,.055,10,30),gold,0,0,0,group);ring.rotation.x=Math.PI/2;
  const shaft=addMesh(new THREE.CylinderGeometry(.045,.045,.72,12),gold,.4,0,0,group);shaft.rotation.z=Math.PI/2;
  for(let i=0;i<3;i++)addMesh(new THREE.BoxGeometry(.13,.16,.07),gold,.64+i*.12,-.17,0,group);
  const glow=new THREE.PointLight(0xffd27d,2.1,6);glow.position.set(0,.4,0);group.add(glow);
  group.position.set(0,.8,8);scene.add(group);keyModel=group;
}
function initAudio(){
  if(state.audio)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  const ctx=new AC();state.audio=ctx;const master=ctx.createGain();master.gain.value=.28;master.connect(ctx.destination);state.master=master;
  const engine=ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  engine.type='sawtooth';engine.frequency.value=44;filter.type='lowpass';filter.frequency.value=120;gain.gain.value=.006;
  engine.connect(filter);filter.connect(gain);gain.connect(master);engine.start();state.engineOsc=engine;state.engineGain=gain;
  const length=ctx.sampleRate*3,buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*.18;
  const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;const low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=260;
  const ambient=ctx.createGain();ambient.gain.value=.035;noise.connect(low);low.connect(ambient);ambient.connect(master);noise.start();
}
function tone(freq,duration,type='sine',volume=.12){
  const ctx=state.audio;if(!ctx||!state.master)return;if(ctx.state==='suspended')ctx.resume();
  const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;osc.type=type;osc.frequency.setValueAtTime(freq,now);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.025);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(gain);gain.connect(state.master);osc.start(now);osc.stop(now+duration+.03);
}
function pickupSound(){tone(740,.12,'sine',.13);setTimeout(()=>tone(1040,.2,'sine',.12),90);}
function engineSound(){
  if(!state.engineOsc||!state.audio)return;const speed=state.activeVehicle?Math.abs(state.activeVehicle.speed):0;
  state.engineOsc.frequency.setTargetAtTime(45+speed*13,state.audio.currentTime,.08);
  state.engineGain.gain.setTargetAtTime(state.mode==='drive'?.035+speed*.004:.006,state.audio.currentTime,.12);
}
function honk(){tone(420,.32,'square',.12);setTimeout(()=>tone(525,.32,'square',.1),30);}
function stepSound(){tone(75,.055,'triangle',.05);}
function requestMouseLock(){
  if(matchMedia('(pointer:coarse)').matches||!renderer.domElement.requestPointerLock)return;
  try{const p=renderer.domElement.requestPointerLock();if(p&&typeof p.catch==='function')p.catch(e=>console.warn('Pointer lock',e));}
  catch(e){console.warn('Pointer lock unavailable',e);}
}
function startGame(){
  if(!state.ready)return;initAudio();if(state.audio?.state==='suspended')state.audio.resume();
  state.started=true;state.mode='walk';$('menu-screen').classList.add('hidden');$('hud').classList.remove('hidden');
  if(innerWidth<760)$('mobile-controls').classList.remove('hidden');
  mission('حیاط قصر','کلید طلایی را کنار حوض بردار و یکی از خودروها را انتخاب کن.');requestMouseLock();
}
function restartGame(){
  state.player.set(0,0,-13);playerRig.position.copy(state.player);playerRig.visible=true;
  for(const v of vehicles){v.group.position.set(v.home.x,0,v.home.z);v.group.rotation.y=v.home.yaw;v.speed=0;}
  state.mode='walk';state.activeVehicle=null;state.hasKey=false;state.finish=false;state.yaw=0;state.pitch=.16;keyModel.visible=true;
  $('mode-label').textContent='پیاده';$('end-screen').classList.add('hidden');$('hud').classList.remove('hidden');
  mission('حیاط قصر','کلید طلایی را کنار حوض بردار و یکی از خودروها را انتخاب کن.');state.started=true;requestMouseLock();
}
function endGame(){
  state.started=false;state.finish=true;if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
  $('hud').classList.add('hidden');$('mobile-controls').classList.add('hidden');$('end-screen').classList.remove('hidden');
  tone(880,.3,'sine',.13);setTimeout(()=>tone(1170,.4,'sine',.11),140);
}
function closestInteractable(){
  if(state.mode==='walk'){
    let best=null,dist=100;
    if(!state.hasKey){const d=Math.hypot(state.player.x,state.player.z-8);if(d<3.2){best={type:'key',distance:d};dist=d;}}
    for(const v of vehicles){const d=Math.hypot(state.player.x-v.group.position.x,state.player.z-v.group.position.z);if(d<5.2&&d<dist){best={type:'vehicle',vehicle:v,distance:d};dist=d;}}
    return best;
  }
  if(state.mode==='drive'&&Math.abs(state.activeVehicle.speed)<.7)return {type:'exitVehicle',distance:0};
  return null;
}
function interact(){
  if(!state.started)return;const target=closestInteractable();if(!target){toast('چیزی برای تعامل نزدیکت نیست.');return;}
  if(target.type==='key'){
    state.hasKey=true;keyModel.visible=false;pickupSound();mission('کلید پیدا شد','به خودروهای جلوی قصر برو و یکی را انتخاب کن.');toast('کلید طلایی را برداشتی.');
  }else if(target.type==='vehicle'){
    if(!state.hasKey){toast('اول کلید قصر را پیدا کن.');return;}
    state.activeVehicle=target.vehicle;state.mode='drive';playerRig.visible=false;$('mode-label').textContent=target.vehicle.name;
    mission('فرار از قصر','از مسیر سنگ‌فرش عبور کن و از دروازهٔ شمالی خارج شو.');tone(88,.42,'sawtooth',.16);
  }else if(target.type==='exitVehicle'){
    const v=state.activeVehicle,offset=new THREE.Vector3(2.8,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),v.group.rotation.y),spot=v.group.position.clone().add(offset);
    if(!blocked(spot.x,spot.z,.6)){state.player.set(spot.x,0,spot.z);playerRig.position.copy(state.player);playerRig.visible=true;state.mode='walk';state.activeVehicle=null;$('mode-label').textContent='پیاده';mission('محوطهٔ قصر','می‌توانی دوباره سوار خودرو شوی.');}
    else toast('کنار خودرو فضای کافی برای پیاده شدن نیست.');
  }
}
function blocked(x,z,radius){
  if(x < -47+radius || x > 47-radius || z < -34+radius || z > 170-radius)return true;
  for(const o of collisionBoxes){const cx=Math.max(o.x-o.hx,Math.min(x,o.x+o.hx)),cz=Math.max(o.z-o.hz,Math.min(z,o.z+o.hz));if((x-cx)**2+(z-cz)**2<radius*radius)return true;}
  return false;
}
function updateWalk(dt){
  const f=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0)-state.joyY;
  const s=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0)+state.joyX;
  const mag=Math.hypot(f,s);if(mag<.05){playCharacter('idle');return;}
  const speed=state.sprint?6.2:3.75,fx=Math.sin(state.yaw),fz=Math.cos(state.yaw),rx=Math.cos(state.yaw),rz=-Math.sin(state.yaw);
  const dx=(fx*f+rx*s)/mag*speed*dt,dz=(fz*f+rz*s)/mag*speed*dt,nx=state.player.x+dx,nz=state.player.z+dz;
  if(!blocked(nx,state.player.z,.48))state.player.x=nx;if(!blocked(state.player.x,nz,.48))state.player.z=nz;
  playerRig.position.copy(state.player);playerRig.rotation.y=Math.atan2(dx,dz);playCharacter(state.sprint?'run':'walk');
  if(state.elapsed-state.stepClock>.38){stepSound();state.stepClock=state.elapsed;}
}
function updateDrive(dt){
  const v=state.activeVehicle;
  const throttle=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0);
  const steer=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0)+state.joyX;
  const handbrake=state.keys.has(' '),accel=throttle>0?10:throttle<0?7:0;
  v.speed+=throttle*accel*dt;if(throttle===0)v.speed=THREE.MathUtils.damp(v.speed,0,handbrake?9:1.7,dt);
  v.speed=THREE.MathUtils.clamp(v.speed,-7,26);if(handbrake)v.speed=THREE.MathUtils.damp(v.speed,0,7,dt);
  const steerPower=Math.min(1,Math.abs(v.speed)/4);v.group.rotation.y+=steer*1.22*steerPower*dt*Math.sign(v.speed||1);
  const dx=Math.sin(v.group.rotation.y)*v.speed*dt,dz=Math.cos(v.group.rotation.y)*v.speed*dt,nx=v.group.position.x+dx,nz=v.group.position.z+dz;
  if(!blocked(nx,nz,2.25)){v.group.position.x=nx;v.group.position.z=nz;}else{v.speed*=-.18;tone(115,.08,'triangle',.1);}
  if(nz>125&&Math.abs(nx)<14)endGame();
}
function cameraUpdate(dt){
  const target=state.mode==='drive'?state.activeVehicle.group.position:state.player;
  const distance=state.mode==='drive'?11.8:7.8,height=state.mode==='drive'?5.2:3.4;
  const desired=target.clone().add(new THREE.Vector3(Math.sin(state.yaw)*distance,height,-Math.cos(state.yaw)*distance));
  camera.position.lerp(desired,1-Math.exp(-5.2*dt));camera.lookAt(target.x,target.y+(state.mode==='drive'?1.1:1.35),target.z);
}
function updatePrompts(){
  state.prompt=closestInteractable();const element=$('interaction-prompt');
  if(!state.prompt){element.classList.add('hidden');return;}
  element.textContent=state.prompt.type==='key'?'E · برداشتن کلید':state.prompt.type==='vehicle'?'E · سوار شدن':'E · پیاده شدن';
  element.classList.remove('hidden');
}
function bindInputs(){
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();state.keys.add(k);if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(k==='e'||k==='f')interact();if(k==='shift')state.sprint=true;if(k==='h')honk();});
  window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();state.keys.delete(k);if(k==='shift')state.sprint=false;});
  renderer.domElement.addEventListener('click',()=>{if(state.started&&!matchMedia('(pointer:coarse)').matches&&document.pointerLockElement!==renderer.domElement)requestMouseLock();});
  document.addEventListener('pointerlockchange',()=>document.body.classList.toggle('pointer-locked',document.pointerLockElement===renderer.domElement));
  document.addEventListener('mousemove',e=>{if(!state.started||matchMedia('(pointer:coarse)').matches)return;const dx=document.pointerLockElement===renderer.domElement?(e.movementX||0):0,dy=document.pointerLockElement===renderer.domElement?(e.movementY||0):0;state.yaw-=dx*.0023;state.pitch=THREE.MathUtils.clamp(state.pitch+dy*.0017,-.12,.62);});
  const stick=$('joystick'),knob=$('joystick-knob');let id=null;
  const moveStick=e=>{const r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,k=Math.min(1,42/(Math.hypot(dx,dy)||1));state.joyX=dx*k/42;state.joyY=-dy*k/42;knob.style.transform='translate('+state.joyX*34+'px,'+(-state.joyY)*34+'px)';};
  stick.addEventListener('pointerdown',e=>{id=e.pointerId;stick.setPointerCapture(id);moveStick(e);});stick.addEventListener('pointermove',e=>{if(e.pointerId===id)moveStick(e);});
  const release=()=>{id=null;state.joyX=state.joyY=0;knob.style.transform='translate(0,0)';};stick.addEventListener('pointerup',release);stick.addEventListener('pointercancel',release);
  let lookId=null,lx=0,ly=0;const look=$('look-zone');
  look.addEventListener('pointerdown',e=>{lookId=e.pointerId;look.setPointerCapture(lookId);lx=e.clientX;ly=e.clientY;});
  look.addEventListener('pointermove',e=>{if(lookId===e.pointerId){state.yaw-=(e.clientX-lx)*.008;state.pitch=THREE.MathUtils.clamp(state.pitch+(e.clientY-ly)*.004,-.12,.62);lx=e.clientX;ly=e.clientY;}});
  look.addEventListener('pointerup',()=>lookId=null);look.addEventListener('pointercancel',()=>lookId=null);
  $('action-button').addEventListener('pointerdown',e=>{e.preventDefault();interact();});
  const sprint=$('sprint-button');sprint.addEventListener('pointerdown',e=>{e.preventDefault();state.sprint=true;});for(const ev of ['pointerup','pointerleave','pointercancel'])sprint.addEventListener(ev,()=>state.sprint=false);
}
const clock=new THREE.Clock();
function frame(){
  requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.035);state.elapsed+=dt;
  if(state.started){if(state.mode==='walk')updateWalk(dt);else updateDrive(dt);if(state.mixer)state.mixer.update(dt);updatePrompts();cameraUpdate(dt);engineSound();}
  else{const a=state.elapsed*.035;camera.position.lerp(new THREE.Vector3(Math.sin(a)*92,39,Math.cos(a)*92+15),1-Math.exp(-.4*dt));camera.lookAt(0,9,0);}
  renderer.render(scene,camera);
}
window.addEventListener('game:start',startGame);window.addEventListener('game:restart',restartGame);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));if(innerWidth>=760)$('mobile-controls').classList.add('hidden');});
async function boot(){
 try{
  progress(6,'راه‌اندازی موتور سه‌بعدی...');createEnvironment();frame();
  progress(15,'بارگذاری قصر سلطنتی...');await loadPalace();
  progress(40,'بارگذاری خودروهای سه‌بعدی...');
  const results=await Promise.allSettled([
    loadVehicle('/assets/car-sedan.glb','سدان سفید',{x:0,z:53,yaw:0}),
    loadVehicle('/assets/car-drift.glb','سدان دریفت',{x:-8,z:53,yaw:0}),
    loadVehicle('/assets/car-jdm.glb','کوپه اسپرت',{x:8,z:53,yaw:0})
  ]);
  if(!results.some(r=>r.status==='fulfilled'))throw new Error('مدل‌های خودرو دریافت نشدند.');
  progress(78,'بارگذاری شخصیت سه‌بعدی...');playerRig=await loadCharacter();playerRig.position.copy(state.player);scene.add(playerRig);
  buildKey();progress(95,'آماده‌سازی صدا و کنترل‌ها...');bindInputs();progress(100,'آماده‌ی شروع');
  await new Promise(r=>setTimeout(r,300));state.ready=true;window.__GAME_BOOT_STATE__.ready=true;$('start-button').disabled=false;
  $('asset-note').textContent='قصر، سه خودرو و شخصیت سه‌بعدی آماده‌اند.';$('boot-screen').classList.add('hidden');$('menu-screen').classList.remove('hidden');
 }catch(error){console.error('[game boot]',error);fail(error?.message||String(error));}
}
boot();
