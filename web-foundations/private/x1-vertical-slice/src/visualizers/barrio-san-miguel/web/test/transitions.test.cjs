const {test}=require('node:test');const assert=require('node:assert/strict');
test('tabla completa: reset, silencio, música, E y avance en cada estado',async()=>{
 const s=await import('../src/car-state.js');
 const fuera=s.inicial(),acercandose=s.transicion(fuera,'interactuar',1),subiendo=s.avanzar(acercandose),dentro=s.avanzar(subiendo),bajando=s.transicion(dentro,'interactuar',1),fuera_musica=s.transicion(fuera,'musica');
 const cases=[
  [fuera,'acercandose','fuera_musica','fuera','fuera'],
  [acercandose,'acercandose','acercandose','acercandose','subiendo'],
  [subiendo,'subiendo','subiendo','subiendo','dentro'],
  [dentro,'bajando','dentro','dentro','dentro'],
  [bajando,'bajando','bajando','bajando','fuera'],
  [fuera_musica,'acercandose','fuera','fuera','fuera_musica']
 ];
 for(const [state,e,m,mute,advance] of cases) {
  Object.freeze(state);
  assert.equal(s.transicion(state,'interactuar',2.999).estado,e);
  assert.equal(s.transicion(state,'musica').estado,m);
  const silent=s.transicion(state,'silenciar');assert.equal(silent.estado,mute);assert.equal(silent.volumen,0);
  assert.equal(s.avanzar(state).estado,advance);
  assert.deepEqual(s.transicion(state,'reset'),fuera);
  assert.equal(s.transicion(state,'desconocido',1),state);
  assert.equal(s.transicion(state,'interactuar',3),state);
  assert.equal(typeof s.mensaje(state),'string');
 }
 assert.equal(s.mensaje(fuera_musica),'Puertas arriba, música al máximo');
});
test('puerta crítica mantiene resultado con particiones de tiempo y sin mutar',async()=>{
 const d=await import('../src/door-anim.js');const start=Object.freeze(d.inicial());
 let a=start;for(let i=0;i<12;i++)a=d.step(a,1,1/60);
 const b=d.step(start,1,0.2);assert.ok(Math.abs(a.angulo-b.angulo)<1e-12);assert.ok(Math.abs(a.velocidad-b.velocidad)<1e-12);
 for(let i=0;i<200;i++) {a=d.step(a,i%2,0.01);assert.ok(a.angulo>=0 && a.angulo<=d.MAX_ANGULO);}
});
test('adaptador Wasm: instancias aisladas, reset y cambio de preferencia',async()=>{
 const s=await import('../src/shake.js');const a=s.crearShake(),b=s.crearShake();
 const p=a.step(1,0.02);assert.notEqual(p.y,0);assert.equal(b.step(0,0.02).y,0);
 a.reset();a.setReducedMotion(true);assert.ok(Math.abs(a.step(1,0.02).y-p.y*0.25)<1e-12);
 const corrupt=s.step({posicion:NaN},1,0.01);assert.ok(Number.isFinite(corrupt.y));
 assert.deepEqual(s.step(s.inicial(),100,0.01),s.step(s.inicial(),1,0.01));
});
