'use strict';

// ---------- Adaptive: a CPU opponent's skill and what it has learnt of its opponent ----------
// One per Adaptive CPU Paddle: the one a player faces is loaded from storage and saved after every Rally;
// each side of Attract mode has a fresh one that is never saved. cpu.js turns the skill into its level's
// numbers and asks the leanings when it plans a Shot. Loaded before cpu.js, and by Node for
// test/adaptive.test.js: it touches no THREE, DOM or storage.
const ADAPTIVE_SHOTS = ['plain', 'smash', 'place', 'ricochet'];
const ADAPTIVE_STEP = 0.25;        // the skill's move (in levels) for each Rally it or its opponent Misses
const ADAPTIVE_ACE_WEIGHT = 1.5;   // an Ace moves it this many times as far

// A book of [tries, the opponent's Misses] per Shot and per side of the opponent (up: the Ball sent above
// them). Anything in `raw` that is not a well-formed count is dropped, so a damaged save starts afresh.
function adaptiveBook(raw) {
  const book = { shot: Object.fromEntries(ADAPTIVE_SHOTS.map(k => [k, [0, 0]])), side: { up: [0, 0], down: [0, 0] } };
  const ok = pair => Array.isArray(pair) && pair.length === 2 && pair.every(n => Number.isFinite(n) && n >= 0);
  if (!raw || typeof raw !== 'object') return book;
  for (const k of ADAPTIVE_SHOTS) if (ok(raw.shot?.[k])) book.shot[k] = [...raw.shot[k]];
  for (const k of ['up', 'down']) if (ok(raw.side?.[k])) book.side[k] = [...raw.side[k]];
  return book;
}

// how much the book favours a Shot or a side: the opponent's Misses per try (a few tries' worth of doubt)
const adaptiveRate = ([tries, misses]) => (misses + 1) / (tries + 4);

// skill: where it starts, 0 (the weakest level) to top (the strongest); book: what it starts knowing;
// save(skill, book): called after every Rally, for the one kept between visits.
function newAdaptive({ skill = 1, book = null, top = 3, save = null } = {}) {
  const clampSkill = s => Math.min(top, Math.max(0, Number(s) || 0));
  let level = clampSkill(skill), last = null;
  const counts = adaptiveBook(book);
  const sideKey = side => side < 0 ? 'up' : 'down';
  return {
    get skill() { return level; },
    get book() { return adaptiveBook(counts); },   // a copy

    // It played `shot`, sending the Ball to `side` of its opponent (-1 above them, 1 below).
    sent(shot, side) {
      counts.shot[shot][0]++;
      counts.side[sideKey(side)][0]++;
      last = { shot, side };
    },

    // The Rally ended: `lost` if past this side, `ace` if by an Ace. It steps up when it lost, eases off when
    // its opponent did, and counts its last Shot as one that works when the opponent Missed it.
    rallyEnded(lost, ace) {
      if (!lost && !ace && last) {
        counts.shot[last.shot][1]++;
        counts.side[sideKey(last.side)][1]++;
      }
      last = null;
      level = clampSkill(level + (lost ? 1 : -1) * ADAPTIVE_STEP * (ace ? ADAPTIVE_ACE_WEIGHT : 1));
      if (save) save(level, adaptiveBook(counts));
    },

    // A Shot's chance multiplier, by how it has worked against the others: 0.5 to 2, 1 for no lean.
    shotLean(shot) {
      const rates = ADAPTIVE_SHOTS.map(k => adaptiveRate(counts.shot[k]));
      const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
      return Math.min(2, Math.max(0.5, adaptiveRate(counts.shot[shot]) / mean));
    },
    // A bonus for sending the Ball to `side` of the opponent: positive towards the side they Miss on more.
    sideLean(side) {
      const up = adaptiveRate(counts.side.up), down = adaptiveRate(counts.side.down);
      return (side < 0 ? up - down : down - up) * 0.6;
    },
  };
}

if (typeof module !== 'undefined') module.exports = { newAdaptive, adaptiveBook, ADAPTIVE_SHOTS, ADAPTIVE_STEP, ADAPTIVE_ACE_WEIGHT };
