'use strict';

// =============================================================================
// THE FRAME, PART ONE: what the game builds on. Keep it; change only ACTIONS, the camera,
// the lights and the fog. The game may use: renderer, scene, camera, sun, fitCamera, saved,
// FIXED_SEED, random, isHeld, wasPressed, pointer, wasClicked, pick, pickPlane, sound, noise,
// score, best, state, shake, $. Names starting with _ are the frame's alone.
// =============================================================================

// omarchy-games-vibes-launch opens the game as index.html#palette=<the current theme as JSON>, and
// `omarchy agent look page --theme` does the same for another theme. #seed=1 replays the same round.
function launchParam(name) {
  return new URLSearchParams(location.hash.slice(1)).get(name);
}

function themed(fallback) {
  let current = {};
  try { current = JSON.parse(launchParam('palette') ?? '{}'); } catch {}
  const palette = { ...fallback };
  for (const key of Object.keys(fallback)) {
    const value = current[key];
    if (key === 'mode' ? value === 'light' || value === 'dark' : /^#[0-9a-f]{6}$/i.test(value ?? '')) palette[key] = value;
  }
  return palette;
}

for (const [key, value] of Object.entries(PALETTE)) document.documentElement.style.setProperty(`--${key}`, value);

// Saved data. Storage can fail or hold junk; the game must still run.
const saved = {
  get(key, fallback) { try { const v = JSON.parse(localStorage.getItem(`omarchy-game:${NAME}:${key}`)); return v ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`omarchy-game:${NAME}:${key}`, JSON.stringify(value)); } catch {} },
  remove(key) { try { localStorage.removeItem(`omarchy-game:${NAME}:${key}`); } catch {} },
};

// Seeded randomness, so #seed=1 plays the same round on every run.
const FIXED_SEED = launchParam('seed') !== null;
let _seed = Number(launchParam('seed') ?? Date.now()) >>> 0;
function random() {
  _seed = (_seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), _seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// with #seed, every round starts from it, whatever played before (Attract mode draws from it too)
function _reseed() { if (FIXED_SEED) _seed = Number(launchParam('seed')) >>> 0; }

// Without WebGL nothing can draw, so say so in the window rather than show a title screen that never starts.
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (error) {
  for (const screen of document.querySelectorAll('.screen, #hud')) screen.remove();
  document.body.insertAdjacentHTML('beforeend', '<div class="screen show"><div><h1>NO 3D</h1><p>This game needs WebGL, and the browser could not start it on this computer.</p><p class="dim"></p></div></div>');
  document.querySelector('.screen .dim').textContent = error.message;
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.background);
scene.fog = new THREE.Fog(PALETTE.background, 80, 160);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);

// Lit this way, a MeshStandardMaterial shows close to its PALETTE colour in dark and light themes alike.
const _light = PALETTE.mode === 'light';
scene.add(new THREE.HemisphereLight('#ffffff', PALETTE.background, _light ? 0.7 : 0.9));
const sun = new THREE.DirectionalLight('#ffffff', _light ? 1.2 : 1.5);
sun.position.set(6, 15, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 50 });
scene.add(sun);

// Aim the camera down at a width × depth area around target, tilted from the horizontal, and back it
// off until all four corners of the area are inside the window with a margin. Call it from resized().
function fitCamera(width, depth, { tilt = 0.9, target = [0, 0, 0], margin = 0.9 } = {}) {
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.Vector3(target[0] + x * width / 2, target[1], target[2] + z * depth / 2));
  const place = distance => {
    camera.position.set(target[0], target[1] + distance * Math.sin(tilt), target[2] + distance * Math.cos(tilt));
    camera.lookAt(...target);
    camera.updateMatrixWorld();
  };
  const fits = () => corners.every(corner => {
    if (corner.clone().applyMatrix4(camera.matrixWorldInverse).z >= 0) return false;   // behind the camera
    const p = corner.clone().project(camera);
    return Math.abs(p.x) <= margin && Math.abs(p.y) <= margin;
  });
  let near = 0.5, far = 1000;
  for (let i = 0; i < 40; i++) {
    const distance = (near + far) / 2;
    place(distance);
    if (fits()) far = distance; else near = distance;
  }
  place(far);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (typeof resized === 'function') resized();
});

// Keys. isHeld() is what is down now. wasPressed() is what went down since it was last asked: once per
// frame for the screens, and once per simulation step inside update(), so a press is never lost or doubled.
const ACTIONS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  action: ['Space', 'Enter'], fire1: ['Space', 'ShiftLeft', 'KeyF'], fire2: ['Enter', 'ShiftRight', 'NumpadEnter', 'Numpad0'],
  w: ['KeyW'], s: ['KeyS'], aup: ['ArrowUp'], adown: ['ArrowDown'], one: ['Digit1', 'Numpad1'], two: ['Digit2', 'Numpad2'], three: ['Digit3', 'Numpad3'],
  reserve: ['KeyR'], slower: ['Minus', 'NumpadSubtract'], faster: ['Equal', 'NumpadAdd'], exit: ['KeyX', 'Backspace'], hitbox: ['KeyH'], glow: ['KeyG'], trail: ['KeyL'], title: ['KeyT'], pause: ['Escape', 'KeyP'], leave: ['KeyQ'], mute: ['KeyM'], help: ['Slash'], mouse: ['Digit0', 'KeyO'], level: ['KeyD'],
};
const _held = new Set(), _pressed = new Set(), _stepPressed = new Set();
let _inStep = false;
const isHeld = action => ACTIONS[action].some(code => _held.has(code));
const wasPressed = action => ACTIONS[action].some(code => (_inStep ? _stepPressed : _pressed).has(code));
addEventListener('keydown', event => {
  if (Object.values(ACTIONS).flat().includes(event.code)) event.preventDefault();
  const moving = ['left', 'right', 'up', 'down'].some(action => ACTIONS[action].includes(event.code));
  if (!event.repeat || (KEY_REPEAT && moving)) { _pressed.add(event.code); _stepPressed.add(event.code); }
  _held.add(event.code);
  _unlockSound();
});
addEventListener('keyup', event => _held.delete(event.code));
addEventListener('blur', () => _held.clear());

// The mouse, for games that want it. pointer.x/y run -1..1 across the window; wasClicked(button) works
// like wasPressed (0 left, 1 middle, 2 right); pick(objects) is the nearest hit under the pointer, or null.
const pointer = new THREE.Vector2(), _clicks = new Set(), _stepClicks = new Set(), _raycaster = new THREE.Raycaster();
const wasClicked = (button = 0) => (_inStep ? _stepClicks : _clicks).has(button);
renderer.domElement.addEventListener('pointermove', event => pointer.set(event.clientX / innerWidth * 2 - 1, -(event.clientY / innerHeight) * 2 + 1));
renderer.domElement.addEventListener('pointerdown', event => { _clicks.add(event.button); _stepClicks.add(event.button); _unlockSound(); });
renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('mousedown', event => { if (event.target.closest('button')) event.preventDefault(); });  // a clicked button must not keep focus for Space
function pick(objects) {
  _raycaster.setFromCamera(pointer, camera);
  return _raycaster.intersectObjects(objects, true)[0] ?? null;
}
function pickPlane(y = 0) {
  _raycaster.setFromCamera(pointer, camera);
  return _raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
}

// Sound, synthesized so the game stays one file. Browsers allow it only after a key press or click.
let _audio = null, _muted = saved.get('muted', false);
function _unlockSound() {
  try { _audio ??= new AudioContext(); _audio.resume(); } catch {}
}
function sound(freq = 440, seconds = 0.1, type = 'square', slideTo = freq, volume = 0.15) {
  if (_muted || state === 'attract' || _audio?.state !== 'running') return;   // Attract mode is silent
  const t = _audio.currentTime, osc = _audio.createOscillator(), gain = _audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(_audio.destination);
  osc.start(t);
  osc.stop(t + seconds);
}
// Noise for knocks, thuds, explosions and mechanical clicks: lower `tone` sounds duller.
function noise(seconds = 0.15, volume = 0.2, tone = 2000) {
  if (_muted || state === 'attract' || _audio?.state !== 'running') return;   // Attract mode is silent
  const t = _audio.currentTime, buffer = _audio.createBuffer(1, Math.ceil(_audio.sampleRate * seconds), _audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = _audio.createBufferSource(), filter = _audio.createBiquadFilter(), gain = _audio.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = tone;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  source.connect(filter).connect(gain).connect(_audio.destination);
  source.start(t);
}

const $ = id => document.getElementById(id);
let state = 'title', score = 0, best = saved.get('best', null), shake = 0;
let _helpFrom = 'title';

