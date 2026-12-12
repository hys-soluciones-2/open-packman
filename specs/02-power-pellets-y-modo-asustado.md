# SPEC 02 — Power pellets y modo asustado

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-11
> **Objetivo:** Añadir cuatro power pellets que, al comerse, dan 50 puntos e inician 6 segundos de modo asustado en el que Pac-Man puede comerse a los fantasmas con puntuación en cadena.

## Por qué existe esta spec

La SPEC 01 cerró la IA de los cuatro fantasmas y dejó explícitamente fuera de alcance "power pellets y modo asustado". Hoy `src/js/game.js` solo reconoce dots (tile `2`) y cualquier colisión con un fantasma resta una vida. No existe ninguna forma de contraatacar.

Esta spec añade la única mecánica que falta para que el juego se sienta completo: un recurso limitado y visible que cambia temporalmente las reglas de colisión. Mantiene fuera el resto del arcade (ojos, respawn animado, ciclos de dispersión) para seguir siendo pequeña y verificable.

## Alcance

**Dentro:**

- Cuatro power pellets en las esquinas clásicas: celdas `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`.
- Un código de tile nuevo (`4`) para el power pellet, con su símbolo en `MAZE_STR`.
- Pellet dibujado como círculo grande y parpadeante, distinto del dot normal.
- Al comerlo: 50 puntos, el tile desaparece y cuenta para `dotsRemaining`.
- Modo asustado de 360 frames (~6 s a 60 fps) tras comer un pellet.
- Inversión de marcha única al empezar el efecto y movimiento aleatorio en cada intersección mientras dure.
- Colisión con fantasma asustado: el fantasma es comido, no se pierde vida.
- Puntuación clásica en cadena: 200, 400, 800 y 1600 por los fantasmas comidos dentro del mismo efecto.
- El fantasma comido vuelve a su celda inicial dentro de la pen, espera 60 frames y sale de nuevo con la lógica de `exitPenDir`.
- Un fantasma comido no vuelve a ser comestible hasta que acabe el efecto o se coma otro pellet.
- Reinicio del temporizador y del combo al comer otro power pellet durante el efecto.
- Los pellets no reaparecen dentro de la misma vida.
- Los pellets consumidos tampoco reaparecen al perder una vida.
- Fantasmas azules durante el efecto, con parpadeo entre azul y blanco en los últimos 120 frames.
- Reinicio del estado asustado al perder una vida.

**Fuera de alcance (para futuras specs):**

- Estado de "ojos" volviendo a la pen y animación de regeneración.
- Ciclos clásicos de scatter/chase.
- Indicador del tiempo restante de efecto en el HUD.
- Pausa breve o popup de puntos al comer un fantasma.
- Sonidos.
- Pellets que reaparezcan o power-ups adicionales.
- Cambios de velocidad para fantasmas asustados o comidos.
- Cambios en el tamaño del laberinto, el canvas o el HUD.

## Modelo de datos

En `src/js/maze.js` se añade un código de tile y se documenta junto a los existentes:

```js
//   '#' pared(1) · '.' dot(2) · 'o' power pellet(4)
//   ' ' vacio transitable(0) · '-' puerta pen(3)
```

`parseTile` gana una rama:

```js
if ( ch === 'o' ) return 4;
```

`MAZE_STR` cambia solo en la columna 1 y la columna 26 de las filas 3 y 23:

```js
'#o####.#####.##.#####.####o#', // 3  power pellets en (1,3) y (26,3)
'#o..##................##..o#', // 23 power pellets en (1,23) y (26,23)
```

El resto de filas no cambia. La simetría vertical del mapa se mantiene.

En `src/js/game.js` se añaden constantes junto a las de velocidad:

```js
const POWER_PELLET_SCORE = 50;
const FRIGHT_FRAMES = 360;          // 6 s a 60 fps
const FRIGHT_FLASH_FRAMES = 120;    // últimos 2 s parpadeando
const GHOST_RESPAWN_DELAY = 60;     // 1 s en la pen tras ser comido
const GHOST_EAT_SCORES = [ 200, 400, 800, 1600 ];
```

El estado de la partida gana dos campos:

```js
{
  // ...campos actuales de createGame()
  frightTimer: 0,   // frames restantes de modo asustado; 0 = inactivo
  ghostsEaten: 0,   // fantasmas comidos en el efecto actual (índice del combo)
}
```

Cada fantasma gana un campo:

```js
{
  x, y, dir, speed, kind, releaseAt,
  eaten: false, // true = comido en el efecto actual; ya no es comestible
}
```

Semántica de `eaten`:

- Se pone a `true` al ser comido.
- Impide que ese fantasma vuelva a estar asustado o a dar puntos durante el efecto actual, aunque salga de la pen y el temporizador siga activo.
- Se limpia cuando `frightTimer` llega a 0 o cuando Pac-Man come otro power pellet.

El tile `4` es transitable para ambos actores: `isWall` solo bloquea `1` y la puerta `3` para Pac-Man, así que no requiere cambios.

## Plan de implementación

1. En `src/js/maze.js`, añadir el símbolo `'o'` y su rama en `parseTile`, y sustituir los cuatro dots de las esquinas por `'o'` en las filas 3 y 23. En `src/js/render.js`, pasar `frame` a `drawDots` y dibujar el tile `4` como círculo de radio `5.5` que parpadea (visible cuando `Math.floor( frame / 15 ) % 2 === 0`). Prueba manual: abrir `src/index.html` y ver cuatro pellets grandes parpadeando en las esquinas; el juego sigue siendo ganable porque `dotsRemaining` aún no los cuenta.
2. En `src/js/game.js`, contar el tile `4` en `createGame` (`v === 2 || v === 4`) y ampliar el consumo de `movePacman`: si el tile es `4`, ponerlo a `0`, sumar `POWER_PELLET_SCORE` y decrementar `dotsRemaining`. Añadir `frightTimer: 0` y `ghostsEaten: 0` al estado. Prueba manual: comer un pellet suma 50, lo hace desaparecer y la victoria exige comer también los cuatro pellets.
3. En `src/js/game.js`, añadir `startFright( game )`: pone `frightTimer = FRIGHT_FRAMES`, `ghostsEaten = 0`, limpia `eaten` en todos los fantasmas e invierte la dirección de cada fantasma que esté fuera de la pen si el movimiento contrario es válido. En `decideGhost`, después de la comprobación de `insidePen`, añadir la rama asustada: si `frightTimer > 0 && !g.eaten`, elegir con `chooseRandom`. En `update`, decrementar `frightTimer` al final; al llegar a 0, poner `ghostsEaten = 0` y limpiar `eaten`. Añadir `eaten: false` en `createGame`. Prueba manual: comer un pellet invierte a los fantasmas y durante 6 s se mueven al azar; después vuelven a su personalidad.
4. En `src/js/game.js`, extraer el reinicio de un fantasma a su celda inicial (`resetGhostToStart`) buscando por `kind` en `GHOST_STARTS`, con `releaseAt = game.frame + GHOST_RESPAWN_DELAY`. En el bucle de colisiones de `update`, si el fantasma colisionado tiene `frightTimer > 0 && !g.eaten`, sumar `GHOST_EAT_SCORES[ Math.min( game.ghostsEaten, 3 ) ]`, incrementar `ghostsEaten`, marcar `eaten = true` y llamar a `resetGhostToStart`; no restar vida. Si no es comestible, mantener el camino actual de pérdida de vida. En `resetPositions`, poner `frightTimer = 0`, `ghostsEaten = 0` y `eaten = false` en cada fantasma. Prueba manual: comer fantasmas da 200, 400, 800 y 1600; cada uno reaparece en la pen, sale y puede matar a Pac-Man aunque el efecto siga activo.
5. En `src/js/render.js`, ampliar `drawGhost` con los parámetros `frightened` y `flashing`: cuerpo azul `#2121ff` si está asustado, blanco `#ffffff` en los frames de parpadeo, color normal en caso contrario. En `draw`, calcular `frightened = game.frightTimer > 0 && !g.eaten` y `flashing = game.frightTimer <= FRIGHT_FLASH_FRAMES && Math.floor( game.frightTimer / 15 ) % 2 === 0`. Prueba manual: los fantasmas se vuelven azules al comer un pellet, parpadean en blanco en los últimos 2 s y un fantasma comido ya no se ve azul al salir de la pen.

`src/js/main.js` y `src/index.html` no cambian: el estado asustado vive dentro de `game` y el bucle ya llama a `update` y `draw`.

## Criterios de aceptación

- [ ] `src/index.html` carga sin errores en la consola.
- [ ] Existen exactamente 4 power pellets en las celdas `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`.
- [ ] Los power pellets se dibujan más grandes que los dots y parpadean.
- [ ] Comer un power pellet suma exactamente 50 puntos, lo elimina del `grid` y decrementa `dotsRemaining`.
- [ ] La condición de victoria exige comer todos los dots y los cuatro power pellets.
- [ ] Comer un power pellet inicia un efecto asustado de 360 frames.
- [ ] Al iniciarse el efecto, cada fantasma fuera de la pen y no comido invierte la marcha una vez si la dirección contraria es transitable.
- [ ] Durante el efecto, cada fantasma asustado elige una dirección válida al azar en cada celda alineada.
- [ ] Durante el efecto, tocar a un fantasma asustado lo come en lugar de restar una vida.
- [ ] Los fantasmas comidos dentro del mismo efecto valen 200, 400, 800 y 1600 en ese orden.
- [ ] Comer otro power pellet con el efecto activo reinicia el temporizador a 360 frames y el combo a 200.
- [ ] Un fantasma comido desaparece, reaparece en su celda inicial de la pen y espera 60 frames antes de salir.
- [ ] Un fantasma comido que sale de la pen durante el efecto no es azul y no se puede volver a comer.
- [ ] Al terminar los 360 frames, los cuatro fantasmas recuperan su comportamiento normal y `ghostsEaten` vuelve a 0.
- [ ] Los fantasmas asustados siguen sin poder volver a entrar en la pen ni cruzar la puerta hacia abajo.
- [ ] Pac-Man sigue sin poder cruzar las celdas de puerta `3`.
- [ ] Los pellets consumidos no reaparecen al perder una vida.
- [ ] Perder una vida cancela el modo asustado y reinicia posiciones y estado como hasta ahora.
- [ ] Los dots normales siguen dando 10 puntos y los flujos de victoria y derrota no cambian.
- [ ] Dos fantasmas comidos en el mismo frame puntúan de forma consecutiva sin superar 1600 por fantasma.

## Decisiones tomadas y descartadas

- **Sí:** power pellets en las cuatro esquinas clásicas. Son reconocibles, están lejos entre sí y obligan a recorrer el mapa.
- **Sí:** tile `4` con símbolo `'o'`. Separa el pellet del dot sin reutilizar códigos existentes y mantiene `MAZE_STR` legible.
- **Sí:** 360 frames (~6 s). Da margen para comer uno o dos fantasmas sin convertir el juego en trivial.
- **Sí:** puntuación clásica en cadena 200/400/800/1600. Aprovecha el efecto y premia comer varios fantasmas seguidos.
- **Sí:** el combo se reinicia con cada pellet. Evita acumular puntuaciones altas entre efectos distintos.
- **Sí:** inversión única al empezar y movimiento aleatorio en las intersecciones. Se eligió frente a "huir de Pac-Man" porque huir de forma determinista hace casi imposible atraparlos.
- **Sí:** el fantasma comido vuelve a la pen, espera 1 s y sale normal. Evita implementar el estado de ojos y la animación de regeneración, que quedan para otra spec.
- **Sí:** `eaten` permanece activo hasta que termina el efecto o se come otro pellet. Es la forma de que un fantasma regenerado sea normal y no comestible aunque queden segundos de efecto.
- **Sí:** los pellets cuentan para `dotsRemaining`. Si no contaran, el jugador podría ganar con pellets en pantalla, o quedar en un estado donde ya no quedan dots pero el nivel sigue sin terminar.
- **Sí:** los pellets no reaparecen. Mantiene el recurso limitado y evita bucles infinitos de puntuación.
- **Sí:** sin pausa al comer un fantasma. El HUD actualizado basta y no hace falta tocar el bucle principal ni introducir más estados.
- **Sí:** fantasmas azules con parpadeo blanco en los últimos 2 s. Señal visual clara de que el efecto está a punto de terminar.
- **No:** ojos volviendo a la pen y regeneración animada. Requiere estados adicionales y es la parte más grande del arcade; va en su propia spec.
- **No:** indicador de tiempo restante en el HUD. El parpadeo ya comunica la urgencia y no cambia el layout.
- **No:** sonidos o popups de puntuación. El proyecto no tiene audio y el HUD es suficiente.
- **No:** velocidades distintas durante el efecto. Mantiene intacta la regla de velocidad única de la SPEC 01.
- **No:** cambios en `main.js`, `index.html` o el tamaño del canvas. La mecánica cabe en el estado existente.

## Riesgos

| Riesgo                                                                 | Mitigación                                                                                                                                          |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invertir la dirección a mitad de celda puede desalinear la decisión.   | Solo se invierte si el movimiento contrario es válido y `moveGhost` sigue alineando antes de decidir.                                              |
| El movimiento aleatorio puede hacer que los fantasmas se queden cerca. | Es intencional y dura como máximo 6 s. Los criterios validan la regla, no que siempre escapen.                                                      |
| Un fantasma regenerado podría volver a ser comestible por error.       | `eaten` solo se limpia al acabar el efecto o al comer otro pellet; hay criterio específico y la condición de color usa el mismo flag.              |
| Dos fantasmas comidos en el mismo frame rompen el índice del combo.    | El índice se limita con `Math.min( ghostsEaten, 3 )` y el bucle de colisiones procesa todos los fantasmas antes de seguir.                          |
| Un pellet en una esquina inaccesible hace el nivel imposible.          | Las celdas `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)` son dots transitables en el mapa actual; la simetría vertical se mantiene.                       |
| El temporizador depende de frames y de la tasa de refresco del navegador. | Es la misma convención que ya usa el juego para velocidades y salidas; se acepta para esta spec.                                                 |
| El fantasma comido reaparece sobre otro en la pen.                     | Se acepta el solapamiento visual, como en la SPEC 01; `occupiedByOtherGhost` sigue regulando la salida sin bloquear indefinidamente.               |
| El pellet parpadeante puede parecer consumido.                         | El parpadeo es de 30 frames e idéntico al arcade; además el pellet se elimina del `grid` al comerse y no vuelve a dibujarse.                         |

## Lo que **no** entra en esta spec

- Estado de ojos, regeneración animada o respawn fuera de la pen.
- Ciclos scatter/chase.
- Indicadores de tiempo o de combo en el HUD.
- Pausa o popup al comer fantasmas.
- Sonidos.
- Power-ups adicionales o pellets que reaparezcan.
- Cambios de velocidad, laberinto, canvas o número de vidas.
- Multijugador, versión móvil o niveles nuevos.

Cada uno de esos puntos, si se implementa, va en su propia spec.
