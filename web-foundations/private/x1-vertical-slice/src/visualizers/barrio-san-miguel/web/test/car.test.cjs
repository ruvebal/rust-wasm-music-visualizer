const { test } = require('node:test');
const assert = require('node:assert/strict');
const modules = Promise.all(['car-state', 'door-anim', 'shake'].map(n => import(`../src/${n}.js`)));

test('ciclo completo, objetivos y música fuera', async () => {
  const [s] = await modules;
  let state = s.inicial();
  assert.equal(state.estado, 'fuera');
  state = s.transicion(state, 'interactuar', 2);
  assert.equal(state.estado, 'acercandose');
  state = s.avanzar(state);
  assert.deepEqual([state.estado, state.puertas, state.volumen, state.animacion], ['subiendo', 1, 1, 'subir_tsuru']);
  state = s.avanzar(state);
  assert.deepEqual([state.estado, state.puertas, state.volumen], ['dentro', 0, 1]);
  state = s.transicion(state, 'interactuar', 0);
  assert.deepEqual([state.estado, state.puertas, state.volumen], ['bajando', 1, 1]);
  state = s.avanzar(state);
  assert.deepEqual(state, s.inicial());
  state = s.transicion(state, 'musica');
  assert.deepEqual([state.estado, state.puertas, state.volumen], ['fuera_musica', 1, 1]);
  assert.deepEqual(s.transicion(state, 'musica'), s.inicial());
  assert.deepEqual(s.transicion(state, 'silenciar'), s.inicial());
  assert.deepEqual(s.transicion(state, 'reset'), s.inicial());
});
test('distancia estricta, eventos inválidos y estado corrupto conservan entrada', async () => {
  const [s] = await modules; const state = s.inicial();
  for (const distance of [3, 10, -1, NaN, Infinity, undefined]) assert.equal(s.transicion(state, 'interactuar', distance), state);
  for (const event of ['desconocido', null, NaN]) assert.equal(s.transicion(state, event, 1), state);
  for (const bad of [null, {}, {estado:'roto'}, {...state, volumen:NaN}]) {
    assert.equal(s.transicion(bad, 'reset', 1), bad);
    assert.equal(s.avanzar(bad), bad);
  }
});
test('silenciar dentro persiste y música reactiva; transitorios no se saltan con E', async () => {
  const [s] = await modules;
  let state = s.transicion(s.inicial(), 'interactuar', 1);
  assert.equal(s.transicion(state, 'interactuar', 1), state);
  state = s.avanzar(s.avanzar(state));
  state = s.transicion(state, 'silenciar');
  assert.equal(state.volumen, 0);
  assert.equal(state.estado, 'dentro');
  assert.equal(s.transicion(state, 'musica').volumen, 1);
  assert.equal(s.transicion(state, 'interactuar', 1).volumen, 0);
});
test('puertas: 0,6 s, límite 65°, cierre e inversión sin salto', async () => {
  const [,d] = await modules; let a = d.inicial();
  for(let i=0;i<36;i++) { a=d.step(a,1,1/60); assert.ok(a.angulo>=0 && a.angulo<=d.MAX_ANGULO); }
  assert.ok(Math.abs(a.angulo-d.MAX_ANGULO)<0.002);
  const before = a.angulo; a=d.step(a,0,1/60); assert.ok(Math.abs(a.angulo-before)<0.05);
  for(let i=0;i<120;i++) a=d.step(a,0,1/60);
  assert.equal(a.angulo,0);
});
test('puertas: dt raro, entradas corruptas y movimiento reducido', async () => {
  const [,d] = await modules; const a=d.inicial();
  for(const dt of [0,-1,NaN,Infinity]) assert.deepEqual(d.step(a,1,dt),a);
  for(const target of [-1,2,NaN,Infinity]) assert.deepEqual(d.step(a,target,0.1),a);
  assert.equal(d.step(a,1,0.01,true).angulo,d.MAX_ANGULO);
  assert.ok(Number.isFinite(d.step({angulo:NaN,velocidad:Infinity},1,0.1).angulo));
  assert.equal(d.step(a,1,Number.MAX_VALUE).angulo,d.MAX_ANGULO);
});
test('suspensión: silencio, saturación, datos inválidos y amplitud al 25 %', async () => {
  const [,,s] = await modules;
  let normal=s.inicial(), reduced=s.inicial(); let peak=0;
  for(let i=0;i<600;i++) {
    normal=s.step(normal,1,1/60); reduced=s.step(reduced,1,1/60,true);
    peak=Math.max(peak,Math.abs(normal.y));
    assert.ok(Math.abs(normal.y)<=s.MAX_Y);
    assert.ok(Math.abs(reduced.y-normal.y*0.25)<1e-10);
  }
  assert.ok(peak>0);
  assert.equal(s.step(normal,0,1/60).y,0);
  for(const e of [NaN,Infinity,-1]) assert.equal(s.step(normal,e,1/60).y,0);
  for(const dt of [0,-1,NaN,Infinity]) assert.deepEqual(s.step(normal,1,dt),normal);
  assert.ok(Number.isFinite(s.step(normal,1,Number.MAX_VALUE).y));
});
