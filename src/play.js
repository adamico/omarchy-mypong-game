'use strict';

// Puts everything back for a new Match, or a new Playground or Attract mode run.
function reset() {
  match = PLAYGROUND() ? null : newMatch();
  backdropStage = -1;
  rally = newRally();
  court = newCourt(rally, { endWalls: PLAYGROUND() });
  serveTo = -1;
  for (const p of paddles) releasePaddle(p, true);
  ball = { x: 0, z: 0, vx: 0, vz: 0 };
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

// A Paddle let go of, as a Match starts (`toMiddle`) or a Playground side changes hands: the Paddle stopped with
// no Stroke left over, its input cleared and its side's CPU opponent built afresh. A new Match also forgets its
// view's juice; a side changing hands keeps it. The Court keeps a side changing hands in play, so a Ball resting
// against it stays one Side touch.
function releasePaddle(p, toMiddle) {
  if (toMiddle) {
    p.reset();
    Object.assign(viewOf(p), { squash: 0, give: 0, stagFlash: 0, knockAt: -1 });
  } else p.release();
  inputs[sideIndex(p)] = newInput();
  cpus[sideIndex(p)] = cpuBuild(sideIndex(p));
}

function showMode() {
  const pg = PLAYGROUND();
  $('attract-levels').classList.toggle('show', ATTRACT());
  if (ATTRACT()) paddles.forEach((p, i) => {
    const el = $(`attract-level${i}`);
    el.textContent = cpuLevelText(i);
    el.style.color = '#' + paddleViews[i].colour.getHexString();
  });
  $('mode').textContent = ATTRACT() ? 'ATTRACT MODE' : players === 1 ? `CPU ${cpuLabel()}` : players !== 3 ? ''
    : `PLAYGROUND · CYAN ${ctrl[0].toUpperCase()} · ORANGE ${ctrl[1].toUpperCase()} · CPU ${cpuLabel()}`;
  $('pg').textContent = pg ? '1 / 2 switch a side (player, CPU, empty) · D CPU level · R serve again · − + Rally speed · H hitboxes · X back to the title' : '';
  paddleViews.forEach((view, i) => { view.group.visible = ctrl[i] !== 'off'; });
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
  ball.x = ball.px = 0; ball.z = ball.pz = 0; ball.vx = 0; ball.vz = 0;
  rally.serve(PLAYGROUND());
  trail = [];
}

function launch() {
  phase = 'rally';
  ball.vx = serveTo * rally.speed;
  ball.vz = (0.6 + random() * 3.1) * (random() < 0.5 ? -1 : 1);
  sound(660, 0.08, 'square', 990, 0.08);
}

// Reads each player's keys and mouse into their side's input: a lone player takes both sets of keys, two players
// split them (W S + Space, the arrows + Enter). A CPU side takes the input its CPU opponent returns, shown the
// Court for a step of dt.
function readInput(dt) {
  const solo = ctrl.filter(c => c === 'player').length === 1;
  paddles.forEach((p, i) => {
    const input = inputs[i];
    if (ctrl[i] === 'cpu') {
      Object.assign(input, cpus[i].think({ ball, me: p, opponent: paddles[1 - i], rally, inRally: phase === 'rally' }, dt));
      return;
    }
    input.dir = 0; input.fire = false; input.aim = undefined;
    if (ctrl[i] !== 'player') return;
    const left = solo || i === 0, right = solo || i === 1;
    input.dir = ((left && isHeld('s')) || (right && isHeld('adown')) ? 1 : 0) - ((left && isHeld('w')) || (right && isHeld('aup')) ? 1 : 0);
    input.fire = (left && isHeld('fire1')) || (right && isHeld('fire2'));
    if (mouseFor && playerNumber(i) === mouseFor) {
      input.fire ||= mouseHeld;
      if (input.dir) mouseLive = false;
      else if (locked()) {
        const moved = lockZ - (input.lastAim ?? lockZ);
        input.dir = Math.abs(moved) > 0.03 ? Math.sign(moved) : 0;
        input.aim = input.lastAim = lockZ;
      } else if (mouseLive) {
        const hit = pickPlane(0.45);
        if (hit) {
          const aim = THREE.MathUtils.clamp(hit.z, -PADDLE_MAX_Z, PADDLE_MAX_Z), moved = aim - (input.lastAim ?? aim);
          input.dir = Math.abs(moved) > 0.03 ? Math.sign(moved) : 0;
          input.aim = input.lastAim = aim;
        }
      }
    }
  });
}

// A Paddle's step (paddle.js), with the Sound effects its Stroke reports.
function paddleUpdate(p, dt) {
  const { began, stepped, swung } = p.step(inputOf(p), dt);
  if (began) sound(170, 0.06, 'sawtooth', 240, 0.05);
  if (stepped) sound(170 + stepped * 40, 0.04, 'sawtooth', 240 + stepped * 40, 0.04);
  if (swung) noise(0.08, 0.08, 4000);
}

// One rules step. It first keeps where things were, so draw() can blend towards the new spot by how far the
// frame is into the next step: motion is smooth at any refresh rate instead of jumping 0, 1 or 2 steps a frame.
// It advances rulesT, the rules' own clock, so nothing in the rules reads the drawing's clockT.
function update(dt) {
  rulesT += dt;
  ball.px = ball.x; ball.pz = ball.z;
  for (const p of paddles) p.hold();
  if (wasPressed('mouse')) toggleMouse();
  if (PLAYGROUND() && playgroundKeys()) return;
  if (hitstop > 0) { hitstop -= dt; return; }
  cpuTick(dt);
  if (introT < INTRO_T) introStep(dt);
  readInput(dt);
  const formed = introT >= INTRO_PADDLE_AT + INTRO_PADDLE_POP + INTRO_PADDLE_GROW;
  paddles.forEach((p, i) => { if (ctrl[i] !== 'off' && formed) paddleUpdate(p, dt); });
  if (phase === 'serve') {
    phaseT -= dt;
    if (phaseT <= 0) launch();
  } else if (phase === 'rally') {
    playCourt(dt);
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
    paddles.forEach((p, i) => { if (ctrl[i] !== 'off') burst(p.side * PADDLE_X, p.z, 10, paddleViews[i].colour, 3); });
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
    releasePaddle(paddles[i], false);
    notice(`${i ? 'ORANGE' : 'CYAN'}: ${ctrl[i].toUpperCase()}`);
    tagT[i] = INTRO_T;
    showMode();
  }
  if (wasPressed('reserve')) {
    const humans = [0, 1].filter(i => ctrl[i] === 'player');
    serveTo = humans.length === 1 ? paddles[humans[0]].side : random() < 0.5 ? -1 : 1;
    rally.setSteps(0);
    newServe(); showMode();
  }
  const step = (wasPressed('faster') ? 1 : 0) - (wasPressed('slower') ? 1 : 0);
  if (step) {
    const speed = rally.setSteps(rally.steps + step);
    if (phase === 'rally' && !rally.blocked) ball.vx = Math.sign(ball.vx) * speed;
    notice(`SPEED ${fmtSteps(rally.steps)}${rally.smashesStagger ? ' · SMASHES STAGGER' : ''}`);
    showMode();
  }
  if (wasPressed('level')) {
    cycleCpuLevel();
    paddles.forEach((p, i) => { cpus[i] = cpuBuild(i); });
    showMode();
  }
  if (wasPressed('hitbox')) { showHitboxes = !showHitboxes; notice(showHitboxes ? 'HITBOXES ON' : 'HITBOXES OFF'); showMode(); }
  if (wasPressed('exit')) { toTitle(); return true; }
  return false;
}

// One step of the Ball on the Court, the Paddles that are off taking no part, with the sound and juice of
// every event: the Court rules what happens (court.js), this plays it.
function playCourt(dt) {
  for (const e of court.step(ball, paddles.filter((p, i) => ctrl[i] !== 'off'), dt)) {
    if (e.type === 'wall') {
      sound(240, 0.045, 'square', 200, 0.07);
      ripple(e.x, e.z, 0.8);
    } else if (e.type === 'endWall') {
      sound(200, 0.06, 'square', 160, 0.08);
      ripple(e.side * HALF_W, e.z, 1);
    } else if (e.type === 'return') playReturn(e);
    else if (e.type === 'sideTouch') playSideTouch(e);
    else if (e.type === 'stagger') {
      viewOf(e.paddle).stagFlash = STAGGER_T;
      sound(90, 0.45, 'square', 55, 0.12); shake = Math.max(shake, 0.5);
    } else if (e.type === 'left') miss(e.side);
  }
}

// The sound and juice of a Return off a Paddle's face, and a CPU side's CPU opponent told of it. A Smash catches
// for a blink only, and cracks before its boom, or the boom is heard as arriving after the hit.
function playReturn(event) {
  const { paddle: p, kind, wound, x, z } = event, view = viewOf(p);
  cpuTouched(event);
  if (kind === 'plain') {
    shake = Math.max(shake, 0.25); view.squash = 1;
    sound(330 * Math.pow(2, Math.min(rally.steps, 24) / 6), 0.07, 'square', undefined, 0.1);
    burst(x, z, 10, view.colour, 5);
  } else if (kind === 'smash') {
    hitstop = SMASH_HITSTOP; shake = Math.max(shake, 0.4 + wound * 0.2); view.squash = 1 + wound * 0.3;
    sound(1500, 0.045, 'square', 600, 0.14); noise(0.05, 0.32, 9000);
    sound(170, 0.2, 'sawtooth', 60, 0.13); noise(0.16, 0.14, 2500);
    burst(x, z, 15 + wound * 15, C('orange'), 7 + wound * 3);
  } else {
    view.give = 1;
    noise(0.15, 0.22, 350); sound(150, 0.16, 'triangle', 70, 0.12);
  }
  ripple(x, z, kind === 'smash' ? 2.2 : 1.2);
}

// The knock of a Side touch, at most every 0.1 s however long the Ball stays against the Paddle; a CPU side's
// CPU opponent is told of the first.
function playSideTouch(event) {
  const { paddle: p, first, x, z } = event;
  if (first) cpuTouched(event);
  const view = viewOf(p);
  if (rulesT - view.knockAt <= 0.1) return;
  view.knockAt = rulesT;
  noise(0.05, 0.16, 1400); sound(260, 0.04, 'triangle', 200, 0.08);
  ripple(x, z, 0.6);
  view.squash = Math.max(view.squash, 0.5);
}

// A Court touch of a CPU side's Paddle, handed to its CPU opponent.
function cpuTouched(event) {
  const i = sideIndex(event.paddle);
  if (ctrl[i] === 'cpu') cpus[i].touched(event);
}

// Every CPU side told a Rally of a Match ended past player `loser` (an Ace if `ace`): a change of an Adaptive
// level is told after a delay, except in Attract mode, where the side tags show it.
function cpuRalliesOver(loser, ace) {
  cpus.forEach((cpu, i) => {
    if (ctrl[i] !== 'cpu') return;
    const change = cpu.rallyOver(loser === i, ace);
    if (change && !ATTRACT()) cpuTell(`CPU ${loser === i ? 'STEPS UP' : 'EASES OFF'}: ${change.now}`);
  });
  showMode();
}

// The Ball left the Court past side s: the Match scores it, and the jingle and sparks tell whom it went for.
function miss(s) {
  const loser = s < 0 ? 0 : 1, winner = 1 - loser;
  const youLost = players === 1 && loser === 0;
  phase = 'out'; phaseT = OUT_PAUSE;
  const { ace, earned } = match.ballLeft(loser, rally.returns);
  cpuRalliesOver(loser, ace);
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
  burst(s * (HALF_W + 0.4), ball.z, 50, paddleViews[winner].colour, 10);
  rally.ballLeft();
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

