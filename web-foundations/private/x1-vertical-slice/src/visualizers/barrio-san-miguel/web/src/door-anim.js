export const MAX_ANGULO = 65 * Math.PI / 180;
export function inicial() { return {angulo: 0, velocidad: 0}; }
/**
 * ang = {angulo (radianes), velocidad (rad/s)}. Objetivo normalizado 0..1.
 * Solución analítica del muelle crítico (ζ=1, ω=16 rad/s), sin Euler.
 * A los 0,6 s queda <0,1 % del recorrido; ese umbral fija el reposo exacto.
 * Guardar velocidad permite invertir el objetivo sin saltar de posición.
 */
export function step(ang, objetivo, dt, reducedMotion = false) {
  const valid = ang && Number.isFinite(ang.angulo) && Number.isFinite(ang.velocidad);
  const previous = valid ? ang : inicial();
  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(objetivo) || objetivo < 0 || objetivo > 1) return previous;
  const target = objetivo * MAX_ANGULO;
  if (reducedMotion) return {angulo: target, velocidad: 0};
  const t = Math.min(dt, 2);
  const x = Math.max(0, Math.min(MAX_ANGULO, previous.angulo)) - target;
  const v = Math.max(-20, Math.min(20, previous.velocidad));
  const c = v + 16 * x, decay = Math.exp(-16 * t);
  const raw = target + (x + c * t) * decay;
  const angle = Math.max(0, Math.min(MAX_ANGULO, raw));
  const velocity = (v - 16 * c * t) * decay;
  if (Math.abs(angle-target) <= MAX_ANGULO * 0.001 && Math.abs(velocity) < 0.02) return {angulo: target, velocidad: 0};
  return {angulo: angle, velocidad: angle === raw ? velocity : 0};
}
