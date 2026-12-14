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
// =============================================================================

// The CPU levels, weakest first; ADAPTIVE (level 4) plays between them by cpuSkill and learns the player.
//   react      seconds before it starts to move for a Ball
//   misread    how far off its read of the Ball's arrival can be, early on (it firms up as the Ball nears)
//   foresee    the chance it reads the Ball's Wall bounces ahead; else it chases the Ball where it is now
//   hustle     its share of a Paddle's top speed when it moves to its spot (a drive into the Ball is always flat out)
//   tight      how close to its spot it settles
//   smash, place, ricochet   the chance of each Shot (else a plain one)
//   counter    the chance it Smashes a Ball fast enough to Stagger it, instead of taking the Stagger
//   aim        the chance a placed Shot goes to the spot hardest to reach, not just a hard one
//   recover    the chance it heads back to the middle while the Ball is away
const CPU_LEVELS = [
  { name: 'ROOKIE', hustle: 0.55, react: 0.3, misread: 1.6, foresee: 0, tight: 0.6, smash: 0.12, place: 0, ricochet: 0, counter: 0.2, aim: 0, recover: 0 },
  { name: 'CLUB', hustle: 0.8, react: 0.2, misread: 0.9, foresee: 0.6, tight: 0.35, smash: 0.25, place: 0.25, ricochet: 0.05, counter: 0.5, aim: 0.3, recover: 0.3 },
  { name: 'PRO', hustle: 0.95, react: 0.14, misread: 0.45, foresee: 1, tight: 0.2, smash: 0.3, place: 0.45, ricochet: 0.12, counter: 0.8, aim: 0.7, recover: 0.8 },
  { name: 'ACE', hustle: 1, react: 0.09, misread: 0.15, foresee: 1, tight: 0.15, smash: 0.3, place: 0.5, ricochet: 0.2, counter: 1, aim: 1, recover: 1 },
];
const CPU_ADAPTIVE = CPU_LEVELS.length;   // the level after the fixed ones
const CPU_LEVEL_NAMES = [...CPU_LEVELS.map(l => l.name), 'ADAPTIVE'];
const CPU_TWIST_LEAD = 0.24, CPU_SWING_LEAD = 0.03;
// the drive of a placed Shot: it starts moving CPU_DRIVE_T before the Ball meets its face, from CPU_DRIVE away,
// so it is at full speed (its English) when they meet
const CPU_DRIVE_T = 0.18;
// (stepped as paddleUpdate moves it, at the loop's 120 steps a second: STEP itself is declared later, in loop.js)
const CPU_DRIVE = (() => { const dt = 1 / 120; let z = 0, v = 0; for (let t = 0; t < CPU_DRIVE_T - 1e-9; t += dt) { v = Math.min(PADDLE_SPEED, v + PADDLE_ACCEL * dt); z += v * dt; } return z; })();
// the ricochet: the Ball is let pass at least CPU_RICOCHET_GAP beside the face's end, then the Paddle drives its
// end into it, timed to meet it CPU_RICOCHET_AT in front of the Paddle's centre: a corner touch, so it goes back
// over the Net steep and fast. RICOCHET_TOUCH is how far from the Paddle's centre the Ball is touched there.
const CPU_RICOCHET_GAP = 0.5, CPU_RICOCHET_AT = 0.45;
const RICOCHET_TOUCH = PH - PW / 2 + Math.sqrt((R + PW / 2) ** 2 - CPU_RICOCHET_AT ** 2);
// how long a Paddle takes to cover a distance from a standstill, at full acceleration
const DRIVE_RAMP_T = PADDLE_SPEED / PADDLE_ACCEL, DRIVE_RAMP = PADDLE_SPEED * DRIVE_RAMP_T / 2;
const driveTime = d => d <= 0 ? 0 : d <= DRIVE_RAMP ? Math.sqrt(2 * d / PADDLE_ACCEL) : DRIVE_RAMP_T + (d - DRIVE_RAMP) / PADDLE_SPEED;
// ADAPTIVE: its skill moves up this much (in levels) when the player wins a point, down when it does
const CPU_SKILL_STEP = 0.25;

let cpuLevel = Number.isInteger(saved.get('cpuLevel', 1)) ? THREE.MathUtils.clamp(saved.get('cpuLevel', 1), 0, CPU_ADAPTIVE) : 1;
let cpuSkill = THREE.MathUtils.clamp(Number(saved.get('cpuSkill', 1)) || 0, 0, CPU_LEVELS.length - 1);
// what ADAPTIVE has learnt of the player: per Shot and per side (the placed Ball above or below them),
// [tries, points it won outright]
const CPU_SHOTS = ['plain', 'smash', 'place', 'ricochet'];
function freshBook() { return { shot: Object.fromEntries(CPU_SHOTS.map(k => [k, [0, 0]])), side: { up: [0, 0], down: [0, 0] } }; }
let cpuBook = (() => {
  const book = saved.get('cpuBook', null), fresh = freshBook();
  const ok = pair => Array.isArray(pair) && pair.length === 2 && pair.every(n => Number.isFinite(n) && n >= 0);
  if (!book || typeof book !== 'object') return fresh;
  for (const k of CPU_SHOTS) if (ok(book.shot?.[k])) fresh.shot[k] = book.shot[k];
  for (const k of ['up', 'down']) if (ok(book.side?.[k])) fresh.side[k] = book.side[k];
  return fresh;
})();

// the level's numbers now: ADAPTIVE blends the two fixed levels either side of its skill
function cpuStats() {
  if (cpuLevel < CPU_ADAPTIVE) return CPU_LEVELS[cpuLevel];
  const i = Math.min(CPU_LEVELS.length - 2, Math.floor(cpuSkill)), f = cpuSkill - i, a = CPU_LEVELS[i], b = CPU_LEVELS[i + 1];
  const out = {};
  for (const k in a) out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * f : a[k];
  out.name = CPU_LEVELS[Math.round(cpuSkill)].name;
  return out;
}
const cpuLabel = () => cpuLevel < CPU_ADAPTIVE ? CPU_LEVEL_NAMES[cpuLevel] : `ADAPTIVE (${cpuStats().name} ${cpuSkill.toFixed(1)})`;
function cycleCpuLevel() {
  cpuLevel = (cpuLevel + 1) % (CPU_ADAPTIVE + 1);
  saved.set('cpuLevel', cpuLevel);
  $('cpu-level').textContent = `cpu: ${CPU_LEVEL_NAMES[cpuLevel].toLowerCase()}`;
  notice(`CPU: ${CPU_LEVEL_NAMES[cpuLevel]}`);
}

// a z on the Court folded back between the Walls, as the Ball bounces
function foldZ(z) {
  const top = -HALF_H + R, span = 2 * (HALF_H - R);
  const u = (((z - top) % (2 * span)) + 2 * span) % (2 * span);
  return top + (u > span ? 2 * span - u : u);
}
const PADDLE_MAX_Z = HALF_H - PH;
const inReach = z => Math.abs(z) <= PADDLE_MAX_Z;
// up or down towards a spot, or still once within tight of it
const steer = (p, z, tight) => { const d = THREE.MathUtils.clamp(z, -PADDLE_MAX_Z, PADDLE_MAX_Z) - p.z; return Math.abs(d) > tight ? Math.sign(d) : 0; };
// the Ball's z when its centre reaches x, and how long until then, as this CPU reads it
function cpuRead(c, x) {
  const t = (x - ball.x) / ball.vx;
  const z = c.foresee ? foldZ(ball.z + ball.vz * Math.max(t, 0)) : ball.z;
  return { t, z: z + c.misread * THREE.MathUtils.clamp(t / 0.6, 0, 1) };
}
const opponentOf = p => paddles[p === paddles[0] ? 1 : 0];
// how much the learnt book favours a Shot or a side: its outright wins per try against the others' (1 = no lean)
const bookRate = ([tries, wins]) => (wins + 1) / (tries + 4);
function bookLean(rate, all) { const mean = all.reduce((a, b) => a + b, 0) / all.length; return THREE.MathUtils.clamp(rate / mean, 0.5, 2); }

function cpuThink(p) {
  const c = p.cpu, s = p.side;
  if (phase !== 'rally' || ball.vx * s <= 0) {
    if (c.plan !== 'roll' && phase === 'rally') cpuSent(p);   // the Ball turned back: it played its Shot
    if (c.plan !== 'roll' || c.recover === undefined) c.recover = random() < cpuStats().recover;
    c.plan = 'roll'; p.fire = false; p.hustle = c.hustle ?? 1;
    p.dir = c.recover && phase === 'rally' && p.twist === 'upright' ? steer(p, 0, 0.6) : 0;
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
    p.dir = steer(p, face.z - c.rel - c.drive * CPU_DRIVE, c.tight);
    return;
  }
  if (c.plan === 'ricochet') {
    // clear of the face where the Ball crosses its line and where it is touched, then its end into the Ball as it goes by
    const at = cpuRead(c, s * (PADDLE_X - CPU_RICOCHET_AT)), d = c.side;
    if (c.struck || at.t <= driveTime(d * (at.z - p.z) - RICOCHET_TOUCH)) { c.struck = true; p.dir = d; p.hustle = 1; return; }
    const line = d > 0 ? Math.min(at.z, face.z) : Math.max(at.z, face.z);
    p.dir = steer(p, line - d * (PH + R + CPU_RICOCHET_GAP), Math.min(c.tight, 0.1));
    return;
  }
  p.dir = steer(p, face.z - c.rel, c.tight);   // plain
}

// The Smash: lines the Ball up with its Backward half, Twists towards it as it nears, lets go just before they meet.
function cpuSmash(p, c, face) {
  p.dir = 0;
  if (p.twist === 'twist') { if (face.t <= CPU_SWING_LEAD) p.fire = false; return; }
  if (p.twist !== 'upright') return;
  p.fire = false;
  if (face.t <= CPU_SWING_LEAD) { c.plan = 'plain'; c.rel = 0; return; }   // too late to wind up: meet it plainly
  const spot = face.z - c.face * PH / 2;
  p.dir = steer(p, spot, Math.min(c.tight, 0.4));
  const rel = face.z - p.z;
  if (face.t <= CPU_TWIST_LEAD && !p.dir && rel * c.face > 0.15 && Math.abs(rel) < PH - 0.1) { p.fire = true; p.dir = c.face; }
}

// Once per approach, after the Ball turns towards it: how well it reads this Ball, and which Shot it plays.
function cpuPlan(p) {
  const c = p.cpu, s = p.side, L = cpuStats();
  c.tight = L.tight; c.hustle = L.hustle;
  c.react = L.react;
  c.foresee = random() < L.foresee;
  c.misread = (random() * 2 - 1) * L.misread;
  c.struck = false; c.drive = 0; c.rel = 0;
  const face = cpuRead(c, s * (FACE - R));
  const timeLeft = face.t - c.react;
  // the Shots' chances, leant by what it has learnt (ADAPTIVE only)
  const lean = k => cpuLevel === CPU_ADAPTIVE ? bookLean(bookRate(cpuBook.shot[k]), CPU_SHOTS.map(n => bookRate(cpuBook.shot[n]))) : 1;
  let chance = ballStaggers() ? { smash: L.counter } : { smash: L.smash * lean('smash'), place: L.place * lean('place'), ricochet: L.ricochet * lean('ricochet') };
  const total = Object.values(chance).reduce((a, b) => a + b, 0);
  if (total > 0.95) for (const k in chance) chance[k] *= 0.95 / total;
  let roll = random(), pick = 'plain';
  for (const k in chance) { if (roll < chance[k]) { pick = k; break; } roll -= chance[k]; }
  c.plan = 'plain';
  if (pick === 'smash') {
    const faces = [-1, 1].filter(f => inReach(face.z - f * PH / 2));
    if (faces.length && timeLeft > CPU_TWIST_LEAD) { c.plan = 'smash'; c.face = faces[Math.floor(random() * faces.length)]; }
  } else if (pick === 'place') {
    const shot = cpuPlaceShot(p, face, timeLeft, L);
    if (shot) { c.plan = 'place'; Object.assign(c, shot); }
  } else if (pick === 'ricochet') {
    // only from the side the Ball slides towards: one sliding away from the Paddle's end outruns its drive
    const at = cpuRead(c, s * (PADDLE_X - CPU_RICOCHET_AT)), slide = at.z - face.z;
    const sides = [-1, 1].filter(d => {
      const spot = (d > 0 ? Math.min(at.z, face.z) : Math.max(at.z, face.z)) - d * (PH + R + CPU_RICOCHET_GAP);
      return d * slide < 0.05 && inReach(spot) && Math.abs(spot - p.z) / PADDLE_SPEED < timeLeft - 0.1;
    });
    if (sides.length) { c.plan = 'ricochet'; c.side = sides[Math.floor(random() * sides.length)]; }
  }
  c.move = c.plan;
}

// English: every segment, with the Paddle still or driving up or down through the Ball. Each is scored by how
// far it would send the Ball from the player, for the time they have; it plays the best, or one of the better.
function cpuPlaceShot(p, face, timeLeft, L) {
  const opp = opponentOf(p), oz = opp.z, speed = rallySpeed, flight = 2 * (FACE - R) / speed;
  const sideLean = d => {   // ADAPTIVE: towards the side the player misses on more
    if (cpuLevel !== CPU_ADAPTIVE) return 0;
    const up = bookRate(cpuBook.side.up), down = bookRate(cpuBook.side.down);
    return (d < 0 ? up - down : down - up) * 0.6;
  };
  const options = [];
  for (let seg = 0; seg < 8; seg++) for (const drive of [-1, 0, 1]) {
    const rel = (seg + 0.5) / 8 * 2 * (PH + R) - (PH + R);
    const contact = face.z - rel, spot = contact - drive * CPU_DRIVE;
    if (!inReach(contact) || !inReach(spot)) continue;
    if (Math.abs(spot - p.z) / PADDLE_SPEED + (drive ? CPU_DRIVE_T : 0) > timeLeft - 0.05) continue;
    const onFace = THREE.MathUtils.clamp(RETURN_DY[seg] + drive * PADDLE_SPEED * ENGLISH, -ENGLISH_CLAMP, ENGLISH_CLAMP);
    const vz = speed * Math.tan(THREE.MathUtils.clamp(Math.atan2(onFace, speed), -RETURN_MAX_ANGLE, RETURN_MAX_ANGLE));
    const arrive = foldZ(face.z + vz * flight), away = arrive - oz;
    const run = Math.max(0, Math.abs(away) - PH * 0.8);
    const edge = seg === 0 || seg === 7 ? 0.1 : 0;   // the face's ends are the easiest to miss with
    options.push({ rel, drive, side: Math.sign(away) || 1, score: run / (PADDLE_SPEED * flight) + sideLean(Math.sign(away)) - edge });
  }
  if (!options.length) return null;
  options.sort((a, b) => b.score - a.score);
  return random() < L.aim ? options[0] : options[Math.floor(random() * Math.ceil(options.length / 2))];
}

// ---------- what ADAPTIVE learns ----------
// The Shot it just played, kept until the point ends.
function cpuSent(p) {
  const c = p.cpu;
  c.sent = { move: c.move ?? 'plain', side: c.plan === 'place' ? c.side : 0 };
  if (cpuLevel !== CPU_ADAPTIVE || players !== 1) return;
  cpuBook.shot[c.sent.move][0]++;
  if (c.sent.side) cpuBook.side[c.sent.side < 0 ? 'up' : 'down'][0]++;
}

// After every point of a one-player Match: ADAPTIVE moves its skill towards the player's, and counts a
// Shot the player could not return as one that works on them.
function cpuPointOver(loser, ace) {
  const cpu = paddles[1].cpu, sent = cpu.sent;
  cpu.sent = null;
  if (players !== 1 || cpuLevel !== CPU_ADAPTIVE) return;
  if (loser === 0 && !ace && sent) {
    cpuBook.shot[sent.move][1]++;
    if (sent.side) cpuBook.side[sent.side < 0 ? 'up' : 'down'][1]++;
  }
  const was = cpuStats().name;
  cpuSkill = THREE.MathUtils.clamp(cpuSkill + (loser === 1 ? 1 : -1) * CPU_SKILL_STEP * (ace ? 1.5 : 1), 0, CPU_LEVELS.length - 1);
  const now = cpuStats().name;
  if (now !== was) setTimeout(() => notice(`CPU ${loser === 1 ? 'STEPS UP' : 'EASES OFF'}: ${now}`), 450);
  saved.set('cpuSkill', cpuSkill);
  saved.set('cpuBook', cpuBook);
  showMode();
}
