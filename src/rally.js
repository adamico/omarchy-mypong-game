'use strict';

const SERVE_DX = 7.5, SMASH_STEP = 3.75, MAX_DX = 120, STAGGER_DX = SERVE_DX + 3 * SMASH_STEP;
const SMASH_GAIN = [0, 0.5, 1, 1.5];
const PLAYGROUND_MAX_STEPS = 20;
const BLOCK_FACTOR = 0.5;
const RETURN_MAX_ANGLE = Math.PI / 3;
const RETURN_DY = [-15, -10, -5, -1.25, 1.25, 5, 10, 15];
const ENGLISH = 0.5, ENGLISH_CLAMP = 15;

// x held between lo and hi.
const between = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// The angle a Plain Return puts on the Ball along the face, from the segment it struck (0 top to 7 bottom) and
// the Paddle's speed along the Court (its English).
const englishOnFace = (segment, paddleVz) => between(RETURN_DY[segment] + paddleVz * ENGLISH, -ENGLISH_CLAMP, ENGLISH_CLAMP);

// The Ball's speed along the Court for a Return leaving at `across` speed across it, `onFace` along a face
// turned by `faceAngle`: only the angle changes, held within RETURN_MAX_ANGLE of straight across (ADR-0011).
const returnVz = (across, onFace, faceAngle = 0) =>
  across * Math.tan(between(Math.atan2(onFace, across) + faceAngle, -RETURN_MAX_ANGLE, RETURN_MAX_ANGLE));

// A Rally's rules: its Speed steps and speed (ADR-0008), its Rally length and each player's Returns, the Fire
// look and a Block's slowness, and every Return's kind and outgoing Ball. Players are indexes: 0 is cyan, on
// the left, returning towards +x; 1 is orange. Each call returns an outcome for the caller's sound and juice.
function newRally() {
  let steps = 0, speed = SERVE_DX, length = 0, returns = [0, 0], smashed = false, blocked = false;
  const setSteps = (n) => { steps = n; speed = Math.min(SERVE_DX + steps * SMASH_STEP, MAX_DX); };
  const fastEnough = () => speed >= STAGGER_DX - 0.01;
  const staggers = () => smashed && fastEnough();
  const counted = (player) => { length++; returns[player]++; };
  return {
    get steps() { return steps; },
    get speed() { return speed; },
    get length() { return length; },
    get returns() { return [...returns]; },
    get smashed() { return smashed; },
    get blocked() { return blocked; },
    // A Smash now would Stagger whatever meets it with a Plain Return or a Paddle's side.
    get smashesStagger() { return fastEnough(); },
    // The Ball as it flies now would Stagger a Paddle meeting it with a Plain Return or its side.
    get staggers() { return staggers(); },

    // A new Serve: no Returns yet and no look; a Match starts again from a Serve's speed, the Playground keeps
    // the speed it was set to.
    serve(keepSpeed) {
      length = 0; returns = [0, 0]; smashed = false; blocked = false;
      if (!keepSpeed) setSteps(0);
    },

    // The Playground's speed, set by hand in Speed steps; returns the Rally's new speed.
    setSteps(n) {
      setSteps(between(n, 0, PLAYGROUND_MAX_STEPS));
      return speed;
    },

    // The Ball met a Playground end Wall: the look ends and the Rally length starts again; it goes back at the
    // Rally's speed, returned.
    wallBounce() {
      length = 0; returns = [0, 0]; smashed = false; blocked = false;
      return speed;
    },

    // The Ball left the Court: the Fire look ends.
    ballLeft() { smashed = false; },

    // `player`'s Paddle touched the Ball with its side: a Return that never speeds the Rally up (ADR-0013).
    sideTouch(player) {
      const outcome = { staggers: staggers() };
      smashed = false; blocked = false;
      counted(player);
      return outcome;
    },

    // `player`'s Paddle met the Ball on its face, `at` along it (-1 top end to 1 bottom end), `swinging` in a
    // Swing's forward swing with its face turned `face` (-1 or 1) after a wind-up of `wound`, moving along
    // the Court at `paddleVz`, its face turned by `faceAngle`; the Ball came at `incoming` across the Court.
    // The forward swing Smashes off the Backward half and Blocks off the Forward half (ADR-0012).
    faceReturn({ player, at, swinging = false, face = 0, wound = 0, paddleVz = 0, faceAngle = 0, incoming = speed }) {
      const kind = !swinging ? 'plain' : (Math.sign(at) || face) === face ? 'smash' : 'block';
      const outcome = { kind, staggers: kind === 'plain' && staggers(), wound: 0 };
      smashed = false; blocked = false;
      let across, onFace = 0;
      if (kind === 'plain') {
        across = speed;
        onFace = englishOnFace(between(Math.floor((at + 1) / 2 * 8), 0, 7), paddleVz);
      } else if (kind === 'smash') {
        outcome.wound = wound || 1;
        setSteps(steps + SMASH_GAIN[outcome.wound]);
        across = speed;
        smashed = true;
      } else {
        across = Math.max(SERVE_DX, incoming * BLOCK_FACTOR);
        blocked = true;
      }
      outcome.vx = (player === 0 ? 1 : -1) * across;
      outcome.vz = returnVz(across, onFace, faceAngle);
      counted(player);
      return outcome;
    },
  };
}

if (typeof module !== 'undefined') module.exports = { newRally, englishOnFace, returnVz, SERVE_DX, SMASH_STEP, STAGGER_DX, MAX_DX, SMASH_GAIN, BLOCK_FACTOR, PLAYGROUND_MAX_STEPS, RETURN_MAX_ANGLE };
