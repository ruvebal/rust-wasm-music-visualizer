import {inicial,transicion,avanzar} from './car-state.js';
import {deltaSeguro} from './player-controller.js';
import {duracionTransicion} from './camera-rig.js';
const phases=['outside','approach','turn','opening','sitting','inside','exitOpening','exiting'];
export function secuenciaInicial() {return {car:inicial(),phase:'outside',elapsed:0,holdDoor:false};}
function valid(s) {
  return s && phases.includes(s.phase) && Number.isFinite(s.elapsed) && s.elapsed>=0 && typeof s.holdDoor==='boolean' &&
    s.car && transicion(s.car,'reset')!==s.car;
}
export function eventoSecuencia(s,event,distance) {
  if(!valid(s)) return s;
  if(event==='reset') return secuenciaInicial();
  const car=transicion(s.car,event,distance);
  if(car===s.car) return s;
  let phase=s.phase;
  if(car.estado==='acercandose' && s.car.estado!==car.estado) phase='approach';
  if(car.estado==='bajando' && s.car.estado!==car.estado) phase='exitOpening';
  return {...s,car,phase,holdDoor:phase==='outside'?s.holdDoor:false,elapsed:phase===s.phase?s.elapsed:0};
}
/** Señales geométricas vienen del movimiento validado; el tiempo por sí solo no significa llegada. */
export function avanzarSecuencia(s,dt,{arrived=false,distance=0,duration=0,reducedMotion=false}={}) {
  if(!valid(s)) return s;
  const time=deltaSeguro(dt);if(!time) return s;
  if(!Number.isFinite(distance)||distance<0||!Number.isFinite(duration)||duration<=0) return s;
  const elapsed=s.elapsed+time;let next={...s,elapsed};
  const phase=(name,car=s.car)=>({...next,phase:name,elapsed:0,car});
  if(s.phase==='approach' && arrived) next=phase('turn');
  else if(s.phase==='turn' && elapsed>=.25) next=phase('opening',avanzar(s.car));
  else if(s.phase==='opening' && elapsed>=.6) next=phase('sitting');
  else if(s.phase==='sitting' && elapsed>=duration) next=phase('inside',avanzar(s.car));
  else if(s.phase==='exitOpening' && elapsed>=Math.max(.6,duracionTransicion(reducedMotion))) next=phase('exiting');
  else if(s.phase==='exiting' && arrived) {
    let car=avanzar(s.car);
    if(s.car.volumen>0) car=transicion(car,'musica');
    next={...phase('outside',car),holdDoor:true};
  }
  if(next.phase==='outside' && distance>3 && next.car.estado!=='fuera_musica') next.holdDoor=false;
  return next;
}
export function vistaSecuencia(s) {
  if(!valid(s)) throw new TypeError('Secuencia inválida');
  return {
    cameraMode:s.phase==='inside'?'first':'third',
    visible:!['inside','exitOpening'].includes(s.phase),
    canWalk:s.phase==='outside' && s.car.estado==='fuera',
    doors:s.car.puertas || (s.phase==='outside' && s.holdDoor?1:0),
    animation:s.phase==='sitting'?'abrir_puerta_sentarse':['approach','exiting'].includes(s.phase)?'caminar':'quieto'
  };
}
export function mensajeSecuencia(s) {
  const messages={approach:'Andrea camina hacia la puerta del conductor.',turn:'Andrea gira hacia el Tsuru.',opening:'Abriendo las puertas.',sitting:'Andrea se sienta en el Tsuru.',inside:'Dentro del Tsuru. E para bajar; M cambia la música.',exitOpening:'Abriendo las puertas para bajar.',exiting:'Andrea sale del Tsuru.'};
  if(s.phase!=='outside') return messages[s.phase];
  return s.car.estado==='fuera_musica'?'Fuera del Tsuru, música activa y puertas arriba. M para caminar.':s.holdDoor?'Fuera del Tsuru. Las puertas cerrarán al alejarte más de 3 metros.':'Fuera del Tsuru. Acércate a la puerta y pulsa E.';
}
