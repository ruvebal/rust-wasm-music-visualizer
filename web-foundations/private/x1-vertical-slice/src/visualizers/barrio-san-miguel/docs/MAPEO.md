# Del sonido a la escena

`web/src/visualizer.js` exporta `createVisualizer({ scene, THREE, features, options })`. `features` puede ser un objeto o una función que devuelve el último análisis. `update(dt)` aplica el mapeo; `reset()` restaura las propiedades capturadas y `dispose()` hace esa restauración. El juego entrega los nodos del Tsuru mediante `options.carTargets` y pasa los graves a los NPC.

| Característica | Propiedad visual | Percepción buscada |
|---|---|---|
| Graves, 20 a 150 Hz incluidos | Carrocería: desplazamiento vertical máximo de 0,04 m y giro derivado; cajas de bocinas y conos: hasta 0,02 m (coordenadas locales del coche, que va a escala 1,2) | La vibración sale del coche |
| Graves y distancia | Intensidad `graves / (1 + (distancia / 12)^2)`; activa reacción desde 0,28 y la mantiene por encima de 0,16 | Las personas cercanas perciben más ruido; se evita cambiar de gesto en cada oscilación |
| Medios, más de 150 hasta 2000 Hz incluidos | Escala de elementos separados, amplitud 0,004; deformación equivalente de la franja superior de los puestos fusionados | Movimiento leve de la decoración del tianguis |
| Agudos, más de 2000 Hz | Intensidad de dos luces añadidas al coche: factor 0,2 a 0,8 sobre su intensidad base | Los sonidos agudos aparecen como cambios de brillo |
| Centroide normalizado al Nyquist | Matiz de esas luces entre 0,055 y 0,12 en HSL | Los sonidos más brillantes desplazan la luz del naranja hacia el amarillo |
| Pulso de graves | Escala adicional de 0,025 en piezas separadas; desplazamiento vertical de 0,03 m en la franja superior de los puestos fusionados, durante el frame de detección | Un acento visual al comienzo del golpe de bajo |
| Bocinas del coche | `graves` (salida acotada 0 a 1 del procesador Wasm, `processor.analyze`) mueve cada cono hasta 0,8 de su radio hacia fuera con oscilación de 58 rad/s, escala el woofer hasta 1,1 y mece cada puerta hasta 0,012 rad; sin movimiento con movimiento reducido | Se ve cómo la salida del procesador empuja los woofers de maletero y puertas |
| Nivel comprimido | Densidad de niebla: 0,0035 a 0,0042 | El volumen ocupa ligeramente más espacio en el barrio |

Los GLB cargados no contienen nodos separados con nombre `toldo` o `guirnalda`. El adaptador clona en memoria la geometría de `tianguis_puesto*` y crea un morph de los vértices situados a menos de 0,35 m de su cota superior y por encima de 1,8 m. Así evita escalar el puesto entero desde el suelo. Esa selección puede incluir extremos de soportes; su aspecto queda pendiente de revisión visual.

Son parámetros elegidos para el juego. No son mediciones de un coche, una calle ni una respuesta acústica humana. La percepción y la amplitud visible están pendientes de revisión con WebGL y audio.

## Contrato de análisis

Web Audio aporta 4096 bins de un FFT de 8192 muestras. El juego convierte los decibelios a amplitud lineal, multiplica por cuatro y satura a uno antes del análisis. Es una ganancia fija de sensibilidad elegida para las fuentes sintetizadas y la salida limitada; su ajuste acústico está pendiente. El bin `i` representa `i * sampleRate / (2 * N)` Hz. Se ignoran DC y frecuencias menores de 20 Hz. Los valores no finitos y negativos se convierten en cero; los mayores de uno se saturan. El módulo acepta hasta 4096 valores. Buffer vacío, longitud excesiva o frecuencia de muestreo inválida producen seis ceros y reinician la histéresis.

Cada banda calcula la raíz de la suma de amplitudes al cuadrado y la satura a uno. El centroide pondera por amplitud y se divide por Nyquist. Para el nivel, `r = min(1, sqrt(suma de potencias))` y `nivel = min(1, 1.25*r/(0.25+r))`. El pulso vale uno solo al cruzar el umbral alto de 0,45; se rearma cuando los graves bajan a 0,25 o menos. No es un estimador de BPM.

Los NPC reaccionan a los graves con una envolvente de caída de 1,2 s (`bassHold` en `game.js`), así que su reacción puede persistir un instante tras pausar o silenciar.

Rust recibe `f32`, calcula con `f64` y escribe seis `f32`. El fallback redondea las entradas a `f32`, calcula con números JS y conserva mayor precisión en la salida. Los resultados deben coincidir con una tolerancia de `1e-6`; la equivalencia del binario se ejecutó el 10 dic 2026 con 36 vectores (`web/tools/verify-wasm.mjs`). Los tests de ambos lenguajes contienen los mismos vectores de silencio, NaN, infinito, límites, impulso de 50 Hz e histéresis, además de fronteras de bandas.

La ABI exporta `memory`, `capacity`, `input_ptr`, `output_ptr`, `process(len, sampleRate)` y `reset`. La instancia es monohilo y tiene estado propio para el pulso. No recibe punteros externos: el host escribe en su buffer reservado. `WebAssembly.instantiate` carga `/web/public/sonido.wasm`; un error de carga o de ABI activa el fallback y se anuncia.

## Movimiento reducido y silencio

En el juego, movimiento reducido elimina la vibración de carrocería y bocinas y la escala de toldos. Las puertas y el cofre saltan al destino. Los mixers dejan de avanzar; la cámara frontal cambia de lado sin el giro intermedio. La transición de entrada/salida conserva los 0,3 s del rig existente. La niebla y las luces mantienen el mapeo sin movimientos geométricos. En primera persona la vibración normal es el 40 % de la del coche; con movimiento reducido es cero.

Pausa, silencio y ganancia cero entregan características nulas y rearman el detector. La iluminación conserva una base para que el coche siga visible. No se añadió bloom: se usan luces existentes en Three.js y no hay una pasada de posprocesado.
