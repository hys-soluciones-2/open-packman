# SPEC 01 — Cuatro fantasmas con personalidad propia

> **Estado:** Aprovado
> **Depende de:** Ninguna
> **Fecha:** 2026-12-11
> **Objetivo:** Añadir cuatro fantasmas con comportamientos distintos —Blinky perseguidor agresivo, Pinky emboscador, Inky flanqueador y Clyde errante— sobre el laberinto existente.

## Por qué existe esta spec

El juego actual define dos fantasmas (`hunter` y `random`) en `src/js/maze.js`. El `hunter` persigue la celda de Pac-Man y el otro elige una dirección al azar. No hay cuatro personalidades, ni una salida coordinada de la pen, ni una regla que impida volver a entrar en ella.

Esta spec sustituye esa IA mínima por cuatro comportamientos reconocibles, manteniendo el resto del juego intacto. Los ciclos de dispersión/persecución del arcade quedan fuera para que la spec sea pequeña y verificable.

## Alcance

**Dentro:**

- Cuatro fantasmas declarados en `GHOST_STARTS` con `kind` `blinky`, `pinky`, `inky` y `clyde`.
- Posiciones iniciales dentro de la pen: filas 13–14, columnas 13–14.
- Comportamiento permanente por fantasma, sin temporizadores globales.
- Salida explícita de la pen: mientras un fantasma esté en la zona de la pen se mueve hacia la puerta, sin usar su objetivo de persecución.
- Puerta de un solo sentido para fantasmas: pueden salir, pero no volver a entrar.
- Reutilización de los cuatro colores ya existentes en `render.js`: rojo, cian, rosa y naranja.
- Reinicio de las cuatro posiciones al perder una vida.

**Fuera de alcance (para futuras specs):**

- Ciclos clásicos de scatter/chase.
- Power pellets y modo asustado.
- Fantasmas comidos, ojos volviendo a la pen o estados de respawn.
- Velocidades distintas por fantasma.
- Pathfinding BFS/A\*.
- Nombres o marcadores de los fantasmas en el HUD.
- Animaciones o temporizadores de salida escalonada de la pen.
- Multijugador, móvil o niveles adicionales.

## Modelo de datos

```js
// src/js/maze.js
const GHOST_STARTS = [
    { x: 13, y: 13, kind: "blinky" }, // rojo, persecución directa
    { x: 14, y: 13, kind: "pinky" }, // cian, emboscada
    { x: 13, y: 14, kind: "inky" }, // rosa, flanqueo
    { x: 14, y: 14, kind: "clyde" }, // naranja, errante
];
```

El objeto de cada fantasma no cambia:

```js
{
  x,      // columna, admite fracciones mientras se mueve
  y,      // fila, admite fracciones mientras se mueve
  dir,    // 'left' | 'right' | 'up' | 'down'
  speed,  // GHOST_SPEED = 0.1
  kind,   // 'blinky' | 'pinky' | 'inky' | 'clyde'
}
```

No se añaden campos nuevos. La zona de la pen se deduce de las coordenadas: filas 12–15 y columnas 11–16. La fila 12 incluye las celdas de puerta (13 y 14), por lo que un fantasma sobre la puerta sigue en modo salida.

Tabla de objetivos:

| `kind`   | Objetivo                                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| `blinky` | Celda actual de Pac-Man. Persecución directa y agresiva.                                                          |
| `pinky`  | Celda de Pac-Man más 4 celdas en la dirección actual de Pac-Man.                                                  |
| `inky`   | Vector clásico: `2 × (Pac-Man + 2 celdas delante) − posición de Blinky`.                                          |
| `clyde`  | Pac-Man si la distancia Manhattan es mayor que 8; dirección aleatoria entre las opciones válidas si es 8 o menos. |

Reglas de movimiento:

- Cada fantasma elige dirección solo cuando está alineado con una celda entera y nunca invierte la marcha, salvo que no exista otra salida.
- Entre las direcciones válidas, los fantasmas con objetivo eligen la que minimiza la distancia Manhattan a su objetivo.
- Los empates se resuelven con el orden fijo de `DIRS`: `left`, `right`, `up`, `down`; la primera dirección que alcanza la distancia mínima gana.
- La puerta (tile `3`) es transitable hacia arriba para fantasmas y está bloqueada hacia abajo. Pac-Man sigue bloqueado en ambos sentidos.

## Plan de implementación

1. En `src/js/maze.js`, reemplazar `GHOST_STARTS` por las cuatro entradas de la tabla anterior. El juego sigue arrancando con cuatro fantasmas, todos con la IA antigua en modo aleatorio. Prueba manual: abrir `src/index.html`, ver cuatro fantasmas y colores rojo, cian, rosa y naranja, sin errores en consola.
2. En `src/js/game.js`, añadir `insidePen(x, y)` y `exitPenDir(grid, ghost)`. Al inicio de `decideGhost`, si el fantasma está en la zona de la pen, usará `exitPenDir` y saldrá hacia la puerta. Añadir en `canMove` la regla de un solo sentido: un fantasma no puede moverse hacia abajo sobre una celda `3`. Prueba manual: los cuatro fantasmas salen de la pen y ninguno vuelve a cruzar la puerta hacia dentro.
3. En `src/js/game.js`, extraer `ghostTarget(game, ghost)` y `chooseToward(grid, ghost, tx, ty)` desde `decideGhost`. Implementar los objetivos de `blinky` (Pac-Man) y `pinky` (4 celdas delante); `inky` y `clyde` usan de momento el objetivo de Pac-Man. Prueba manual: Blinky y Pinky ya no se mueven igual.
4. En `ghostTarget`, implementar el objetivo clásico de `inky` con la posición de `blinky`; si `blinky` no existe, usar el punto de 2 celdas delante de Pac-Man. Prueba manual: al cambiar la posición de Blinky, el rumbo de Inky cambia aunque Pac-Man no se mueva.
5. En `ghostTarget`, implementar `clyde`: persigue a Pac-Man cuando la distancia Manhattan es mayor que 8 y elige una dirección aleatoria válida cuando es 8 o menos. Prueba manual: al acercarse a Clyde, deja de acortar distancia y cambia de rumbo.
6. En `src/js/render.js`, documentar junto a `GHOST_COLORS` la correspondencia por índice con `GHOST_STARTS` (rojo→Blinky, cian→Pinky, rosa→Inky, naranja→Clyde). No se cambia el dibujo. Prueba manual: cada `kind` conserva su color tras perder una vida y reiniciar.

## Criterios de aceptación

- [x] `src/index.html` carga sin errores en la consola.
- [x] Se dibujan exactamente 4 fantasmas, en orden de color rojo, cian, rosa y naranja.
- [x] Los 4 fantasmas comienzan dentro de la pen y salen a la fila 11 o superior.
- [x] Ningún fantasma vuelve a entrar en la pen después de salir.
- [x] Pac-Man sigue sin poder cruzar ninguna celda de puerta (`3`).
- [x] En cada celda alineada, Blinky elige la dirección válida que minimiza la distancia Manhattan a la celda actual de Pac-Man.
- [x] Pinky apunta a la celda que está 4 celdas delante de Pac-Man según su dirección actual.
- [x] Inky apunta a `2 × (Pac-Man + 2 delante) − Blinky`.
- [x] Clyde persigue a Pac-Man cuando la distancia Manhattan es mayor que 8 y elige al azar entre las direcciones válidas cuando es 8 o menos.
- [x] Ningún fantasma invierte la marcha en una intersección; solo lo hace en un callejón sin salida.
- [x] Los 4 fantasmas usan la misma velocidad `0.1`.
- [x] Al colisionar con Pac-Man, se resta una vida y los 4 fantasmas vuelven a sus celdas iniciales mirando hacia arriba.
- [x] El conteo de dots, la victoria y la derrota siguen funcionando igual.
- [ ] Los fantasmas se atraviesan entre sí sin alterar su comportamiento.

> **Nota de validación:** los criterios de personalidad y persecución se cumplen fuera de la pen; mientras un fantasma está dentro, manda `exitPenDir`. El único criterio no cumplido es el de atravesarse entre sí: `occupiedByOtherGhost` impide que un fantasma suba si otro ocupa la celda superior durante la salida de la pen, por lo que ahí sí se altera el comportamiento.

## Decisiones tomadas y descartadas

- **Sí:** los cuatro comportamientos clásicos de Pac-Man. Son reconocibles para el jugador y aprovechan la geometría del laberinto actual.
- **No:** cuatro variantes de "perseguir con objetivos distintos". Se pierde la identidad de cada fantasma.
- **Sí:** comportamiento permanente, sin ciclos scatter/chase. Mantiene esta spec centrada en la IA; los ciclos van en otra spec.
- **Sí:** nombres clásicos como `kind` (`blinky`, `pinky`, `inky`, `clyde`). Facilitan comparar con el arcade y con documentación existente.
- **No:** nombres descriptivos en español (`perseguidor`, `emboscador`, etc.). Los comentarios siguen en español, pero los identificadores se mantienen estables.
- **Sí:** misma velocidad `0.1` para los cuatro. La dificultad debe venir del comportamiento, no de una ventaja de velocidad que haga al cazador imposible de esquivar.
- **Sí:** los cuatro empiezan dentro de la pen y la puerta es de un solo sentido. Evita fantasmas atrapados o entrando y saliendo indefinidamente.
- **No:** Blinky fuera de la pen al inicio. Se descartó para no introducir lógica de salida escalonada en esta spec.
- **Sí:** zona de pen derivada de coordenadas, sin campo `inPen`. El reinicio funciona sin migración ni estado extra.
- **Sí:** salida explícita de la pen ignorando el objetivo de persecución. Sin ella, un objetivo situado fuera y debajo de la pen puede hacer que un fantasma dé vueltas dentro sin encontrar la puerta.
- **Sí:** distancia Manhattan y decisión greedy, igual que el `hunter` actual y el arcade. No se introduce BFS/A\* en esta spec.
- **Sí:** desempate determinista con el orden de `DIRS`. Hace el comportamiento reproducible y fácil de depurar.
- **Sí:** Clyde elige al azar cuando está cerca. Coincide con el comportamiento acordado para esta spec; no se implementa su esquina de dispersión clásica.
- **Sí:** Inky depende de Blinky y tiene fallback si Blinky no existe. Evita errores si se cambia el orden o el número de fantasmas.
- **No:** modo asustado, power pellets, fantasmas comidos, ojos, velocidades distintas o nombres en el HUD. Todo eso queda para futuras specs.

## Riesgos

| Riesgo                                                                                      | Mitigación                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| La distancia Manhattan puede hacer que un fantasma rodee un bloque en bucle.                | Es el comportamiento clásico y ya existe en el `hunter`. Los criterios verifican la regla de decisión, no que siempre atrape. Si degrada la partida, una spec futura puede introducir BFS. |
| Un fantasma se queda dando vueltas dentro de la pen porque su objetivo está fuera y debajo. | `exitPenDir` ignora el objetivo mientras el fantasma está en la zona de la pen y lo lleva a la puerta. Hay criterio de aceptación específico.                                              |
| Inky depende de la posición de Blinky y del orden del array.                                | Búsqueda por `kind`, no por índice, con fallback al punto de 2 celdas delante.                                                                                                             |
| Clyde parece errático al acercarse.                                                         | El azar solo se activa a 8 celdas o menos y siempre entre direcciones válidas; el resto del tiempo persigue de forma determinista.                                                         |
| La regla de un solo sentido bloquea también la salida.                                      | Solo se bloquea el movimiento hacia abajo sobre la puerta; subir y moverse dentro de la pen sigue permitido.                                                                               |
| Los fantasmas se solapan al salir de la pen.                                                | No hay colisión entre fantasmas; se acepta el solapamiento visual, igual que en el arcade.                                                                                                 |

## Lo que **no** entra en esta spec

- Ciclos scatter/chase.
- Power pellets o modo asustado.
- Fantasmas comidos, ojos o respawn dentro de la pen.
- Velocidades distintas o dificultad progresiva.
- Pathfinding BFS/A\*.
- Nombres o vidas por fantasma en el HUD.
- Cambios en el tamaño del laberinto, el canvas o el sistema de puntuación.
- Multijugador, versión móvil o niveles nuevos.

Cada uno de esos puntos, si se implementa, va en su propia spec.
