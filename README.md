# Rangos Preflop

App web instalable (PWA) para estudiar y consultar rangos preflop de Texas Hold'em en el teléfono.

**Abrir:** https://darwin-png.github.io/rangos-preflop/

- Tocas un asiento de la mesa y su rango se enciende en la tabla 13×13.
- **Mesa de 9:** abrir, subir sobre limpers, overlimp, 3-bet, overcall, pagar 3-bet, 4-bet/5-bet y juego de ciegas.
- **Mesa de 6:** abrir y defensa contra cada subida (3-bet / pagar), según los rangos 6-max de PokerStrategy.com (Big Stack Strategy).
- Modo **Practicar**: te reparte una mano en una situación y eliges la acción.
- Funciona sin conexión después de abrirla una vez.

## Instalar en el teléfono
- **iPhone:** Safari → Compartir → "Agregar a pantalla de inicio".
- **Android:** Chrome → menú ⋮ → "Instalar app".

## Actualizar
Editar `index.html` y subir el número de versión en `sw.js` (`rangos-vN`) para que los teléfonos tomen la versión nueva.

## Analizador, práctica y ruta de aprendizaje

**Aprender** es una ruta de 14 bloques en 4 niveles (Las cuentas → Decidir → Leer las manos → Jugar como profesional). Cada bloque: idea, ejemplo, truco y 10 preguntas; con 8 aciertos queda dominado y abre el siguiente. Las tarjetas de lo dominado vuelven en un repaso diario con repetición espaciada (1, 3, 7, 16 y 35 días). Con 3 bloques dominados se abre la mezcla. "¿Qué hago?" tiene modo entrenamiento: primero respondes tú.


- **Analizar**: cinco herramientas que comparten tu mano, la del rival (o su rango) y el board.
  - **¿Qué hago?** (pantalla de inicio): tus cartas, el board, qué puede tener el rival y cuánto te apuestan → una respuesta grande (PAGA / FOLDEA / APUESTA…), 100 puntos de colores con las manos que ganas y el porqué en 4 pasos con el truco para hacerlo de cabeza.
  - **Equidad**: mano o rango contra mano o rango, en cualquier calle. Cálculo exacto cuando se puede; si no, simulación de 10 millones de manos, repartida entre los núcleos del teléfono (`sim.js`).
  - **Rango vs board**: reparte el rango del rival en manos hechas y proyectos, al estilo Flopzilla. Si tú también eliges un rango, compara la ventaja de rango.
  - **Outs**: prueba cada carta que puede salir y marca cuáles te ponen por delante, los outs sucios y la regla del 2 y del 4.
  - **Combos**: cuántos combos le quedan al rival según las cartas que ves, y qué le quitan tus bloqueadores.
  - **Bote y EV**: pot odds, EV del call, odds implícitas, farol y MDF, semifarol, SPR y una chuleta de tamaños.
- **Practicar**: además de los rangos, ejercicios de combos, outs, pot odds, ¿pagas? y equidad preflop.
- **Aprender**: 14 lecciones cortas; cada una con un ejemplo para probar en el analizador.

`motor.js` contiene el evaluador y todas las cuentas, sin interfaz. El evaluador está comprobado contra uno de referencia en 40.000 manos, y los números de referencia (AA contra KK 81,3 %, AA contra una mano al azar 85 %) coinciden con los publicados.
