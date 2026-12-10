# AGENTS.md

## Project
- Small static Pac-Man-like game (vanilla JS + HTML + CSS). No package manager, build, lint, typecheck, or test tooling (`package.json`/CI absent).
- Run locally by opening `src/index.html` in a browser, or by serving the `src/` directory with any static file server. There is no configured dev server or npm script.

## Code layout / runtime model
- Entry point is `src/index.html`; script load order is intentional and must remain: `js/maze.js` -> `js/game.js` -> `js/render.js` -> `js/main.js`.
- Files are plain browser scripts (not ES modules) that communicate via globals on `window` (e.g. `MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`, `createGame`, `update`, `draw`, `DIRS`). Do not convert to `import`/`export` without updating `index.html` and the global contract.
- Responsibilities: `maze.js` = level geometry/constants; `game.js` = game state + rules/movement/collision; `render.js` = canvas drawing/HUD; `main.js` = input, overlay, RAF loop.

## Game/domain conventions (load-bearing)
- Grid is 28 cols x 31 rows, tile size 20px (`canvas` 560x620). Coordinates are `(x, y)` = (col, row), origin top-left. If you change grid size or `TILE`, update the canvas `width`/`height` in `src/index.html` to match.
- Tile codes in the grid: `1` wall, `2` dot, `0` empty walkable, `3` ghost-pen door. `MAZE` is the pristine numeric map; `createGame()` copies it to `game.grid` (dots are consumed from `game.grid`, not `MAZE`).
- Maze source of truth is `MAZE_STR` in `src/js/maze.js` (28-char x 31-row ASCII). Keep it vertically symmetric and keep row 14 as the tunnel row / pen row semantics when editing layout.
- Movement is sub-tile: Pac-Man speed `1/8` tile/frame, ghosts `1/10`. Turns, dot-eating, and ghost decisions only happen on aligned (integer) cell positions (`aligned()`).
- Tunnel wraps only on `TUNNEL_ROW` (y=14). Ghosts may traverse door tile `3`; Pac-Man cannot (`canMove`/`isWall` actor rules).
- UI strings/comments are in Spanish; preserve language/style consistency when editing user-facing text.

## Repo workflow notes
- README states the project follows a Spec Driven Development approach. `.agents/skills/` contains `spec` and `spec-impl` skills (tracked in `skills-lock.json`, source `Klerith/fernando-skills`); follow them when the task is spec/implementation planning.
