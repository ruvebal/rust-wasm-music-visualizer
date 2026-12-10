const {test}=require('node:test');
const assert=require('node:assert/strict');
test('teclado simulado E/M/R, botones, campos editables y limpieza',async()=>{
  const {conectarControles}=await import('../src/controls.js');
  const {inicial,transicion}=await import('../src/car-state.js');
  const target=new EventTarget(), buttons=Object.fromEntries(['interactuar','musica','reset','silenciar','volumen'].map(n=>[n,new EventTarget()]));
  let state=inicial(),volume;
  const unbind=conectarControles({target,...buttons,dispatch:event=>state=transicion(state,event,1),onVolume:v=>volume=v});
  function key(key,extra={}) {const e=new Event('keydown',{cancelable:true});Object.assign(e,{key,...extra});target.dispatchEvent(e);return e;}
  assert.equal(key('M').defaultPrevented,true);assert.equal(state.estado,'fuera_musica');
  key('r');assert.equal(state.estado,'fuera');key('e');assert.equal(state.estado,'acercandose');key('r');
  for(const extra of [{repeat:true},{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true}])key('e',extra);
  assert.equal(state.estado,'fuera');
  const {eventoTeclado}=await import('../src/controls.js');
  for(const tagName of ['INPUT','TEXTAREA','SELECT','BUTTON'])assert.equal(eventoTeclado({key:'e',target:{tagName}}),null);
  assert.equal(eventoTeclado({key:'e',target:{isContentEditable:true}}),null);
  buttons.musica.dispatchEvent(new Event('click'));assert.equal(state.estado,'fuera_musica');
  buttons.silenciar.dispatchEvent(new Event('click'));assert.equal(state.volumen,0);
  buttons.volumen.value='0.2';buttons.volumen.dispatchEvent(new Event('input'));assert.equal(volume,0.2);
  unbind();key('m');assert.equal(state.estado,'fuera');
});
function context() {
  const nodes=[];const param=()=>({value:0,calls:[],cancelScheduledValues(...v){this.calls.push(['cancel',...v]);},setValueAtTime(...v){this.calls.push(['set',...v]);},linearRampToValueAtTime(...v){this.calls.push(['ramp',...v]);}});
  const node=type=>{const n={type,links:[],connect(other){this.links.push(other);},disconnect(){this.links=[];}};nodes.push(n);return n;};
  return {nodes,currentTime:0,sampleRate:48000,state:'running',destination:node('destination'),
    createBiquadFilter(){return Object.assign(node('filter'),{frequency:param()});},
    createGain(){return Object.assign(node('gain'),{gain:param()});},
    createDynamicsCompressor(){return Object.assign(node('compressor'),Object.fromEntries(['threshold','knee','ratio','attack','release'].map(n=>[n,param()])));},
    createWaveShaper(){return node('shaper');},
    createAnalyser(){return Object.assign(node('analyser'),{frequencyBinCount:4096,getFloatFrequencyData(array){array.fill(-Infinity);if(this.tone!==undefined)array[this.tone]=0;}});}
  };
}
test('audio: cadena, techo, rampas de 0,4 s y bajada a 0,35',async()=>{
  const {crearBlast}=await import('../src/blast.js');const ctx=context(),source=ctx.createGain(),b=crearBlast(ctx,source);
  assert.equal(source.links[0],b.filtro);assert.equal(b.filtro.links[0],b.ganancia);assert.equal(b.ganancia.links[0],b.limitador);
  assert.equal(b.limitador.links[0],b.salida);assert.equal(b.salida.links[0],b.analyser);assert.equal(b.analyser.links[0],b.seco);assert.equal(b.techo.links[0],ctx.destination);assert.equal(b.distancia.links[0],b.techo);assert.equal(b.lejania.links[0],b.distancia);assert.ok(Math.max(...b.techo.curve)<=10**(-6/20)+1e-7);
  assert.equal(b.filtro.frequency.value,60);assert.equal(b.limitador.threshold.value,-6);
  assert.ok(Math.max(...b.salida.curve)<=10**(-6/20)+1e-7);
  b.setMaximo(true);assert.deepEqual(b.ganancia.gain.calls.at(-1),['ramp',1,0.4]);
  ctx.currentTime=0.2;b.setMaximo(false);assert.deepEqual(b.ganancia.gain.calls.at(-2),['set',0.5,0.2]);assert.deepEqual(b.ganancia.gain.calls.at(-1),['ramp',0.35,0.6000000000000001]);
  b.setControlVolumen(0);assert.equal(b.ganancia.gain.calls.at(-1)[1],0);
  const calls=b.ganancia.gain.calls.length;b.setVolumen(NaN);b.setControlVolumen(Infinity);assert.equal(b.ganancia.gain.calls.length,calls);
  b.dispose();b.dispose();assert.equal(source.links.length,0);
});
test('audio: energía de 20 a 150 Hz, silencio y contexto suspendido',async()=>{
  const {crearBlast}=await import('../src/blast.js');const ctx=context(),b=crearBlast(ctx,ctx.createGain());
  assert.equal(b.energiaGraves(),0);
  b.analyser.tone=Math.round(80/(48000/8192));assert.equal(b.energiaGraves(),1);
  b.analyser.tone=Math.round(1000/(48000/8192));assert.equal(b.energiaGraves(),0);
  ctx.state='suspended';assert.equal(b.energiaGraves(),0);
  b.dispose();assert.equal(b.energiaGraves(),0);
});
