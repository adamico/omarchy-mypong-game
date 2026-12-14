'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { newStroke, TWIST_STEP_T, SWING_STEP_T, STROKE_MAX_WIND } = require('../src/stroke.js');

const DT = 1 / 120, UP = -1;

// Steps `stroke` for `seconds` with Fire and the direction held as given; returns every step's outcome.
function hold(stroke, fire, dir, seconds) {
  const outcomes = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) outcomes.push(stroke.step(fire, dir, DT));
  return outcomes;
}

test('Fire held with no direction starts no Twist; pointing while still holding it does', () => {
  const stroke = newStroke();
  hold(stroke, false, 0, DT);
  hold(stroke, true, 0, 0.5);
  assert.ok(stroke.upright);
  const [outcome] = hold(stroke, true, UP, DT);
  assert.ok(outcome.began);
  assert.ok(stroke.twisting);
  assert.equal(stroke.face, UP);
  assert.equal(stroke.amount, 1);
});

// A Stroke Twisted towards `dir` on a fresh press of Fire, still held.
function twisted(dir = UP) {
  const stroke = newStroke();
  stroke.step(false, 0, DT);
  stroke.step(true, dir, DT);
  return stroke;
}

test('a Twist winds up a step every TWIST_STEP_T, reported each time, up to STROKE_MAX_WIND', () => {
  const stroke = twisted();
  const grew = hold(stroke, true, 0, 1).map(o => o.stepped).filter(Boolean);
  assert.deepEqual(grew, [2, 3]);
  assert.equal(stroke.amount, STROKE_MAX_WIND);
  const stroke2 = twisted();
  hold(stroke2, true, 0, TWIST_STEP_T * 1.5);
  assert.equal(stroke2.amount, 2);
});

// A Stroke wound up to `wound` steps, Fire still held.
function woundUp(wound) {
  const stroke = twisted();
  hold(stroke, true, 0, TWIST_STEP_T * (wound - 1) + DT / 2);
  assert.equal(stroke.amount, wound);
  return stroke;
}

test('letting go of Fire Swings once, with the wind-up reached, and every Swing takes as long to reach upright', () => {
  for (const wound of [1, 2, 3]) {
    const stroke = woundUp(wound);
    const outcomes = [];
    let toUpright = 0;
    do { outcomes.push(stroke.step(false, 0, DT)); if (stroke.amount > 0) toUpright++; } while (stroke.swinging);
    assert.equal(outcomes.filter(o => o.swung).length, 1);
    assert.equal(stroke.wound, wound);
    assert.ok(Math.abs(toUpright * DT - SWING_STEP_T) <= DT, `wind-up ${wound}: ${toUpright * DT}s`);
  }
});

test('the Swing overshoots past upright further the more it was wound up, then settles upright', () => {
  const deepest = [1, 2, 3].map(wound => {
    const stroke = woundUp(wound);
    let low = 0;
    for (let t = 0; t < 1; t += DT) { stroke.step(false, 0, DT); low = Math.min(low, stroke.amount); }
    assert.ok(stroke.upright, `wind-up ${wound} settled`);
    assert.equal(stroke.amount, 0);
    return low;
  });
  assert.ok(deepest[0] < 0 && deepest[1] < deepest[0] && deepest[2] < deepest[1], deepest.join(' '));
});

test('a Stagger mid-Twist ends the Stroke and blocks a Twist until it runs out', () => {
  const stroke = woundUp(2);
  stroke.stagger(0.5);
  assert.ok(stroke.staggered && !stroke.upright && !stroke.twisting);
  assert.equal(stroke.amount, 0);
  hold(stroke, false, 0, DT);
  const during = hold(stroke, true, UP, 0.3);
  assert.ok(during.every(o => !o.began) && stroke.staggered && !stroke.upright, 'not free to move or Twist');
  hold(stroke, true, UP, 0.25);
  assert.ok(stroke.upright, 'the Stagger ran out');
  assert.ok(!stroke.twisting, 'a Fire held through the Stagger starts no Twist');
  hold(stroke, false, 0, DT);
  assert.ok(stroke.step(true, UP, DT).began, 'a fresh press does');
});

test('reset mid-Swing leaves the Stroke upright with nothing left over, waiting for a fresh press', () => {
  const stroke = woundUp(3);
  hold(stroke, false, 0, DT * 3);
  assert.ok(stroke.swinging);
  stroke.reset();
  assert.ok(stroke.upright);
  assert.equal(stroke.amount, 0);
  assert.equal(stroke.wound, 0);
  assert.ok(!stroke.step(true, UP, DT).began, 'a Fire held through the reset starts no Twist');
  hold(stroke, false, 0, DT);
  stroke.step(true, UP, DT);
  hold(stroke, true, 0, TWIST_STEP_T / 2);
  assert.equal(stroke.amount, 1, 'the next Twist starts from its first step');
});
