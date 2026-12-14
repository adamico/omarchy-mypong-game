'use strict';
// Run with: node --test test/
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { newAdaptive, ADAPTIVE_STEP, ADAPTIVE_ACE_WEIGHT } = require('../src/adaptive.js');

test('it steps up when the Ball goes past it, and eases off when it goes past its opponent', () => {
  const a = newAdaptive({ skill: 1 });
  a.rallyEnded(true, false);
  assert.equal(a.skill, 1 + ADAPTIVE_STEP);
  a.rallyEnded(false, false);
  a.rallyEnded(false, false);
  assert.equal(a.skill, 1 - ADAPTIVE_STEP);
});

test('an Ace moves it further', () => {
  const a = newAdaptive({ skill: 1 });
  a.rallyEnded(true, true);
  assert.equal(a.skill, 1 + ADAPTIVE_STEP * ADAPTIVE_ACE_WEIGHT);
});

test('its skill stays between the weakest and the strongest level', () => {
  const a = newAdaptive({ skill: 2.9, top: 3 });
  for (let i = 0; i < 5; i++) a.rallyEnded(true, false);
  assert.equal(a.skill, 3);
  for (let i = 0; i < 30; i++) a.rallyEnded(false, false);
  assert.equal(a.skill, 0);
  assert.equal(newAdaptive({ skill: 'junk' }).skill, 0);
  assert.equal(newAdaptive({ skill: 9, top: 3 }).skill, 3);
});

test('a Shot the opponent Missed counts as one that works, with the side it went to', () => {
  const a = newAdaptive();
  a.sent('place', -1);
  a.rallyEnded(false, false);
  assert.deepEqual(a.book.shot.place, [1, 1]);
  assert.deepEqual(a.book.side.up, [1, 1]);
  assert.deepEqual(a.book.side.down, [0, 0]);
});

test('a Shot that came back counts as a try only', () => {
  const a = newAdaptive();
  a.sent('smash', 1);
  a.sent('plain', 1);
  a.rallyEnded(true, false);   // then it Missed
  assert.deepEqual(a.book.shot.smash, [1, 0]);
  assert.deepEqual(a.book.shot.plain, [1, 0]);
});

test('only the last Shot of the Rally is credited, once', () => {
  const a = newAdaptive();
  a.sent('smash', 1);
  a.sent('ricochet', -1);
  a.rallyEnded(false, false);
  a.rallyEnded(false, false);   // a next Rally with no Shot of its own
  assert.deepEqual(a.book.shot.smash, [1, 0]);
  assert.deepEqual(a.book.shot.ricochet, [1, 1]);
});

test('an Ace credits no Shot', () => {
  const a = newAdaptive();
  a.sent('place', 1);
  a.rallyEnded(false, true);
  assert.deepEqual(a.book.shot.place, [1, 0]);
});

test('it leans towards the Shots and the side that work, within bounds', () => {
  const a = newAdaptive();
  assert.equal(a.shotLean('smash'), 1);
  assert.equal(a.sideLean(-1), 0);
  for (let i = 0; i < 6; i++) { a.sent('smash', 1); a.rallyEnded(false, false); }
  for (let i = 0; i < 6; i++) { a.sent('plain', -1); a.rallyEnded(true, false); }
  assert.ok(a.shotLean('smash') > 1);
  assert.ok(a.shotLean('plain') < 1);
  assert.ok(a.shotLean('smash') <= 2 && a.shotLean('plain') >= 0.5);
  assert.ok(a.sideLean(1) > 0 && a.sideLean(-1) < 0);
});

test('the one kept between visits is saved after every Rally, and comes back the same', () => {
  const store = {};
  const a = newAdaptive({ skill: 1, save: (skill, book) => Object.assign(store, { skill, book }) });
  a.sent('place', 1);
  a.rallyEnded(false, false);
  assert.equal(store.skill, 1 - ADAPTIVE_STEP);
  const b = newAdaptive({ skill: store.skill, book: JSON.parse(JSON.stringify(store.book)) });
  assert.equal(b.skill, a.skill);
  assert.deepEqual(b.book, a.book);
});

test('a damaged saved book is dropped, piece by piece', () => {
  const a = newAdaptive({ book: { shot: { smash: [3, 1], place: [-1, 2], plain: 'x' }, side: { up: [2, 2, 2] } } });
  assert.deepEqual(a.book.shot.smash, [3, 1]);
  assert.deepEqual(a.book.shot.place, [0, 0]);
  assert.deepEqual(a.book.shot.plain, [0, 0]);
  assert.deepEqual(a.book.side.up, [0, 0]);
});

test('its book cannot be changed from outside', () => {
  const a = newAdaptive();
  a.book.shot.smash[0] = 50;
  assert.deepEqual(a.book.shot.smash, [0, 0]);
});
