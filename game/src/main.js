import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';

// Tell the HTML watchdog that the module imports have resolved.
window.dispatchEvent(new Event('game:module-ready'));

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
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 110;
sun.shadow.camera.bottom = -110;
sun.shadow.bias = -0.00015;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x9eb9d0, .8);
fill.position.set(80, 45, -70);
scene.add(fill);

const loadingManager = new THREE.LoadingManager();
loadingManager.onStart = (url, loaded, total) => {
  if (!state.ready) $('boot-status').textContent = 'دریافت دارایی سه‌بعدی ' + loaded + ' از ' + total;
};
loadingManager.onProgress = (url, loaded, total) => {
  if (!state.ready) {
    const pct = Math.min(93, 10 + Math.round(loaded / Math.max(1,total) * 80));
    $('boot-progress').style.width = pct + '%';
    $('boot-status').textContent = 'بارگذاری دارایی‌ها ' + loaded + ' / ' + total;
  }
};
loadingManager.onError = url => console.warn('[GLB load]', url);
const loader = new GLTFLoader(loadingManager);
const downloadedAssetURLs = new Map();
loadingManager.setURLModifier(url => downloadedAssetURLs.get(url) || url);
THREE.Cache.enabled = true;
const gltfPromiseCache = new Map();
function loadGltfOnce(url) {
  if (!gltfPromiseCache.has(url)) {
    const promise = loader.loadAsync(url).catch(error => {
      gltfPromiseCache.delete(url);
      throw error;
    });
    gltfPromiseCache.set(url, promise);
  }
  return gltfPromiseCache.get(url);
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function loadGltfCandidates(urls, label, timeoutMs=30000) {
  const errors = [];
  for (const url of urls) {
    try {
      console.info('[asset]', label, url);
      const gltf = await Promise.race([
        loadGltfOnce(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout after '+timeoutMs+'ms')), timeoutMs))
      ]);
      if (!gltf?.scene) throw new Error('GLTF has no scene');
      return { gltf, url };
    } catch (error) {
      errors.push(url + ' → ' + (error?.message || String(error)));
      console.warn('[asset fallback]', label, url, error);
    }
  }
  throw new Error(label + ' بارگذاری نشد: ' + errors.join(' | '));
}
const collisionBoxes = [];
const vehicles = [];
const palaceCollisionTree = new Octree();
let palaceCollisionReady = false;
const state = {
  ready:false, started:false, mode:'walk', keys:new Set(),
  player:new THREE.Vector3(0,.04,-14), yaw:0, pitch:.16, cameraOffset:0,
  joyX:0, joyY:0, sprint:false, hasKey:false,
  activeVehicle:null, prompt:null, elapsed:0, stepClock:0,
  mixer:null, actions:{}, currentCharacterAction:null, audio:null, master:null,
  engineOsc:null, engineGain:null, engineOsc2:null, engineGain2:null,
  ambienceSource:null, ambienceGain:null, waterOsc:null, waterGain:null,
  noiseBuffer:null,intakeGain:null,roadGain:null,skidGain:null,lastBirdAt:0,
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
function mesh(geo,material,x,y,z,parent=scene){
  return addMesh(geo,material,x,y,z,parent);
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
  const c=document.createElement('canvas');c.width=c.height=512;
  const g=c.getContext('2d');g.fillStyle='#77736b';g.fillRect(0,0,512,512);
  for(let i=0;i<6500;i++){
    const x=Math.random()*512,y=Math.random()*512,n=75+Math.floor(Math.random()*90);
    g.fillStyle='rgba('+n+','+(n-5)+','+(n-12)+','+(Math.random()*.16)+')';
    g.fillRect(x,y,1+Math.random()*3,1+Math.random()*3);
  }
  g.strokeStyle='rgba(40,40,40,.16)';
  for(let y=0;y<512;y+=64)for(let x=0;x<512;x+=64)g.strokeRect(x+1,y+1,62,62);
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
  const result = await loadGltfCandidates([
    '/assets/japanese-castle.glb',
    '/assets/tevy-castle-keep.glb',
    '/assets/imperial-palace.glb',
    '/assets/palace-versailles.glb'
  ], 'قلعه اصلی');
  const model=result.gltf.scene;
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model);
  const size=bounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.x) || size.x < .1 || size.z < .1) {
    throw new Error('ابعاد مدل قصر معتبر نیست');
  }
  model.scale.setScalar(28/Math.max(size.x,size.z));
  model.updateMatrixWorld(true);
  const scaled=new THREE.Box3().setFromObject(model);
  const center=scaled.getCenter(new THREE.Vector3());
  model.position.set(-center.x,-scaled.min.y,108-center.z); // Keep palace beyond the outdoor spawn and vehicle yard.
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  scene.add(model);
  model.updateMatrixWorld(true);
  palaceCollisionTree.fromGraphNode(model);
  palaceCollisionReady = true;
  console.info('Palace/castle GLB loaded with static collision mesh:',result.url,'dimensions:',size.toArray());
  return model;
}
async function loadCharacter(){
  const result=await loadGltfCandidates([
    '/assets/character-cyborg.glb',
    '/assets/character-scout.glb',
    '/assets/explorer.glb'
  ], 'شخصیت ریگ‌شده');
  const gltf=result.gltf,model=gltf.scene;
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model);
  const size=bounds.getSize(new THREE.Vector3());
  const scale=1.78/Math.max(.001,size.y);
  model.scale.setScalar(scale);
  model.position.y=-bounds.min.y*scale;
  model.rotation.y=0;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const group=new THREE.Group();group.add(model);
  const clips=Array.isArray(gltf.animations)?gltf.animations:[];
  const find=r=>clips.find(c=>r.test(c.name));
  const idle=find(/idle|stand/i),walk=find(/walk/i),run=find(/run/i),grasp=find(/grasp|pickup/i);
  state.mixer=clips.length?new THREE.AnimationMixer(model):null;
  state.actions={
    idle:idle&&state.mixer?state.mixer.clipAction(idle):null,
    walk:walk&&state.mixer?state.mixer.clipAction(walk):null,
    run:run&&state.mixer?state.mixer.clipAction(run):null,
    grasp:grasp&&state.mixer?state.mixer.clipAction(grasp):null
  };
  state.currentCharacterAction=null;
  if(state.actions.idle)playCharacter('idle');
  console.info('Character GLB loaded:',result.url,'animations:',clips.map(c=>c.name));
  return group;
}
function makeEmergencyCharacter(){
  const group=new THREE.Group();
  const jacket=new THREE.MeshStandardMaterial({color:0x445b67,roughness:.82});
  const pants=new THREE.MeshStandardMaterial({color:0x242b34,roughness:.9});
  const skin=new THREE.MeshStandardMaterial({color:0xb98c70,roughness:.82});
  const boot=new THREE.MeshStandardMaterial({color:0x171a1e,roughness:.9});
  const torso=addMesh(new THREE.CapsuleGeometry(.31,.58,5,10),jacket,0,1.16,0,group);
  const head=addMesh(new THREE.SphereGeometry(.22,18,14),skin,0,1.84,0,group);
  const hair=addMesh(new THREE.SphereGeometry(.225,18,10,0,Math.PI*2,0,Math.PI*.52),boot,0,1.93,0,group);
  const leftLeg=addMesh(new THREE.CapsuleGeometry(.105,.48,4,8),pants,-.14,.48,0,group);
  const rightLeg=addMesh(new THREE.CapsuleGeometry(.105,.48,4,8),pants,.14,.48,0,group);
  const leftArm=addMesh(new THREE.CapsuleGeometry(.085,.48,4,8),jacket,-.39,1.2,0,group);
  const rightArm=addMesh(new THREE.CapsuleGeometry(.085,.48,4,8),jacket,.39,1.2,0,group);
  leftArm.rotation.z=-.12;rightArm.rotation.z=.12;
  group.userData.fallbackParts={leftLeg,rightLeg,leftArm,rightArm};
  console.warn('Using emergency character only because the main GLB could not be fetched.');
  return group;
}
function playCharacter(name){
  if(!state.mixer)return;
  let next=state.actions[name]||null;
  if(!next&&(name==='walk'||name==='run'))next=state.actions.run||state.actions.walk||null;
  if(!next&&name==='idle'){
    for(const action of new Set(Object.values(state.actions)))if(action?.isRunning())action.fadeOut(.16);
    state.currentCharacterAction=null;
    return;
  }
  if(!next)return;
  if(next===state.currentCharacterAction&&next.isRunning())return;
  for(const action of new Set(Object.values(state.actions))){
    if(action===next)action.reset().fadeIn(.18).play();
    else if(action?.isRunning())action.fadeOut(.16);
  }
  state.currentCharacterAction=next;
}
const IRANIAN_CARS = {
  pride131:{name:'پراید ۱۳۱',width:1.68,height:1.40,length:3.90,color:0xe9edf0,trim:0x26313a,style:'compact',roof:1.31,accel:3.9,maxSpeed:36},
  peugeot405:{name:'پژو ۴۰۵ GLX',width:1.78,height:1.42,length:4.40,color:0xb8c3ce,trim:0x202832,style:'sedan',roof:1.35,accel:4.6,maxSpeed:44},
  paykan:{name:'پیکان کلاسیک',width:1.72,height:1.44,length:4.15,color:0x7d2637,trim:0xd9d4c8,style:'classic',roof:1.34,accel:3.5,maxSpeed:33},
  nissanAbi:{name:'نیسان آبی زامیاد',width:1.92,height:1.85,length:4.65,color:0x1762b9,trim:0xf0f0ee,style:'pickup',roof:1.52,accel:3.3,maxSpeed:38}
};
function addCarLine(parent,points,color=0x343b40,opacity=.9){
  const geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
  const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));
  parent.add(line);return line;
}
function makeCarQuad(parent,points,material){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
  const surface=new THREE.Mesh(geometry,material);surface.castShadow=false;surface.receiveShadow=true;parent.add(surface);return surface;
}
function makeIranianCar(presetId,position){
  const spec=IRANIAN_CARS[presetId];
  const root=new THREE.Group();root.name=presetId;
  const L=spec.length,W=spec.width,roof=spec.roof,front=L/2,rear=-L/2;
  const paint=new THREE.MeshPhysicalMaterial({color:spec.color,roughness:.22,metalness:.48,clearcoat:1,clearcoatRoughness:.1});
  const trim=new THREE.MeshStandardMaterial({color:spec.trim,roughness:.43,metalness:.58});
  const chrome=new THREE.MeshStandardMaterial({color:0xc9d1d6,roughness:.19,metalness:.9});
  const black=new THREE.MeshStandardMaterial({color:0x14191d,roughness:.84});
  const interior=new THREE.MeshStandardMaterial({color:0x1d242b,roughness:.86});
  const glass=new THREE.MeshPhysicalMaterial({color:0x294959,roughness:.1,metalness:.12,clearcoat:1,transparent:true,opacity:.57,side:THREE.DoubleSide});
  const lightFront=new THREE.MeshStandardMaterial({color:0xfff0cc,emissive:0xffcd76,emissiveIntensity:.75,roughness:.18});
  const lightBack=new THREE.MeshStandardMaterial({color:0x9f252c,emissive:0x7d1018,emissiveIntensity:.42,roughness:.22});
  const profile=new THREE.Shape();
  if(spec.style==='pickup'){
    profile.moveTo(-L*.5,.24);profile.lineTo(-L*.49,.48);
    profile.lineTo(-L*.31,.73);profile.lineTo(-L*.23,.87);
    profile.lineTo(-L*.19,roof-.04);profile.lineTo(-L*.15,roof);
    profile.lineTo(-L*.02,roof);profile.lineTo(L*.015,.88);
    profile.lineTo(L*.43,.78);profile.lineTo(L*.49,.69);
    profile.lineTo(L*.5,.25);profile.closePath();
  } else if(spec.style==='classic'){
    profile.moveTo(-L*.5,.24);profile.lineTo(-L*.49,.48);profile.lineTo(-L*.34,.68);
    profile.lineTo(-L*.21,.82);profile.lineTo(-L*.17,roof-.03);
    profile.lineTo(-L*.12,roof);profile.lineTo(L*.15,roof);
    profile.lineTo(L*.22,roof-.04);profile.lineTo(L*.31,.82);
    profile.lineTo(L*.43,.72);profile.lineTo(L*.49,.55);profile.lineTo(L*.5,.24);profile.closePath();
  } else if(spec.style==='compact'){
    profile.moveTo(-L*.5,.24);profile.lineTo(-L*.49,.47);profile.lineTo(-L*.34,.68);
    profile.lineTo(-L*.19,.83);profile.lineTo(-L*.13,roof-.07);
    profile.lineTo(-L*.075,roof);profile.lineTo(L*.12,roof);
    profile.lineTo(L*.22,roof-.08);profile.lineTo(L*.31,.84);
    profile.lineTo(L*.46,.72);profile.lineTo(L*.5,.48);profile.lineTo(L*.5,.24);profile.closePath();
  } else {
    profile.moveTo(-L*.5,.24);profile.lineTo(-L*.49,.47);profile.lineTo(-L*.34,.69);
    profile.lineTo(-L*.19,.83);profile.lineTo(-L*.11,roof-.06);
    profile.lineTo(-L*.055,roof);profile.lineTo(L*.15,roof);
    profile.lineTo(L*.23,roof-.06);profile.lineTo(L*.32,.83);
    profile.lineTo(L*.46,.72);profile.lineTo(L*.5,.48);profile.lineTo(L*.5,.24);profile.closePath();
  }
  const depth=W*.84;
  const bodyGeometry=new THREE.ExtrudeGeometry(profile,{depth,bevelEnabled:true,bevelSegments:5,steps:1,bevelSize:.038,bevelThickness:.04,curveSegments:18});
  bodyGeometry.translate(0,0,-depth/2);bodyGeometry.rotateY(Math.PI/2);bodyGeometry.computeVertexNormals();
  const body=new THREE.Mesh(bodyGeometry,paint);body.castShadow=true;body.receiveShadow=true;root.add(body);
  box(0,.35,0,W*.9,.27,L*.84,black,root);
  box(0,.42,0,W*.96,.12,L*.91,trim,root);
  // Side glazing and pillars.
  for(const side of [-1,1]){
    const paneOffset=side*W*.425;
    const frontWindow=new THREE.Shape();
    frontWindow.moveTo(-L*.25,.87);frontWindow.lineTo(-L*.145,roof-.105);
    frontWindow.lineTo(L*.005,roof-.105);frontWindow.lineTo(L*.055,.88);frontWindow.closePath();
    const pane1=new THREE.Mesh(new THREE.ShapeGeometry(frontWindow,16),glass);
    pane1.rotation.y=Math.PI/2;pane1.position.x=paneOffset;root.add(pane1);
    if(spec.style!=='pickup'){
      const rearWindow=new THREE.Shape();
      rearWindow.moveTo(L*.085,.88);rearWindow.lineTo(L*.09,roof-.105);
      rearWindow.lineTo(L*.19,roof-.105);rearWindow.lineTo(L*.28,.83);
      rearWindow.lineTo(L*.245,.88);rearWindow.closePath();
      const pane2=new THREE.Mesh(new THREE.ShapeGeometry(rearWindow,16),glass);
      pane2.rotation.y=Math.PI/2;pane2.position.x=paneOffset;root.add(pane2);
    }
    const pillarPositions=spec.style==='pickup'?[-L*.145,L*.02]:[-L*.145,L*.07,L*.205];
    for(const z of pillarPositions){
      const p=box(0,1.08,z,.055,.52,.055,trim,root);p.position.x=side*W*.445;
    }
    addCarLine(root,[[side*W*.446,.43,-L*.26],[side*W*.446,.9,-L*.25],[side*W*.446,.92,L*.07],[side*W*.446,.43,L*.08]],0x303940,.88);
    box(side*W*.455,.91,L*.005,.035,.045,.15,chrome,root);
    const mirror=box(side*W*.50,1.0,L*.16,.2,.13,.18,trim,root);mirror.rotation.z=side*.09;
    box(side*W*.49,.78,L*.27,.035,.055,.11,lightFront,root);
  }
  makeCarQuad(root,[[-W*.36,.88,L*.255],[W*.36,.88,L*.255],[W*.32,roof-.085,L*.095],[-W*.32,roof-.085,L*.095]],glass);
  makeCarQuad(root,[[-W*.32,roof-.085,-L*.13],[W*.32,roof-.085,-L*.13],[W*.36,.86,-L*.29],[-W*.36,.86,-L*.29]],glass);
  box(0,roof-.045,-L*.015,W*.76,.055,L*.30,paint,root);
  // Cabin interior and dashboard.
  box(0,.78,L*.16,W*.72,.18,.38,interior,root);
  box(0,.66,L*.055,W*.60,.16,.53,black,root);
  for(const side of [-1,1]){
    box(side*W*.205,.68,-L*.035,.43,.22,.44,interior,root);
    const seat=box(side*W*.205,.94,-L*.105,.42,.49,.15,interior,root);seat.rotation.x=-.08;
    box(side*W*.205,1.205,-L*.105,.32,.13,.12,trim,root);
  }
  const steering=new THREE.Group();steering.position.set(-W*.24,1.045,L*.22);root.add(steering);
  const steeringRing=mesh(new THREE.TorusGeometry(.16,.025,10,32),chrome,0,0,0,steering);steeringRing.rotation.x=.22;
  const steeringHub=mesh(new THREE.CylinderGeometry(.05,.05,.06,16),trim,0,0,0,steering);steeringHub.rotation.z=Math.PI/2;
  for(let i=0;i<3;i++){const spoke=box(0,.065,0,.025,.15,.025,chrome,steering);spoke.rotation.z=i*Math.PI*2/3;}
  // Hinged driver-side door.
  const doorPivot=new THREE.Group();doorPivot.position.set(-W*.435,.67,-L*.15);root.add(doorPivot);
  box(-.02,0,L*.13,.055,.49,L*.30,paint,doorPivot);
  box(-.052,.08,L*.14,.018,.045,.19,chrome,doorPivot);
  makeCarQuad(doorPivot,[[-.055,.27,L*.01],[-.055,.27,L*.25],[-.055,.44,L*.21],[-.055,.44,L*.03]],glass);
  // Front fascia, grille and lights.
  const frontZ=L*.5;
  box(0,.32,frontZ+.045,W*.96,.16,.16,chrome,root);
  box(0,.55,frontZ+.04,W*.34,.24,.07,black,root);
  for(let i=0;i<6;i++)box(0,.45+i*.034,frontZ+.078,W*.31,.012,.014,chrome,root);
  box(0,.25,-frontZ-.035,W*.95,.14,.15,chrome,root);
  const headLights=[],brakeLights=[];
  const brakeMaterial=new THREE.MeshStandardMaterial({color:0xf12d35,emissive:0xd91324,emissiveIntensity:.45,roughness:.2});
  for(const side of [-1,1]){
    headLights.push(box(side*W*.31,.68,frontZ+.065,.33,.16,.075,lightFront,root));
    brakeLights.push(box(side*W*.32,.72,-frontZ-.055,.22,.22,.065,brakeMaterial,root));
    box(side*W*.365,.43,frontZ+.07,.11,.08,.05,mat(0xff9f3c,.22,0,{emissive:0xff7b21,emissiveIntensity:.25}),root);
  }
  // Iranian-format registration plate, drawn locally.
  const plateCanvas=document.createElement('canvas');plateCanvas.width=512;plateCanvas.height=128;
  const pc=plateCanvas.getContext('2d');pc.fillStyle='#f7f8f6';pc.fillRect(0,0,512,128);
  pc.strokeStyle='#23365d';pc.lineWidth=7;pc.strokeRect(4,4,504,120);
  pc.fillStyle='#1f2c56';pc.font='bold 34px Tahoma';pc.textAlign='center';pc.fillText('IRAN',90,78);
  pc.fillStyle='#171d2b';pc.font='bold 46px Tahoma';
  pc.fillText(presetId==='pride131'?'۱۳۱':presetId==='peugeot405'?'۴۰۵':presetId==='paykan'?'پیکان':'زامیاد',320,79);
  const plateTexture=new THREE.CanvasTexture(plateCanvas);plateTexture.colorSpace=THREE.SRGBColorSpace;
  const plateMaterial=new THREE.MeshBasicMaterial({map:plateTexture});
  mesh(new THREE.PlaneGeometry(.72,.18),plateMaterial,0,.38,frontZ+.14,root);
  const rearPlate=mesh(new THREE.PlaneGeometry(.72,.18),plateMaterial,0,.38,-frontZ-.14,root);rearPlate.rotation.y=Math.PI;
  // Zamyad pickup cargo bed, rails and tailgate.
  if(spec.style==='pickup'){
    const bedCenter=-L*.19,bedLength=L*.40;
    box(0,.68,bedCenter,W*.73,.10,bedLength,trim,root);
    for(const side of [-1,1]){
      box(side*W*.405,.91,bedCenter,.085,.42,bedLength,paint,root);
      box(side*W*.405,1.135,bedCenter,.095,.055,bedLength,chrome,root);
      for(let i=0;i<5;i++)box(side*W*.455,.91,-L*.39+i*bedLength/4,.016,.28,.018,trim,root);
    }
    box(0,.91,-L*.43,W*.78,.42,.08,paint,root);
    box(0,1.135,-L*.43,W*.8,.055,.1,chrome,root);
  }
  // Four rolling wheels with independent steering and rotation.
  const wheels=[],radius=spec.style==='pickup'?.39:.335;
  const tireMaterial=new THREE.MeshStandardMaterial({color:0x151719,roughness:.94});
  const rimMaterial=new THREE.MeshStandardMaterial({color:0xb8c3cd,metalness:.9,roughness:.21});
  const discMaterial=new THREE.MeshStandardMaterial({color:0x626b73,metalness:.78,roughness:.38});
  for(const side of [-1,1])for(const axle of [1,-1]){
    const pivot=new THREE.Group();pivot.position.set(side*W*.47,radius,axle*L*.315);root.add(pivot);
    const spin=new THREE.Group();pivot.add(spin);
    const tire=mesh(new THREE.CylinderGeometry(radius,radius,.23,40),tireMaterial,0,0,0,spin);tire.rotation.z=Math.PI/2;
    const rim=mesh(new THREE.CylinderGeometry(radius*.69,radius*.69,.245,36),rimMaterial,0,0,0,spin);rim.rotation.z=Math.PI/2;
    const disc=mesh(new THREE.CylinderGeometry(radius*.48,radius*.48,.25,32),discMaterial,0,0,0,spin);disc.rotation.z=Math.PI/2;
    for(let spoke=0;spoke<8;spoke++){
      const angle=spoke*Math.PI/4;
      const bar=box(0,Math.cos(angle)*radius*.31,Math.sin(angle)*radius*.31,.035,radius*.51,.035,rimMaterial,spin);
      bar.rotation.x=angle;
    }
    const hub=mesh(new THREE.CylinderGeometry(radius*.13,radius*.13,.26,20),chrome,0,0,0,spin);hub.rotation.z=Math.PI/2;
    wheels.push({pivot,spin,radius,front:axle===1});
  }
  root.position.set(position.x,0,position.z);root.rotation.y=position.yaw||0;
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  scene.add(root);
  return {name:spec.name,presetId,group:root,steering,doorPivot,doorOpen:0,doorTarget:0,doorTimer:0,headLights,brakeLights,wheels,
    speed:0,steer:0,rpm:850,gear:'P',throttle:0,braking:false,handbrake:false,skidding:false,
    length:L,width:W,accel:spec.accel,maxSpeed:spec.maxSpeed,home:{x:position.x,z:position.z,yaw:position.yaw||0}};
}
function loadIranianCar(presetId,position){
  const vehicle=makeIranianCar(presetId,position);vehicles.push(vehicle);
  console.info('Procedural Iranian fallback car ready',presetId);return vehicle;
}
async function loadSpectralCar(position){
  const result=await loadGltfCandidates(['/assets/spectral-gt-rs.glb'],'ماشین اسپرت Spectral GT RS',30000);
  const model=result.gltf.scene;
  // Tevy supercar is authored with its long axis along +Z, matching the driving controller.
  model.updateMatrixWorld(true);
  let bounds=new THREE.Box3().setFromObject(model);
  let size=bounds.getSize(new THREE.Vector3());
  const longest=Math.max(size.x,size.z);
  if(!Number.isFinite(longest)||longest<.5)throw new Error('ابعاد ماشین اسپرت معتبر نیست');
  const scale=4.7/longest;
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);
  bounds=new THREE.Box3().setFromObject(model);
  size=bounds.getSize(new THREE.Vector3());
  const center=bounds.getCenter(new THREE.Vector3());
  model.position.set(-center.x,-bounds.min.y,-center.z);
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const root=new THREE.Group();root.name='spectral-gt-rs';root.add(model);
  root.position.set(position.x,0,position.z);
  root.rotation.y=position.yaw||0;
  scene.add(root);
  const mixer=(result.gltf.animations?.length)?new THREE.AnimationMixer(model):null;
  const doorClip=result.gltf.animations?.find(c=>/doors/i.test(c.name));
  const doorAction=mixer&&doorClip?mixer.clipAction(doorClip):null;
  const vehicle={
    name:'Spectral GT RS',presetId:'spectralGT',group:root,modelRoot:model,
    steering:new THREE.Group(),doorPivot:null,doorAction,doorOpen:0,doorTarget:0,doorTimer:0,
    headLights:[],brakeLights:[],wheels:[],mixer,
    speed:0,steer:0,rpm:850,gear:'P',throttle:0,braking:false,handbrake:false,skidding:false,
    length:size.z,width:size.x,accel:7.1,maxSpeed:58,
    home:{x:position.x,z:position.z,yaw:position.yaw||0}
  };
  vehicles.push(vehicle);
  console.info('Verified GLB sports car loaded:',result.url,'dimensions:',size.toArray(),'animations:',result.gltf.animations?.map(c=>c.name)||[]);
  return vehicle;
}
function playDoor(vehicle,opening){
  if(!vehicle)return;
  if(vehicle.doorPivot){
    vehicle.doorTarget=opening?1:0;vehicle.doorTimer=opening?.62:0;
  }else if(opening&&vehicle.doorAction){
    vehicle.doorAction.reset();
    vehicle.doorAction.setLoop(THREE.LoopOnce,1);
    vehicle.doorAction.clampWhenFinished=true;
    vehicle.doorAction.play();
  }
  if(opening){playNoiseBurst(720,.10,.045,'bandpass',.8);tone(125,.11,'triangle',.035);}
}
function buildKey(){
  const group=new THREE.Group(),gold=new THREE.MeshPhysicalMaterial({color:0xc9a25d,metalness:.78,roughness:.22});
  const ring=addMesh(new THREE.TorusGeometry(.24,.055,10,30),gold,0,0,0,group);ring.rotation.x=Math.PI/2;
  const shaft=addMesh(new THREE.CylinderGeometry(.045,.045,.72,12),gold,.4,0,0,group);shaft.rotation.z=Math.PI/2;
  for(let i=0;i<3;i++)addMesh(new THREE.BoxGeometry(.13,.16,.07),gold,.64+i*.12,-.17,0,group);
  const glow=new THREE.PointLight(0xffd27d,2.1,6);glow.position.set(0,.4,0);group.add(glow);
  group.position.set(0,.8,10);scene.add(group);keyModel=group;
}
function makeNoiseBuffer(ctx,seconds=3){
  const length=Math.floor(ctx.sampleRate*seconds),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
  let pink=0;
  for(let i=0;i<length;i++){const white=Math.random()*2-1;pink=.985*pink+.15*white;data[i]=pink*.42+white*.12;}
  return buffer;
}
function makeNoiseLoop(ctx,filterType,frequency,q,gainValue){
  const source=ctx.createBufferSource();source.buffer=state.noiseBuffer;source.loop=true;
  const filter=ctx.createBiquadFilter();filter.type=filterType;filter.frequency.value=frequency;filter.Q.value=q;
  const gain=ctx.createGain();gain.gain.value=gainValue;source.connect(filter);filter.connect(gain);gain.connect(state.master);source.start();
  return {source,filter,gain};
}
function initAudio(){
  if(state.audio){if(state.audio.state==='suspended')state.audio.resume().catch(()=>{});return;}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  const ctx=new AC();state.audio=ctx;
  const master=ctx.createGain();master.gain.value=.5;
  const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-22;compressor.knee.value=18;
  compressor.ratio.value=3.5;compressor.attack.value=.012;compressor.release.value=.24;
  master.connect(compressor);compressor.connect(ctx.destination);state.master=master;
  const engine=ctx.createOscillator(),engineFilter=ctx.createBiquadFilter(),engineGain=ctx.createGain();
  engine.type='sawtooth';engine.frequency.value=40;engineFilter.type='lowpass';engineFilter.frequency.value=170;engineGain.gain.value=.0001;
  engine.connect(engineFilter);engineFilter.connect(engineGain);engineGain.connect(master);engine.start();
  const engine2=ctx.createOscillator(),engine2Filter=ctx.createBiquadFilter(),engine2Gain=ctx.createGain();
  engine2.type='triangle';engine2.frequency.value=86;engine2Filter.type='lowpass';engine2Filter.frequency.value=340;engine2Gain.gain.value=.0001;
  engine2.connect(engine2Filter);engine2Filter.connect(engine2Gain);engine2Gain.connect(master);engine2.start();
  state.engineOsc=engine;state.engineGain=engineGain;state.engineOsc2=engine2;state.engineGain2=engine2Gain;
  state.noiseBuffer=makeNoiseBuffer(ctx,3);
  const wind=makeNoiseLoop(ctx,'lowpass',300,.65,.025),intake=makeNoiseLoop(ctx,'bandpass',1150,1.05,.0001);
  const road=makeNoiseLoop(ctx,'lowpass',500,.65,.0001),skid=makeNoiseLoop(ctx,'bandpass',1850,1.7,.0001);
  state.ambienceSource=wind.source;state.ambienceGain=wind.gain;
  state.intakeGain=intake.gain;state.roadGain=road.gain;state.skidGain=skid.gain;
  const water=ctx.createOscillator(),waterFilter=ctx.createBiquadFilter(),waterGain=ctx.createGain();
  water.type='sine';water.frequency.value=128;waterFilter.type='lowpass';waterFilter.frequency.value=250;waterGain.gain.value=.0035;
  water.connect(waterFilter);waterFilter.connect(waterGain);waterGain.connect(master);water.start();
  state.waterOsc=water;state.waterGain=waterGain;
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
}
function playNoiseBurst(frequency=900,duration=.16,volume=.09,type='bandpass',pitch=1){
  const ctx=state.audio;if(!ctx||!state.noiseBuffer||!state.master)return;
  const now=ctx.currentTime,source=ctx.createBufferSource();source.buffer=state.noiseBuffer;source.playbackRate.value=pitch;
  const filter=ctx.createBiquadFilter();filter.type=type;filter.frequency.setValueAtTime(frequency,now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80,frequency*.45),now+duration);
  const gain=ctx.createGain();gain.gain.setValueAtTime(.0001,now);
  gain.gain.exponentialRampToValueAtTime(volume,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  source.connect(filter);filter.connect(gain);gain.connect(state.master);source.start(now);source.stop(now+duration+.035);
}
function tone(freq,duration,type='sine',volume=.12){
  const ctx=state.audio;if(!ctx||!state.master)return;if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  const oscillator=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
  oscillator.type=type;oscillator.frequency.setValueAtTime(freq,now);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  oscillator.connect(gain);gain.connect(state.master);oscillator.start(now);oscillator.stop(now+duration+.03);
}
function pickupSound(){tone(740,.12,'sine',.13);setTimeout(()=>tone(1080,.20,'sine',.12),90);}
function playBrakeSound(intensity=1){playNoiseBurst(1550,.23,.09*Math.max(.2,intensity),'highpass');tone(245,.14,'triangle',.05*Math.max(.2,intensity));}
function playGearShiftSound(){tone(128,.095,'sawtooth',.045);playNoiseBurst(760,.08,.035,'bandpass',.8);}
function playImpactSound(){tone(72,.22,'sine',.16);playNoiseBurst(235,.18,.11,'lowpass',.74);}
function honk(){tone(410,.28,'square',.12);setTimeout(()=>tone(520,.30,'square',.10),45);}
function stepSound(){playNoiseBurst(1220,.065,.028,'bandpass',.87);tone(82,.05,'triangle',.028);}
function engineSound(){
  if(!state.engineOsc||!state.audio)return;
  const now=state.audio.currentTime,v=state.mode==='drive'?state.activeVehicle:null;
  if(v){
    const speed=Math.abs(v.speed),rpm=v.rpm||850,throttle=v.throttle||0,base=37+(rpm/6500)*165;
    state.engineOsc.frequency.setTargetAtTime(base,now,.04);
    state.engineOsc2.frequency.setTargetAtTime(base*2.02,now,.05);
    state.engineGain.gain.setTargetAtTime(.012+throttle*.047+Math.min(.022,speed*.0008),now,.05);
    state.engineGain2.gain.setTargetAtTime(.004+throttle*.014,now,.06);
    state.intakeGain?.gain.setTargetAtTime(.002+throttle*.034,now,.055);
    state.roadGain?.gain.setTargetAtTime(.002+Math.min(.035,speed*.00135),now,.12);
    state.skidGain?.gain.setTargetAtTime(v.skidding?Math.min(.11,.016+speed*.004):.0001,now,.07);
  }else{
    state.engineGain.gain.setTargetAtTime(.0001,now,.16);state.engineGain2.gain.setTargetAtTime(.0001,now,.16);
    state.intakeGain?.gain.setTargetAtTime(.0001,now,.15);state.roadGain?.gain.setTargetAtTime(.0001,now,.15);
    state.skidGain?.gain.setTargetAtTime(.0001,now,.12);
  }
  state.ambienceGain?.gain.setTargetAtTime(state.started?.028:.02,now,.5);
  state.waterGain?.gain.setTargetAtTime(.0035,now,.8);
  if(state.started&&state.mode==='walk'&&state.elapsed>state.lastBirdAt){playBirdChirp();state.lastBirdAt=state.elapsed+14+Math.random()*14;}
}
function playBirdChirp(){
  const ctx=state.audio;if(!ctx)return;const now=ctx.currentTime;
  for(let i=0;i<2;i++){
    const oscillator=ctx.createOscillator(),gain=ctx.createGain();
    oscillator.type='sine';oscillator.frequency.setValueAtTime(1750+i*240,now+i*.14);
    oscillator.frequency.exponentialRampToValueAtTime(2360+i*210,now+.075+i*.14);
    gain.gain.setValueAtTime(.0001,now+i*.14);gain.gain.exponentialRampToValueAtTime(.016,now+.022+i*.14);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.11+i*.14);
    oscillator.connect(gain);gain.connect(state.master);oscillator.start(now+i*.14);oscillator.stop(now+.13+i*.14);
  }
}
function startGame(){
  if(!state.ready||!vehicles.length)return;initAudio();if(state.audio?.state==='suspended')state.audio.resume();
  state.started=true;state.mode='drive';state.activeVehicle=vehicles[0];state.cameraOffset=0;state.pitch=.13;
  $('menu-screen').classList.add('hidden');$('hud').classList.remove('hidden');
  $('mode-label').textContent=state.activeVehicle.name;
  if(innerWidth<760)$('mobile-controls').classList.remove('hidden');
  mission('رانندگی آزاد','WASD یا کلیدهای جهت‌نما برای رانندگی؛ کلیک روی صفحه برای قفل موس و چرخاندن دوربین.');
  if(!matchMedia('(pointer:coarse)').matches&&renderer.domElement.requestPointerLock){try{renderer.domElement.requestPointerLock();}catch(e){console.warn('Pointer lock unavailable',e);}}
}
function restartGame(){
  for(const v of vehicles){v.group.position.set(v.home.x,0,v.home.z);v.group.rotation.y=v.home.yaw;v.speed=0;v.rpm=850;v.gear='P';v.throttle=0;v.braking=false;v.handbrake=false;v.skidding=false;v.doorTarget=0;v.doorOpen=0;v.doorTimer=0;}
  state.mode='drive';state.activeVehicle=vehicles[0]||null;state.hasKey=false;state.finish=false;state.yaw=0;state.cameraOffset=0;state.pitch=.13;
  $('mode-label').textContent=state.activeVehicle?.name||'رانندگی';$('end-screen').classList.add('hidden');$('hud').classList.remove('hidden');
  state.started=!!state.activeVehicle;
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
      state.player.set(spot.x,.04,spot.z);playerRig.position.copy(state.player);playerRig.visible=true;
      state.mode='walk';state.activeVehicle=null;$('mode-label').textContent='پیاده';
    }else toast('کنار خودرو فضای کافی برای پیاده شدن نیست.');
  }
}

function palaceMeshBlocks(x,z,radius,height=1.6,yaw=0,length=0){
  if(!palaceCollisionReady)return false;
  const samples=length>0?[-length*.34,0,length*.34]:[0];
  for(const offset of samples){
    const cx=x+Math.sin(yaw)*offset,cz=z+Math.cos(yaw)*offset;
    const start=new THREE.Vector3(cx,.08+radius,cz);
    const end=new THREE.Vector3(cx,Math.max(.08+radius,height-radius),cz);
    const capsule=new Capsule(start,end,radius);
    if(palaceCollisionTree.capsuleIntersect(capsule))return true;
  }
  return false;
}
function blocked(x,z,radius,height=1.6,yaw=0,length=0){
  if(x < -48+radius || x > 48-radius || z < -42+radius || z > 165-radius)return true;
  if(palaceMeshBlocks(x,z,radius,height,yaw,length))return true;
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
function pushCircleOutOfBox(p,o,radius){
  const minX=o.x-o.hx,maxX=o.x+o.hx,minZ=o.z-o.hz,maxZ=o.z+o.hz;
  const cx=Math.max(minX,Math.min(p.x,maxX)),cz=Math.max(minZ,Math.min(p.z,maxZ));
  const dx=p.x-cx,dz=p.z-cz,d2=dx*dx+dz*dz;
  if(d2>=radius*radius)return false;
  if(d2<1e-8){
    const edges=[
      {d:p.x-minX,x:minX-radius-.012,z:p.z},
      {d:maxX-p.x,x:maxX+radius+.012,z:p.z},
      {d:p.z-minZ,x:p.x,z:minZ-radius-.012},
      {d:maxZ-p.z,x:p.x,z:maxZ+radius+.012}
    ].sort((a,b)=>a.d-b.d);
    p.x=edges[0].x;p.z=edges[0].z;
  }else{
    const d=Math.sqrt(d2),push=(radius-d)+.012;
    p.x+=(dx/d)*push;p.z+=(dz/d)*push;
  }
  return true;
}
function resolvePlayerPosition(x,z){
  const radius=.48,height=1.6,p={x,z};
  for(let pass=0;pass<7;pass++){
    let changed=false;
    const ox=p.x,oz=p.z;
    p.x=THREE.MathUtils.clamp(p.x,-48+radius,48-radius);
    p.z=THREE.MathUtils.clamp(p.z,-42+radius,165-radius);
    if(p.x!==ox||p.z!==oz)changed=true;
    if(palaceCollisionReady){
      const capsule=new Capsule(
        new THREE.Vector3(p.x,.08+radius,p.z),
        new THREE.Vector3(p.x,Math.max(.08+radius,height-radius),p.z),radius
      );
      const hit=palaceCollisionTree.capsuleIntersect(capsule);
      if(hit?.normal&&hit.depth>0){
        const h=Math.hypot(hit.normal.x,hit.normal.z);
        if(h>.0001){
          const push=hit.depth+.014;
          p.x+=(hit.normal.x/h)*push;p.z+=(hit.normal.z/h)*push;changed=true;
        }
      }
    }
    for(const o of collisionBoxes)if(pushCircleOutOfBox(p,o,radius))changed=true;
    for(const v of vehicles){
      if(v===state.activeVehicle)continue;
      let dx=p.x-v.group.position.x,dz=p.z-v.group.position.z;
      const min=radius+Math.max(1.15,v.width*.46),d=Math.hypot(dx,dz);
      if(d<min){
        if(d<.0001){dx=1;dz=0;}
        const n=Math.hypot(dx,dz),push=min-d+.014;
        p.x+=dx/n*push;p.z+=dz/n*push;changed=true;
      }
    }
    if(!changed)break;
  }
  return p;
}
function resolveVehiclePosition(v,x,z){
  const radius=Math.min(.92,Math.max(.52,v.width*.34)),p={x,z};
  for(let pass=0;pass<6;pass++){
    let changed=false;
    const ox=p.x,oz=p.z;
    p.x=THREE.MathUtils.clamp(p.x,-48+v.width*.5,48-v.width*.5);
    p.z=THREE.MathUtils.clamp(p.z,-42+v.length*.5,165-v.length*.5);
    if(p.x!==ox||p.z!==oz)changed=true;
    if(palaceCollisionReady){
      for(const offset of [-v.length*.34,0,v.length*.34]){
        const cx=p.x+Math.sin(v.group.rotation.y)*offset;
        const cz=p.z+Math.cos(v.group.rotation.y)*offset;
        const capsule=new Capsule(
          new THREE.Vector3(cx,.08+radius,cz),
          new THREE.Vector3(cx,Math.max(.08+radius,1.55-radius),cz),radius
        );
        const hit=palaceCollisionTree.capsuleIntersect(capsule);
        if(hit?.normal&&hit.depth>0){
          const h=Math.hypot(hit.normal.x,hit.normal.z);
          if(h>.0001){
            const push=hit.depth+.016;
            p.x+=(hit.normal.x/h)*push;p.z+=(hit.normal.z/h)*push;changed=true;
          }
        }
      }
    }
    for(const offset of [-v.length*.34,0,v.length*.34]){
      const cx=p.x+Math.sin(v.group.rotation.y)*offset;
      const cz=p.z+Math.cos(v.group.rotation.y)*offset;
      for(const o of collisionBoxes){
        const q={x:cx,z:cz};
        if(pushCircleOutOfBox(q,o,radius)){p.x+=q.x-cx;p.z+=q.z-cz;changed=true;}
      }
      for(const other of vehicles){
        if(other===v||other===state.activeVehicle)continue;
        let dx=cx-other.group.position.x,dz=cz-other.group.position.z;
        const min=radius+Math.max(.75,other.width*.35),d=Math.hypot(dx,dz);
        if(d<min){
          if(d<.0001){dx=1;dz=0;}
          const n=Math.hypot(dx,dz),push=min-d+.016;
          p.x+=dx/n*push;p.z+=dz/n*push;changed=true;
        }
      }
    }
    if(!changed)break;
  }
  const blockedNow=blocked(p.x,p.z,radius,1.6,v.group.rotation.y,v.length);
  return {x:p.x,z:p.z,blocked:blockedNow};
}
function updateWalk(dt){
  const f=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0)-state.joyY;
  const s=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0)+state.joyX;
  const mag=Math.hypot(f,s);if(mag<.05){playCharacter('idle');return;}
  const speed=state.sprint?6.2:3.75,fx=Math.sin(state.yaw),fz=Math.cos(state.yaw),rx=Math.cos(state.yaw),rz=-Math.sin(state.yaw);
  const dx=(fx*f+rx*s)/mag*speed*dt,dz=(fz*f+rz*s)/mag*speed*dt;
  const distance=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(distance/.075));
  const stepX=dx/steps,stepZ=dz/steps;
  for(let i=0;i<steps;i++){
    const next=resolvePlayerPosition(state.player.x+stepX,state.player.z+stepZ);
    state.player.set(next.x,.04,next.z);
  }
  playerRig.position.copy(state.player);playerRig.rotation.y=Math.atan2(dx,dz);playCharacter(state.sprint?'run':'walk');
  if(state.elapsed-state.stepClock>.38){stepSound();state.stepClock=state.elapsed;}
}
function updateDrive(dt){
  const v=state.activeVehicle;if(!v)return;
  const forward=state.keys.has('w')||state.keys.has('arrowup');
  const reverse=state.keys.has('s')||state.keys.has('arrowdown');
  const steer=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0);
  const handbrake=state.keys.has(' '),oldBrake=v.braking,oldGear=v.gear||'P';
  v.braking=false;v.throttle=0;
  if(forward){
    if(v.speed<-.35){v.speed=Math.min(0,v.speed+17*dt);v.braking=true;}
    else{v.speed=Math.min(v.maxSpeed,v.speed+v.accel*dt);v.throttle=1;}
  }else if(reverse){
    if(v.speed>.35){v.speed=Math.max(0,v.speed-8.5*dt);v.braking=true;}
    else{v.speed=Math.max(-7,v.speed-5.8*dt);v.throttle=.55;}
  }else v.speed=THREE.MathUtils.damp(v.speed,0,1.35,dt);
  if(handbrake){v.speed=THREE.MathUtils.damp(v.speed,0,10,dt);v.braking=Math.abs(v.speed)>.2;}
  v.speed=THREE.MathUtils.clamp(v.speed,-7,v.maxSpeed);
  v.handbrake=handbrake;v.steer=THREE.MathUtils.damp(v.steer,steer,5.6,dt);
  const absoluteSpeed=Math.abs(v.speed),steeringPower=Math.min(1,absoluteSpeed/3.2);
  v.group.rotation.y+=v.steer*1.18*steeringPower*dt*Math.sign(v.speed||1);
  const dx=Math.sin(v.group.rotation.y)*v.speed*dt,dz=Math.cos(v.group.rotation.y)*v.speed*dt;
  const nx=v.group.position.x+dx,nz=v.group.position.z+dz;
  const resolved=resolveVehiclePosition(v,nx,nz);
  if(!resolved.blocked){v.group.position.x=resolved.x;v.group.position.z=resolved.z;}
  else{v.speed*=-.12;playImpactSound();}
  v.skidding=handbrake&&absoluteSpeed>3&&Math.abs(v.steer)>.18;
  if(v.braking&&!oldBrake)playBrakeSound(Math.min(1,absoluteSpeed/18));
  const nextGear=v.speed<-.2?'R':absoluteSpeed<.25?'P':absoluteSpeed<7?1:absoluteSpeed<14?2:absoluteSpeed<22?3:4;
  if(nextGear!==oldGear&&oldGear!=='P')playGearShiftSound();
  v.gear=nextGear;
  const targetRpm=v.speed<-.2?1250+absoluteSpeed*235:850+absoluteSpeed*145+(forward?v.throttle*1350:0);
  v.rpm=THREE.MathUtils.damp(v.rpm||850,targetRpm,forward?4.3:2.6,dt);
  for(const wheel of v.wheels){wheel.pivot.rotation.y=wheel.front?v.steer*.37:0;wheel.spin.rotation.x-=v.speed*dt/wheel.radius;}
  v.steering.rotation.z=v.steer*.62;
  for(const brakeLight of v.brakeLights)brakeLight.material.emissiveIntensity=v.braking?3.2:.42;
  if(v.group.position.z>145&&Math.abs(v.group.position.x)<15)endGame();
}

function cameraUpdate(dt){
  const driving=state.mode==='drive'&&state.activeVehicle;
  const target=driving?state.activeVehicle.group.position:state.player;
  const lookYaw=driving?state.activeVehicle.group.rotation.y+state.cameraOffset:state.yaw;
  const distance=driving?11.8:7.8;
  const pitch=THREE.MathUtils.clamp(state.pitch,-.12,.62);
  const horizontal=distance*Math.cos(pitch);
  const vertical=(driving?3.15:2.25)+Math.sin(pitch)*distance*.92;
  const desired=target.clone().add(new THREE.Vector3(-Math.sin(lookYaw)*horizontal,vertical,-Math.cos(lookYaw)*horizontal));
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
  const rotateCamera=(dx,dy)=>{
    if(state.mode==='drive')state.cameraOffset-=dx*.0021;
    else state.yaw-=dx*.0021;
    state.pitch=THREE.MathUtils.clamp(state.pitch-dy*.0017,-.10,.55);
  };
  document.addEventListener('mousemove',e=>{
    if(!state.started||matchMedia('(pointer:coarse)').matches)return;
    if(document.pointerLockElement===renderer.domElement)rotateCamera(e.movementX||0,e.movementY||0);
  });
  renderer.domElement.addEventListener('click',()=>{
    if(state.started&&!matchMedia('(pointer:coarse)').matches&&document.pointerLockElement!==renderer.domElement&&renderer.domElement.requestPointerLock){
      try{const p=renderer.domElement.requestPointerLock();if(p?.catch)p.catch(err=>console.warn('Pointer lock',err));}catch(err){console.warn('Pointer lock',err);}
    }
  });
  document.addEventListener('pointerlockchange',()=>document.body.classList.toggle('pointer-locked',document.pointerLockElement===renderer.domElement));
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
  requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.025);state.elapsed+=dt;
  if(state.started){
    if(state.mode==='drive') updateDrive(dt);
    else if(state.mode==='walk') updateWalk(dt);
    if(state.mixer)state.mixer.update(dt);
    for(const v of vehicles){if(v.mixer)v.mixer.update(dt);if(v.doorTimer>0&&(v.doorTimer-=dt)<=0)v.doorTarget=0;if(v.doorPivot){v.doorOpen=THREE.MathUtils.damp(v.doorOpen,v.doorTarget,12,dt);v.doorPivot.rotation.y=-v.doorOpen*.92;}}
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

const DOWNLOAD_ASSETS = [
  {id:'spectral-gt-rs',name:'سوپرماشین اصلی',url:'/assets/spectral-gt-rs.glb',required:true},
  {id:'car-sedan',name:'خودروی سدان',url:'/assets/car-sedan.glb'},
  {id:'car-drift',name:'خودروی دریفت',url:'/assets/car-drift.glb'},
  {id:'car-jdm',name:'خودروی اسپرت JDM',url:'/assets/car-jdm.glb'},
  {id:'car-city',name:'خودروی شهری',url:'/assets/car-city.glb'},
  {id:'red-sedan',name:'سدان جایگزین',url:'/assets/red-sedan-cc0.glb'},
  {id:'pickup',name:'پیکاپ',url:'/assets/crew-pickup-cc0.glb'},
  {id:'character',name:'کاراکتر ریگ‌شده',url:'/assets/character-cyborg.glb'}
];
let downloadStarted=false;
let downloadStats = [];
let downloadCompleted = 0;
async function fetchAssetWithProgress(asset,index,total){
  const key='farar-assets-v1';
  const cache=await caches.open(key);
  const absolute=new URL(asset.url,location.href).href;
  let response=await cache.match(absolute);
  if(!response){
    response=await fetch(absolute,{cache:'no-store'});
    if(!response.ok)throw new Error(asset.name+': HTTP '+response.status);
    const type=(response.headers.get('content-type')||'').toLowerCase();
    if(type.includes('text/html')||type.includes('text/plain'))throw new Error(asset.name+': پاسخ فایل سه‌بعدی نیست');
    const reader=response.body?.getReader();
    if(!reader)throw new Error(asset.name+': مرورگر امکان دریافت جریانی را ندارد');
    const chunks=[];let received=0;
    const length=Number(response.headers.get('content-length'))||0;
    while(true){
      const part=await reader.read();if(part.done)break;
      chunks.push(part.value);received+=part.value.byteLength;
      const assetPct=length?Math.min(99,received/length*100):0;
      updateDownloadUI(index,total,asset.name,assetPct,received,length);
    }
    const blob=new Blob(chunks,{type:'model/gltf-binary'});
    if(blob.size<12)throw new Error(asset.name+': فایل ناقص یا خالی است');
    const header=new Uint8Array(await blob.slice(0,4).arrayBuffer());
    if(header[0]!==0x67||header[1]!==0x6c||header[2]!==0x54||header[3]!==0x46)throw new Error(asset.name+': امضای GLB معتبر نیست');
    response=new Response(blob,{headers:{'content-type':'model/gltf-binary','content-length':String(blob.size)}});
    await cache.put(absolute,response.clone());
  }
  const blob=await response.blob();
  if(blob.size<12)throw new Error(asset.name+': فایل ذخیره‌شده معتبر نیست');
  const header=new Uint8Array(await blob.slice(0,4).arrayBuffer());
  if(header[0]!==0x67||header[1]!==0x6c||header[2]!==0x54||header[3]!==0x46)throw new Error(asset.name+': فرمت GLB معتبر نیست');
  const objectURL=URL.createObjectURL(blob);
  downloadedAssetURLs.set(absolute,objectURL);
  downloadStats[index]={pct:100,loaded:blob.size,size:blob.size,name:asset.name};
  updateDownloadUI(index,total,asset.name,100,blob.size,blob.size);
  return {asset,bytes:blob.size};
}
function updateDownloadUI(index,total,name,pct,loaded,size){
  downloadStats[index]={pct,loaded,size,name};
  const overall=Math.min(100,Math.round(downloadStats.reduce((sum,item)=>sum+(item?.pct||0),0)/total));
  const bar=$('download-progress');if(bar)bar.style.width=overall+'%';
  const label=$('download-status');if(label)label.textContent=name+' · '+(size?formatBytes(loaded)+' / '+formatBytes(size):formatBytes(loaded))+' · '+overall+'٪';
  const count=$('download-count');if(count)count.textContent=downloadCompleted+' از '+total+' فایل';
}
function formatBytes(n){if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';return (n/1048576).toFixed(1)+' MB';}
async function downloadSources(){
  if(downloadStarted)return;downloadStarted=true;
  const button=$('download-button'),start=$('start-button'),note=$('asset-note');
  button.disabled=true;start.disabled=true;
  $('download-panel').classList.remove('hidden');
  const results=[],errors=[];
  downloadStats=DOWNLOAD_ASSETS.map(()=>({pct:0,loaded:0,size:0,name:''}));
  downloadCompleted=0;
  try{
    let cursor=0,requiredError=null;
    const worker=async()=>{
      while(true){
        const i=cursor++;
        if(i>=DOWNLOAD_ASSETS.length)return;
        const asset=DOWNLOAD_ASSETS[i];
        try{
          results[i]=await fetchAssetWithProgress(asset,i,DOWNLOAD_ASSETS.length);
        }catch(error){
          errors.push(asset.name+': '+(error?.message||String(error)));
          downloadStats[i]={pct:100,loaded:0,size:0,name:asset.name};
          if(asset.required)requiredError=error;
        }finally{
          downloadCompleted++;
          updateDownloadUI(i,DOWNLOAD_ASSETS.length,asset.name,downloadStats[i]?.pct||100,downloadStats[i]?.loaded||0,downloadStats[i]?.size||0);
        }
      }
    };
    const concurrency=Math.min(4,DOWNLOAD_ASSETS.length);
    await Promise.all(Array.from({length:concurrency},()=>worker()));
    if(requiredError)throw requiredError;
    const core=downloadedAssetURLs.has(new URL('/assets/spectral-gt-rs.glb',location.href).href);
    if(!core)throw new Error('فایل سوپرماشین اصلی دریافت نشد.');
    progress(82,'ساخت صحنه و بارگذاری سوپرماشین اصلی...');
    await loadSpectralCar({x:0,z:48,yaw:0});
    if(!vehicles.length)throw new Error('مدل اصلی در صحنه بارگذاری نشد.');
    progress(100,'دانلود و آماده‌سازی تمام شد.');
    $('download-status').textContent='دانلود '+results.filter(Boolean).length+' فایل کامل شد'+(errors.length?' · '+errors.length+' فایل ناموفق':'');
    $('download-count').textContent=formatBytes(results.filter(Boolean).reduce((n,x)=>n+x.bytes,0))+' دریافت شد';
    note.textContent=errors.length?'برخی مدل‌های اضافی دانلود نشدند؛ سوپرماشین اصلی آماده است.':'فایل‌های دریافت‌شده بررسی شدند؛ سوپرماشین اصلی آماده است.';
    start.disabled=false;start.textContent='اجرای بازی';
  }catch(error){
    console.error('[source download]',error);
    $('download-status').textContent='دانلود کامل نشد: '+(error?.message||String(error));
    note.textContent='برای اجرای بازی، دانلود فایل اصلی باید موفق باشد.';
    button.disabled=false;button.textContent='تلاش دوباره برای دانلود';
    downloadStarted=false;
  }
}
async function boot(){
  try{
    progress(100,'موتور سه‌بعدی آماده است؛ برای دریافت مدل‌ها دکمهٔ دانلود را بزن.');
    createEnvironment();
    frame();
    bindInputs();
    state.ready=true;
    window.__GAME_BOOT_STATE__.ready=true;
    window.__GAME_BOOT_STATE__.failed=false;
    $('boot-screen').classList.add('hidden');
    $('menu-screen').classList.remove('hidden');
    $('download-button').disabled=false;
    $('asset-note').textContent='ابتدا سورس مدل‌ها را دانلود کن؛ بعد دکمهٔ اجرای بازی فعال می‌شود.';
  }catch(error){
    console.error('[game boot]',error);
    fail(error?.message||String(error));
  }
}
$('download-button').addEventListener('click',downloadSources);

boot();
