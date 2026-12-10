# Defensa de dos minutos

Guion propuesto, pendiente de ensayo cronometrado y aprobación de Andrea. Las franjas son una pauta para practicar, no una duración medida.

## 0:00 a 0:25

Mi proyecto se llama Barrio San Miguel. Quería que la música de un coche se pudiera ver en la calle. Por eso uso el Tsuru, sus bocinas y las personas del barrio. Con Andrea puedo caminar, saludar y acercarme al coche. La primera vez que pulso E, uso la llave: se abren las dos puertas y el cofre y empieza la radio.

## 0:25 a 0:55

El sonido entra en un analizador de Web Audio. Después, un módulo propio separa graves, medios y agudos, calcula el centroide y comprime el nivel. También detecta un pulso con dos umbrales, para que una pequeña variación del bajo no active varias veces el mismo acento. Todos los resultados quedan entre cero y uno. El módulo en Rust, sin dependencias, lo escribió Codex a partir de mi contrato y lo reviso yo, y está compilado a Wasm: el juego lo carga y lo indica en pantalla. Si el binario falta, usa el cálculo equivalente en JavaScript. Comprobé que ambos dan los mismos resultados en 36 vectores de prueba.

## 0:55 a 1:25

Los graves hacen vibrar las cajas de bocinas y la carrocería. Los vecinos cercanos murmuran y cuentan chismes con veinticuatro frases de chisme, dieciséis mentadas y seis gritos de golpe y atropello, generadas con ElevenLabs (tres voces). Las personas reaccionan según la intensidad y la distancia: algunas miran, otras se quejan o se alejan. Los agudos cambian las luces. Hay 48 peatones, algunos cruzan la calle y se pueden atropellar, pero solo se animan los 20 más cercanos dentro de 45 metros. Después puedo subir al Tsuru y conducir desde dentro. La radio tiene diez estaciones. Si falta el archivo local de una estación, suena una síntesis original; las canciones comerciales están en el repositorio bajo mi responsabilidad.

## 1:25 a 2:00

Puedo pausar, mover la posición del audio, bajar la ganancia, silenciar y repetir. También hay controles de teclado y movimiento reducido. Las pruebas automáticas comprueban las transiciones, el alcance del golpe y el saludo, las colisiones y el análisis de audio. La integración sin render recorre un ciclo de subida, conducción y bajada. El Wasm está compilado y comprobado, y la imagen se probó en Chrome sin pantalla; falta escuchar el sonido real en un navegador con altavoces, revisar las poses sobre las bancas y repasar tres solapes de superficies del mapa. La ayuda de IA y esas limitaciones están declaradas en AI-USE.
