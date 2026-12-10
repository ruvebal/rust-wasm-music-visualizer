# Créditos y procedencia

| Material | Archivos usados | Procedencia comprobada y pendiente |
|---|---|---|
| Barrio, calles y relleno | `assets/circuito/relleno/ci_calles_rl.glb`, `rl_relleno.glb` y cuatro lados abiertos de `calles_interiores/` | Archivos existentes del proyecto; los informes describen su construcción y la reutilización del kit. Autoría y licencia del kit: procedencia por confirmar |
| Props colocados | `assets/circuito/props_colocados/props_colocados.glb` y `sustituciones_postes.json` | Instancias ya colocadas en el proyecto. Origen y licencia de cada modelo: procedencia por confirmar |
| Peatones | Diez `ga_*.glb` y `ga_animaciones.glb` de `assets/circuito/gente_animada/` | Preparación y adaptación documentadas en `INFORME_gente_animada.md`; revisar créditos originales de los modelos antes de publicar |
| Andrea y Tsuru | `assets/personaje/andrea.glb`, `assets/coche_final/tsuru.glb` | Modelos existentes. El informe del coche recoge la transformación del FBX y el personaje original. Créditos exactos y permisos: pendiente |
| Animaciones Mixamo | Clips del personaje y biblioteca compartida | Los informes identifican nombres de huesos Mixamo y clips transferidos. Confirmar las descargas originales y las condiciones aplicables a esos archivos |
| Tripo | Modelos de origen del proyecto | Tripo figura en el encargo de créditos. Correspondencia exacta entre generación, modelo y cuenta/licencia: pendiente; no se ha generado nada con Tripo en esta sesión |
| Texturas externas | Atlas incrustados en los GLB | Procedencia por confirmar |
| Fondos | `assets/fondos/01_NORTE.png`, `02_ESTE.png`, `03_SUR.png`, `04_OESTE.png` | Fondos existentes del proyecto, usados sobre un cilindro. Autoría, herramienta de generación y licencia: pendiente |
| Sonido | Síntesis en `web/src/radio.js` | Patrones programados con osciladores matemáticos y ruido determinista. No contienen samples comerciales. Nombres de estaciones ficticios |
| Motor | Three.js instalado en `web/node_modules/three/` | Versión 0.170.0. Licencia MIT incluida en el paquete |
| Código y textos de esta entrega | `web/`, `rust/sonido/`, `docs/` | Asistencia de OpenAI Codex. Alcance y comprobaciones en `web/AI-USE.md` |

No se descargaron assets de terceros en esta sesión. Las canciones comerciales de `web/audio-local/1.mp3` a `10.mp3` las puso Andrea y se incluyen en el repositorio bajo su responsabilidad. No tienen licencia de redistribución; sus titulares son los artistas y sellos de cada grabación (`docs/DECLARACION.md`).

Los créditos pendientes deben completarse antes de distribuir el juego. No se atribuye a Andrea la aprobación de textos ni la autoría manual del código generado.

## Autoestéreo del coche

`assets/props/car_radio.glb`: «Car Radio» de Nohal (https://sketchfab.com/nohal), fuente https://sketchfab.com/3d-models/car-radio-174423542ed8409aaac4ebefcaa8d0ae, licencia CC BY-SA 4.0 (http://creativecommons.org/licenses/by-sa/4.0/). Andrea lo aportó el 10 dic 2026 desde su carpeta de descargas. Se escala y se le superpone la pantalla LCD dibujada por el juego; el modelo no se modifica en el archivo. La licencia exige mantener esta atribución y compartir las adaptaciones con la misma licencia: pendiente que Andrea confirme cómo lo declara en la entrega.
