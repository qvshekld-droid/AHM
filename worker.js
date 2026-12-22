const PAGE = String.raw`<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#090e18"><title>فرار از مهدی | بازی سه‌بعدی</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700;800;900&display=swap');
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#080d16;color:#fff;font-family:Vazirmatn,Tahoma,sans-serif;touch-action:none}canvas{display:block}
#game{position:fixed;inset:0}#shade{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 35%,rgba(2,5,12,.55) 100%)}
#top{position:fixed;top:14px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;pointer-events:none}
.brand{font-weight:900;font-size:clamp(17px,3vw,26px);letter-spacing:-.7px;text-shadow:0 3px 20px #000}.brand span{color:#ffb84d}
.pill{background:#0b1424c9;border:1px solid #ffffff20;border-radius:14px;padding:8px 13px;backdrop-filter:blur(12px);font-size:12px;color:#dce7f8}
#stats{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
#objective{position:fixed;top:76px;right:14px;max-width:min(330px,calc(100vw - 28px));background:#0b1424d9;border:1px solid #ffffff20;border-radius:15px;padding:11px 15px;backdrop-filter:blur(12px);font-size:13px;line-height:1.9}
#toast{position:fixed;top:22%;left:50%;transform:translate(-50%,-10px);opacity:0;transition:.25s;background:#101d31ed;border:1px solid #ffffff25;border-radius:14px;padding:12px 20px;font-weight:700;pointer-events:none;text-align:center;max-width:90%;z-index:5}
#toast.show{opacity:1;transform:translate(-50%,0)}
#overlay{position:fixed;inset:0;display:grid;place-items:center;background:linear-gradient(135deg,#070c16eF,#111d2beF);z-index:10;padding:20px}
.panel{width:min(520px,100%);border:1px solid #ffffff20;border-radius:26px;padding:clamp(22px,5vw,38px);background:linear-gradient(145deg,#17263b,#0d1626);box-shadow:0 30px 100px #0009;text-align:center}
.logo{width:78px;height:78px;border-radius:23px;margin:0 auto 15px;display:grid;place-items:center;font-size:38px;background:linear-gradient(145deg,#ffbd59,#e96b36);box-shadow:0 12px 35px #f28a3440}
h1{font-size:clamp(28px,6vw,42px);margin:0 0 8px;font-weight:900}h1 em{font-style:normal;color:#ffb84d}
.sub{color:#aebbd0;line-height:2;font-size:14px;margin:0 auto 22px;max-width:390px}
.primary{border:0;border-radius:14px;padding:14px 28px;background:linear-gradient(100deg,#ffbd59,#f0783c);color:#1b1720;font:900 16px Vazirmatn;cursor:pointer;box-shadow:0 10px 28px #ed8a3c35}
.help{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:18px}.help span{font-size:11px;color:#c1cee0;background:#ffffff0b;border:1px solid #ffffff12;padding:7px 10px;border-radius:9px}
#touch{position:fixed;bottom:18px;left:14px;right:14px;display:none;justify-content:space-between;align-items:flex-end;pointer-events:none}
.pad{display:grid;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(2,44px);gap:5px;pointer-events:auto}
.pad button,.action{border:1px solid #ffffff30;background:#0b1424bb;color:#fff;border-radius:12px;font:700 17px Vazirmatn;backdrop-filter:blur(8px);touch-action:none}
.pad button:active,.action:active{background:#e98a45}
#actions{display:flex;gap:8px;pointer-events:auto}.action{padding:12px 14px;font-size:12px}
#cross{position:fixed;left:50%;top:50%;width:7px;height:7px;border:1px solid #ffffffaa;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none}
#progress{height:5px;background:#ffffff18;border-radius:5px;margin-top:7px;overflow:hidden}#bar{height:100%;width:0;background:#ffb84d;transition:width .2s}
@media(max-width:700px){#touch{display:flex}#objective{top:72px;font-size:11px;max-width:230px}#stats .pill{font-size:10px;padding:6px 9px}.brand{font-size:17px}}
</style>
</head>
<body>
<div id="game"></div><div id="shade"></div>
<div id="top"><div class="brand">🎮 <span>فرار از مهدی</span></div><div id="stats"><div class="pill" id="timer">⏱ ۰۰:۰۰</div><div class="pill" id="score">⭐ ۰ امتیاز</div></div></div>
<div id="objective">🎯 مأموریت: بخاری را روشن کن، کلید را پیدا کن و از خانه خارج شو.<div id="progress"><div id="bar"></div></div></div>
<div id="toast"></div><div id="cross"></div>
<div id="touch"><div class="pad"><span></span><button data-move="forward">▲</button><span></span><button data-move="left">◀</button><button data-move="back">▼</button><button data-move="right">▶</button></div><div id="actions"><button class="action" id="mobileUse">تعامل</button><button class="action" id="mobileRun">دویدن</button></div></div>
<div id="overlay"><div class="panel"><div class="logo">🏃</div><h1>فرار از <em>مهدی</em></h1><p class="sub">یه شب سرد و یه خونه عجیب! بخاری رو روشن کن، کلید خروج رو پیدا کن و قبل از اینکه مهدی گیرت بندازه از خونه فرار کن.</p><button class="primary" id="start">شروع بازی</button><div class="help"><span>⌨️ حرکت: WASD</span><span>🖱️ نگاه: موس</span><span>⚡ تعامل: E</span><span>📱 موبایل: دکمه‌های لمسی</span></div></div></div>
<script type="module">
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
const $=id=>document.getElementById(id);
let scene,camera,renderer,player,enemy,heater,keyObj,door,clock,started=false,heaterOn=false,hasKey=false,won=false,lost=false,score=0,elapsed=0,toastTimer=0,lookYaw=0,lookPitch=0,run=false;
const keys={},touchMove={forward:false,back:false,left:false,right:false};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mat=(color,roughness=.85)=>new THREE.MeshStandardMaterial({color,roughness});
function proceduralTexture(kind){const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');if(kind==='wall'){g.fillStyle='#24475a';g.fillRect(0,0,512,512);for(let y=0;y<512;y+=32)for(let x=0;x<512;x+=32){g.fillStyle=((x+y)/32)%2?'#2b5364':'#315c6b';g.fillRect(x+2,y+2,28,28);g.strokeStyle='#66818a';g.strokeRect(x+5,y+5,22,22);g.fillStyle='#b9a47b';g.beginPath();g.arc(x+16,y+16,3,0,Math.PI*2);g.fill()}}else if(kind==='floor'){g.fillStyle='#70472f';g.fillRect(0,0,512,512);for(let y=0;y<512;y+=42){g.fillStyle=y%84?'#8a5939':'#795034';g.fillRect(0,y,512,39);g.strokeStyle='#432b20';g.strokeRect(0,y,512,39);for(let x=(y%84?0:80);x<512;x+=160)g.strokeRect(x,y,1,39)}}else{g.fillStyle='#263a56';g.fillRect(0,0,512,512);g.fillStyle='#a13d50';g.fillRect(24,24,464,464);g.strokeStyle='#e2c58b';g.lineWidth=9;g.strokeRect(38,38,436,436);g.lineWidth=3;g.strokeRect(58,58,396,396);for(let y=78;y<450;y+=34)for(let x=78;x<450;x+=34){g.save();g.translate(x,y);g.rotate(Math.PI/4);g.fillStyle=(x+y)%3?'#e7d6a5':'#234b68';g.fillRect(-8,-8,16,16);g.strokeStyle='#f0d7a2';g.strokeRect(-12,-12,24,24);g.restore()}}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return t}
const wallTex=proceduralTexture('wall'),floorTex=proceduralTexture('floor'),rugTex=proceduralTexture('rug');
const audio={ctx:null,master:null,ambient:null,lastStep:0};
function sound(type){if(!audio.ctx)return;const c=audio.ctx,now=c.currentTime,osc=c.createOscillator(),gain=c.createGain();osc.connect(gain);gain.connect(audio.master);const settings={key:[880,.16,'sine'],heater:[95,.45,'triangle'],door:[145,.28,'sawtooth'],step:[72,.07,'triangle']};const [hz,dur,wave]=settings[type]||settings.step;osc.type=wave;osc.frequency.setValueAtTime(hz,now);if(type==='key')osc.frequency.exponentialRampToValueAtTime(1320,now+dur);if(type==='door')osc.frequency.exponentialRampToValueAtTime(55,now+dur);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(type==='step'?.11:.18,now+.015);gain.gain.exponentialRampToValueAtTime(.0001,now+dur);osc.start(now);osc.stop(now+dur+.03)}
function startAudio(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;if(!audio.ctx){audio.ctx=new AC();audio.master=audio.ctx.createGain();audio.master.gain.value=.42;audio.master.connect(audio.ctx.destination);const buffer=audio.ctx.createBuffer(1,audio.ctx.sampleRate*2,audio.ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.12;const noise=audio.ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;const filter=audio.ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=280;const hum=audio.ctx.createGain();hum.gain.value=.10;noise.connect(filter);filter.connect(hum);hum.connect(audio.master);noise.start();audio.ambient=hum}audio.ctx.resume()}
const wallMat=new THREE.MeshStandardMaterial({map:wallTex,roughness:.96}),floorMat=new THREE.MeshStandardMaterial({map:floorTex,roughness:.82}),wood=mat(0x70472e),dark=mat(0x1b2532),cream=mat(0xc9b99b),red=mat(0x9e4935),blue=mat(0x466b8b);
function box(w,h,d,m,x,y,z){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o}
function sphere(r,m,x,y,z){const o=new THREE.Mesh(new THREE.SphereGeometry(r,20,16),m);o.position.set(x,y,z);o.castShadow=true;scene.add(o);return o}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2100)}
function makeRoom(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0x101a29);scene.fog=new THREE.Fog(0x101a29,10,26);
 camera=new THREE.PerspectiveCamera(73,innerWidth/innerHeight,.1,80);camera.position.set(0,1.65,5.6);
 renderer=new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;$('game').appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xaec9ed,0x453222,1.15));const lamp=new THREE.PointLight(0xffd5a0,30,17);lamp.position.set(0,3.4,0);lamp.castShadow=true;scene.add(lamp);
 const cold=new THREE.PointLight(0x6a9bcf,12,10);cold.position.set(-5,2,-4);scene.add(cold);
 box(16,.3,16,floorMat,0,-.18,0);const rug=new THREE.Mesh(new THREE.PlaneGeometry(8,6),new THREE.MeshStandardMaterial({map:rugTex,roughness:1}));rug.rotation.x=-Math.PI/2;rug.position.set(0,.012,1);rug.receiveShadow=true;scene.add(rug);box(16,5,.3,wallMat,0,2.4,-8);box(16,5,.3,wallMat,0,2.4,8);box(.3,5,16,wallMat,-8,2.4,0);box(.3,5,16,wallMat,8,2.4,0);
 // ceiling beams and rug
 box(16,.25,16,mat(0x202c3b),0,5,0);
 box(5,.06,4,mat(0x7d4a36),0,.02,0);
 for(let i=-6;i<=6;i+=2){box(.045,4.4,.045,wood,i,2.35,-7.78);box(.045,4.4,.045,wood,i,2.35,7.78)}
 // windows, snowy blue glow
 box(2.4,1.8,.12,mat(0x243f5c),-4.8,2.8,-7.78);box(2.2,1.6,.04,mat(0x7299b5),-4.8,2.8,-7.68);
 box(.08,1.8,.1,cream,-4.8,2.8,-7.58);box(2.4,.08,.1,cream,-4.8,2.8,-7.58);
 // detailed cabinet and living-room props
 box(3.2,.35,1.4,wood,-4.8,.55,-2.8);for(let x of [-5.8,-4.8,-3.8]){box(.82,.78,.08,dark,x,.98,-2.04);sphere(.045,mat(0xd7b16b),x+.28,1.02,-1.98)}const shade=new THREE.Mesh(new THREE.CylinderGeometry(.28,.42,.48,20),cream);shade.position.set(-6.1,2,-2.8);scene.add(shade);const lampBulb=new THREE.PointLight(0xffd49a,9,7);lampBulb.position.set(-6.1,1.75,-2.8);scene.add(lampBulb);const pot=new THREE.Mesh(new THREE.CylinderGeometry(.22,.16,.32,16),mat(0x2d8190));pot.position.set(-3.65,1.1,-2.8);scene.add(pot);for(let i=0;i<7;i++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.12,.75,8),mat(0x7d9d55));leaf.position.set(-3.65+Math.sin(i)*.22,1.58+Math.cos(i)*.12,-2.8+Math.cos(i)*.2);leaf.rotation.z=Math.sin(i)*.65;scene.add(leaf)}box(3.4,.35,1.55,red,-4.8,.9,-2.8);
 for(let x of [-6,-3.6])for(let z of [-3.35,-2.25])box(.16,.55,.16,wood,x,.27,z);
 box(1.7,.45,.8,blue,4.7,.48,-4.5);box(1.8,.45,.9,blue,4.7,.95,-4.5);
 box(1.5,.9,.5,wood,4.7,1.55,-4.5);
 box(1.2,.12,1,wood,4.6,.8,3.8);for(let x of [4.1,5.1])for(let z of [3.4,4.2])box(.1,.8,.1,wood,x,.4,z);
 // heater
 heater=new THREE.Group();heater.position.set(-5.4,0,2.8);scene.add(heater);
 const hbase=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.3,.7),mat(0x59616a));hbase.position.y=.68;hbase.castShadow=true;heater.add(hbase);
 const grill=new THREE.Mesh(new THREE.BoxGeometry(.78,.68,.08));grill.position.set(0,.68,.38);grill.material=mat(0x20252c);heater.add(grill);
 for(let i=-2;i<=2;i++){const sl=new THREE.Mesh(new THREE.BoxGeometry(.08,.58,.04),mat(0x89939b));sl.position.set(i*.14,.68,.44);heater.add(sl)}
 sphere(.13,mat(0x777777),.0,.22,.38).position.set(-5.4,.22,3.18);
 // exit door on far wall, door opening visual
 door=new THREE.Group();door.position.set(0,0,-7.78);scene.add(door);
 const panel=new THREE.Mesh(new THREE.BoxGeometry(2.2,3.8,.16,wood));panel.position.set(0,1.9,0);panel.castShadow=true;door.add(panel);
 const knob=sphere(.07,mat(0xf0bf68),.78,1.65,.13);door.add(knob);
 // key
 keyObj=new THREE.Group();keyObj.position.set(4.2,.8,2.4);scene.add(keyObj);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.19,.055,10,20),mat(0xffd05c));keyObj.add(ring);
 const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.58,10),mat(0xffd05c));shaft.rotation.z=Math.PI/2;shaft.position.x=.34;keyObj.add(shaft);
 const tooth=new THREE.Mesh(new THREE.BoxGeometry(.13,.16,.08),mat(0xffd05c));tooth.position.set(.53,-.18,0);keyObj.add(tooth);
 // NPC, stylized comedic pursuer
 enemy=new THREE.Group();scene.add(enemy);enemy.position.set(0,0,-4.7);
 const coat=new THREE.Mesh(new THREE.CylinderGeometry(.42,.55,1.45,12),mat(0x273f59));coat.position.y=.92;coat.castShadow=true;enemy.add(coat);
 const head=sphere(.34,mat(0xd9aa82),0,1.92,0);enemy.add(head);
 const hair=new THREE.Mesh(new THREE.SphereGeometry(.35,16,10,0,Math.PI*2,0,Math.PI*.48),mat(0x30251e));hair.position.y=2.1;enemy.add(hair);
 const nose=sphere(.09,mat(0xb77b5d),0,1.9,.31);enemy.add(nose);
 const scarf=new THREE.Mesh(new THREE.BoxGeometry(.78,.18,.16),mat(0xd59a43));scarf.position.set(0,1.48,.05);enemy.add(scarf);
 for(let x of [-.22,.22]){const eye=sphere(.045,mat(0x171717),x,1.98,.29);enemy.add(eye)}
 for(let x of [-.23,.23]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.12,.13,.55,8),dark);leg.position.set(x,.28,0);enemy.add(leg)}
 // decor lights
 for(let x of [-6,6]){const p=new THREE.PointLight(0xffa65e,3,5);p.position.set(x,2.4,0);scene.add(p)}
}
function updateCamera(){camera.position.set(player.position.x,1.62,player.position.z);camera.rotation.order='YXZ';camera.rotation.y=lookYaw;camera.rotation.x=lookPitch}
function near(a,b,dist){return a.position.distanceTo(b.position)<dist}
function interact(){
 if(!started||won||lost)return;
 const p=new THREE.Vector3(player.position.x,0,player.position.z);
 const hp=new THREE.Vector3(-5.4,0,2.8);
 if(p.distanceTo(hp)<2.1&&!heaterOn){heaterOn=true;sound('heater');score+=100;toast('🔥 بخاری روشن شد! مهدی متوجه شد... فرار کن!');const fire=new THREE.PointLight(0xff6a24,20,8);fire.position.set(-5.4,1,3.4);scene.add(fire);heater.userData.fire=fire;return}
 if(!hasKey&&p.distanceTo(new THREE.Vector3(4.2,0,2.4))<1.6){sound('key');hasKey=true;keyObj.visible=false;score+=250;toast('🗝️ کلید رو پیدا کردی! حالا برو سمت در خروج.');return}
 if(hasKey&&p.distanceTo(new THREE.Vector3(0,0,-7.2))<2){sound('door');won=true;score+=500;finish(true);return}
 toast(heaterOn?'کلید رو پیدا کن و به در برس!':'به بخاری نزدیک شو و E بزن.');
}
function finish(success){started=false;$('overlay').style.display='grid';$('overlay').querySelector('h1').innerHTML=success?'🎉 <em>فرار کردی!</em>':'😅 <em>مهدی رسید!</em>';$('overlay').querySelector('.sub').textContent=success?'آفرین! از خونه فرار کردی. امتیاز نهایی: '+score:'این بار مهدی گرفتت! دوباره تلاش کن و مسیرت رو بهتر انتخاب کن.';$('start').textContent='بازی دوباره';if(document.pointerLockElement)document.exitPointerLock()}
function start(){
 startAudio();$('overlay').style.display='none';if(!scene)makeRoom();player=new THREE.Group();player.position.set(0,0,5.7);scene.add(player);enemy.position.set(0,0,-4.7);enemy.rotation.set(0,Math.PI,0);keyObj.visible=true;keyObj.position.set(4.2,.8,2.4);heaterOn=false;hasKey=false;won=false;lost=false;score=0;elapsed=0;started=true;lookYaw=0;lookPitch=0;clock=new THREE.Clock();$('score').textContent='⭐ ۰ امتیاز';$('objective').innerHTML='🎯 مأموریت: بخاری را روشن کن، کلید را پیدا کن و از خانه خارج شو.<div id="progress"><div id="bar"></div></div>';toast('اول بخاری رو روشن کن؛ بعد دنبال کلید بگرد!');animate();if(innerWidth>700)renderer.domElement.requestPointerLock?.()
}
function animate(){
 if(!started)return;requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);elapsed+=dt;
 const forward=keys.KeyW||keys.ArrowUp||touchMove.forward,back=keys.KeyS||keys.ArrowDown||touchMove.back,left=keys.KeyA||keys.ArrowLeft||touchMove.left,right=keys.KeyD||keys.ArrowRight||touchMove.right;
 let dx=(right?1:0)-(left?1:0),dz=(back?1:0)-(forward?1:0);const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
 const moving=!!(dx||dz);if(moving&&elapsed-audio.lastStep>(run||keys.ShiftLeft?.28:.48)){sound('step');audio.lastStep=elapsed}
 const speed=(run||keys.ShiftLeft?5.4:3.25)*dt;const sin=Math.sin(lookYaw),cos=Math.cos(lookYaw);
 const mx=(dx*cos+dz*sin)*speed,mz=(-dx*sin+dz*cos)*speed;
 player.position.x=clamp(player.position.x+mx,-7.1,7.1);player.position.z=clamp(player.position.z+mz,-7.1,7.1);
 updateCamera();
 if(heaterOn&&!won&&!lost){const target=new THREE.Vector3(player.position.x-enemy.position.x,0,player.position.z-enemy.position.z);const d=target.length();if(d>.01){target.normalize();enemy.position.addScaledVector(target,dt*(d>3?1.85:2.25));enemy.rotation.y=Math.atan2(target.x,target.z)}if(d<1.15){lost=true;finish(false)}}
 keyObj.rotation.y+=dt*1.6;keyObj.position.y=.8+Math.sin(elapsed*2.7)*.12;
 if(heaterOn&&heater.userData.fire)heater.userData.fire.intensity=18+Math.sin(elapsed*9)*4;
 $('timer').textContent='⏱ '+String(Math.floor(elapsed/60)).padStart(2,'0')+':'+String(Math.floor(elapsed%60)).padStart(2,'0');$('score').textContent='⭐ '+score+' امتیاز';
 const bar=$('bar');if(bar)bar.style.width=heaterOn?(hasKey?'100%':'55%'):'15%';
 renderer.render(scene,camera);
}
document.addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE'||e.code==='KeyF')interact();if(e.code==='Space')run=true});
document.addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='Space')run=false});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement&&started){lookYaw-=e.movementX*.0022;lookPitch=clamp(lookPitch-e.movementY*.0018,-.7,.7)}});
renderer?.domElement?.addEventListener('click',()=>{if(started&&innerWidth>700&&!document.pointerLockElement)renderer.domElement.requestPointerLock?.()});
document.querySelectorAll('[data-move]').forEach(b=>{const k=b.dataset.move;const on=e=>{e.preventDefault();touchMove[k]=true};const off=e=>{e.preventDefault();touchMove[k]=false};b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off)});
$('mobileUse').addEventListener('click',interact);$('mobileRun').addEventListener('pointerdown',()=>run=true);$('mobileRun').addEventListener('pointerup',()=>run=false);$('mobileRun').addEventListener('pointerleave',()=>run=false);
$('start').addEventListener('click',start);
addEventListener('resize',()=>{if(camera&&renderer){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}});
</script></body></html>`;
export default { async fetch(request) { const url=new URL(request.url); if(url.pathname==='/health') return new Response('OK'); return new Response(PAGE,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}}); } };