'use strict';

const HALF_W = 16, HALF_H = 9.6, R = 0.4, PH = 2.1, PW = 0.8;
const PADDLE_X = 14, FACE = PADDLE_X - PW / 2;
const PADDLE_SPEED = 15, PADDLE_ACCEL = 190;
const PADDLE_MAX_Z = HALF_H - PH;
const GOAL_X = HALF_W + R * 2;
const CAPSULE_HALF = PH - PW / 2, CAPSULE_R = PW / 2;
const COURT_SIDE_PUSH = 0.35;
const courtClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The Court's rules for one Rally: each step moves the Ball against the Walls and the Paddles in play, asks the
// Rally about every Return, and returns what happened as events for the caller's sound and juice. With
// `endWalls` (the Playground) the Ball bounces off both ends instead of leaving the Court. It remembers which
// Paddles the Ball is against, so a Side touch counts once however long the Ball stays.
function newCourt(rally, { endWalls = false } = {}) {
  const playerOf = p => p.side < 0 ? 0 : 1;
  const touching = new Set();

  // A touch of a Paddle's body, its capsule turned as drawn, where the face test can't see it: the Ball against
  // a Paddle's ends or sides, or a Paddle driven onto a Ball beside it. The touch is a Return (ADR-0013): the
  // Ball deflects off the surface, carried along by COURT_SIDE_PUSH of the Paddle's shove, and is never left
  // stalled across the Court or pushed through a Wall. Every step the Ball pushes against the Paddle is a
  // sideTouch event; only the first is counted by the Rally.
  function courtSideTouch(ball, p, events) {
    const s = p.side, px = s * PADDLE_X;
    const rot = p.rot(), ax = Math.sin(rot), az = Math.cos(rot);
    const [lx, lz] = p.toLocal(ball.x, ball.z);
    if (ball.vx * s > 0 && lx * s < -PW / 2 - R * 0.25 && Math.abs(lz) <= PH + R) return;
    const along = courtClamp((ball.x - px) * ax + (ball.z - p.z) * az, -CAPSULE_HALF, CAPSULE_HALF);
    let nx = ball.x - (px + ax * along), nz = ball.z - (p.z + az * along);
    const dist = Math.hypot(nx, nz), reach = R + CAPSULE_R;
    if (dist >= reach + 0.02) { touching.delete(p); return; }
    if (dist >= reach) return;
    if (dist < 1e-6) { nx = -s; nz = 0; } else { nx /= dist; nz /= dist; }
    ball.x += nx * (reach - dist); ball.z += nz * (reach - dist);
    const top = -HALF_H + R, bottom = HALF_H - R;
    if (ball.z < top || ball.z > bottom) {
      ball.z = courtClamp(ball.z, top, bottom);
      nx = Math.sign(ball.x - px) || -s; nz = 0;
      ball.x = px + nx * reach;
    }
    const speed0 = Math.hypot(ball.vx, ball.vz);
    const rz = ball.vz - p.vz, dot = ball.vx * nx + rz * nz;
    if (dot < 0) {
      ball.vx -= 2 * dot * nx;
      ball.vz = rz - 2 * dot * nz + p.vz;
    }
    const push = Math.max(0, p.vz * nz) * COURT_SIDE_PUSH;
    const speed = Math.max(speed0, SERVE_DX * 0.5) + push, minVx = speed * 0.4;
    const speed1 = Math.hypot(ball.vx, ball.vz);
    if (speed1 > speed) { ball.vx *= speed / speed1; ball.vz *= speed / speed1; }
    if (Math.abs(ball.vx) < minVx) {
      const now = Math.max(Math.hypot(ball.vx, ball.vz), minVx);
      ball.vx = (Math.sign(nx) || Math.sign(ball.vx) || -s) * minVx;
      ball.vz = (Math.sign(ball.vz) || Math.sign(nz) || 1) * Math.sqrt(now * now - minVx * minVx);
    }
    if (dot < 0 || nz === 0) {
      const first = !touching.has(p);
      events.push({ type: 'sideTouch', paddle: p, first, x: ball.x - nx * R, z: ball.z - nz * R, nx, nz });
      if (first) {
        touching.add(p);
        if (rally.sideTouch(playerOf(p)).staggers) courtStagger(p, events);
      }
    }
  }

  // The Playground's end Wall at side s: the Ball bounces back at the Rally's speed, as the Rally starts again.
  function courtEndWall(ball, s, events) {
    ball.x = 2 * s * (HALF_W - R) - ball.x;
    ball.vx = -s * rally.wallBounce();
    events.push({ type: 'endWall', side: s, z: ball.z });
  }

  // The face test, in the Paddle's turned frame: a Return when the Ball's leading edge crosses the face (the
  // side towards the Net) along its length, PH + R either side of the centre. The Ball's and the face's places
  // before and after the step are compared, so a face swung onto the Ball counts as well as a Ball flying onto
  // it. Puts the Ball on the face and returns where along it the Ball touched, or null.
  function courtFaceHit(ball, p, bx0, bz0) {
    const s = p.side;
    if (ball.vx * s <= 0) return null;
    const [lx0] = p.toLocal(bx0, bz0, p.prevZ, p.prevRot);
    const [lx1, lz1] = p.toLocal(ball.x, ball.z);
    const before = lx0 * s + R + PW / 2, after = lx1 * s + R + PW / 2;
    if (!(before <= 0 && after > 0 && Math.abs(lz1) <= PH + R)) return null;
    [ball.x, ball.z] = p.fromLocal(-s * (PW / 2 + R), lz1);
    return lz1;
  }

  // The Return of a Ball that met p's face `along` from its centre, as the Rally rules it: the Ball leaves as
  // the Rally says, and a Paddle the Return Staggers is Staggered.
  function courtFaceReturn(ball, p, along, events) {
    const outcome = rally.faceReturn({
      player: playerOf(p), at: along / (PH + R), swinging: p.stroke.swinging, face: p.stroke.face,
      wound: p.stroke.wound, paddleVz: p.vz, faceAngle: p.side * p.rot(), incoming: Math.abs(ball.vx),
    });
    ball.vx = outcome.vx;
    ball.vz = outcome.vz;
    events.push({ type: 'return', paddle: p, kind: outcome.kind, wound: outcome.wound, x: ball.x, z: ball.z });
    if (outcome.staggers) courtStagger(p, events);
  }

  // Staggers p, as a Return or a Side touch of a fast enough Ball does.
  function courtStagger(p, events) {
    p.stagger(STAGGER_T);
    events.push({ type: 'stagger', paddle: p });
  }

  return {
    // Moves `ball` for `dt` against the Walls and the Paddles in play; returns the step's events. A Paddle not
    // in play forgets its touch.
    step(ball, paddlesInPlay, dt) {
      const events = [], bx0 = ball.x, bz0 = ball.z;
      for (const p of touching) if (!paddlesInPlay.includes(p)) touching.delete(p);
      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;
      const top = -HALF_H + R, bottom = HALF_H - R;
      if (ball.z < top || ball.z > bottom) {
        const s = ball.z < top ? -1 : 1;
        ball.z = 2 * (s < 0 ? top : bottom) - ball.z;
        ball.vz = -s * Math.abs(ball.vz);
        events.push({ type: 'wall', x: ball.x, z: s * HALF_H });
      }
      for (const p of paddlesInPlay) {
        const along = courtFaceHit(ball, p, bx0, bz0);
        if (along !== null) { courtFaceReturn(ball, p, along, events); return events; }
      }
      for (const p of paddlesInPlay) courtSideTouch(ball, p, events);
      if (endWalls) {
        if (ball.x < -HALF_W + R) courtEndWall(ball, -1, events);
        else if (ball.x > HALF_W - R) courtEndWall(ball, 1, events);
        return events;
      }
      if (ball.x < -GOAL_X) events.push({ type: 'left', side: -1 });
      else if (ball.x > GOAL_X) events.push({ type: 'left', side: 1 });
      return events;
    },
  };
}

if (typeof module !== 'undefined') module.exports = { HALF_W, HALF_H, R, PH, PW, PADDLE_X, FACE, PADDLE_SPEED, PADDLE_ACCEL, PADDLE_MAX_Z, GOAL_X, CAPSULE_R, newCourt };
