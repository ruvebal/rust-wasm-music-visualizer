import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { inicial, transicion, avanzar, mensaje } from './car-state.js';
import * as doors from './door-anim.js';
import { crearShake } from './shake.js';

function liberar(root) {
  const textures=new Set(), materials=new Set(), geometries=new Set();
  root.traverse(o=>{
    if(o.geometry) geometries.add(o.geometry);
    for(const m of o.material ? (Array.isArray(o.material)?o.material:[o.material]) : []) {
      materials.add(m); for(const v of Object.values(m)) if(v?.isTexture) textures.add(v);
    }
  });
  for(const resource of [...textures,...materials,...geometries]) resource.dispose();
  root.removeFromParent();
}
/** El consumidor llama update(dt) desde su RAF y dispose() al desmontar. */
export async function crearControlador({scene, live, blast=null, reducedMotion=false,
  carUrl='/assets/coche_final/tsuru.glb', characterUrl='/assets/personaje/andrea.glb'} = {}) {
  const loader=new GLTFLoader();
  const loaded=await Promise.allSettled([loader.loadAsync(carUrl),loader.loadAsync(characterUrl)]);
  if(loaded.some(r=>r.status==='rejected')) {
    for(const r of loaded) if(r.status==='fulfilled') liberar(r.value.scene);
    throw new Error('No se pudieron cargar el Tsuru y Andrea', {cause:loaded.find(r=>r.status==='rejected').reason});
  }
  const [car, character]=loaded.map(r=>r.value);
  const root=car.scene.getObjectByName('tsuru');
  const node=name=>car.scene.getObjectByName(name);
  const required=['carroceria','puerta_izq','puerta_der','bisagra_izq','bisagra_der','capo','cono_puerta_izq','cono_puerta_der','cono_trasero_izq','cono_trasero_der'];
  const missing=required.filter(name=>!node(name));
  for(const name of ['caminar','subir_tsuru','abrir_puerta_sentarse']) if(!character.animations.some(c=>c.name===name)) missing.push(name);
  if(!root || missing.length) {
    liberar(car.scene); liberar(character.scene);
    throw new Error(`Faltan nodos o clips: ${missing.join(', ') || 'tsuru'}`);
  }
  // Pose cerrada provisional: TRS exportados. No cancelar rotaciones de los conos.
  const suspension=new THREE.Group(); suspension.name='suspension_runtime'; root.add(suspension);
  root.updateMatrixWorld(true);
  for(const child of [...root.children]) if(child!==suspension && !child.name.startsWith('rueda_')) suspension.attach(child);
  // La carrocería no trae techo utilizable (caras con UV rotas): se cubre con una losa rosa y se añade parabrisas.
  {
    root.updateMatrixWorld(true);
    const hinge=new THREE.Vector3().setFromMatrixPosition(node('bisagra_izq').matrixWorld),body=new THREE.Box3().setFromObject(node('carroceria')),centre=body.getCenter(new THREE.Vector3()),size=body.getSize(new THREE.Vector3());
    const alongZ=size.z>=size.x,front=Math.sign((alongZ?hinge.z-centre.z:hinge.x-centre.x)||1),half=(alongZ?size.x:size.z)*.41;
    const along=d=>(alongZ?hinge.z:hinge.x)+front*d;
    const corners=[[-half,.17,.83],[half,.17,.83],[half,-.46,1.18],[-half,-.46,1.18]].map(([w,d,h])=>alongZ?new THREE.Vector3(centre.x+w,h,along(d)):new THREE.Vector3(along(d),h,centre.z+w));
    const geo=new THREE.BufferGeometry().setFromPoints([corners[0],corners[1],corners[2],corners[0],corners[2],corners[3]]);geo.computeVertexNormals();
    const glass=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x0c1520,roughness:.05,metalness:.3,transparent:true,opacity:.55,side:THREE.DoubleSide}));
    const roofLength=1.42,roofWidth=half*2*.97,thick=.03,mid=along(-.46-roofLength/2);
    const roof=new THREE.Mesh(new THREE.BoxGeometry(alongZ?roofWidth:roofLength,thick,alongZ?roofLength:roofWidth),new THREE.MeshStandardMaterial({color:0xc9356f,roughness:.45,metalness:.12}));
    roof.name='techo_pintura';roof.castShadow=true;suspension.add(roof);
    roof.position.copy(suspension.worldToLocal(alongZ?new THREE.Vector3(centre.x,body.max.y+thick/2,mid):new THREE.Vector3(mid,body.max.y+thick/2,centre.z)));
    glass.name='parabrisas';suspension.add(glass);glass.position.copy(suspension.worldToLocal(new THREE.Vector3()));
  }
  const pivots=[];
  for(const side of ['izq','der']) {
    const hinge=node(`bisagra_${side}`), pivot=new THREE.Group();
    pivot.position.copy(hinge.position); suspension.add(pivot); root.updateMatrixWorld(true);
    pivot.attach(node(`puerta_${side}`)); pivot.attach(node(`cono_puerta_${side}`)); pivots.push(pivot);
  }
  const hood=node('capo'),hoodBase=hood.quaternion.clone();
  const speakerBoxes=[];
  root.traverse(o=>{if(o.isMesh && o.name.startsWith('caja_'))speakerBoxes.push({object:o,base:o.position.clone()});});
  const cones=['cono_puerta_izq','cono_puerta_der','cono_trasero_izq','cono_trasero_der'].map(name=>{
    const object=node(name);
    return {object, base:object.position.clone(), axis:new THREE.Vector3(0,1,0).applyQuaternion(object.quaternion)};
  });
  car.scene.scale.setScalar(1.2); // Andrea: el coche debe quedar al menos un 15 % mayor (1,2 = 5,04 m de largo)
  scene.add(car.scene,character.scene);
  const outside=new THREE.Vector3(-1.7,0,0), approach=new THREE.Vector3(-1.15,0,-0.25);
  // Anclajes provisionales en coordenadas del Tsuru; ajustar con revisión visual.
  const seat=new THREE.Vector3(-0.38,0,-0.05);
  character.scene.position.copy(outside);
  const mixer=new THREE.AnimationMixer(character.scene);
  const actions=new Map(character.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const shake=crearShake({reducedMotion});
  let state=inicial(), angle=doors.inicial(), current=null, elapsed=0, disposed=false;
  let moveStart=outside.clone();
  live.setAttribute('aria-live','polite'); live.setAttribute('aria-atomic','true');
  function sync(previous) {
    if(blast && (!previous || previous.volumen!==state.volumen)) blast.setVolumen(state.volumen);
    live.textContent=mensaje(state);
    if(previous?.estado===state.estado) return;
    elapsed=0; moveStart.copy(character.scene.position);
    const next=actions.get(state.animacion);
    if(current) current.fadeOut(0.25);
    current=next ?? null;
    if(current) {
      current.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
      if(state.estado==='acercandose') current.setLoop(THREE.LoopRepeat,Infinity);
      else { current.setLoop(THREE.LoopOnce,1); current.clampWhenFinished=true; }
      if(state.estado==='dentro') {current.time=current.getClip().duration;current.paused=true;}
      if(state.estado==='bajando') {current.time=current.getClip().duration;current.setEffectiveTimeScale(-1);}
      if(reducedMotion && state.estado!=='acercandose') {
        current.time=state.estado==='bajando'?0:current.getClip().duration;
        current.paused=true;
      }
      if(reducedMotion && state.estado==='acercandose') current.paused=true;
      current.fadeIn(0.25).play();
    }
  }
  sync();
  function change(next) {if(next!==state) {const prev=state;state=next;sync(prev);} }
  const controller={
    car:car.scene, personaje:character.scene, clips:character.animations,
    get visualTargets(){return {suspension,cones,speakerBoxes,hood,pivots};},
    get movimiento() {return {y:suspension.position.y,rotX:suspension.rotation.x,rotZ:suspension.rotation.z};},
    get estado() {return {...state};},
    setBlast(value) {blast=value;blast?.setVolumen(state.volumen);},
    setReducedMotion(value) {
      reducedMotion=Boolean(value);shake.setReducedMotion(reducedMotion);
      if(current && state.estado!=='dentro') {
        current.paused=reducedMotion;
        current.time=reducedMotion ? (state.estado==='bajando'?0:current.getClip().duration) : (state.estado==='bajando'?Math.max(0,current.getClip().duration-elapsed):elapsed);
      }
    },
    dispatch(event) {
      if(disposed) return;
      const distance=character.scene.getWorldPosition(new THREE.Vector3()).distanceTo(root.getWorldPosition(new THREE.Vector3()));
      change(transicion(state,event,distance));
      if(event==='reset') {mixer.stopAllAction();current=null;character.scene.position.copy(outside);angle=doors.inicial();shake.reset();suspension.position.y=0;suspension.rotation.set(0,0,0);for(const pivot of pivots) pivot.rotation.x=0;for(const c of cones)c.object.position.copy(c.base);hood.quaternion.copy(hoodBase);for(const b of speakerBoxes)b.object.position.copy(b.base);}
    },
    // externalState permite que game dirija jugador/estados, conservando puertas y suspensión.
    update(dt, externalState=null, externalFeatures=null) {
      if(disposed || !Number.isFinite(dt) || dt<=0) return;
      dt=Math.min(dt,0.1); elapsed+=dt;
      if(!externalState) {
      const duration=state.estado==='acercandose' ? 0.6 : (current?.getClip().duration ?? 0.6);
      if(['acercandose','subiendo','bajando'].includes(state.estado)) {
        const target=state.estado==='acercandose'?approach:state.estado==='subiendo'?seat:outside;
        character.scene.position.lerpVectors(moveStart,target,reducedMotion?1:Math.min(1,elapsed/duration));
      }
      mixer.update(dt);
      if(['acercandose','subiendo','bajando'].includes(state.estado) && elapsed>=duration) change(avanzar(state));
      }
      const active=externalState ?? state;
      angle=doors.step(angle,active.puertas,dt,reducedMotion);
      // Ambas puertas se prolongan hacia +Z: -X levanta su borde trasero (tijera).
      for(const pivot of pivots) pivot.rotation.x=-angle.angulo;
      hood.quaternion.copy(hoodBase).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),angle.angulo*55/65));
      const energy=active.volumen ? (externalFeatures?.graves ?? blast?.energiaGraves() ?? 0) : 0;
      const motion=shake.step(energy,dt);
      suspension.position.y=motion.y; suspension.rotation.set(motion.rotX,0,motion.rotZ);
      for(const c of cones) c.object.position.copy(c.base).addScaledVector(c.axis,motion.cono ?? 0);
      for(const b of speakerBoxes)b.object.position.copy(b.base).add(new THREE.Vector3(0,0,motion.cono??0));
    },
    dispose() {if(disposed)return;disposed=true;mixer.stopAllAction();mixer.uncacheRoot(character.scene);liberar(car.scene);liberar(character.scene);}
  };
  return controller;
}
