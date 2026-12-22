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
  player:new THREE.Vector3(0,0,-14), yaw:0, pitch:.16, cameraOffset:0,
  joyX:0, joyY:0, sprint:false, hasKey:false,
  activeVehicle:null, prompt:null, elapsed:0, stepClock:0,
  mixer:null, actions:{}, audio:null, master:null,
  engineOsc:null, engineGain:null, engineOsc2:null, engineGain2:null,
  ambienceSource:null, ambienceGain:null, waterOsc:null, waterGain:null,
  finish:false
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
  const ground=addMesh(new THREE.PlaneGeometry(300,300),M.grass,0,-.22,55);ground.rotation.x=-Math.PI/2;
  const paving=pavingTexture();plane(0,0,64,64,paving);plane(0,90,30,118,paving);plane(0,90,13,120,mat(0x30363a,.96));
  const laneMark=mat(0xe4ddca,.78);
  for(let z=32;z<151;z+=10)box(0,.026,z,.16,.026,4.4,laneMark);
  for(const x of [-15,15])box(x,.08,91,.16,.16,118,laneMark);
  for(const x of [-9,-3,3,9]){box(x,.025,47,3.8,.025,9,laneMark);box(x-1.9,.025,47,.08,.025,9,laneMark);box(x+1.9,.025,47,.08,.025,9,laneMark);}
  collisionBoxes.push(
    {x:-29.4,z:0,hx:.85,hz:28.4},{x:29.4,z:0,hx:.85,hz:28.4},
    {x:0,z:-29.4,hx:28.6,hz:.85},
    {x:-19.7,z:29.4,hx:9.4,hz:.85},{x:19.7,z:29.4,hx:9.4,hz:.85}
  );
  for(const side of [-1,1]){
    for(let z=62;z<151;z+=22){const x=side*20.5;addTree(x,z,.95);addLamp(side*16.5,z);}
    for(let z=57;z<153;z+=28){const curb=box(side*18.6,.18,z,1.1,.36,16,M.marble);curb.castShadow=false;}
  }
  const water=addMesh(new THREE.PlaneGeometry(3.2,32),M.water,-22,.035,22);water.rotation.x=-Math.PI/2;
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
  const gltf=await loader.loadAsync('/assets/imperial-palace.glb'),model=gltf.scene;
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
  model.scale.setScalar(58/Math.max(size.x,size.z));model.updateMatrixWorld(true);
  const scaled=new THREE.Box3().setFromObject(model),center=scaled.getCenter(new THREE.Vector3());
  model.position.set(-center.x,-scaled.min.y,-center.z);
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  scene.add(model);console.info('Imperial Palace and Garden GLB loaded',size.toArray());return model;
}
async function loadCharacter(){
  const gltf=await loader.loadAsync('/assets/character-scout.glb'),model=gltf.scene;
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model);
  const scale=1.78/Math.max(.001,bounds.getSize(new THREE.Vector3()).y);
  model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;model.rotation.y=0;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const group=new THREE.Group();group.add(model);
  const find=r=>gltf.animations.find(c=>r.test(c.name));
  const idle=find(/idle/i),walk=find(/walk/i),run=find(/run/i),grasp=find(/grasp/i);
  state.mixer=new THREE.AnimationMixer(model);
  state.actions={idle:idle?state.mixer.clipAction(idle):null,walk:walk?state.mixer.clipAction(walk):null,run:run?state.mixer.clipAction(run):null,grasp:grasp?state.mixer.clipAction(grasp):null};
  if(state.actions.idle)playCharacter('idle');return group;
}
function playCharacter(name){
  if(!state.mixer||!state.actions[name])return;const next=state.actions[name];
  for(const action of new Set(Object.values(state.actions))){
    if(action===next)action.reset().fadeIn(.18).play();else if(action.isRunning())action.fadeOut(.16);
  }
}
async function loadVehicle(path,name,position){
  const gltf=await loader.loadAsync(path),model=gltf.scene,measured=normalizeVehicle(model,4.55);
  const group=new THREE.Group();group.add(model);group.position.set(position.x,0,position.z);
  group.rotation.y=position.yaw||0;model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(group);
  const mixer=new THREE.AnimationMixer(model),actions={};
  for(const clip of gltf.animations)actions[clip.name.toLowerCase()]=mixer.clipAction(clip);
  const wheel=actions['wheel-roll'];if(wheel){wheel.setLoop(THREE.LoopRepeat,Infinity);wheel.play();wheel.paused=true;}
  const steering=actions.steer;if(steering){steering.setLoop(THREE.LoopPingPong,Infinity);steering.play();steering.paused=true;}
  const vehicle={name,group,model,mixer,actions,gltf,speed:0,steer:0,doorTimer:0,length:measured.length,width:Math.max(1.9,measured.width),home:{x:position.x,z:position.z,yaw:position.yaw||0}};
  vehicles.push(vehicle);console.info('Animated vehicle GLB loaded',name,measured,gltf.animations.map(c=>c.name));return vehicle;
}
function playVehicleClip(vehicle,name){
  const action=vehicle?.actions?.[name];if(!action)return;
  action.reset();action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.paused=false;action.play();return action;
}
function playDoor(vehicle,opening){
  playVehicleClip(vehicle,opening?'door-open':'door-close');vehicle.doorTimer=opening?0.72:0;
  tone(opening?135:92,.075,'square',.035);
}
function buildKey(){
  const group=new THREE.Group(),gold=new THREE.MeshPhysicalMaterial({color:0xc9a25d,metalness:.78,roughness:.22});
  const ring=addMesh(new THREE.TorusGeometry(.24,.055,10,30),gold,0,0,0,group);ring.rotation.x=Math.PI/2;
  const shaft=addMesh(new THREE.CylinderGeometry(.045,.045,.72,12),gold,.4,0,0,group);shaft.rotation.z=Math.PI/2;
  for(let i=0;i<3;i++)addMesh(new THREE.BoxGeometry(.13,.16,.07),gold,.64+i*.12,-.17,0,group);
  const glow=new THREE.PointLight(0xffd27d,2.1,6);glow.position.set(0,.4,0);group.add(glow);
  group.position.set(0,.8,10);scene.add(group);keyModel=group;
}
function initAudio(){
  if(state.audio){if(state.audio.state==='suspended')state.audio.resume();return;}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  const ctx=new AC();state.audio=ctx;
  const master=ctx.createGain();master.gain.value=.5;master.connect(ctx.destination);state.master=master;
  const engine=ctx.createOscillator(),engineFilter=ctx.createBiquadFilter(),engineGain=ctx.createGain();
  engine.type='sawtooth';engine.frequency.value=44;engineFilter.type='lowpass';engineFilter.frequency.value=185;engineGain.gain.value=.0001;
  engine.connect(engineFilter);engineFilter.connect(engineGain);engineGain.connect(master);engine.start();
  const engine2=ctx.createOscillator(),engine2Filter=ctx.createBiquadFilter(),engine2Gain=ctx.createGain();
  engine2.type='triangle';engine2.frequency.value=91;engine2Filter.type='lowpass';engine2Filter.frequency.value=310;engine2Gain.gain.value=.0001;
  engine2.connect(engine2Filter);engine2Filter.connect(engine2Gain);engine2Gain.connect(master);engine2.start();
  state.engineOsc=engine;state.engineGain=engineGain;state.engineOsc2=engine2;state.engineGain2=engine2Gain;
  const noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),noiseData=noiseBuffer.getChannelData(0);
  for(let i=0;i<noiseData.length;i++)noiseData[i]=(Math.random()*2-1)*.2;
  const wind=ctx.createBufferSource();wind.buffer=noiseBuffer;wind.loop=true;
  const windFilter=ctx.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=390;
  const windGain=ctx.createGain();windGain.gain.value=.022;
  wind.connect(windFilter);windFilter.connect(windGain);windGain.connect(master);wind.start();
  state.ambienceSource=wind;state.ambienceGain=windGain;
  const water=ctx.createOscillator(),waterFilter=ctx.createBiquadFilter(),waterGain=ctx.createGain();
  water.type='sine';water.frequency.value=125;waterFilter.type='lowpass';waterFilter.frequency.value=230;waterGain.gain.value=.006;
  water.connect(waterFilter);waterFilter.connect(waterGain);waterGain.connect(master);water.start();
  state.waterOsc=water;state.waterGain=waterGain;
}
function tone(freq,duration,type='sine',volume=.12){
  const ctx=state.audio;if(!ctx||!state.master)return;
  if(ctx.state==='suspended')ctx.resume();
  const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
  osc.type=type;osc.frequency.setValueAtTime(freq,now);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.02);
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(gain);gain.connect(state.master);osc.start(now);osc.stop(now+duration+.03);
}
function pickupSound(){tone(740,.12,'sine',.13);setTimeout(()=>tone(1080,.20,'sine',.12),90);}
function engineSound(){
  if(!state.engineOsc||!state.audio)return;
  const speed=state.mode==='drive'&&state.activeVehicle?Math.abs(state.activeVehicle.speed):0;
  const now=state.audio.currentTime,driving=state.mode==='drive'&&!!state.activeVehicle,level=driving?.012+Math.min(speed/25,.9)*.055:.0001;
  state.engineOsc.frequency.setTargetAtTime(45+speed*5.4,now,.08);
  state.engineOsc2.frequency.setTargetAtTime(88+speed*10.1,now,.09);
  state.engineGain.gain.setTargetAtTime(level,now,.1);
  state.engineGain2.gain.setTargetAtTime(level*.42,now,.12);
}
function honk(){tone(410,.28,'square',.12);setTimeout(()=>tone(520,.30,'square',.10),45);}
function stepSound(){tone(82,.05,'triangle',.04);}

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
  state.player.set(0,0,-14);playerRig.position.copy(state.player);playerRig.visible=true;
  for(const v of vehicles){v.group.position.set(v.home.x,0,v.home.z);v.group.rotation.y=v.home.yaw;v.speed=0;}
  state.mode='walk';state.activeVehicle=null;state.hasKey=false;state.finish=false;state.yaw=0;state.cameraOffset=0;state.pitch=.16;keyModel.visible=true;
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
    if(!state.hasKey){const d=Math.hypot(state.player.x,state.player.z-10);if(d<3.2){best={type:'key',distance:d};dist=d;}}
    for(const v of vehicles){const d=Math.hypot(state.player.x-v.group.position.x,state.player.z-v.group.position.z);if(d<5.2&&d<dist){best={type:'vehicle',vehicle:v,distance:d};dist=d;}}
    return best;
  }
  if(state.mode==='drive'&&Math.abs(state.activeVehicle.speed)<.5)return {type:'exitVehicle',distance:0};
  return null;
}
function interact(){
  if(!state.started)return;
  const target=closestInteractable();if(!target){toast('به کلید یا یکی از خودروها نزدیک شو.');return;}
  if(target.type==='key'){
    state.hasKey=true;keyModel.visible=false;pickupSound();
    if(state.actions.grasp)state.actions.grasp.reset().fadeIn(.12).play();
    mission('کلید پیدا شد','به خودروهای جلوی دروازه برو و یکی را انتخاب کن.');toast('کلید طلایی را برداشتی.');
  }else if(target.type==='vehicle'){
    if(!state.hasKey){toast('اول کلید قصر را پیدا کن.');return;}
    const v=target.vehicle;state.activeVehicle=v;state.mode='drive';playerRig.visible=false;
    state.cameraOffset=0;playDoor(v,true);
    $('mode-label').textContent=v.name;mission('فرار از قصر','از جادهٔ خروجی قصر عبور کن.');tone(78,.42,'sawtooth',.16);
  }else if(target.type==='exitVehicle'){
    const v=state.activeVehicle;
    const side=new THREE.Vector3(-1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),v.group.rotation.y);
    const spot=v.group.position.clone().addScaledVector(side,v.width/2+1.0);
    if(!blocked(spot.x,spot.z,.55)){
      playDoor(v,true);
      state.yaw=v.group.rotation.y+state.cameraOffset;
      state.player.set(spot.x,0,spot.z);playerRig.position.copy(state.player);playerRig.visible=true;
      state.mode='walk';state.activeVehicle=null;$('mode-label').textContent='پیاده';
    }else toast('کنار خودرو فضای کافی برای پیاده شدن نیست.');
  }
}

function blocked(x,z,radius){
  if(x < -48+radius || x > 48-radius || z < -42+radius || z > 165-radius)return true;
  for(const o of collisionBoxes){
    const cx=Math.max(o.x-o.hx,Math.min(x,o.x+o.hx)),cz=Math.max(o.z-o.hz,Math.min(z,o.z+o.hz));
    if((x-cx)**2+(z-cz)**2<radius*radius)return true;
  }
  for(const v of vehicles){
    if(v===state.activeVehicle)continue;
    const dx=x-v.group.position.x,dz=z-v.group.position.z,r=radius+Math.max(1.15,v.width*.46);
    if(dx*dx+dz*dz<r*r)return true;
  }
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
  const v=state.activeVehicle;if(!v)return;
  const throttle=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0)-state.joyY;
  const steer=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0)+state.joyX;
  const handbrake=state.keys.has(' '),acceleration=throttle>0?10:throttle<0?8:0;
  v.speed+=throttle*acceleration*dt;
  if(throttle===0)v.speed=THREE.MathUtils.damp(v.speed,0,handbrake?8:1.55,dt);
  v.speed=THREE.MathUtils.clamp(v.speed,-8,26);
  if(handbrake)v.speed=THREE.MathUtils.damp(v.speed,0,7.5,dt);
  v.steer=THREE.MathUtils.damp(v.steer,steer,5.5,dt);
  const steerPower=Math.min(1,Math.abs(v.speed)/3.2);
  v.group.rotation.y+=v.steer*1.18*steerPower*dt*Math.sign(v.speed||1);
  const dx=Math.sin(v.group.rotation.y)*v.speed*dt,dz=Math.cos(v.group.rotation.y)*v.speed*dt;
  const nx=v.group.position.x+dx,nz=v.group.position.z+dz;
  if(!blocked(nx,nz,Math.max(1.25,v.width*.48))){v.group.position.x=nx;v.group.position.z=nz;}
  else{v.speed*=-.14;tone(105,.07,'triangle',.08);}
  const wheel=v.actions['wheel-roll'];if(wheel){wheel.paused=Math.abs(v.speed)<.12;wheel.timeScale=v.speed/4.5;}
  const steering=v.actions.steer,steerClip=v.gltf.animations.find(c=>c.name.toLowerCase()==='steer');
  if(steering&&steerClip){
    steering.paused=true;
    steering.time=steerClip.duration*(.5+v.steer*.42);
    v.mixer.update(0);
  }
  if(v.group.position.z>145&&Math.abs(v.group.position.x)<15)endGame();
}
function cameraUpdate(dt){
  const driving=state.mode==='drive'&&state.activeVehicle;
  const target=driving?state.activeVehicle.group.position:state.player;
  const lookYaw=driving?state.activeVehicle.group.rotation.y+state.cameraOffset:state.yaw;
  const distance=driving?11.8:7.8,height=driving?5:3.6;
  const desired=target.clone().add(new THREE.Vector3(-Math.sin(lookYaw)*distance,height,-Math.cos(lookYaw)*distance));
  camera.position.lerp(desired,1-Math.exp(-5.3*dt));
  camera.lookAt(target.x,target.y+(driving?1.15:1.35),target.z);
}
function updatePrompts(){
  state.prompt=closestInteractable();const element=$('interaction-prompt');
  if(!state.prompt){element.classList.add('hidden');return;}
  element.textContent=state.prompt.type==='key'?'برداشتن کلید':state.prompt.type==='vehicle'?'سوار شدن به خودرو':'پیاده شدن';
  element.classList.remove('hidden');
}
function bindInputs(){
  window.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase();state.keys.add(k);
    if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();
    if(k==='e'||k==='f')interact();if(k==='shift')state.sprint=true;if(k==='h')honk();
  });
  window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();state.keys.delete(k);if(k==='shift')state.sprint=false;});
  renderer.domElement.addEventListener('click',()=>{
    if(state.started&&!matchMedia('(pointer:coarse)').matches&&document.pointerLockElement!==renderer.domElement)requestMouseLock();
  });
  document.addEventListener('pointerlockchange',()=>document.body.classList.toggle('pointer-locked',document.pointerLockElement===renderer.domElement));
  document.addEventListener('mousemove',e=>{
    if(!state.started||matchMedia('(pointer:coarse)').matches)return;
    const dx=document.pointerLockElement===renderer.domElement?(e.movementX||0):0;
    const dy=document.pointerLockElement===renderer.domElement?(e.movementY||0):0;
    if(state.mode==='drive')state.cameraOffset+=dx*.0023;else state.yaw+=dx*.0023;
    state.pitch=THREE.MathUtils.clamp(state.pitch+dy*.0017,-.12,.62);
  });
  const stick=$('joystick'),knob=$('joystick-knob');let id=null;
  const moveStick=e=>{const r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,k=Math.min(1,42/(Math.hypot(dx,dy)||1));state.joyX=dx*k/42;state.joyY=-dy*k/42;knob.style.transform='translate('+state.joyX*34+'px,'+(-state.joyY)*34+'px)';};
  stick.addEventListener('pointerdown',e=>{id=e.pointerId;stick.setPointerCapture(id);moveStick(e);});
  stick.addEventListener('pointermove',e=>{if(e.pointerId===id)moveStick(e);});
  const release=()=>{id=null;state.joyX=state.joyY=0;knob.style.transform='translate(0,0)';};
  stick.addEventListener('pointerup',release);stick.addEventListener('pointercancel',release);
  let lookId=null,lx=0,ly=0;const look=$('look-zone');
  look.addEventListener('pointerdown',e=>{lookId=e.pointerId;look.setPointerCapture(lookId);lx=e.clientX;ly=e.clientY;});
  look.addEventListener('pointermove',e=>{
    if(lookId===e.pointerId){
      const dx=e.clientX-lx,dy=e.clientY-ly;
      if(state.mode==='drive')state.cameraOffset+=dx*.008;else state.yaw+=dx*.008;
      state.pitch=THREE.MathUtils.clamp(state.pitch+dy*.004,-.12,.62);lx=e.clientX;ly=e.clientY;
    }
  });
  look.addEventListener('pointerup',()=>lookId=null);look.addEventListener('pointercancel',()=>lookId=null);
  $('action-button').addEventListener('pointerdown',e=>{e.preventDefault();interact();});
  const sprint=$('sprint-button');sprint.addEventListener('pointerdown',e=>{e.preventDefault();state.sprint=true;});
  for(const ev of ['pointerup','pointerleave','pointercancel'])sprint.addEventListener(ev,()=>state.sprint=false);
}
const clock=new THREE.Clock();
function frame(){
  requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.035);state.elapsed+=dt;
  if(state.started){
    if(state.mode==='walk')updateWalk(dt);else updateDrive(dt);
    if(state.mixer)state.mixer.update(dt);
    for(const v of vehicles){v.mixer.update(dt);if(v.doorTimer>0&&(v.doorTimer-=dt)<=0)playDoor(v,false);}
    updatePrompts();cameraUpdate(dt);engineSound();
  }else{
    const a=state.elapsed*.035;
    camera.position.lerp(new THREE.Vector3(Math.sin(a)*82,32,Math.cos(a)*82+10),1-Math.exp(-.4*dt));
    camera.lookAt(0,8,0);
  }
  renderer.render(scene,camera);
}
window.addEventListener('game:start',startGame);window.addEventListener('game:restart',restartGame);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));if(innerWidth>=760)$('mobile-controls').classList.add('hidden');});
async function boot(){
  try{
    progress(6,'راه‌اندازی موتور سه‌بعدی...');createEnvironment();frame();
    progress(18,'بارگذاری قصر سلطنتی و باغ...');await loadPalace();
    progress(45,'بارگذاری ناوگان خودروهای سه‌بعدی...');
    const specs=[
      ['/assets/car-sedan.glb','سدان چهاردر',{x:-9,z:48,yaw:0}],
      ['/assets/car-drift.glb','هاچ‌بک سه‌در',{x:-3,z:48,yaw:0}],
      ['/assets/car-jdm.glb','هاچ‌بک پنج‌در',{x:3,z:48,yaw:0}],
      ['/assets/car-city.glb','خودروی شهری',{x:9,z:48,yaw:0}]
    ];
    const results=await Promise.allSettled(specs.map(([url,name,pos])=>loadVehicle(url,name,pos)));
    const loaded=results.filter(r=>r.status==='fulfilled').length;
    if(!loaded)throw new Error('هیچ‌کدام از مدل‌های خودرو بارگذاری نشدند.');
    progress(78,'بارگذاری شخصیت سه‌بعدی و انیمیشن...');
    playerRig=await loadCharacter();playerRig.position.copy(state.player);scene.add(playerRig);
    buildKey();progress(94,'اتصال فیزیک، کنترل‌ها و صدای محیط...');
    bindInputs();progress(100,'آماده‌ی ورود');
    await new Promise(r=>setTimeout(r,250));state.ready=true;window.__GAME_BOOT_STATE__.ready=true;$('start-button').disabled=false;
    $('asset-note').textContent='قصر سلطنتی، شخصیت انیمیشنی و '+loaded+' خودروی سه‌بعدی بارگذاری شدند.';
    $('boot-screen').classList.add('hidden');$('menu-screen').classList.remove('hidden');
  }catch(error){console.error('[game boot]',error);fail(error?.message||String(error));}
}
boot();
