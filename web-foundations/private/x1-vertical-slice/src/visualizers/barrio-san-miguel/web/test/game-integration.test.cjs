const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const {pathToFileURL}=require('node:url');const path=require('node:path');const {geometryGLB}=require('./glb-helper.cjs');
class NodeElement extends EventTarget {
 constructor(id='',tagName='DIV'){super();Object.assign(this,{id,tagName,disabled:false,hidden:false,textContent:'',value:'0',checked:false,style:{},clientWidth:1000,clientHeight:600,children:[],attributes:{}});}
 append(child){this.children.push(child);child.parent=this;}remove(){}setAttribute(k,v){this.attributes[k]=v;}focus(){document.activeElement=this;}blur(){document.activeElement=null;}contains(n){return n===this||this.children.includes(n);}setPointerCapture(){}getContext(){return {fillRect(){},fillText(){}};}
}
class AudioFake {
 constructor(){this.currentTime=0;this.sampleRate=8000;this.state='suspended';this.destination=this.node();this.sources=[];}
 param(){return {value:0,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}};}
 node(){return {connect(){},disconnect(){}};}
 createGain(){return {...this.node(),gain:this.param()};}createBiquadFilter(){return {...this.node(),frequency:this.param()};}createDynamicsCompressor(){return Object.assign(this.node(),Object.fromEntries(['threshold','knee','ratio','attack','release'].map(k=>[k,this.param()])));}createWaveShaper(){return this.node();}
 createAnalyser(){return {...this.node(),frequencyBinCount:4096,getFloatFrequencyData(a){a.fill(-Infinity);a[50]=-12;}};}
 createBuffer(c,n,rate){const data=new Float32Array(n);return {duration:n/rate,getChannelData:()=>data};}
 createBufferSource(){const node={...this.node(),start(){},stop(){},loop:false};this.sources.push(node);return node;}
 async resume(){this.state='running';}async suspend(){this.state='suspended';}async close(){this.state='closed';}
}
test('integración sin WebGL: inicio, llave, subida, conducir, salida, radio y reset',async()=>{
 const T=await import('three');const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const originalLoad=GLTFLoader.prototype.loadAsync,originalTexture=T.TextureLoader.prototype.loadAsync;
 const globals=['document','window','matchMedia','AudioContext','ResizeObserver','requestAnimationFrame','cancelAnimationFrame','devicePixelRatio','fetch'];const saved=Object.fromEntries(globals.map(k=>[k,global[k]]));
 let raf;const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,new NodeElement(id));return nodes.get(id);};
 global.document=Object.assign(new EventTarget(),{hidden:false,activeElement:null,getElementById:get,createElement:tag=>new NodeElement('',tag.toUpperCase())});global.window=new EventTarget();global.matchMedia=()=>Object.assign(new EventTarget(),{matches:false});global.devicePixelRatio=1;
 global.AudioContext=AudioFake;global.ResizeObserver=class{observe(){}disconnect(){}};global.requestAnimationFrame=fn=>{raf=fn;return 1;};global.cancelAnimationFrame=()=>{};global.fetch=async(url,...args)=>String(url?.url??url).startsWith('data:')?saved.fetch(url,...args):String(url).endsWith('sustituciones_postes.json')?({ok:true,json:async()=>JSON.parse(await fs.readFile(path.join(__dirname,'../../assets/circuito/props_colocados/sustituciones_postes.json'),'utf8'))}):({ok:false,status:404});
 GLTFLoader.prototype.loadAsync=geometryGLB;T.TextureLoader.prototype.loadAsync=async()=>new T.Texture();
 try {
  const threeURL=pathToFileURL(require.resolve('three').replace('three.cjs','three.module.js')).href;
  const mockedThree=`export * from ${JSON.stringify(threeURL)};export class WebGLRenderer{constructor(){this.domElement=document.createElement('canvas');this.shadowMap={};}setPixelRatio(){}setSize(){}render(){}dispose(){}}`;
  const wrapper='data:text/javascript;base64,'+Buffer.from(mockedThree).toString('base64');
  const file=path.resolve(__dirname,'../src/game.js');let source=await fs.readFile(file,'utf8');
  source=source.replace(/from '([^']+)'/g,(_,s)=>`from ${JSON.stringify(s==='three'?wrapper:pathToFileURL(path.resolve(path.dirname(file),s)).href)}`);
  source+='\nexport const inspect=()=>({sequence,key,vehicle,car,radio,features,closed,started});export {dispatch,startAudio};';
  const game=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  assert.equal(game.inspect().closed,false,get('estado').textContent);assert.equal(get('iniciar').disabled,false);
  await game.startAudio();assert.equal(game.inspect().started,true,get('estado').textContent);assert.equal(get('inicio').hidden,true);
  let time=performance.now();const tick=n=>{for(let i=0;i<n;i++){time+=100;raf(time);}assert.equal(game.inspect().closed,false,get('estado').textContent);};
  await game.dispatch('interactuar');tick(10);assert.equal(game.inspect().key.unlocked,true);assert.equal(game.inspect().radio.playing,true);assert.ok(game.inspect().radio.duration>0,'la primera estación debe estar cargada tras Jugar');
  assert.ok(game.inspect().car.car.getObjectByName('capo').rotation.x>.95);
  await game.dispatch('interactuar');tick(90);assert.equal(game.inspect().sequence.phase,'inside',get('estado').textContent);
  const e=new Event('keydown',{cancelable:true});Object.assign(e,{code:'KeyW',key:'w'});window.dispatchEvent(e);tick(20);const up=new Event('keyup');up.code='KeyW';window.dispatchEvent(up);assert.ok(game.inspect().vehicle.x>14);
  await game.dispatch('interactuar');assert.equal(game.inspect().sequence.phase,'inside');
  const brake=new Event('keydown',{cancelable:true});Object.assign(brake,{code:'Space',key:' '});window.dispatchEvent(brake);tick(30);up.code='Space';window.dispatchEvent(up);
  await game.dispatch('interactuar');tick(25);assert.equal(game.inspect().sequence.phase,'outside',get('estado').textContent);
  await game.dispatch('stationNext');assert.equal(game.inspect().radio.index,1);await game.dispatch('mute');tick(1);assert.equal(game.inspect().features.graves,0);
  await game.dispatch('play');assert.equal(game.inspect().radio.playing,false);await game.dispatch('reset');tick(2);assert.equal(game.inspect().key.unlocked,false);assert.equal(game.inspect().vehicle.x,14);assert.equal(game.inspect().radio.playing,false);
  window.dispatchEvent(new Event('pagehide'));assert.equal(game.inspect().closed,true);
 } finally {GLTFLoader.prototype.loadAsync=originalLoad;T.TextureLoader.prototype.loadAsync=originalTexture;for(const k of globals){if(saved[k]===undefined)delete global[k];else global[k]=saved[k];}}
});
