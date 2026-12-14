'use strict';

const STAGGER_T = 0.5;
const paddleClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// A Paddle's speed one step on, pushed `dir` (-1, 0 or 1) on the keys, capped at `top`.
const paddleAccelerate = (vz, dir, top, dt) => paddleClamp(vz + dir * PADDLE_ACCEL * dt, -top, top);

const TWIST_SLOPE = [0, 0.12, 0.25, 0.36];

// The face's slope at a continuous Twist amount (0-3 steps), between TWIST_SLOPE's steps; past 3 steps,
// only in a big overshoot, it carries on at the last steps' rate.
function paddleSlope(amount) {
  const a = paddleClamp(amount, 0, 5);
  if (a > 3) return TWIST_SLOPE[3] + (a - 3) * (TWIST_SLOPE[3] - TWIST_SLOPE[2]);
  const i = Math.min(2, Math.floor(a));
  return TWIST_SLOPE[i] + (TWIST_SLOPE[i + 1] - TWIST_SLOPE[i]) * (a - i);
}
// How far a Paddle turns (radians) for a signed Twist amount in steps, before its side and face set the way.
const paddleTwistAngle = amount => Math.sign(amount) * Math.atan(paddleSlope(Math.abs(amount))) * 1.6;

// A Paddle at its end of the Court, `side` -1 (left) or 1 (right). Other files keep guests on it until they get
// homes of their own: `cpu` (cpu.js, the CPU opponent's plan) and `lastTouch` (play.js, the Shot the CPU opponent
// learns from).
function newPaddle(side) {
  let z = 0, vz = 0, prevZ = 0, prevRot = 0;
  const stroke = newStroke();
  return {
    side,
    stroke,
    get z() { return z; },
    get vz() { return vz; },
    // Where it was, and how it was turned, at the start of the last step: the drawing blends from here, and the
    // face test sweeps from here so a face swung onto the Ball counts.
    get prevZ() { return prevZ; },
    get prevRot() { return prevRot; },

    // Its turn on the Court now (radians about the vertical, as its model is turned): the collisions, the face
    // test and the hitboxes all use this, so they match the Paddle as drawn.
    rot() {
      const a = stroke.amount;
      return a ? this.turnWay * paddleTwistAngle(a) : 0;
    },
    // Which way a Twist turns it on the Court: its face's side, mirrored at the left end.
    get turnWay() { return side < 0 ? -stroke.face : stroke.face; },
    // A Court point in the Paddle's own frame (x across it, z along it), with the Paddle at `atZ` turned `atRot`,
    // where it is now unless given.
    toLocal(x, cz, atZ = z, atRot) {
      const rot = atRot ?? this.rot(), dx = x - side * PADDLE_X, dz = cz - atZ, c = Math.cos(rot), sn = Math.sin(rot);
      return [dx * c - dz * sn, dx * sn + dz * c];
    },
    // A point in the Paddle's own frame, as it is now, back on the Court.
    fromLocal(lx, lz) {
      const rot = this.rot(), c = Math.cos(rot), sn = Math.sin(rot);
      return [side * PADDLE_X + lx * c + lz * sn, z - lx * sn + lz * c];
    },

    // One step of `dt` with the input given: dir (-1, 0 or 1), fire (held or not), aim (a mouse player's spot,
    // gone to at once, ADR-0014) and hustle (the share of top speed on the keys, 1 when absent). The Stroke steps
    // first; the Paddle moves only if it was and still is upright. Returns the Stroke's outcome.
    step(input, dt) {
      this.hold();
      const wasUpright = stroke.upright;
      const outcome = stroke.step(input.fire, input.dir, dt);
      if (!wasUpright || !stroke.upright) { vz = 0; return outcome; }
      if (input.aim !== undefined) {
        vz = (input.aim - z) / dt; z = input.aim;
        return outcome;
      }
      if (!input.dir || Math.sign(vz) !== input.dir) vz = 0;
      if (input.dir) vz = paddleAccelerate(vz, input.dir, PADDLE_SPEED * (input.hustle ?? 1), dt);
      const next = paddleClamp(z + vz * dt, -PADDLE_MAX_Z, PADDLE_MAX_Z);
      if (next !== z + vz * dt) vz = 0;
      z = next;
      return outcome;
    },

    // Keeps where it is now as where it was, for a step it is not stepped (hitstop, the opening).
    hold() {
      prevZ = z; prevRot = this.rot();
    },

    // Locks the Paddle upright and still for `duration` seconds, STAGGER_T unless given, whatever its Stroke was
    // doing.
    stagger(duration = STAGGER_T) {
      stroke.stagger(duration); vz = 0;
    },

    // Where it is, stopped, upright with no Stroke left over and waiting for a fresh press of Fire: a Playground
    // side changing hands.
    release() {
      vz = 0; stroke.reset(); this.hold();
    },

    // Back in the middle of its end, as `release` leaves it: a new Match, Playground or Attract mode run.
    reset() {
      z = 0; this.release();
    },
  };
}

// A Paddle driven flat out from a standstill, in steps of `dt`, moved as `step` moves one on the keys: how far it
// gets in `t` seconds, or how long it takes to cover `d`. It's how the CPU opponent plans what it can reach.
function paddleDrive(t, d, dt) {
  let z = 0, v = 0, time = 0;
  while (time < t - 1e-9 && z < d) { v = paddleAccelerate(v, 1, PADDLE_SPEED, dt); z += v * dt; time += dt; }
  return { z, t: time };
}

if (typeof module !== 'undefined') module.exports = { newPaddle, paddleDrive, paddleTwistAngle, TWIST_SLOPE, STAGGER_T };
