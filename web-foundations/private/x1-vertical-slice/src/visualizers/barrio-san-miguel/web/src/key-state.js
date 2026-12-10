import * as doors from './door-anim.js';
export const keyInitial = () => ({unlocked:false,angle:doors.inicial()});
export function turnKey(s,distance) {
  if(!s || typeof s.unlocked!=='boolean'||s.unlocked||!Number.isFinite(distance)||distance<0||distance>=3)return s;
  return {...s,unlocked:true};
}
export function keyStep(s,dt,reduced=false,open=s?.unlocked) {
  if(!s)return keyInitial();
  return {...s,angle:doors.step(s.angle,open?1:0,dt,reduced)};
}
export function keyAngles(s) {const a=Number.isFinite(s?.angle?.angulo)?s.angle.angulo:0;return {left:a,right:a,hood:a*55/65};}
