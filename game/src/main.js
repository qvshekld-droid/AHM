import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const $=id=>document.getElementById(id);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9a8066);
scene.fog=new THREE.Fog(0x9a8066,55,180);
const camera=new THREE.PerspectiveCamera(67,innerWidth/innerHeight,.1,420);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
$('canvas-host').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffdfbd,0x39464a,2.0));
const sun=new THREE.DirectionalLight(0xffc58d,3.0);sun.position.set(-25,38,18);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-55;sun.shadow.camera.right=55;sun.shadow.camera.top=55;sun.shadow.camera.bottom=-55;scene.add(sun);
const fill=new THREE.DirectionalLight(0x9bb7c2,.55);fill.position.set(20,25,-20);scene.add(fill);

const mat=(color,roughness=.8,metalness=0,extra={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});
const M={ivory:mat(0xe4d2ad,.84),plaster:mat(0xc5a783,.92),wood:mat(0x503322,.68),turquoise:mat(0x16777b,.38,.1),blue:mat(0x1e5266,.42,.1),gold:mat(0xb58a4c,.27,.68),stone:mat(0x81766a,.93),dark:mat(0x272b2a,.9),glass:mat(0x304c52,.17,.22,{transparent:true,opacity:.88}),leaf:mat(0x34563b,.92),red:mat(0x8a2734,.95)};
const loader=new GLTFLoader(), textureLoader=new THREE.TextureLoader(), obstacles=[], interactables=[];
function zellijTexture(){
 const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d');
 g.fillStyle='#135d67';g.fillRect(0,0,1024,1024);
 for(let y=0;y<1024;y+=128)for(let x=0;x<1024;x+=128){
  g.save();g.translate(x+64,y+64);
  g.fillStyle='#197f80';g.fillRect(-57,-57,114,114);
  g.strokeStyle='#e2c58d';g.lineWidth=5;g.beginPath();g.moveTo(0,-54);g.lineTo(22,-22);g.lineTo(54,0);g.lineTo(22,22);g.lineTo(0,54);g.lineTo(-22,22);g.lineTo(-54,0);g.lineTo(-22,-22);g.closePath();g.stroke();
  g.strokeStyle='#85b7a7';g.lineWidth=3;g.beginPath();g.arc(0,0,32,0,Math.PI*2);g.stroke();
  g.fillStyle='#e5c992';g.beginPath();g.arc(0,0,7,0,Math.PI*2);g.fill();
  g.restore();
 }
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;
}

const state={ready:false,started:false,phase:'walk',keys:new Set(),pos:new THREE.Vector3(0,0,14),yaw:0,pitch:.20,joyX:0,joyY:0,sprint:false,hasKey:false,prompt:null,elapsed:0,lastStep:0,mixer:null,actions:{},fallbackLimbs:null,npcs:[],audio:null,master:null,engineOsc:null,engineGain:null,carVelocity:0};
let playerRig,car,carpet;
function progress(p,t){$('boot-progress').style.width=p+'%';$('boot-status').textContent=t;}
function fatal(msg){$('boot-screen').classList.add('hidden');$('error-screen').classList.remove('hidden');$('error-message').textContent=msg;}
function mission(stage,detail){$('stage-label').textContent=stage;$('mission-text').textContent=detail;}
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.add('hidden'),2300);}
function mesh(geo,material,x,y,z,parent=scene){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function box(x,y,z,w,h,d,material,parent=scene,collision=false){const m=mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);if(collision)obstacles.push({x,z,hx:w/2,hz:d/2});return m;}
function cylinder(x,y,z,rt,rb,h,material,parent=scene,n=24){return mesh(new THREE.CylinderGeometry(rt,rb,h,n),material,x,y,z,parent);}
function plane(x,z,w,d,material){const p=mesh(new THREE.PlaneGeometry(w,d),material,x,.01,z);p.rotation.x=-Math.PI/2;return p;}
function rugTexture(){const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d');g.fillStyle='#742936';g.fillRect(0,0,1024,1024);g.strokeStyle='#e2c58b';g.lineWidth=8;g.strokeRect(32,32,960,960);g.lineWidth=3;g.strokeRect(56,56,912,912);for(let y=85;y<950;y+=58)for(let x=85;x<950;x+=58){g.save();g.translate(x,y);g.rotate(Math.PI/4);g.fillStyle=((x+y)/58)%3?'#1c5660':'#d8b06d';g.fillRect(-18,-18,36,36);g.strokeStyle='#ead7a6';g.strokeRect(-24,-24,48,48);g.restore()}g.strokeStyle='#eed8a6';g.lineWidth=9;g.beginPath();g.arc(512,512,225,0,Math.PI*2);g.stroke();const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;}
const rugFallback=new THREE.MeshStandardMaterial({map:rugTexture(),roughness:1});

async function texture(path,color=true){const t=await textureLoader.loadAsync(path);if(color)t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;}
async function loadPbr(){
 const r=await Promise.allSettled([
  texture('/assets/textures/red_brick_03_diff_1k.jpg'),texture('/assets/textures/red_brick_03_nor_gl_1k.jpg',false),
  texture('/assets/textures/asphalt_02_diff_1k.jpg'),texture('/assets/textures/asphalt_02_nor_gl_1k.jpg',false),
  texture('/assets/textures/concrete_pavement_diff_1k.jpg'),texture('/assets/textures/concrete_pavement_nor_gl_1k.jpg',false)
 ]);
 const [bc,bn,ac,an,sc,sn]=r.map(x=>x.status==='fulfilled'?x.value:null);
 M.brick=bc?new THREE.MeshStandardMaterial({map:bc,normalMap:bn,roughness:.92}):M.plaster;
 M.asphalt=ac?new THREE.MeshStandardMaterial({map:ac,normalMap:an,roughness:.98}):mat(0x4c4943,1);
 if(sc)M.stone=new THREE.MeshStandardMaterial({map:sc,normalMap:sn,roughness:.94});
 const tiles=zellijTexture();M.turquoise=new THREE.MeshStandardMaterial({map:tiles,roughness:.48,metalness:.06});
}
function facade(x,z,w,h,d){
 box(x,h/2,z,w,h,d,M.brick,scene,true);box(x,h+.12,z,w+.35,.24,d+.35,M.dark);
 box(x,h*.82,z-d/2-.06,w,.18,.12,M.turquoise);box(x,h*.86,z-d/2-.08,w,.045,.13,M.gold);
 const count=Math.max(2,Math.floor(w/2.5));
 for(let i=0;i<count;i++){const wx=x-w/2+(i+.5)*w/count;
  box(wx,h*.52,z-d/2-.09,.9,1.62,.12,M.wood);box(wx,h*.52,z-d/2-.17,.66,1.40,.035,M.glass);
  box(wx,h*.52,z-d/2-.2,.045,1.4,.03,M.gold);box(wx,h*.52,z-d/2-.2,.66,.045,.03,M.gold);
  box(wx,h*.52+1,z-d/2-.13,1.1,.13,.20,M.turquoise);box(wx,h*.52-.93,z-d/2-.13,1.1,.13,.20,M.turquoise);
 }
}
function dome(x,z,r,h,color){cylinder(x,.18,z,r*.98,r*1.1,.36,M.gold);const d=mesh(new THREE.SphereGeometry(r,40,28,0,Math.PI*2,0,Math.PI/2),mat(color,.32,.12),x,.35,z);d.scale.y=h/r;cylinder(x,.35+h+.17,z,.14,.22,.34,M.gold);mesh(new THREE.SphereGeometry(.12,16,12),M.gold,x,.35+h+.38,z);}
function arch(x,z,w,h,d,parent=scene){
 box(x-w*.43,h*.46,z,w*.14,h*.92,d,M.ivory,parent);box(x+w*.43,h*.46,z,w*.14,h*.92,d,M.ivory,parent);
 const t=mesh(new THREE.TorusGeometry(w*.36,.12,12,48,Math.PI),M.turquoise,x,h*.91,z,parent);t.rotation.z=Math.PI;t.scale.y=h/w*.95;
 box(x,h*.08,z,w,.16,d,M.gold,parent);
}
function cypress(x,z){
 obstacles.push({x,z,hx:.62,hz:.62});cylinder(x,.46,z,.42,.32,.84,mat(0x287a7a,.5));
 for(let k=0;k<4;k++){const c=mesh(new THREE.ConeGeometry(1.02-k*.15,2.0,12),M.leaf,x,1.55+k*.86,z);c.castShadow=true;}
}
function createWorld(){
 plane(0,0,250,250,M.stone);plane(0,-32,17,100,M.asphalt);plane(0,23,26,38,mat(0xb5a58b,.96));
 for(let x=-11;x<=11;x+=2.2)for(let z=8;z<=38;z+=2.2)box(x,.025,z,2.12,.05,2.12,((Math.round(x+z))%2)?M.stone:M.ivory,scene,false);
 // Perimeter and side buildings; open centre remains navigable.
 box(-13,4,-18,1,8,105,M.brick,scene,true);box(13,4,-18,1,8,105,M.brick,scene,true);box(0,4,43,27,8,1,M.brick,scene,true);
 facade(-18,21,10,8,17);facade(18,21,10,8,17);facade(-18,-12,10,9,24);facade(18,-12,10,9,24);facade(-18,-42,10,8,23);facade(18,-42,10,8,23);
 // Main mansion entrance with deep iwan, nested tile arch and two domes.
 box(0,3.9,41,12,7.8,1.1,M.ivory);box(0,3.5,40.36,5.7,7,.13,M.turquoise);
 arch(0,40.18,5.4,6.8,.22);
 const archTrim=mesh(new THREE.TorusGeometry(2.03,.095,12,48,Math.PI),M.gold,0,5.3,40.13);archTrim.rotation.z=Math.PI;archTrim.scale.y=1.48;
 for(const x of [-8,8]){box(x,4,40,1.3,8,1.5,M.ivory);box(x,6.9,39.2,1.5,.24,.25,M.gold);}
 dome(-8,34,3.6,3.1,0x167d83);dome(8,34,3.6,3.1,0x1e5266);
 // Fountain and paving.
 cylinder(0,.22,24,3,3.15,.42,M.turquoise,scene,48);cylinder(0,.46,24,2.65,2.75,.12,M.gold,scene,48);cylinder(0,.58,24,2.48,2.48,.10,mat(0x42a4a4,.16,.18),scene,48);cylinder(0,1.1,24,.34,.55,1.05,M.ivory);cylinder(0,1.72,24,.72,.72,.15,M.gold);
 const waterGlow=new THREE.PointLight(0x54aeb0,1.3,7);waterGlow.position.set(0,1.2,24);scene.add(waterGlow);
 for(const [x,z] of [[-10,15],[10,15],[-10,31],[10,31],[-10,-4],[10,-4]])cypress(x,z);
 for(const [x,z] of [[-10,6],[10,6],[-10,-25],[10,-25],[-10,-48],[10,-48]]){
  cylinder(x,2.4,z,.065,.065,2.2,M.wood);cylinder(x,3.65,z,.25,.36,.48,M.gold);
  const lamp=new THREE.PointLight(0xffbf75,2.2,10);lamp.position.set(x,3.5,z);scene.add(lamp);
  mesh(new THREE.SphereGeometry(.18,16,12),mat(0xffd69a,.24,0,{emissive:0xff9f3c,emissiveIntensity:1.2}),x,3.5,z);
 }
 // Old bazaar street with piers, shop fronts, tiled signs and arcades.
 for(let z=3;z>-59;z-=7){for(const x of [-9.7,9.7]){box(x,2.8,z,1.1,5.6,1.2,M.ivory);box(x,5.35,z,2,.22,1.45,M.turquoise);}
  const a=mesh(new THREE.TorusGeometry(7.5,.19,12,64,Math.PI),M.ivory,0,6.2,z);a.rotation.z=Math.PI;a.scale.y=.45;
 }
 for(let z=-5;z>-56;z-=10)for(const x of [-7.8,7.8]){
  box(x,2.8,z,3.4,4.8,.35,M.wood);box(x,2.65,z-.22,2.8,3.9,.05,M.glass);box(x,5.3,z-.1,4,.35,1.1,M.turquoise);box(x,5.5,z-.1,4.05,.07,1.12,M.gold);
  obstacles.push({x,z,hx:1.75,hz:1});
 }
 // Exit gate and distant skyline.
 for(const x of [-8,8]){box(x,4,-62,1.5,8,2,M.ivory);box(x,7.5,-62,1.8,.25,2.25,M.gold);box(x,3.2,-61,1.2,.18,1.7,M.turquoise);}
 const gate=mesh(new THREE.TorusGeometry(7.3,.5,16,64,Math.PI),M.ivory,0,7.6,-62);gate.rotation.z=Math.PI;gate.scale.y=.72;
 for(let z=3;z>-59;z-=7){obstacles.push({x:-9.7,z,hx:.62,hz:.62},{x:9.7,z,hx:.62,hz:.62});}
 box(0,9,-62,15,.35,2,M.turquoise);
 for(let i=0;i<16;i++){const x=(i%2?1:-1)*(29+Math.random()*15),z=-70-Math.random()*40,h=9+Math.random()*14;const s=box(x,h/2,z,7+Math.random()*6,h,8,M.wood);s.castShadow=false;}
 scene.updateMatrixWorld(true);
}
function makeFallbackRug(){
 const rug=mesh(new THREE.PlaneGeometry(5.5,3.5),rugFallback,-4,.065,22);rug.rotation.x=-Math.PI/2;return rug;
}
function fitAsset(root,height,x,y,z){
 root.updateMatrixWorld(true);
 const b=new THREE.Box3().setFromObject(root),size=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3());
 const scale=height/Math.max(.001,size.y);root.scale.setScalar(scale);
 root.position.set(x-center.x*scale,y-b.min.y*scale,z-center.z*scale);
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 scene.add(root);return root;
}
async function loadCarpet(){
 const jobs=await Promise.allSettled([
  loader.loadAsync('/assets/persian-malayer-carpet.glb'),
  loader.loadAsync('/assets/marquetry-table.glb'),
  loader.loadAsync('/assets/candle-holder.glb')
 ]);
 if(jobs[0].status==='fulfilled'){
  const root=jobs[0].value.scene;
  // The documented source model is 1.88 x 1.20 m; scale to a large room rug.
  root.scale.setScalar(2.65);root.position.set(-4,.07,22);
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(root);carpet=root;
 }else{console.warn('Persian carpet asset unavailable.',jobs[0].reason);carpet=makeFallbackRug();}
 if(jobs[1].status==='fulfilled'){
  fitAsset(jobs[1].value.scene,.9,3.8,0,29);
  obstacles.push({x:3.8,z:29,hx:1.15,hz:.85});
 }else console.warn('Marquetry table asset unavailable.',jobs[1].reason);
 if(jobs[2].status==='fulfilled'){
  fitAsset(jobs[2].value.scene,.34,3.8,.91,29);
 }else console.warn('Candle-holder asset unavailable.',jobs[2].reason);
 toast('فرش دست‌باف و دکور سه‌بعدی بارگذاری شد.');
}
function fallbackCharacter(){
 const g=new THREE.Group(),limbs=[],skin=mat(0xb98565),shirt=mat(0x344c50),pants=mat(0x252c31);
 mesh(new THREE.CapsuleGeometry(.3,.72,6,12),shirt,0,1.15,0,g);mesh(new THREE.SphereGeometry(.22,20,16),skin,0,1.85,0,g);
 for(const x of [-.16,.16]){const p=new THREE.Group();p.position.set(x,.75,0);mesh(new THREE.CapsuleGeometry(.105,.62,4,8),pants,0,-.34,0,p);g.add(p);limbs.push(p);}
 for(const x of [-.39,.39]){const p=new THREE.Group();p.position.set(x,1.43,0);mesh(new THREE.CapsuleGeometry(.09,.55,4,8),shirt,0,-.28,0,p);g.add(p);limbs.push(p);}
 return {group:g,limbs};
}
async function loadCharacter(){
 try{
  const gltf=await loader.loadAsync('/assets/explorer.glb'),model=gltf.scene;
  state.playerModel=model;
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),scale=1.76/Math.max(.01,size.y);
  model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;model.rotation.y=Math.PI;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const group=new THREE.Group();group.add(model);
  if(gltf.animations?.length){state.mixer=new THREE.AnimationMixer(model);for(const clip of gltf.animations)state.actions[clip.name]=state.mixer.clipAction(clip);playAnimation('Idle_Loop');}
  return {group,model,source:gltf};
 }catch(e){console.warn('Character asset unavailable; fallback rig enabled.',e);const f=fallbackCharacter();state.fallbackLimbs=f.limbs;return {group:f.group,model:null,source:null};}
}
function playAnimation(name){
 if(!state.mixer)return;const next=state.actions[name];if(!next)return;
 for(const [key,a] of Object.entries(state.actions)){if(key===name)a.reset().fadeIn(.18).play();else if(a.isRunning())a.fadeOut(.16);}
 state.animName=name;
}
function spawnCrowd(source){
 if(!source||!state.playerModel)return;
 const walkClip=source.animations?.find(c=>c.name==='Walk_Loop')||source.animations?.find(c=>/walk/i.test(c.name));
 const idleClip=source.animations?.find(c=>c.name==='Idle_Loop')||walkClip;
 const routes=[{x:-4.7,z:-7,min:-42,max:-5,dir:-1,speed:.72},{x:4.7,z:-39,min:-48,max:-9,dir:1,speed:.58}];
 for(const r of routes){
  const model=cloneSkeleton(state.playerModel),group=new THREE.Group();group.add(model);group.position.set(r.x,0,r.z);group.rotation.y=r.dir<0?0:Math.PI;scene.add(group);
  const mixer=new THREE.AnimationMixer(model);if(walkClip)mixer.clipAction(walkClip).play();else if(idleClip)mixer.clipAction(idleClip).play();
  state.npcs.push({group,mixer,route:r});
 }
}
function wheel(parent,x,z){
 const p=new THREE.Group();p.position.set(x,.42,z);parent.add(p);
 const tire=mesh(new THREE.CylinderGeometry(.39,.39,.24,32),mat(0x17191a,.96),0,0,0,p);tire.rotation.z=Math.PI/2;
 const rim=mesh(new THREE.CylinderGeometry(.245,.245,.255,32),mat(0xa6a7a2,.28,.8),0,0,0,p);rim.rotation.z=Math.PI/2;
 const hub=mesh(new THREE.CylinderGeometry(.09,.09,.26,20),M.gold,0,0,0,p);hub.rotation.z=Math.PI/2;
 for(let i=0;i<8;i++){const a=i*Math.PI/4;const spoke=mesh(new THREE.BoxGeometry(.035,.22,.025),mat(0xd0d1cb,.24,.85),0,Math.cos(a)*.115,Math.sin(a)*.115,p);spoke.rotation.x=a;}
 return {pivot:p,tire};
}
function createPride(){
 const car=new THREE.Group(),paint=new THREE.MeshPhysicalMaterial({color:0xb6bbb9,metalness:.78,roughness:.24,clearcoat:1,clearcoatRoughness:.12}),darkPaint=new THREE.MeshPhysicalMaterial({color:0x303638,metalness:.68,roughness:.27,clearcoat:.8}),glass=new THREE.MeshPhysicalMaterial({color:0x31535a,metalness:.35,roughness:.10,transparent:true,opacity:.82,clearcoat:1});
 const shape=new THREE.Shape();shape.moveTo(-.96,.28);shape.lineTo(-.99,.68);shape.quadraticCurveTo(-.98,.96,-.72,1.02);shape.lineTo(.72,1.02);shape.quadraticCurveTo(.98,.96,.99,.68);shape.lineTo(.96,.28);shape.closePath();
 const bodyGeo=new THREE.ExtrudeGeometry(shape,{depth:4.15,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.06,bevelThickness:.05,curveSegments:12});bodyGeo.translate(0,0,-2.075);mesh(bodyGeo,paint,0,0,0,car);
 mesh(new THREE.BoxGeometry(1.84,.12,1.05),paint,0,1.03,-1.47,car);mesh(new THREE.BoxGeometry(1.84,.12,.92),paint,0,1.03,1.58,car);
 const cabinShape=new THREE.Shape();cabinShape.moveTo(-.76,1.02);cabinShape.lineTo(-.62,1.67);cabinShape.quadraticCurveTo(-.56,1.78,-.42,1.79);cabinShape.lineTo(.42,1.79);cabinShape.quadraticCurveTo(.56,1.78,.62,1.67);cabinShape.lineTo(.76,1.02);cabinShape.closePath();
 const cabinGeo=new THREE.ExtrudeGeometry(cabinShape,{depth:2.08,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.025,bevelThickness:.025});cabinGeo.translate(0,0,-1.05);mesh(cabinGeo,darkPaint,0,0,.02,car);
 mesh(new THREE.BoxGeometry(1.12,.09,1.16),paint,0,1.78,.05,car);
 for(const side of [-1,1]){
  mesh(new THREE.BoxGeometry(.035,.54,1.72),glass,side*.80,1.43,.04,car);
  mesh(new THREE.BoxGeometry(.045,.07,1.82),M.gold,side*.81,1.73,.02,car);
  for(const z of [-.8,.83])mesh(new THREE.BoxGeometry(.065,.64,.08),darkPaint,side*.79,1.42,z,car);
  mesh(new THREE.BoxGeometry(.22,.15,.25),paint,side,1.42,-.89,car);
  for(const z of [-.55,.62]){mesh(new THREE.BoxGeometry(.014,.56,.014),darkPaint,side*.996,.77,z,car);mesh(new THREE.BoxGeometry(.16,.035,.035),M.gold,side*1.012,.91,z+.2,car);}
 }
 mesh(new THREE.BoxGeometry(1.36,.06,.12),glass,0,1.48,-1.04,car).rotation.x=-.26;
 mesh(new THREE.BoxGeometry(1.3,.06,.12),glass,0,1.48,1.1,car).rotation.x=.25;
 mesh(new THREE.BoxGeometry(1.72,.23,.09),darkPaint,0,.61,-2.11,car);mesh(new THREE.BoxGeometry(.74,.13,.025),M.dark,0,.76,-2.165,car);
 for(const side of [-1,1]){
  mesh(new THREE.BoxGeometry(.42,.22,.10),mat(0xffefc6,.17,.1,{emissive:0xffc56a,emissiveIntensity:.3}),side*.67,.8,-2.13,car);
  mesh(new THREE.BoxGeometry(.17,.1,.08),mat(0xe58a34,.32),side*.91,.78,-2.14,car);
  mesh(new THREE.BoxGeometry(.42,.22,.10),mat(0x9c2521,.35),side*.67,.8,2.12,car);
 }
 mesh(new THREE.BoxGeometry(2,.17,.12),darkPaint,0,.48,-2.15,car);mesh(new THREE.BoxGeometry(2,.17,.12),darkPaint,0,.48,2.15,car);
 mesh(new THREE.BoxGeometry(1.42,.13,1.62),M.dark,0,1,.02,car);
 for(const side of [-1,1]){mesh(new THREE.BoxGeometry(.52,.63,.52),mat(0x333a39,.78),side*.37,1.17,.23,car);mesh(new THREE.BoxGeometry(.4,.42,.12),mat(0x414b49),side*.37,1.47,.47,car);}
 const steering=mesh(new THREE.TorusGeometry(.19,.035,8,28),M.dark, .39,1.3,-.65,car);steering.rotation.y=Math.PI/2;
 const wheels=[];for(const x of [-.98,.98])for(const z of [-1.34,1.35])wheels.push({...wheel(car,x,z),front:z<0});
 for(const z of [-2.19,2.19])mesh(new THREE.BoxGeometry(.55,.13,.025),mat(0xece9df,.45),0,.6,z,car);
 const antenna=mesh(new THREE.CylinderGeometry(.018,.018,.2,8),M.dark,0,1.91,.73,car);antenna.rotation.x=.1;
 car.userData.wheels=wheels;car.userData.steering=steering;car.position.set(0,0,-28);scene.add(car);return car;
}
function addKey(){
 const group=new THREE.Group();group.position.set(-4,.65,22);
 const ring=mesh(new THREE.TorusGeometry(.19,.05,10,28),M.gold,0,0,0,group);ring.rotation.x=Math.PI/2;
 const shaft=mesh(new THREE.CylinderGeometry(.045,.045,.54,12),M.gold,.31,0,0,group);shaft.rotation.z=Math.PI/2;
 for(let i=0;i<2;i++)mesh(new THREE.BoxGeometry(.12,.14,.07),M.gold,.45+i*.12,-.16,0,group);
 const glow=new THREE.PointLight(0xf5c777,1.6,4);glow.position.set(0,.4,0);group.add(glow);scene.add(group);
 interactables.push({type:'key',object:group,position:new THREE.Vector3(-4,0,22),range:2.1});
}
function canOccupy(x,z,r=.38){
 if(x < -11.9+r || x > 11.9-r || z < -68+r || z > 42-r)return false;
 if(state.phase==='walk' && car && Math.hypot(x-car.position.x,z-car.position.z)<r+1.6)return false;
 if(Math.hypot(x,z-24)<r+3.0)return false;
 for(const o of obstacles){const cx=Math.max(o.x-o.hx,Math.min(x,o.x+o.hx)),cz=Math.max(o.z-o.hz,Math.min(z,o.z+o.hz));if((x-cx)**2+(z-cz)**2<r*r)return false;}
 return true;
}
function nearest(){
 const p=state.phase==='walk'?state.pos:car.position;let best=null,dist=100;
 for(const it of interactables){if(it.type==='key'&&state.hasKey)continue;const d=Math.hypot(p.x-it.position.x,p.z-it.position.z);if(d<it.range&&d<dist){best=it;dist=d;}}
 if(state.phase==='walk'&&Math.hypot(p.x-car.position.x,p.z-car.position.z)<3.2&&!state.atCar)best={type:'car',position:car.position,range:3.2};
 if(state.phase==='drive'&&Math.abs(state.carVelocity)<.55){const d=Math.hypot(p.x-car.position.x,p.z-car.position.z);if(d<4)best={type:'leaveCar',position:car.position,range:4};}
 if(state.phase==='drive'&&car.position.z<-62&&Math.abs(car.position.x)<8.7)best={type:'exit',position:new THREE.Vector3(0,0,-62),range:10};
 return best;
}
function initAudio(){
 try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=new AC();state.audio=ctx;const master=ctx.createGain();master.gain.value=.28;master.connect(ctx.destination);state.master=master;
 const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();osc.type='sawtooth';osc.frequency.value=55;filter.type='lowpass';filter.frequency.value=125;gain.gain.value=.018;osc.connect(filter);filter.connect(gain);gain.connect(master);osc.start();state.engineOsc=osc;state.engineGain=gain;
 }catch(e){console.warn('Audio disabled',e);}
}
function sound(kind){if(!state.audio)return;const c=state.audio;if(c.state==='suspended')c.resume();const cfg={key:[880,.18,'sine'],click:[500,.07,'triangle'],step:[90,.06,'triangle'],engine:[90,.45,'sawtooth'],success:[720,.55,'sine']};const a=cfg[kind];if(!a)return;const o=c.createOscillator(),g=c.createGain(),n=c.currentTime;o.type=a[2];o.frequency.setValueAtTime(a[0],n);if(kind==='key')o.frequency.exponentialRampToValueAtTime(1350,n+.16);g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(.14,n+.018);g.gain.exponentialRampToValueAtTime(.0001,n+a[1]);o.connect(g);g.connect(state.master);o.start(n);o.stop(n+a[1]+.03);}
function setAnimation(name){if(!state.mixer||!state.actions[name])return;for(const [k,a] of Object.entries(state.actions)){if(k===name)a.reset().fadeIn(.18).play();else if(a.isRunning())a.fadeOut(.16);}state.animName=name;}
function interact(){
 if(!state.started)return;const t=state.prompt;if(!t){toast('چیزی برای تعامل نزدیکت نیست.');return;}sound('click');
 if(t.type==='key'){state.hasKey=true;t.object.visible=false;mission('فصل ۱ · حیاط عمارت','کلید را پیدا کردی؛ به پراید نقره‌ای در کوچه برس و سوار شو.');sound('key');toast('کلید پراید را برداشتی.');}
 if(t.type==='car'){if(!state.hasKey){toast('اول باید کلید پراید را کنار فرش پیدا کنی.');return;}state.phase='drive';state.atCar=true;mission('فصل ۱ · رانندگی','با W گاز بده و از دروازه‌ی انتهای بازار خارج شو. برای پیاده شدن E را بزن.');playerRig.group.visible=false;$('mode-label').textContent='داخل پراید · رانندگی';toast('موتور روشن شد؛ با W حرکت کن و از کوچه خارج شو.');sound('engine');}
 if(t.type==='leaveCar'){const exitPos=new THREE.Vector3(car.position.x+2.5,0,car.position.z);if(canOccupy(exitPos.x,exitPos.z,.42)){state.phase='walk';state.pos.copy(exitPos);playerRig.group.position.copy(exitPos);playerRig.group.visible=true;$('mode-label').textContent='پیاده';toast('از پراید پیاده شدی.');}else toast('کنار ماشین جای امنی برای پیاده شدن نیست.');}
 if(t.type==='exit')finish();
}
function finish(){state.started=false;$('hud').classList.add('hidden');$('mobile-controls').classList.add('hidden');$('end-screen').classList.remove('hidden');sound('success');}
function startGame(){
 if(!state.ready)return;initAudio();state.started=true;state.phase='walk';$('boot-screen').classList.add('hidden');$('menu-screen').classList.add('hidden');$('hud').classList.remove('hidden');if(innerWidth<760)$('mobile-controls').classList.remove('hidden');
 mission('فصل ۱ · حیاط عمارت','کلید پراید را روی فرش ایرانی کنار حوض پیدا کن.');toast('به عمارت خوش آمدی. اطراف را بگرد.');loadCarpet();clock.start();
}
function restart(){
 state.pos.set(0,0,14);playerRig.group.position.copy(state.pos);playerRig.group.visible=true;car.position.set(0,0,-28);car.rotation.y=0;state.carVelocity=0;state.phase='walk';state.hasKey=false;state.atCar=false;state.ending=false;interactables[0].object.visible=true;
 $('mode-label').textContent='پیاده';$('end-screen').classList.add('hidden');$('hud').classList.remove('hidden');mission('فصل ۱ · حیاط عمارت','کلید پراید را روی فرش ایرانی کنار حوض پیدا کن.');state.started=true;clock.start();
}
window.addEventListener('game:start',startGame);window.addEventListener('game:restart',restart);
function updateWalk(dt){
 const f=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0)-state.joyY;
 const s=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0)+state.joyX;
 const mag=Math.hypot(f,s);if(mag<.07){setAnimation('Idle_Loop');return;}
 const speed=state.sprint?5.3:3.25,fx=Math.sin(state.yaw),fz=-Math.cos(state.yaw),rx=Math.cos(state.yaw),rz=Math.sin(state.yaw);
 const dx=(fx*f+rx*s)/mag*speed*dt,dz=(fz*f+rz*s)/mag*speed*dt,nx=state.pos.x+dx,nz=state.pos.z+dz;
 if(canOccupy(nx,state.pos.z,.4))state.pos.x=nx;if(canOccupy(state.pos.x,nz,.4))state.pos.z=nz;
 playerRig.group.position.copy(state.pos);playerRig.group.rotation.y=Math.atan2(dx,-dz);
 setAnimation(state.sprint?'Sprint_Loop':'Walk_Loop');
 if(!state.mixer&&state.fallbackLimbs){const t=state.elapsed*9;state.fallbackLimbs[0].rotation.x=Math.sin(t)*.5;state.fallbackLimbs[1].rotation.x=-Math.sin(t)*.5;state.fallbackLimbs[2].rotation.x=-Math.sin(t)*.4;state.fallbackLimbs[3].rotation.x=Math.sin(t)*.4;}
 if(state.elapsed-state.lastStep>.43){sound('step');state.lastStep=state.elapsed;}
}
function updateDrive(dt){
 const f=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0)-state.joyY;
 const steer=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0)+state.joyX;
 state.carVelocity=THREE.MathUtils.damp(state.carVelocity,f*12.5,f?1.5:2.3,dt);
 car.rotation.y+=steer*Math.min(1,Math.abs(state.carVelocity)/3)*1.12*dt*Math.sign(state.carVelocity||1);
 const dx=-Math.sin(car.rotation.y)*state.carVelocity*dt,dz=-Math.cos(car.rotation.y)*state.carVelocity*dt,nx=car.position.x+dx,nz=car.position.z+dz;
 if(canOccupy(nx,nz,1.45)){car.position.x=nx;car.position.z=nz;}else state.carVelocity*=-.2;
 for(const w of car.userData.wheels){w.pivot.rotation.y=w.front?steer*.38:0;w.tire.rotation.x+=state.carVelocity*dt*2.7;}
 car.userData.steering.rotation.z=steer*.6;
 if(car.position.z<-62&&Math.abs(car.position.x)<8.7)finish();
 if(state.engineGain){state.engineGain.gain.setTargetAtTime(.045+Math.abs(state.carVelocity)*.004,state.audio.currentTime,.12);state.engineOsc.frequency.setTargetAtTime(55+Math.abs(state.carVelocity)*12,state.audio.currentTime,.08);}
}
function cameraUpdate(dt){
 const target=state.phase==='drive'?car.position:state.pos,dist=state.phase==='drive'?9.5:6.7,height=state.phase==='drive'?4.1:3.1;
 const desired=new THREE.Vector3(target.x+Math.sin(state.yaw)*dist,target.y+height+state.pitch*3,target.z+Math.cos(state.yaw)*dist);
 camera.position.lerp(desired,1-Math.exp(-5.4*dt));camera.lookAt(target.x,target.y+(state.phase==='drive'?1:1.28),target.z);
}
function updatePrompt(){
 state.prompt=nearest();const el=$('interaction-prompt');
 if(!state.prompt){el.classList.add('hidden');return;}
 el.textContent=state.prompt.type==='key'?'E · برداشتن کلید':state.prompt.type==='car'?'E · سوار شدن به پراید':state.prompt.type==='leaveCar'?'E · پیاده شدن':'E · خروج';el.classList.remove('hidden');
}
function bindInputs(){
 window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();state.keys.add(k);if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(k==='e'||k==='f')interact();if(k==='shift')state.sprint=true;});
 window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();state.keys.delete(k);if(k==='shift')state.sprint=false;});
 let drag=false,lx=0,ly=0;renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){drag=true;lx=e.clientX;ly=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);}});
 renderer.domElement.addEventListener('pointerup',()=>drag=false);renderer.domElement.addEventListener('pointercancel',()=>drag=false);
 renderer.domElement.addEventListener('pointermove',e=>{if(drag){state.yaw-=(e.clientX-lx)*.004;state.pitch=THREE.MathUtils.clamp(state.pitch+(e.clientY-ly)*.002,-.1,.65);lx=e.clientX;ly=e.clientY;}});
 const stick=$('joystick'),knob=$('joystick-knob');let id=null;
 function moveStick(e){const r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,k=Math.min(1,43/(Math.hypot(dx,dy)||1));state.joyX=dx*k/43;state.joyY=dy*k/43;knob.style.transform='translate('+state.joyX*35+'px,'+state.joyY*35+'px)';}
 stick.addEventListener('pointerdown',e=>{id=e.pointerId;stick.setPointerCapture(id);moveStick(e);});stick.addEventListener('pointermove',e=>{if(e.pointerId===id)moveStick(e);});
 const release=()=>{id=null;state.joyX=state.joyY=0;knob.style.transform='translate(0,0)';};stick.addEventListener('pointerup',release);stick.addEventListener('pointercancel',release);
 let lookId=null,lookX=0,lookY=0;const look=$('look-zone');
 look.addEventListener('pointerdown',e=>{lookId=e.pointerId;look.setPointerCapture(lookId);lookX=e.clientX;lookY=e.clientY;});
 look.addEventListener('pointermove',e=>{if(e.pointerId===lookId){state.yaw-=(e.clientX-lookX)*.008;state.pitch=THREE.MathUtils.clamp(state.pitch+(e.clientY-lookY)*.004,-.1,.65);lookX=e.clientX;lookY=e.clientY;}});
 look.addEventListener('pointerup',()=>lookId=null);look.addEventListener('pointercancel',()=>lookId=null);
 $('action-button').addEventListener('pointerdown',e=>{e.preventDefault();interact();});
 const sprint=$('sprint-button');sprint.addEventListener('pointerdown',e=>{e.preventDefault();state.sprint=true;});for(const ev of ['pointerup','pointerleave','pointercancel'])sprint.addEventListener(ev,()=>state.sprint=false);
}
const clock=new THREE.Clock();
function frame(){
 requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.04);
 if(state.started){state.elapsed+=dt;if(state.phase==='walk')updateWalk(dt);else updateDrive(dt);if(state.mixer)state.mixer.update(dt);for(const n of state.npcs){n.mixer.update(dt);n.route.z+=n.route.dir*n.route.speed*dt;if(n.route.z<n.route.min){n.route.z=n.route.min;n.route.dir=1;n.group.rotation.y=Math.PI;}if(n.route.z>n.route.max){n.route.z=n.route.max;n.route.dir=-1;n.group.rotation.y=0;}n.group.position.z=n.route.z;}updatePrompt();cameraUpdate(dt);}
 else{state.elapsed+=dt;camera.position.lerp(new THREE.Vector3(0,5.5,36),1-Math.exp(-.6*dt));camera.lookAt(0,1.2,18);if(state.playerModel)state.playerModel.rotation.y=Math.PI+.07*Math.sin(state.elapsed*.35);}
 renderer.render(scene,camera);
}
async function boot(){
 try{
  progress(8,'راه‌اندازی موتور سه‌بعدی...');
  await loadPbr();
  progress(27,'ساخت معماری ایرانی و بازار...');
  createWorld();
  progress(52,'ساخت خودروی سه‌بعدی و فیزیک برخورد...');
  car=createPride();addKey();
  frame(); // Keep the 3D scene rendering behind the loading screen.
  progress(71,'بارگذاری کاراکتر سه‌بعدی CC0...');
  playerRig=await loadCharacter();playerRig.group.position.copy(state.pos);scene.add(playerRig.group);spawnCrowd(playerRig.source);
  progress(88,'اتصال کنترل‌ها و انیمیشن...');
  bindInputs();
  progress(100,'آماده‌ی ورود');
  state.ready=true;window.__GAME_BOOT_STATE__.ready=true;
  $('start-button').disabled=false;$('asset-note').textContent='شخصیت سه‌بعدی آماده شد؛ فرش کامل هنگام ورود بارگذاری می‌شود.';
  await new Promise(r=>setTimeout(r,250));$('boot-screen').classList.add('hidden');$('menu-screen').classList.remove('hidden');
 }catch(e){console.error(e);fatal('موتور بازی آماده نشد: '+(e?.message||String(e)));}
}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));if(innerWidth>=760)$('mobile-controls').classList.add('hidden');});
boot();
