// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

const POWER_PELLET_SCORE = 50;
const FRIGHT_FRAMES = 360;          // 6 s a 60 fps
const FRIGHT_FLASH_FRAMES = 120;    // últimos 2 s parpadeando
const GHOST_RESPAWN_DELAY = 60;     // 1 s en la pen tras ser comido
const GHOST_EAT_SCORES = [ 200, 400, 800, 1600 ];

// Tiempo de espera entre salidas de la pen (~2 s a 60 fps). El fantasma
// espera quieto en su celda hasta que game.frame alcanza su releaseAt.
const GHOST_RELEASE_DELAY = 120;

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 || v === 4 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    frame: 0,
    frightTimer: 0,   // frames restantes de modo asustado; 0 = inactivo
    ghostsEaten: 0,   // fantasmas comidos en el efecto actual (índice del combo)
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g, i ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      // Salidas escalonadas: 0, 2 s, 4 s y 6 s.
      releaseAt: i * GHOST_RELEASE_DELAY,
      eaten: false,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  // Puerta de un solo sentido: los fantasmas pueden salir de la pen, pero
  // no volver a entrar (no se mueven hacia abajo sobre una celda de puerta).
  if ( actor === 'ghost' && dir === 'down' && grid[ ty ] && grid[ ty ][ tx ] === 3 ) {
    return false;
  }
  return !isWall( grid, tx, ty, actor );
}

// Zona de la pen derivada de coordenadas: filas 12-15, columnas 11-16.
// La fila 12 incluye la puerta, asi que un fantasma sobre ella sigue saliendo.
function insidePen( x, y ) {
  const cx = Math.round( x );
  const cy = Math.round( y );
  return cy >= 12 && cy <= 15 && cx >= 11 && cx <= 16;
}

// Mientras el fantasma esta en la pen ignora su objetivo: se dirige a la
// columna de la puerta (13 o 14) y sube por ella.
function exitPenDir( grid, ghost ) {
  const x = Math.round( ghost.x );
  const y = Math.round( ghost.y );

  if ( ( x === 13 || x === 14 ) && canMove( grid, x, y, 'up', 'ghost' ) ) {
    return 'up';
  }

  const targetX = x <= 13 ? 13 : 14;
  const horizontal = targetX < x ? 'left' : 'right';
  if ( canMove( grid, x, y, horizontal, 'ghost' ) ) return horizontal;
  if ( canMove( grid, x, y, 'up', 'ghost' ) ) return 'up';
  return ghost.dir;
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

// Hay otro fantasma ocupando (o cruzando) la celda indicada?
function occupiedByOtherGhost( game, ghost, x, y ) {
  return game.ghosts.some(
    ( other ) =>
      other !== ghost &&
      Math.abs( other.x - x ) < 0.5 &&
      Math.abs( other.y - y ) < 0.5
  );
}

function startFright( game ) {
  game.frightTimer = FRIGHT_FRAMES;
  game.ghostsEaten = 0;
  for ( const g of game.ghosts ) {
    g.eaten = false;
    // Inversion unica al empezar el efecto: solo fantasmas fuera de la pen.
    if ( !insidePen( g.x, g.y ) ) {
      const opposite = OPPOSITE[ g.dir ];
      if ( opposite && canMove( game.grid, Math.round( g.x ), Math.round( g.y ), opposite, 'ghost' ) ) {
        g.dir = opposite;
      }
    }
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot o power pellet.
    const tile = grid[ p.y ][ p.x ];
    if ( tile === 2 || tile === 4 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += tile === 4 ? POWER_PELLET_SCORE : 10;
      game.dotsRemaining--;
      if ( tile === 4 ) startFright( game );
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Objetivo de persecucion segun la personalidad del fantasma.
// Devuelve la celda (x, y) a la que apunta su proxima decision.
function ghostTarget( game, ghost ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const pd = DIRS[ p.dir ];

  switch ( ghost.kind ) {
    case 'blinky': // persecucion directa
      return { x: px, y: py };
    case 'pinky': // emboscada: 4 celdas delante de Pac-Man
      return { x: px + pd.x * 4, y: py + pd.y * 4 };
    case 'inky': { // flanqueo: vector clasico usando la posicion de Blinky
      const aheadX = px + pd.x * 2;
      const aheadY = py + pd.y * 2;
      const blinky = game.ghosts.find( ( other ) => other.kind === 'blinky' );
      if ( !blinky ) return { x: aheadX, y: aheadY }; // fallback sin Blinky
      return {
        x: aheadX * 2 - Math.round( blinky.x ),
        y: aheadY * 2 - Math.round( blinky.y ),
      };
    }
    case 'clyde': { // errante: persigue de lejos, vaga cuando esta cerca
      const gx = Math.round( ghost.x );
      const gy = Math.round( ghost.y );
      const dist = Math.abs( gx - px ) + Math.abs( gy - py );
      // Cerca (<= 8) devuelve null: decideGhost elige una direccion al azar.
      return dist > 8 ? { x: px, y: py } : null;
    }
    default:
      return { x: px, y: py };
  }
}

// Direcciones validas sin invertir la marcha; si no hay ninguna (callejon),
// se permite el giro de 180.
function validDirs( grid, ghost ) {
  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ ghost.dir ] && canMove( grid, ghost.x, ghost.y, dir, 'ghost' )
  );
  return options.length ? options : [ OPPOSITE[ ghost.dir ] ];
}

// Entre las direcciones validas (sin invertir la marcha salvo callejon),
// elige la que minimiza la distancia Manhattan al objetivo. Los empates se
// resuelven con el orden fijo de DIRS: left, right, up, down.
function chooseToward( grid, ghost, tx, ty ) {
  const choices = validDirs( grid, ghost );

  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    const nx = ghost.x + d.x;
    const ny = ghost.y + d.y;
    const dist = Math.abs( nx - tx ) + Math.abs( ny - ty );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  return best;
}

// Direccion aleatoria entre las opciones validas (Clyde cerca de Pac-Man).
function chooseRandom( grid, ghost ) {
  const choices = validDirs( grid, ghost );
  return choices[ Math.floor( Math.random() * choices.length ) ];
}

function decideGhost( game, g ) {
  const grid = game.grid;

  // Salida explicita de la pen: ignora el objetivo hasta cruzar la puerta.
  if ( insidePen( g.x, g.y ) ) {
    g.dir = exitPenDir( grid, g );
    return;
  }

  // Modo asustado: movimiento aleatorio en cada interseccion.
  if ( game.frightTimer > 0 && !g.eaten ) {
    g.dir = chooseRandom( grid, g );
    return;
  }

  const target = ghostTarget( game, g );
  // Clyde cerca de Pac-Man no tiene objetivo: elige al azar.
  g.dir = target ? chooseToward( grid, g, target.x, target.y ) : chooseRandom( grid, g );
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  // Espera en la pen hasta que le toque salir.
  if ( game.frame < g.releaseAt ) return;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
    // No subir sobre otro fantasma mientras se sale de la pen.
    if ( insidePen( g.x, g.y ) && g.dir === 'up' && occupiedByOtherGhost( game, g, g.x, g.y - 1 ) ) {
      return;
    }
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetGhostToStart( game, ghost ) {
  const start = GHOST_STARTS.find( ( s ) => s.kind === ghost.kind );
  if ( !start ) return;
  ghost.x = start.x;
  ghost.y = start.y;
  ghost.dir = 'up';
  ghost.releaseAt = game.frame + GHOST_RESPAWN_DELAY;
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.frightTimer = 0;
  game.ghostsEaten = 0;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    // Reinicia el escalonado de salida desde el frame actual.
    g.releaseAt = game.frame + i * GHOST_RELEASE_DELAY;
    g.eaten = false;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  game.frame++;
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      if ( game.frightTimer > 0 && !g.eaten ) {
        game.score += GHOST_EAT_SCORES[ Math.min( game.ghostsEaten, 3 ) ];
        game.ghostsEaten++;
        g.eaten = true;
        resetGhostToStart( game, g );
        continue;
      }
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.frightTimer > 0 ) {
    game.frightTimer--;
    if ( game.frightTimer === 0 ) {
      game.ghostsEaten = 0;
      game.ghosts.forEach( ( g ) => { g.eaten = false; } );
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
