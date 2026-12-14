'use strict';

// =============================================================================
// THE FRAME, PART TWO: screens, rounds and the loop. Keep it.
// =============================================================================
$('best').textContent = best === null ? '—' : formatScore(best);

function show(next) {
  state = next;
  for (const id of ['title', 'paused', 'over', 'help']) $(id).classList.toggle('show', id === next || (id === 'over' && next === 'won'));
  $('attract-prompt').classList.toggle('show', next === 'attract');
}

// as: 'playing', or 'attract' for Attract mode
function startRound(as = 'playing') {
  _reseed();
  reset();
  _stepPressed.clear();               // the key that started the round is not its first move
  _stepClicks.clear();
  show(as);
  sound(440, 0.12, 'square', 880);
}

function endRound(won, { title, detail } = {}) {
  if (state !== 'playing') return;
  // A first round that scored nothing sets no best worth cheering.
  const isBest = BEST_IS === 'lower' ? won && (best === null || score < best) : score > (best ?? 0);
  if (isBest) { best = score; saved.set('best', best); $('best').textContent = formatScore(best); }
  $('over-title').textContent = title ?? (won ? 'YOU WIN' : 'GAME OVER');
  $('over-detail').textContent = detail ?? `Score ${formatScore(score)}`;
  $('over-best').textContent = isBest ? 'New best!' : '';
  show(won ? 'won' : 'over');
}

for (const line of document.querySelectorAll('.leave')) line.hidden = history.length <= 1;

// The loop: keys → fixed-step simulation → draw → render. Game rules never run in draw.
const STEP = 1 / 120, _clock = new THREE.Clock();
let _accumulator = 0;

// The fixed steps of play this frame's time is worth, while a round or Attract mode runs.
function _runSteps(dt) {
  _accumulator += dt;
  for (let steps = 0; _accumulator >= STEP && steps < 12 && inPlay(); steps++) {
    _inStep = true;
    update(STEP);
    _inStep = false;
    _stepPressed.clear();
    _stepClicks.clear();
    _accumulator -= STEP;
  }
}

function frame() {
  const dt = Math.min(_clock.getDelta(), 0.1);       // a hidden window must not leap ahead

  if (wasPressed('mute')) { _muted = !_muted; saved.set('muted', _muted); notice(_muted ? 'SOUND OFF' : 'SOUND ON'); }
  if (wasPressed('glow')) { glowOn = !glowOn; saved.set('glow', glowOn); notice(glowOn ? 'GLOW ON' : 'GLOW OFF'); }
  if (wasPressed('trail')) { trailOn = !trailOn; saved.set('trail', trailOn); notice(trailOn ? 'TRAIL ON' : 'TRAIL OFF'); }
  if (state === 'attract') {
    attractInput([..._pressed], _clicks.size > 0);
    if (state === 'attract') _runSteps(dt);   // a key that left it acts on nothing else this frame
  } else if (state === 'help') {
    if (_pressed.size) show(_helpFrom);
  } else if (wasPressed('help') && state !== 'playing') {
    _helpFrom = state;
    show('help');
  } else if ((state === 'title' || state === 'over' || state === 'won') && wasPressed('pause') && history.length > 1) {
    history.back();                                      // back to Game Vibes, which opened the game
  } else if (state === 'title' || state === 'over' || state === 'won') {
    const kept = typeof screenInput === 'function' && [..._pressed].some(code => screenInput(code));
    if (!kept && state !== 'title' && (wasPressed('action') || wasClicked(0))) startRound();   // the title starts only on 1, 2 or 3
    if (state === 'title') attractIdle(dt, _pressed.size > 0 || _clicks.size > 0);
  } else if (state === 'paused') {
    if (wasPressed('pause')) show('playing');
    else if (wasPressed('leave') && history.length > 1) history.back();   // back to Game Vibes, mid-round
    else if (wasPressed('title')) toTitle();                               // back to the title screen
  } else if (wasPressed('pause')) {
    show('paused');
  } else {
    _runSteps(dt);
  }
  if (!inPlay()) { _accumulator = 0; _stepPressed.clear(); _stepClicks.clear(); }
  _pressed.clear();
  _clicks.clear();

  if (typeof draw === 'function') draw(dt, _accumulator / STEP);
  $('score').textContent = formatScore(score);
  shake = Math.max(0, shake - dt);
  const shakeX = (Math.random() - 0.5) * shake, shakeY = (Math.random() - 0.5) * shake;
  camera.position.x += shakeX;
  camera.position.y += shakeY;
  scene.traverse(o => { if (o.userData.glow) o.visible = glowOn; });
  if (composer) composer.render(); else renderer.render(scene, camera);
  camera.position.x -= shakeX;
  camera.position.y -= shakeY;
}

build();
if (typeof resized === 'function') resized();
reset();
renderer.setAnimationLoop(frame);
