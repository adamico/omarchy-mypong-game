# The game is plain scripts in src/, not one file

The game's code lives in `src/`, as plain scripts that `index.html` loads in order with `<script src>`. Game Vibes games are meant to be one `index.html`, and this one was. Splitting it lets each part of the game, such as the rules of a Rally or a Match, be read on its own and tested in Node without a browser. It still plays from a file: a page opened from `file://` can load a script beside it, as it already loads `../three.min.js`, and the Game Vibes installer clones the whole repo, so `src/` goes with `index.html`.

## Considered Options

- **ES modules with `import`.** Chrome refuses to import a module beside a page opened from a file, and `omarchy-games-vibes-launch --url` and the headless checks open it that way.
- **ES modules in `src/`, bundled into one committed `index.html`.** Imports would make each file's dependencies explicit, but the repo would need Node and a build step, and an edit made in `index.html` directly (as Game Vibes Studio's agent does) would be lost at the next build.

## Consequences

- The scripts share one global scope. A file may use what an earlier file declares, and at load time only that, so the order of the `<script>` tags matters. Inside functions, called later, any file's names are in reach.
- Each file starts with `'use strict'`, which keeps the strict mode the single module script had.
- A top-level name must not be one the browser keeps on `window` and won't let go (`window`, `document`, `location`, `top`). A top-level function replaces any `window` method of its name.
- A file meant for tests in Node ends by exporting its names when `module` exists, and must not touch `THREE`, the DOM or audio at load time.
