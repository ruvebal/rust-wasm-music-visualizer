const test=require('node:test'),assert=require('node:assert/strict');
test('voces: el volumen cae con la distancia y es 0 si el dato no es válido',async()=>{
  const {volumenPorDistancia:v}=await import('../src/voces.js');
  assert.equal(v(0),1);assert.ok(v(7)>.49&&v(7)<.51);assert.ok(v(30)<.06);assert.ok(v(10)>v(20));
  assert.equal(v(-1),0);assert.equal(v(NaN),0);assert.equal(v(Infinity),0);
});
test('voces: la ganancia general afecta a lo que ya suena y dispose corta y desconecta',async()=>{
  const {crearVoces}=await import('../src/voces.js');
  const node=()=>({links:[],connect(o){this.links.push(o);},disconnect(){this.links=[];},gain:{value:1},frequency:{value:0},pan:{value:0},start(){this.on=true;},stop(){this.on=false;}});
  const gains=[],sources=[],ctx={destination:node(),createGain:()=>{const n=node();gains.push(n);return n;},createBiquadFilter:node,createStereoPanner:node,createBufferSource:()=>{const n=node();sources.push(n);return n;},decodeAudioData:async()=>({})};
  const fetcher=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});
  const v=crearVoces(ctx,{fetcher});await v.cargando;const master=gains[0];
  assert.equal(master.links[0],ctx.destination);
  assert.equal(v.hablar('ataque',{x:1,z:0},{x:0,z:0}),true);assert.equal(sources[0].on,true);
  v.setVolumen(0);assert.equal(master.gain.value,0);v.setVolumen(.4);assert.equal(master.gain.value,.4);
  assert.equal(v.hablar('ataque',{x:500,z:0},{x:0,z:0}),false); // demasiado lejos
  v.dispose();assert.equal(sources[0].on,false);assert.equal(sources[0].links.length,0);assert.equal(master.links.length,0);
  assert.equal(v.hablar('ataque',{x:1,z:0},{x:0,z:0}),false);
});
