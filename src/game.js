'use strict';

const WALL_TOP = 1.0, PAGE_Y = -1.7, FLOOR_Y = (WALL_TOP + PAGE_Y) / 2;
const VIEW_HALF_H = 8.4;
const WALL_RUN = 0.8;
const HALF_W = 16, HALF_H = 9.6, R = 0.4, PH = 2.1, PW = 0.8;
const PADDLE_X = 14, FACE = PADDLE_X - PW / 2;
const PADDLE_SPEED = 15, PADDLE_ACCEL = 190;
const PADDLE_MAX_Z = HALF_H - PH;
const SERVE_DX = 7.5, SMASH_STEP = 3.75, STAGGER_DX = 18.75, MAX_DX = 120;
const SMASH_GAIN = [0, 0.5, 1, 1.5];
const OVERSHOOT = [0, 0.6, 2.0, 4.5];
const RETURN_MAX_ANGLE = Math.PI / 3;
// The face's slope at a continuous Twist amount (0-3 steps), between TWIST_SLOPE's steps; past 3 steps,
// only in a big overshoot, it carries on at the last steps' rate.
function slopeAt(amount) {
  const a = THREE.MathUtils.clamp(amount, 0, 5);
  if (a > 3) return TWIST_SLOPE[3] + (a - 3) * (TWIST_SLOPE[3] - TWIST_SLOPE[2]);
  const i = Math.min(2, Math.floor(a));
  return THREE.MathUtils.lerp(TWIST_SLOPE[i], TWIST_SLOPE[i + 1], a - i);
}
// A Paddle's signed Twist now, in steps: positive turned towards its face, negative in the overshoot.
const twistNow = p => p.twist === 'twist' ? p.step : p.twist === 'swing' || p.twist === 'settle' ? p.t : 0;
// A Paddle's turn on the Court now (radians about the vertical, as its model is turned): the collisions, the
// face test and the hitboxes all use this, so they match the Paddle as drawn.
const rotSim = p => { const a = twistNow(p); return (p.side < 0 ? -p.face : p.face) * Math.sign(a) * Math.atan(slopeAt(Math.abs(a))) * 1.6; };
// A Court point in a Paddle's own frame (x across it, z along it), for the Paddle at centre z pz turned rot.
function toPaddle(p, x, z, pz, rot) {
  const dx = x - p.side * PADDLE_X, dz = z - pz, c = Math.cos(rot), sn = Math.sin(rot);
  return [dx * c - dz * sn, dx * sn + dz * c];
}
function fromPaddle(p, lx, lz) {
  const rot = rotSim(p), c = Math.cos(rot), sn = Math.sin(rot);
  return [p.side * PADDLE_X + lx * c + lz * sn, p.z - lx * sn + lz * c];
}
const fmtSteps = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const RETURN_DY = [-15, -10, -5, -1.25, 1.25, 5, 10, 15];
const ENGLISH = 0.5, ENGLISH_CLAMP = 15;
const TWIST_SLOPE = [0, 0.12, 0.25, 0.36], TWIST_STEP_T = 0.08, SWING_STEP_T = 0.04, STAGGER_T = 0.5;
// The Swing's pace in steps a second, growing with the wind-up: every Swing then takes as long, so a big
// wind-up must be let go as late as a flick and cannot be prepared early.
const swingRate = p => Math.max(1, p.wound) / SWING_STEP_T;
const SMASH_HITSTOP = 0.03, MISHIT_FACTOR = 0.5;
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
let paddles, ball, match = null, returns = [0, 0], rallyLen = 0, rallySpeed = SERVE_DX, smashes = 0, serveTo = -1;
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
  if (locked() && held?.twist === 'upright') lockZ = THREE.MathUtils.clamp(lockZ + event.movementY * (HALF_H * 2) / (innerHeight * 0.75), -PADDLE_MAX_Z, PADDLE_MAX_Z);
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

