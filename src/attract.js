'use strict';

// ---------- Attract mode: a Match of two Adaptive CPUs, played while no one plays ----------
// It starts once the title has sat untouched for ATTRACT_WAIT seconds, plays a whole Match in silence (each side
// a fresh Adaptive at a random level, its level on its tag), shows the result, then goes back to the title.
// 1, 2 or 3 start as on the title; any other key or a click goes back to it. It changes no Highscore and
// nothing saved: players is 0 (game.js), and each side's Adaptive state is its own (cpuReset, cpu.js).
const ATTRACT_WAIT = 10, ATTRACT_RESULT_T = 2;
let attractWait = 0;   // seconds the title has sat untouched
addEventListener('pointermove', () => { attractWait = 0; });   // moving the mouse over the title restarts the wait

// Every frame on the title: `touched` if a key or a click came this frame.
function attractIdle(dt, touched) {
  attractWait = touched ? 0 : attractWait + dt;
  if (attractWait >= ATTRACT_WAIT) startAttract();
}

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
