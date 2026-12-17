const {test}=require('node:test');const a=require('node:assert/strict');
test('radio: diez estaciones, wrap, seek, límites y síntesis distinta acotada',async()=>{
 const m=await import('../src/radio.js');a.equal(m.STATIONS.length,10);a.equal(m.stationIndex(9,1),0);a.equal(m.stationIndex(0,-1),9);a.equal(m.stationIndex(NaN,Infinity),0);
 a.equal(m.seekPosition(12,10),10);a.equal(m.seekPosition(-1,10),0);a.equal(m.seekPosition(12,10,true),2);a.equal(m.seekPosition(NaN,0),0);
 const samples=new Set();for(let j=0;j<m.STATIONS.length;j++){let sum=0;for(let i=0;i<1000;i++){const v=m.synthSample(i/1000,j);a.ok(Number.isFinite(v)&&Math.abs(v)<=.8);sum+=v;}samples.add(sum);}a.equal(samples.size,10);a.equal(m.synthSample(NaN,0),0);
});
test('teclado de juego: acciones, foco radio, edición, repetición y desmontaje',async()=>{
 const m=await import('../src/controls.js');
 for(const [key,expected] of Object.entries({e:'interactuar',q:'stationPrev',f:'hit',g:'greet',v:'camera',m:'mute',p:'play',r:'reset',o:'loop','[':'seekBack',']':'seekForward','-':'gainDown','+':'gainUp',h:'help'}))a.equal(m.gameKey({key}),expected);
 a.equal(m.gameKey({key:'e'},true),'stationNext');a.equal(m.gameKey({key:'ArrowRight'},true),'stationNext');a.equal(m.gameKey({key:'ArrowRight'}),null);
 for(const extra of [{repeat:true},{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{target:{tagName:'INPUT'}},{target:{isContentEditable:true}}])a.equal(m.gameKey({key:'f',...extra}),null);
 const target=new EventTarget(),events=[];const off=m.bindGameKeyboard(target,x=>events.push(x));const key=()=>{const e=new Event('keydown',{cancelable:true});e.key='f';target.dispatchEvent(e);return e;};a.equal(key().defaultPrevented,true);off();key();a.deepEqual(events,['hit']);
});
test('radio real con reloj simulado: carga concurrente, pausa, seek, loop y dispose',async()=>{
 const {createRadio}=await import('../src/radio.js');let sources=[],closed=0,pending=[];
 const ctx={currentTime:0,sampleRate:100,createGain:()=>({connect(){},disconnect(){closed++;}}),createBuffer:(c,n,rate)=>({duration:n/rate,getChannelData:()=>new Float32Array(n)}),createBufferSource(){const s={connect(){},disconnect(){},stop(){this.stopped=true;},start(when,offset){this.offset=offset;}};sources.push(s);return s;},decodeAudioData:async()=>({duration:10})};
 const messages=[],r=createRadio(ctx,{onStatus:s=>messages.push(s),fetcher:()=>new Promise(resolve=>pending.push(resolve))});
 const first=r.select(0),second=r.select(1);r.play();pending[1]({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});await second;ctx.currentTime=3;a.equal(r.position,3);r.pause();ctx.currentTime=8;a.equal(r.position,3);r.seek(7);r.play();a.equal(sources.at(-1).offset,7);r.setLoop(false);a.equal(r.loop,false);r.seek(99);a.equal(r.position,10);a.equal(r.playing,false);r.play();a.equal(sources.at(-1).offset,0);
 pending[0]({ok:false,status:404});await first;a.equal(r.index,1);a.equal(r.duration,10);
 await r.reset();a.equal(r.playing,false);a.equal(r.position,0);a.equal(r.index,0);r.dispose();r.dispose();a.equal(closed,1);a.ok(messages.length>0);
});
