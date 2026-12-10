# Barrio San Miguel

Quiero que el volumen del Tsuru se note en la calle. Andrea puede caminar entre los puestos, saludar a alguien y volver al coche para poner la radio. Cuando aparecen los graves, vibran las bocinas y la carrocería. Cerca del coche, unas personas se giran, otras se quejan o se alejan. La distancia cambia la reacción.

La escena parte del barrio y los personajes que ya tenía el proyecto. El gesto de sacar la llave abre las dos puertas y el cofre. Después puedo subir y recorrer las calles desde el asiento del conductor. La radio tiene diez estaciones; las que no tienen archivo local suenan con síntesis original, y el proyecto no incluye canciones comerciales.

Para Make Sound Visible, el espectro pasa por una transformación propia en Rust que devuelve valores entre cero y uno. Esos valores controlan movimientos pequeños, luces y reacciones. El crate Rust (`rust/sonido`) se compila a `web/public/sonido.wasm` y el juego lo carga; si el binario falta, la web usa el mismo cálculo en JavaScript y lo indica en pantalla. El 10 dic 2026 se comprobaron 36 vectores de prueba idénticos entre Wasm y JavaScript (tolerancia 1e-6) y `cargo test` pasó 4 pruebas.

Este texto es una propuesta redactada con IA a partir del encargo. Andrea tiene pendiente revisar la voz y aprobar la declaración final.

## Contexto mexicano para quien evalúa

El barrio, el coche y la calle vienen de un lugar concreto de México que un oyente de fuera puede no reconocer. Para leer el proyecto conviene saber esto:

- **El coche** es un Nissan Tsuru, modelo habitual en las calles mexicanas. Aquí funciona como instrumento: sus bocinas y su carrocería vibran con los graves.
- **La calle** incluye puestos de tianguis (`tianguis_puesto*` en los modelos) y vecinos en la banqueta, no una avenida de ciudad pensada para turistas.
- **Las voces** de los vecinos (`assets/voces/`) hablan en español de México: mentadas de madre, chismes sobre la música y el coche de Andrea, y gritos al recibir un golpe. Son parte de la metáfora: en el barrio, la música alta se oye con el cuerpo y con la reacción de los vecinos.

**De dónde viene, según Andrea.** Barrio San Miguel se inspira en un barrio cerca de la casa donde creció, en Guadalajara. Hay muchos barrios así en la ciudad. Lo que quiso reproducir es una escena que allí es normal y fuera de México resulta rara: un coche de color chillón con bocinas horribles, a todo volumen, que todos oyen en la calle y que nadie se sorprende de ver. Para un oyente mexicano es una imagen conocida. Para quien no ha vivido eso, es una situación absurda, y por eso el proyecto la explica con los vecinos que reaccionan, no solo con la música.

Pendiente de Andrea: revisar este párrafo con sus propias palabras y decir si quiere nombrar el barrio concreto.
