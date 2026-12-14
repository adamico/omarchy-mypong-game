'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { newRally, SERVE_DX, SMASH_STEP, STAGGER_DX, MAX_DX, BLOCK_FACTOR, PLAYGROUND_MAX_STEPS, RETURN_MAX_ANGLE } = require('../src/rally.js');

const CYAN = 0, ORANGE = 1;

// A Smash by `player` off the Backward half, after a wind-up of `wound`.
function smash(rally, player, wound = 3) {
  return rally.faceReturn({ player, at: 0.5, swinging: true, face: 1, wound });
}

test('a Rally starts at a Serve\'s speed, with no Returns', () => {
  const rally = newRally();
  assert.equal(rally.speed, SERVE_DX);
  assert.equal(rally.steps, 0);
  assert.equal(rally.length, 0);
  assert.deepEqual(rally.returns, [0, 0]);
});

test('a Smash adds half a step, one or one and a half, by its wind-up', () => {
  for (const [wound, steps] of [[1, 0.5], [2, 1], [3, 1.5]]) {
    const rally = newRally();
    const outcome = smash(rally, CYAN, wound);
    assert.equal(outcome.kind, 'smash');
    assert.equal(rally.steps, steps);
    assert.equal(rally.speed, SERVE_DX + steps * SMASH_STEP);
    assert.equal(outcome.vx, rally.speed);
    assert.ok(rally.smashed);
  }
});

test('a Plain Return never speeds the Rally up, and leaves at its speed across the Court', () => {
  const rally = newRally();
  smash(rally, CYAN);
  const outcome = rally.faceReturn({ player: ORANGE, at: 0, paddleVz: 10 });
  assert.equal(outcome.kind, 'plain');
  assert.equal(outcome.vx, -rally.speed);
  assert.equal(rally.speed, SERVE_DX + 1.5 * SMASH_STEP);
  assert.ok(!rally.smashed);
});

test('a Return\'s angle stays within the limit, whatever the face\'s tilt', () => {
  const rally = newRally();
  const outcome = rally.faceReturn({ player: CYAN, at: 1, paddleVz: 30, faceAngle: 1 });
  assert.ok(Math.abs(Math.atan2(outcome.vz, outcome.vx)) <= RETURN_MAX_ANGLE + 1e-9);
});

test('past three Speed steps a Smashed Ball Staggers a Plain Return', () => {
  const rally = newRally();
  smash(rally, CYAN);
  assert.ok(!rally.staggers);
  smash(rally, ORANGE);
  assert.equal(rally.speed, STAGGER_DX);
  assert.ok(rally.smashesStagger);
  assert.ok(rally.staggers);
  assert.equal(rally.faceReturn({ player: CYAN, at: 0 }).staggers, true);
});

test('a Smash or a Block answers a Stagger without one', () => {
  for (const at of [0.5, -0.5]) {
    const rally = newRally();
    smash(rally, CYAN); smash(rally, ORANGE);
    const outcome = rally.faceReturn({ player: CYAN, at, swinging: true, face: 1, wound: 1 });
    assert.equal(outcome.kind, at > 0 ? 'smash' : 'block');
    assert.equal(outcome.staggers, false);
  }
});

test('a side touch Staggers like a Plain Return, but a slow Smash Staggers nothing', () => {
  const rally = newRally();
  smash(rally, CYAN);
  assert.equal(rally.sideTouch(ORANGE).staggers, false);
  smash(rally, CYAN); smash(rally, ORANGE);
  assert.equal(rally.sideTouch(CYAN).staggers, true);
});

test('a Block leaves slow, never slower than a Serve, and puts out the Fire look but keeps the Rally\'s speed', () => {
  const rally = newRally();
  smash(rally, CYAN); smash(rally, ORANGE);
  const speed = rally.speed;
  const outcome = rally.faceReturn({ player: CYAN, at: -0.5, swinging: true, face: 1, incoming: speed });
  assert.equal(outcome.kind, 'block');
  assert.equal(outcome.vx, Math.max(SERVE_DX, speed * BLOCK_FACTOR));
  assert.ok(rally.blocked);
  assert.ok(!rally.smashed);
  assert.equal(rally.speed, speed);
  const slow = rally.faceReturn({ player: ORANGE, at: 0.5, swinging: true, face: -1, incoming: 1 });
  assert.equal(slow.vx, -SERVE_DX);
});

test('a side touch counts for the Rally length and the Returns, never speeds the Rally up, and ends the look', () => {
  const rally = newRally();
  smash(rally, CYAN);
  const speed = rally.speed;
  rally.sideTouch(ORANGE);
  assert.equal(rally.length, 2);
  assert.deepEqual(rally.returns, [1, 1]);
  assert.equal(rally.speed, speed);
  assert.ok(!rally.smashed);
});

test('a Serve starts a Match\'s Rally again from a Serve\'s speed, and keeps the Playground\'s', () => {
  const match = newRally();
  smash(match, CYAN);
  match.serve(false);
  assert.equal(match.speed, SERVE_DX);
  assert.equal(match.length, 0);
  assert.deepEqual(match.returns, [0, 0]);
  const playground = newRally();
  playground.setSteps(4);
  smash(playground, CYAN);
  playground.serve(true);
  assert.equal(playground.steps, 5.5);
  assert.equal(playground.length, 0);
  assert.ok(!playground.smashed);
});

test('an end Wall starts the Rally length again and ends the look, at the Rally\'s speed', () => {
  const rally = newRally();
  smash(rally, CYAN);
  assert.equal(rally.wallBounce(), rally.speed);
  assert.equal(rally.length, 0);
  assert.deepEqual(rally.returns, [0, 0]);
  assert.ok(!rally.smashed);
});

test('the Ball leaving the Court ends the Fire look', () => {
  const rally = newRally();
  smash(rally, CYAN);
  rally.ballLeft();
  assert.ok(!rally.smashed);
});

test('the Rally\'s speed is capped, and the Playground\'s steps held within their range', () => {
  const rally = newRally();
  for (let i = 0; i < 100; i++) smash(rally, i % 2);
  assert.equal(rally.speed, MAX_DX);
  assert.equal(rally.setSteps(-3), SERVE_DX);
  rally.setSteps(99);
  assert.equal(rally.steps, PLAYGROUND_MAX_STEPS);
});
