'use strict';

// ---------- the sky: the Court floats over a starfield ----------
// Stars far below, of every size and brightness, drifting at speeds by depth (near ones faster) and
// twinkling; now and then a comet. Its randomness is Math.random: it must not move the game's seeded rounds.
const SKY_W = 130, SKY_NEAR = -28, SKY_FAR = -75;
let stars, comets = [], cometWait = 6;
function buildSky() {
  const N = 3200, pos = new Float32Array(N * 3), tint = new Float32Array(N * 3), info = new Float32Array(N * 4);
  const base = DARK ? C('foreground').lerp(new THREE.Color('#ffffff'), 0.45) : C('foreground');
  const hues = ['blue', 'yellow', 'cyan', 'orange', 'red'].map(C);
  for (let i = 0; i < N; i++) {
    const depth = Math.random();                                     // 0 near, 1 far
    pos[i * 3] = (Math.random() * 2 - 1) * SKY_W;
    pos[i * 3 + 1] = THREE.MathUtils.lerp(SKY_NEAR, SKY_FAR, depth);
    pos[i * 3 + 2] = THREE.MathUtils.lerp(-150, 70, Math.random());
    const m = Math.pow(Math.random(), 3.2);                          // magnitude: most faint, a few bright
    const c = Math.random() < 0.3 ? base.clone().lerp(hues[Math.floor(Math.random() * hues.length)], 0.45) : base.clone();
    tint.set([c.r, c.g, c.b], i * 3);
    info.set([
      0.8 + m * 3.6 + (Math.random() < 0.01 ? 1.6 : 0),               // size in pixels
      0.18 + 0.82 * Math.min(1, m * 1.4 + Math.random() * 0.25),      // brightness
      THREE.MathUtils.lerp(1.1, 0.25, depth),                         // drift speed
      Math.random() * 6.283,                                          // twinkle phase
    ], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  g.setAttribute('info', new THREE.BufferAttribute(info, 4));
  stars = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: DARK ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { time: { value: 0 }, pr: { value: renderer.getPixelRatio() }, light: { value: DARK ? 0 : 1 } },
    vertexShader: `attribute vec3 tint; attribute vec4 info; uniform float time, pr;
      varying vec3 vC; varying float vB;
      void main() {
        vec3 p = position;
        p.x = mod(p.x + info.z * time + ${SKY_W.toFixed(1)}, ${(SKY_W * 2).toFixed(1)}) - ${SKY_W.toFixed(1)};
        float tw = 0.75 + 0.25 * sin(time * (0.8 + fract(info.w * 7.3) * 3.0) + info.w);
        vB = info.y * tw; vC = tint;
        gl_PointSize = info.x * pr * (0.9 + 0.1 * tw);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float light; varying vec3 vC; varying float vB;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        a = (a * a + smoothstep(0.18, 0.0, d)) * 0.8 * vB;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vC, min(1.0, a * (light > 0.5 ? 0.8 : 1.0)));
        #include <colorspace_fragment>
      }`,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -3;
  scene.add(stars);
}

function makeCometTexture() {
  const t = canvasTexture(256, 32);
  const { ctx } = t;
  const along = ctx.createLinearGradient(0, 0, 256, 0);
  along.addColorStop(0, 'rgba(255,255,255,0)'); along.addColorStop(0.75, 'rgba(255,255,255,0.35)'); along.addColorStop(0.93, 'rgba(255,255,255,1)');
  along.addColorStop(1, 'rgba(255,255,255,0)');   // soft rounded-off end tucked under the head, not a square cut
  ctx.fillStyle = along; ctx.fillRect(0, 0, 256, 32);
  ctx.globalCompositeOperation = 'destination-in';   // taper across: thin at the tail, full at the head
  const across = ctx.createLinearGradient(0, 0, 0, 32);
  across.addColorStop(0, 'rgba(255,255,255,0)'); across.addColorStop(0.5, 'rgba(255,255,255,1)'); across.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = across; ctx.fillRect(0, 0, 256, 32);
  t.texture.needsUpdate = true;
  return t.texture;
}

function spawnComet() {
  let comet = comets.find(c => !c.group.visible);
  if (!comet) {
    if (comets.length >= 2) return;
    const colour = DARK ? C('foreground').lerp(C('cyan'), 0.3).lerp(new THREE.Color('#ffffff'), 0.4) : C('foreground');
    const blending = DARK ? THREE.AdditiveBlending : THREE.NormalBlending;
    const group = new THREE.Group();
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(-0.5, 0, 0), new THREE.MeshBasicMaterial({
      map: comets.texture ??= makeCometTexture(), color: colour, transparent: true, depthWrite: false, blending, fog: false }));
    tail.rotation.x = -Math.PI / 2;
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color: colour, transparent: true, depthWrite: false, blending, fog: false }));
    tail.renderOrder = -3; head.renderOrder = -2.5;   // head after its tail, still before the floor (-2)
    group.add(tail, head);
    scene.add(group);
    comet = { group, tail, head };
    comets.push(comet);
  }
  // from beyond one side of the view across to the other, so it shows either side of the Court
  const from = Math.random() < 0.5 ? -1 : 1, y = THREE.MathUtils.lerp(-32, -50, Math.random());
  const angle = (from < 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.9, speed = 7 + Math.random() * 6;
  Object.assign(comet, { age: 0, life: 150 / speed, speed, angle,
    length: 12 + Math.random() * 14, width: 0.55 + Math.random() * 0.5 });
  comet.group.position.set(from * 75, y, THREE.MathUtils.lerp(-80, 5, Math.random()));
  comet.group.rotation.y = angle;
  comet.tail.scale.set(comet.length, comet.width, 1);
  comet.head.scale.setScalar(comet.width * 4);
  comet.group.visible = true;
}

function drawSky(dt) {
  stars.material.uniforms.time.value = clockT;
  stars.material.uniforms.pr.value = renderer.getPixelRatio();
  cometWait -= dt;
  if (cometWait <= 0) { spawnComet(); cometWait = 9 + Math.random() * 16; }
  for (const c of comets) {
    if (!c.group.visible) continue;
    c.age += dt;
    if (c.age >= c.life) { c.group.visible = false; continue; }
    c.group.position.x += Math.cos(c.angle) * c.speed * dt;
    c.group.position.z -= Math.sin(c.angle) * c.speed * dt;
    const fade = Math.min(1, c.age / 0.4, (c.life - c.age) / 0.8);
    c.tail.material.opacity = fade * (DARK ? 0.75 : 0.45);
    c.head.material.opacity = fade * (DARK ? 0.9 : 0.5);
  }
}

