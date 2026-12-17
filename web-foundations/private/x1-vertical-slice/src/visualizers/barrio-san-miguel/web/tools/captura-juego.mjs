// Uso: node captura.mjs "<query>" salida.png   (servidor en :8765, Chrome headless, cierra todo al acabar)
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
const [teclas = '', out = 'juego.png', espera = '6000', cam = ''] = process.argv.slice(2);
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const prof = '/private/tmp/claude-501/s/248194987202/scratchpad/cap/prof-cdp';
const port = 9333;
const p = spawn(CH, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
  `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
const kill = () => { try { p.kill('SIGKILL'); } catch {} try { rmSync(prof, { recursive: true, force: true }); } catch {} };
const limite = setTimeout(() => { console.error('timeout'); kill(); process.exit(2); }, 150000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let tabs;
  for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.length) break; } catch {} await sleep(500); }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const logs = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) pend.get(d.id)(d); else if (d.method === 'Runtime.consoleAPICalled' || d.method === 'Runtime.exceptionThrown') logs.push(JSON.stringify(d.params).slice(0, 300)); };
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await cmd('Runtime.enable'); await cmd('Page.enable');
  await cmd('Page.navigate', { url: `http://127.0.0.1:8765/web/src/game.html${cam ? '?cam=' + cam : ''}` });
  let ok = false;
  for (let i = 0; i < 120; i++) { const r = await cmd('Runtime.evaluate', { expression: 'document.getElementById("iniciar") && !document.getElementById("iniciar").disabled', returnByValue: true }); if (r.result?.result?.value === true) { ok = true; break; } await sleep(1000); }
  if (!ok) console.error('boton no habilitado');
  const rc = await cmd('Runtime.evaluate', { expression: 'JSON.stringify(document.getElementById("iniciar").getBoundingClientRect())', returnByValue: true });
  const bb = JSON.parse(rc.result.result.value); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: cx, y: cy, button: 'left', clickCount: 1 });
  await sleep(3000);
  for (const t of teclas.split(',').filter(Boolean)) { const [k, ms = '300'] = t.split(':'); await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, text: k.length === 1 ? k : undefined }); await sleep(+ms); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k }); await sleep(300); }
  await sleep(+espera);
  const tx = await cmd('Runtime.evaluate', { expression: 'document.body.innerText.slice(0,700)', returnByValue: true }); console.log(tx.result?.result?.value);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(s.result.data, 'base64'));
  if (logs.length) console.log(logs.slice(0, 5).join('\n'));
  ws.close();
} finally { clearTimeout(limite); kill(); }
