'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

Object.assign(globalThis, require('../src/court.js'), require('../src/stroke.js'));
const { newPaddle, paddleDrive } = require('../src/paddle.js');

const DT = 1 / 120, DOWN = 1, UP = -1;

// Steps `paddle` for `seconds` with the input held as given; returns every step's outcome.
function hold(paddle, input, seconds) {
  const outcomes = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) outcomes.push(paddle.step({ dir: 0, fire: false, ...input }, DT));
  return outcomes;
}

test('on the keys a Paddle speeds up to its top speed of 15 and no further', () => {
  const paddle = newPaddle(-1);
  hold(paddle, { dir: DOWN }, 0.02);
  assert.ok(paddle.vz > 0 && paddle.vz < 15);
  hold(paddle, { dir: DOWN }, 0.2);
  assert.equal(paddle.vz, 15);
});

test('a Paddle stops at the end of the Court, 7.5 from the middle', () => {
  const paddle = newPaddle(1);
  hold(paddle, { dir: DOWN }, 2);
  assert.equal(paddle.z, 7.5);
  assert.equal(paddle.vz, 0);
  hold(paddle, { dir: UP }, 2);
  assert.equal(paddle.z, -7.5);
});

test('reversing on the keys starts again from a standstill', () => {
  const paddle = newPaddle(-1);
  hold(paddle, { dir: DOWN }, 0.2);
  hold(paddle, { dir: UP }, DT);
  assert.ok(paddle.vz < 0 && paddle.vz > -2, `vz ${paddle.vz}`);
});

test('letting go of the keys stops a Paddle at once', () => {
  const paddle = newPaddle(-1);
  hold(paddle, { dir: DOWN }, 0.2);
  const z = paddle.z;
  hold(paddle, {}, DT);
  assert.equal(paddle.vz, 0);
  assert.equal(paddle.z, z);
});

test('hustle caps the top speed at its share', () => {
  const paddle = newPaddle(1);
  hold(paddle, { dir: UP, hustle: 0.5 }, 0.3);
  assert.equal(paddle.vz, -7.5);
});

test('a mouse aim takes a Paddle straight to its spot in one step, with no top speed', () => {
  const paddle = newPaddle(-1);
  paddle.step({ dir: 0, fire: false, aim: 5 }, DT);
  assert.equal(paddle.z, 5);
  assert.equal(paddle.vz, 600);
});

test('a Paddle stands still through a Twist and its Swing, and the step it comes upright', () => {
  const paddle = newPaddle(-1);
  hold(paddle, {}, DT);
  hold(paddle, { fire: true, dir: DOWN }, 0.3);
  assert.ok(paddle.stroke.twisting);
  assert.equal(paddle.z, 0);
  assert.equal(paddle.vz, 0);
  let steps = 0;
  while (!paddle.stroke.upright) { hold(paddle, { dir: DOWN }, DT); steps++; }
  assert.ok(steps > 1);
  assert.equal(paddle.z, 0);
  assert.equal(paddle.vz, 0);
  hold(paddle, { dir: DOWN }, DT);
  assert.ok(paddle.z > 0);
});

test('a mouse aim waits while the Paddle is in a Stroke', () => {
  const paddle = newPaddle(-1);
  hold(paddle, {}, DT);
  hold(paddle, { fire: true, dir: UP, aim: 3 }, 0.1);
  assert.equal(paddle.z, 0);
  assert.equal(paddle.vz, 0);
});

test('a Stagger stops a moving Paddle at once and holds it still until it ends', () => {
  const paddle = newPaddle(1);
  hold(paddle, { dir: DOWN }, 0.2);
  const z = paddle.z;
  paddle.stagger(0.5);
  assert.equal(paddle.vz, 0);
  assert.ok(paddle.stroke.staggered);
  while (paddle.stroke.staggered) hold(paddle, { dir: DOWN }, DT);
  assert.equal(paddle.z, z);
  hold(paddle, { dir: DOWN }, DT);
  assert.ok(paddle.z > z);
});

// A Paddle wound up 3 steps towards `face`, Fire still held.
function wound(side, face) {
  const paddle = newPaddle(side);
  hold(paddle, {}, DT);
  hold(paddle, { fire: true, dir: face }, 0.5);
  return paddle;
}

test('upright a Paddle is not turned; wound up 3 steps it turns 0.553 rad, by its side and face', () => {
  assert.equal(newPaddle(-1).rot(), 0);
  assert.ok(Math.abs(wound(-1, DOWN).rot() - -0.5529) < 1e-4);
  assert.ok(Math.abs(wound(-1, UP).rot() - 0.5529) < 1e-4);
  assert.ok(Math.abs(wound(1, DOWN).rot() - 0.5529) < 1e-4);
});

test("a point goes into a turned Paddle's own frame and back unchanged", () => {
  const paddle = wound(1, UP);
  assert.deepEqual(paddle.toLocal(14, 0).map(v => Math.abs(v)), [0, 0]);
  const [x, z] = paddle.fromLocal(-0.8, 1.5);
  const [lx, lz] = paddle.toLocal(x, z);
  assert.ok(Math.abs(lx - -0.8) < 1e-12 && Math.abs(lz - 1.5) < 1e-12);
});

test('each step first keeps where the Paddle was and how it was turned', () => {
  const paddle = newPaddle(-1);
  hold(paddle, { dir: DOWN }, 0.1);
  const z = paddle.z;
  hold(paddle, { dir: DOWN }, DT);
  assert.equal(paddle.prevZ, z);
  assert.ok(paddle.z > z);
  hold(paddle, { fire: true, dir: DOWN }, 0.3);
  hold(paddle, {}, DT);
  const rot = paddle.rot();
  hold(paddle, {}, DT);
  assert.equal(paddle.prevRot, rot);
  assert.notEqual(paddle.rot(), rot);
});

test('hold keeps where the Paddle is now as where it was, for a step it is not stepped', () => {
  const paddle = newPaddle(1);
  hold(paddle, { dir: UP }, 0.2);
  paddle.hold();
  assert.equal(paddle.prevZ, paddle.z);
  assert.equal(paddle.prevRot, paddle.rot());
});

// A Paddle moved off the middle, then wound up and still holding Fire.
function busy(side) {
  const paddle = newPaddle(side);
  hold(paddle, { dir: DOWN }, 0.3);
  hold(paddle, {}, DT);
  hold(paddle, { fire: true, dir: UP }, 0.2);
  return paddle;
}

test('reset puts a Paddle back in the middle, upright and still, waiting for a fresh press of Fire', () => {
  const paddle = busy(-1);
  paddle.reset();
  assert.deepEqual([paddle.z, paddle.vz, paddle.prevZ, paddle.prevRot, paddle.rot()], [0, 0, 0, 0, 0]);
  assert.ok(paddle.stroke.upright);
  hold(paddle, { fire: true, dir: UP }, 0.1);
  assert.ok(paddle.stroke.upright);
});

test('release leaves a Paddle where it is, stopped, upright and waiting for a fresh press of Fire', () => {
  const paddle = busy(1);
  const z = paddle.z;
  assert.ok(z > 1);
  paddle.release();
  assert.deepEqual([paddle.z, paddle.vz, paddle.prevZ, paddle.prevRot, paddle.rot()], [z, 0, z, 0, 0]);
  hold(paddle, { fire: true, dir: UP }, 0.1);
  assert.ok(paddle.stroke.upright);
});

test("paddleDrive forecasts where a Paddle driven flat out from a standstill gets to, and when", () => {
  const paddle = newPaddle(-1);
  hold(paddle, { dir: DOWN }, 0.3);
  assert.ok(Math.abs(paddleDrive(0.3, Infinity, DT).z - paddle.z) < 1e-9);
  const driven = newPaddle(1);
  let t = 0;
  while (driven.z < 3) { hold(driven, { dir: DOWN }, DT); t += DT; }
  assert.ok(Math.abs(paddleDrive(Infinity, 3, DT).t - t) < 1e-9);
});
