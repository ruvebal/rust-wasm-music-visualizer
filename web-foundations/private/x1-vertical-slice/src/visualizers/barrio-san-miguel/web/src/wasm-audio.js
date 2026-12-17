export const CAPACITY = 4096;
export const FEATURE_NAMES = ['graves', 'medios', 'agudos', 'centroide', 'pulso', 'nivel'];
export const bounded = v => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
export const silence = () => Object.fromEntries(FEATURE_NAMES.map(k => [k, 0]));
/** Amplitudes lineales 0..1, bin i = i*sampleRate/(2*N). Sin DC. */
export function analyzeSpectrum(spectrum, sampleRate = 48000, previous = false) {
  const n = spectrum?.length;
  if (!Number.isInteger(n) || n < 1 || n > CAPACITY || !Number.isFinite(sampleRate) || sampleRate <= 0) return {features: silence(), latched: false};
  const bands = [0, 0, 0]; let weight = 0, weightedHz = 0;
  for (let i = 1; i < n; i++) {
    const hz = i * sampleRate / (2 * n), a = bounded(Math.fround(spectrum[i]));
    if (hz < 20) continue;
    bands[hz <= 150 ? 0 : hz <= 2000 ? 1 : 2] += a * a;
    weight += a; weightedHz += a * hz;
  }
  const [graves, medios, agudos] = bands.map(v => bounded(Math.sqrt(v)));
  const latched = previous === true ? graves > .25 : graves >= .45;
  const rms = bounded(Math.sqrt(bands.reduce((a, b) => a + b, 0)));
  return {features: {graves, medios, agudos, centroide: weight ? bounded(weightedHz / weight / (sampleRate / 2)) : 0,
    pulso: latched && !previous ? 1 : 0, nivel: bounded(1.25 * rms / (.25 + rms))}, latched};
}
export function createFallback() {
  let latched = false;
  return {mode: 'js', analyze(spectrum, rate) {const result = analyzeSpectrum(spectrum, rate, latched); latched = result.latched; return result.features;}, reset() {latched = false;}};
}
export async function loadAudioFeatures({url = '/web/public/sonido.wasm', onStatus = () => {}, fetcher = globalThis.fetch} = {}) {
  try {
    const response = await fetcher(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const {instance} = await WebAssembly.instantiate(await response.arrayBuffer(), {});
    const e = instance.exports;
    if (!(e.memory instanceof WebAssembly.Memory) || !['input_ptr','output_ptr','process','reset','capacity'].every(k => typeof e[k] === 'function') || e.capacity() !== CAPACITY) throw new Error('ABI incompatible');
    e.reset();
    onStatus('Rust/Wasm activo');
    return {mode: 'wasm', analyze(spectrum, rate = 48000) {
      const valid = Number.isInteger(spectrum?.length) && spectrum.length <= CAPACITY && spectrum.length > 0 && Number.isFinite(rate) && rate > 0;
      if (!valid) {e.reset(); return silence();}
      new Float32Array(e.memory.buffer, e.input_ptr(), spectrum.length).set(spectrum);
      e.process(spectrum.length, rate);
      return Object.fromEntries(Array.from(new Float32Array(e.memory.buffer, e.output_ptr(), 6), (v,i) => [FEATURE_NAMES[i],bounded(v)]));
    }, reset() {e.reset();}};
  } catch (error) {
    onStatus(`Wasm no disponible (${error.message}). Fallback JS activo; compilación pendiente.`);
    return createFallback();
  }
}
