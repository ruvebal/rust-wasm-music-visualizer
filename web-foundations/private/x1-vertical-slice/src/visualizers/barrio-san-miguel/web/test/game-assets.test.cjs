const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs/promises');const path=require('node:path');
const root=path.resolve(__dirname,'../..');
// Solo geometría/esqueleto/animaciones. No crea WebGL, DOM, imágenes ni audio.
async function geometryGLB(url) {
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const bytes=await fs.readFile(path.join(root,url));const length=bytes.readUInt32LE(12);
 const json=JSON.parse(bytes.toString('utf8',20,20+length));
 const binStart=20+length+8;const binLength=bytes.readUInt32LE(20+length);
 json.buffers[0].uri=`data:application/octet-stream;base64,${bytes.subarray(binStart,binStart+binLength).toString('base64')}`;
 delete json.images;delete json.textures;delete json.materials;
 for(const mesh of json.meshes??[])for(const primitive of mesh.primitives)delete primitive.material;
 global.ProgressEvent??=class ProgressEvent {constructor(type,values){this.type=type;Object.assign(this,values);}};
 return new GLTFLoader().parseAsync(JSON.stringify(json),'');
}
const modules=Promise.all([import('three'),import('../src/camera-rig.js'),import('../src/player-controller.js'),import('../src/game-world.js')]);
test('GLB reales: ojos, clips, root motion y mezcla sin WebGL',async()=>{
 const [T,rig,player,world]=await modules;const car=await geometryGLB('/assets/coche_final/tsuru.glb');
 car.scene.updateMatrixWorld(true);const box=n=>new T.Box3().setFromObject(car.scene.getObjectByName(n));
 const anchors=rig.calcularAnclajes({wheel:box('volante'),seat:box('asiento_izq'),dashboard:box('tablero'),door:box('puerta_izq'),headrest:box('reposacabezas_izq')});
 console.log('Anclajes locales GLB:',JSON.stringify(Object.fromEntries(Object.entries(anchors).map(([k,v])=>[k,v.toArray()]))));
 assert.ok(anchors.eye.x>-.4 && anchors.eye.x<-.35);assert.ok(anchors.eye.y<1.2 && anchors.eye.y>1.0);assert.ok(anchors.eye.z>box('tablero').max.z);
 const character=await geometryGLB('/assets/personaje/andrea.glb');
 assert.equal(character.animations.length,9);const originals=character.animations.map(c=>c.toJSON());
 const prepared=player.prepararClips(character.animations);
 for(const name of ['caminar','correr','abrir_puerta_sentarse']) {
  const track=prepared.find(c=>c.name===name).tracks.find(t=>/Hips\.position$/.test(t.name));assert.ok(track);
  for(let i=0;i<track.values.length;i+=3){assert.equal(track.values[i],0);assert.equal(track.values[i+2],0);}
 }
 assert.deepEqual(character.animations.map(c=>c.toJSON()),originals);
 const animator=player.crearAnimador(character.scene,character.animations);assert.equal(animator.duration,4.958333492279053);
 for(const name of ['caminar','correr','quieto','abrir_puerta_sentarse']){animator.play(name);for(let i=0;i<60;i++)animator.update(.1);}
 character.scene.traverse(o=>assert.ok(o.position.toArray().every(Number.isFinite)));
 animator.dispose();world.liberarEscena(car.scene);world.liberarEscena(character.scene);
});
test('GLB reales: spawn, recorrido hasta puerta y salida libres de obstáculos',async()=>{
 const [T,rig,p,w]=await modules;const solids=[],obstacles=[];const loaded=[];
 for(const url of w.CIRCUIT_URLS){const gltf=await geometryGLB(url);loaded.push(gltf.scene);gltf.scene.updateMatrixWorld(true);gltf.scene.traverse(o=>{if(o.isMesh && new T.Box3().setFromObject(o).min.z>=-190){solids.push(o);obstacles.push(...w.cajasDeMalla(o));}});}
 obstacles.push({type:'box',min:{x:6,z:-134},max:{x:254,z:-6}});
 const car=await geometryGLB('/assets/coche_final/tsuru.glb');loaded.push(car.scene);car.scene.updateMatrixWorld(true);const box=n=>new T.Box3().setFromObject(car.scene.getObjectByName(n));
 const anchors=rig.calcularAnclajes({wheel:box('volante'),seat:box('asiento_izq'),dashboard:box('tablero'),door:box('puerta_izq'),headrest:box('reposacabezas_izq')});
 car.scene.position.set(14,0,2);car.scene.rotation.y=-Math.PI/2;car.scene.updateMatrixWorld(true);
 for(const v of Object.values(anchors))car.scene.localToWorld(v);
 const body=box('carroceria');obstacles.push({type:'box',min:{x:body.min.x,z:body.min.z},max:{x:body.max.x,z:body.max.z}});
 const nearby=w.indiceObstaculos(obstacles),polygon=w.poligonoBarrio();let position={x:anchors.exit.x,z:anchors.exit.z};
 p.mover(position,{x:0,z:0},0,polygon,nearby(position));
 for(const target of [anchors.stop,anchors.exit]) {
  for(let i=0;i<80;i++) {const dx=target.x-position.x,dz=target.z-position.z,d=Math.hypot(dx,dz);if(d<.025)break;
   const speed=Math.min(1.4,d/.1);position=p.mover(position,{x:dx/d*speed,z:dz/d*speed},.1,polygon,nearby(position));}
  assert.ok(Math.hypot(position.x-target.x,position.z-target.z)<.025,`No llega a ${target.toArray()}, queda en ${JSON.stringify(position)}`);
 }
 console.log('Geometría comprobada:',JSON.stringify({mallas:solids.length,cajas:obstacles.length,spawn:anchors.exit.toArray(),puerta:anchors.stop.toArray(),ojosMundo:anchors.eye.toArray()}));
 for(const scene of loaded)w.liberarEscena(scene);
});
test('controlador existente: actualización externa no mueve ni anima al jugador',async()=>{
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');const original=GLTFLoader.prototype.loadAsync;
 GLTFLoader.prototype.loadAsync=geometryGLB;
 try {
  const [T]=await modules;const {crearControlador}=await import('../src/car-controller.js');
  const controller=await crearControlador({scene:new T.Scene(),live:{setAttribute(){},textContent:''}});
  controller.car.position.set(14,0,2);controller.car.rotation.y=-Math.PI/2;
  controller.personaje.position.set(12,0,4);const initial=controller.personaje.position.clone();
  for(let i=0;i<7;i++)controller.update(.1,{puertas:1,volumen:0});
  assert.deepEqual(controller.personaje.position,initial);assert.equal(controller.clips.length,9);
  assert.ok(controller.car.getObjectByName('puerta_izq').parent.rotation.x< -1.1);
  controller.dispatch('reset');assert.equal(controller.car.getObjectByName('puerta_izq').parent.rotation.x,0);
  controller.dispose();
 } finally {GLTFLoader.prototype.loadAsync=original;}
});
