const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const raiz=path.join(__dirname,'..','..');
const leer=f=>fs.readFileSync(path.join(__dirname,'..','src',f),'utf8');

test('voces: toda línea que pide voces.js existe en disco y cada categoría tiene las que debe',async()=>{
  const {crearVoces}=await import('../src/voces.js');
  const pedidas=[];
  const nodo=()=>({connect(){},disconnect(){},gain:{value:1},frequency:{value:0},pan:{value:0},start(){},stop(){}});
  const ctx={destination:nodo(),createGain:nodo,createBiquadFilter:nodo,createStereoPanner:nodo,createBufferSource:nodo,decodeAudioData:async b=>b};
  const fetcher=async url=>{pedidas.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};};
  const v=crearVoces(ctx,{fetcher});await v.cargando;v.dispose();
  assert.equal(pedidas.length,2+13+7+24);
  for(const url of pedidas)assert.ok(fs.existsSync(path.join(raiz,url)),`falta ${url}`);
  for(let i=1;i<=6;i++)assert.ok(pedidas.includes(`/assets/voces/g${i}.mp3`),`golpe sin g${i}`);
});

test('voces: una voz que no carga no rompe a las demás',async()=>{
  const {crearVoces}=await import('../src/voces.js');
  const nodo=()=>({connect(){},disconnect(){},gain:{value:1},frequency:{value:0},pan:{value:0},start(){},stop(){}});
  const ctx={destination:nodo(),createGain:nodo,createBiquadFilter:nodo,createStereoPanner:nodo,createBufferSource:nodo,decodeAudioData:async b=>b};
  const fetcher=async url=>url.endsWith('g3.mp3')?{ok:false,status:404}:{ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};
  const v=crearVoces(ctx,{fetcher});await assert.doesNotReject(v.cargando);
  assert.equal(v.hablar('chisme',{x:1,z:0},{x:0,z:0}),true);v.dispose();
});

// Estas tres comprobaciones leen el código fuente de game.js y npm-runtime: fallan si alguien quita la regla,
// pero no ejecutan el navegador. Lo que sí ejecuta el juego está en world-integration.test.cjs.
test('llave: al girarla la canción vuelve al segundo 0 antes de sonar',()=>{
  const g=leer('game.js'),i=g.indexOf("radio.click('key')");
  assert.ok(i>0,'no se encontró el giro de la llave');
  const tramo=g.slice(i,i+80);
  assert.ok(tramo.indexOf('radio.seek(0)')>=0&&tramo.indexOf('radio.seek(0)')<tramo.indexOf('radio.play()'),'seek(0) debe ir antes de play()');
});

test('volver a la pestaña: con bfcache (persisted) no se destruye nada y se reanuda el audio',()=>{
  const g=leer('game.js');
  assert.match(g,/'pagehide',e=>\{if\(!e\?\.persisted\)cleanup\(\);\}/);
  assert.match(g,/'pageshow',e=>\{if\(!e\?\.persisted\)return;if\(closed\)\{location\.reload\(\);return;\}void audio\?\.resume/);
});

test('atropello: a más de 1 m/s el coche atropella y el margen del coche es de 0,7 m',()=>{
  const n=leer('npc-runtime.js');
  assert.match(n,/Math\.abs\(carSpeed\)>1&&/);
  assert.ok((n.match(/carBox\.(min|max)\.[xz][-+]\.7/g)||[]).length>=4,'margen de .7 en los cuatro lados');
});
