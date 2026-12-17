const {test}=require('node:test');const assert=require('node:assert/strict');
const mod=import('../src/wasm-audio.js');
test('espectro: mismos vectores Rust, silencio, inválidos y límites',async()=>{
 const m=await mod;
 for(const a of [[],Array(8).fill(0),[NaN,NaN,Infinity,-1],null,Array(4097).fill(1)])assert.deepEqual(m.analyzeSpectrum(a,800,true),{features:m.silence(),latched:false});
 assert.deepEqual(m.analyzeSpectrum(Array(8).fill(1),NaN).features,m.silence());
 const r=m.analyzeSpectrum([0,.5,0,0,0,0,0,0],800);
 assert.deepEqual(r.features,{graves:.5,medios:0,agudos:0,centroide:.125,pulso:1,nivel:5/6});
 assert.equal(r.latched,true);
 const hot=m.analyzeSpectrum(Array(8).fill(100),48000).features;
 assert.equal(hot.agudos,1);assert.ok(Object.values(hot).every(v=>v>=0&&v<=1));
});
test('pulso: histéresis y reset por instancia',async()=>{
 const m=await mod,a=m.createFallback(),b=m.createFallback();
 for(const [x,p] of [[.5,1],[.3,0],[.25,0],[.5,1]])assert.equal(a.analyze([0,x,0,0,0,0,0,0],800).pulso,p);
 assert.equal(b.analyze([0,.5,0,0,0,0,0,0],800).pulso,1);a.reset();assert.equal(a.analyze([0,.5,0,0,0,0,0,0],800).pulso,1);
});
test('Wasm ausente o corrupto anuncia fallback utilizable',async()=>{
 const m=await mod;
 for(const fetcher of [async()=>({ok:false,status:404}),async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)})]){
  let status='';const adapter=await m.loadAudioFeatures({fetcher,onStatus:s=>status=s});assert.equal(adapter.mode,'js');assert.match(status,/Fallback JS/);assert.deepEqual(adapter.analyze([]),m.silence());
 }
});
test('espectro: fronteras 20/150/2000 Hz, DC ignorada y centroides',async()=>{
 const {analyzeSpectrum}=await mod;
 const tone=(bin,n=4096,rate=81920)=>{const a=new Float32Array(n);a[bin]=1;return analyzeSpectrum(a,rate).features;};
 assert.equal(tone(0).nivel,0);assert.equal(tone(1).nivel,0);assert.equal(tone(2).graves,1);assert.equal(tone(15).graves,1);assert.equal(tone(16).medios,1);assert.equal(tone(200).medios,1);assert.equal(tone(201).agudos,1);assert.equal(tone(201).centroide,201/4096);
});
