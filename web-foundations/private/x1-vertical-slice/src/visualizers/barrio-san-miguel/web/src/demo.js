import * as THREE from 'three';
import { crearControlador } from './car-controller.js';
import { crearBlast } from './blast.js';
import { conectarControles } from './controls.js';

const element=id=>document.getElementById(id);
const live=element('estado'), container=element('escena'), preference=matchMedia('(prefers-reduced-motion: reduce)');
let renderer, controller, audio, oscillator, blast, unbind, frame, observer, closed=false;
const scene=new THREE.Scene(); scene.background=new THREE.Color(0xfafafa);
const camera=new THREE.PerspectiveCamera(45,1,0.1,100); camera.position.set(-5,3,6); camera.lookAt(0,0.7,0);
scene.add(new THREE.HemisphereLight(0xffffff,0x555555,3));
const light=new THREE.DirectionalLight(0xffffff,3); light.position.set(-3,6,2); scene.add(light);
function motionChanged() {controller?.setReducedMotion(preference.matches);}
function cleanup() {
  if(closed)return;closed=true;cancelAnimationFrame(frame);unbind?.();observer?.disconnect();
  preference.removeEventListener('change',motionChanged);controller?.dispose();
  if(oscillator) oscillator.stop();
  blast?.dispose();oscillator?.disconnect();if(audio) void audio.close().catch(()=>{});
  renderer?.dispose();renderer?.domElement.remove();
  window.removeEventListener('pagehide',cleanup);
}
window.addEventListener('pagehide',cleanup);
try {
  renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  container.append(renderer.domElement);
  observer=new ResizeObserver(()=>{
    const width=container.clientWidth,height=container.clientHeight;
    renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();
  });observer.observe(container);
  controller=await crearControlador({scene,live,reducedMotion:preference.matches});
  if(closed) {controller.dispose();} else {
    preference.addEventListener('change',motionChanged);
    async function dispatch(event) {
      try {
        if(event==='interactuar' || event==='musica') {
          if(!audio) {
            audio=new AudioContext();oscillator=audio.createOscillator();oscillator.type='sine';oscillator.frequency.value=80;
            blast=crearBlast(audio,oscillator);blast.setControlVolumen(Number(element('volumen').value));
            oscillator.start();controller.setBlast(blast);
          }
          if(audio.state==='suspended') await audio.resume();
        }
        if(!closed) controller.dispatch(event);
      } catch(error) {if(!closed)live.textContent=`No se pudo activar el audio: ${error.message}`;}
    }
    unbind=conectarControles({target:window,interactuar:element('interactuar'),musica:element('musica'),reset:element('reset'),silenciar:element('silenciar'),volumen:element('volumen'),dispatch,onVolume:value=>blast?.setControlVolumen(value)});
    element('controles').disabled=false;
    let last=performance.now();
    const render=now=>{if(closed)return;controller.update((now-last)/1000);last=now;renderer.render(scene,camera);frame=requestAnimationFrame(render);};
    frame=requestAnimationFrame(render);
  }
} catch(error) {cleanup();live.textContent=`No se pudo iniciar la prueba: ${error.message}`;}
