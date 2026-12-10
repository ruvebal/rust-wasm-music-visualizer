import * as THREE from 'three';
import {deltaSeguro} from './player-controller.js';
const rad=Math.PI/180;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const duracionTransicion = reduced => reduced ? 0.3 : 0.8;
export const easeInOut = t => {const x=Number.isFinite(t)?clamp(t,0,1):0;return x*x*(3-2*x);};
export function limitarMirada(yaw, pitch, mode='third') {
  const y=Number.isFinite(yaw)?yaw:0, p=Number.isFinite(pitch)?pitch:0;
  return {yaw:mode==='first'?clamp(y,-100*rad,100*rad):Math.atan2(Math.sin(y),Math.cos(y)),
    pitch:clamp(p,mode==='first'?-45*rad:-10*rad,mode==='first'?45*rad:60*rad)};
}
function validVector(v) {return v?.isVector3 && [v.x,v.y,v.z].every(Number.isFinite);}
function validPose(p) {return validVector(p?.position) && p?.quaternion?.isQuaternion && p.quaternion.toArray().every(Number.isFinite) && p.quaternion.lengthSq()>1e-12;}
export function interpolarPose(from,to,t) {
  if(!validPose(from)||!validPose(to)) throw new TypeError('Pose de cámara inválida');
  const f=easeInOut(t);
  return {position:from.position.clone().lerp(to.position,f),quaternion:from.quaternion.clone().normalize().slerp(to.quaternion.clone().normalize(),f)};
}
/** Raycast del anclaje al ojo. La lista admite grupos; solo mallas userData.solid participan. */
export function evitarParedes(anchor,desired,solids=[],clearance=0.15) {
  if(!validVector(anchor)||!validVector(desired)||!Array.isArray(solids)||!Number.isFinite(clearance)||clearance<0) throw new TypeError('Colisión de cámara inválida');
  const direction=desired.clone().sub(anchor), length=direction.length();
  if(length<1e-8) return desired.clone();
  const ray=new THREE.Raycaster(anchor,direction.normalize(),0,length+clearance);
  const hit=ray.intersectObjects(solids,true).find(h=>h.object.userData.solid===true && h.object.visible);
  return hit ? anchor.clone().addScaledVector(direction,Math.max(0,Math.min(length,hit.distance-clearance))) : desired.clone();
}
/** Las cajas están en coordenadas locales del coche y ya incorporan TRS del GLB. */
export function calcularAnclajes({wheel,seat,dashboard,door,headrest}) {
  for(const box of [wheel,seat,dashboard,door,headrest]) if(!box?.isBox3 || box.isEmpty() || !validVector(box.min)||!validVector(box.max)) throw new TypeError('Medidas del Tsuru inválidas');
  const wc=wheel.getCenter(new THREE.Vector3()), sc=seat.getCenter(new THREE.Vector3());
  // Ojos a la altura superior del reposacabezas + 5 cm, 20 cm delante de su borde frontal.
  const eye=new THREE.Vector3(clamp(wc.x,seat.min.x+0.08,seat.max.x-0.08),
    Math.max(headrest.max.y+0.05,wheel.max.y+0.06),
    Math.max(headrest.min.z-0.20,dashboard.max.z+0.18));
  const stop=new THREE.Vector3(door.min.x-0.45,0,(door.min.z+door.max.z)/2);
  return {eye,stop,seat:new THREE.Vector3(sc.x,0,eye.z),exit:stop.clone().add(new THREE.Vector3(-0.9,0,0))};
}
export function posePrimera(eye,carQuaternion,look,shake={},reduced=false) {
  if(!validVector(eye)||!carQuaternion?.isQuaternion||!carQuaternion.toArray().every(Number.isFinite)) throw new TypeError('Anclaje de cámara inválido');
  const angles=limitarMirada(look?.yaw,look?.pitch,'first');
  const factor=reduced?0:0.4;
  const value=k=>Number.isFinite(shake[k])?shake[k]*factor:0;
  return {position:eye.clone().add(new THREE.Vector3(0,value('y'),0).applyQuaternion(carQuaternion)),
    quaternion:carQuaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(angles.pitch+value('rotX'),angles.yaw,value('rotZ'),'YXZ')))};
}
export function crearRig(camera,{solids=[],reducedMotion=false,carSolids=null}={}) {
  const entorno=carSolids?solids.filter(o=>!carSolids.has(o)):solids;
  let mode='third', transition=null, initialized=false;
  const neutralPitch=Math.atan2(.6,3.2);
  let orbit={yaw:0,pitch:neutralPitch}, targetOrbit={...orbit}, look={yaw:0,pitch:0}, targetLook={...look};
  let followed=null;
  function pose() {return {position:camera.position.clone(),quaternion:camera.quaternion.clone()};}
  let escala=1;
  return {
    get mode(){return mode;},
    get yaw(){return new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ').y;},
    setReducedMotion(value) {
      reducedMotion=Boolean(value);
      if(transition)transition={from:pose(),elapsed:0,duration:duracionTransicion(reducedMotion)};
    },
    orbit(dx,dy) {
      if(!Number.isFinite(dx)||!Number.isFinite(dy)) return;
      if(mode==='first') targetLook=limitarMirada(targetLook.yaw-dx,targetLook.pitch-dy,'first');
      else targetOrbit=limitarMirada(targetOrbit.yaw-dx,targetOrbit.pitch+dy);
    },
    setOrbit(yaw,pitch) {if(Number.isFinite(yaw)&&Number.isFinite(pitch)){targetOrbit=limitarMirada(yaw,pitch);if(reducedMotion)orbit={...targetOrbit};}},
    setEscala(k) {if(Number.isFinite(k)&&k>0)escala=k;},
    toggleFront() {
      if(mode!=='third')return;
      targetOrbit=limitarMirada(targetOrbit.yaw+Math.PI,targetOrbit.pitch);
      if(reducedMotion)orbit={...targetOrbit};
    },
    setMode(next) {
      if(!['third','first'].includes(next)||mode===next) return;
      transition={from:pose(),elapsed:0,duration:duracionTransicion(reducedMotion)};
      mode=next;
      if(next==='first') {look={yaw:0,pitch:0};targetLook={...look};}
    },
    reset(yaw=0) {mode='third';transition=null;initialized=false;followed=null;orbit=limitarMirada(yaw,neutralPitch);targetOrbit={...orbit};look={yaw:0,pitch:0};targetLook={...look};},
    update(dt,{player,eye,carQuaternion,shake={}}) {
      const time=deltaSeguro(dt);
      if(!validVector(player)) throw new TypeError('Anclaje de jugador inválido');
      const alpha=1-Math.exp(-12*time);
      const smooth=(current,target)=>({yaw:current.yaw+Math.atan2(Math.sin(target.yaw-current.yaw),Math.cos(target.yaw-current.yaw))*alpha,pitch:THREE.MathUtils.lerp(current.pitch,target.pitch,alpha)});
      orbit=smooth(orbit,targetOrbit);
      // Primera persona no envuelve ±100°: nunca cruza por detrás al invertir la mirada.
      look={yaw:THREE.MathUtils.lerp(look.yaw,targetLook.yaw,alpha),pitch:THREE.MathUtils.lerp(look.pitch,targetLook.pitch,alpha)};
      followed=followed ? followed.lerp(player,1-Math.exp(-10*time)) : player.clone();
      let target;
      if(mode==='first') target=posePrimera(eye,carQuaternion,look,shake,reducedMotion);
      else {
        const anchor=followed.clone().add(new THREE.Vector3(0,1.0,0));
        const radius=Math.hypot(.6,3.2)*escala;
        const offset=new THREE.Vector3(Math.sin(orbit.yaw)*Math.cos(orbit.pitch)*radius,Math.sin(orbit.pitch)*radius,Math.cos(orbit.yaw)*Math.cos(orbit.pitch)*radius);
        const desired=anchor.clone().add(offset);desired.y=Math.max(0.18,desired.y);
        const position=evitarParedes(anchor,desired,escala>1.2?entorno:solids);
        const matrix=new THREE.Matrix4().lookAt(position,anchor,new THREE.Vector3(0,1,0));
        target={position,quaternion:new THREE.Quaternion().setFromRotationMatrix(matrix)};
      }
      if(!initialized) {initialized=true;camera.position.copy(target.position);camera.quaternion.copy(target.quaternion);}
      if(transition) {
        transition.elapsed+=time;
        target=interpolarPose(transition.from,target,transition.elapsed/transition.duration);
        if(transition.elapsed>=transition.duration-1e-9) transition=null;
      }
      camera.position.copy(target.position);camera.quaternion.copy(target.quaternion);
      return pose();
    }
  };
}
