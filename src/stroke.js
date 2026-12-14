'use strict';

const TWIST_STEP_T = 0.08, SWING_STEP_T = 0.04, STROKE_MAX_WIND = 3;
const OVERSHOOT = [0, 0.6, 2.0, 4.5];

// A Paddle's Stroke: a Twist while Fire is held, and the Swing when it is let go. A Stagger cuts it short and
// blocks the next one. Each step returns an outcome for the caller's Sound effects.
function newStroke() {
  let phase = 'upright', step = 0, timer = 0, face = 0, pending = false, prevFire = true, wound = 0, t = 0;
  // The Swing's pace in steps a second, growing with the wind-up: every Swing then takes as long to reach
  // upright, so a big wind-up must be let go as late as a flick and cannot be prepared early.
  const swingRate = () => Math.max(1, wound) / SWING_STEP_T;
  return {
    get upright() { return phase === 'upright'; },
    get twisting() { return phase === 'twist'; },
    get staggered() { return phase === 'stagger'; },
    // Twisting or in a Swing's forward swing: its Backward half is the one that Smashes.
    get turned() { return phase === 'twist' || phase === 'swing'; },
    // Somewhere in a Stroke: Twisting, Swinging or settling.
    get inStroke() { return phase === 'twist' || phase === 'swing' || phase === 'settle'; },
    // In a Swing's forward swing, where it Smashes or Blocks (ADR-0012).
    get swinging() { return phase === 'swing'; },
    // The wind-up the current Swing was let go from, in steps.
    get wound() { return wound; },
    // The side the face is turned to in the last Twist: -1 or 1, 0 before the first.
    get face() { return face; },
    // The Twist now in steps: positive turned towards the face.
    get amount() { return phase === 'twist' ? step : phase === 'swing' || phase === 'settle' ? t : 0; },

    // One step of `dt` with Fire held or not and the direction pressed (-1, 0 or 1). A Twist begins on a press
    // of Fire with a direction, or on pointing one while a fresh press is still held.
    step(fire, dir, dt) {
      const outcome = { began: false, stepped: 0, swung: false };
      const newPress = fire && !prevFire;
      prevFire = fire;
      if (phase === 'stagger') {
        timer -= dt;
        if (timer <= 0) { phase = 'upright'; pending = false; }
      } else if (phase === 'upright') {
        if (newPress) pending = true;
        if (!fire) pending = false;
        if (pending && dir) {
          phase = 'twist'; face = dir; step = 1; timer = TWIST_STEP_T; pending = false;
          outcome.began = true;
        }
      } else if (phase === 'twist') {
        if (fire) {
          timer -= dt;
          if (timer <= 0 && step < STROKE_MAX_WIND) { step++; timer = TWIST_STEP_T; outcome.stepped = step; }
        } else {
          phase = 'swing'; wound = step; t = step;
          outcome.swung = true;
        }
      } else if (phase === 'swing') {
        t -= dt * swingRate();
        const peak = -OVERSHOOT[Math.max(1, wound)];
        if (t <= peak) { t = peak; phase = 'settle'; }
      } else if (phase === 'settle') {
        t += dt * swingRate() / 2;
        if (t >= 0) { t = 0; step = 0; phase = 'upright'; pending = false; }
      }
      return outcome;
    },

    // Locks the Paddle upright for `duration` seconds, whatever its Stroke was doing.
    stagger(duration) {
      phase = 'stagger'; step = 0; t = 0; timer = duration; pending = false;
    },

    // Back upright with no Stroke left over, waiting for a fresh press of Fire. The face's side stays, so a
    // Paddle drawn mid-turn eases back upright instead of snapping.
    reset() {
      phase = 'upright'; step = 0; timer = 0; pending = false; prevFire = true; wound = 0; t = 0;
    },
  };
}

if (typeof module !== 'undefined') module.exports = { newStroke, TWIST_STEP_T, SWING_STEP_T, STROKE_MAX_WIND };
