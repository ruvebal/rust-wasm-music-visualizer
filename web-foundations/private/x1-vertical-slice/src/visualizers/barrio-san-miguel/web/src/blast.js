/**
 * El volumen máximo del sitio no debe superar lo que el limitador permite;
 * hay un control de volumen visible y accesible en demo.html.
 * El compresor no es un techo absoluto: salida recorta muestras a -6 dBFS.
 * Esto limita la señal digital, no el volumen físico del dispositivo.
 */
export function crearBlast(ctx, fuente) {
  const filtro = ctx.createBiquadFilter(); filtro.type='highpass'; filtro.frequency.value=60;
  const ganancia = ctx.createGain(); ganancia.gain.value=0;
  const limitador = ctx.createDynamicsCompressor();
  limitador.threshold.value=-6; limitador.knee.value=0; limitador.ratio.value=20;
  limitador.attack.value=0.003; limitador.release.value=0.1;
  const salida=ctx.createWaveShaper(), ceiling=10**(-6/20);
  salida.curve=Float32Array.from({length:4097},(_,i)=>Math.max(-ceiling,Math.min(ceiling,i/2048-1)));
  const analyser=ctx.createAnalyser(); analyser.fftSize=8192; analyser.smoothingTimeConstant=0;
  // Tras el analizador: altavoz roto (graves) y lejanía (distancia al coche). El análisis no cambia.
  const seco=ctx.createGain(), drive=ctx.createGain(), roto=ctx.createWaveShaper(), mojado=ctx.createGain(), mezcla=ctx.createGain();
  const lejania=ctx.createBiquadFilter(), distancia=ctx.createGain();
  seco.gain.value=1; drive.gain.value=9; mojado.gain.value=0; lejania.type='lowpass'; lejania.frequency.value=20000; distancia.gain.value=1;
  roto.curve=Float32Array.from({length:4097},(_,i)=>{const x=i/2048-1,y=Math.sign(x)*Math.min(1,Math.abs(x)*1.4+.18*Math.sin(x*37));return y*ceiling;});
  fuente.connect(filtro); filtro.connect(ganancia); ganancia.connect(limitador);
  limitador.connect(salida); salida.connect(analyser); analyser.connect(seco); analyser.connect(drive);
  drive.connect(roto); roto.connect(mojado); seco.connect(mezcla); mojado.connect(mezcla);
  const techo=ctx.createWaveShaper(); techo.curve=salida.curve; // el techo de -6 dBFS vale también tras mezclar, filtrar y atenuar
  mezcla.connect(lejania); lejania.connect(distancia); distancia.connect(techo); techo.connect(ctx.destination); // techo al final: el filtro de lejanía puede sobrepasar el recorte (medido +0,44 dB con distorsión 1)
  const bins=new Float32Array(analyser.frequencyBinCount);
  let target=0, userVolume=1, disposed=false;
  let startTime=ctx.currentTime, startValue=0, endValue=0;
  function ramp() {
    if(disposed) return;
    const now=ctx.currentTime;
    const current=startValue+(endValue-startValue)*Math.min(1,Math.max(0,(now-startTime)/0.4));
    ganancia.gain.cancelScheduledValues(now); ganancia.gain.setValueAtTime(current,now);
    startTime=now; startValue=current; endValue=target*userVolume;
    ganancia.gain.linearRampToValueAtTime(endValue,now+0.4);
  }
  return {
    filtro,ganancia,limitador,salida,analyser,seco,mojado,techo,lejania,distancia,
    /** 0 a 1: cuánto del sonido pasa por el altavoz roto. Con 1 casi no queda señal limpia. */
    setDistorsion(value) { if(!Number.isFinite(value)) return; const a=Math.max(0,Math.min(1,value)); mojado.gain.value=a; seco.gain.value=1-.85*a; },
    /** Metros hasta el coche: más lejos, menos volumen y menos agudos. Dentro del coche, 0. */
    setDistancia(metros) { if(!Number.isFinite(metros)||metros<0) return; distancia.gain.value=Math.max(0,1/(1+(metros/3.5)**2)-metros/90); lejania.frequency.value=Math.max(500,20000/(1+metros/5)); },
    setVolumen(value) { if(Number.isFinite(value)) { target=Math.max(0,Math.min(1,value)); ramp(); } },
    setMaximo(value) { this.setVolumen(value ? 1 : 0.35); },
    setControlVolumen(value) { if(Number.isFinite(value)) {userVolume=Math.max(0,Math.min(1,value)); ramp();} },
    energiaGraves() {
      if(disposed || ctx.state !== 'running') return 0;
      analyser.getFloatFrequencyData(bins);
      const hz=ctx.sampleRate/analyser.fftSize;
      const first=Math.max(1,Math.ceil(20/hz)), last=Math.min(bins.length-1,Math.floor(150/hz));
      let sum=0;
      for(let i=first;i<=last;i++) if(Number.isFinite(bins[i])) sum+=10**(Math.min(0,bins[i])/10);
      return Math.min(1,Math.sqrt(sum));
    },
    dispose() {
      if(disposed) return; disposed=true;
      fuente.disconnect(filtro);
      for(const node of [filtro,ganancia,limitador,salida,analyser,seco,drive,roto,mojado,mezcla,techo,lejania,distancia]) node.disconnect();
    }
  };
}
