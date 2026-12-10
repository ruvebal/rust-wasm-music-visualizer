// Comprueba, una por una, las exigencias de CHALLENGE.md que se pueden comprobar sin navegador.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=path.join(__dirname,'..','..'),leer=f=>fs.readFileSync(path.join(R,f),'utf8');
const html=leer('web/src/game.html'),juego=leer('web/src/game.js');

test('1 concepto: docs/CONCEPTO.md existe y explica el contexto mexicano',()=>{assert.match(leer('docs/CONCEPTO.md'),/Contexto mexicano/);});
test('2 tabla característica → propiedad → percepción en docs/MAPEO.md',()=>{assert.match(leer('docs/MAPEO.md'),/\| Característica \| Propiedad visual \| Percepción buscada \|/);});
test('3 créditos: el autoestéreo de Nohal cita su licencia CC BY-SA',()=>{const c=leer('docs/CREDITOS.md');assert.match(c,/Nohal/);assert.match(c,/CC BY-SA/);});
test('4 defensa de dos minutos en cuatro franjas',()=>{const d=leer('docs/DEFENSA.md');for(const f of ['0:00 a 0:25','0:25 a 0:55','0:55 a 1:25','1:25 a 2:00'])assert.ok(d.includes(f),f);});
test('5 AI-USE.md sigue la plantilla del reto',()=>{const a=leer('web/AI-USE.md');for(const h of ['## Tools and dates','## Contributions','## Verification','## Authorship statement'])assert.ok(a.includes(h),h);});
test('6 AI-USE.md deja constar la sugerencia rechazada y la limitación',()=>{const a=leer('web/AI-USE.md');assert.match(a,/One suggestion I rejected and why/);assert.match(a,/One limitation or uncertainty that remains/);});
test('7 README explica cómo ejecutar y probar',()=>{const r=leer('README.md');assert.match(r,/npm test/);assert.match(r,/game\.html/);});
test('8 el Wasm es un módulo WebAssembly válido',()=>{const b=fs.readFileSync(path.join(R,'web/public/sonido.wasm'));assert.deepEqual([...b.subarray(0,4)],[0,0x61,0x73,0x6d]);});
test('9 el Wasm exporta el contrato de memoria y proceso',async()=>{const m=await WebAssembly.compile(fs.readFileSync(path.join(R,'web/public/sonido.wasm')));const n=WebAssembly.Module.exports(m).map(e=>e.name);for(const e of ['memory','capacity','input_ptr','output_ptr','process','reset'])assert.ok(n.includes(e),e);});
test('10 el crate Rust se compila como cdylib',()=>{assert.match(leer('rust/sonido/Cargo.toml'),/crate-type = \["cdylib"/);});
test('11 el visualizador exporta createVisualizer con el contrato del reto',()=>{assert.match(leer('web/src/visualizer.js'),/export function createVisualizer\(\{\s*scene,\s*THREE,\s*features,\s*options/);});
test('12 controles de transporte en el HTML: reproducir, volumen, buscar, repetir, reiniciar',()=>{for(const id of ['musica','volumen','seek','loop','reset','silenciar'])assert.match(html,new RegExp(`id="${id}"`),id);});
test('13 la página declara idioma y tiene regiones de estado accesibles',()=>{assert.match(html,/<html lang="es">/);assert.match(html,/role="status"/);assert.match(html,/aria-live="polite"/);});
test('14 el movimiento reducido se lee de prefers-reduced-motion',()=>{assert.match(juego,/matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);});
test('15 hay un camino de error visible para el audio y el Wasm',()=>{assert.match(html,/id="audio-estado"/);assert.match(html,/id="wasm-estado"/);assert.match(html,/id="estado"/);});
test('16 ningún archivo versionado contiene claves',()=>{
  const re=/(sk_[a-zA-Z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|xi-api-key\s*[:=]\s*\S{10,}|-----BEGIN [A-Z ]*PRIVATE KEY)/;
  for(const d of ['web/src','web/test','docs','rust/sonido/src','.github'])for(const f of fs.readdirSync(path.join(R,d),{recursive:true})){const p=path.join(R,d,f);if(fs.statSync(p).isFile()&&/\.(js|cjs|mjs|md|rs|toml|yml|html|json)$/.test(f))assert.doesNotMatch(fs.readFileSync(p,'utf8'),re,p);}
});
test('17 .gitignore deja fuera node_modules y target',()=>{const g=leer('.gitignore');assert.match(g,/node_modules\//);assert.match(g,/target\//);});
test('18 las 46 voces son MP3 reales (no vacíos)',()=>{
  const dir=path.join(R,'assets/voces'),fs_=fs.readdirSync(dir).filter(f=>f.endsWith('.mp3'));
  assert.equal(fs_.length,46);
  for(const f of fs_){const b=fs.readFileSync(path.join(dir,f));assert.ok(b.length>3000,`${f} pesa ${b.length}`);assert.ok((b[0]===0x49&&b[1]===0x44&&b[2]===0x33)||(b[0]===0xff&&(b[1]&0xe0)===0xe0),`${f} sin cabecera MP3`);}
});
test('19 los recuentos de voces de los documentos coinciden con los archivos',()=>{
  const n=p=>fs.readdirSync(path.join(R,'assets/voces')).filter(f=>f.startsWith(p)).length;
  assert.deepEqual([n('v'),n('g'),n('c')],[16,6,24]);
  const d=leer('docs/DEFENSA.md');assert.match(d,/veinticuatro frases de chisme/);assert.match(d,/dieciséis mentadas/);assert.match(d,/seis gritos/);
});
test('20 todo modelo .glb que pide el código existe en el repositorio',()=>{
  const faltan=[];
  for(const f of fs.readdirSync(path.join(R,'web/src')).filter(x=>x.endsWith('.js'))){
    for(const m of leer('web/src/'+f).matchAll(/['"`](\/assets\/[A-Za-z0-9_\-./]+\.glb)['"`]/g))if(!fs.existsSync(path.join(R,m[1])))faltan.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(faltan,[]);
});
test('21 el despliegue a Pages ejecuta las pruebas antes de montar el sitio',()=>{const w=leer('.github/workflows/pages.yml');assert.ok(w.indexOf('npm test')>0&&w.indexOf('npm test')<w.indexOf('Montar el sitio'));});
