> **Entrega al reto «Hacer visible el sonido».** Visualizador independiente: no usa Vite ni el router, tiene su propio `package.json`, su núcleo Rust (`rust/sonido`, compilado en `web/public/sonido.wasm`) y sus assets. Para jugarlo: `cd web && npm ci`, luego `python3 -m http.server 8766` desde esta carpeta y abrir `http://localhost:8766/web/src/game.html`. Versión en línea: https://andreavilaro0.github.io/barrio-san-miguel/ · Repositorio de trabajo (privado): Andreavilaro0/barrio-san-miguel. Las canciones de `web/audio-local/` son comerciales y se incluyen bajo responsabilidad de la autora (`docs/DECLARACION.md`).

# Barrio San Miguel

Instrumento audiovisual para «Make Sound Visible». Web Audio analiza la música de la radio del coche, un módulo propio en Rust compilado a WebAssembly convierte ese análisis en valores acotados, y una escena de Three.js los muestra: las bocinas y la carrocería vibran, las luces del coche y los puestos del barrio reaccionan, y las personas se enfadan, huyen o murmuran según el volumen y la distancia.

## Cómo se ejecuta

Sirve la carpeta raíz del proyecto con cualquier servidor estático y abre `/web/src/game.html`:

```
python3 -m http.server 8766
```

Después abre `http://127.0.0.1:8766/web/src/game.html`, pulsa **Entrar** y acerca a Andrea al Tsuru.

## Controles

| Tecla | Acción |
|---|---|
| W A S D | Caminar o conducir (espacio frena) |
| E | Sacar la llave, subir al coche, bajar |
| Q / T | Emisora anterior / siguiente |
| F / G | Golpear / saludar |
| V | Cambiar de cámara |
| P, M, O, R | Reproducir o pausar, silenciar, repetir, reiniciar |
| [ y ] | Retroceder y avanzar en la canción |
| − y + | Bajar y subir el volumen |
| H | Menú y ayuda |

La escena respeta `prefers-reduced-motion`. Los errores de audio y de carga aparecen en la franja de estado inferior.

## Pruebas

```
cd web
npm install
npm test
```

## Documentos

- `docs/CONCEPTO.md`: declaración de concepto.
- `docs/MAPEO.md`: tabla de característica del audio, propiedad visual y percepción.
- `docs/CREDITOS.md`: créditos de assets, voces y modelos, con lo que sigue pendiente.
- `docs/DEFENSA.md`: guion de la defensa de dos minutos.
- `web/AI-USE.md`: qué hizo la IA, qué hizo Andrea y cómo se comprobó.

## Música

Las diez emisoras leen sus canciones de `web/audio-local/1.mp3` a `10.mp3`. Son grabaciones comerciales incluidas en el repositorio por decisión y bajo responsabilidad de Andrea (ver `docs/DECLARACION.md`). Si se borran, cada emisora suena con una síntesis propia.
