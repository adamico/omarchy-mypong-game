'use strict';

// ---------- juice (looks only) ----------
let noticeTimer = null;
function notice(text) {
  const el = $('notice');
  el.textContent = text;
  el.classList.remove('go');
  void el.offsetWidth;
  el.classList.add('go');
}

function ripple(x, z, size) {
  const ring = ripples.find(r => r.userData.age >= 1) ?? ripples[0];
  ring.position.x = x; ring.position.z = z;
  ring.userData.age = 0; ring.userData.size = size;
}

function burst(x, z, count, colour, power) {
  const d = partData;
  for (let k = 0; k < count; k++) {
    const i = d.next; d.next = (d.next + 1) % d.n;
    const a = random() * Math.PI * 2, v = power * (0.3 + random() * 0.7);
    d.pos[i * 3] = x; d.pos[i * 3 + 1] = 0.45; d.pos[i * 3 + 2] = z;
    d.vel[i * 3] = Math.cos(a) * v; d.vel[i * 3 + 1] = random() * power * 0.6; d.vel[i * 3 + 2] = Math.sin(a) * v;
    d.life[i] = d.max[i] = 0.3 + random() * 0.5;
    d.base[i].copy(colour);
  }
}

function paintPoints(board, value, colour) {
  const { ctx, canvas } = board;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 200px ui-monospace, "JetBrainsMono Nerd Font", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = board.side < 0 ? 'right' : 'left';
  ctx.fillStyle = '#' + colour.getHexString();
  ctx.fillText(String(value), board.side < 0 ? canvas.width - 20 : 20, canvas.height / 2 + 10);
  board.texture.needsUpdate = true;
}

const _fire = new THREE.Color(), _tmp = new THREE.Color();
let clockT = 0;
// The Playground's speed readout: the Ball's speed across the Court (what a Smash, a Mishit or the Rally
// speed changes), as a multiple of the Serve's too, with a pop for every change.
let shownSpeed = 0;
// ---------- hitboxes (Playground, H): what the collision code uses, drawn over everything ----------
// a Paddle's body: the capsule the side contacts and deflections test (turns with the Twist); its face: the
// upright line a Return is made on (the face test ignores the Twist), its Smash and Mishit halves coloured
// while turned; the Ball: its collision circle.
let hitboxes, showHitboxes = false, ballBox;
const HIT_RED = new THREE.Color(PALETTE.red), HIT_RED_DIM = new THREE.Color(PALETTE.red).lerp(new THREE.Color(PALETTE.background), 0.55);
const GOAL_X = HALF_W + R * 2;   // past this the Ball's centre is a goal; the goal lines are drawn here
const HIT_Y = 0.45;   // the height of the Paddles' and the Ball's centres, where the collisions are worked out
function outline(points, colour) {
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: colour, depthTest: false, transparent: true, opacity: 0.95 }));
  line.renderOrder = 10;
  return line;
}
function segment(a, b, colour) {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]),
    new THREE.LineBasicMaterial({ color: colour, depthTest: false, transparent: true, opacity: 0.95 }));
  line.renderOrder = 10;
  return line;
}
function buildHitboxes() {
  hitboxes = new THREE.Group();
  hitboxes.visible = false;
  scene.add(hitboxes);
  const capsule = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; capsule.push(new THREE.Vector3(Math.cos(a) * CAPSULE_R, 0, CAPSULE_HALF + Math.sin(a) * CAPSULE_R)); }
  for (let i = 0; i <= 16; i++) { const a = Math.PI + Math.PI * i / 16; capsule.push(new THREE.Vector3(Math.cos(a) * CAPSULE_R, 0, -CAPSULE_HALF + Math.sin(a) * CAPSULE_R)); }
  for (const p of paddles) {
    const body = outline(capsule, HIT_RED);
    p.hitBody = body;
    hitboxes.add(body);
    // the face: ball centres within PH + R of the Paddle's centre make a Return when the Ball's edge crosses it
    const x = -p.side * CAPSULE_R;
    p.hitFace = [-1, 1].map(end => {
      const line = segment(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, 0, end * (PH + R)), HIT_RED);
      line.userData.end = end;
      hitboxes.add(line);
      return line;
    });
  }
  const ring = [];
  for (let i = 0; i < 32; i++) { const a = Math.PI * 2 * i / 32; ring.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R)); }
  ballBox = outline(ring, HIT_RED);
  hitboxes.add(ballBox);
}
function drawHitboxes() {
  if (!hitboxes.visible) return;
  paddles.forEach((p, i) => {
    const on = ctrl[i] !== 'off';
    p.hitBody.visible = on;
    p.hitBody.position.set(p.side * PADDLE_X, HIT_Y, p.z);
    p.hitBody.rotation.y = rotSim(p);
    const smashZone = p.twist === 'twist' || p.twist === 'swing';
    for (const face of p.hitFace) {
      face.visible = on;
      face.position.set(p.side * PADDLE_X, HIT_Y, p.z);
      face.rotation.y = rotSim(p);   // the face turns with the Twist
      // all red; while turned, the Smash half bright and the Mishit half dim
      face.material.color.copy(!smashZone || face.userData.end === p.face ? HIT_RED : HIT_RED_DIM);
      face.material.opacity = !smashZone ? 0.95 : face.userData.end === p.face ? 1 : 0.5;
    }
  });
  ballBox.visible = ballMesh.visible;
  ballBox.position.set(ball.x, HIT_Y, ball.z);
}

function drawSpeed() {
  if (!PLAYGROUND()) return;
  const speed = phase === 'rally' ? Math.abs(ball.vx) : 0;
  if (speed > 0 && shownSpeed > 0 && Math.abs(speed - shownSpeed) > 0.01) {
    const d = speed - shownSpeed, el = $('speed-delta');
    el.textContent = (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1);
    el.style.color = d > 0 ? PALETTE.orange : PALETTE.blue;
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }
  shownSpeed = speed;
  const look = ball.smash ? ' · SMASHED' : ball.dull ? ' · MISHIT' : '';
  $('speed-value').textContent = phase === 'rally' ? `BALL ${speed.toFixed(1)}` : 'BALL —';
  $('speed-detail').textContent = `×${(speed / SERVE_DX).toFixed(2)} the Serve · Rally ${rallySpeed.toFixed(1)} (+${fmtSteps(smashes)} step${smashes === 1 ? "" : "s"})`
    + (rallySpeed >= STAGGER_DX - 0.01 ? ' · Smashes Stagger' : '') + look;
}

// each tag sits on the Net side of its Paddle, follows it, appears once the Paddle has formed, then fades
const _tagPos = new THREE.Vector3();
$('mouse-mode').textContent = mouseLabel().toLowerCase();
function drawTags(dt, onTitle) {
  const formedAt = INTRO_PADDLE_AT + INTRO_PADDLE_POP + INTRO_PADDLE_GROW * 0.5;
  paddles.forEach((p, i) => {
    const el = $(`tag${i}`);
    if (inPlay()) tagT[i] += dt;
    const t = tagT[i] - formedAt;
    const a = onTitle || ctrl[i] === 'off' || t < 0 ? 0 : t < 0.2 ? t / 0.2 : t < TAG_HOLD || ATTRACT() ? 1 : Math.max(0, 1 - (t - TAG_HOLD) / TAG_FADE);   // Attract mode keeps its tags: they show each side's level
    el.style.opacity = a;
    if (a <= 0) return;
    el.textContent = tagText(i);
    el.style.color = '#' + p.colour.getHexString();
    _tagPos.set(p.side * (PADDLE_X - 2), 0.45, p.group.position.z).project(camera);
    const rise = t > TAG_HOLD && !ATTRACT() ? (t - TAG_HOLD) * 14 : 0;
    el.style.transform = `translate(${(_tagPos.x + 1) / 2 * innerWidth}px, ${(1 - _tagPos.y) / 2 * innerHeight - rise}px) translate(-50%, -50%)`;
  });
}

function draw(dt, alpha = 1) {
  const lerp = (a, b) => a === undefined ? b : a + (b - a) * alpha;
  drawSpeed();
  drawHitboxes();
  const live = state !== 'paused';
  if (live) clockT += dt;
  drawSky(live ? dt : 0);
  // The title screen (and its help) shows an empty Court: no Paddles, score or Ball under the card
  const onTitle = state === 'title' || (state === 'help' && _helpFrom === 'title');
  paddles.forEach((p, i) => { p.group.visible = !onTitle && ctrl[i] !== 'off'; });
  // Points and Rally length on the Court
  const pts = match ? match.points : [0, 0];
  for (let i = 0; i < 2; i++) {
    const board = pointsBoards[i];
    board.mesh.visible = !onTitle && !PLAYGROUND();
    if (shown.pts[i] !== pts[i]) { shown.pts[i] = pts[i]; paintPoints(board, pts[i], paddles[i].colour.clone().lerp(C('background'), DARK ? 0.35 : 0.3)); }
    if (live) board.pop = Math.max(0, board.pop - dt * 2);
    board.mesh.scale.setScalar(1 + board.pop * 0.35 * Math.sin(Math.min(1, board.pop) * Math.PI));
  }
  // the goal lines hum: a fast flicker on a slow pulse
  goalLines.forEach((line, i) => {
    const hum = 0.85 + 0.1 * Math.sin(clockT * 3 + i * 2) + 0.05 * Math.sin(clockT * 47 + i * 5);
    line.userData.glowMat.opacity = line.userData.base * hum;
    line.userData.floorMat.opacity = line.userData.base * 0.35 * hum;
  });
  netDashes.forEach((dash, i) => {
    const lit = i < rallyLen;
    dash.material.emissiveIntensity = THREE.MathUtils.damp(dash.material.emissiveIntensity, lit ? (DARK ? 1.4 : 0.6) : 0, 10, dt);
  });
  serveDots.forEach((dot, i) => {
    dot.visible = !onTitle && !PLAYGROUND();
    const since = introT - (INTRO_DOT_AT + i * INTRO_DOT_GAP);   // into this dot's filling, in the opening
    const filling = introT < INTRO_T;
    const on = i < (match ? match.servesLeft : 0) && (!filling || since >= 0);
    if (filling && !onTitle) dot.scale.setScalar(since < 0 ? 0.35 : 0.35 + 0.65 * easeOutBack(since / INTRO_DOT_POP));
    else dot.scale.setScalar(THREE.MathUtils.damp(dot.scale.x, on ? 1 : 0.35, 8, dt));
    dot.material.emissiveIntensity = on ? 0.5 + (filling && since >= 0 ? 2 * Math.max(0, 1 - since / 0.3) : 0) : 0;
    dot.material.color.copy(on ? C('accent') : C('muted'));
  });

  drawTags(dt, onTitle);
  document.body.style.cursor = state === 'playing' && mouseFor ? 'none' : '';
  syncLock();

  // Paddles
  for (const p of paddles) {
    const amount = twistNow(p);
    const target = Math.sign(amount) * Math.atan(slopeAt(Math.abs(amount))) * 1.6;   // as rotSim, before the side's sign
    // the Swing is followed closely, so its overshoot shows; the Twist's steps ease in
    p.angle = THREE.MathUtils.damp(p.angle, target, p.twist === 'twist' ? 30 : 160, dt);
    p.lean.rotation.y = (p.side < 0 ? -p.face : p.face) * p.angle;
    if (live) { p.squash = Math.max(0, p.squash - dt * 5); p.give = Math.max(0, p.give - dt * 5); p.stagFlash = Math.max(0, p.stagFlash - dt); }
    const sq = Math.min(1, p.squash);
    // the opening: a ball as wide as the Paddle pops in, then stretches out from both ends into the Paddle
    const pt = introT - INTRO_PADDLE_AT, pop = easeOutBack(pt / INTRO_PADDLE_POP), grow = easeOutBack((pt - INTRO_PADDLE_POP) / INTRO_PADDLE_GROW);
    p.body.morphTargetInfluences[0] = 1 - grow;
    p.lean.scale.setScalar(Math.max(0.001, pop));
    p.lean.visible = pt > 0;
    const glow = p.lean.children[1], ballLen = (PW + 1.4) / (PH * 2 + 1.4);
    glow.scale.y = THREE.MathUtils.lerp(ballLen, 1, grow);
    for (const mark of p.marks) { mark.scale.z = Math.max(0.001, grow); mark.position.z = mark.userData.end * PH * 0.4 * grow; mark.visible = grow > 0.05; }
    p.body.scale.set(1 + sq * 0.35, 1 - sq * 0.12, 1 + sq * 0.35);
    const tremble = p.twist === 'stagger' ? Math.sin(clockT * 90) * 0.08 : 0;
    p.group.position.set(p.side * PADDLE_X + p.side * p.give * 0.3 + tremble, 0.45, lerp(p.pz, p.z));
    p.body.material.emissive.copy(p.colour);
    if (p.stagFlash > 0 && Math.floor(clockT * 25) % 2) p.body.material.emissive.copy(C('red'));
    const turned = p.twist === 'twist' || p.twist === 'swing';   // the Smash zone is live
    const swinging = turned || p.twist === 'settle';
    // turned, the body dims so its lit stripe is not lost in the glow
    p.body.userData.dim = THREE.MathUtils.damp(p.body.userData.dim ?? 0, swinging ? 1 : 0, 20, dt);
    p.body.material.emissiveIntensity = ((DARK ? 0.055 : 0.015) + sq * 0.1) * (1 - p.body.userData.dim * 0.75);
    // show the Backward half while turned: the Smash zone
    for (const mark of p.marks) {
      const hot = turned && mark.userData.end === p.face, cold = turned && !hot;
      const m = mark.material;
      m.userData.heat = THREE.MathUtils.damp(m.userData.heat ?? 0, hot ? 1 : cold ? -1 : 0, 20, dt);
      const h = m.userData.heat;
      m.color.copy(C('foreground')).lerp(C('yellow'), Math.max(0, h));
      m.emissive.copy(m.color);
      m.color.lerp(C('background'), Math.max(0, -h) * 0.8);   // the other half goes dark for contrast
      m.emissive.copy(m.color);
      m.emissiveIntensity = (DARK ? 0.8 : 0.2) + Math.max(0, h) * (DARK ? 0.9 : 0.6) - Math.max(0, -h) * (DARK ? 0.7 : 0.2);
    }
  }

  // the Ball
  const serving = phase === 'serve' && inPlay();
  ballMesh.visible = !onTitle && phase !== 'out' && phase !== 'done' && !(serving && Math.floor(clockT * 6) % 2 && phaseT < SERVE_PAUSE - 0.1);
  ballMesh.position.set(lerp(ball.px, ball.x), 0.45, lerp(ball.pz, ball.z));
  if (ball.smash) {
    _fire.copy(C('orange')).lerp(C('yellow'), (Math.sin(clockT * 60) + 1) / 2 * 0.45);   // never all the way to the pale yellow, which burns out white
    ballMesh.material.color.copy(_fire); ballMesh.material.emissive.copy(_fire);
    ballMesh.material.emissiveIntensity = DARK ? 0.75 : 0.5;   // enough to burn, not so much the glow turns it white
    ballMesh.scale.setScalar(1.15 + Math.sin(clockT * 50) * 0.08);
    if (live && inPlay()) {
      const d = partData;
      for (let k = 0; k < 5; k++) {
        const i = d.next; d.next = (d.next + 1) % d.n;
        d.pos[i * 3] = ball.x + (random() - 0.5) * 0.4; d.pos[i * 3 + 1] = 0.45 + (random() - 0.5) * 0.4; d.pos[i * 3 + 2] = ball.z + (random() - 0.5) * 0.4;
        d.vel[i * 3] = -ball.vx * 0.05 + (random() - 0.5); d.vel[i * 3 + 1] = 1 + random() * 2; d.vel[i * 3 + 2] = -ball.vz * 0.05 + (random() - 0.5);
        d.life[i] = d.max[i] = 0.25 + random() * 0.25;
        d.base[i].copy(random() < 0.5 ? C('orange') : C('yellow'));
      }
    }
  } else {
    const base = ball.dull ? C('muted') : C('foreground');
    ballMesh.material.color.copy(base); ballMesh.material.emissive.copy(base);
    ballMesh.material.emissiveIntensity = ball.dull ? 0.2 : (DARK ? 0.9 : 0.25);
    ballMesh.scale.setScalar(1);
  }
  if (introT < INTRO_T) {   // the opening: the Ball arrives last, popping in at the serve spot
    const bt = introT - INTRO_BALL_AT;
    ballMesh.visible = ballMesh.visible && bt > 0;
    ballMesh.scale.setScalar(Math.max(0.001, easeOutBack(bt / INTRO_BALL_POP)) * ballMesh.scale.x);
  }
  if (ballHalo) {
    ballHalo.visible = glowOn && ballMesh.visible && !ball.dull;
    ballHalo.position.copy(ballMesh.position);
    ballHalo.material.color.copy(ballMesh.material.color);
    ballHalo.scale.setScalar(ball.smash ? 3.2 * ballMesh.scale.x : 2.2 * ballMesh.scale.x);
  }
  if (live && phase === 'rally') { trail.unshift([ball.x, ball.z]); trail.length = Math.min(trail.length, 14); }
  if (phase !== 'rally') trail.length = 0;
  ghosts.forEach((g, i) => {
    const h = trail[(i + 1) * 2];
    g.visible = trailOn && !!h && ballMesh.visible;
    if (h) { g.position.set(h[0], 0.45, h[1]); g.scale.setScalar(0.85 - i * 0.1); }
    g.material.color.copy(ball.smash ? C('orange') : ball.dull ? C('muted') : C('foreground'));
    g.material.opacity = (0.35 - i * 0.05) * (ball.smash ? 1.8 : 1) * Math.min(1, Math.hypot(ball.vx, ball.vz) / 20);   // a Smashed Ball's trail burns brighter
  });

  // ripples, sparks, dust
  for (const ring of ripples) {
    if (live) ring.userData.age = Math.min(1, ring.userData.age + dt * 3);
    const a = ring.userData.age;
    ring.scale.setScalar(0.5 + a * ring.userData.size * 2.5 || 0.001);
    ring.material.opacity = a < 1 ? (1 - a) * 0.8 : 0;
  }
  const d = partData;
  if (live) for (let i = 0; i < d.n; i++) {
    if (d.life[i] <= 0) { d.pos[i * 3 + 1] = -50; continue; }
    d.life[i] -= dt;
    d.vel[i * 3 + 1] -= 9 * dt;
    for (let k = 0; k < 3; k++) d.pos[i * 3 + k] += d.vel[i * 3 + k] * dt;
    if (d.pos[i * 3 + 1] < 0.05) { d.pos[i * 3 + 1] = 0.05; d.vel[i * 3 + 1] *= -0.4; }
    const f = Math.max(0, d.life[i] / d.max[i]);
    _tmp.copy(d.base[i]).multiplyScalar(DARK ? Math.sqrt(f) * 1.8 : 1);   // fading slowly at first, so a spark stays orange, not brown
    d.col[i * 3] = _tmp.r; d.col[i * 3 + 1] = _tmp.g; d.col[i * 3 + 2] = _tmp.b;
    if (!DARK && f < 0.05) d.pos[i * 3 + 1] = -50;
  }
  parts.geometry.attributes.position.needsUpdate = true;
  parts.geometry.attributes.color.needsUpdate = true;
  if (live) {
    const dp = dust.geometry.attributes.position.array;
    for (let i = 0; i < dp.length; i += 3) { dp[i] += dt * 0.3; dp[i + 1] += Math.sin(clockT + i) * dt * 0.05; if (dp[i] > HALF_W) dp[i] = -HALF_W; }
    dust.geometry.attributes.position.needsUpdate = true;
  }
  // the Backdrop steps only while the Ball is in play, faster with each Smash; gone on the end screens
  // it flows only while the Ball is in play, easing faster with each Smash and settling during a Serve
  const every = BACKDROP_EVERY[smashes >= 3 ? 2 : smashes >= 1 ? 1 : 0];
  if (state !== 'paused') {
    backdropRate = THREE.MathUtils.damp(backdropRate, inPlay() && phase === 'rally' ? 1 / every : 0, 2.5, dt);
    backdropFrame = (backdropFrame + backdropRate * dt) % 8;
    backdropIn = Math.min(1, backdropIn + dt * 1.2);
  }
  const u = backdrop.material.uniforms;
  u.stage.value = backdropStage; u.frame.value = backdropFrame;
  backdrop.userData.fade = THREE.MathUtils.damp(backdrop.userData.fade ?? 1, state === 'over' || state === 'won' ? 0 : 1, 4, dt);
  u.fade.value = backdrop.userData.fade * backdropIn * backdropIn;
}

