export const STATIONS = Object.freeze([
 {fm:'88.5',name:'Patio cumbia',style:'cumbia',bpm:96},
 {fm:'92.1',name:'Esquina dembow',style:'reggaetón',bpm:94},
 {fm:'96.7',name:'Banda del mercado',style:'banda',bpm:112},
 {fm:'101.3',name:'Cable eléctrico',style:'electrónica',bpm:124},
 {fm:'105.9',name:'Bocina rota: Suzuki',style:'cumbia sonidera',bpm:76},
 {fm:'107.7',name:'Bocina rota: 17 Años',style:'cumbia',bpm:96},
 {fm:'109.9',name:'Quevedo: Buenas Noches',style:'trap latino',bpm:140},
 {fm:'91.3',name:'Estar Así Siempre',style:'pop alternativo',bpm:102},
 {fm:'94.9',name:'Milko Freestyle',style:'rap español',bpm:90},
 {fm:'98.1',name:'BIAF',style:'reggaetón',bpm:98}
]);
export function stationIndex(index,delta=0) {return ((Math.trunc(Number.isFinite(index)?index:0)+Math.trunc(Number.isFinite(delta)?delta:0))%STATIONS.length+STATIONS.length)%STATIONS.length;}
export function seekPosition(value,duration,loop=false) {
 if(!Number.isFinite(value)||!Number.isFinite(duration)||duration<=0)return 0;
 return loop?((value%duration)+duration)%duration:Math.max(0,Math.min(duration,value));
}
/** Síntesis original determinista: osciladores de bombo/bajo/acordes y ruido de percusión. */
export function synthSample(t,index) {
 if(!Number.isFinite(t)||t<0)return 0;
 const s=stationIndex(index),beat=t*STATIONS[s].bpm/60,step=Math.floor(beat*4),phase=beat%1;
 const drumPattern=[[0,6,8,14],[0,6,8,11],[0,4,8],[0,4,8,12],[0,7,8,14],[0,6,8,12],[0,3,8,11],[0,6,8,14],[0,4,8,12],[0,6,8,11]][s];
 const within=(beat*4)%1*60/STATIONS[s].bpm/4;
 const kick=drumPattern.includes(step%16)?Math.sin(2*Math.PI*(48*within+6*(1-Math.exp(-35*within))))*Math.exp(-25*within)*.48:0;
 let seed=Math.floor(t*48000)+1;seed=Math.imul(seed^(seed>>>16),0x45d9f3b);seed=Math.imul(seed^(seed>>>16),0x45d9f3b);seed=(seed^(seed>>>16))>>>0;
 const noise=(seed/4294967296*2-1)*Math.exp(-within*95)*((step%4===2)?.13:.035);
 const notes=[55,65.406,73.416,82.407],note=notes[(Math.floor(beat/4)+s)%4];
 const bass=Math.sin(2*Math.PI*note*t)*Math.exp(-phase*4)*.24;
 const chord=(Math.sin(2*Math.PI*note*4*t)+Math.sin(2*Math.PI*note*5*t))*.035*(s===2?Math.exp(-phase*7):.7);
 return Math.max(-.8,Math.min(.8,kick+noise+bass+chord));
}
function syntheticBuffer(ctx,index) {
 const duration=16*60/STATIONS[index].bpm,buffer=ctx.createBuffer(1,Math.ceil(duration*ctx.sampleRate),ctx.sampleRate),data=buffer.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=synthSample(i/ctx.sampleRate,index);
 // Desvanecimiento de 5 ms en extremos para evitar clic de ciclo.
 const edge=Math.floor(ctx.sampleRate*.005);for(let i=0;i<edge;i++){data[i]*=i/edge;data[data.length-1-i]*=i/edge;}
 return buffer;
}
export function createRadio(ctx,{onStatus=()=>{},onStation=()=>{},fetcher=globalThis.fetch}={}) {
 const output=ctx.createGain(),cache=new Map(),abort=new AbortController();
 let index=0,source=null,buffer=null,offset=0,started=0,playing=false,loop=true,closed=false,revision=0;
 const transients=new Set();
 const position=()=>buffer?seekPosition(offset+(source?ctx.currentTime-started:0),buffer.duration,loop):0;
 function stop(){if(source){source.onended=null;source.stop();source.disconnect();source=null;}}
 function start(){if(closed||!playing||!buffer||source)return;if(offset>=buffer.duration){if(loop)offset=0;else{playing=false;return;}}
  source=ctx.createBufferSource();source.buffer=buffer;source.loop=loop;source.connect(output);started=ctx.currentTime;
  source.onended=()=>{source?.disconnect();source=null;offset=buffer.duration;playing=false;onStatus('Radio finalizada. Pulsa P para reproducir.');};source.start(0,offset);
 }
 function click(type='dial') {
  if(closed)return;const duration=type==='key'?.055:.16,b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=b.getChannelData(0);
  for(let i=0;i<data.length;i++){const t=i/ctx.sampleRate;data[i]=(type==='key'?Math.sin(2*Math.PI*1700*t):(((Math.imul(i+1,1103515245)>>>0)/4294967296)*2-1))*.13*Math.exp(-t*40);}
  const node=ctx.createBufferSource();node.buffer=b;node.connect(output);transients.add(node);node.onended=()=>{node.disconnect();transients.delete(node);};node.start();
 }
 async function select(next,withDial=true) {
  if(closed)return;const ticket=++revision;index=stationIndex(next);const selected=index;stop();offset=0;buffer=null;onStation(STATIONS[index],index);if(withDial)click();
  onStatus('Sintonizando radio…');
  try {
   let entry=cache.get(selected);
   if(!entry) {
    try {const response=await fetcher(`/web/audio-local/${selected+1}.mp3`,{signal:abort.signal});if(!response.ok)throw new Error(`HTTP ${response.status}`);entry={buffer:await ctx.decodeAudioData(await response.arrayBuffer()),kind:'archivo local'};}
    catch(error){if(closed)return;entry={buffer:syntheticBuffer(ctx,selected),kind:`síntesis original (${error.message})`};}
    cache.set(selected,entry);
   }
   if(closed||ticket!==revision)return;
   buffer=entry.buffer;onStatus(`${STATIONS[index].fm} FM · ${STATIONS[index].name} · ${entry.kind}`);start();
  }catch(error){if(!closed&&ticket===revision){playing=false;onStatus(`Error de radio: ${error.message}. Cambia de estación para reintentar.`);}}
 }
 return {output,get index(){return index;},get playing(){return playing;},get duration(){return buffer?.duration??0;},get position(){return position();},get loop(){return loop;},
  select,change(delta){return select(stationIndex(index,delta));},
  play(){if(buffer&&offset>=buffer.duration)offset=0;playing=true;start();},pause(){offset=position();playing=false;stop();},
  seek(value){offset=seekPosition(value,buffer?.duration??0,loop);stop();start();},
  setLoop(value){offset=position();loop=Boolean(value);stop();start();},
  click,reset(){playing=false;offset=0;stop();return select(0,false);},
  dispose(){if(closed)return;closed=true;revision++;abort.abort();stop();for(const n of transients){n.onended=null;n.stop();n.disconnect();}transients.clear();output.disconnect();cache.clear();}
 };
}
