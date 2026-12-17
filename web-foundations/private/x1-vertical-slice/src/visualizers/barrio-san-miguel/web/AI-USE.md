# AI-use declaration

Plantilla del reto cumplimentada con lo que consta en el proyecto. Lo marcado como pendiente solo puede completarlo Andrea.

## Tools and dates

- Tool/model: OpenAI Codex (código inicial, documentos y auditorías de solo lectura), Claude (Anthropic; compilación de Rust, correcciones, pruebas, textos de voces) y ElevenLabs (voces de los vecinos).
- Dates or sessions: varias sesiones hasta el 10 dic 2026. Pendiente: Andrea confirma las fechas de las primeras.
- What I supplied as context: el encargo con el barrio, los assets a reutilizar, las interacciones, el contrato Rust/Wasm y el límite de peatones animados. Las canciones comerciales no se dieron a ningún modelo.

## Contributions

- Explanation, planning or debugging assistance: Codex y Claude depuraron colisiones, el atropello, la radio y el ciclo de vida de la página.
- Code or prose generated or transformed: Codex escribió el Rust (`rust/sonido/src/lib.rs`) a partir de mi contrato, y el código y la documentación de `web/` y `docs/`. Claude compiló el Wasm y corrigió código. Las 46 frases de voz salen de ElevenLabs con textos redactados con Claude.
- Files and sections affected: `web/src/`, `rust/sonido/`, `docs/`, `assets/voces/`.

## Verification

- Tests and commands I ran: `cd web && npm test` (50 pruebas, 0 fallos); comparación de 36 vectores entre Wasm y JavaScript; arranque del juego en Chrome sin pantalla con `web/tools/verificar-juego.mjs`.
- Behaviours I checked in the browser: pendiente de Andrea. Hasta ahora solo se comprobó en Chrome sin pantalla; nadie ha oído el sonido real ni conducido con las teclas mantenidas.
- One suggestion I rejected and why: pendiente de Andrea. Sí se modificó una propuesta: el empuje entre peatones los metía en paredes y el atropello los traspasaba; tras la auditoría de Codex se movieron por la función de colisiones y se añadieron pruebas.
- One limitation or uncertainty that remains: el sonido real, la conducción, el rendimiento en una GPU real y los créditos de origen de varios assets (`docs/CREDITOS.md`).

## Authorship statement

Pendiente de Andrea. Solo puede firmarla si explica con sus palabras la arquitectura, el mapeo de características a efectos visuales, la interacción principal y el comportamiento ante fallos, y acepta la responsabilidad del trabajo entregado.

## Registro detallado

OpenAI Codex escribió el código nuevo de NPC, vehículo, radio, análisis Rust/JS y visualizador. También amplió la integración del juego, los controles y las pruebas, y redactó los documentos de esta entrega. Trabajó en una sola sesión, sin subagentes. No generó modelos, imágenes, música comercial ni nuevas animaciones mediante servicios de pago.

Andrea definió el barrio, los assets que había que reutilizar, las interacciones, las teclas principales, el límite de peatones animados y el contrato Rust/Wasm. También pidió conservar los módulos existentes, usar síntesis cuando no hubiera archivos locales, escribir solo en `web/`, `rust/` y `docs/` y no instalar Rust. Esas decisiones figuran en su encargo. La aprobación final de la apariencia, los textos y el resultado sonoro está pendiente.

Codex eligió resolver el conflicto de E con un contexto de foco: fuera del panel Radio, E controla el coche; dentro, E y la flecha derecha cambian de estación. Conservó el rig, el controlador del coche y la secuencia de entrada. Añadió un gesto de llave recortando `saludo_1`, con una duración de 0,8 s. Las bandas, los umbrales de reacción y las amplitudes están explicados en `docs/MAPEO.md`.

Se ejecutaron tests de Node con lógica pura, geometría real de los GLB y una integración que sustituye DOM, render y Web Audio por dobles de prueba. Pasaron los chequeos de sintaxis de JavaScript y el detector estático Impeccable. El informe incluye la salida literal del último comando. Estas comprobaciones no muestran la escena ni reproducen sonido.

Después de ese informe, Claude (el asistente de Anthropic, con Andrea dirigiendo) instaló Rust en el Mac, compiló el crate a `web/public/sonido.wasm`, comprobó 36 vectores iguales entre Wasm y JavaScript y probó el juego en Chrome sin pantalla (`web/tools/verificar-juego.mjs`, 10 dic 2026): golpe, saludo, cambio de radio, llave con cofre y puertas abiertos a la vez, reacción de NPC a los graves y conducción en primera persona. Una auditoría independiente de Codex dio NO PASA y encontró tres errores (persona sentada que detenía el juego, anclajes del coche escalados dos veces, vibración sobrescrita por el visualizador); se corrigieron y se repitieron las pruebas. Andrea decidió la escala del coche (×1,2), la instalación local de Rust y los criterios del juego.

Siguen sin comprobar: sonido real escuchado, lectores de pantalla, dispositivos físicos, rendimiento en una GPU real (las capturas usaron render por software), el apoyo visual en las bancas y los créditos de origen del paquete de texturas externo. Las canciones comerciales de las estaciones están en el repositorio por decisión de Andrea, bajo su responsabilidad.

Codex hizo tres auditorías independientes de solo lectura (10 dic 2026) y las tres dieron NO PASA. Se corrigieron los bloqueantes de las dos primeras y parte de la tercera; después se cerraron los huecos de suelo con un piso de relleno y se amplió el verificador. Una cuarta auditoría (también NO PASA) halló que el relleno elevaba el coche 12 cm y que el verificador tenía falsos positivos; ambos se corrigieron y esa versión no se ha vuelto a auditar. Una quinta auditoría de esa versión dio PASA con pendientes declarados (audio real, vuelta completa, GPU real y permisos de assets). No se publicó, desplegó, envió ni pagó nada.

## Voces de los vecinos (10 dic 2026)

Las frases de los vecinos están generadas con ElevenLabs en `assets/voces/`: dieciséis del vecino enojado (`v1.mp3` a `v16.mp3`; de ellas, seis mentadas de madre y cinco con el nombre de Andrea, añadidas el 10 dic 2026 a petición de Andrea), seis de golpe y atropello (`g1.mp3` a `g6.mp3`) y veinticuatro de chisme (`c1.mp3` a `c24.mp3`, seis con el nombre de Andrea). Las voces son «Vecino enojado CDMX» (diseñada por descripción, español de México), «Vecina chismosa CDMX» y «Chica chismosa CDMX». Los textos los escribió Claude en la sesión y Andrea pidió el tono y los nombres. Plan Starter de Andrea; el consumo exacto de caracteres consta en el panel de ElevenLabs. Pendiente: que Andrea escuche las tomas y confirme que el acento le suena mexicano. `web/src/voces.js` baja el volumen con la distancia al oyente y quita agudos al alejarse.

Música de la radio: las canciones de prueba (diez estaciones; la 8 es «Estar Así Siempre» (nsqk, Julieta Venegas), la 9 «Milko Freestyle» (C. Tangana, Agorazein), la 10 «BIAF» (Young Miko); la 7 reúne Kassandra, Duro e Iguales de Quevedo) se leen de `web/audio-local/` y están en el repositorio por decisión de Andrea, bajo su responsabilidad.
