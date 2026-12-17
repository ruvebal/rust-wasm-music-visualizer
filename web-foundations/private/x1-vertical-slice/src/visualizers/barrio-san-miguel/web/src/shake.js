export const MAX_Y = 0.04;
export function inicial() { return {posicion: 0, velocidad: 0, fase: 0, y: 0, rotX: 0, rotZ: 0, cono: 0}; }
/** Muelle amortiguado, unidades SI. El estado físico no depende de reduced motion. */
export function step(estado, energia, dt, reducedMotion = false) {
  const previous = estado && Object.values(estado).every(Number.isFinite) && ['posicion','velocidad','fase','y','rotX','rotZ','cono'].every(k => Number.isFinite(estado[k])) ? estado : inicial();
  if (!Number.isFinite(dt) || dt <= 0) return previous;
  const energy = Number.isFinite(energia) ? Math.min(1, Math.max(0, energia)) : 0;
  // Silencio explícito elimina también la inercia residual.
  if (!energy) return inicial();
  const time = Math.min(dt, 0.1), count = Math.ceil(time / (1/240)), h = time/count;
  let p = Math.max(-MAX_Y, Math.min(MAX_Y, previous.posicion));
  let v = Math.max(-2, Math.min(2, previous.velocidad)), phase = previous.fase % (2*Math.PI);
  for(let i=0;i<count;i++) {
    phase = (phase + h * 2*Math.PI*7) % (2*Math.PI);
    v += (energy * 22 * Math.sin(phase) - 900*p - 30*v)*h;
    p += v*h;
    if (Math.abs(p)>MAX_Y) { p=Math.sign(p)*MAX_Y; v=0; }
  }
  const scale = reducedMotion ? 0.25 : 1;
  return {posicion:p, velocidad:v, fase:phase, y:p*scale, rotX:p*0.25*scale, rotZ:p*0.4*scale, cono:energy*0.02*Math.sin(phase*4)*scale};
}
/**
 * Frontera Rust/Wasm: crearShake({reducedMotion}).step(energia, dt) -> {y, rotX, rotZ}.
 * Metros, radianes y segundos. Estado posición/velocidad privado por instancia.
 * JS añade `cono` (metros); el adaptador Wasm debe conservarlo o devolver 0.
 * reset() pone el muelle a cero; setReducedMotion(boolean) cambia amplitud al 25 %.
 */
export function crearShake({reducedMotion = false} = {}) {
  let state=inicial();
  return {
    step(energia,dt) { state=step(state,energia,dt,reducedMotion); return {y:state.y,rotX:state.rotX,rotZ:state.rotZ,cono:state.cono}; },
    reset() { state=inicial(); },
    setReducedMotion(value) { reducedMotion=Boolean(value); }
  };
}
