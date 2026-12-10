const {test}=require('node:test');const assert=require('node:assert/strict');
const modules=Promise.all([import('../src/camera-rig.js'),import('three')]);
test('rig: ease, slerp, extremos y entradas inválidas',async()=>{
 const [r,T]=await modules;const a={position:new T.Vector3(),quaternion:new T.Quaternion()};
 const b={position:new T.Vector3(10,2,4),quaternion:new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)};
 assert.equal(r.easeInOut(.5),.5);assert.equal(r.easeInOut(NaN),0);
 assert.deepEqual(r.interpolarPose(a,b,0).position,a.position);assert.deepEqual(r.interpolarPose(a,b,1).position,b.position);
 assert.ok(Math.abs(r.interpolarPose(a,b,.5).quaternion.angleTo(a.quaternion)-Math.PI/2)<1e-9);
 assert.throws(()=>r.interpolarPose({},b,0),/inválida/);assert.throws(()=>r.calcularAnclajes({}),/inválidas/);
 assert.equal(r.duracionTransicion(false),.8);assert.equal(r.duracionTransicion(true),.3);
});
test('rig: límites de mirada, vibración 40 % y reduced motion sin balanceo',async()=>{
 const [r,T]=await modules;const look=r.limitarMirada(10,-10,'first');
 assert.ok(Math.abs(look.yaw-100*Math.PI/180)<1e-9);assert.equal(look.pitch,-Math.PI/4);
 assert.equal(r.limitarMirada(0,10).pitch,Math.PI/3);
 assert.deepEqual(r.limitarMirada(NaN,NaN),{yaw:0,pitch:0});
 const args=[new T.Vector3(0,1,0),new T.Quaternion(),{}, {y:.025,rotX:.02}];
 assert.equal(r.posePrimera(...args).position.y,1.01);assert.equal(r.posePrimera(...args,true).position.y,1);
 assert.equal(r.posePrimera(...args,true).quaternion.angleTo(new T.Quaternion()),0);
});
test('rig: Raycaster aproxima ante sólido, ignora decoraciones',async()=>{
 const [r,T]=await modules;const mesh=new T.Mesh(new T.BoxGeometry(10,10,.2),new T.MeshBasicMaterial());
 mesh.position.z=2;mesh.userData.solid=true;mesh.updateMatrixWorld(true);
 const result=r.evitarParedes(new T.Vector3(),new T.Vector3(0,0,4),[mesh]);assert.ok(result.z>1.7 && result.z<1.8);
 mesh.userData.solid=false;assert.equal(r.evitarParedes(new T.Vector3(),new T.Vector3(0,0,4),[mesh]).z,4);
 assert.throws(()=>r.evitarParedes(null,new T.Vector3()),/inválida/);
 mesh.geometry.dispose();mesh.material.dispose();
});
test('rig: cambios de modo continuos, inversión y duración real',async()=>{
 const [r,T]=await modules;const camera=new T.PerspectiveCamera();const rig=r.crearRig(camera);
 const anchors={player:new T.Vector3(),eye:new T.Vector3(3,1,0),carQuaternion:new T.Quaternion()};
 rig.update(0,anchors);const start=camera.position.clone();rig.setMode('first');rig.update(0,anchors);assert.deepEqual(camera.position,start);
 for(let i=0;i<8;i++)rig.update(.1,anchors);assert.ok(camera.position.distanceTo(anchors.eye)<1e-8);
 rig.setMode('third');rig.update(.1,anchors);const mid=camera.position.clone();rig.setMode('first');rig.update(0,anchors);assert.deepEqual(camera.position,mid);
 rig.setReducedMotion(true);rig.setMode('third');for(let i=0;i<3;i++)rig.update(.1,anchors);assert.ok(camera.position.distanceTo(start)<1e-8);
 rig.reset();rig.update(NaN,anchors);assert.ok(camera.position.toArray().every(Number.isFinite));
});

test('rig: cambio de preferencia durante transición conserva pose y usa 0,3 s',async()=>{
 const [r,T]=await modules;const camera=new T.PerspectiveCamera(),rig=r.crearRig(camera);
 const anchors={player:new T.Vector3(),eye:new T.Vector3(2,1,1),carQuaternion:new T.Quaternion()};
 rig.update(0,anchors);rig.setMode('first');rig.update(.1,anchors);const before=camera.position.clone();
 rig.setReducedMotion(true);rig.update(0,anchors);assert.deepEqual(camera.position,before);
 for(let i=0;i<3;i++)rig.update(.1,anchors);assert.ok(camera.position.distanceTo(anchors.eye)<1e-9);
});
