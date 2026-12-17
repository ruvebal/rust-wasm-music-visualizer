import * as THREE from 'three';

export const WALK_SPEED = 1.4, RUN_SPEED = 3.8, PLAYER_RADIUS = 0.25;
const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.z);
export const deltaSeguro = dt => Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;

/** Velocidad en XZ; yaw=0 mira hacia -Z. Diagonal normalizada. */
export function velocidad(input = {}, yaw = 0) {
  if (!input || !Number.isFinite(yaw)) return {x: 0, z: 0};
  const x = Number(input.right === true) - Number(input.left === true);
  const z = Number(input.back === true) - Number(input.forward === true);
  const length = Math.hypot(x, z);
  const speed = input.run === true ? RUN_SPEED : WALK_SPEED;
  if (!length) return {x: 0, z: 0};
  return {x: (x * Math.cos(yaw) + z * Math.sin(yaw)) / length * speed,
    z: (z * Math.cos(yaw) - x * Math.sin(yaw)) / length * speed};
}
export function orientacion(v, previous = 0) {
  const fallback = Number.isFinite(previous) ? previous : 0;
  return point(v) && Math.hypot(v.x, v.z) > 1e-6 ? Math.atan2(v.x, v.z) : fallback;
}
export function animacionVelocidad(speed) {
  return !Number.isFinite(speed) || speed < 0.05 ? 'quieto' : speed > WALK_SPEED + 0.1 ? 'correr' : 'caminar';
}
function segmentoDistancia(p, a, b) {
  const dx = b.x-a.x, dz = b.z-a.z, length = dx*dx+dz*dz;
  const t = length ? Math.max(0, Math.min(1, ((p.x-a.x)*dx+(p.z-a.z)*dz)/length)) : 0;
  return Math.hypot(p.x-a.x-t*dx, p.z-a.z-t*dz);
}
function validarPoligono(polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3 || !polygon.every(point)) throw new TypeError('Polígono navegable inválido');
  const area = polygon.reduce((sum, p, i) => {const q = polygon[(i+1)%polygon.length]; return sum+p.x*q.z-q.x*p.z;}, 0);
  if (Math.abs(area) < 1e-8) throw new RangeError('Polígono sin superficie');
}
/** Incluye el borde para radio cero; con radio exige distancia a todos los segmentos. */
export function dentroPoligono(p, polygon, radius = 0) {
  validarPoligono(polygon);
  if (!point(p) || !Number.isFinite(radius) || radius < 0) return false;
  let inside = false, edge = Infinity;
  for (let i=0, j=polygon.length-1; i<polygon.length; j=i++) {
    const a=polygon[j], b=polygon[i];
    edge=Math.min(edge, segmentoDistancia(p,a,b));
    if ((a.z>p.z)!==(b.z>p.z) && p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x) inside=!inside;
  }
  return (inside || edge<1e-9) && edge+1e-9>=radius;
}
function validarObstaculo(o) {
  if (o?.type === 'box' && point(o.min) && point(o.max) && o.min.x<=o.max.x && o.min.z<=o.max.z) return;
  if (o?.type === 'cylinder' && point(o.center) && Number.isFinite(o.radius) && o.radius>=0) return;
  throw new TypeError('Obstáculo inválido');
}
export function colision(p, radius, obstacle) {
  validarObstaculo(obstacle);
  if (!point(p) || !Number.isFinite(radius) || radius<0) throw new TypeError('Cuerpo inválido');
  if (obstacle.type==='cylinder') return Math.hypot(p.x-obstacle.center.x,p.z-obstacle.center.z)<radius+obstacle.radius;
  const x=Math.max(obstacle.min.x,Math.min(obstacle.max.x,p.x));
  const z=Math.max(obstacle.min.z,Math.min(obstacle.max.z,p.z));
  return Math.hypot(p.x-x,p.z-z)<radius || (p.x>x-1e-9 && p.x<x+1e-9 && p.z>z-1e-9 && p.z<z+1e-9);
}
/** Subpasos de hasta 5 cm, con deslizamiento por ejes. No muta entradas. */
export function mover(position, velocity, dt, polygon, obstacles = [], radius = PLAYER_RADIUS) {
  validarPoligono(polygon);
  if (!Array.isArray(obstacles)) throw new TypeError('Lista de obstáculos inválida');
  obstacles.forEach(validarObstaculo);
  if (!point(position) || !Number.isFinite(radius) || radius<=0) throw new TypeError('Jugador inválido');
  const valid = p => dentroPoligono(p,polygon,radius) && !obstacles.some(o=>colision(p,radius,o));
  if (!valid(position)) throw new RangeError('Jugador fuera de la zona libre');
  let result={x:position.x,z:position.z};
  const time=deltaSeguro(dt);
  if (!point(velocity) || !time) return result;
  const speed=Math.hypot(velocity.x,velocity.z);
  const scale=speed>RUN_SPEED ? RUN_SPEED/speed : 1;
  const dx=velocity.x*scale*time, dz=velocity.z*scale*time;
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.min(0.05,radius/2)));
  for (let i=0;i<count;i++) {
    const both={x:result.x+dx/count,z:result.z+dz/count};
    if (valid(both)) {result=both;continue;}
    const x={x:both.x,z:result.z}; if(valid(x)) result=x;
    const z={x:result.x,z:both.z}; if(valid(z)) result=z;
  }
  return result;
}
/** Quita desplazamiento XZ del hueso raíz de locomoción; conserva el movimiento vertical. */
export function prepararClips(clips) {
  const result=clips.map(clip=>clip.clone());
  for(const name of ['caminar','correr','abrir_puerta_sentarse']) {
    const clip=result.find(c=>c.name===name);
    if(!clip) throw new Error(`Falta clip ${name}`);
    for(const track of clip.tracks) if(/Hips\.position$/.test(track.name)) {
      for(let i=0;i<track.values.length;i+=3) {track.values[i]=0;track.values[i+2]=0;}
    }
  }
  // Gestos in situ: no desplazar al personaje fuera de su cápsula.
  for(const clip of result)for(const track of clip.tracks)if(/Hips\.position$/.test(track.name)) {
    for(let i=0;i<track.values.length;i+=3){track.values[i]=0;track.values[i+2]=0;}
  }
  const wave=result.find(c=>c.name==='saludo_1');
  if(wave){const key=THREE.AnimationUtils.subclip(wave,'llave',0,24,30);result.push(key);}
  const walk=result.find(c=>c.name==='caminar');
  const idle=walk.clone(); idle.name='quieto'; idle.duration=1;
  for(const track of idle.tracks) {
    const size=track.getValueSize();
    track.times=new Float32Array([0,1]);
    track.values=new Float32Array([...track.values.slice(0,size),...track.values.slice(0,size)]);
  }
  return [...result,idle];
}
export function crearAnimador(root, clips) {
  const mixer=new THREE.AnimationMixer(root);
  const prepared=prepararClips(clips);
  const actions=new Map(prepared.map(c=>[c.name,mixer.clipAction(c)]));
  let current=null, name=null;
  return {
    duration: prepared.find(c=>c.name==='abrir_puerta_sentarse').duration,
    play(next,restart=false) {
      if(next===name && !restart) return;
      const action=actions.get(next); if(!action) throw new Error(`Animación desconocida: ${next}`);
      current?.fadeOut(0.25); action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
      action.setLoop(next==='abrir_puerta_sentarse'?THREE.LoopOnce:THREE.LoopRepeat, next==='abrir_puerta_sentarse'?1:Infinity);
      action.clampWhenFinished=true; action.fadeIn(0.25).play(); current=action;name=next;
    },
    update(dt,reduced=false) {
      if(reduced && current){
        for(const action of actions.values())if(action!==current)action.stop();
        current.stopFading().setEffectiveWeight(1);
        current.time=name==='abrir_puerta_sentarse'?current.getClip().duration:Math.min(.4,current.getClip().duration);
        mixer.update(0);
      }else mixer.update(deltaSeguro(dt));
    },
    reset() {mixer.stopAllAction();current=null;name=null;},
    dispose() {mixer.stopAllAction();mixer.uncacheRoot(root);}
  };
}
