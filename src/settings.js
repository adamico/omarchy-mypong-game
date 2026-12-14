'use strict';

// =============================================================================
// SETTINGS — change these.
// NAME namespaces saved data. PALETTE is fixed, whatever the desktop's theme (ADR-0009): the
// Vantablack theme's black and white, with the hues from the C64's own palette (Colodore, as in
// the original's art/c64-colodore.gpl), a few lifted so they read on a dark Court. Take every
// colour in the game from PALETTE.
// =============================================================================
const NAME = 'mypong';
const PALETTE = {
  mode: 'dark',
  background: '#000000', foreground: '#ffffff', accent: '#706deb', muted: '#7a7a7a',
  red: '#c46c71', green: '#56ac4d', yellow: '#edf171', blue: '#706deb', magenta: '#a24eab', cyan: '#75cec8', orange: '#d0783c',
};
const BEST_IS = 'higher';                 // 'lower' for times and move counts: then only a won round can set it
const formatScore = value => Math.floor(value).toLocaleString();
const KEY_REPEAT = false;                 // true: a held move key repeats, for cursors on boards and cards

