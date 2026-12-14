'use strict';

const ATTRACT_WAIT = 10, ATTRACT_RESULT_T = 2;
let attractWait = 0;
addEventListener('pointermove', () => { attractWait = 0; });

// Every frame on the title: `touched` if a key or a click came this frame. Attract mode starts once the title
// has sat untouched, mouse moves included, for ATTRACT_WAIT seconds.
function attractIdle(dt, touched) {
  attractWait = touched ? 0 : attractWait + dt;
  if (attractWait >= ATTRACT_WAIT) startAttract();
}

// Attract mode plays as players 0: it changes no Highscore and saves nothing.
function startAttract() {
  attractWait = 0;
  players = 0;
  startRound('attract');
}

// The keys pressed this frame, and whether a click came: 1, 2 or 3 start their round, anything else ends it.
function attractInput(codes, clicked) {
  const start = codes.find(code => ACTIONS.one.includes(code) || ACTIONS.two.includes(code) || ACTIONS.three.includes(code));
  if (start) screenInput(start);
  else if (codes.length || clicked) toTitle();
}

// The Match is over: the result, for ATTRACT_RESULT_T, then the title (update, play.js).
function attractFinish() {
  const [cyan, orange] = match.points;
  notice(`${match.winner === 0 ? 'CYAN' : 'ORANGE'} WINS · ${cyan} – ${orange}`);
  phase = 'done'; phaseT = ATTRACT_RESULT_T;
}
