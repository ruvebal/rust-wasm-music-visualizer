// Ejecutar desde cualquier directorio, después de compilar y copiar sonido.wasm.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createFallback,loadAudioFeatures} from '../src/wasm-audio.js';
const bytes=await readFile(new URL('../public/sonido.wasm',import.meta.url));
const wasm=await loadAudioFeatures({fetcher:async()=>({ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}),onStatus:console.log});
assert.equal(wasm.mode,'wasm','La prueba exige el binario; fallback no cuenta como verificación Wasm');
const js=createFallback();
const vectors=[[],[0,0,0,0,0,0,0,0],[NaN,NaN,Infinity,-1],Array(4097).fill(1),...([.5,.3,.25,.5].map(x=>[0,x,0,0,0,0,0,0])),Array(8).fill(100)];
let count=0;
for(const rate of [800,48000,NaN,-1])for(const v of vectors){const a=js.analyze(v,rate),b=wasm.analyze(v,rate);for(const k of Object.keys(a))assert.ok(Math.abs(a[k]-b[k])<1e-6,`${k}: JS=${a[k]}, Wasm=${b[k]}`);count++;}
js.reset();wasm.reset();
console.log(`PASA: ${count} vectores JS/Wasm; tolerancia 1e-6.`);
