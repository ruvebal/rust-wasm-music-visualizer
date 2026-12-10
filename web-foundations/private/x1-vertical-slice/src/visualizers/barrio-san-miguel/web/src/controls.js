/** Atajos sin interceptar escritura, composición, modificadores o repetición. */
export function eventoTeclado(e) {
  const tag=e.target?.tagName?.toUpperCase();
  if(e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.target?.isContentEditable || ['INPUT','TEXTAREA','SELECT','BUTTON'].includes(tag)) return null;
  const key=typeof e.key==='string'?e.key.toLowerCase():'';
  return key==='e'?'interactuar':key==='m'?'musica':key==='r'?'reset':null;
}
export function conectarControles({target, interactuar, musica, reset, silenciar, volumen, dispatch, onVolume}) {
  const bindings=[];
  function bind(node,type,fn) { node.addEventListener(type,fn); bindings.push(()=>node.removeEventListener(type,fn)); }
  bind(target,'keydown', e=>{ const event=eventoTeclado(e); if(event) {e.preventDefault(); dispatch(event);} });
  for(const [button,event] of [[interactuar,'interactuar'],[musica,'musica'],[reset,'reset'],[silenciar,'silenciar']]) bind(button,'click',()=>dispatch(event));
  bind(volumen,'input',()=>onVolume(Number(volumen.value)));
  return ()=>bindings.forEach(remove=>remove());
}

/** E sigue siendo coche; dentro del panel de radio E/→ sintoniza. */
export function gameKey(e,radioFocus=false) {
  const tag=e?.target?.tagName?.toUpperCase();
  if(!e||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(tag))return null;
  const key=typeof e.key==='string'?e.key.toLowerCase():'';
  if(radioFocus && ['q','e','arrowleft','arrowright'].includes(key))return ['q','arrowleft'].includes(key)?'stationPrev':'stationNext';
  if(['q','t'].includes(key))return key==='q'?'stationPrev':'stationNext';
  if(tag==='BUTTON')return null;
  return {e:'interactuar',q:'stationPrev',t:'stationNext',f:'hit',g:'greet',v:'camera',m:'mute',p:'play',r:'reset',o:'loop','[':'seekBack',']':'seekForward','-':'gainDown','+':'gainUp','=':'gainUp',h:'help'}[key]??null;
}
export function bindGameKeyboard(target,dispatch,radioFocus=()=>false) {
  const listener=e=>{const action=gameKey(e,radioFocus(e));if(action){e.preventDefault();dispatch(action);}};
  target.addEventListener('keydown',listener);return ()=>target.removeEventListener('keydown',listener);
}
