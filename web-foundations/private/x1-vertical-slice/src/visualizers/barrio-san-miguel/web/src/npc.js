import {bounded} from './wasm-audio.js';
export const BASE_STATES = ['caminando','hablando','sentado','vendiendo'];
export const STATES = [...BASE_STATES,'reaccion_musica','saludo','golpeado','huyendo','enfadado','atacando','yendose'];
export const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.z);
export function npcInitial(id = 0, base = 'caminando') {
  return {id:Number.isInteger(id)?id:0,base:BASE_STATES.includes(base)?base:'caminando',state:BASE_STATES.includes(base)?base:'caminando',time:0,mood:1,music:false,reaction:'mirar',seed:((id+1)*2654435761)>>>0};
}
const valid = s => s && STATES.includes(s.state) && BASE_STATES.includes(s.base) && Number.isFinite(s.time) && s.time>=0 && Number.isFinite(s.mood) && Number.isInteger(s.seed);
export function musicReaction(active, bass, distance, enabled = true) {
  if (!enabled || !Number.isFinite(bass) || !Number.isFinite(distance) || distance < 0) return false;
  const intensity = bounded(bass) / (1 + (distance / 12) ** 2);
  return active === true ? intensity > .16 : intensity >= .28;
}
export function npcStep(s, dt, event = {}) {
  if (!valid(s) || !Number.isFinite(dt) || dt<0 || !event || typeof event!=='object') return s;
  if(event.type==='reset')return npcInitial(s.id,s.base);
  const time=s.time+Math.min(dt,.1), music=musicReaction(s.music,event.bass,event.distance,event.enabled);
  const enter=(state,extra={})=>({...s,state,time:0,music,...extra});
  if(event.type==='hit' && s.state!=='golpeado')return enter('golpeado',{mood:Math.max(0,s.mood-.35),seed:(Math.imul(s.seed,1664525)+1013904223)>>>0});
  if(s.state==='golpeado')return time>=1.292?enter(s.seed%2?'huyendo':'enfadado'):{...s,time};
  if(['huyendo','enfadado'].includes(s.state))return time>=5?enter(s.base):{...s,time};
  if(event.type==='greet')return enter('saludo');
  if(s.state==='saludo')return time>=3.5?enter(s.base):{...s,time};
  // Enojados por la música: uno de cada cinco va a por Andrea si está fuera del coche, intenta golpearla y se marcha furioso.
  if(s.state==='atacando')return time>=9||(Number.isFinite(event.playerDistance)&&event.playerDistance<1.3&&time>=2.4)?enter('yendose',{music:false}):{...s,time,music};
  if(s.state==='yendose')return time>=7?enter(s.base,{music:false,atacado:true}):{...s,time};
  if(music&&!s.atacado&&event.playerOutside===true&&Number.isFinite(event.playerDistance)&&event.playerDistance<30&&Math.abs(s.id)%5===4&&s.time>=0)return enter('atacando');
  if(music) return {...s,state:'reaccion_musica',time:s.state==='reaccion_musica'?time:0,music,reaction:['mirar','oidos','bailar','alejarse','enojarse'][Math.abs(s.id)%5]};
  return s.state==='reaccion_musica'?enter(s.base):{...s,time,music};
}
export function npcClip(s) {
  if(!valid(s))return 'quieto';
  if(s.state==='reaccion_musica')return {mirar:'look_around',oidos:'quejarse',bailar:s.id%2?'caja':'saludo_2',alejarse:'caminar',enojarse:'quejarse'}[s.reaction]??'quieto';
  return {caminando:'caminar',hablando:Math.floor(s.time/8)%2?'quejarse':'look_around',sentado:'sit',vendiendo:Math.floor(s.time/8)%2?'saludo_1':'quieto',saludo:'greet_01',golpeado:'hit_to_body_01',huyendo:'correr',atacando:Math.floor(s.time*1.2)%2?'angry_02':'correr',yendose:s.time<3?'enfadada':'caminar',enfadado:s.id%2?'angry_02':'enfadada'}[s.state];
}
/** Andrea mira hacia +Z local. Menor distancia válida, frente ±50°, alcance estricto. */
export function interactionTarget(player, yaw, npcs, reach = 1.6) {
  if(!point(player)||!Number.isFinite(yaw)||!Array.isArray(npcs)||!Number.isFinite(reach)||reach<=0)return null;
  return npcs.map(n=>({npc:n,d:point(n?.position)?Math.hypot(n.position.x-player.x,n.position.z-player.z):Infinity}))
    .filter(({npc,d})=>d>1e-6&&d<reach&&((npc.position.x-player.x)*Math.sin(yaw)+(npc.position.z-player.z)*Math.cos(yaw))/d>=Math.cos(50*Math.PI/180)-1e-12)
    .sort((a,b)=>a.d-b.d)[0]?.npc??null;
}
export function hitAllowed(now,last = -Infinity) {return Number.isFinite(now)&&now>=0&&(last===-Infinity||(Number.isFinite(last)&&now-last>=.6-1e-9));}
export function activeNPCs(npcs, camera) {
  if(!Array.isArray(npcs)||!point(camera))return [];
  return npcs.filter(n=>point(n?.position)).map(n=>({id:n.id,d:Math.hypot(n.position.x-camera.x,n.position.z-camera.z)})).filter(n=>n.d<=45).sort((a,b)=>a.d-b.d||a.id-b.id).slice(0,20).map(n=>n.id);
}
export function waypointStep(position, route, index, speed, dt) {
  if(!point(position)||!Array.isArray(route)||!route.length||!route.every(point)||!Number.isInteger(index)||index<0||index>=route.length||!Number.isFinite(speed)||speed<0||!Number.isFinite(dt)||dt<=0)return {position,index};
  const target=route[index],dx=target.x-position.x,dz=target.z-position.z,d=Math.hypot(dx,dz),step=Math.min(d,speed*Math.min(.1,dt));
  return {position:d?{x:position.x+dx/d*step,z:position.z+dz/d*step}:{...position},index:d<=step+1e-8?(index+1)%route.length:index};
}
