'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

Object.assign(globalThis, require('../src/court.js'), require('../src/stroke.js'), require('../src/rally.js'),
  require('../src/paddle.js'), require('../src/adaptive.js'));
Object.assign(globalThis, require('../src/cpu.js'));

const DT = 1 / 120;

// Seeded random numbers in [0, 1), the same for the same seed (mulberry32).
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('the end of a Rally tells the level names before and after when the name changes, and nothing otherwise', () => {
  const learning = skill => newCpu({ adaptive: newAdaptive({ skill }), learns: true, random: seeded(1) });
  assert.deepEqual(learning(1.4).rallyOver(true, false), { was: 'CLUB', now: 'PRO' });
  assert.deepEqual(learning(1.6).rallyOver(false, false), { was: 'PRO', now: 'CLUB' });
  assert.equal(learning(1.1).rallyOver(true, false), null);
  assert.equal(newCpu({ level: 2, random: seeded(1) }).rallyOver(true, true), null);
});

// One approach told through the interface: the Ball comes at the right Paddle, `touches` are handed over, and the
// Ball goes back; then the Rally ends past the left Paddle.
function approach(cpu, touches) {
  const me = newPaddle(1), opponent = newPaddle(-1), rally = newRally();
  const ball = { x: 0, z: 0, vx: rally.speed, vz: 0 };
  const view = () => ({ ball, me, opponent, rally, inRally: true });
  cpu.think(view(), DT);
  for (const event of touches) cpu.touched({ paddle: me, ...event });
  ball.vx = -ball.vx;
  cpu.think(view(), DT);
  return cpu.rallyOver(false, false);
}
const tries = book => Object.values(book.shot).reduce((n, [t]) => n + t, 0);

test('a Side touch and then a face Return in one approach count one try, for the face Return', () => {
  const adaptive = newAdaptive({ skill: 1 });
  approach(newCpu({ adaptive, learns: true, random: seeded(2) }), [{ type: 'sideTouch', first: true }, { type: 'return', kind: 'smash' }]);
  assert.equal(tries(adaptive.book), 1);
  assert.deepEqual(adaptive.book.shot.smash, [1, 1]);
});

test('a CPU that does not learn leaves the Adaptive state it follows as it was', () => {
  const adaptive = newAdaptive({ skill: 1.4 }), before = adaptive.book;
  const cpu = newCpu({ adaptive, learns: false, random: seeded(3) });
  assert.equal(approach(cpu, [{ type: 'return', kind: 'smash' }]), null);
  assert.equal(cpu.rallyOver(true, true), null);
  assert.equal(adaptive.skill, 1.4);
  assert.deepEqual(adaptive.book, before);
});

// Plays one approach as the game does: the CPU's input steps its right Paddle, the Court steps the Ball against it,
// and its Paddle's Return and first Side touch are handed back. The left Paddle stands at `opponentZ` out of play.
// Stops once the Ball is back at the left Paddle's face, or has left. Returns the right Paddle's Court events, the
// Ball's z back at the left face (null if it never got there), and the Shot counted, if one was.
function playApproach(cpu, adaptive, { rally = newRally(), ball, opponentZ = 0 }) {
  const me = newPaddle(1), opponent = newPaddle(-1), court = newCourt(rally);
  while (Math.abs(opponent.z - opponentZ) > 0.05) opponent.step({ dir: Math.sign(opponentZ - opponent.z), fire: false, hustle: 0.05 }, DT);
  const before = adaptive.book, events = [];
  let backAt = null;
  for (let t = 0; t < 6; t += DT) {
    me.step(cpu.think({ ball, me, opponent, rally, inRally: true }, DT), DT);
    const stepEvents = court.step(ball, [me], DT);
    for (const e of stepEvents) {
      if (e.paddle !== me) continue;
      events.push(e);
      if (e.type === 'return' || (e.type === 'sideTouch' && e.first)) cpu.touched(e);
    }
    if (stepEvents.some(e => e.type === 'left')) break;
    if (ball.vx < 0 && ball.x <= -(FACE - R)) { backAt = ball.z; break; }
  }
  const after = adaptive.book;
  const shot = Object.keys(after.shot).find(k => after.shot[k][0] > before.shot[k][0]) ?? null;
  return { events, backAt, shot, opponent };
}

// A learning CHAMPION-level CPU and its Adaptive state, with a `book` to start from.
function champion(seed, book = null) {
  const adaptive = newAdaptive({ skill: 3, book });
  return { adaptive, cpu: newCpu({ adaptive, learns: true, random: seeded(seed) }) };
}

test('a Placed shot sends the Ball further from the opponent than a Plain Return off the face\'s centre would', () => {
  let placed = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { adaptive, cpu } = champion(seed);
    const rally = newRally(), opponentZ = (seed % 5 - 2) * 2;
    const ball = { x: -4, z: opponentZ, vx: rally.speed, vz: 0 };
    const { events, backAt, shot } = playApproach(cpu, adaptive, { rally, ball, opponentZ });
    if (shot !== 'place') continue;
    placed++;
    const ret = events.find(e => e.type === 'return');
    assert.equal(ret.kind, 'plain');
    const flight = (ret.x + FACE - R) / rally.speed;
    const plain = cpuFoldZ(ret.z + returnVz(rally.speed, englishOnFace(4, 0)) * flight);
    assert.ok(Math.abs(backAt - opponentZ) > Math.abs(plain - opponentZ), `seed ${seed}: ${backAt} vs ${plain}`);
  }
  assert.ok(placed >= 5, `only ${placed} Placed shots`);
});

// A Rally just Smashed past two full Speed steps by the left player: the Ball as it flies now Staggers a Plain Return.
function staggeringRally() {
  const rally = newRally();
  rally.setSteps(3);
  rally.faceReturn({ player: 0, at: -0.5, swinging: true, face: -1, wound: 1 });
  assert.ok(rally.staggers);
  return rally;
}

// The kinds of face Return the right Paddle met a staggering Ball with, from `x`, over 30 seeds, at `level`.
function metStaggering(level, x) {
  const kinds = [];
  for (let seed = 1; seed <= 30; seed++) {
    const adaptive = newAdaptive({ skill: level }), cpu = newCpu({ adaptive, learns: true, random: seeded(seed) });
    const rally = staggeringRally(), ball = { x, z: (seed % 7 - 3) * 1.5, vx: rally.speed, vz: 0 };
    const { events, shot } = playApproach(cpu, adaptive, { rally, ball });
    const ret = events.find(e => e.type === 'return');
    if (ret) kinds.push({ kind: ret.kind, shot });
  }
  return kinds;
}

test('against a Ball that would Stagger it, a CPU sure to counter Smashes it back, and no CPU plans a Block', () => {
  const champion = metStaggering(3, -8);
  assert.ok(champion.filter(k => k.kind === 'smash').length >= 25, JSON.stringify(champion));
  for (const level of [0, 1, 2, 3]) assert.ok(metStaggering(level, -8).every(k => k.kind !== 'block'));
});

test('it counts the Shot it played as it met the Ball: a Smash wound up too late is a Plain Return', () => {
  const met = [4, 5, 6].flatMap(x => metStaggering(3, x));
  assert.ok(met.filter(k => k.kind === 'plain').length >= 10);
  for (const { kind, shot } of met) assert.equal(shot, kind);
});

// Approaches by a CHAMPION-level CPU whose book says Ricochets work, at Balls sliding across the Court.
function ricochetTries() {
  const book = { shot: { ricochet: [20, 20] } };
  const tried = [];
  for (let seed = 1; seed <= 60; seed++) {
    const { adaptive, cpu } = champion(seed, book), rally = newRally();
    const ball = { x: -10, z: (seed % 9 - 4) * 1.5, vx: rally.speed, vz: (seed % 2 ? 1 : -1) * 2.5 };
    tried.push(playApproach(cpu, adaptive, { rally, ball }));
  }
  return tried;
}

test('a Ricochet touches the Ball with the Paddle\'s end, not its face, and counts as a Ricochet', () => {
  const ricochets = ricochetTries().filter(a => a.events.some(e => e.type === 'sideTouch'));
  assert.ok(ricochets.length >= 12, `only ${ricochets.length} Side touches`);
  for (const { events, shot } of ricochets) {
    assert.equal(shot, 'ricochet');
    assert.ok(!events.some(e => e.type === 'return'));
  }
});

test('a Block counts as a Plain Return, whatever Shot it planned', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const adaptive = newAdaptive({ skill: 3 });
    approach(newCpu({ adaptive, learns: true, random: seeded(seed) }), [{ type: 'return', kind: 'block' }]);
    assert.deepEqual(adaptive.book.shot.plain, [1, 1], `seed ${seed}`);
  }
});
