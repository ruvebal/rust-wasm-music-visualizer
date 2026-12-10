import {dentroPoligono,colision,deltaSeguro} from './player-controller.js';
const finite = v => Number.isFinite(v)?v:0;
export const vehicleInitial = (x=14,z=2,yaw=-Math.PI/2) => ({x:finite(x),z:finite(z),yaw:finite(yaw),speed:0,steer:0,blocked:false});
/** Huella real del Tsuru (ancho 2,15 m, largo 5,04 m tras escalar x1,2): rejilla de 3x9 puntos de 25 cm de radio.
 *  Antes eran tres discos de 1,1 m y las esquinas delanteras/traseras (hasta 40 cm) atravesaban las fachadas. */
const HUELLA=[-.82,0,.82].flatMap(l=>Array.from({length:9},(_,i)=>[l,-2.3+i*.575]));
export function vehicleFits(s,polygon,obstacles=[]) {
  if(!s||![s.x,s.z,s.yaw].every(Number.isFinite)||!Array.isArray(obstacles))return false;
  const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw);
  return HUELLA.every(([lat,lon])=>{
    // «adelante» del coche es (-sin,-cos); «derecha» es (cos,-sin).
    const p={x:s.x-sn*lon+cs*lat,z:s.z-cs*lon-sn*lat};
    return dentroPoligono(p,polygon,.25)&&!obstacles.some(o=>colision(p,.25,o));
  });
}
export function vehicleStep(s,input={},dt,polygon,obstacles=[]) {
  if(!s||!['x','z','yaw','speed','steer'].every(k=>Number.isFinite(s[k]))||!input)return s;
  const time=deltaSeguro(dt);if(!time)return s;
  const throttle=Number(input.forward===true)-Number(input.back===true);
  let speed=s.speed;
  if(input.handbrake===true) speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-16*time);
  else if(throttle && speed*throttle<0)speed=Math.sign(speed)*Math.max(0,Math.abs(speed)-10*time);
  else speed+=throttle*5*time;
  speed*=Math.exp(-(.35+(throttle?0:1))*time);speed=Math.max(-5,Math.min(16,speed));
  const limit=.55/(1+Math.abs(speed)/9),target=(Number(input.left===true)-Number(input.right===true))*limit;
  const steer=s.steer+(target-s.steer)*(1-Math.exp(-9*time));
  const yawDelta=speed/2.5*Math.tan(steer)*time;
  const steps=Math.max(1,Math.ceil((Math.abs(speed)*time+Math.abs(yawDelta)*2.2)/.05));
  let result={...s,speed,steer,blocked:false};
  for(let i=0;i<steps;i++) {
    const yaw=result.yaw+yawDelta/steps;
    const next={...result,yaw,x:result.x-Math.sin(yaw)*speed*time/steps,z:result.z-Math.cos(yaw)*speed*time/steps};
    if(!vehicleFits(next,polygon,obstacles))return {...result,speed:0,blocked:true};
    result=next;
  }
  return result;
}
