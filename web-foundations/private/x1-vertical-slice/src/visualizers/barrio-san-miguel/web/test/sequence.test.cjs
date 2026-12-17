const {test}=require('node:test');const assert=require('node:assert/strict');const mod=import('../src/car-sequence.js');
async function enter() {
 const m=await mod;let s=m.eventoSecuencia(m.secuenciaInicial(),'interactuar',1);
 assert.equal(s.car.estado,'acercandose');
 s=m.avanzarSecuencia(s,.1,{arrived:true,duration:1});assert.equal(s.phase,'turn');
 for(let i=0;i<3;i++)s=m.avanzarSecuencia(s,.1,{duration:1});assert.equal(s.car.estado,'subiendo');assert.equal(s.phase,'opening');
 for(let i=0;i<6;i++)s=m.avanzarSecuencia(s,.1,{duration:1});assert.equal(s.phase,'sitting');
 for(let i=0;i<11;i++)s=m.avanzarSecuencia(s,.1,{duration:1});assert.equal(s.car.estado,'dentro');
 assert.equal(m.vistaSecuencia(s).visible,false);assert.equal(m.vistaSecuencia(s).cameraMode,'first');return s;
}
test('secuencia completa: entrada, salida, música fuera y puertas retenidas',async()=>{
 const m=await mod;let s=await enter();
 s=m.eventoSecuencia(s,'interactuar',0);assert.equal(s.phase,'exitOpening');assert.equal(m.vistaSecuencia(s).cameraMode,'third');assert.equal(m.vistaSecuencia(s).visible,false);
 for(let i=0;i<9;i++)s=m.avanzarSecuencia(s,.1,{duration:1});assert.equal(s.phase,'exiting');assert.equal(m.vistaSecuencia(s).visible,true);
 s=m.avanzarSecuencia(s,.1,{duration:1,arrived:true});assert.equal(s.car.estado,'fuera_musica');assert.equal(m.vistaSecuencia(s).canWalk,false);
 s=m.eventoSecuencia(s,'musica');assert.equal(m.vistaSecuencia(s).canWalk,true);assert.equal(m.vistaSecuencia(s).doors,1);
 s=m.avanzarSecuencia(s,.1,{duration:1,distance:3});assert.equal(m.vistaSecuencia(s).doors,1);
 s=m.avanzarSecuencia(s,.1,{duration:1,distance:3.01});assert.equal(m.vistaSecuencia(s).doors,0);
});
test('secuencia: salida silenciada, reset transitorio, E/M no interrumpen y NaN',async()=>{
 const m=await mod;let s=await enter();s=m.eventoSecuencia(s,'musica');assert.equal(s.car.volumen,0);
 s=m.eventoSecuencia(s,'interactuar',0);for(let i=0;i<9;i++)s=m.avanzarSecuencia(s,.1,{duration:1});
 s=m.avanzarSecuencia(s,.1,{duration:1,arrived:true});assert.equal(s.car.estado,'fuera');assert.equal(m.vistaSecuencia(s).doors,1);
 const start=m.secuenciaInicial();assert.equal(m.eventoSecuencia(start,'interactuar',NaN),start);assert.equal(m.eventoSecuencia(start,'interactuar',3),start);
 s=m.eventoSecuencia(start,'interactuar',1);assert.equal(m.eventoSecuencia(s,'interactuar',1),s);assert.equal(m.eventoSecuencia(s,'musica',1),s);
 assert.equal(m.avanzarSecuencia(s,NaN,{duration:1}),s);assert.equal(m.avanzarSecuencia(s,.1,{}),s);assert.deepEqual(m.avanzarSecuencia({},.1),{});
 assert.deepEqual(m.eventoSecuencia(s,'reset'),start);
});
test('secuencia: volver a entrar después de salir cierra las puertas dentro',async()=>{
 const m=await mod;let s=await enter();s=m.eventoSecuencia(s,'interactuar',0);
 for(let i=0;i<9;i++)s=m.avanzarSecuencia(s,.1,{duration:1});s=m.avanzarSecuencia(s,.1,{duration:1,arrived:true});
 assert.equal(s.holdDoor,true);s=m.eventoSecuencia(s,'interactuar',1);assert.equal(s.holdDoor,false);
 for(let i=0;i<30;i++)s=m.avanzarSecuencia(s,.1,{duration:1,arrived:true});
 assert.equal(s.phase,'inside');assert.equal(m.vistaSecuencia(s).doors,0);
 const invalid={...m.secuenciaInicial(),car:{...m.secuenciaInicial().car,puertas:NaN}};
 assert.equal(m.eventoSecuencia(invalid,'musica'),invalid);assert.throws(()=>m.vistaSecuencia(invalid),/inválida/);
});
