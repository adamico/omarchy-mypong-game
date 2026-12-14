'use strict';

// =============================================================================
// THE GAME — replace this whole section with your game, keeping its shape:
//   build()            once, at load: meshes, materials, lights, anything reused
//   reset()            before every round: put everything back to the start
//   update(dt)         every fixed step while playing: input, movement, rules
//   draw(dt, alpha)    optional, every frame in every state: animation and effects that change no rules
//   resized()          optional, at load and when the window changes: fit the camera
//   screenInput(code)  optional, keys on the title and end screens; return true to keep a key from starting
//   score              what the HUD shows; set it as the game goes
//   random()           use instead of Math.random(), so #seed=1 plays the same round every time
//   endRound(won, { title, detail })   call when the round is lost (false) or won (true)
// =============================================================================
// mypong, from the C64 original (~/Work/mypong). The Court is measured in tenths of C64 pixels
// (1 unit = 10 px), and every speed is the PAL value in px/frame × 50 / 10, so it plays at the same pace.
// depth: the Court's floor is sunk below where the Ball and Paddles fly (y 0.45), the Walls rise above it,
// and the page outside sits lower still, so shadows fall visibly below and the Court reads as a deep box
const WALL_TOP = 1.0, PAGE_Y = -1.7, FLOOR_Y = (WALL_TOP + PAGE_Y) / 2;   // the floor sits halfway up the Walls
const VIEW_HALF_H = 8.4;   // the camera frames a Court this deep, whatever the Court's own size
const WALL_RUN = 0.8;   // how far the Walls reach past the Court's open ends: their ends sit just past the goal lines
const HALF_W = 16, HALF_H = 9.6, R = 0.4, PH = 2.1, PW = 0.8;   // Court half-size, Ball radius, Paddle half-height, width
const PADDLE_X = 14, FACE = PADDLE_X - PW / 2;                     // Paddle centre and its face, from the Net
const PADDLE_SPEED = 15, PADDLE_ACCEL = 190;
const PADDLE_MAX_Z = HALF_H - PH;   // how far from the middle a Paddle's centre can go, its end against a Wall
// ADR-0008: only a Smash speeds the Rally up, by its wind-up's SMASH_GAIN; past STAGGER_DX (3 steps) a Smashed
// Ball Staggers any Paddle that meets it with anything but a Smash or a Mishit.
const SERVE_DX = 7.5, SMASH_STEP = 3.75, STAGGER_DX = 18.75, MAX_DX = 120;
// A Smash's speed-up, in SMASH_STEPs, by how far the Paddle was wound when fire was let go (Twist level 1-3):
// a quick flick barely speeds the Rally up, a full wind-up most. Stagger speed is 3 steps: two full Smashes.
const SMASH_GAIN = [0, 0.5, 1, 1.5];
// The Swing overshoots: released, the Paddle swings through upright and past it (OVERSHOOT, by wind-up level) the
// other way, then settles back. The whole forward swing (overshoot too) Smashes and Mishits; the settle is a
// plain Return. The Ball leaves square to the face at its angle then: angled one way early, flat at upright,
// angled the other way in the overshoot, so an early release still Smashes.
// how far past upright each wind-up swings, in steps: it grows faster than the wind-up, so a full Twist
// overshoots well beyond its mirror angle while a flick barely passes upright (ratios 0.6, 1, 1.5)
const OVERSHOOT = [0, 0.6, 2.0, 4.5];
const RETURN_MAX_ANGLE = Math.PI / 3;   // no Return leaves steeper than 60° from straight across
// the face's slope at a continuous Twist amount (0-3 steps), between TWIST_SLOPE's steps
// (past 3 steps, only in a big overshoot, it carries on at the last steps' rate)
function slopeAt(amount) {
  const a = THREE.MathUtils.clamp(amount, 0, 5);
  if (a > 3) return TWIST_SLOPE[3] + (a - 3) * (TWIST_SLOPE[3] - TWIST_SLOPE[2]);
  const i = Math.min(2, Math.floor(a));
  return THREE.MathUtils.lerp(TWIST_SLOPE[i], TWIST_SLOPE[i + 1], a - i);
}
// a Paddle's signed Twist now, in steps: positive turned towards its face, negative in the overshoot
const twistNow = p => p.twist === 'twist' ? p.step : p.twist === 'swing' || p.twist === 'settle' ? p.t : 0;
// a Paddle's turn on the Court now (radians about the vertical, as its model is turned): the collisions, the
// face test and the hitboxes all use this, so they match the Paddle as drawn
const rotSim = p => { const a = twistNow(p); return (p.side < 0 ? -p.face : p.face) * Math.sign(a) * Math.atan(slopeAt(Math.abs(a))) * 1.6; };
// a Court point in a Paddle's own frame (x across it, z along it), for the Paddle at centre z pz turned rot
function toPaddle(p, x, z, pz, rot) {
  const dx = x - p.side * PADDLE_X, dz = z - pz, c = Math.cos(rot), sn = Math.sin(rot);
  return [dx * c - dz * sn, dx * sn + dz * c];
}
function fromPaddle(p, lx, lz) {
  const rot = rotSim(p), c = Math.cos(rot), sn = Math.sin(rot);
  return [p.side * PADDLE_X + lx * c + lz * sn, p.z - lx * sn + lz * c];
}
const fmtSteps = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const RETURN_DY = [-15, -10, -5, -1.25, 1.25, 5, 10, 15];          // the Segmented paddle's 8 segments, top to bottom
const ENGLISH = 0.5, ENGLISH_CLAMP = 15;
const TWIST_SLOPE = [0, 0.12, 0.25, 0.36], TWIST_STEP_T = 0.08, SWING_STEP_T = 0.04, STAGGER_T = 0.5;
// The Swing's pace grows with the wind-up: SWING_STEP_T a step at level 1, twice as fast at 2, three times at 3.
// Every Swing then takes as long, so a big wind-up must be let go as late as a flick: it cannot be prepared early.
const swingRate = p => Math.max(1, p.wound) / SWING_STEP_T;   // steps a second
const SMASH_HITSTOP = 0.03,   // a Smash only catches for a blink: longer reads as the Ball stopping dead
  MISHIT_FACTOR = 0.5;
const SERVE_PAUSE = 1, OUT_PAUSE = 0.8;
const PLAYGROUND_SERVE_PAUSE = 0.35;
// The Match's opening: the Serve dots fill their sockets one by one, then each Paddle appears as a ball
// and stretches out into its full length, and last the Ball pops in at the serve spot.
const INTRO_DOT_AT = 0.15, INTRO_DOT_GAP = 0.08, INTRO_DOT_POP = 0.22;
const INTRO_PADDLE_AT = INTRO_DOT_AT + MATCH_SERVES * INTRO_DOT_GAP + 0.15, INTRO_PADDLE_POP = 0.2, INTRO_PADDLE_GROW = 0.38;
const INTRO_BALL_AT = INTRO_PADDLE_AT + INTRO_PADDLE_POP + INTRO_PADDLE_GROW + 0.12, INTRO_BALL_POP = 0.3;
const INTRO_T = INTRO_BALL_AT + INTRO_BALL_POP;
let introT = INTRO_T;   // time into the opening; INTRO_T once it is over
const easeOutBack = t => { const c = 1.9; t = THREE.MathUtils.clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };   // the Playground serves almost at once: it is for practice, not suspense
const DARK = PALETTE.mode === 'dark';
const C = name => new THREE.Color(PALETTE[name]);
const mix = (a, b, t) => C(a).lerp(C(b), t);

// players: 1 (vs the CPU), 2, or 3 for the Playground: no score, the Court's ends are Walls, and each side
// is a player, the CPU or empty (ctrl), switched with 1 and 2 while it runs; or 0 for Attract mode (attract.js):
// a Match of two Adaptive CPUs, played while no one plays. phase 'done': an Attract mode Match showing its result.
let players = 1, phase = 'serve', phaseT = 0, hitstop = 0;
let ctrl = ['player', 'cpu'];
const PLAYGROUND = () => players === 3;
const ATTRACT = () => players === 0;
// the rules step, in a round someone plays or in Attract mode
const inPlay = () => state === 'playing' || state === 'attract';
const CTRL_NEXT = { player: 'cpu', cpu: 'off', off: 'player' };
// smashes: the Rally's speed-up so far, in SMASH_STEPs (fractional: each Smash adds its SMASH_GAIN)
// match: the Match being played (match.js), null in the Playground. serveTo: the side the next Serve goes towards
let paddles, ball, match = null, returns = [0, 0], rallyLen = 0, rallySpeed = SERVE_DX, smashes = 0, serveTo = -1;
// The Backdrop (ADR-0006): a faint pattern on the Court, one of four picked at random at each Serve,
// 8 frames each, still during a Serve and stepping faster with each Smash. Made in C64 pixels by the same
// functions as tools/backdrop.py: a block repeating every 32x32 pixels, multicolour pixels 2 wide.
const BACKDROP_STAGES = 4;                          // circles, diamonds, nested diamonds, breathing squares
const BACKDROP_EVERY = [0.32, 0.16, 0.08];          // seconds a frame: at the Serve's speed, from 1 Smash, from 3
let backdrop, backdropStage = 0, backdropFrame = 0, backdropT = 0, backdropRate = 0, backdropIn = 1;
let composer = null, courtFloor, courtBase;
let glowOn = saved.get('glow', true), trailOn = saved.get('trail', true);
let softDot, ballHalo, ballMesh, ghosts = [], trail = [], ripples = [], netDashes = [], serveDots = [], endWalls = [], goalLines = [], dust;
let pointsBoards = [], parts, partData;
let shown = { pts: [-1, -1], rally: -1 };
// the "P1" / "P2" / "CPU" tag by each Paddle as a Match opens: time since it was (re)shown, per side
const TAG_HOLD = 1.4, TAG_FADE = 0.9;
let tagT = [99, 99];
// The mouse (0 cycles it) steers one player's Paddle (browsers merge every mouse into one pointer, so only one can):
// 0 off, 1 P1, 2 P2. Its height on the Court is where the Paddle goes; hold the left button and flick
// up or down to Twist, let go to Swing.
let mouseFor = saved.get('mouse', 0), mouseLive = false, mouseHeld = false;
// While it plays the pointer is grabbed (pointer lock): its up/down movement moves a virtual aim, so it
// never leaves the window. Letting go of it (Esc) pauses the Match.
let lockZ = 0, lockAskedAt = -1;
const locked = () => document.pointerLockElement === renderer.domElement;
addEventListener('pointermove', event => {
  mouseLive = true;
  // while the Paddle is Twisted, Swinging or Staggered it stands still, so the aim does too: no jump after
  const held = paddles?.[mouseFor === 2 ? 1 : 0];
  if (locked() && held?.twist === 'upright') lockZ = THREE.MathUtils.clamp(lockZ + event.movementY * (HALF_H * 2) / (innerHeight * 0.75), -PADDLE_MAX_Z, PADDLE_MAX_Z);
});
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
// every frame: grabbed while a Match with the mouse runs, let go otherwise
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
function toggleMouse() {
  mouseFor = (mouseFor + 1) % 3;
  saved.set('mouse', mouseFor);
  $('mouse-mode').textContent = mouseLabel().toLowerCase();
  notice(mouseLabel());
}
const tagText = i => ctrl[i] === 'cpu' ? (ATTRACT() ? cpuTagText(paddles[i]) : 'CPU') : ctrl[i] === 'player' ? (players === 1 ? 'P1' : `P${i + 1}`) : '';

