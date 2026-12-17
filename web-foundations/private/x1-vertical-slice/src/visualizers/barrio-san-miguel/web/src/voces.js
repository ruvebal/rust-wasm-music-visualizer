/**
 * Voces de los vecinos enojados (ElevenLabs, voz diseñada «Vecino enojado CDMX», español de México).
 * El volumen cae con la distancia al oyente y se pierden agudos: cuanto más lejos, menos se oye.
 */
const LINEAS = Object.freeze({
  ataque: ['/assets/voces/v1.mp3', '/assets/voces/v2.mp3'],
  furia: ['/assets/voces/v3.mp3', '/assets/voces/v4.mp3', ...Array.from({length: 11}, (_, i) => `/assets/voces/v${i + 6}.mp3`)],
  golpe: ['/assets/voces/v5.mp3', ...Array.from({length: 6}, (_, i) => `/assets/voces/g${i + 1}.mp3`)],
  chisme: Array.from({length: 24}, (_, i) => `/assets/voces/c${i + 1}.mp3`),
});
export function volumenPorDistancia(metros) {
  return Number.isFinite(metros) && metros >= 0 ? 1 / (1 + (metros / 7) ** 2) : 0;
}
export function crearVoces(ctx, {fetcher = globalThis.fetch} = {}) {
  const buffers = new Map(), activas = new Set(), master = ctx.createGain(); let closed = false, turno = 0;
  master.gain.value = 1; master.connect(ctx.destination);
  const cargando = Promise.allSettled(Object.entries(LINEAS).flatMap(([tipo, urls]) => urls.map(async (url, i) => {
    const response = await fetcher(url); if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (!closed) buffers.set(`${tipo}${i}`, buffer);
  })));
  return {
    cargando,
    /** posicion: {x,z} del NPC; oyente: {x,z}; yaw: orientación de la cámara para el paneo. */
    hablar(tipo, posicion, oyente, yaw = 0) {
      if (closed || !LINEAS[tipo] || !posicion || !oyente) return false;
      const n = LINEAS[tipo].length, i = turno++ % n, buffer = buffers.get(`${tipo}${i}`); if (!buffer) return false;
      const dx = posicion.x - oyente.x, dz = posicion.z - oyente.z, d = Math.hypot(dx, dz), v = volumenPorDistancia(d);
      if (v < .01) return false;
      const fuente = ctx.createBufferSource(), ganancia = ctx.createGain(), filtro = ctx.createBiquadFilter();
      fuente.buffer = buffer; ganancia.gain.value = Math.min(1, v * 1.4); filtro.type = 'lowpass'; filtro.frequency.value = Math.max(700, 16000 / (1 + d / 4));
      fuente.connect(filtro); filtro.connect(ganancia);
      let ultimo = ganancia;
      if (typeof ctx.createStereoPanner === 'function') { const pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (d || 1))); ganancia.connect(pan); ultimo = pan; }
      ultimo.connect(master); const nodos = [fuente, filtro, ganancia, ultimo]; activas.add(fuente); fuente.__nodos = nodos;
      fuente.onended = () => { for (const n of new Set(nodos)) n.disconnect(); activas.delete(fuente); };
      fuente.start(); return true;
    },
    /** Ganancia general (0 a 1): silencio y volumen del usuario, también sobre frases ya en curso. */
    setVolumen(v) { if (Number.isFinite(v)) master.gain.value = Math.max(0, Math.min(1, v)); },
    dispose() { closed = true; for (const f of activas) { f.onended = null; try { f.stop(); } catch {} for (const n of new Set(f.__nodos)) n.disconnect(); } activas.clear(); master.disconnect(); buffers.clear(); },
  };
}
