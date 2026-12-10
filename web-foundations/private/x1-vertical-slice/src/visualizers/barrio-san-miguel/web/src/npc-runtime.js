import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {npcInitial,npcStep,npcClip,activeNPCs,waypointStep,interactionTarget,hitAllowed} from './npc.js';
import {dentroPoligono,colision,mover} from './player-controller.js';
import {liberarEscena} from './game-world.js';
export const NPC_MODELS=['joven_roja','mayor_rosa','delantal','joven_azul','mayor_verde','joven_granate','mayor_gris_oliva','anciano_chaleco_marron','calvo_camisa_oscura','adulto_camisa_crema'];
export function prepareNPCClips(clips) {
 return clips.map(original=>{const c=original.clone();for(const t of c.tracks)if(/ga_motion\.position$/.test(t.name))for(let i=0;i<t.values.length;i+=3){t.values[i]=0;t.values[i+2]=0;}return c;});
}
/** Rutas sobre bandas de banqueta conocidas, aceptadas solo si toda la cápsula queda libre. */
export function npcPlacements(world,nearby) {
 const free=p=>dentroPoligono(p,world.polygon,.28)&&!nearby(p).some(o=>colision(p,.28,o));
 const routeFree=(a,b)=>{const d=Math.hypot(b.x-a.x,b.z-a.z);for(let t=0;t<=d;t+=.1){const f=d?t/d:0;if(!free({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f}))return false;}return free(b);};
 const routes=[];
 for(const [x,z,dx,dz] of [[18,-4.05,1,0],[18,5.8,1,0],[81.1,-15,0,-1],[88.9,-15,0,-1],[166.1,-15,0,-1],[173.9,-15,0,-1],[35,-62.1,1,0],[35,-69.9,1,0]]) {
  for(let offset=0;offset<36;offset+=4){const a={x:x+dx*offset,z:z+dz*offset},b={x:a.x+dx*3,z:a.z+dz*3};if(routeFree(a,b))routes.push([a,b]);}
 }
 if(routes.length<12)throw new Error(`Solo ${routes.length} rutas de banqueta libres; hacen falta 12.`);
 let grupoRuta=0,grupoHabla=0;
 const result=[],usadas=new Set();
 // Ruta distinta para cada grupo: salta de 'paso' en 'paso' y, si ya está usada, avanza a la siguiente libre.
 const tomar=(k,paso)=>{let j=(k*paso+3)%routes.length;for(let n=0;n<routes.length&&usadas.has(j);n++)j=(j+1)%routes.length;usadas.add(j);return j;};
 // Dos pares de mayores caminan a la misma velocidad por rutas paralelas.
 for(let i=0;i<16;i++){if(i%2===0)grupoRuta=tomar(i/2,7);const base=routes[grupoRuta],dl=Math.hypot(base[1].x-base[0].x,base[1].z-base[0].z)||1,nx=-(base[1].z-base[0].z)/dl,nz=(base[1].x-base[0].x)/dl,route=base.map(p=>({...p,x:p.x+nx*(i%2)*.65,z:p.z+nz*(i%2)*.65})); // el segundo del par camina en paralelo, no por delante
  const usable=routeFree(...route)?route:routes[grupoRuta];result.push({base:'caminando',route:usable,position:{...usable[0]},model:[1,4,6,7,0,3,5,9][i%8]});}
 for(let i=0;i<12;i++){if(i%2===0)grupoHabla=tomar(i/2,11);const route=routes[grupoHabla],a=route[0],b=route[1];const p=i%2?{x:a.x+(b.x-a.x)/3,z:a.z+(b.z-a.z)/3}:a;
  result.push({base:'hablando',route:[{...p}],position:{...p},model:i%10,yaw:Math.atan2(b.x-a.x,b.z-a.z)+(i%2?Math.PI:0)});}
 const benches=[],vendors=[];world.group.traverse(o=>{if(o.isMesh&&/^prop_banca_/.test(o.name))benches.push(o);if(o.isMesh&&/^prop_carrito_elotes_/.test(o.name))vendors.push(o);});
 for(const bench of benches.slice(0,4)) {
  const p=bench.getWorldPosition(new THREE.Vector3()),box=new THREE.Box3().setFromObject(bench),q=bench.getWorldQuaternion(new THREE.Quaternion());
  const facing=new THREE.Vector3(0,0,-1).applyQuaternion(q);
  // Punto libre para levantarse: delante de la banca, o detrás, o a los lados; si ninguno es navegable, 1,2 m delante.
  const stand=[[1,0],[-1,0],[0,1],[0,-1]].map(([k,l])=>({x:p.x+facing.x*.9*k+facing.z*.9*l,z:p.z+facing.z*.9*k-facing.x*.9*l})).find(free)||{x:p.x+facing.x*1.2,z:p.z+facing.z*1.2};
  result.push({base:'sentado',position:{x:p.x,z:p.z},y:box.min.y,model:6,route:[{x:p.x,z:p.z}],yaw:Math.atan2(facing.x,facing.z),anchor:bench.name,stand});
 }
 for(const vendor of vendors.slice(0,4)) {
  const p=vendor.getWorldPosition(new THREE.Vector3());let candidate;
  for(const [dx,dz] of [[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]){const c={x:p.x+dx,z:p.z+dz};if(free(c)){candidate=c;break;}}
  if(!candidate)throw new Error(`Sin espacio para vendedor junto a ${vendor.name}`);
  result.push({base:'vendiendo',position:candidate,route:[candidate],model:2,yaw:Math.atan2(p.x-candidate.x,p.z-candidate.z),anchor:vendor.name});
 }
 // Más gente: seis caminantes extra por la banqueta y seis que cruzan la calle (se pueden atropellar).
 for(let i=0;i<6;i++){const ri=tomar(i,9),base=routes[ri],r=base.map(p=>({...p,z:p.z+(i%2?.6:-.6)}));const usable=routeFree(...r)?r:base;
  result.push({base:'caminando',route:usable,position:{...usable[0]},model:[2,5,8,9,0,3][i],speed:.9});}
 let cruces=0;
 for(let x=22;x<=110&&cruces<6;x+=7){const r=[{x,z:-3.3},{x,z:5.1}];if(routeFree(...r)){result.push({base:'caminando',route:cruces%2?[r[1],r[0]]:r,position:{...(cruces%2?r[1]:r[0])},model:[1,4,6,7,0,3][cruces],speed:1.5,cruza:true});cruces++;}}
 if(result.length!==36+6+6)throw new Error(`Se esperaban 48 NPC, encontrados ${result.length}`);
 return result;
}

/** Pose procedural "taparse los oídos": tras el mixer, mezcla brazos y antebrazos hacia la cabeza. Mixamo: eje X local dobla el codo. */
export const POSE_OIDOS=globalThis.__poseOidos??{brazo:[0,0,1.2],antebrazo:[0,0,-2]};
function taparOidos(a,w) {
 if(!a.huesos){const f=n=>a.root.getObjectByName(`mixamorig${n}`)??a.root.getObjectByName(`mixamorig:${n}`);a.huesos={LA:f('LeftArm'),LF:f('LeftForeArm'),RA:f('RightArm'),RF:f('RightForeArm')};}
 const h=a.huesos,P=globalThis.__poseOidos??POSE_OIDOS,e=new THREE.Euler(),q=new THREE.Quaternion(),id=new THREE.Quaternion();
 for(const [bone,rot,side] of [[h.LA,P.brazo,-1],[h.LF,P.antebrazo,-1],[h.RA,P.brazo,1],[h.RF,P.antebrazo,1]]){
  if(!bone)continue;e.set(rot[0],rot[1]*side,rot[2]*side,'XYZ');
  q.setFromEuler(e);bone.quaternion.multiply(id.clone().slerp(q,w));
 }
}
export async function createNPCs({scene,world,nearby,groundHeight,onVoice=()=>{}}) {
 const loader=new GLTFLoader(),loaded=await Promise.allSettled([...NPC_MODELS,'animaciones'].map(n=>loader.loadAsync(`/assets/circuito/gente_animada/ga_${n}.glb`)));
 if(loaded.some(r=>r.status==='rejected')){for(const r of loaded)if(r.status==='fulfilled')liberarEscena(r.value.scene);throw new Error('No se pudieron cargar los peatones o sus animaciones');}
 const originals=loaded.map(r=>r.value),clips=prepareNPCClips(originals.at(-1).animations),group=new THREE.Group();scene.add(group);
 let actors=[];
 try {
  actors=npcPlacements(world,nearby).map((placement,id)=>{
   const root=clone(originals[placement.model].scene);root.position.set(placement.position.x,placement.y??groundHeight(placement.position),placement.position.z);root.rotation.y=placement.yaw??0;group.add(root);
   const mixer=new THREE.AnimationMixer(root),actions=new Map(clips.map(c=>[c.name,mixer.clipAction(c)]));
   return {id,root,seated:placement.base==='sentado',position:root.position,placement,state:npcInitial(id,placement.base),mixer,actions,current:null,index:1%placement.route.length};
  });
 }catch(error){for(const o of originals)liberarEscena(o.scene);group.removeFromParent();throw error;}
 let lastHit=-Infinity,peakActive=0,updates=0,totalMs=0,maxMs=0;
 function animate(a,name,reduced,dt,bass) {
  if(name!==a.current){const action=a.actions.get(name);if(!action)throw new Error(`Falta clip NPC ${name}`);a.actions.get(a.current)?.fadeOut(.2);action.reset().fadeIn(.2).play();a.current=name;
   if(['sit','hit_to_body_01','greet_01'].includes(name)){action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;}else action.setLoop(THREE.LoopRepeat,Infinity);
   if(name==='sit'){action.time=action.getClip().duration;action.paused=true;}
  }
  const action=a.actions.get(a.current);if(a.current!=='sit')action.setEffectiveTimeScale(a.state.reaction==='bailar'&&a.state.music? .75+bass:1);
  if(!reduced)a.mixer.update(dt);else {
   for(const other of a.actions.values())if(other!==action)other.stop();
   action.stopFading().setEffectiveWeight(1);if(name!=='sit')action.time=Math.min(.4,action.getClip().duration);
   a.mixer.update(0);
  }
  if(a.state.state==='reaccion_musica'&&a.state.reaction==='oidos')taparOidos(a,Math.min(1,a.state.time/.4));
 }
 return {actors,
  interact(kind,player,yaw,now){if(kind==='hit'&&!hitAllowed(now,lastHit))return {accepted:false,target:null};if(kind==='hit')lastHit=now;
   const target=interactionTarget(player,yaw,actors);if(target){const previous=target.state;target.state=npcStep(previous,0,{type:kind});if(target.state.state==='saludo'||(target.state.state==='golpeado'&&previous.state!=='golpeado')){target.actions.get(target.current)?.stop();target.current=null;}target.threat={x:player.x,z:player.z};target.root.rotation.y=Math.atan2(player.x-target.position.x,player.z-target.position.z);}return {accepted:true,target:target?.id??null};},
  update(dt,{camera,car,bass=0,enabled=false,reduced=false,player=null,outside=false,carBox=null,carSpeed=0}) {
   const start=performance.now(),active=new Set(activeNPCs(actors,camera));peakActive=Math.max(peakActive,active.size);
   for(const a of actors){a.root.visible=active.has(a.id);const distance=Math.hypot(a.position.x-car.x,a.position.z-car.z);const previous=a.state.state;const pd=player?Math.hypot(a.position.x-player.x,a.position.z-player.z):Infinity;a.state=npcStep(a.state,dt,{bass,distance,enabled,playerDistance:pd,playerOutside:outside});
    // Atropello: el coche en marcha golpea a quien queda dentro de su caja (un poco ampliada).
    if(carBox&&Math.abs(carSpeed)>1&&a.state.state!=='golpeado'&&a.position.x>carBox.min.x-.7&&a.position.x<carBox.max.x+.7&&a.position.z>carBox.min.z-.7&&a.position.z<carBox.max.z+.7){a.state=npcStep(a.state,0,{type:'hit'});a.atropellado=1.2;a.empuje={x:Math.sign(a.position.x-(carBox.min.x+carBox.max.x)/2),z:Math.sign(a.position.z-(carBox.min.z+carBox.max.z)/2)};}
    if(a.atropellado>0){a.atropellado-=dt;const e=a.empuje;try{const n=mover(a.position,{x:e.x*6,z:e.z*6},dt,world.polygon,nearby(a.position),.25);a.position.x=n.x;a.position.z=n.z;}catch(error){if(!(error instanceof RangeError))throw error;a.atropellado=0;}} // el empuje del golpe respeta edificios: no atraviesa paredes
    if(a.state.state!==previous){const kind={atacando:'ataque',yendose:'furia',golpeado:'golpe'}[a.state.state];if(kind)onVoice(kind,a.position);}
    // La banca es un anclaje de pose, fuera de la navegación. Al levantarse se usa su punto libre.
    if(a.seated && a.state.state!=='sentado'){{const st=a.placement.stand??a.placement.position;a.position.set(st.x,groundHeight(st),st.z);}a.seated=false;}
    if(!a.seated && a.state.state==='sentado'){a.position.set(a.placement.position.x,a.placement.y,a.placement.position.z);a.seated=true;}
    if(a.state.state===a.placement.base && previous!==a.state.state && a.placement.yaw!==undefined)a.root.rotation.y=a.placement.yaw;
    const walking=a.state.state==='caminando',chase=a.state.state==='atacando'&&player,leave=a.state.state==='yendose'&&player,flee=a.state.state==='huyendo'||(a.state.music&&a.state.reaction==='alejarse');
    if(walking||flee||chase||leave){let target;
     if(walking){const next=waypointStep(a.position,a.placement.route,a.index,a.placement.speed??.7,dt);a.index=next.index;target=next.position;}
     else if(chase){const dx=player.x-a.position.x,dz=player.z-a.position.z,d=Math.hypot(dx,dz)||1,v=d>1.1?2.6:0;target={x:a.position.x+dx/d*v*dt,z:a.position.z+dz/d*v*dt};}
     else if(leave){const dx=a.position.x-player.x,dz=a.position.z-player.z,d=Math.hypot(dx,dz)||1;target={x:a.position.x+dx/d*1.7*dt,z:a.position.z+dz/d*1.7*dt};}
     else {const threat=a.state.state==='huyendo'?(a.threat??car):car;const dx=a.position.x-threat.x,dz=a.position.z-threat.z,d=Math.hypot(dx,dz)||1;target={x:a.position.x+dx/d*3*dt,z:a.position.z+dz/d*3*dt};}
     try {const next=mover(a.position,{x:(target.x-a.position.x)/dt,z:(target.z-a.position.z)/dt},dt,world.polygon,carBox?[...nearby(a.position),{type:'box',min:{x:carBox.min.x,z:carBox.min.z},max:{x:carBox.max.x,z:carBox.max.z}}]:nearby(a.position),.25);const dx=next.x-a.position.x,dz=next.z-a.position.z;if(Math.hypot(dx,dz)>1e-5)a.root.rotation.y=Math.atan2(dx,dz);a.position.x=next.x;a.position.z=next.z;a.position.y=groundHeight(a.position);}
     catch(error){if(error instanceof RangeError){
      // Si el coche lento alcanza al peatón no se le teletransporta: se le saca por el lado más cercano de la caja, a menos que ahí haya pared.
      let salio=false;if(carBox){const P=a.position,c={l:P.x-carBox.min.x,r:carBox.max.x-P.x,t:P.z-carBox.min.z,b:carBox.max.z-P.z},lado=Object.entries(c).sort((u,v)=>u[1]-v[1])[0][0],m=.6,
       dest={l:{x:carBox.min.x-m,z:P.z},r:{x:carBox.max.x+m,z:P.z},t:{x:P.x,z:carBox.min.z-m},b:{x:P.x,z:carBox.max.z+m}}[lado];
       if(c[lado]>=-.35&&dentroPoligono(dest,world.polygon,.28)&&!nearby(dest).some(o=>colision(dest,.25,o))){P.x=dest.x;P.z=dest.z;salio=true;}}
      if(!salio){a.state=npcInitial(a.id,a.placement.base);a.position.set(a.placement.position.x,a.placement.y??groundHeight(a.placement.position),a.placement.position.z);}}else throw error;}
    }else if(a.state.state==='reaccion_musica')a.root.rotation.y=Math.atan2(car.x-a.position.x,car.z-a.position.z);
    if(active.has(a.id))animate(a,npcClip(a.state),reduced,dt,bass);
   }
   // Separación entre peatones: si dos quedan a menos de 0,45 m se apartan a partes iguales (los sentados y los que están en el suelo no se mueven).
   const vivos=actors.filter(a=>a.root.visible&&!a.seated);
   for(let i=0;i<vivos.length;i++)for(let j=i+1;j<vivos.length;j++){const p=vivos[i].position,q=vivos[j].position;let dx=q.x-p.x,dz=q.z-p.z;const d=Math.hypot(dx,dz);
    if(d<.45){if(d<1e-6){dx=1;dz=0;}else{dx/=d;dz/=d;}const m=(.45-Math.min(d,.45))/2+.002,pa={x:p.x-dx*m,z:p.z-dz*m},qa={x:q.x+dx*m,z:q.z+dz*m};
     const empuja=(pos,dest)=>{try{const obst=carBox?[...nearby(pos),{type:'box',min:{x:carBox.min.x,z:carBox.min.z},max:{x:carBox.max.x,z:carBox.max.z}}]:nearby(pos);const n=mover(pos,{x:(dest.x-pos.x)/.1,z:(dest.z-pos.z)/.1},.1,world.polygon,obst,.25);pos.x=n.x;pos.z=n.z;}catch(error){if(!(error instanceof RangeError))throw error;}}; // misma navegación que el paseo: respeta edificios, coche y polígono
     empuja(p,pa);empuja(q,qa);}}
   const ms=performance.now()-start;updates++;totalMs+=ms;maxMs=Math.max(maxMs,ms);return {active:active.size,peakActive,updates,meanMs:totalMs/updates,maxMs};
  },
  reset(){lastHit=-Infinity;for(const a of actors){a.atropellado=0;a.empuje=null;a.state=npcInitial(a.id,a.placement.base);a.seated=a.placement.base==='sentado';a.index=1%a.placement.route.length;a.position.set(a.placement.position.x,a.placement.y??groundHeight(a.placement.position),a.placement.position.z);a.root.rotation.y=a.placement.yaw??0;a.mixer.stopAllAction();a.current=null;}},
  dispose(){for(const a of actors){a.mixer.stopAllAction();a.mixer.uncacheRoot(a.root);a.root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});}group.clear();group.removeFromParent();for(const o of originals)liberarEscena(o.scene);}
 };
}
