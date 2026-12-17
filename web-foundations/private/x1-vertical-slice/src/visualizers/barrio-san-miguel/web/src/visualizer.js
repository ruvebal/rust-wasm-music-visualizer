import {bounded} from './wasm-audio.js';
/** Valores acotados, sin acumulación por frame. */
export function visualMapping(features={},reduced=false,time=0) {
 const f=features??{},bass=bounded(f.graves),level=bounded(f.nivel),high=bounded(f.agudos),pulse=bounded(f.pulso),mid=bounded(f.medios),centroid=bounded(f.centroide),t=Number.isFinite(time)?time:0;
 return {bass,body:reduced?0:Math.sin(t*44)*bass*.04,speaker:reduced?0:Math.sin(t*176)*bass*.02,
   light:.2+high*.6,hue:.055+centroid*.065,canopy:1+(reduced?0:pulse*.025+Math.sin(t*3)*mid*.004),fog:.0035+level*.0007};
}
export function createVisualizer({scene,THREE,features,options={}}) {
 if(!scene||!THREE)throw new TypeError('Escena y THREE requeridos');
 let elapsed=0,reduced=Boolean(options.reducedMotion);
 const canopies=[],cloth=[],lights=[];
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{
  if(o.isMesh && /toldo|guirnalda/i.test(o.name))canopies.push({object:o,scale:o.scale.clone()});
  if(o.isMesh && /tianguis_puesto/i.test(o.name) && o.geometry?.attributes.position){
   // Los toldos están fusionados con los puestos: solo deformar la franja superior.
   const original=o.geometry,geometry=original.clone(),position=geometry.attributes.position;
   const box=new THREE.Box3().setFromObject(o),inverse=o.matrixWorld.clone().invert();
   const delta=new THREE.Vector3(0,.03,0).applyMatrix4(inverse).sub(new THREE.Vector3().applyMatrix4(inverse));
   const values=new Float32Array(position.count*3);let selected=0;
   for(let i=0;i<position.count;i++){const world=new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);if(world.y>box.max.y-.35&&world.y>1.8){values.set(delta.toArray(),i*3);selected++;}}
   if(selected){geometry.morphAttributes.position=[new THREE.Float32BufferAttribute(values,3)];geometry.morphTargetsRelative=true;o.geometry=geometry;o.updateMorphTargets();cloth.push({object:o,original,geometry});}
   else geometry.dispose();
  }
  if(o.isLight && o.userData.audioLight)lights.push({object:o,intensity:o.intensity,color:o.color.clone()});
 });
 const fogBase=scene.fog?.density;
 return {get canopyCount(){return canopies.length+cloth.length;},setReducedMotion(value){reduced=Boolean(value);},
  update(dt) {
   elapsed+=Number.isFinite(dt)&&dt>0?Math.min(dt,.1):0;
   const f=typeof features==='function'?features():features;
   const values=visualMapping(f,reduced,elapsed);
   for(const c of canopies)c.object.scale.copy(c.scale).multiplyScalar(values.canopy);
   for(const c of cloth)c.object.morphTargetInfluences[0]=(values.canopy-1)/.025;
   for(const l of lights){l.object.intensity=l.intensity*values.light;l.object.color.setHSL(values.hue,.65,.7);}
   if(scene.fog && Number.isFinite(fogBase))scene.fog.density=fogBase+(values.fog-.0035);
   const targets=options.carTargets;
   if(targets){
    targets.suspension.position.y=values.body;
    targets.suspension.rotation.set(values.body*.25,0,values.body*.4);
    for(const c of targets.cones)c.object.position.copy(c.base).addScaledVector(c.axis,values.speaker);
    for(const b of targets.speakerBoxes)b.object.position.copy(b.base).add(new THREE.Vector3(0,0,values.speaker));
   }
   options.onFeatures?.(f??{},values);
   return values;
  },
  reset(){elapsed=0;for(const c of cloth)c.object.morphTargetInfluences[0]=0;for(const c of canopies)c.object.scale.copy(c.scale);for(const l of lights){l.object.intensity=l.intensity;l.object.color.copy(l.color);}if(scene.fog&&Number.isFinite(fogBase))scene.fog.density=fogBase;const t=options.carTargets;if(t){t.suspension.position.y=0;t.suspension.rotation.set(0,0,0);for(const c of t.cones)c.object.position.copy(c.base);for(const b of t.speakerBoxes)b.object.position.copy(b.base);}},
  dispose(){this.reset();for(const c of cloth){c.object.geometry=c.original;c.object.updateMorphTargets();c.geometry.dispose();}}
 };
}
