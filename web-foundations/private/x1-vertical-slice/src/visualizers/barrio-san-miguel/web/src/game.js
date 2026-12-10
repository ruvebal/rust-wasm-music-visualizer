import * as THREE from 'three';
import {crearControlador} from './car-controller.js';
import {crearBlast} from './blast.js';
import {crearVoces} from './voces.js';
import {bindGameKeyboard} from './controls.js';
import {crearRig,calcularAnclajes,easeInOut} from './camera-rig.js';
import {dentroPoligono,colision,velocidad,orientacion,animacionVelocidad,mover,crearAnimador,deltaSeguro,WALK_SPEED} from './player-controller.js';
import {secuenciaInicial,eventoSecuencia,avanzarSecuencia,vistaSecuencia} from './car-sequence.js';
import {cargarBarrio,indiceObstaculos,liberarEscena} from './game-world.js';
import {createNPCs} from './npc-runtime.js';
import {vehicleInitial,vehicleStep} from './vehicle.js';
import {keyInitial,turnKey} from './key-state.js';
import {createRadio} from './radio.js';
import {loadAudioFeatures,silence,bounded} from './wasm-audio.js';
import {createVisualizer} from './visualizer.js';

const element=id=>document.getElementById(id);
const container=element('escena'),live=element('estado'),preference=matchMedia('(prefers-reduced-motion: reduce)');
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(65,1,.04,2500);
let radioGLB,radioLcd,estacionActual,radioModelo=false,chismeT=3,cuerpoAdelante,brazosMesh,cuerpoMesh,bajoCoche,luzBaja=[],estacionHud='',segHud=-1,radioReach=0,vistaCoche=false,woofers=[],espejoTarget,espejoCam,espejoN=0,radioScreen,unbindResume,voces,manos,renderer,world,car,animator,rig,observer,frame,unbind,audio,blast,radio,crowd,visualizer,processor;
let closed=false,started=false,muted=false,gain=1,clock=0,gesture=null,gestureUntil=0,starting=false,version=0;
let sequence=secuenciaInicial(),key=keyInitial(),vehicle=vehicleInitial(),features=silence();
const debugCam=(new URLSearchParams(globalThis.location?.search??'').get('cam')||'').split(',').map(Number);if(debugCam.length!==6||debugCam.some(v=>!Number.isFinite(v)))debugCam.length=0;
let bassHold=0; // envolvente de graves con caída de 1,2 s: la gente reacciona al ritmo, no a cada golpe de bombo
let anchors,nearby,spawn,turnStart=0,lastMessage='',stalled=0,spectrum,linearSpectrum,radioTexture;
const keys=new Set(),bindings=[];
const bind=(target,event,fn,options)=>{target.addEventListener(event,fn,options);bindings.push(()=>target.removeEventListener(event,fn,options));};
const say=text=>{if(text!==lastMessage){live.textContent=text;lastMessage=text;}};
const audioStatus=text=>{element('audio-estado').textContent=text;element('anuncio').textContent=text;if(started||/Sintonizando|local|síntesis/.test(text)){const cargando=/Sintonizando/.test(text);element('hud-radio').classList?.toggle('cargando',cargando);if(!cargando&&/archivo local|síntesis/.test(text)){say('Suena: '+text.replace(/ · (archivo local|síntesis.*)$/,''));}else if(cargando&&started)say('Sintonizando… la canción tarda un momento en cargar.');}if(typeof syncAudio==='function')syncAudio();};
// Libera el GLB del autoestéreo: recursos de Three.js y los ImageBitmap de sus texturas (dispose() no los cierra).
function liberarRadio(raiz) {
 const imgs=new Set();raiz.traverse(m=>{for(const mm of m.material?[].concat(m.material):[])for(const v of Object.values(mm))if(v?.isTexture&&v.image)imgs.add(v.image);});
 liberarEscena(raiz);for(const i of imgs)i.close?.();
}
function cleanup() {
 if(closed)return;closed=true;version++;cancelAnimationFrame(frame);unbind?.();observer?.disconnect();
 bindings.forEach(remove=>remove());visualizer?.dispose();crowd?.dispose();animator?.dispose();car?.dispose();world?.dispose();
 unbindResume?.();blast?.dispose();voces?.dispose();radio?.dispose();radioTexture?.dispose();if(radioGLB)liberarRadio(radioGLB);if(audio)void audio.close().catch(()=>{});
 renderer?.dispose();renderer?.domElement.remove();element('controles').disabled=true;element('iniciar').disabled=true;
}
// Safari guarda la página al cambiar de pestaña o app (bfcache, persisted=true): ahí no se destruye nada. Al volver se reanuda el audio; si ya estuviera cerrada, se recarga.
bind(window,'pagehide',e=>{if(!e?.persisted)cleanup();});
bind(window,'pageshow',e=>{if(!e?.persisted)return;if(closed){location.reload();return;}void audio?.resume?.().catch(()=>{});});
function groundHit(p) {
 const ray=new THREE.Raycaster(new THREE.Vector3(p.x,.34,p.z),new THREE.Vector3(0,-1,0),0,.8);
 return ray.intersectObjects(world.solids,false).find(h=>h.object.visible&&h.face&&h.face.normal.clone().transformDirection(h.object.matrixWorld).y>.7);
}
function groundHeight(p) {return groundHit(p)?.point.y??0;}
// Apoyo del coche: altura media de las cuatro ruedas (±1,5 m a lo largo, ±0,9 m a lo ancho) y cabeceo/alabeo según esos puntos. Delante local = -Z (vehicle.js avanza en -sin(yaw), -cos(yaw)).
function apoyoCoche(v) {
 const back={x:Math.sin(v.yaw),z:Math.cos(v.yaw)},right={x:back.z,z:-back.x},h=(a,b)=>groundHeight({x:v.x+back.x*a+right.x*b,z:v.z+back.z*a+right.z*b});
 const fl=h(-1.5,-.9),fr=h(-1.5,.9),bl=h(1.5,-.9),br=h(1.5,.9),lim=.12,cap=t=>Math.max(-lim,Math.min(lim,t));
 return {y:(fl+fr+bl+br)/4,pitch:cap(Math.atan2((fl+fr)/2-(bl+br)/2,3)),roll:cap(Math.atan2((fr+br)/2-(fl+bl)/2,1.8))};
}
function refreshAnchors() {car.car.updateMatrixWorld(true);for(const [k,v] of Object.entries(anchors.local))anchors[k]=car.car.localToWorld(v.clone());}
function playerObstacles(p) {
 const box=new THREE.Box3().setFromObject(car.car.getObjectByName('carroceria'));
 return [...nearby(p),{type:'box',min:{x:box.min.x,z:box.min.z},max:{x:box.max.x,z:box.max.z}}];
}
function dibujarOnda(t) {
 const c=element('onda'),g=c.getContext?.('2d');if(typeof g?.clearRect!=='function')return;const w=c.width,h=c.height,live=radio?.playing&&!muted&&gain>0&&audio?.state==='running',a=live?Math.min(1,.12+(Number.isFinite(features.nivel)?features.nivel:0)*.9+bassHold*.5):.04;
 g.clearRect(0,0,w,h);g.lineWidth=3;g.lineCap='round';g.strokeStyle=live?'#ff2d95':'#ffffff55';g.beginPath();
 for(let x=0;x<=w;x+=3){const u=x/w,env=Math.sin(Math.PI*u),y=h/2+Math.sin(u*22+(preference.matches?0:t*14))*(h*.45)*a*env*(.65+.35*Math.sin(u*7-(preference.matches?0:t*5)));x?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();
}
const dentroDelCoche=()=>sequence.phase==='inside';
function syncAudio(){blast?.setControlVolumen(muted?0:gain);voces?.setVolumen(muted?0:gain);blast?.setVolumen(key.unlocked?1:0);element('silenciar').setAttribute('aria-pressed',String(muted));element('musica').textContent=radio?.playing?'Pausar (P)':'Reproducir (P)';}
function change(next) {
 if(cuerpoAdelante){car.personaje.position.sub(cuerpoAdelante);cuerpoAdelante=null;}
 if(next.phase!==sequence.phase){turnStart=car.personaje.rotation.y;stalled=0;gesture=null;if(next.phase==='exiting')car.personaje.position.copy(anchors.stop);}
 sequence=next;vistaCoche=false;rig.setEscala(1);const view=vistaSecuencia(sequence);car.personaje.visible=view.visible;rig.setMode(view.cameraMode);
 const messages={approach:'Caminando hacia la puerta.',turn:'Girando hacia el Tsuru.',opening:'Abriendo puertas y cofre.',sitting:'Subiendo al Tsuru.',inside:'Dentro del Tsuru. WASD conduce; espacio frena; E para bajar.',exitOpening:'Abriendo para bajar.',exiting:'Saliendo del Tsuru.',outside:'A pie. F golpea; G saluda. E junto al Tsuru usa la llave o permite subir.'};
 say(messages[sequence.phase]);syncAudio();
}
function reset() {
 version++;sequence=secuenciaInicial();key=keyInitial();vehicle=vehicleInitial();features=silence();clock=0;gesture=null;gestureUntil=0;muted=false;gain=1;
 car.dispatch('reset');car.car.position.set(vehicle.x,0,vehicle.z);car.car.rotation.set(0,vehicle.yaw,0,'YXZ');refreshAnchors();animator.reset();crowd?.reset();visualizer?.reset();processor?.reset();keys.clear();stalled=0;bassHold=0;
 vistaCoche=false;rig.setEscala(1);cuerpoAdelante=null;car.personaje.visible=true;car.personaje.position.copy(spawn);car.personaje.rotation.set(0,Math.PI/2,0);rig.reset(-Math.PI/2);
 radio?.setLoop(true);void radio?.reset();element('loop').checked=true;element('volumen').value='1';element('seek').value='0';syncAudio();say('Inicio restaurado. Acércate al Tsuru y pulsa E para usar la llave.');
}
const _va=new THREE.Vector3(),_vb=new THREE.Vector3(),_qa=new THREE.Quaternion(),_qb=new THREE.Quaternion();
function apuntar(hueso,hijo,destino) {
 hueso.updateWorldMatrix(true,false);hijo.updateWorldMatrix(true,false);
 const p=hueso.getWorldPosition(new THREE.Vector3()),c=hijo.getWorldPosition(new THREE.Vector3());
 const actual=c.sub(p).normalize(),quiero=destino.clone().sub(p).normalize();
 _qa.setFromUnitVectors(actual,quiero);hueso.getWorldQuaternion(_qb);_qb.premultiply(_qa);
 hueso.parent.getWorldQuaternion(_qa);hueso.quaternion.copy(_qa.invert().multiply(_qb));hueso.updateMatrixWorld(true);
}
/** IK de dos huesos (brazo, antebrazo, mano) hacia un punto del mundo; codo hacia `polo`. */
function alcanzar(brazo,codo,mano,objetivo,polo) {
 brazo.updateWorldMatrix(true,true);
 const pa=brazo.getWorldPosition(new THREE.Vector3()),pc=codo.getWorldPosition(new THREE.Vector3()),pm=mano.getWorldPosition(new THREE.Vector3());
 const l1=pa.distanceTo(pc),l2=pc.distanceTo(pm),t=objetivo.clone().sub(pa),dir=t.clone().normalize();
 const d=Math.min(Math.max(t.length(),Math.abs(l1-l2)+1e-3),l1+l2-1e-3),x=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-x*x));
 const pv=polo.clone().sub(dir.clone().multiplyScalar(polo.dot(dir)));if(pv.lengthSq()<1e-6)pv.set(0,-1,0);pv.normalize();
 apuntar(brazo,codo,pa.clone().addScaledVector(dir,x).addScaledVector(pv,h));
 apuntar(codo,mano,pa.clone().addScaledVector(dir,d));
}
const DEDOS=['Index','Middle','Ring','Pinky','Thumb'];
/** Dedos curvados alrededor del volante (eje local Z de los huesos Mixamo; signo por lado). */
function curvarDedos(modelo,lado,curva) {
 const L=lado<0?'Left':'Right';
 for(const f of DEDOS)for(let i=1;i<=3;i++){const h=modelo.getObjectByName(`mixamorig${L}Hand${f}${i}`);if(!h)continue;
  const a=(f==='Thumb'?.35:1)*curva*(i===1?.8:1);_qa.setFromAxisAngle(_va.set(0,0,1),(lado<0?-1:1)*a*(globalThis.__signoDedos??1));h.quaternion.multiply(_qa);}
}
function ponerBrazosReales() {
 const personaje=car.personaje,L=manos.userData.lados;
 for(const l of L){const lado=l.side,N=lado<0?'Left':'Right',g=n=>personaje.getObjectByName(`mixamorig${N}${n}`);
  const objetivo=car.car.localToWorld(l.hand.position.clone()),polo=new THREE.Vector3(lado,-.8,.15).applyQuaternion(car.car.quaternion);
  alcanzar(g('Arm'),g('ForeArm'),g('Hand'),objetivo,polo);curvarDedos(personaje,lado,globalThis.__curvaDedos??1.1);}
}
function dibujarEspejo() {
 if(!espejoTarget||typeof renderer.getRenderTarget!=='function'||sequence.phase!=='inside'||rig.mode!=='first'||(espejoN++%4))return;
 const head=car.personaje.getObjectByName('mixamorigHead');if(!head)return;
 const h=new THREE.Vector3();head.getWorldPosition(h);const fwd=new THREE.Vector3(0,0,-1).transformDirection(car.car.matrixWorld);
 espejoCam.position.copy(h).addScaledVector(fwd,.42);espejoCam.position.y+=.02;espejoCam.lookAt(h.x,h.y+.04,h.z);
 const vis=car.personaje.visible,carVis=car.car.visible;car.personaje.visible=true;car.car.visible=false;
 const prev=renderer.getRenderTarget();renderer.setRenderTarget(espejoTarget);renderer.render(scene,espejoCam);renderer.setRenderTarget(prev);
 car.personaje.visible=vis;car.car.visible=carVis;
}
function showStation(station) {
 estacionActual=station;
 const text=`${station.fm} FM · ${station.name}`;element('radio-nombre').textContent=text;element('anuncio').textContent=`Radio: ${text}`;estacionHud=`♪ ${text}`;element('hud-radio').textContent=estacionHud;
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;const ctx=canvas.getContext('2d');
 if(!ctx||typeof ctx.strokeRect!=='function'||typeof ctx.fillText!=='function')return;
 // Dial analógico de radio viejo: vidrio ámbar con luz tenue, escala 88-108, aguja roja, polvo y una rayadura.
 if(radioModelo){const g=ctx.createLinearGradient(0,0,0,160);g.addColorStop(0,'#1d1d63');g.addColorStop(1,'#34349a');ctx.fillStyle=g;ctx.fillRect(0,0,512,160);
  ctx.fillStyle='rgba(255,255,255,.06)';for(let y=0;y<160;y+=4)ctx.fillRect(0,y,512,1);
  ctx.fillStyle='#e3ecff';ctx.font='bold 96px monospace';ctx.fillText(String(station.fm),18,98);ctx.font='bold 36px monospace';ctx.fillText('FM',404,98);ctx.font='bold 28px monospace';ctx.fillText(station.name.toUpperCase().slice(0,22),18,142);}
 else {const g=ctx.createLinearGradient(0,0,0,160);g.addColorStop(0,'#3a2a12');g.addColorStop(.5,'#6b4a1a');g.addColorStop(1,'#34240f');ctx.fillStyle=g;ctx.fillRect(0,0,512,160);
  ctx.strokeStyle='#1a1208';ctx.lineWidth=10;ctx.strokeRect(5,5,502,150);
  ctx.strokeStyle='#e9c46a';ctx.fillStyle='#f3d98b';ctx.lineWidth=2;ctx.font='bold 17px serif';
  for(let f=88;f<=108;f+=.5){const x=30+(f-88)/20*452,mayor=Number.isInteger(f/2)&&f%2===0;ctx.beginPath();ctx.moveTo(x,60);ctx.lineTo(x,mayor?88:76);ctx.stroke();if(mayor)ctx.fillText(String(f),x-14,112);}
  ctx.font='bold 20px serif';ctx.fillText('FM',24,40);ctx.font='italic 17px serif';ctx.fillText(station.name,70,40);
  const fx=30+(Math.min(108,Math.max(88,Number(station.fm)))-88)/20*452;ctx.strokeStyle='#d62828';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(fx,48);ctx.lineTo(fx,128);ctx.stroke();ctx.fillStyle='#d62828';ctx.beginPath();ctx.arc(fx,128,6,0,Math.PI*2);ctx.fill();
  ctx.font='bold 22px serif';ctx.fillStyle='#fff1c1';ctx.fillText(`${station.fm}`,430,142);
  for(let k=0;k<520;k++){ctx.fillStyle=`rgba(${k%3?20:255},${k%3?12:230},${k%3?4:170},${.05+(k%7)*.012})`;ctx.fillRect((k*97)%512,(k*53)%160,1+(k%3),1+(k%2));}
  ctx.strokeStyle='rgba(255,240,200,.35)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(60,150);ctx.lineTo(210,10);ctx.stroke();}
 radioTexture?.dispose();radioTexture=new THREE.CanvasTexture(canvas);radioTexture.colorSpace=THREE.SRGBColorSpace;
 // Pantalla propia delante del radio: material sin iluminación, siempre legible (el radio original queda en sombra dentro de la cabina).
 if(!radioScreen){const base=car.car.getObjectByName('radio_885');if(base){const box=new THREE.Box3().setFromObject(base).applyMatrix4(car.car.matrixWorld.clone().invert()),c=box.getCenter(new THREE.Vector3());
  radioScreen=new THREE.Mesh(new THREE.PlaneGeometry(.34,.105),new THREE.MeshBasicMaterial({toneMapped:false}));radioScreen.name='pantalla_radio';radioScreen.position.set(c.x,c.y+.07,box.max.z+.012);radioScreen.rotation.x=-.22;car.car.add(radioScreen);
   // Autoestéreo Y2K alrededor de la pantalla: placa negra, marco cromado, dos perillas, ranura de CD, botones y tira rosa.
   const U=new THREE.Group();U.name='autoestereo';U.position.copy(radioScreen.position);U.position.y-=.012;U.position.z-=.012;U.rotation.copy(radioScreen.rotation);U.scale.setScalar(.92);
   const negro=new THREE.MeshStandardMaterial({color:0x1b1813,roughness:.85,metalness:.1,emissive:0x0d0b08}),cromo=new THREE.MeshStandardMaterial({color:0x9c968a,roughness:.6,metalness:.3,emissive:0x2b2923}),rosa=new THREE.MeshStandardMaterial({color:0xb7ac90,roughness:.7,emissive:0x2a251a}),cian=new THREE.MeshStandardMaterial({color:0xcdbf9a,roughness:.8,emissive:0x2e2a1d});
   const caja=(w,h,dz,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,dz),m);o.position.set(x,y,z);U.add(o);return o;};
   caja(.60,.33,.05,negro,0,-.045,-.075);caja(.50,.25,.05,negro,0,-.045,-.03);caja(.52,.012,.056,cromo,0,.088,-.03);caja(.52,.012,.056,cromo,0,-.178,-.03);caja(.012,.27,.056,cromo,-.256,-.045,-.03);caja(.012,.27,.056,cromo,.256,-.045,-.03);
   caja(.37,.125,.004,cromo,0,0,-.004);
   const perilla=x=>{const g=new THREE.Group();const base=new THREE.Mesh(new THREE.CylinderGeometry(.034,.036,.022,24),cromo);base.rotation.x=Math.PI/2;g.add(base);const aro=new THREE.Mesh(new THREE.TorusGeometry(.03,.004,8,28),rosa);aro.position.z=.012;g.add(aro);const marca=new THREE.Mesh(new THREE.BoxGeometry(.004,.022,.004),negro);marca.position.set(0,.012,.014);g.add(marca);g.position.set(x,0,.006);U.add(g);return g;};
   U.userData.perillas=[perilla(-.215),perilla(.215)];
   caja(.30,.014,.01,new THREE.MeshStandardMaterial({color:0x000000,roughness:.2}),0,-.085,.004);caja(.31,.004,.012,cromo,0,-.076,.004);caja(.31,.004,.012,cromo,0,-.094,.004);
   for(let i=0;i<6;i++)caja(.036,.018,.014,i%2?cian:rosa,-.1+i*.04,-.135,.004);
   caja(.34,.006,.006,rosa,0,.073,.002);
   car.car.add(U);
   // Autoestéreo real (Car Radio, Nohal, CC BY-SA 4.0): sustituye al procedural cuando carga. Frente hacia -x del modelo; la pantalla de la estación va sobre su LCD.
   void (async()=>{try{const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');const gl=await new GLTFLoader().loadAsync('/assets/props/car_radio.glb'),o=gl.scene;
    if(closed){liberarRadio(o);return;}
    const b=new THREE.Box3().setFromObject(o),c=b.getCenter(new THREE.Vector3()),sz=b.getSize(new THREE.Vector3());o.position.sub(c);
    o.traverse(m=>{if(m.isMesh){const ms=Array.isArray(m.material)?m.material:[m.material];for(const mm of ms)if(mm?.emissive){mm.emissive=new THREE.Color(0x14141c);mm.emissiveIntensity=1;}}});
    const W=new THREE.Group(),inner=new THREE.Group();inner.rotation.y=Math.PI/2;inner.scale.setScalar(.46/sz.z);inner.add(o);W.add(inner);W.position.copy(U.position);W.position.z-=.03;W.rotation.x=radioScreen.rotation.x;
    const lcdG=new THREE.Mesh(new THREE.PlaneGeometry(sz.z*.34,sz.y*.33),new THREE.MeshBasicMaterial({toneMapped:false}));lcdG.name='lcd_radio';lcdG.rotation.y=-Math.PI/2;lcdG.position.set(-sz.x/2-.02,0,sz.z*.14);o.parent.add(lcdG);lcdG.position.add(new THREE.Vector3(0,0,0));
    car.car.add(W);radioGLB=W;U.visible=false;radioScreen.visible=false;radioModelo=true;radioLcd=lcdG;
    if(estacionActual)showStation(estacionActual);}catch(e){console.warn('Autoestéreo GLB no disponible, queda el procedural:',e?.message);}})();}}
 if(radioScreen){radioScreen.material.map=radioTexture;radioScreen.material.needsUpdate=true;}
 if(radioLcd){radioLcd.material.map=radioTexture;radioLcd.material.needsUpdate=true;}
}
async function startAudio() {
 if(closed||starting||started)return;starting=true;element('iniciar').disabled=true;
 try {
  say('Activando audio…');audio=new (globalThis.AudioContext||globalThis.webkitAudioContext)();radio=createRadio(audio,{onStatus:audioStatus,onStation:showStation});blast=crearBlast(audio,radio.output);voces=crearVoces(audio);car.setBlast(blast);
  spectrum=new Float32Array(blast.analyser.frequencyBinCount);linearSpectrum=new Float32Array(spectrum.length);
  const espera=(promesa,ms)=>Promise.race([promesa,new Promise(r=>setTimeout(r,ms))]);
  audio.resume().catch(()=>{});try{const el=document.documentElement;void Promise.resolve((el.requestFullscreen||el.webkitRequestFullscreen)?.call(el)).catch(()=>{});}catch{}
  await espera(audio.resume(),3000);say('Sintonizando la radio…');
  await espera(radio.select(0),12000);if(closed)return;
  if(!(radio.duration>0))say('La canción tarda en cargar. Sigue intentándolo; con Q o la rueda cambias de estación.');
  if(audio.state!=='running'){say('El navegador bloqueó el audio. Pulsa una tecla o haz clic para activarlo.');const reanudar=async()=>{try{await audio?.resume();}catch{}if(audio?.state==='running'){for(const ev of ['pointerdown','keydown'])window.removeEventListener(ev,reanudar);say('Audio activo.');}};for(const ev of ['pointerdown','keydown'])window.addEventListener(ev,reanudar);unbindResume=()=>{for(const ev of ['pointerdown','keydown'])window.removeEventListener(ev,reanudar);};}
  started=true;element('inicio').hidden=true;element('menu').open=false;element('menu').hidden=false;for(const id of ['hud-radio','hud-onda','hud-vel','pista'])element(id).hidden=false;element('controles').disabled=false;say('Camina hasta el Tsuru (WASD) y pulsa E junto a la puerta: la llave abre cofre y puertas y enciende la música. Sin la llave no suena nada.');container.focus();syncAudio();
 }catch(error){audioStatus(`Audio no disponible: ${error.message}. Pulsa Entrar para reintentar.`);say(`Audio no disponible: ${error.message}. Pulsa Jugar para reintentar.`);blast?.dispose();radio?.dispose();if(audio)await audio.close().catch(()=>{});audio=null;blast=null;radio=null;}
 finally{starting=false;if(!closed)element('iniciar').disabled=false;}
}
async function dispatch(event) {
 if(closed||!car||!started)return;
 try {
  if(event==='reset'){reset();return;}
  if(event==='camera'){if(sequence.phase==='inside'){vistaCoche=!vistaCoche;rig.setEscala(vistaCoche?2.4:1);if(vistaCoche)rig.setOrbit(car.car.rotation.y,.45);rig.setMode(vistaCoche?'third':'first');car.personaje.visible=vistaCoche;say(vistaCoche?'Tercera persona: mira las bocinas. V para volver.':'Primera persona.');return;}rig.toggleFront();return;}
  if(event==='help'){const m=element('menu');m.open=!m.open;if(m.open)element('ayuda').open=true;else container.focus();return;}
  if(event==='mute'){muted=!muted;syncAudio();return;}
  if(event==='gainDown'||event==='gainUp'){gain=bounded(gain+(event==='gainUp'?.05:-.05));element('volumen').value=String(gain);syncAudio();return;}
  if(event==='loop'){radio.setLoop(!radio.loop);element('loop').checked=radio.loop;return;}
  if(event==='seekBack'||event==='seekForward'){radio.seek(radio.position+(event==='seekForward'?5:-5));return;}
  if(event==='stationPrev'||event==='stationNext'){radioReach=.7;say('Cambiando de estación…');await radio.change(event==='stationNext'?1:-1);return;}
  if(event==='play'){
   if(!key.unlocked){say('Usa primero la llave junto al Tsuru (E).');return;}
   if(audio.state==='suspended'){await audio.resume();if(closed)return;radio.play();}
   else if(radio.playing)radio.pause();else radio.play();syncAudio();return;
  }
  if(event==='hit'||event==='greet'){
   if(sequence.phase!=='outside')return;
   const result=crowd.interact(event,car.personaje.position,car.personaje.rotation.y,clock);if(!result.accepted)return;
   gesture=event==='hit'?'caja':(Math.floor(clock)%2?'saludo_1':'saludo_2');gestureUntil=clock+(car.clips.find(c=>c.name===gesture)?.duration??1);animator.play(gesture,true);
   say(result.target===null?'No hay nadie delante al alcance.':event==='hit'?'La persona reacciona al golpe.':'La persona devuelve el saludo.');return;
  }
  if(event!=='interactuar')return;
  if(sequence.phase==='inside') {
   if(Math.abs(vehicle.speed)>.3){say('Frena el coche antes de bajar.');return;}
   try{for(const t of [0,.5,1]){const p=anchors.stop.clone().lerp(anchors.exit,t);mover(p,{x:0,z:0},0,world.polygon,playerObstacles(p));}}
   catch{say('La salida está bloqueada. Aparca con espacio junto a la puerta del conductor.');return;}
   vehicle.speed=0;
  } else if(sequence.phase==='outside') {
   const local=car.car.worldToLocal(car.personaje.position.clone());
   const distance=car.personaje.position.distanceTo(anchors.stop);
   if(distance>=3||local.x>anchors.local.stop.x+.25){say('Acércate a la puerta del conductor.');return;}
   if(!key.unlocked){key=turnKey(key,distance);gesture='llave';gestureUntil=clock+.8;animator.play(gesture,true);change(eventoSecuencia(sequence,'musica'));radio.click('key');radio.seek(0);radio.play();syncAudio();const ticket=version;if(audio.state==='suspended')await audio.resume();if(closed||ticket!==version)return;return;}
  }
  change(eventoSecuencia(sequence,'interactuar',0));
 }catch(error){say(`No se pudo completar la acción: ${error.message}. Pulsa R para reiniciar.`);}
}
function setupInput() {
 unbind=bindGameKeyboard(window,dispatch,e=>element('radio-panel').contains(e.target));
 for(const [id,event] of [['interactuar','interactuar'],['musica','play'],['reset','reset'],['silenciar','mute'],['anterior','stationPrev'],['siguiente','stationNext'],['saludar','greet'],['golpear','hit'],['camara','camera']])bind(element(id),'click',()=>void dispatch(event));
 bind(element('volumen'),'input',e=>{gain=bounded(Number(e.target.value));syncAudio();});
 bind(element('seek'),'input',e=>radio?.seek(Number(e.target.value)));bind(element('loop'),'change',e=>radio?.setLoop(e.target.checked));
 bind(container,'wheel',e=>{if(!started)return;e.preventDefault();if(e.deltaY!==0)void dispatch(e.deltaY>0?'stationNext':'stationPrev');},{passive:false});
 const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','KeyI','KeyJ','KeyK','KeyL']);
 const editable=e=>e.target?.isContentEditable||['INPUT','TEXTAREA','SELECT','BUTTON','SUMMARY'].includes(e.target?.tagName);
 bind(window,'keydown',e=>{
  if(e.code==='Escape'){keys.clear();container.blur();return;}
  if(!started||editable(e)||element('radio-panel').contains(e.target)||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
  if(movement.has(e.code)){keys.add(e.code);e.preventDefault();}
 });
 bind(window,'keyup',e=>keys.delete(e.code));bind(window,'blur',()=>keys.clear());
 bind(document,'visibilitychange',()=>{keys.clear();if(document.hidden&&audio?.state==='running')void audio.suspend().catch(()=>audioStatus('No se pudo suspender el audio.'));else if(!document.hidden&&started)audioStatus('Pulsa P para reanudar el audio si está suspendido.');});
 bind(window,'focusin',e=>{if(editable(e)||element('radio-panel').contains(e.target))keys.clear();});
 let pointer=null;
 bind(renderer.domElement,'pointerdown',e=>{if(e.button!==0)return;pointer=e.pointerId;renderer.domElement.setPointerCapture(pointer);container.focus();});
 bind(renderer.domElement,'pointermove',e=>{if(e.pointerId===pointer)rig.orbit(e.movementX*.003,e.movementY*.003);});
 const release=()=>{pointer=null;};for(const event of ['pointerup','pointercancel','lostpointercapture'])bind(renderer.domElement,event,release);
 bind(preference,'change',()=>{rig.setReducedMotion(preference.matches);car.setReducedMotion(preference.matches);visualizer.setReducedMotion(preference.matches);});
}
function moveToward(target,dt) {
 const p=car.personaje.position,dx=target.x-p.x,dz=target.z-p.z,distance=Math.hypot(dx,dz);if(distance<.025)return true;
 const speed=Math.min(WALK_SPEED,distance/dt),next=mover(p,{x:dx/distance*speed,z:dz/distance*speed},dt,world.polygon,playerObstacles(p));
 const moved=Math.hypot(next.x-p.x,next.z-p.z);if(moved>1e-6)car.personaje.rotation.y=orientacion({x:next.x-p.x,z:next.z-p.z},car.personaje.rotation.y);
 p.x=next.x;p.z=next.z;p.y=groundHeight(p);stalled=moved<.001?stalled+dt:0;
 return Math.hypot(target.x-p.x,target.z-p.z)<.025;
}
function update(dt) {
 if(!dt||!started)return;clock+=dt;
 const p=car.personaje.position,view=vistaSecuencia(sequence);let arrived=false,animation=view.animation;
 rig.orbit((Number(keys.has('KeyL'))-Number(keys.has('KeyJ')))*dt*1.6,(Number(keys.has('KeyK'))-Number(keys.has('KeyI')))*dt*1.6);
 const pad=Array.from(globalThis.navigator?.getGamepads?.()??[]).find(p=>p?.connected);
 if(pad)rig.orbit(Math.abs(pad.axes[2]??0)>.15?pad.axes[2]*dt*1.6:0,Math.abs(pad.axes[3]??0)>.15?pad.axes[3]*dt*1.6:0);
 const input={forward:keys.has('KeyW')||keys.has('ArrowUp'),back:keys.has('KeyS')||keys.has('ArrowDown'),left:keys.has('KeyA')||keys.has('ArrowLeft'),right:keys.has('KeyD')||keys.has('ArrowRight'),run:keys.has('ShiftLeft')||keys.has('ShiftRight'),handbrake:keys.has('Space')};
 if(sequence.phase==='inside'){
  {const nv=vehicleStep(vehicle,input,dt,world.polygon,nearby(vehicle,5));const soportado=[-1.5,0,1.5].every(o=>groundHit({x:nv.x-Math.sin(nv.yaw)*o,z:nv.z-Math.cos(nv.yaw)*o}));vehicle=soportado?nv:{...vehicle,speed:0,blocked:true};} // sin suelo bajo la huella del coche no se avanza
  {const ap=apoyoCoche(vehicle);car.car.position.set(vehicle.x,ap.y,vehicle.z);car.car.rotation.set(ap.pitch,vehicle.yaw,ap.roll,'YXZ');}refreshAnchors();p.copy(anchors.seat);if(vehicle.blocked)say('Obstáculo. Retrocede o cambia la dirección.');
 }else if(sequence.phase==='outside'){
  const v=velocidad(input,rig.yaw),moved=mover(p,v,dt,world.polygon,playerObstacles(p)),next=groundHit(moved)?moved:{x:p.x,z:p.z}, // sin suelo bajo los pies no se avanza: evita caminar por huecos del mapa
   actual={x:(next.x-p.x)/dt,z:(next.z-p.z)/dt};
  p.x=next.x;p.z=next.z;p.y=groundHeight(p);car.personaje.rotation.y=orientacion(actual,car.personaje.rotation.y);animation=animacionVelocidad(Math.hypot(actual.x,actual.z));
 }else if(sequence.phase==='approach')arrived=moveToward(anchors.stop,dt);
 else if(sequence.phase==='exiting')arrived=moveToward(anchors.exit,dt);
 else if(sequence.phase==='turn') {const yaw=orientacion({x:anchors.seat.x-p.x,z:anchors.seat.z-p.z});car.personaje.rotation.y=turnStart+Math.atan2(Math.sin(yaw-turnStart),Math.cos(yaw-turnStart))*easeInOut(sequence.elapsed/.25);}
 else if(sequence.phase==='sitting') {const t=easeInOut(sequence.elapsed/animator.duration);p.lerpVectors(anchors.stop,anchors.seat,t);const yaw=vehicle.yaw+Math.PI;car.personaje.rotation.y=turnStart+Math.atan2(Math.sin(yaw-turnStart),Math.cos(yaw-turnStart))*t;}
 if(gesture&&clock<gestureUntil)animation=gesture;else gesture=null;
 animator.play(animation);animator.update(dt,preference.matches);
 const distance=Math.hypot(p.x-anchors.stop.x,p.z-anchors.stop.z),next=avanzarSecuencia(sequence,dt,{arrived,distance,duration:animator.duration,reducedMotion:preference.matches});
 if(next.phase!==sequence.phase||next.car!==sequence.car||next.holdDoor!==sequence.holdDoor)change(next);else sequence=next;
 if(stalled>2)say('La aproximación está bloqueada. Pulsa R para reiniciar.');
 features=silence();
 if(key.unlocked&&radio.playing&&!muted&&gain>0&&audio.state==='running'){
  blast.analyser.getFloatFrequencyData(spectrum);for(let i=0;i<spectrum.length;i++)linearSpectrum[i]=Number.isFinite(spectrum[i])?bounded(4*10**(spectrum[i]/20)):0;
  features=processor.analyze(linearSpectrum,audio.sampleRate);
 }else processor.reset();
 const open=sequence.phase==='outside'?key.unlocked:(sequence.phase==='inside'&&Math.abs(vehicle.speed)>1.2&&!vistaCoche?0:vistaSecuencia(sequence).doors); // al conducir las puertas se cierran y la vista queda libre
 car.update(dt,{puertas:open?1:0,volumen:key.unlocked?1:0},features);visualizer.update(dt);if(radio&&estacionHud&&radio.playing){const sg=Math.floor(radio.position||0);if(sg!==segHud){segHud=sg;element('hud-radio').textContent=`${estacionHud} · ${Math.floor(sg/60)}:${String(sg%60).padStart(2,'0')}`;}}if(manos&&radioScreen){radioReach=Math.max(0,radioReach-dt);const t=radioReach>0?Math.sin(Math.PI*(1-radioReach/.7)):0;const der=manos.userData.lados.find(l=>l.side===1);
  if(der){const objetivo=radioScreen.position.clone().add(new THREE.Vector3(0,.0,-.06));der.hand.position.lerpVectors(der.base,objetivo,t*.85);der.pon();}
  radioScreen.scale.setScalar(1+t*.08);}
  if(bajoCoche){const h=(clock*.12)%1,k=Math.min(1,features.graves||0);bajoCoche.material.color.setHSL(.88+Math.sin(clock*.8)*.2,1,.55);bajoCoche.material.opacity=.8+k*.2;luzBaja.forEach((l,i)=>{l.color.setHSL((.88+i*.45+h)%1,1,.55);l.intensity=(key.unlocked?1.2:.8)*(1.5+k*5);});}
 {const fov=sequence.phase==='inside'&&rig.mode==='first'?82:65;if(Math.abs(camera.fov-fov)>.01){camera.fov+=(fov-camera.fov)*.2;camera.updateProjectionMatrix();}}
 { // Retumbe: excursión del cono y vibración de la puerta, dirigidas por `features.graves` (salida acotada 0..1 del procesador Wasm).
  const k=preference.matches?0:Math.min(1,Math.max(0,features.graves||0));
  woofers.forEach((w,i)=>{const r=w.userData.r||.15,a=k*r*.8*(.5+.5*Math.sin(clock*58+i*1.7));w.children[1].position.z=r*.03+a;w.children[2].position.z=r*.06+a;w.children[3].position.z=a*.8;w.scale.setScalar(1+k*.1);});
  for(const pv of car.visualTargets?.pivots??[])pv.rotation.z=k*.012*Math.sin(clock*47+pv.position.x);}
 {const primera=sequence.phase==='inside'&&rig.mode==='first';
  if(brazosMesh){brazosMesh.visible=primera;cuerpoMesh.visible=!primera;
   if(primera){car.personaje.visible=true;
    if(!cuerpoAdelante){cuerpoAdelante=new THREE.Vector3(0,0,-1).transformDirection(car.car.matrixWorld).multiplyScalar(globalThis.__adelante??.3);cuerpoAdelante.y=globalThis.__bajo??-.12;car.personaje.position.add(cuerpoAdelante);}
    car.personaje.updateMatrixWorld(true);ponerBrazosReales();}
   else if(cuerpoAdelante){car.personaje.position.sub(cuerpoAdelante);cuerpoAdelante=null;}}
  if(manos)manos.visible=primera&&!brazosMesh;}
 if(blast){const dentro=sequence.phase==='inside',metros=dentro?0:Math.hypot(p.x-car.car.position.x,p.z-car.car.position.z);blast.setDistancia(metros);blast.setDistorsion(Math.min(1,.5+bassHold*1.2));}
 {// Retumbo en primera persona: la cabina vibra con los graves (compensa el factor .4 del rig)
  const m=car.movimiento,k=Math.min(1,Math.max(bassHold*.6,Number.isFinite(features.graves)?features.graves:0))*(sequence.phase==='inside'?1:0),c=1/.4;
  rig.update(dt,{player:vistaCoche?car.car.position:p,eye:anchors.eye,carQuaternion:car.car.quaternion,shake:{y:m.y+(Math.sin(clock*47)*.5+Math.sin(clock*31.3)*.5)*.05*k*c,rotX:m.rotX+Math.sin(clock*53)*.014*k*c,rotZ:m.rotZ+Math.sin(clock*39)*.02*k*c}});}
 if(debugCam.length){camera.position.set(debugCam[0],debugCam[1],debugCam[2]);camera.lookAt(debugCam[3],debugCam[4],debugCam[5]);}
 bassHold=Math.max(Number.isFinite(features.graves)?features.graves:0,bassHold*Math.exp(-dt/1.2));
 const stats=crowd.update(dt,{camera:camera.position,car:car.car.position,bass:bassHold,enabled:key.unlocked,reduced:preference.matches,player:p,outside:sequence.phase==='outside',carSpeed:vehicle.speed,carBox:new THREE.Box3().setFromObject(car.car.getObjectByName('carroceria'))});
 chismeT-=dt;if(chismeT<=0&&voces&&!muted&&gain>0&&crowd?.actors){chismeT=4+Math.random()*5;const oyente=dentroDelCoche()?car.car.position:car.personaje.position,cerca=crowd.actors.filter(n=>n.state?.state!=='golpeado'&&Math.hypot(n.position.x-oyente.x,n.position.z-oyente.z)<16);if(cerca.length)voces.hablar(Math.random()<.4?'furia':'chisme',cerca[Math.floor(Math.random()*cerca.length)].position,oyente,camera.rotation.y);}
 dibujarOnda(clock);{const v=element('hud-vel');if(v.firstChild)v.firstChild.nodeValue=String(Math.round(Math.abs(vehicle.speed)*3.6));}
 element('rendimiento').textContent=`NPC animados: ${stats.active}/20 · presentes: 48 · CPU NPC media: ${stats.meanMs.toFixed(2)} ms · velocidad: ${(Math.abs(vehicle.speed)*3.6).toFixed(0)} km/h`;
 const seek=element('seek');seek.max=String(radio.duration||1);if(document.activeElement!==seek)seek.value=String(radio.position);
 element('tiempo').textContent=`${radio.position.toFixed(1)} / ${radio.duration.toFixed(1)} s`;
}
try {
 renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;container.append(renderer.domElement);
 observer=new ResizeObserver(()=>{const w=container.clientWidth,h=Math.max(1,container.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();});observer.observe(container);
 world=await cargarBarrio(scene);if(closed){world.dispose();}else{
  car=await crearControlador({scene,live,reducedMotion:preference.matches});if(closed){car.dispose();}else{
   car.car.updateMatrixWorld(true);const box=name=>{const node=car.car.getObjectByName(name);if(!node)throw new Error(`Falta nodo ${name}`);return new THREE.Box3().setFromObject(node).applyMatrix4(car.car.matrixWorld.clone().invert());}; // coordenadas locales del coche: calcularAnclajes las espera así y refreshAnchors aplica después la escala
   const local=calcularAnclajes({wheel:box('volante'),seat:box('asiento_izq'),dashboard:box('tablero'),door:box('puerta_izq'),headrest:box('reposacabezas_izq')});
   {const wb=box('volante'),c=wb.getCenter(new THREE.Vector3()),sz=wb.getSize(new THREE.Vector3()),d=Math.max(sz.x,sz.y,.2),skin=new THREE.MeshStandardMaterial({color:0x8a5a3c,roughness:.8}),sleeve=new THREE.MeshStandardMaterial({color:0x14110f,roughness:.9});
    manos=new THREE.Group();manos.name='manos_volante';manos.visible=false;
    const V3=THREE.Vector3,up=new V3(0,1,0);manos.userData.lados=[];
    const unaAcolor=new THREE.MeshStandardMaterial({color:0xe9b8a0,roughness:.45}),piel=new THREE.MeshStandardMaterial({color:0x9a6446,roughness:.7,emissive:0x2a1208,emissiveIntensity:.6});
    // Mano de tres falanges por dedo, nudillos, uñas y pulgar de dos segmentos; agarra el aro con los dedos curvados.
    const dedo=(len,r,curl)=>{const raiz=new THREE.Group();let padre=raiz;[[.5,.55],[.32,1],[.24,.8]].forEach(([f,k],n)=>{const g=new THREE.Group(),L=len*f*1.7;g.rotation.x=curl*k;
      const seg=new THREE.Mesh(new THREE.CapsuleGeometry(r*(1-.1*n),L,5,12),piel);seg.rotation.x=Math.PI/2;seg.position.z=L/2;g.add(seg);
      const nud=new THREE.Mesh(new THREE.SphereGeometry(r*(1.08-.1*n),10,8),piel);g.add(nud);
      if(n===2){const una=new THREE.Mesh(new THREE.BoxGeometry(r*1.3,r*.28,L*.55),unaAcolor);una.position.set(0,r*.82,L*.62);g.add(una);}
      g.position.z=n?len*[.5,.32][n-1]*1.7:0;padre.add(g);padre=g;});return raiz;};
    const mano=()=>{const g=new THREE.Group(),palma=new THREE.Mesh(new THREE.SphereGeometry(d*.085,22,16),piel);palma.scale.set(1.08,.5,1.15);g.add(palma);
     const largos=[.92,1,.96,.8],radios=d*.0165;
     for(let i=0;i<4;i++){const f=dedo(d*.07*largos[i],radios*(i===3?.88:1),1.05+i*.06);f.position.set((i-1.5)*d*.036,0,d*.085);g.add(f);}
     const pulgar=new THREE.Group();pulgar.position.set(d*.08,-d*.005,d*.01);pulgar.rotation.set(.5,.6,-.45);
     const p1=new THREE.Mesh(new THREE.CapsuleGeometry(d*.02,d*.045,5,12),piel);p1.rotation.x=Math.PI/2;p1.position.z=d*.03;pulgar.add(p1);
     const p2g=new THREE.Group();p2g.position.z=d*.065;p2g.rotation.x=.6;const p2=new THREE.Mesh(new THREE.CapsuleGeometry(d*.017,d*.035,5,12),piel);p2.rotation.x=Math.PI/2;p2.position.z=d*.022;p2g.add(p2);
     const unaP=new THREE.Mesh(new THREE.BoxGeometry(d*.022,d*.006,d*.022),unaAcolor);unaP.position.set(0,d*.016,d*.03);p2g.add(unaP);pulgar.add(p2g);g.add(pulgar);
     const muneca=new THREE.Mesh(new THREE.CylinderGeometry(d*.04,d*.05,d*.07,14),piel);muneca.position.z=-d*.075;muneca.rotation.x=Math.PI/2;g.add(muneca);
     const puno=new THREE.Mesh(new THREE.CylinderGeometry(d*.058,d*.068,d*.07,18),sleeve);puno.position.z=-d*.125;puno.rotation.x=Math.PI/2;g.add(puno);return g;};
    for(const side of [-1,1]){const hand=mano();hand.scale.setScalar(1.5);hand.position.set(c.x+side*d*.36,c.y+d*.28,c.z);hand.rotation.set(.35,Math.PI+side*.2,side*.3);
     const from=new V3(c.x+side*d*.55,c.y-d*.55,c.z+d*.9),arm=new THREE.Mesh(new THREE.CylinderGeometry(d*.06,d*.085,1,14),sleeve);
     const pon=()=>{const to=hand.position.clone().add(new V3(0,0,-d*.08)),len=from.distanceTo(to);arm.scale.set(1,len,1);arm.position.copy(from).lerp(to,.5);arm.quaternion.setFromUnitVectors(up,to.clone().sub(from).normalize());};
     pon();manos.userData.lados.push({side,hand,base:hand.position.clone(),pon});manos.add(arm,hand);}
    car.car.add(manos);
    // Brazos reales de Andrea: misma piel y esqueleto, solo los triángulos de brazo/antebrazo/mano/dedos.
    // Desactivado: con el IK los mangas oscuros llenan la pantalla en el Safari de Andrea. Pasar a true solo tras probarlo en su GPU.
    if(globalThis.__brazosReales===true)try{let sm;car.personaje.traverse(o=>{if(o.isSkinnedMesh&&!sm)sm=o;});
     if(sm){const g=sm.geometry,ji=g.attributes.skinIndex,w=g.attributes.skinWeight,nombres=sm.skeleton.bones.map(b=>b.name),ok=new Uint8Array(ji.count);
      for(let i=0;i<ji.count;i++){let b=0,bw=-1;for(let k=0;k<4;k++){const v=w.getComponent(i,k);if(v>bw){bw=v;b=ji.getComponent(i,k);}}ok[i]=/(Arm|Hand)/.test(nombres[b])?1:0;}
      const idx=g.index.array,keep=[];for(let t=0;t<idx.length;t+=3)if(ok[idx[t]]&&ok[idx[t+1]]&&ok[idx[t+2]])keep.push(idx[t],idx[t+1],idx[t+2]);
      const ga=g.clone();ga.setIndex(keep);brazosMesh=new THREE.SkinnedMesh(ga,sm.material);brazosMesh.name='brazos_andrea';brazosMesh.frustumCulled=false;brazosMesh.visible=false;
      sm.parent.add(brazosMesh);brazosMesh.bind(sm.skeleton,sm.bindMatrix);cuerpoMesh=sm;}}catch(error){console.warn('Brazos reales no disponibles:',error.message);}
    // Bocinas visibles: cajas negras y conos rosa brillante con aro cromado (antes eran madera oscura y no se distinguían).
    woofers=[];
    // Se conservan las bocinas originales del modelo (textura del atlas). Solo se quita la tapa de la caja para que se vean desde fuera.
    const tapa=car.car.getObjectByName('caja_tapa');if(tapa)tapa.visible=false;
    // Woofers fieles a la referencia de Andrea (tsuru_atlas no trae recortes limpios): cono claro, aro negro grueso, anillo rosa y luz morada dentro.
    {const negro=new THREE.MeshStandardMaterial({color:0x0b0b0e,roughness:.5,metalness:.3}),cono=new THREE.MeshStandardMaterial({color:0xe9e9ef,roughness:.55,metalness:.1,emissive:0xa0a0ac}),
      rosa=new THREE.MeshStandardMaterial({color:0xff2d95,emissive:0xff1f8a,emissiveIntensity:1.5,roughness:.3}),morado=new THREE.MeshBasicMaterial({color:0xa23cff,toneMapped:false});
     const woofer=r=>{const g=new THREE.Group(),m=new THREE.Mesh(new THREE.TorusGeometry(r,r*.2,12,36),negro);g.add(m);
      const d=new THREE.Mesh(new THREE.CircleGeometry(r*.95,36),cono);d.position.z=r*.03;g.add(d);
      const ar=new THREE.Mesh(new THREE.TorusGeometry(r*.58,r*.04,8,32),rosa);ar.position.z=r*.06;g.add(ar);
      const c=new THREE.Mesh(new THREE.SphereGeometry(r*.3,16,8,0,Math.PI*2,0,Math.PI/2),negro);c.rotation.x=Math.PI/2;g.add(c);g.userData.r=r;return g;};
     // Maletero: tres woofers sobre un bafle negro, con tira y luz morada.
     const baffle=new THREE.Mesh(new THREE.BoxGeometry(1.26,.03,.4),negro);baffle.position.set(0,1.06,1.245);car.car.add(baffle);
     for(const x of [-.4,0,.4]){const w=woofer(.19);w.rotation.x=-Math.PI/2+.55;w.position.set(x,1.1,1.245);car.car.add(w);woofers.push(w);}
     car.car.traverse(o=>{if(o.isMesh&&o.name.startsWith('caja_')&&o.name!=='caja_tapa'){o.material=negro;}});
     const tira=new THREE.Mesh(new THREE.BoxGeometry(1.2,.03,.05),morado);tira.position.set(0,.96,1.03);car.car.add(tira);
     const luz=new THREE.PointLight(0xa23cff,3,2.5,2);luz.position.set(0,.9,1.245);car.car.add(luz);
     // Puertas: bloque de tres woofers (grande, medio, pequeño) en la cara interior (hacia la cabina); hijos de la puerta para que suban con ella.
     for(const [sx,nombre] of [[-1,'puerta_izq'],[1,'puerta_der']]){const puerta=car.car.getObjectByName(nombre);if(!puerta)continue;
      const conoViejo=car.car.getObjectByName(`cono_${nombre}`);if(conoViejo)conoViejo.visible=false; // el cono original duplicaba los woofers nuevos
      const placa=new THREE.Mesh(new THREE.BoxGeometry(.05,.5,.62),negro);placa.position.set(sx*.63,.78,.1);car.car.add(placa);puerta.attach(placa);
      [[.12,.04,.14],[.085,.1,-.16],[.055,-.12,-.2]].forEach(([r,dy,dz])=>{const w=woofer(r);w.rotation.y=-sx*Math.PI/2;w.position.set(sx*.6,.78+dy,.1+dz);car.car.add(w);puerta.attach(w);woofers.push(w);});}}
    // Retrovisor con cara: plano propio sobre el cristal (el cristal es una caja y su UV deformaba la textura).
    {const cr=car.car.getObjectByName('retrovisor_cristal');if(cr){const bx=new THREE.Box3().setFromObject(cr).applyMatrix4(car.car.matrixWorld.clone().invert()),ce=bx.getCenter(new THREE.Vector3()),sz=bx.getSize(new THREE.Vector3());
     espejoTarget=new THREE.WebGLRenderTarget(448,128);espejoTarget.texture.colorSpace=THREE.SRGBColorSpace;espejoTarget.texture.wrapS=THREE.RepeatWrapping;espejoTarget.texture.repeat.x=-1;espejoTarget.texture.offset.x=1;
     espejoCam=new THREE.PerspectiveCamera(24,sz.x/sz.y,.05,6);const pl=new THREE.Mesh(new THREE.PlaneGeometry(sz.x*.94,sz.y*.88),new THREE.MeshBasicMaterial({map:espejoTarget.texture,toneMapped:false}));pl.name='espejo_cara';pl.position.set(ce.x,ce.y,bx.max.z+.003);car.car.add(pl);}}
    // Luces bajo el coche (estilo 2000): resplandor de neón que cambia de color y late con los graves.
    {const cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d');
     if(g&&typeof g.createRadialGradient==='function'){const gr=g.createRadialGradient(64,64,4,64,64,62);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.5,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);}
     const tex=new THREE.CanvasTexture(cv);const bb=new THREE.Box3().setFromObject(car.car.getObjectByName('carroceria')).applyMatrix4(car.car.matrixWorld.clone().invert()),cc=bb.getCenter(new THREE.Vector3()),sz=bb.getSize(new THREE.Vector3());
     const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xff2d95,toneMapped:false});
     bajoCoche=new THREE.Mesh(new THREE.PlaneGeometry(sz.x*2.3,sz.z*1.6),mat);bajoCoche.rotation.x=-Math.PI/2;bajoCoche.position.set(cc.x,.07,cc.z);bajoCoche.renderOrder=2;car.car.add(bajoCoche);
     luzBaja=[0xff2d95,0x22d3ee].map((col,i)=>{const l=new THREE.PointLight(col,0,5,2);l.position.set(cc.x+(i?.5:-.5),.15,cc.z+(i?-.8:.8));car.car.add(l);return l;});}
    car.car.getObjectByName('volante')?.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.color.set(0xff2d95);o.material.emissive?.set(0xb01a6a);o.material.emissiveIntensity=.9;}});}
   anchors={local};car.car.position.set(vehicle.x,0,vehicle.z);car.car.rotation.y=vehicle.yaw;refreshAnchors();nearby=indiceObstaculos(world.obstacles);spawn=anchors.exit.clone();spawn.y=groundHeight(spawn);
   mover(spawn,{x:0,z:0},0,world.polygon,playerObstacles(spawn));
   const cameraSolids=[...world.solids],carSolids=new Set();car.car.traverse(o=>{if(o.isMesh){o.userData.solid=true;cameraSolids.push(o);carSolids.add(o);}});
   animator=crearAnimador(car.personaje,car.clips);rig=crearRig(camera,{solids:cameraSolids,reducedMotion:preference.matches,carSolids});
   say('Cargando 48 peatones y clips compartidos.');crowd=await createNPCs({scene,world,nearby,groundHeight,onVoice:(kind,pos)=>{if(!muted&&gain>0)voces?.hablar(kind,pos,dentroDelCoche()?car.car.position:car.personaje.position,new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').y);}});
   if(closed){crowd.dispose();}else{
    processor=await loadAudioFeatures({onStatus:text=>{element('wasm-estado').textContent=text;}});
    if(!closed){
     for(const x of [-.6,.6]){const light=new THREE.PointLight(0xffdcb0,2,7);light.position.set(x,.65,-1.85);light.userData.audioLight=true;car.car.add(light);}
     visualizer=createVisualizer({scene,THREE,features:()=>features,options:{carTargets:car.visualTargets,reducedMotion:preference.matches}});
     reset();rig.update(0,{player:spawn,eye:anchors.eye,carQuaternion:car.car.quaternion});setupInput();bind(element('iniciar'),'click',startAudio);element('iniciar').disabled=false;say('Barrio cargado. Pulsa Entrar para activar el audio.');
     let last=performance.now();const render=now=>{if(closed)return;try{const dt=document.hidden?0:deltaSeguro((now-last)/1000);last=now;update(dt);renderer.render(scene,camera);dibujarEspejo();frame=requestAnimationFrame(render);}catch(error){cleanup();say(`Juego detenido: ${error.message}. Recarga para reintentar.`);}};frame=requestAnimationFrame(render);
    }
   }
  }
 }
}catch(error){cleanup();say(`No se pudo iniciar: ${error.message}. Sirve la raíz del proyecto por HTTP y recarga.`);}

// Enganche de pruebas funcionales en navegador (web/tools/verificar-juego.mjs). No cambia el juego.
Object.defineProperty(globalThis,'__juego',{configurable:true,value:{inspect:()=>({keys:[...keys],sequence,key,vehicle,car,radio,features,closed,started,crowd,camera,rig,anchors,manos,blast,espejo:{cam:espejoCam,target:espejoTarget,personaje:car?.personaje}}),dispatch,startAudio,huecos:(paso=1)=>{const xs=world.polygon.map(q=>q.x),zs=world.polygon.map(q=>q.z),out=[];let libres=0;for(let x=Math.min(...xs);x<=Math.max(...xs);x+=paso)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=paso){const q={x,z};if(!dentroPoligono(q,world.polygon,.28)||nearby(q).some(o=>colision(q,.28,o)))continue;libres++;if(!groundHit(q))out.push([+x.toFixed(1),+z.toFixed(1)]);}return {libres,sinSuelo:out};}}});
