'use strict';

const WALL_TOP = 1.0, PAGE_Y = -1.7, FLOOR_Y = (WALL_TOP + PAGE_Y) / 2;
const VIEW_HALF_H = 8.4;
const WALL_RUN = 0.8;
const fmtSteps = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const SMASH_HITSTOP = 0.03;
const SERVE_PAUSE = 1, OUT_PAUSE = 0.8;
const PLAYGROUND_SERVE_PAUSE = 0.35;
const INTRO_DOT_AT = 0.15, INTRO_DOT_GAP = 0.08, INTRO_DOT_POP = 0.22;
const INTRO_PADDLE_AT = INTRO_DOT_AT + MATCH_SERVES * INTRO_DOT_GAP + 0.15, INTRO_PADDLE_POP = 0.2, INTRO_PADDLE_GROW = 0.38;
const INTRO_BALL_AT = INTRO_PADDLE_AT + INTRO_PADDLE_POP + INTRO_PADDLE_GROW + 0.12, INTRO_BALL_POP = 0.3;
const INTRO_T = INTRO_BALL_AT + INTRO_BALL_POP;
let introT = INTRO_T;
const easeOutBack = t => { const c = 1.9; t = THREE.MathUtils.clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const DARK = PALETTE.mode === 'dark';
const C = name => new THREE.Color(PALETTE[name]);
const mix = (a, b, t) => C(a).lerp(C(b), t);

let players = 1, phase = 'serve', phaseT = 0, hitstop = 0;
let ctrl = ['player', 'cpu'];
// players is 1 (against the CPU opponent), 2, 3 for the Playground, or 0 for Attract mode.
const PLAYGROUND = () => players === 3;
const ATTRACT = () => players === 0;
// The rules step, in a round someone plays or in Attract mode.
const inPlay = () => state === 'playing' || state === 'attract';
const CTRL_NEXT = { player: 'cpu', cpu: 'off', off: 'player' };
let rulesT = 0;
let paddles, paddleViews, ball, match = null, rally = newRally(), court = newCourt(rally), serveTo = -1;
// A side's input for its Paddle's next step, as the keys, the mouse or the CPU opponent set it; lastAim is the
// mouse aim of the step before, to tell a flick that points a Twist.
const newInput = () => ({ dir: 0, fire: false, aim: undefined, hustle: 1, lastAim: undefined });
const inputs = [newInput(), newInput()];
const cpus = [null, null];
const sideIndex = p => p.side < 0 ? 0 : 1;
const inputOf = p => inputs[sideIndex(p)];
const viewOf = p => paddleViews[sideIndex(p)];
const BACKDROP_STAGES = 4;
const BACKDROP_EVERY = [0.32, 0.16, 0.08];
let backdrop, backdropStage = 0, backdropFrame = 0, backdropT = 0, backdropRate = 0, backdropIn = 1;
let composer = null, courtFloor, courtBase;
let glowOn = saved.get('glow', true), trailOn = saved.get('trail', true);
let softDot, ballHalo, ballMesh, ghosts = [], trail = [], ripples = [], netDashes = [], serveDots = [], endWalls = [], goalLines = [], dust;
let pointsBoards = [], parts, partData;
let shown = { pts: [-1, -1], rally: -1 };
const TAG_HOLD = 1.4, TAG_FADE = 0.9;
let tagT = [99, 99];
let mouseFor = saved.get('mouse', 0), mouseLive = false, mouseHeld = false;
let lockZ = 0, lockAskedAt = -1;
const locked = () => document.pointerLockElement === renderer.domElement;
// In pointer lock the mouse's up/down movement moves a virtual aim, so it never leaves the window; the aim
// stands still while the Paddle is Twisted, Swinging or Staggered, so it does not jump after (ADR-0014).
function followPointer(event) {
  mouseLive = true;
  const held = paddles?.[mouseFor === 2 ? 1 : 0];
  if (locked() && held?.stroke.upright) lockZ = THREE.MathUtils.clamp(lockZ + event.movementY * (HALF_H * 2) / (innerHeight * 0.75), -PADDLE_MAX_Z, PADDLE_MAX_Z);
}
addEventListener('pointermove', followPointer);
document.addEventListener('pointerlockchange', () => {
  if (locked()) { const p = paddles[mouseFor === 2 ? 1 : 0]; lockZ = p.z; }
  else if (state === 'playing') show('paused');
});
renderer.domElement.addEventListener('pointerdown', () => { if (state === 'playing' && mouseInPlay() && !locked()) askLock(); });
const mouseInPlay = () => mouseFor > 0 && [0, 1].some(i => playerNumber(i) === mouseFor);
function askLock() {
  lockAskedAt = clockT;
  try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch {}
}
// Every frame: grabbed while a Match with the mouse runs, let go otherwise; letting go (Esc) pauses the Match.
function syncLock() {
  const want = state === 'playing' && mouseInPlay();
  if (!want && locked()) document.exitPointerLock();
  else if (want && !locked() && clockT - lockAskedAt > 0.5 && (navigator.userActivation?.isActive ?? true)) askLock();
}
addEventListener('pointerdown', event => { if (event.button === 0) mouseHeld = true; });
addEventListener('pointerup', event => { if (event.button === 0) mouseHeld = false; });
addEventListener('blur', () => { mouseHeld = false; });
const playerNumber = i => ctrl[i] !== 'player' ? 0 : players === 1 ? (i === 0 ? 1 : 0) : i + 1;
const mouseLabel = () => mouseFor ? `MOUSE: P${mouseFor}` : 'MOUSE: OFF';
// Cycles the mouse between off, P1 and P2: browsers merge every mouse into one pointer, so only one player can use it.
function toggleMouse() {
  mouseFor = (mouseFor + 1) % 3;
  saved.set('mouse', mouseFor);
  $('mouse-mode').textContent = mouseLabel().toLowerCase();
  notice(mouseLabel());
}
const tagText = i => ctrl[i] === 'cpu' ? 'CPU' : ctrl[i] === 'player' ? (players === 1 ? 'P1' : `P${i + 1}`) : '';

