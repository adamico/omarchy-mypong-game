'use strict';

// Puts everything back for a new Match, or a new Playground or Attract mode run.
function reset() {
  match = PLAYGROUND() ? null : newMatch();
  backdropStage = -1;
  rallySpeed = SERVE_DX; smashes = 0;
  serveTo = -1;
  for (const p of paddles) Object.assign(p, { z: 0, vz: 0, dir: 0, fire: false, prevFire: true, twist: 'upright', step: 0, wound: 0, t: 0, timer: 0, pending: false, squash: 0, give: 0, stagFlash: 0 });
  for (const p of paddles) cpuReset(p);
  ball = { x: 0, z: 0, vx: 0, vz: 0, smash: false, blocked: false };
  hitstop = 0;
  trail = [];
  newServe();
  introT = players === 3 ? INTRO_PADDLE_AT - 0.1 : 0;
  phaseT += INTRO_T - introT;
  score = 0;
  if (ATTRACT()) ctrl = ['cpu', 'cpu'];
  else if (players !== 3) ctrl = players === 1 ? ['player', 'cpu'] : ['player', 'player'];
  tagT = [introT, introT];
  showMode();
}

function showMode() {
  const pg = PLAYGROUND();
  $('attract-levels').classList.toggle('show', ATTRACT());
  if (ATTRACT()) paddles.forEach((p, i) => {
    const el = $(`attract-level${i}`);
    el.textContent = cpuLevelText(p);
    el.style.color = '#' + p.colour.getHexString();
  });
  $('mode').textContent = ATTRACT() ? 'ATTRACT MODE' : players === 1 ? `CPU ${cpuLabel()}` : players !== 3 ? ''
    : `PLAYGROUND · CYAN ${ctrl[0].toUpperCase()} · ORANGE ${ctrl[1].toUpperCase()} · CPU ${cpuLabel()}`;
  $('pg').textContent = pg ? '1 / 2 switch a side (player, CPU, empty) · D CPU level · R serve again · − + Rally speed · H hitboxes · X back to the title' : '';
  paddles.forEach((p, i) => { p.group.visible = ctrl[i] !== 'off'; });
  for (const dot of serveDots) dot.visible = !pg;
  for (const wall of endWalls) wall.visible = pg;
  for (const line of goalLines) line.visible = !pg;
  for (const board of pointsBoards) board.mesh.visible = !pg;
  $('speed').classList.toggle('show', pg);
  $('hiscore').style.visibility = pg ? 'hidden' : '';
  hitboxes.visible = pg && showHitboxes;
}

// Picks the Backdrop pattern for a Serve: never the same twice running, so each Serve shows a change.
function chooseBackdrop() {
  const next = backdropStage < 0 ? Math.floor(random() * BACKDROP_STAGES)
    : (backdropStage + 1 + Math.floor(random() * (BACKDROP_STAGES - 1))) % BACKDROP_STAGES;
  backdropStage = next; backdropFrame = 0; backdropIn = 0;
  backdropT = 0;
}

function newServe() {
  chooseBackdrop();
  phase = 'serve'; phaseT = PLAYGROUND() ? PLAYGROUND_SERVE_PAUSE : SERVE_PAUSE;
  ball.x = ball.px = 0; ball.z = ball.pz = 0; ball.vx = 0; ball.vz = 0; ball.smash = false; ball.blocked = false;
  rallyLen = 0; returns = [0, 0];
  if (!PLAYGROUND()) { rallySpeed = SERVE_DX; smashes = 0; }
  trail = [];
}

function launch() {
  phase = 'rally';
  ball.vx = serveTo * (PLAYGROUND() ? rallySpeed : SERVE_DX);
  ball.vz = (0.6 + random() * 3.1) * (random() < 0.5 ? -1 : 1);
  sound(660, 0.08, 'square', 990, 0.08);
}

// Reads each player's keys and mouse into their Paddle: a lone player takes both sets of keys, two players
// split them (W S + Space, the arrows + Enter). A CPU opponent sets its own, and keeps Fire held across steps.
function readInput() {
  const solo = ctrl.filter(c => c === 'player').length === 1;
  paddles.forEach((p, i) => {
    if (ctrl[i] === 'cpu') return cpuThink(p);
    p.dir = 0; p.fire = false;
    if (ctrl[i] !== 'player') return;
    const left = solo || i === 0, right = solo || i === 1;
    p.dir = ((left && isHeld('s')) || (right && isHeld('adown')) ? 1 : 0) - ((left && isHeld('w')) || (right && isHeld('aup')) ? 1 : 0);
    p.fire = (left && isHeld('fire1')) || (right && isHeld('fire2'));
    p.aim = undefined;
    if (mouseFor && playerNumber(i) === mouseFor) {
      p.fire ||= mouseHeld;
      if (p.dir) mouseLive = false;
      else if (locked()) {
        const moved = lockZ - (p.lastAim ?? lockZ);
        p.dir = Math.abs(moved) > 0.03 ? Math.sign(moved) : 0;
        p.aim = p.lastAim = lockZ;
      } else if (mouseLive) {
        const hit = pickPlane(0.45);
        if (hit) {
          const aim = THREE.MathUtils.clamp(hit.z, -PADDLE_MAX_Z, PADDLE_MAX_Z), moved = aim - (p.lastAim ?? aim);
          p.dir = Math.abs(moved) > 0.03 ? Math.sign(moved) : 0;
          p.aim = p.lastAim = aim;
        }
      }
    }
  });
}

// The Twist: a new press of Fire with up or down turns the Paddle that way and freezes it, a step more every
// TWIST_STEP_T up to 3. Letting go Swings it through upright to an OVERSHOOT that grows faster than the wind-up,
// then it settles at half the Swing's pace, so the overshoot reads.
function paddleUpdate(p, dt) {
  const newPress = p.fire && !p.prevFire;
  p.prevFire = p.fire;
  if (p.twist === 'stagger') {
    p.vz = 0; p.timer -= dt;
    if (p.timer <= 0) { p.twist = 'upright'; p.pending = false; }
  } else if (p.twist === 'upright') {
    if (newPress) p.pending = true;
    if (!p.fire) p.pending = false;
    if (p.pending && p.dir) {
      Object.assign(p, { twist: 'twist', face: p.dir, step: 1, timer: TWIST_STEP_T, vz: 0, pending: false });
      sound(170, 0.06, 'sawtooth', 240, 0.05);
      return;
    }
    if (p.aim !== undefined) {
      const move = p.aim - p.z;
      p.z += move; p.vz = move / dt;
      return;
    }
    if (!p.dir || Math.sign(p.vz) !== p.dir) p.vz = 0;
    const top = PADDLE_SPEED * (p.hustle ?? 1);
    if (p.dir) p.vz = THREE.MathUtils.clamp(p.vz + p.dir * PADDLE_ACCEL * dt, -top, top);
    const z = THREE.MathUtils.clamp(p.z + p.vz * dt, -PADDLE_MAX_Z, PADDLE_MAX_Z);
    if (z !== p.z + p.vz * dt) p.vz = 0;
    p.z = z;
  } else if (p.twist === 'twist') {
    p.vz = 0;
    if (p.fire) {
      p.timer -= dt;
      if (p.timer <= 0 && p.step < 3) { p.step++; p.timer = TWIST_STEP_T; sound(170 + p.step * 40, 0.04, 'sawtooth', 240 + p.step * 40, 0.04); }
    } else {
      p.twist = 'swing'; p.wound = p.step; p.t = p.step;
      noise(0.08, 0.08, 4000);
    }
  } else if (p.twist === 'swing') {
    p.vz = 0; p.t -= dt * swingRate(p);
    const peak = -OVERSHOOT[Math.max(1, p.wound)];
    if (p.t <= peak) { p.t = peak; p.twist = 'settle'; }
  } else if (p.twist === 'settle') {
    p.vz = 0; p.t += dt * swingRate(p) / 2;
    if (p.t >= 0) { p.t = 0; p.step = 0; p.twist = 'upright'; p.pending = false; }
  }
}

// One rules step. It first keeps where things were, so draw() can blend towards the new spot by how far the
// frame is into the next step: motion is smooth at any refresh rate instead of jumping 0, 1 or 2 steps a frame.
function update(dt) {
  ball.px = ball.x; ball.pz = ball.z;
  for (const p of paddles) p.pz = p.z;
  if (wasPressed('mouse')) toggleMouse();
  if (PLAYGROUND() && playgroundKeys()) return;
  if (hitstop > 0) { hitstop -= dt; return; }
  cpuTick(dt);
  if (introT < INTRO_T) introStep(dt);
  readInput();
  for (const p of paddles) { p.prevRot = rotSim(p); p.prevZ = p.z; }
  const formed = introT >= INTRO_PADDLE_AT + INTRO_PADDLE_POP + INTRO_PADDLE_GROW;
  paddles.forEach((p, i) => { if (ctrl[i] !== 'off' && formed) paddleUpdate(p, dt); });
  if (phase === 'serve') {
    phaseT -= dt;
    if (phaseT <= 0) launch();
  } else if (phase === 'rally') {
    moveBall(dt);
  } else if (phase === 'out') {
    phaseT -= dt;
    if (phaseT <= 0) {
      if (match.over) return finish();
      if (match.extraServe) notice('EXTRA SERVE');
      newServe();
    }
  } else if (phase === 'done') {
    phaseT -= dt;
    if (phaseT <= 0) return toTitle();
  }
  score = players === 1 ? match.points[0] : 0;
}

// The opening's sounds and sparks, as each piece arrives.
function introStep(dt) {
  const was = introT;
  introT = Math.min(INTRO_T, introT + dt);
  const crossed = at => was < at && introT >= at;
  if (!PLAYGROUND()) for (let i = 0; i < MATCH_SERVES; i++) {
    if (crossed(INTRO_DOT_AT + i * INTRO_DOT_GAP)) sound(520 * Math.pow(2, i / 12), 0.05, 'square', 780 * Math.pow(2, i / 12), 0.05);
  }
  if (crossed(INTRO_PADDLE_AT)) sound(180, 0.12, 'triangle', 360, 0.12);
  if (crossed(INTRO_PADDLE_AT + INTRO_PADDLE_POP)) {
    sound(240, 0.3, 'sawtooth', 620, 0.05);
    paddles.forEach((p, i) => { if (ctrl[i] !== 'off') burst(p.side * PADDLE_X, p.z, 10, p.colour, 3); });
  }
  if (crossed(INTRO_BALL_AT)) { sound(880, 0.1, 'sine', 1320, 0.12); ripple(ball.x, ball.z, 0.8); }
}

// Back to the title screen, mid-Match or from the Playground (T on the pause screen, X in the Playground).
// The round is abandoned: no end screen, no best score.
function toTitle() {
  players = 1;
  attractWait = 0;
  showMode();
  hitboxes.visible = false;
  $('pg').textContent = '';
  $('speed').classList.remove('show');
  $('notice').classList.remove('go');
  show('title');
}

// The Playground's own keys; true when it left for the title screen. Serving again goes to the only player
// when there is one, else either side, from a Serve's own speed.
function playgroundKeys() {
  for (const [i, action] of [[0, 'one'], [1, 'two']]) if (wasPressed(action)) {
    ctrl[i] = CTRL_NEXT[ctrl[i]];
    const p = paddles[i];
    Object.assign(p, { dir: 0, vz: 0, fire: false, prevFire: true, twist: 'upright', step: 0, pending: false });
    cpuReset(p);
    notice(`${i ? 'ORANGE' : 'CYAN'}: ${ctrl[i].toUpperCase()}`);
    tagT[i] = INTRO_T;
    showMode();
  }
  if (wasPressed('reserve')) {
    const humans = [0, 1].filter(i => ctrl[i] === 'player');
    serveTo = humans.length === 1 ? paddles[humans[0]].side : random() < 0.5 ? -1 : 1;
    rallySpeed = SERVE_DX; smashes = 0;
    newServe(); showMode();
  }
  const step = (wasPressed('faster') ? 1 : 0) - (wasPressed('slower') ? 1 : 0);
  if (step) {
    smashes = THREE.MathUtils.clamp(smashes + step, 0, 20);
    rallySpeed = Math.min(SERVE_DX + smashes * SMASH_STEP, MAX_DX);
    if (phase === 'rally' && !ball.blocked) ball.vx = Math.sign(ball.vx) * rallySpeed;
    notice(`SPEED ${fmtSteps(smashes)}${rallySpeed >= STAGGER_DX - 0.01 ? ' · SMASHES STAGGER' : ''}`);
    showMode();
  }
  if (wasPressed('level')) { cycleCpuLevel(); showMode(); }
  if (wasPressed('hitbox')) { showHitboxes = !showHitboxes; notice(showHitboxes ? 'HITBOXES ON' : 'HITBOXES OFF'); showMode(); }
  if (wasPressed('exit')) { toTitle(); return true; }
  return false;
}

// The Playground's end Walls: the Ball bounces back at the Rally's speed, a Block's slowness and the Fire look
// end, and the Rally length starts again.
function endWallBounce(s) {
  ball.x = 2 * s * (HALF_W - R) - ball.x;
  ball.vx = -s * rallySpeed;
  ball.smash = false; ball.blocked = false;
  rallyLen = 0; returns = [0, 0];
  sound(200, 0.06, 'square', 160, 0.08);
  ripple(s * HALF_W, ball.z, 1);
}

const CAPSULE_HALF = PH - PW / 2, CAPSULE_R = PW / 2;
const SIDE_PUSH = 0.35;
// A touch of a Paddle's body, its capsule turned as drawn, where the face test can't see it: the Ball against
// a Paddle's ends or sides, or a Paddle driven onto a Ball beside it. The touch is a Return (ADR-0013): the Ball
// deflects off the surface, carried along by SIDE_PUSH of the Paddle's shove, and is never left stalled across
// the Court or pushed through a Wall. Its knock sounds at most every 0.1 s.
function sideContact(p) {
  const s = p.side, px = s * PADDLE_X;
  const rot = rotSim(p), ax = Math.sin(rot), az = Math.cos(rot);
  const [lx, lz] = toPaddle(p, ball.x, ball.z, p.z, rot);
  if (ball.vx * s > 0 && lx * s < -PW / 2 - R * 0.25 && Math.abs(lz) <= PH + R) return;
  const along = THREE.MathUtils.clamp((ball.x - px) * ax + (ball.z - p.z) * az, -CAPSULE_HALF, CAPSULE_HALF);
  let nx = ball.x - (px + ax * along), nz = ball.z - (p.z + az * along);
  const dist = Math.hypot(nx, nz), reach = R + CAPSULE_R;
  if (dist >= reach + 0.02) { p.touching = false; return; }
  if (dist >= reach) return;
  if (dist < 1e-6) { nx = -s; nz = 0; } else { nx /= dist; nz /= dist; }
  ball.x += nx * (reach - dist); ball.z += nz * (reach - dist);
  const top = -HALF_H + R, bottom = HALF_H - R;
  if (ball.z < top || ball.z > bottom) {
    ball.z = THREE.MathUtils.clamp(ball.z, top, bottom);
    nx = Math.sign(ball.x - px) || -s; nz = 0;
    ball.x = px + nx * reach;
  }
  const speed0 = Math.hypot(ball.vx, ball.vz);
  const rz = ball.vz - p.vz, dot = ball.vx * nx + rz * nz;
  if (dot < 0) {
    ball.vx -= 2 * dot * nx;
    ball.vz = rz - 2 * dot * nz + p.vz;
  }
  const push = Math.max(0, p.vz * nz) * SIDE_PUSH;
  const speed = Math.max(speed0, SERVE_DX * 0.5) + push, minVx = speed * 0.4;
  const speed1 = Math.hypot(ball.vx, ball.vz);
  if (speed1 > speed) { ball.vx *= speed / speed1; ball.vz *= speed / speed1; }
  if (Math.abs(ball.vx) < minVx) {
    const now = Math.max(Math.hypot(ball.vx, ball.vz), minVx);
    ball.vx = (Math.sign(nx) || Math.sign(ball.vx) || -s) * minVx;
    ball.vz = (Math.sign(ball.vz) || Math.sign(nz) || 1) * Math.sqrt(now * now - minVx * minVx);
  }
  if (dot < 0 || nz === 0) {
    if (!p.touching) {
      p.touching = true;
      p.lastTouch = 'side';
      const staggers = ballStaggers();
      ball.smash = false; ball.blocked = false;
      rallyLen++;
      returns[p.side < 0 ? 0 : 1]++;
      if (staggers) staggerPaddle(p);
    }
    if (clockT - (p.lastSide ?? -1) > 0.1) {
      p.lastSide = clockT;
      noise(0.05, 0.16, 1400); sound(260, 0.04, 'triangle', 200, 0.08);
      ripple(ball.x - nx * R, ball.z - nz * R, 0.6);
      p.squash = Math.max(p.squash, 0.5);
    }
  }
}

// The face test, in the Paddle's turned frame: a Return when the Ball's leading edge crosses the face (the
// side towards the Net) along its length, PH + R either side of the centre. The Ball's and the face's places
// before and after the step are compared, so a face swung onto the Ball counts as well as a Ball flying onto
// it. Returns where along the face it touched (for the segments and the Smash half), or null.
function faceHit(p, bx0, bz0) {
  const s = p.side;
  if (ball.vx * s <= 0) return null;
  const [lx0] = toPaddle(p, bx0, bz0, p.prevZ ?? p.z, p.prevRot ?? rotSim(p));
  const [lx1, lz1] = toPaddle(p, ball.x, ball.z, p.z, rotSim(p));
  const before = lx0 * s + R + PW / 2, after = lx1 * s + R + PW / 2;
  if (!(before <= 0 && after > 0 && Math.abs(lz1) <= PH + R)) return null;
  [ball.x, ball.z] = fromPaddle(p, -s * (PW / 2 + R), lz1);
  return lz1;
}

function moveBall(dt) {
  const px = ball.x, pz0 = ball.z;
  ball.x += ball.vx * dt;
  ball.z += ball.vz * dt;
  const top = -HALF_H + R, bottom = HALF_H - R;
  if (ball.z < top || ball.z > bottom) {
    const s = ball.z < top ? -1 : 1;
    ball.z = 2 * (s < 0 ? top : bottom) - ball.z;
    ball.vz = -s * Math.abs(ball.vz);
    sound(240, 0.045, 'square', 200, 0.07);
    ripple(ball.x, s * HALF_H, 0.8);
  }
  for (const [i, p] of paddles.entries()) {
    if (ctrl[i] === 'off') continue;
    const along = faceHit(p, px, pz0);
    if (along !== null) return hit(p, along);
  }
  for (const [i, p] of paddles.entries()) if (ctrl[i] !== 'off') sideContact(p);
  if (PLAYGROUND()) {
    if (ball.x < -HALF_W + R) endWallBounce(-1);
    else if (ball.x > HALF_W - R) endWallBounce(1);
    return;
  }
  if (ball.x < -GOAL_X) miss(-1);
  else if (ball.x > GOAL_X) miss(1);
}

function staggerPaddle(p) {
  Object.assign(p, { twist: 'stagger', step: 0, t: 0, timer: STAGGER_T, stagFlash: STAGGER_T, pending: false });
  sound(90, 0.45, 'square', 55, 0.12); shake = Math.max(shake, 0.5);
}

// A Smashed Ball fast enough to Stagger a Paddle that meets it with a Plain Return or its side (ADR-0008).
const ballStaggers = () => ball.smash && rallySpeed >= STAGGER_DX - 0.01;

// The Return of a Ball that met p's face `along` from its centre: a Plain Return, a Smash or a Block. Every
// Return leaves relative to the face's tilt, keeping the Ball's speed across the Court (ADR-0011). A Smash
// catches for a blink only, and cracks before its boom, or the boom is heard as arriving after the hit.
function hit(p, along) {
  const s = p.side, out = -s, me = s < 0 ? 0 : 1;
  const incoming = Math.abs(ball.vx), rel = along;
  let kind = 'plain';
  if (p.twist === 'swing') kind = (Math.sign(rel) || p.face) === p.face ? 'smash' : 'block';
  const staggered = kind === 'plain' && ballStaggers();
  p.lastTouch = kind;
  const faceAngle = s * rotSim(p);
  const leave = (across, onFace) => across * Math.tan(THREE.MathUtils.clamp(Math.atan2(onFace, across) + faceAngle, -RETURN_MAX_ANGLE, RETURN_MAX_ANGLE));
  let speed, vz;
  ball.smash = false; ball.blocked = false;
  if (kind === 'plain') {
    speed = rallySpeed;
    const seg = THREE.MathUtils.clamp(Math.floor((rel + PH + R) / (2 * (PH + R)) * 8), 0, 7);
    vz = leave(speed, THREE.MathUtils.clamp(RETURN_DY[seg] + p.vz * ENGLISH, -ENGLISH_CLAMP, ENGLISH_CLAMP));
    shake = Math.max(shake, 0.25); p.squash = 1;
    sound(330 * Math.pow(2, Math.min(smashes, 24) / 6), 0.07, 'square', undefined, 0.1);
    burst(ball.x, ball.z, 10, p.colour, 5);
  } else if (kind === 'smash') {
    const wound = p.wound || 1;
    smashes += SMASH_GAIN[wound];
    rallySpeed = Math.min(SERVE_DX + smashes * SMASH_STEP, MAX_DX);
    speed = rallySpeed;
    vz = leave(speed, 0);
    ball.smash = true;
    hitstop = SMASH_HITSTOP; shake = Math.max(shake, 0.4 + wound * 0.2); p.squash = 1 + wound * 0.3;
    sound(1500, 0.045, 'square', 600, 0.14); noise(0.05, 0.32, 9000);
    sound(170, 0.2, 'sawtooth', 60, 0.13); noise(0.16, 0.14, 2500);
    burst(ball.x, ball.z, 15 + wound * 15, C('orange'), 7 + wound * 3);
  } else {
    speed = Math.max(SERVE_DX, incoming * BLOCK_FACTOR);
    vz = leave(speed, 0);
    ball.blocked = true; p.give = 1;
    noise(0.15, 0.22, 350); sound(150, 0.16, 'triangle', 70, 0.12);
  }
  if (staggered) staggerPaddle(p);
  ball.vx = out * speed;
  ball.vz = vz;
  rallyLen++;
  returns[me]++;
  ripple(ball.x, ball.z, kind === 'smash' ? 2.2 : 1.2);
}

// The Ball left the Court past side s: the Match scores it, and the jingle and sparks tell whom it went for.
function miss(s) {
  const loser = s < 0 ? 0 : 1, winner = 1 - loser;
  const youLost = players === 1 && loser === 0;
  phase = 'out'; phaseT = OUT_PAUSE;
  const { ace, earned } = match.ballLeft(loser, returns);
  cpuRallyOver(loser, ace);
  if (ace) {
    pointsBoards[winner].pop = 1;
    if (youLost) {
      noise(0.25, 0.2, 600);
      [392, 330, 277, 220].forEach((f, i) => setTimeout(() => { sound(f, 0.16, 'square', f * 0.97, 0.08); sound(f / 2, 0.16, 'sawtooth', f / 2 * 0.95, 0.05); }, 100 + i * 140));
    } else {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => sound(f, 0.12, 'square', f, 0.08), i * 70));
    }
  } else {
    if (earned[winner]) pointsBoards[winner].pop = 1;
    if (earned[loser]) pointsBoards[loser].pop = 0.6;
    noise(0.25, 0.2, 1200);
    const notes = youLost ? [440, 370, 311, 262] : [392, 494, 587, 784];
    notes.forEach((f, i) => setTimeout(() => sound(f, 0.1, 'square', f, 0.08), 120 + i * 80));
  }
  serveTo = match.serveTo === 0 ? -1 : 1;
  shake = Math.max(shake, 0.7);
  burst(s * (HALF_W + 0.4), ball.z, 50, paddles[winner].colour, 10);
  ball.smash = false;
}

function finish() {
  if (ATTRACT()) return attractFinish();
  const lw = match.winner === 0, pts = match.points;
  const name = players === 1 ? (lw ? 'YOU WIN' : 'CPU WINS') : (lw ? 'CYAN WINS' : 'ORANGE WINS');
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => { sound(f, 0.18, 'square', f, 0.08); sound(f / 2, 0.18, 'triangle', f / 2, 0.06); }, i * 130));
  score = players === 1 ? pts[0] : 0;
  endRound(players === 1 ? lw : true, { title: name, detail: `Points ${pts[0]} – ${pts[1]}${players === 1 ? '' : ' · best counts in 1 player'}` });
}

// The title and help screens quote the Match's numbers: fill them from match.js, so they can't drift.
function fillRuleNumbers() {
  for (const [cls, value] of [['rule-serves', MATCH_SERVES], ['rule-return', POINTS_PER_RETURN],
    ['rule-half', POINTS_PER_RETURN / 2], ['rule-ace', ACE_BONUS]]) {
    for (const el of document.getElementsByClassName(cls)) el.textContent = value;
  }
}
fillRuleNumbers();

function screenInput(code) {
  if (ACTIONS.mouse.includes(code)) { toggleMouse(); return true; }
  if (ACTIONS.level.includes(code)) { cycleCpuLevel(); return true; }
  const pick = ACTIONS.one.includes(code) ? 1 : ACTIONS.two.includes(code) ? 2 : ACTIONS.three.includes(code) ? 3 : 0;
  if (pick) {
    players = pick;
    if (pick === 3) ctrl = ['player', 'cpu'];
    startRound();
    return true;
  }
  return false;
}

