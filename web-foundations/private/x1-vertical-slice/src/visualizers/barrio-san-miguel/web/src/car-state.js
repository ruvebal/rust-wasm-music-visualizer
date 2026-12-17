const animations = Object.freeze({fuera: null, acercandose: 'caminar', subiendo: 'subir_tsuru', dentro: 'abrir_puerta_sentarse', bajando: 'subir_tsuru', fuera_musica: null});
function crear(estado, silenciado = false) {
  const puertas = ['subiendo', 'bajando', 'fuera_musica'].includes(estado) ? 1 : 0;
  const volumen = !silenciado && ['subiendo', 'dentro', 'bajando', 'fuera_musica'].includes(estado) ? 1 : 0;
  return {estado, puertas, volumen, animacion: animations[estado], silenciado};
}
function valido(s) {
  if (!s || !Object.hasOwn(animations, s.estado) || typeof s.silenciado !== 'boolean') return false;
  const expected = crear(s.estado, s.silenciado);
  return Object.keys(expected).every(key => s[key] === expected[key]);
}
export function inicial() { return crear('fuera'); }
/** Reducer inmutable. Distancia en metros; solo E necesita 0 <= distancia < 3. */
export function transicion(anterior, evento, distancia) {
  if (!valido(anterior)) return anterior;
  const {estado, silenciado} = anterior;
  if (evento === 'reset') return inicial();
  if (evento === 'silenciar') return estado === 'fuera_musica' ? inicial() : crear(estado, true);
  if (evento === 'musica') {
    if (estado === 'fuera') return crear('fuera_musica');
    if (estado === 'fuera_musica') return inicial();
    if (estado === 'dentro') return crear(estado, !silenciado);
    return anterior;
  }
  if (evento !== 'interactuar' || !Number.isFinite(distancia) || distancia < 0 || distancia >= 3) return anterior;
  if (estado === 'fuera' || estado === 'fuera_musica') return crear('acercandose');
  if (estado === 'dentro') return crear('bajando', silenciado);
  return anterior;
}
/** Señal interna de llegada/fin de clip, separada de los eventos públicos. */
export function avanzar(anterior) {
  if (!valido(anterior)) return anterior;
  const next = {acercandose: 'subiendo', subiendo: 'dentro', bajando: 'fuera'}[anterior.estado];
  return next ? crear(next, next === 'fuera' ? false : anterior.silenciado) : anterior;
}
export function mensaje(s) {
  if (s.puertas && s.volumen) return 'Puertas arriba, música al máximo';
  if (s.puertas) return 'Puertas arriba, música silenciada';
  if (s.estado === 'dentro') return s.volumen ? 'Dentro del Tsuru, música al máximo' : 'Dentro del Tsuru, música silenciada';
  return s.estado === 'acercandose' ? 'Acercándose al Tsuru' : 'Fuera del Tsuru, música apagada';
}
