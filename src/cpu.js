'use strict';

const CPU_LEVELS = [
  { name: 'ROOKIE', hustle: 0.55, react: 0.3, misread: 1.6, foresee: 0, tight: 0.6, smash: 0.12, place: 0, ricochet: 0, counter: 0.2, aim: 0, recover: 0 },
  { name: 'CLUB', hustle: 0.8, react: 0.2, misread: 0.9, foresee: 0.6, tight: 0.35, smash: 0.25, place: 0.25, ricochet: 0.05, counter: 0.5, aim: 0.3, recover: 0.3 },
  { name: 'PRO', hustle: 0.95, react: 0.14, misread: 0.45, foresee: 1, tight: 0.2, smash: 0.3, place: 0.45, ricochet: 0.12, counter: 0.8, aim: 0.7, recover: 0.8 },
  { name: 'CHAMPION', hustle: 1, react: 0.09, misread: 0.15, foresee: 1, tight: 0.15, smash: 0.32, place: 0.48, ricochet: 0.15, counter: 1, aim: 1, recover: 1 },
];
const CPU_ADAPTIVE = CPU_LEVELS.length;
const CPU_LEVEL_NAMES = [...CPU_LEVELS.map(l => l.name), 'ADAPTIVE'];
const CPU_TWIST_LEAD = 0.24, CPU_SWING_LEAD = 0.03;
const CPU_DRIVE_T = 0.18;
const CPU_RICOCHET_GAP = 0.5, CPU_RICOCHET_AT = 0.45;
const CPU_RICOCHET_TOUCH = PH - PW / 2 + Math.sqrt((R + PW / 2) ** 2 - CPU_RICOCHET_AT ** 2);
const cpuClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// How far a Paddle driven flat out gets in t seconds, or how long it takes to cover d, in steps of dt (paddle.js).
const cpuDriveDistance = (t, dt) => paddleDrive(t, Infinity, dt).z;
const cpuDriveTime = (d, dt) => paddleDrive(Infinity, d, dt).t;

// The name of the fixed level nearest an Adaptive skill.
const cpuSkillName = skill => CPU_LEVELS[Math.round(skill)].name;

// The CPU level numbers at an Adaptive skill: a blend of the two fixed levels either side of it. Each level is at
// least as good as the one before at every number: react (seconds before it moves for a Ball), misread (how far
// off its read of the Ball's arrival can be, early on), foresee (the chance it reads the Wall bounces ahead),
// hustle (its share of top speed moving to its spot; a drive into the Ball is always flat out), tight (how close
// to its spot it settles), smash, place and ricochet (each Shot's chance, else a Plain Return, together at most
// 0.95), counter (the chance it Smashes a Ball that would Stagger it), aim (the chance a Placed shot goes to the
// spot hardest to reach) and recover (the chance it heads back to the middle between Returns).
function cpuBlend(skill) {
  const i = Math.min(CPU_LEVELS.length - 2, Math.floor(skill)), f = skill - i, a = CPU_LEVELS[i], b = CPU_LEVELS[i + 1];
  const out = {};
  for (const k in a) out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * f : a[k];
  out.name = cpuSkillName(skill);
  return out;
}

// a z on the Court folded back between the Walls, as the Ball bounces
function cpuFoldZ(z) {
  const top = -HALF_H + R, span = 2 * (HALF_H - R);
  const u = (((z - top) % (2 * span)) + 2 * span) % (2 * span);
  return top + (u > span ? 2 * span - u : u);
}
const cpuInReach = z => Math.abs(z) <= PADDLE_MAX_Z;
// up or down for Paddle p towards a spot, or still once within tight of it
const cpuSteer = (p, z, tight) => { const d = cpuClamp(z, -PADDLE_MAX_Z, PADDLE_MAX_Z) - p.z; return Math.abs(d) > tight ? Math.sign(d) : 0; };
// the Ball's z when its centre reaches x, and how long until then, as a CPU reading it with c's foresee and misread
function cpuRead(c, ball, x) {
  const t = (x - ball.x) / ball.vx;
  const z = c.foresee ? cpuFoldZ(ball.z + ball.vz * Math.max(t, 0)) : ball.z;
  return { t, z: z + c.misread * cpuClamp(t / 0.6, 0, 1) };
}
// The side of the opponent's Paddle a Ball moving as given reaches its face on: -1 above it, 1 below
function cpuSideOf(opponent, z, vz, speedX) {
  const flight = 2 * (FACE - R) / speedX;
  return Math.sign(cpuFoldZ(z + vz * flight) - opponent.z) || 1;
}

// A CPU opponent for one side: a fixed `level`'s index, or the `adaptive` state whose skill and book it follows;
// `learns` if its touches and Rally ends feed that state; `random` the numbers it draws. Each step it is shown the
// Court and returns its input; it is handed its own Paddle's Court touches as they happen.
function newCpu({ level = null, adaptive = null, learns = false, random }) {
  const c = { plan: 'roll', react: 0 };
  const input = { dir: 0, fire: false, hustle: 1 };
  let touch = null;
  const stats = () => adaptive ? cpuBlend(adaptive.skill) : CPU_LEVELS[level];

  // Steers and holds Fire for the Shot it planned, and once the Ball turns back, learns from the Shot it played.
  // A Placed shot drives through the Ball from CPU_DRIVE_T before they meet, so its English is at full speed. A
  // Ricochet lets the Ball pass at least CPU_RICOCHET_GAP beside the face's end, then drives the end into it
  // CPU_RICOCHET_AT in front of the Paddle's centre, unless the Ball is already past the centre, where the touch
  // would knock it back towards its own end.
  function cpuDecide(view, dt) {
    const { ball, me, inRally } = view, s = me.side;
    if (!inRally || ball.vx * s <= 0) {
      if (c.plan !== 'roll' && inRally) cpuCommit(view);
      if (c.plan !== 'roll' || c.recover === undefined) c.recover = random() < stats().recover;
      c.plan = 'roll'; input.fire = false; input.hustle = c.hustle ?? 1;
      input.dir = c.recover && inRally && me.stroke.upright ? cpuSteer(me, 0, 0.6) : 0;
      return;
    }
    if (c.plan === 'roll') cpuPlan(view, dt);
    input.hustle = c.hustle;
    if (c.react > 0) { c.react -= dt; input.dir = 0; return; }
    if (me.stroke.staggered) { input.dir = 0; input.fire = false; return; }
    const face = cpuRead(c, ball, s * (FACE - R));
    if (c.plan === 'smash') return cpuSmash(me, face);
    input.fire = false;
    if (!me.stroke.upright) { input.dir = 0; return; }
    if (c.plan === 'place') {
      if (c.drive && face.t <= CPU_DRIVE_T) { input.dir = c.drive; input.hustle = 1; return; }
      input.dir = cpuSteer(me, face.z - c.rel - c.drive * cpuDriveDistance(CPU_DRIVE_T, dt), c.tight);
      return;
    }
    if (c.plan === 'ricochet') {
      if (s * ball.x >= PADDLE_X) { input.dir = 0; return; }
      const at = cpuRead(c, ball, s * (PADDLE_X - CPU_RICOCHET_AT)), d = c.drive;
      if (c.struck || at.t <= cpuDriveTime(d * (at.z - me.z) - CPU_RICOCHET_TOUCH, dt)) { c.struck = true; input.dir = d; input.hustle = 1; return; }
      const line = d > 0 ? Math.min(at.z, face.z) : Math.max(at.z, face.z);
      input.dir = cpuSteer(me, line - d * (PH + R + CPU_RICOCHET_GAP), Math.min(c.tight, 0.1));
      return;
    }
    input.dir = cpuSteer(me, face.z - c.rel, c.tight);
  }

  // The Smash: lines the Ball up with its Backward half, Twists towards it as it nears, lets go just before they
  // meet. Too late to wind up, it meets the Ball with a Plain Return.
  function cpuSmash(me, face) {
    input.dir = 0;
    if (me.stroke.twisting) { if (face.t <= CPU_SWING_LEAD) input.fire = false; return; }
    if (!me.stroke.upright) return;
    input.fire = false;
    if (face.t <= CPU_SWING_LEAD) { c.plan = 'plain'; c.rel = 0; return; }
    const spot = face.z - c.twistTo * PH / 2;
    input.dir = cpuSteer(me, spot, Math.min(c.tight, 0.4));
    const rel = face.z - me.z;
    if (face.t <= CPU_TWIST_LEAD && !input.dir && rel * c.twistTo > 0.15 && Math.abs(rel) < PH - 0.1) { input.fire = true; input.dir = c.twistTo; }
  }

  // Once per approach, after the Ball turns towards it: how well it reads this Ball, and which Shot it plans.
  // c.drive is the way it drives the Paddle into the Ball (a Placed shot's English, a Ricochet's end), 0 for none.
  // An Adaptive CPU leans the chances by what it has learnt. A Ricochet comes only from the side the Ball slides
  // towards: one sliding away from the Paddle's end outruns its drive.
  function cpuPlan(view, dt) {
    const { ball, me, rally } = view, s = me.side, L = stats();
    c.tight = L.tight; c.hustle = L.hustle;
    c.react = L.react;
    c.foresee = random() < L.foresee;
    c.misread = (random() * 2 - 1) * L.misread;
    c.struck = false; c.drive = 0; c.rel = 0;
    touch = null;
    const face = cpuRead(c, ball, s * (FACE - R));
    const timeLeft = face.t - c.react;
    const lean = k => adaptive ? adaptive.shotLean(k) : 1;
    const chance = rally.staggers ? { smash: L.counter } : { smash: L.smash * lean('smash'), place: L.place * lean('place'), ricochet: L.ricochet * lean('ricochet') };
    const total = Object.values(chance).reduce((a, b) => a + b, 0);
    if (total > 0.95) for (const k in chance) chance[k] *= 0.95 / total;
    let roll = random(), pick = 'plain';
    for (const k in chance) { if (roll < chance[k]) { pick = k; break; } roll -= chance[k]; }
    c.plan = 'plain';
    if (pick === 'smash') {
      const faces = [-1, 1].filter(f => cpuInReach(face.z - f * PH / 2));
      if (faces.length && timeLeft > CPU_TWIST_LEAD) { c.plan = 'smash'; c.twistTo = faces[Math.floor(random() * faces.length)]; }
    } else if (pick === 'place') {
      const shot = cpuPlaceShot(view, face, timeLeft, L, dt);
      if (shot) { c.plan = 'place'; c.rel = shot.rel; c.drive = shot.drive; }
    } else if (pick === 'ricochet') {
      const at = cpuRead(c, ball, s * (PADDLE_X - CPU_RICOCHET_AT)), slide = at.z - face.z;
      const ends = [-1, 1].filter(d => {
        const spot = (d > 0 ? Math.min(at.z, face.z) : Math.max(at.z, face.z)) - d * (PH + R + CPU_RICOCHET_GAP);
        return d * slide < 0.05 && cpuInReach(spot) && Math.abs(spot - me.z) / PADDLE_SPEED < timeLeft - 0.1;
      });
      if (ends.length) { c.plan = 'ricochet'; c.drive = ends[Math.floor(random() * ends.length)]; }
    }
  }

  // English: every segment, with the Paddle still or driving up or down through the Ball. Each is scored by how
  // far it would send the Ball from the player, for the time they have, towards the side they Miss on more, and a
  // little less for the face's end segments, the easiest to miss with; it plays the best, or one of the better.
  function cpuPlaceShot({ me, opponent, rally }, face, timeLeft, L, dt) {
    const oz = opponent.z, speed = rally.speed, flight = 2 * (FACE - R) / speed, drive = cpuDriveDistance(CPU_DRIVE_T, dt);
    const sideLean = d => adaptive ? adaptive.sideLean(d) : 0;
    const options = [];
    for (let seg = 0; seg < 8; seg++) for (const way of [-1, 0, 1]) {
      const rel = (seg + 0.5) / 8 * 2 * (PH + R) - (PH + R);
      const contact = face.z - rel, spot = contact - way * drive;
      if (!cpuInReach(contact) || !cpuInReach(spot)) continue;
      if (Math.abs(spot - me.z) / PADDLE_SPEED + (way ? CPU_DRIVE_T : 0) > timeLeft - 0.05) continue;
      const vz = returnVz(speed, englishOnFace(seg, way * PADDLE_SPEED));
      const away = cpuFoldZ(face.z + vz * flight) - oz;
      const run = Math.max(0, Math.abs(away) - PH * 0.8);
      const edge = seg === 0 || seg === 7 ? 0.1 : 0;
      options.push({ rel, drive: way, score: run / (PADDLE_SPEED * flight) + sideLean(Math.sign(away) || 1) - edge });
    }
    if (!options.length) return null;
    options.sort((a, b) => b.score - a.score);
    return random() < L.aim ? options[0] : options[Math.floor(random() * Math.ceil(options.length / 2))];
  }

  // The Shot it just played, as it met the Ball (not as planned), and the side of its opponent the Ball is going
  // to, counted once the Ball turns back: a Block, or a Smash wound up too late, is a Plain Return. With no touch,
  // something else turned the Ball (a Playground end Wall).
  function cpuCommit({ ball, opponent }) {
    if (!touch || !adaptive || !learns) return;
    const shot = touch === 'side' ? 'ricochet' : touch === 'smash' ? 'smash' : touch === 'plain' && c.plan === 'place' ? 'place' : 'plain';
    adaptive.sent(shot, cpuSideOf(opponent, ball.z, ball.vz, Math.abs(ball.vx)));
  }

  return {
    // The level it plays at now, and its Adaptive skill (null at a fixed level).
    get name() { return stats().name; },
    get skill() { return adaptive ? adaptive.skill : null; },

    // One step of `dt`, shown `view`: { ball, me, opponent, rally, inRally }, the Ball and both Paddles as they
    // are, the Rally, and whether a Rally is being played. Nothing in it is written. Returns its input for its
    // Paddle's step: { dir, fire, hustle }. Fire stays held across steps until it lets go.
    think(view, dt) {
      cpuDecide(view, dt);
      return { dir: input.dir, fire: input.fire, hustle: input.hustle };
    },

    // A Court event of its own Paddle: a `return`, or the first `sideTouch`. The approach's last touch is the
    // Shot it counts.
    touched(event) {
      touch = event.type === 'sideTouch' ? 'side' : event.kind;
    },

    // A Rally of a Match ended: `lost` if past its Paddle, `ace` if by an Ace. A learning Adaptive CPU steps up or
    // eases off; returns the level names before and after if the name changed, else null.
    rallyOver(lost, ace) {
      if (!adaptive || !learns) return null;
      const was = stats().name;
      adaptive.rallyEnded(lost, ace);
      const now = stats().name;
      return now === was ? null : { was, now };
    },
  };
}

if (typeof module !== 'undefined') module.exports = { newCpu, cpuFoldZ, cpuSkillName, CPU_LEVELS, CPU_ADAPTIVE, CPU_LEVEL_NAMES };
