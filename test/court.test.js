'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

Object.assign(globalThis, require('../src/court.js'), require('../src/stroke.js'), require('../src/rally.js'),
  require('../src/paddle.js'));

const DT = 1 / 120, LEFT = -1, RIGHT = 1;

// A Court for a fresh Rally, with both Paddles at the middle of their ends.
function setUp(options) {
  const rally = newRally(), court = newCourt(rally, options);
  return { rally, court, paddles: [newPaddle(LEFT), newPaddle(RIGHT)] };
}

// Steps `court` until `until` says stop or `seconds` run out; returns every event, in order.
function run(court, ball, paddles, seconds, until = () => false) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9 && !until(events); t += DT) events.push(...court.step(ball, paddles, DT));
  return events;
}

test('a Ball past the edge of the Court is reported as left on that side, and nothing else', () => {
  const { court, paddles } = setUp();
  const ball = { x: 10, z: 8, vx: 20, vz: 0 };
  const events = run(court, ball, paddles, 1, evs => evs.length > 0);
  assert.deepEqual(events, [{ type: 'left', side: RIGHT }]);
  assert.ok(ball.x > EDGE_X);
});

// Winds `paddle` up `wound` Twist steps with its face turned down, lets go, and steps `swingSteps` into the Swing.
function swingDown(paddle, wound, swingSteps) {
  paddle.step({ dir: 0, fire: false }, DT);
  paddle.step({ dir: 1, fire: true }, DT);
  while (paddle.stroke.amount < wound) paddle.step({ dir: 1, fire: true }, DT);
  for (let i = 0; i < swingSteps; i++) paddle.step({ dir: 0, fire: false }, DT);
}

// A Ball 0.1 in front of `paddle`'s face, `along` it (positive is down the Court), flying straight at it.
function ballAtFace(paddle, along, speed = 30) {
  const [x, z] = paddle.fromLocal(-paddle.side * (PW / 2 + R + 0.1), along);
  return { x, z, vx: paddle.side * speed, vz: 0 };
}

for (const side of [LEFT, RIGHT]) {
  test(`in a Swing the ${side < 0 ? 'left' : 'right'} Paddle Smashes off its Backward half and Blocks off its Forward half, square to its face`, () => {
    for (const [along, kind] of [[1.2, 'smash'], [-1.2, 'block']]) {
      const { court, paddles } = setUp();
      const paddle = paddles[side < 0 ? 0 : 1];
      swingDown(paddle, 3, 2);
      paddle.hold();
      assert.ok(paddle.stroke.swinging && paddle.rot() !== 0);
      const ball = ballAtFace(paddle, along);
      const events = court.step(ball, paddles, DT);
      assert.equal(events.length, 1);
      assert.equal(events[0].type, 'return');
      assert.equal(events[0].paddle, paddle);
      assert.equal(events[0].kind, kind);
      assert.equal(Math.sign(ball.vx), -side);
      const rot = paddle.rot(), alongFace = ball.vx * Math.sin(rot) + ball.vz * Math.cos(rot);
      assert.ok(Math.abs(alongFace) < 1e-9, `the Ball leaves ${alongFace} along the face`);
    }
  });
}

// Where a point `lx` across and `lz` along a Paddle at `z` turned `rot` is on the Court.
function onCourt(side, z, rot, lx, lz) {
  return [side * PADDLE_X + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
}

test('a face swung onto a near-still Ball is a Return', () => {
  for (const side of [LEFT, RIGHT]) {
    const { court, paddles } = setUp();
    const paddle = paddles[side < 0 ? 0 : 1];
    swingDown(paddle, 3, 2);
    assert.ok(paddle.rot() !== paddle.prevRot);
    const faceX = -side * (PW / 2 + R), along = 1.2;
    const [x0, z0] = onCourt(side, paddle.prevZ, paddle.prevRot, faceX, along);
    const [x1, z1] = onCourt(side, paddle.z, paddle.rot(), faceX, along);
    const ball = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, vx: side * 0.5, vz: 0 };
    const events = court.step(ball, paddles, DT);
    assert.deepEqual(events.map(e => [e.type, e.kind]), [['return', 'smash']]);
    assert.equal(Math.sign(ball.vx), -side);
  }
});

// Steps `paddle` driven `dir` and the Court after it, as the game does, for `seconds`; calls `each` after every
// step with that step's events.
function drive(court, ball, paddles, paddle, dir, seconds, each = () => {}) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    paddle.step({ dir, fire: false }, DT);
    const step = court.step(ball, paddles, DT);
    events.push(...step);
    each(step);
  }
  return events;
}

test('a Ball pushed along by a Paddle\'s end is one Side touch however many steps it stays against it', () => {
  for (const side of [LEFT, RIGHT]) {
    const { rally, court, paddles } = setUp();
    const paddle = paddles[side < 0 ? 0 : 1];
    const ball = { x: side * PADDLE_X, z: -3, vx: 0, vz: 0 };
    const touches = drive(court, ball, paddles, paddle, -1, 1).filter(e => e.type === 'sideTouch');
    assert.ok(touches.length > 1, `${touches.length} steps against the Paddle`);
    assert.equal(touches.filter(e => e.first).length, 1);
    assert.ok(touches.every(e => e.paddle === paddle));
    assert.deepEqual(rally.returns, side < 0 ? [1, 0] : [0, 1]);
  }
});

test('a Ball pinned between a Paddle\'s end and a Wall never stalls and never passes through the Wall', () => {
  for (const side of [LEFT, RIGHT]) {
    const { court, paddles } = setUp();
    const paddle = paddles[side < 0 ? 0 : 1];
    const ball = { x: side * PADDLE_X, z: -HALF_H + R + 0.05, vx: 0, vz: 0 };
    let touched = false;
    drive(court, ball, paddles, paddle, -1, 1.5, events => {
      assert.ok(Math.abs(ball.z) <= HALF_H - R + 1e-9, `the Ball at ${ball.z} is through the Wall`);
      if (events.some(e => e.type === 'sideTouch')) touched = true;
      if (touched) assert.ok(Math.abs(ball.vx) > 1, `the Ball stalls across the Court at ${ball.vx}`);
    });
    assert.ok(touched);
    assert.ok(Math.abs(ball.x) < PADDLE_X - PW / 2 - R, 'the Ball gets away from the Paddle, towards the Net');
  }
});

test('a Paddle out of play for a step forgets its touch, so its next touch counts again', () => {
  const { rally, court, paddles } = setUp();
  const paddle = paddles[1];
  const ball = { x: PADDLE_X, z: -3, vx: 0, vz: 0 };
  // Steps the Paddle up and the Court with `inPlay`; returns the step's Side touches.
  const touchesOf = inPlay => {
    paddle.step({ dir: -1, fire: false }, DT);
    return court.step(ball, inPlay, DT).filter(e => e.type === 'sideTouch');
  };
  while (!touchesOf(paddles).length) assert.ok(ball.z > -HALF_H);
  assert.equal(rally.returns[1], 1);
  touchesOf([paddles[0]]);
  const back = touchesOf(paddles);
  assert.equal(back.length, 1);
  assert.equal(back[0].first, true);
  assert.equal(rally.returns[1], 2);
});

test('with end Walls the Ball bounces back at the Rally\'s speed instead of leaving the Court', () => {
  const { rally, court, paddles } = setUp({ endWalls: true });
  const ball = { x: 10, z: 8, vx: 20, vz: 0 };
  const events = run(court, ball, paddles, 1, evs => evs.length > 0);
  assert.deepEqual(events.map(e => [e.type, e.side]), [['endWall', RIGHT]]);
  assert.equal(ball.vx, -rally.speed);
  assert.ok(ball.x <= HALF_W - R);
});

test('a Plain Return of a fast Smash Staggers the Paddle that made it, which the step reports after the Return', () => {
  for (const side of [LEFT, RIGHT]) {
    const { rally, court, paddles } = setUp();
    const paddle = paddles[side < 0 ? 0 : 1];
    rally.setSteps(2);
    rally.faceReturn({ player: side < 0 ? 1 : 0, at: 0.5, swinging: true, face: 1, wound: 2 });
    assert.ok(rally.staggers);
    const events = court.step(ballAtFace(paddle, 0), paddles, DT);
    assert.deepEqual(events.map(e => [e.type, e.kind, e.paddle === paddle]), [['return', 'plain', true], ['stagger', undefined, true]]);
    assert.ok(paddle.stroke.staggered);
  }
});
