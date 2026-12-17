# Declaración de uso de IA, materiales y música

Borrador redactado con IA a partir de lo que consta en el proyecto. Andrea tiene que leerlo, corregir lo que no sea cierto y firmarlo como suyo. Lo que no se ha podido comprobar figura como pendiente.

## Quién hizo qué

Dirigí yo el diseño: el barrio, los personajes, las interacciones, las teclas, el límite de peatones animados y el contrato entre Rust/Wasm y la escena. La IA escribió código y textos bajo mi dirección y yo decidí qué se quedaba.

- **Claude (Anthropic):** instaló Rust, compiló el módulo a `web/public/sonido.wasm`, escribió y corrigió gran parte de `web/src/`, redactó la documentación y generó las voces de los vecinos con ElevenLabs a partir de textos que escribió con mis indicaciones.
- **Codex (OpenAI):** escribió código y textos de la primera versión y actuó como auditor de solo lectura. Su último veredicto formal fue PASA en lógica (ronda 25); el resto de cambios posteriores no ha pasado por auditoría.
- **ElevenLabs:** las 46 frases de `assets/voces/` con tres voces diseñadas o elegidas por mí («Vecino enojado CDMX», «Vecina chismosa CDMX», «Chica chismosa CDMX»). Nadie ha comprobado todavía que el acento suene mexicano.
- **Verificación:** 50 pruebas automáticas (`npm test`). No se ha comprobado en un navegador real el sonido, las voces, la vibración ni la conducción con las teclas mantenidas.

Detalle técnico en `web/AI-USE.md`.

## Materiales y modelos

La lista completa, con lo que sigue pendiente de confirmar (procedencia de los kits de casas, props, texturas, fondos, Tripo y Mixamo), está en `docs/CREDITOS.md`. Un modelo tiene licencia con obligaciones:

- **Car Radio** (autoestéreo), de Nohal, https://sketchfab.com/3d-models/car-radio-174423542ed8409aaac4ebefcaa8d0ae, licencia CC BY-SA 4.0. Se atribuye al autor y las adaptaciones se comparten con la misma licencia.

## Música

Las diez emisoras del juego leen sus canciones de `web/audio-local/1.mp3` a `10.mp3`. Son grabaciones comerciales que tengo en mi ordenador, usadas como material de prueba:

- Emisora 7: Quevedo (Kassandra, Duro, Iguales).
- Emisora 8: «Estar Así Siempre», nsqk y Julieta Venegas.
- Emisora 9: «Milko Freestyle», C. Tangana y Agorazein.
- Emisora 10: «BIAF», Young Miko.
- Emisoras 1 a 6: procedencia por confirmar. Las completará Andrea.

Lo que declaro sobre ellas:

1. **Las incluyo en el repositorio (privado) por decisión mía.** Son las grabaciones originales, sin licencia de redistribución. El juego las distorsiona al reproducirlas; esa distorsión no las convierte en otra obra ni sustituye a una licencia. Si se borran, el juego suena con una síntesis propia, programada con osciladores y ruido, sin muestras comerciales.
2. **Las proceso en tiempo real** (filtro, distorsión, volumen y análisis) para que el barrio reaccione. Ese procesado no cambia de quién es la grabación ni sustituye a una licencia, y no lo alego como permiso de uso.
3. **Su uso es académico y local**, en mi equipo, para probar el instrumento.
4. **Asumo yo la responsabilidad** de cualquier reclamación relacionada con el uso de esas canciones en mi equipo y en la presentación.

## Pendiente antes de entregar

- Completar la procedencia de las emisoras 1 a 6 y de los materiales sin confirmar de `docs/CREDITOS.md`.
- Comprobar en `docs/CONCEPTO.md` que el texto es mío y suena a mí.
- Ensayar la defensa de `docs/DEFENSA.md` con cronómetro.
- Probar el juego completo en mi Mac con sonido.
