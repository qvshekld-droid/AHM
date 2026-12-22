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

const state={ready:false,started:false,phase:'walk',keys:new Set(),pos:new THREE.Vector3(0,0,37),yaw:0,pitch:.20,joyX:0,joyY:0,sprint:false,hasKey:false,prompt:null,elapsed:0,lastStep:0,mixer:null,actions:{},fallbackLimbs:null,npcs:[],audio:null,master:null,engineOsc:null,engineGain:null,carVelocity:0,carpetLoading:false,carpetLoaded:false,palace:null};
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
 const ground=mesh(new THREE.PlaneGeometry(260,260),M.stone,0,-.14,0);ground.rotation.x=-Math.PI/2;
 plane(0,-45,50,90,M.asphalt);
 for(let x=-22;x<=22;x+=2.2)for(let z=-2;z<=2;z+=2.2){
  const tone=((Math.round(x/2.2)+Math.round(z/2.2))%2)?M.stone:M.ivory;
  box(x,.025,z,2.12,.05,2.12,tone);
 }
 obstacles.push(
  {x:-25.1,z:25,hx:1.15,hz:20.2},{x:25.1,z:25,hx:1.15,hz:20.2},
  {x:0,z:46.1,hx:24.8,hz:1.25},
  {x:-15.8,z:3.9,hx:9.4,hz:1.25},{x:15.8,z:3.9,hx:9.4,hz:1.25}
 );
 for(const z of [-5,-29,-53,-70])for(const x of [-16,16]){
  cylinder(x,2.35,z,.07,.07,2.1,M.wood);cylinder(x,3.55,z,.27,.36,.48,M.gold);
  mesh(new THREE.SphereGeometry(.18,16,12),mat(0xffd69a,.24,0,{emissive:0xff9f3c,emissiveIntensity:1.1}),x,3.55,z);
  const lamp=new THREE.PointLight(0xffbf75,1.65,9);lamp.position.set(x,3.4,z);scene.add(lamp);
 }
 for(const z of [-12,-39,-65]){facade(-31,z,13,9,18);facade(31,z,13,9,18);}
 for(let z=-4;z>-72;z-=8){
  for(const x of [-21,21]){
   box(x,2.7,z,1.0,5.4,1.05,M.ivory,scene,true);
   box(x,5.2,z,1.75,.22,1.25,M.turquoise);box(x,5.38,z,1.9,.07,1.35,M.gold);
   arch(x,z,7.6,4.4,.48);
  }
 }
 for(const x of [-10,10]){
  box(x,4,-77,1.45,8,2,M.ivory,scene,true);
  box(x,7.55,-77,1.75,.24,2.25,M.gold);box(x,3.2,-76,1.2,.18,1.7,M.turquoise);
 }
 const exitArch=mesh(new THREE.TorusGeometry(9,.42,16,64,Math.PI),M.ivory,0,7.65,-77);
 exitArch.rotation.z=Math.PI;exitArch.scale.y=.78;
 for(let i=0;i<20;i++){
  const side=i%2?1:-1,x=side*(39+Math.random()*18),z=-82-Math.random()*48,h=10+Math.random()*18;
  const b=box(x,h/2,z,8+Math.random()*8,h,9,M.wood);b.castShadow=false;
 }
 scene.updateMatrixWorld(true);
}
function makeFallbackRug(){
 const rug=mesh(new THREE.PlaneGeometry(6.6,4.2),rugFallback,-8,.065,18);rug.rotation.x=-Math.PI/2;return rug;
}
function fitAsset(root,height,x,y,z){
 root.updateMatrixWorld(true);
 const b=new THREE.Box3().setFromObject(root),size=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3());
 const scale=height/Math.max(.001,size.y);root.scale.setScalar(scale);
 root.position.set(x-center.x*scale,y-b.min.y*scale,z-center.z*scale);
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 scene.add(root);return root;
}
function createPalaceFallback(){
 console.warn('Palace GLB unavailable; building local architectural fallback.');
 // A broad stone courtyard, with a large rear reception wing.
 plane(0,25,46,39,M.ivory);
 facade(0,45,46,11,5);
 box(0,10.8,42.15,47,.34,.7,M.gold);
 box(0,9.9,42.02,46,.18,.35,M.turquoise);
 // Three large tiled domes on the main roof.
 for(const [x,z,r,color] of [[-15,45,4.5,0x167d83],[0,45,5.1,0x1e5266],[15,45,4.5,0x167d83]]){
  cylinder(x,11.1,z,r*1.08,r*1.12,.42,M.gold,scene,40);
  const cap=mesh(new THREE.SphereGeometry(r,36,24,0,Math.PI*2,0,Math.PI/2),mat(color,.34,.12),x,11.3,z);
  cap.scale.y=.78;
  cylinder(x,11.3+r*.78+.12,z,.18,.28,.32,M.gold,scene,20);
  mesh(new THREE.SphereGeometry(.16,14,10),M.gold,x,11.3+r*.78+.34,z);
 }
 // West and east palace ranges, with layered rooflines and tile bands.
 for(const side of [-1,1]){
  const x=side*22;
  box(x,4.6,25,5.2,9.2,39,M.brick);
  box(x,9.25,25,5.8,.34,40,M.gold);
  box(x,8.85,25,5.7,.17,39.8,M.turquoise);
  for(let z=9;z<=41;z+=8){
   box(x-side*2.58,4.85,z, .16,5.5,3.8,M.turquoise);
   box(x-side*2.7,7.8,z, .18,.18,4.2,M.gold);
   box(x-side*2.7,2.0,z, .18,.18,4.2,M.gold);
  }
  // Colonnaded inner arcade facing the courtyard.
  for(let z=7;z<=43;z+=6){
   box(side*17.9,4.2,z,.72,8.4,.85,M.ivory);
   cylinder(side*17.9,8.55,z,.55,.55,.34,M.gold,scene,20);
   box(side*17.9,8.85,z,1.3,.24,1.3,M.turquoise);
  }
  // Repeated arch profiles and painted spandrels.
  for(let z=10;z<=40;z+=10){
   const archPiece=mesh(new THREE.TorusGeometry(2.2,.16,12,40,Math.PI),M.ivory,side*17.9,7.2,z);
   archPiece.rotation.y=Math.PI/2;
   archPiece.rotation.z=Math.PI;
   archPiece.scale.y=1.3;
   box(side*17.9,4.0,z,.42,.18,4.6,M.gold);
  }
 }
 // Monumental entrance iwan on the south side, facing the bazaar.
 for(const x of [-7.3,7.3]){
  box(x,6.7,5.2,1.8,13.4,1.5,M.ivory);
  box(x,6.8,4.35,2.0,12.9,.2,M.turquoise);
  box(x,13.4,5.0,2.4,.38,1.8,M.gold);
 }
 const iwan=mesh(new THREE.TorusGeometry(5.3,.34,18,72,Math.PI),M.turquoise,0,10.7,4.25);
 iwan.rotation.z=Math.PI;iwan.scale.y=1.65;
 const iwanTrim=mesh(new THREE.TorusGeometry(4.85,.1,12,72,Math.PI),M.gold,0,10.55,4.0);
 iwanTrim.rotation.z=Math.PI;iwanTrim.scale.y=1.66;
 box(0,13.7,5.0,13.8,.5,2.0,M.ivory);
 // Blue-and-gold tiled panels and pointed motifs on the courtyard facade.
 for(const side of [-1,1]){
  for(let y=2.1;y<=8.2;y+=2.05){
   box(side*10.1,y,42.0,5.0,.11,.14,M.turquoise);
   box(side*10.1,y+.18,41.91,4.9,.045,.12,M.gold);
  }
  for(const z of [14,25,36]){
   box(side*14.1,4.4,z,.15,6.6,3.3,M.turquoise);
   box(side*14.0,7.85,z,.18,.18,3.5,M.gold);
  }
 }
 // A marble-edged reflecting pool with a fountain and a few clipped garden beds.
 box(0,.14,25,13,.28,7,M.gold);
 box(0,.29,25,12.5,.12,6.5,M.turquoise);
 const water=mesh(new THREE.PlaneGeometry(12.1,6.1),mat(0x4aa6a8,.14,.25,{transparent:true,opacity:.88}),0,.37,25);
 water.rotation.x=-Math.PI/2;
 cylinder(0,.75,25,.55,.75,.72,M.ivory,scene,32);
 cylinder(0,1.18,25,.9,.9,.18,M.gold,scene,32);
 for(const [x,z] of [[-14,12],[14,12],[-14,38],[14,38]]){
  box(x,.14,z,5,.28,3,M.gold);
  box(x,.3,z,4.7,.12,2.7,M.leaf);
  cypress(x,z);
 }
 // Lanterns, carved-looking cornices and finials establish scale at courtyard level.
 for(const [x,z] of [[-18,8],[18,8],[-18,43],[18,43]]){
  cylinder(x,2.8,z,.065,.065,2.6,M.wood);
  cylinder(x,4.2,z,.32,.38,.5,M.gold);
  const lamp=new THREE.PointLight(0xffc57f,1.4,9);lamp.position.set(x,4.1,z);scene.add(lamp);
 }
 scene.updateMatrixWorld(true);
}
async function loadPalace(){
 try{
  const gltf=await loader.loadAsync('/assets/iranian-palace.glb');
  const root=gltf.scene;fitAsset(root,17,0,0,25);state.palace=root;
  console.info('CC0 palace model loaded',gltf.asset?.version||'glTF');return root;
 }catch(error){
  console.error('Palace asset fetch failed; continuing with local fallback.',error);
  createPalaceFallback();return null;
 }
}
async function loadCarpet(){
 if(state.carpetLoading||state.carpetLoaded)return;
 state.carpetLoading=true;
 try{
  const result=await loader.loadAsync('/assets/persian-malayer-carpet.glb');
  const root=result.scene;root.scale.setScalar(3.25);root.position.set(-8,.07,18);
  root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});scene.add(root);carpet=root;
 }catch(e){console.warn('Persian carpet asset unavailable; using patterned rug.',e);carpet=makeFallbackRug();}
 state.carpetLoading=false;state.carpetLoaded=true;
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
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),scale=1.76/Math.max(.01,bounds.getSize(new THREE.Vector3()).y);
  model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;model.rotation.y=Math.PI;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const group=new THREE.Group();group.add(model);
  if(gltf.animations?.length){
   const clips=gltf.animations,pick=rx=>clips.find(c=>rx.test(c.name));
   const idle=pick(/idle|stand/i)||clips[0],walk=pick(/walk|move/i)||idle,run=pick(/run|sprint/i)||walk;
   state.mixer=new THREE.AnimationMixer(model);
   state.actions={Idle_Loop:state.mixer.clipAction(idle),Walk_Loop:state.mixer.clipAction(walk),Sprint_Loop:state.mixer.clipAction(run)};
   playAnimation('Idle_Loop');
  }
  return {group,model,source:gltf};
 }catch(e){console.warn('Character asset unavailable; fallback rig enabled.',e);const f=fallbackCharacter();state.fallbackLimbs=f.limbs;return {group:f.group,model:null,source:null};}
}
function playAnimation(name){
 if(!state.mixer)return;const next=state.actions[name];if(!next)return;
 for(const a of new Set(Object.values(state.actions))){if(a===next)a.reset().fadeIn(.18).play();else if(a.isRunning())a.fadeOut(.16);}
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
 car.userData.wheels=wheels;car.userData.steering=steering;car.position.set(0,0,-29);scene.add(car);return car;
}
function addKey(){
 const group=new THREE.Group();group.position.set(-8,.65,18);
 const ring=mesh(new THREE.TorusGeometry(.19,.05,10,28),M.gold,0,0,0,group);ring.rotation.x=Math.PI/2;
 const shaft=mesh(new THREE.CylinderGeometry(.045,.045,.54,12),M.gold,.31,0,0,group);shaft.rotation.z=Math.PI/2;
 for(let i=0;i<2;i++)mesh(new THREE.BoxGeometry(.12,.14,.07),M.gold,.45+i*.12,-.16,0,group);
 const glow=new THREE.PointLight(0xf5c777,1.6,4);glow.position.set(0,.4,0);group.add(glow);scene.add(group);
 interactables.push({type:'key',object:group,position:new THREE.Vector3(-8,0,18),range:2.4});
}
function canOccupy(x,z,r=.38){
 if(x < -28+r || x > 28-r || z < -84+r || z > 51-r)return false;
 if(state.phase==='walk' && car && Math.hypot(x-car.position.x,z-car.position.z)<r+1.6)return false;
 if(Math.hypot(x,z-25)<r+4.2)return false;
 for(const o of obstacles){const cx=Math.max(o.x-o.hx,Math.min(x,o.x+o.hx)),cz=Math.max(o.z-o.hz,Math.min(z,o.z+o.hz));if((x-cx)**2+(z-cz)**2<r*r)return false;}
 return true;
}
function nearest(){
 const p=state.phase==='walk'?state.pos:car.position;let best=null,dist=100;
 for(const it of interactables){if(it.type==='key'&&state.hasKey)continue;const d=Math.hypot(p.x-it.position.x,p.z-it.position.z);if(d<it.range&&d<dist){best=it;dist=d;}}
 if(state.phase==='walk'&&Math.hypot(p.x-car.position.x,p.z-car.position.z)<3.2&&!state.atCar)best={type:'car',position:car.position,range:3.2};
 if(state.phase==='drive'&&Math.abs(state.carVelocity)<.55){const d=Math.hypot(p.x-car.position.x,p.z-car.position.z);if(d<4)best={type:'leaveCar',position:car.position,range:4};}
 if(state.phase==='drive'&&car.position.z<-77&&Math.abs(car.position.x)<12)best={type:'exit',position:new THREE.Vector3(0,0,-77),range:10};
 return best;
}
function initAudio(){
 try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=new AC();state.audio=ctx;const master=ctx.createGain();master.gain.value=.28;master.connect(ctx.destination);state.master=master;
 const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();osc.type='sawtooth';osc.frequency.value=55;filter.type='lowpass';filter.frequency.value=125;gain.gain.value=.018;osc.connect(filter);filter.connect(gain);gain.connect(master);osc.start();state.engineOsc=osc;state.engineGain=gain;
 }catch(e){console.warn('Audio disabled',e);}
}
function sound(kind){if(!state.audio)return;const c=state.audio;if(c.state==='suspended')c.resume();const cfg={key:[880,.18,'sine'],click:[500,.07,'triangle'],step:[90,.06,'triangle'],engine:[90,.45,'sawtooth'],success:[720,.55,'sine']};const a=cfg[kind];if(!a)return;const o=c.createOscillator(),g=c.createGain(),n=c.currentTime;o.type=a[2];o.frequency.setValueAtTime(a[0],n);if(kind==='key')o.frequency.exponentialRampToValueAtTime(1350,n+.16);g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(.14,n+.018);g.gain.exponentialRampToValueAtTime(.0001,n+a[1]);o.connect(g);g.connect(state.master);o.start(n);o.stop(n+a[1]+.03);}
function setAnimation(name){if(!state.mixer||!state.actions[name])return;const next=state.actions[name];for(const a of new Set(Object.values(state.actions))){if(a===next)a.reset().fadeIn(.18).play();else if(a.isRunning())a.fadeOut(.16);}state.animName=name;}
function interact(){
 if(!state.started)return;const t=state.prompt;if(!t){toast('چیزی برای تعامل نزدیکت نیست.');return;}sound('click');
 if(t.type==='key'){state.hasKey=true;t.object.visible=false;mission('فصل ۱ · حیاط عمارت','کلید را پیدا کردی؛ به پراید نقره‌ای در کوچه برس و سوار شو.');sound('key');toast('کلید پراید را برداشتی.');}
 if(t.type==='car'){if(!state.hasKey){toast('اول باید کلید پراید را کنار فرش پیدا کنی.');return;}state.phase='drive';state.atCar=true;mission('فصل ۱ · رانندگی','با W گاز بده و از دروازه‌ی انتهای بازار خارج شو. برای پیاده شدن E را بزن.');playerRig.group.visible=false;$('mode-label').textContent='داخل پراید · رانندگی';toast('موتور روشن شد؛ با W حرکت کن و از کوچه خارج شو.');sound('engine');}
 if(t.type==='leaveCar'){const exitPos=new THREE.Vector3(car.position.x+2.5,0,car.position.z);if(canOccupy(exitPos.x,exitPos.z,.42)){state.phase='walk';state.pos.copy(exitPos);playerRig.group.position.copy(exitPos);playerRig.group.visible=true;$('mode-label').textContent='پیاده';toast('از پراید پیاده شدی.');}else toast('کنار ماشین جای امنی برای پیاده شدن نیست.');}
 if(t.type==='exit')finish();
}
function finish(){state.started=false;if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();$('hud').classList.add('hidden');$('mobile-controls').classList.add('hidden');$('end-screen').classList.remove('hidden');sound('success');}
function requestMouseLock(){
 if(matchMedia('(pointer:coarse)').matches||!renderer.domElement.requestPointerLock)return;
 try{const p=renderer.domElement.requestPointerLock();if(p&&typeof p.catch==='function')p.catch(()=>toast('قفل موس فعال نشد؛ حرکت موس را در پنجره بازی امتحان کن.'));}catch(e){console.warn('Pointer lock unavailable',e);}
}
function startGame(){
 if(!state.ready)return;initAudio();state.started=true;state.phase='walk';$('boot-screen').classList.add('hidden');$('menu-screen').classList.add('hidden');$('hud').classList.remove('hidden');if(innerWidth<760)$('mobile-controls').classList.remove('hidden');
 mission('فصل ۱ · حیاط عمارت','کلید پراید را روی فرش ایرانی کنار حوض پیدا کن.');toast('موس را حرکت بده تا دوربین بچرخد؛ برای آزادکردن موس Esc را بزن.');loadCarpet();clock.start();requestMouseLock();
}
function restart(){
 state.pos.set(0,0,37);playerRig.group.position.copy(state.pos);playerRig.group.visible=true;car.position.set(0,0,-29);car.rotation.y=0;state.carVelocity=0;state.phase='walk';state.hasKey=false;state.atCar=false;state.ending=false;state.yaw=0;state.pitch=.20;interactables[0].object.visible=true;
 $('mode-label').textContent='پیاده';$('end-screen').classList.add('hidden');$('hud').classList.remove('hidden');mission('فصل ۱ · حیاط عمارت','کلید پراید را روی فرش ایرانی کنار حوض پیدا کن.');state.started=true;clock.start();requestMouseLock();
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
 if(car.position.z<-77&&Math.abs(car.position.x)<12)finish();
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
 window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();state.keys.add(k);
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();
  if(k==='e'||k==='f')interact();if(k==='shift')state.sprint=true;
 });
 window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();state.keys.delete(k);if(k==='shift')state.sprint=false;});
 // Pointer Lock makes physical mouse movement rotate the camera without holding any button.
 renderer.domElement.addEventListener('click',()=>{
  if(state.started&&!matchMedia('(pointer:coarse)').matches&&document.pointerLockElement!==renderer.domElement)requestMouseLock();
 });
 document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===renderer.domElement;document.body.classList.toggle('pointer-locked',locked);
  if(state.started&&!locked&&!matchMedia('(pointer:coarse)').matches)toast('موس آزاد شد؛ برای ادامهٔ چرخش، یک بار داخل صحنه کلیک کن.');
 });
 let lastMouseX=null,lastMouseY=null;
 document.addEventListener('mousemove',e=>{
  if(!state.started||matchMedia('(pointer:coarse)').matches)return;
  let dx=0,dy=0;
  if(document.pointerLockElement===renderer.domElement){dx=e.movementX||0;dy=e.movementY||0;lastMouseX=lastMouseY=null;}
  else{if(lastMouseX!==null){dx=e.clientX-lastMouseX;dy=e.clientY-lastMouseY;}lastMouseX=e.clientX;lastMouseY=e.clientY;}
  state.yaw-=dx*.0028;state.pitch=THREE.MathUtils.clamp(state.pitch+dy*.0019,-.22,.78);
 });
 const stick=$('joystick'),knob=$('joystick-knob');let id=null;
 function moveStick(e){
  const r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,k=Math.min(1,43/(Math.hypot(dx,dy)||1));
  state.joyX=dx*k/43;state.joyY=dy*k/43;knob.style.transform='translate('+state.joyX*35+'px,'+state.joyY*35+'px)';
 }
 stick.addEventListener('pointerdown',e=>{id=e.pointerId;stick.setPointerCapture(id);moveStick(e);});
 stick.addEventListener('pointermove',e=>{if(e.pointerId===id)moveStick(e);});
 const release=()=>{id=null;state.joyX=state.joyY=0;knob.style.transform='translate(0,0)';};
 stick.addEventListener('pointerup',release);stick.addEventListener('pointercancel',release);
 let lookId=null,lookX=0,lookY=0;const look=$('look-zone');
 look.addEventListener('pointerdown',e=>{lookId=e.pointerId;look.setPointerCapture(lookId);lookX=e.clientX;lookY=e.clientY;});
 look.addEventListener('pointermove',e=>{
  if(e.pointerId===lookId){state.yaw-=(e.clientX-lookX)*.008;state.pitch=THREE.MathUtils.clamp(state.pitch+(e.clientY-lookY)*.004,-.22,.78);lookX=e.clientX;lookY=e.clientY;}
 });
 look.addEventListener('pointerup',()=>lookId=null);look.addEventListener('pointercancel',()=>lookId=null);
 $('action-button').addEventListener('pointerdown',e=>{e.preventDefault();interact();});
 const sprint=$('sprint-button');sprint.addEventListener('pointerdown',e=>{e.preventDefault();state.sprint=true;});
 for(const ev of ['pointerup','pointerleave','pointercancel'])sprint.addEventListener(ev,()=>state.sprint=false);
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
  progress(22,'بارگذاری مدل کامل کاخ و حیاط...');
  await loadPalace();
  progress(44,'ساخت بازار و مسیر خروج...');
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
  $('start-button').disabled=false;$('asset-note').textContent='کاخ سه‌بعدی، حیاط، بازار و شخصیت آماده‌اند. WASD حرکت · موس نگاه · E تعامل.';
  await new Promise(r=>setTimeout(r,250));$('boot-screen').classList.add('hidden');$('menu-screen').classList.remove('hidden');
 }catch(e){console.error(e);fatal('موتور بازی آماده نشد: '+(e?.message||String(e)));}
}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));if(innerWidth>=760)$('mobile-controls').classList.add('hidden');});
boot();
