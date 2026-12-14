'use strict';

// =============================================================================
// THE CPU OPPONENT: plays a Paddle (the right one in a Match, either in the Playground) by a player's rules.
// Each time the Ball comes at it, it reads where the Ball will arrive (well or badly, by its CPU level),
// waits out its reaction, then plays one Shot:
//   plain     meets the Ball square on, near the middle of its face
//   smash     Twists, then Swings into the Ball (a counter when the Ball would Stagger it)
//   place     English: meets the Ball on a chosen segment, driving the Paddle through it or not, to send
//             it where the player is not
//   ricochet  a side touch: lets the Ball pass just beside its face, then drives its end into it, so the
//             Ball leaves steep and fast and rattles between the Walls
// Its names all start with cpu or CPU_: every file shares one global scope (ADR-0010).
// =============================================================================

// The CPU levels, weakest first; ADAPTIVE (level 4) plays between them by its skill (adaptive.js) and learns its opponent.
// Each level is at least as good as the one before at every number, and plays every Shot more often.
//   react      seconds before it starts to move for a Ball
//   misread    how far off its read of the Ball's arrival can be, early on (it firms up as the Ball nears)
//   foresee    the chance it reads the Ball's Wall bounces ahead; else it chases the Ball where it is now
//   hustle     its share of a Paddle's top speed when it moves to its spot (a drive into the Ball is always flat out)
//   tight      how close to its spot it settles
//   smash, place, ricochet   the chance of each Shot (else a plain one); together at most 0.95
//   counter    the chance it Smashes a Ball fast enough to Stagger it, instead of taking the Stagger
//   aim        the chance a placed Shot goes to the spot hardest to reach, not just a hard one
//   recover    the chance it heads back to the middle while the Ball is away
const CPU_LEVELS = [
  { name: 'ROOKIE', hustle: 0.55, react: 0.3, misread: 1.6, foresee: 0, tight: 0.6, smash: 0.12, place: 0, ricochet: 0, counter: 0.2, aim: 0, recover: 0 },
  { name: 'CLUB', hustle: 0.8, react: 0.2, misread: 0.9, foresee: 0.6, tight: 0.35, smash: 0.25, place: 0.25, ricochet: 0.05, counter: 0.5, aim: 0.3, recover: 0.3 },
  { name: 'PRO', hustle: 0.95, react: 0.14, misread: 0.45, foresee: 1, tight: 0.2, smash: 0.3, place: 0.45, ricochet: 0.12, counter: 0.8, aim: 0.7, recover: 0.8 },
  { name: 'CHAMPION', hustle: 1, react: 0.09, misread: 0.15, foresee: 1, tight: 0.15, smash: 0.32, place: 0.48, ricochet: 0.15, counter: 1, aim: 1, recover: 1 },
];
const CPU_ADAPTIVE = CPU_LEVELS.length;   // the level after the fixed ones
const CPU_LEVEL_NAMES = [...CPU_LEVELS.map(l => l.name), 'ADAPTIVE'];
const CPU_TWIST_LEAD = 0.24, CPU_SWING_LEAD = 0.03;
// the drive of a placed Shot: it starts moving CPU_DRIVE_T before the Ball meets its face, from cpuDriveDistance
// (CPU_DRIVE_T) away, so it is at full speed (its English) when they meet
const CPU_DRIVE_T = 0.18;
// the ricochet: the Ball is let pass at least CPU_RICOCHET_GAP beside the face's end, then the Paddle drives its
// end into it, timed to meet it CPU_RICOCHET_AT in front of the Paddle's centre: a corner touch, so it goes back
// over the Net steep and fast. CPU_RICOCHET_TOUCH is how far from the Paddle's centre the Ball is touched there.
const CPU_RICOCHET_GAP = 0.5, CPU_RICOCHET_AT = 0.45;
const CPU_RICOCHET_TOUCH = PH - PW / 2 + Math.sqrt((R + PW / 2) ** 2 - CPU_RICOCHET_AT ** 2);
// a change of ADAPTIVE's level is told this long after the Miss, once the Points have popped
const CPU_NEWS_DELAY = 0.45;

// A Paddle driven flat out from a standstill, stepped as paddleUpdate moves it: how far it gets in t seconds,
// or how long it takes to cover d. Called during play, never at load: STEP is declared in loop.js.
function cpuDrive(t, d = Infinity) {
  let z = 0, v = 0, time = 0;
  while (time < t - 1e-9 && z < d) { v = Math.min(PADDLE_SPEED, v + PADDLE_ACCEL * STEP); z += v * STEP; time += STEP; }
  return { z, t: time };
}
const cpuDriveDistance = t => cpuDrive(t).z;
const cpuDriveTime = d => cpuDrive(Infinity, d).t;

let cpuLevel = Number.isInteger(saved.get('cpuLevel', 1)) ? THREE.MathUtils.clamp(saved.get('cpuLevel', 1), 0, CPU_ADAPTIVE) : 1;
let cpuNews = null;   // { text, t }: a level change waiting to be told
// the ADAPTIVE a player faces, kept from one visit to the next
const cpuSavedAdaptive = newAdaptive({
  skill: saved.get('cpuSkill', 1), book: saved.get('cpuBook', null), top: CPU_LEVELS.length - 1,
  save: (skill, book) => { saved.set('cpuSkill', skill); saved.set('cpuBook', book); },
});

// The Adaptive state whose skill sets a Paddle's play: its own (the CPU opponent of a one-player Match, a side
// of Attract mode), else at the ADAPTIVE level the saved one, read only (the Playground); null for a fixed level.
const cpuAdaptiveOf = p => p?.cpu?.adaptive ?? (cpuLevel === CPU_ADAPTIVE ? cpuSavedAdaptive : null);
// the level's numbers now: an Adaptive one blends the two fixed levels either side of its skill
function cpuStats(p) {
  const adaptive = cpuAdaptiveOf(p);
  if (!adaptive) return CPU_LEVELS[cpuLevel];
  const skill = adaptive.skill, i = Math.min(CPU_LEVELS.length - 2, Math.floor(skill)), f = skill - i, a = CPU_LEVELS[i], b = CPU_LEVELS[i + 1];
  const out = {};
  for (const k in a) out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * f : a[k];
  out.name = CPU_LEVELS[Math.round(skill)].name;
  return out;
}
const cpuLabel = () => cpuLevel < CPU_ADAPTIVE ? CPU_LEVEL_NAMES[cpuLevel] : `ADAPTIVE (${cpuStats().name} ${cpuSavedAdaptive.skill.toFixed(1)})`;
// a side's level in Attract mode, shown in its bottom corner as it adapts
const cpuLevelText = p => `ADAPTIVE · ${cpuStats(p).name} ${cpuAdaptiveOf(p).skill.toFixed(1)}`;
const cpuShowLevel = () => { $('cpu-level').textContent = `cpu: ${CPU_LEVEL_NAMES[cpuLevel].toLowerCase()}`; };
cpuShowLevel();
function cycleCpuLevel() {
  cpuLevel = (cpuLevel + 1) % (CPU_ADAPTIVE + 1);
  saved.set('cpuLevel', cpuLevel);
  cpuShowLevel();
  notice(`CPU: ${CPU_LEVEL_NAMES[cpuLevel]}`);
}

// A Paddle as it starts a Match or changes hands in the Playground: full speed, nothing planned, nothing touched,
// and its own Adaptive state: a fresh one at a random level for each side of Attract mode, the saved one for the
// CPU opponent of a one-player Match at the ADAPTIVE level.
function cpuReset(p) {
  p.hustle = 1;
  p.lastTouch = null;
  const top = CPU_LEVELS.length - 1;
  const adaptive = ATTRACT() ? newAdaptive({ skill: random() * top, top })
    : players === 1 && p === paddles[1] && cpuLevel === CPU_ADAPTIVE ? cpuSavedAdaptive : null;
  p.cpu = { plan: 'roll', react: 0, adaptive };
  cpuNews = null;
}

// Every step of play, paused or not by hitstop as the rules are: tells a level change once its moment comes.
function cpuTick(dt) {
  if (cpuNews && (cpuNews.t -= dt) <= 0) { notice(cpuNews.text); cpuNews = null; }
}

// a z on the Court folded back between the Walls, as the Ball bounces
function cpuFoldZ(z) {
  const top = -HALF_H + R, span = 2 * (HALF_H - R);
  const u = (((z - top) % (2 * span)) + 2 * span) % (2 * span);
  return top + (u > span ? 2 * span - u : u);
}
const cpuInReach = z => Math.abs(z) <= PADDLE_MAX_Z;
// up or down towards a spot, or still once within tight of it
const cpuSteer = (p, z, tight) => { const d = THREE.MathUtils.clamp(z, -PADDLE_MAX_Z, PADDLE_MAX_Z) - p.z; return Math.abs(d) > tight ? Math.sign(d) : 0; };
// the Ball's z when its centre reaches x, and how long until then, as this CPU reads it
function cpuRead(c, x) {
  const t = (x - ball.x) / ball.vx;
  const z = c.foresee ? cpuFoldZ(ball.z + ball.vz * Math.max(t, 0)) : ball.z;
  return { t, z: z + c.misread * THREE.MathUtils.clamp(t / 0.6, 0, 1) };
}
const cpuOpponent = p => paddles[p === paddles[0] ? 1 : 0];

function cpuThink(p) {
  const c = p.cpu, s = p.side;
  if (phase !== 'rally' || ball.vx * s <= 0) {
    if (c.plan !== 'roll' && phase === 'rally') cpuSent(p);   // the Ball turned back: it played its Shot
    if (c.plan !== 'roll' || c.recover === undefined) c.recover = random() < cpuStats(p).recover;
    c.plan = 'roll'; p.fire = false; p.hustle = c.hustle ?? 1;
    p.dir = c.recover && phase === 'rally' && p.twist === 'upright' ? cpuSteer(p, 0, 0.6) : 0;
    return;
  }
  if (c.plan === 'roll') cpuPlan(p);
  p.hustle = c.hustle;
  if (c.react > 0) { c.react -= STEP; p.dir = 0; return; }
  if (p.twist === 'stagger') { p.dir = 0; p.fire = false; return; }
  const face = cpuRead(c, s * (FACE - R));   // where the Ball meets the face line
  if (c.plan === 'smash') return cpuSmash(p, c, face);
  p.fire = false;
  if (p.twist !== 'upright') { p.dir = 0; return; }
  if (c.plan === 'place') {
    if (c.drive && face.t <= CPU_DRIVE_T) { p.dir = c.drive; p.hustle = 1; return; }   // through the Ball at full speed
    p.dir = cpuSteer(p, face.z - c.rel - c.drive * cpuDriveDistance(CPU_DRIVE_T), c.tight);
    return;
  }
  if (c.plan === 'ricochet') {
    // a Ball past the Paddle's centre would be knocked back towards its own end: let it go
    if (s * ball.x >= PADDLE_X) { p.dir = 0; return; }
    // clear of the face where the Ball crosses its line and where it is touched, then its end into the Ball as it goes by
    const at = cpuRead(c, s * (PADDLE_X - CPU_RICOCHET_AT)), d = c.drive;
    if (c.struck || at.t <= cpuDriveTime(d * (at.z - p.z) - CPU_RICOCHET_TOUCH)) { c.struck = true; p.dir = d; p.hustle = 1; return; }
    const line = d > 0 ? Math.min(at.z, face.z) : Math.max(at.z, face.z);
    p.dir = cpuSteer(p, line - d * (PH + R + CPU_RICOCHET_GAP), Math.min(c.tight, 0.1));
    return;
  }
  p.dir = cpuSteer(p, face.z - c.rel, c.tight);   // plain
}

// The Smash: lines the Ball up with its Backward half, Twists towards it as it nears, lets go just before they meet.
function cpuSmash(p, c, face) {
  p.dir = 0;
  if (p.twist === 'twist') { if (face.t <= CPU_SWING_LEAD) p.fire = false; return; }
  if (p.twist !== 'upright') return;
  p.fire = false;
  if (face.t <= CPU_SWING_LEAD) { c.plan = 'plain'; c.rel = 0; return; }   // too late to wind up: meet it plainly
  const spot = face.z - c.twistTo * PH / 2;
  p.dir = cpuSteer(p, spot, Math.min(c.tight, 0.4));
  const rel = face.z - p.z;
  if (face.t <= CPU_TWIST_LEAD && !p.dir && rel * c.twistTo > 0.15 && Math.abs(rel) < PH - 0.1) { p.fire = true; p.dir = c.twistTo; }
}

// Once per approach, after the Ball turns towards it: how well it reads this Ball, and which Shot it plans.
// c.drive is the way it drives the Paddle into the Ball (a placed Shot's English, a Ricochet's end), 0 for none.
function cpuPlan(p) {
  const c = p.cpu, s = p.side, L = cpuStats(p), adaptive = cpuAdaptiveOf(p);
  c.tight = L.tight; c.hustle = L.hustle;
  c.react = L.react;
  c.foresee = random() < L.foresee;
  c.misread = (random() * 2 - 1) * L.misread;
  c.struck = false; c.drive = 0; c.rel = 0;
  p.lastTouch = null;
  const face = cpuRead(c, s * (FACE - R));
  const timeLeft = face.t - c.react;
  // the Shots' chances, leant by what it has learnt (Adaptive only)
  const lean = k => adaptive ? adaptive.shotLean(k) : 1;
  let chance = ballStaggers() ? { smash: L.counter } : { smash: L.smash * lean('smash'), place: L.place * lean('place'), ricochet: L.ricochet * lean('ricochet') };
  const total = Object.values(chance).reduce((a, b) => a + b, 0);
  if (total > 0.95) for (const k in chance) chance[k] *= 0.95 / total;   // only ADAPTIVE's leaning gets here
  let roll = random(), pick = 'plain';
  for (const k in chance) { if (roll < chance[k]) { pick = k; break; } roll -= chance[k]; }
  c.plan = 'plain';
  if (pick === 'smash') {
    const faces = [-1, 1].filter(f => cpuInReach(face.z - f * PH / 2));
    if (faces.length && timeLeft > CPU_TWIST_LEAD) { c.plan = 'smash'; c.twistTo = faces[Math.floor(random() * faces.length)]; }
  } else if (pick === 'place') {
    const shot = cpuPlaceShot(p, face, timeLeft, L);
    if (shot) { c.plan = 'place'; c.rel = shot.rel; c.drive = shot.drive; }
  } else if (pick === 'ricochet') {
    // only from the side the Ball slides towards: one sliding away from the Paddle's end outruns its drive
    const at = cpuRead(c, s * (PADDLE_X - CPU_RICOCHET_AT)), slide = at.z - face.z;
    const ends = [-1, 1].filter(d => {
      const spot = (d > 0 ? Math.min(at.z, face.z) : Math.max(at.z, face.z)) - d * (PH + R + CPU_RICOCHET_GAP);
      return d * slide < 0.05 && cpuInReach(spot) && Math.abs(spot - p.z) / PADDLE_SPEED < timeLeft - 0.1;
    });
    if (ends.length) { c.plan = 'ricochet'; c.drive = ends[Math.floor(random() * ends.length)]; }
  }
}

// The side of the opponent's Paddle a Ball moving as given reaches its face on: -1 above it, 1 below
function cpuSideOf(p, z, vz, speedX) {
  const opp = cpuOpponent(p), flight = 2 * (FACE - R) / speedX;
  return Math.sign(cpuFoldZ(z + vz * flight) - opp.z) || 1;
}

// English: every segment, with the Paddle still or driving up or down through the Ball. Each is scored by how
// far it would send the Ball from the player, for the time they have; it plays the best, or one of the better.
function cpuPlaceShot(p, face, timeLeft, L) {
  const oz = cpuOpponent(p).z, speed = rallySpeed, flight = 2 * (FACE - R) / speed, drive = cpuDriveDistance(CPU_DRIVE_T);
  const adaptive = cpuAdaptiveOf(p), sideLean = d => adaptive ? adaptive.sideLean(d) : 0;   // towards the side they Miss on more
  const options = [];
  for (let seg = 0; seg < 8; seg++) for (const way of [-1, 0, 1]) {
    const rel = (seg + 0.5) / 8 * 2 * (PH + R) - (PH + R);
    const contact = face.z - rel, spot = contact - way * drive;
    if (!cpuInReach(contact) || !cpuInReach(spot)) continue;
    if (Math.abs(spot - p.z) / PADDLE_SPEED + (way ? CPU_DRIVE_T : 0) > timeLeft - 0.05) continue;
    const onFace = THREE.MathUtils.clamp(RETURN_DY[seg] + way * PADDLE_SPEED * ENGLISH, -ENGLISH_CLAMP, ENGLISH_CLAMP);
    const vz = speed * Math.tan(THREE.MathUtils.clamp(Math.atan2(onFace, speed), -RETURN_MAX_ANGLE, RETURN_MAX_ANGLE));
    const away = cpuFoldZ(face.z + vz * flight) - oz;
    const run = Math.max(0, Math.abs(away) - PH * 0.8);
    const edge = seg === 0 || seg === 7 ? 0.1 : 0;   // the face's ends are the easiest to miss with
    options.push({ rel, drive: way, score: run / (PADDLE_SPEED * flight) + sideLean(Math.sign(away) || 1) - edge });
  }
  if (!options.length) return null;
  options.sort((a, b) => b.score - a.score);
  return random() < L.aim ? options[0] : options[Math.floor(random() * Math.ceil(options.length / 2))];
}

// ---------- what an Adaptive CPU learns ----------
// The Shot it just played, as it touched the Ball (not as planned), and the side of its opponent the Ball is
// going to: only a Paddle with its own Adaptive state learns.
function cpuSent(p) {
  const c = p.cpu, touch = p.lastTouch;
  if (!touch || !c.adaptive) return;   // no touch: turned back by something else (a Playground end Wall)
  const shot = touch === 'side' ? 'ricochet' : touch === 'smash' ? 'smash' : touch === 'upright' && c.plan === 'place' ? 'place' : 'plain';
  c.adaptive.sent(shot, cpuSideOf(p, ball.z, ball.vz, Math.abs(ball.vx)));
}

// When a Rally of a Match ends past player `loser` (an Ace if `ace`): every Adaptive CPU Paddle steps up if it
// Missed or was Aced, eases off if its opponent was, and learns from its last Shot. A change of level is told,
// except in Attract mode, where the side tags show it.
function cpuRallyOver(loser, ace) {
  let any = false;
  paddles.forEach((p, i) => {
    const adaptive = p.cpu.adaptive;
    if (!adaptive || ctrl[i] !== 'cpu') return;
    const was = cpuStats(p).name;
    adaptive.rallyEnded(loser === i, ace);
    const now = cpuStats(p).name;
    if (now !== was && !ATTRACT()) cpuNews = { text: `CPU ${loser === i ? 'STEPS UP' : 'EASES OFF'}: ${now}`, t: CPU_NEWS_DELAY };
    any = true;
  });
  if (any) showMode();
}
