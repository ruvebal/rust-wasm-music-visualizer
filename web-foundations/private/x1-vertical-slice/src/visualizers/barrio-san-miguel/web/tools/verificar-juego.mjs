// Prueba funcional en Chrome headless: golpe, saludo, reacción a música, radio, cofre. Uso: node verificar-juego.mjs <carpeta-salida>
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';
const out = process.argv[2] || '.'; mkdirSync(out, { recursive: true });
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const prof = '/private/tmp/claude-501/s/248194987202/scratchpad/cap/prof-ver';
const port = 9334;
const p = spawn(CH, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
const kill = () => { try { p.kill('SIGKILL'); } catch {} try { rmSync(prof, { recursive: true, force: true }); } catch {} };
const limite = setTimeout(() => { console.error('timeout'); kill(); process.exit(2); }, 280000);
const fallos = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.length) break; } catch {} await sleep(500); }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const logs = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) pend.get(d.id)(d); else if (d.method === 'Runtime.exceptionThrown') logs.push(JSON.stringify(d.params).slice(0, 300)); };
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{const G=globalThis.__juego;return await (${expression});})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails || r.result?.result?.subtype === 'error') throw new Error('Fallo en la página: ' + JSON.stringify(r.result.exceptionDetails ?? r.result.result).slice(0, 300)); return r.result?.result?.value; };
  const shot = async (name) => { const s = await cmd('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${out}/${name}.png`, Buffer.from(s.result.data, 'base64')); };
  await cmd('Runtime.enable'); await cmd('Page.enable');
  await cmd('Page.navigate', { url: 'http://127.0.0.1:8765/web/src/game.html' });
  for (let i = 0; i < 120; i++) { if (await ev('!!document.getElementById("iniciar")&&!document.getElementById("iniciar").disabled')) break; await sleep(1000); }
  const bb = JSON.parse(await ev('JSON.stringify(document.getElementById("iniciar").getBoundingClientRect())'));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, button: 'left', clickCount: 1 });
  await sleep(3000);
  const G = 'G';
  console.log('arrancado:', await ev(`${G}.inspect().started`));
  // 1) elegir un NPC caminante y colocar a Andrea a 1 m delante, mirándolo
  const info = await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.state.state==='caminando')||g.crowd.actors[0];const p=g.car.personaje;const t=a.root.position;
    p.position.set(t.x-1.0,t.y,t.z);p.rotation.y=Math.PI/2;return JSON.stringify({id:a.id,antes:a.state.state,pos:[t.x,t.y,t.z]});})()`);
  console.log('NPC objetivo:', info);
  await sleep(400);
  // alinear yaw: probar ambos signos
  const yawFix = await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(info).id});const p=g.car.personaje;const dx=a.root.position.x-p.position.x,dz=a.root.position.z-p.position.z;p.rotation.y=Math.atan2(dx,dz);return p.rotation.y;})()`);
  await ev(`${G}.dispatch('hit')`); await sleep(300);
  console.log('tras F (golpe):', await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(info).id});return a.state.state+' | '+document.getElementById('estado').textContent})()`));
  await shot('1_golpe'); await sleep(1500);
  { const e=await ev(`G.inspect().crowd.actors.find(x=>x.id===${JSON.parse(info).id}).state.state`); if(!['golpeado','enfadado','huyendo'].includes(e)) fallos.push('golpe sin reacción: '+e); }
  console.log('1,8 s después:', await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(info).id});return a.state.state})()`));
  await shot('2_huida'); await sleep(3500);
  console.log('5 s después:', await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(info).id});return a.state.state})()`));
  // 2) saludo a otro
  const info2 = await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.filter(x=>x.state.state==='caminando'||x.state.state==='hablando')[2];const p=g.car.personaje;const t=a.root.position;p.position.set(t.x-1.0,t.y,t.z);p.rotation.y=Math.atan2(1,0);return JSON.stringify({id:a.id,antes:a.state.state});})()`);
  await sleep(300);
  await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(info2).id});const p=g.car.personaje;p.rotation.y=Math.atan2(a.root.position.x-p.position.x,a.root.position.z-p.position.z)})()`);
  await ev(`${G}.dispatch('greet')`); await sleep(300);
  console.log('tras G (saludo):', info2, await ev(`(async()=>{const g=${G}.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(info2).id});return a.state.state+' | '+document.getElementById('estado').textContent})()`));
  await shot('3_saludo');
  if (!/devuelve el saludo/.test(await ev(`document.getElementById('estado').textContent`))) fallos.push('saludo sin respuesta');
  // 2b) regresión de auditoría: interactuar con una persona sentada no debe detener el juego
  const sit = await ev(`(async()=>{const g=G.inspect();const a=g.crowd.actors.find(x=>x.state.state==='sentado');const p=g.car.personaje;const t=a.root.position;p.position.set(t.x-1.0,t.y,t.z);return JSON.stringify({id:a.id,stand:a.placement.stand})})()`);
  await sleep(300);
  await ev(`(async()=>{const g=G.inspect();const a=g.crowd.actors.find(x=>x.id===${JSON.parse(sit).id});const p=g.car.personaje;p.rotation.y=Math.atan2(a.root.position.x-p.position.x,a.root.position.z-p.position.z)})()`);
  await ev(`G.dispatch('greet')`); await sleep(1500);
  await ev(`G.dispatch('hit')`); await sleep(2500);
  if (await ev('G.inspect().closed')) fallos.push('el juego se cerró tras saludar/golpear a una persona sentada');
  console.log('persona sentada', sit, '-> estado', await ev(`(async()=>{const g=G.inspect();return g.crowd.actors.find(x=>x.id===${JSON.parse(sit).id}).state.state})()`), '| juego cerrado=', await ev('G.inspect().closed'), '|', await ev(`document.getElementById('estado').textContent`));
  // 2c) huecos del mapa: puntos navegables (como los ve el movimiento del jugador) sin suelo debajo, rejilla de 1 m
  const mapa = JSON.parse(await ev(`JSON.stringify(G.huecos(1))`));
  console.log('mapa: puntos navegables', mapa.libres, '| sin suelo', mapa.sinSuelo.length, '| primeros', JSON.stringify(mapa.sinSuelo.slice(0, 12)));
  writeFileSync(`${out}/huecos.json`, JSON.stringify(mapa));
  if (mapa.sinSuelo.length) fallos.push(`mapa: ${mapa.sinSuelo.length} puntos navegables sin suelo`);
  // 3) radio
  const antes = await ev(`document.getElementById('radio-nombre').textContent`);
  await ev(`${G}.dispatch('stationNext')`); await sleep(1200);
  const e2 = await ev(`document.getElementById('radio-nombre').textContent`);
  await ev(`${G}.dispatch('stationNext')`); await sleep(1200);
  const e3 = await ev(`document.getElementById('radio-nombre').textContent`);
  await ev(`${G}.dispatch('stationPrev')`); await sleep(1200);
  const e4 = await ev(`document.getElementById('radio-nombre').textContent`);
  if (!(antes !== e2 && e2 !== e3 && e4 === e2)) fallos.push('la radio no cambió de estación hacia delante y atrás');
  console.log('radio:', antes, '->', e2, '->', e3, '-> (prev)', await ev(`document.getElementById('radio-nombre').textContent`));
  // 4) llave: segunda carga con cámara fija sobre el coche
  await cmd('Page.navigate', { url: 'http://127.0.0.1:8765/web/src/game.html?cam=19,2.8,6.5,14,0.9,2' });
  for (let i = 0; i < 120; i++) { await sleep(1000); if (await ev('!!document.getElementById("iniciar")&&!document.getElementById("iniciar").disabled&&!!globalThis.__juego')) break; }
  const bb2 = JSON.parse(await ev('JSON.stringify(document.getElementById("iniciar").getBoundingClientRect())'));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: bb2.x + bb2.width / 2, y: bb2.y + bb2.height / 2, button: 'left', clickCount: 1 });
  await sleep(2500);
  const ang0 = await ev(`(async()=>{const c=G.inspect().car.car;const g=n=>c.getObjectByName(n);return JSON.stringify({capo:+(g('capo').rotation.x*57.2958).toFixed(1),puerta:+(g('puerta_izq').parent.rotation.x*57.2958).toFixed(1)})})()`);
  console.log('antes de la llave (cofre/puerta grados):', ang0, 'unlocked=', await ev('G.inspect().key.unlocked'));
  await shot('4a_cerrado');
  for (let i = 0; i < 5; i++) { await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight' }); await sleep(250); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight' }); await sleep(100); }
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', code: 'KeyE', text: 'e' }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE' });
  await sleep(3500);
  console.log('tras E:', await ev(`document.getElementById('estado').textContent`), '| unlocked=', await ev('G.inspect().key.unlocked'));
  console.log('ángulos tras llave:', await ev(`(async()=>{const c=G.inspect().car.car;const g=n=>c.getObjectByName(n);return JSON.stringify({capo:+(g('capo').rotation.x*57.2958).toFixed(1),puerta_izq:+(g('puerta_izq').parent.rotation.x*57.2958).toFixed(1),puerta_der:+(g('puerta_der').parent.rotation.x*57.2958).toFixed(1)})})()`));
  await shot('4b_llave_abierto');
  { const c = JSON.parse(await ev(`(async()=>{const c=G.inspect().car.car;const g=n=>c.getObjectByName(n);return JSON.stringify({capo:g('capo').rotation.x*57.2958,pi:g('puerta_izq').parent.rotation.x*57.2958,pd:g('puerta_der').parent.rotation.x*57.2958})})()`)); if (!(c.capo > 30 && c.pi < -30 && c.pd < -30)) fallos.push('cofre o puertas no se abrieron: '+JSON.stringify(c)); }
  // 5) música: graves, vibración de bocinas y reacción de NPC puestos junto al coche
  let mx = 0, sum = 0, n = 0, mxPulso = 0;
  for (let i = 0; i < 80; i++) { const f = JSON.parse(await ev('JSON.stringify(G.inspect().features)')); mx = Math.max(mx, f.graves); mxPulso = Math.max(mxPulso, f.pulso || 0); sum += f.graves; n++; await sleep(100); }
  // Vibración: pico a pico por separado (metros, grados), en coordenadas locales y de mundo, durante 3 s con música.
  const vib = JSON.parse(await ev(`(async()=>{const c=G.inspect().car.car;const sus=c.getObjectByName('suspension_runtime'),cono=c.getObjectByName('cono_trasero_izq'),caja=c.getObjectByName('caja_base');
    const rng=()=>({min:Infinity,max:-Infinity}),up=(r,v)=>{r.min=Math.min(r.min,v);r.max=Math.max(r.max,v)},pp=r=>+(r.max-r.min).toFixed(5);
    const R={susY:rng(),susRx:rng(),susRz:rng(),conoLocal:rng(),conoMundoY:rng(),conoMundoX:rng(),conoMundoZ:rng(),cajaLocal:rng()};const W=new (cono.position.constructor)();
    for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,50));up(R.susY,sus.position.y);up(R.susRx,sus.rotation.x*57.2958);up(R.susRz,sus.rotation.z*57.2958);up(R.conoLocal,cono.position.z);if(caja)up(R.cajaLocal,caja.position.z);cono.getWorldPosition(W);up(R.conoMundoX,W.x);up(R.conoMundoY,W.y);up(R.conoMundoZ,W.z);}
    return JSON.stringify(Object.fromEntries(Object.entries(R).map(([k,r])=>[k,pp(r)])))})()`));
  console.log('vibración pico a pico en 3 s: carrocería Y local (m)', vib.susY, '| giro X/Z (grados)', vib.susRx, vib.susRz, '| cono eje local Z (m)', vib.conoLocal, '| caja bocina Z local (m)', vib.cajaLocal, '| cono en mundo X/Y/Z (m)', vib.conoMundoX, vib.conoMundoY, vib.conoMundoZ);
  if (!(vib.susY > 0.005 && vib.conoLocal > 0.002)) fallos.push('vibración demasiado pequeña o nula');
  console.log('graves en 8 s: máx', mx.toFixed(3), 'media', (sum / n).toFixed(3), 'pulso máx', mxPulso);
  const bass = await ev(`(async()=>{const g=G.inspect();return JSON.stringify({graves:g.features.graves,nivel:g.features.nivel,radioPlaying:g.radio.playing,audioStateTexto:document.getElementById('audio-estado').textContent})})()`);
  console.log('features:', bass);
  const cerca = await ev(`(async()=>{const g=G.inspect();const car=g.car.car.position;const ws=g.crowd.actors.filter(a=>a.state.state==='caminando').slice(0,3);ws.forEach((a,i)=>{a.root.position.set(car.x+3+i*0.8,a.root.position.y,car.z+2.5);});return JSON.stringify(ws.map(a=>a.id))})()`);
  await sleep(2500);
  console.log('NPC puestos junto al coche', cerca, '->', await ev(`(async()=>{const g=G.inspect();return JSON.stringify(JSON.parse('${cerca}').map(id=>g.crowd.actors.find(a=>a.id===id).state.state))})()`));
  await shot('5_musica');
  if (!(await ev(`JSON.parse('${cerca}').every(id=>['reaccion_musica','atacando','yendose'].includes(G.inspect().crowd.actors.find(a=>a.id===id).state.state))`))) fallos.push('NPC junto al coche no reaccionan a la música');
  // 6) conducción en primera persona, sin cámara fija: carga limpia
  await cmd('Page.navigate', { url: 'http://127.0.0.1:8765/web/src/game.html' });
  for (let i = 0; i < 120; i++) { await sleep(1000); if (await ev('!!document.getElementById("iniciar")&&!document.getElementById("iniciar").disabled&&!!globalThis.__juego')) break; }
  const bb3 = JSON.parse(await ev('JSON.stringify(document.getElementById("iniciar").getBoundingClientRect())'));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: bb3.x + bb3.width / 2, y: bb3.y + bb3.height / 2, button: 'left', clickCount: 1 });
  await sleep(2500);
  for (let i = 0; i < 5; i++) { await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight' }); await sleep(250); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight' }); await sleep(100); }
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', code: 'KeyE', text: 'e' }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE' }); await sleep(3500);
  console.log('cámara fija activa en esta carga:', await ev('new URLSearchParams(location.search).has("cam")'));
  // subir con E, acelerar 8 s, comprobar desplazamiento, suelo y bajar
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', code: 'KeyE', text: 'e' }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE' });
  for (let i = 0; i < 120; i++) { await sleep(500); if (await ev('G.inspect().sequence.phase') === 'inside') break; }
  const fase = await ev('G.inspect().sequence.phase'); console.log('fase tras E para subir:', fase);
  if (fase !== 'inside') fallos.push('no se pudo subir al coche: fase ' + fase);
  else {
    const yCoche = await ev('G.inspect().car.car.position.y'); console.log('altura del coche al subir (m):', (+yCoche).toFixed(3), '| cabeceo/alabeo (grados):', await ev('(()=>{const r=G.inspect().car.car.rotation;return (r.x*57.2958).toFixed(2)+" / "+(r.z*57.2958).toFixed(2)})()')); if (Math.abs(yCoche) > 0.05) fallos.push('el coche está a y=' + yCoche + ' sobre el asfalto (se esperaba ~0)');
    const v0 = JSON.parse(await ev('JSON.stringify({x:G.inspect().vehicle.x,z:G.inspect().vehicle.z})'));
    await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', text: 'w' }); await sleep(8000); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW' });
    const v1 = JSON.parse(await ev('JSON.stringify({x:G.inspect().vehicle.x,z:G.inspect().vehicle.z,speed:G.inspect().vehicle.speed,closed:G.inspect().closed})'));
    const dist = Math.hypot(v1.x - v0.x, v1.z - v0.z); console.log('conducción 8 s con W: distancia', dist.toFixed(1), 'm, velocidad', (+v1.speed).toFixed(1), '| cerrado=', v1.closed);
    await shot('6_conduccion');
    if (!(dist > 3) || v1.closed) fallos.push('el coche no avanzó o el juego se cerró al conducir');
    await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', text: ' ' }); await sleep(3000); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space' });
    await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', code: 'KeyE', text: 'e' }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e', code: 'KeyE' });
    for (let i = 0; i < 40; i++) { await sleep(500); if (await ev('G.inspect().sequence.phase') === 'outside') break; }
    const f2 = await ev('G.inspect().sequence.phase'); console.log('fase tras bajar:', f2); if (f2 !== 'outside') fallos.push('no se pudo bajar del coche: fase ' + f2);
  }
  if (logs.length) fallos.push('excepciones: ' + logs.length);
  if (!(await ev('G.inspect().key.unlocked'))) fallos.push('la llave no desbloqueó el coche');
  console.log(fallos.length ? 'FALLA: ' + fallos.join('; ') : 'TODAS LAS COMPROBACIONES PASAN');
  process.exitCode = fallos.length ? 1 : 0;
  if (logs.length) console.log('EXCEPCIONES:', logs.slice(0, 3).join('\n'));
  ws.close();
} finally { clearTimeout(limite); kill(); }
