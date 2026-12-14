'use strict';
// Run with: node --test test/
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { newMatch, POINTS_PER_RETURN, ACE_BONUS, MATCH_SERVES } = require('../src/match.js');

const CYAN = 0, ORANGE = 1;

// Plays Misses that keep the Points level: each player in turn misses after the other made one Return.
function levelMisses(match, n) {
  for (let i = 0; i < n; i++) match.ballLeft(i % 2 ? CYAN : ORANGE, i % 2 ? [0, 1] : [1, 0]);
}

// Uses up every Serve with the Points level, so the next Serve is an Extra Serve.
function toExtraServe(match) {
  levelMisses(match, MATCH_SERVES - 1);
  match.ballLeft(CYAN, [2, 1]);   // cyan earns 2 × 5, orange 1 × 10
}

test('a Match starts at zero, with every Serve left, serving to cyan', () => {
  const match = newMatch();
  assert.deepEqual(match.points, [0, 0]);
  assert.equal(match.servesLeft, MATCH_SERVES);
  assert.equal(match.serveTo, CYAN);
  assert.equal(match.over, false);
  assert.equal(match.winner, null);
  assert.equal(match.extraServe, false);
});

test('a Miss pays the full rate to the opponent, half to the player who missed, and uses a Serve', () => {
  const match = newMatch();
  const out = match.ballLeft(ORANGE, [3, 2]);
  assert.equal(out.ace, false);
  assert.deepEqual(out.earned, [3 * POINTS_PER_RETURN, 2 * POINTS_PER_RETURN / 2]);
  assert.deepEqual(match.points, [30, 10]);
  assert.equal(match.servesLeft, MATCH_SERVES - 1);
  assert.equal(match.serveTo, ORANGE, 'the next Serve goes towards the player who missed');
});

test('an Ace pays the bonus to the server and uses no Serve', () => {
  const match = newMatch();
  const out = match.ballLeft(CYAN, [0, 0]);
  assert.equal(out.ace, true);
  assert.deepEqual(out.earned, [0, ACE_BONUS]);
  assert.equal(match.servesLeft, MATCH_SERVES);
  assert.equal(match.serveTo, CYAN, 'the Serve is taken again towards the same player');
});

test('the last Serve ends the Match, and the player with more Points wins', () => {
  const match = newMatch();
  levelMisses(match, MATCH_SERVES - 1);
  const out = match.ballLeft(CYAN, [1, 4]);
  assert.equal(match.servesLeft, 0);
  assert.equal(out.over, true);
  assert.equal(out.winner, ORANGE);
  assert.equal(match.winner, ORANGE);
  assert.equal(out.extraServe, false);
});

test('Points level when no Serves are left bring an Extra Serve', () => {
  const match = newMatch();
  toExtraServe(match);
  assert.equal(match.servesLeft, 0);
  assert.equal(match.over, false);
  assert.equal(match.extraServe, true);
});

test('an Extra Serve that leaves the Points level brings another', () => {
  const match = newMatch();
  toExtraServe(match);
  const out = match.ballLeft(CYAN, [2, 1]);   // cyan earns 2 × 5, orange 1 × 10
  assert.deepEqual(out.earned, [10, 10]);
  assert.equal(out.over, false);
  assert.equal(out.extraServe, true);
  assert.equal(match.servesLeft, 0);
});

test('an Extra Serve that leaves a player ahead ends the Match', () => {
  const match = newMatch();
  toExtraServe(match);
  const out = match.ballLeft(ORANGE, [1, 1]);
  assert.equal(out.over, true);
  assert.equal(out.winner, CYAN);
});

test('an Ace in an Extra Serve ends the Match', () => {
  const match = newMatch();
  toExtraServe(match);
  const out = match.ballLeft(ORANGE, [0, 0]);
  assert.equal(out.ace, true);
  assert.equal(out.over, true);
  assert.equal(out.winner, CYAN);
});

test('Aces before the last Serve do not end the Match', () => {
  const match = newMatch();
  for (let i = 0; i < 20; i++) match.ballLeft(CYAN, [0, 0]);
  assert.equal(match.over, false);
  assert.equal(match.servesLeft, MATCH_SERVES);
  assert.equal(match.points[ORANGE], 20 * ACE_BONUS);
});

test('Points have no upper limit', () => {
  const match = newMatch();
  match.ballLeft(ORANGE, [1200, 0]);
  assert.equal(match.points[CYAN], 12000);
});

test('only the Match changes its Points', () => {
  const match = newMatch();
  match.points[0] = 999;
  assert.deepEqual(match.points, [0, 0]);
});

test('no Rally can end in a Match that is over', () => {
  const match = newMatch();
  levelMisses(match, MATCH_SERVES - 1);
  match.ballLeft(CYAN, [0, 1]);
  assert.throws(() => match.ballLeft(CYAN, [0, 1]));
});
