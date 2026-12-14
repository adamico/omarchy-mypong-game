'use strict';

// ---------- building ----------
function canvasTexture(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const board = { canvas, ctx: canvas.getContext('2d'), texture, paint };
  return board;
}

function makeBoard(w, h, worldW, worldH) {
  const board = canvasTexture(w, h);
  board.mesh = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), new THREE.MeshBasicMaterial({ map: board.texture, transparent: true, depthWrite: false }));
  board.mesh.rotation.x = -Math.PI / 2;
  scene.add(board.mesh);
  return board;
}

let paddleGlowTexture = null;
function makePaddle(side, colour) {
  const group = new THREE.Group();
  const lean = new THREE.Group();          // the Twist turns this one
  group.add(lean);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(PW / 2, PH * 2 - PW, 6, 16), new THREE.MeshStandardMaterial({
    color: colour, emissive: colour, emissiveIntensity: DARK ? 0.055 : 0.015, roughness: 0.3, metalness: 0.15 }));
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  {   // a morph target that pulls the capsule in to a ball as wide as the Paddle: the opening grows it back out
    const geo = body.geometry, pos = geo.attributes.position, half = PH - PW / 2, ball = pos.array.slice();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      ball[i * 3 + 1] = Math.abs(y) > half ? Math.sign(y) * (Math.abs(y) - half) : 0;
    }
    geo.morphAttributes.position = [new THREE.Float32BufferAttribute(ball, 3)];
    geo.morphTargetsRelative = false;
    body.updateMorphTargets();
    body.morphTargetInfluences[0] = 0;
  }
  lean.add(body);
  // a very faint glow around it: a soft capsule lying flat, turning with the Twist
  paddleGlowTexture ??= (() => {
    const g = canvasTexture(64, 256);
    g.ctx.filter = 'blur(10px)';
    g.ctx.fillStyle = '#ffffff';
    g.ctx.beginPath(); g.ctx.roundRect(18, 18, 28, 220, 14); g.ctx.fill();
    g.texture.needsUpdate = true;
    return g.texture;
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(PW + 1.4, PH * 2 + 1.4), new THREE.MeshBasicMaterial({ map: paddleGlowTexture, color: colour,
    transparent: true, opacity: DARK ? 0.22 : 0.12, depthWrite: false, blending: DARK ? THREE.AdditiveBlending : THREE.NormalBlending }));
  glow.rotation.x = -Math.PI / 2;
  glow.userData.glow = true;
  lean.add(glow);
  // the mark: a bright stripe set into the face, in two halves; while the Paddle is turned, the
  // Backward half's lights up (the Smash zone) and the other dims
  const marks = [-1, 1].map(end => {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, PH * 0.74),
      new THREE.MeshStandardMaterial({ color: PALETTE.foreground, emissive: PALETTE.foreground, emissiveIntensity: DARK ? 0.8 : 0.2 }));
    mark.position.set(-side * 0.1, 0.36, end * PH * 0.4);   // on the top edge, toward the face: seen from above
    mark.userData.end = end;
    lean.add(mark);
    return mark;
  });
  group.position.set(side * PADDLE_X, 0.45, 0);
  scene.add(group);
  return { side, colour: new THREE.Color(colour), group, lean, body, marks, z: 0, vz: 0, dir: 0, fire: false, prevFire: false,
    twist: 'upright', step: 0, timer: 0, face: 0, pending: false, squash: 0, give: 0, stagFlash: 0, angle: 0,
    cpu: { plan: 'roll', react: 0 } };
}

function build() {
  buildSky();

  // the Court: a slightly different, clean surface
  courtBase = DARK ? mix('background', 'foreground', 0.018) : mix('background', 'foreground', 0.04);
  courtFloor = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HALF_H * 2), new THREE.MeshBasicMaterial({ color: courtBase.clone() }));
  courtFloor.rotation.x = -Math.PI / 2;
  courtFloor.position.y = FLOOR_Y - 0.01;
  // the Court's slab, its sides showing between the sunk floor and the page below at the open ends
  const slabColour = mix('background', 'foreground', DARK ? 0.07 : 0.12);
  // only its sides: no top or bottom, so the sky shows through the floor
  const slabSide = new THREE.MeshStandardMaterial({ color: slabColour, roughness: 0.8 }), none = new THREE.MeshBasicMaterial({ visible: false });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, FLOOR_Y - PAGE_Y - 0.02, HALF_H * 2),
    [slabSide, slabSide, none, none, slabSide, slabSide]);
  slab.position.y = (FLOOR_Y + PAGE_Y) / 2 - 0.02;
  slab.receiveShadow = true;
  // The floor is semi-transparent: the stars and comets far below show faintly through it. Both are drawn
  // first (renderOrder), so the floor blends over them rather than hiding them by depth.
  courtFloor.material.transparent = true;
  courtFloor.material.opacity = 0.82;
  courtFloor.renderOrder = -2;
  scene.add(slab);
  scene.add(courtFloor);
  // kept faint, but in colour: the line work tinted by the stage's colour, its accents in the colour itself
  const own = ['blue', 'green', 'magenta', 'red'].map(name => C(name));
  const grey = C('foreground');
  const alphas = DARK ? new THREE.Vector2(0.09, 0.2) : new THREE.Vector2(0.16, 0.34);   // blended in linear light: dark needs far less
  backdrop = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HALF_H * 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { stage: { value: 0 }, frame: { value: 0 }, fade: { value: 1 }, grey: { value: grey }, own: { value: own }, alphas: { value: alphas } },
    vertexShader: `varying vec2 vP;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vP = vec2(world.x, world.z) * 10.0;   // the original's scale: a tile every 32 C64 pixels
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    // The same four patterns as tools/backdrop.py, as smooth anti-aliased lines moving continuously.
    fragmentShader: `uniform int stage; uniform float frame; uniform float fade; uniform vec3 grey; uniform vec3 own[4]; uniform vec2 alphas;
      varying vec2 vP;
      const float TAU = 6.2831853;
      // the screen-space size of one unit of the Court, from its continuous position: never from the
      // wrapped tile coordinates, whose jump at every tile seam would smear a line along it
      float px() { return length(fwidth(vP)) * 0.7 + 0.001; }
      // coverage of lines every \`period\` along metric m (which changes \`slope\` per unit at most), \`w\` wide
      float lines(float m, float period, float w, float slope) {
        float d = mod(m, period); d = min(d, period - d);
        float aa = px() * slope * 0.8;
        return 1.0 - smoothstep(w * 0.5 - aa, w * 0.5 + aa, d);
      }
      float dot2(vec2 d, float r) { float aa = px(); return 1.0 - smoothstep(r - aa, r + aa, length(d)); }
      void main() {
        if (fade <= 0.0) discard;
        float f = frame;
        vec2 d = mod(vP, 32.0) - 16.0, e = mod(vP, 16.0) - 8.0;
        float g = 0.0, o = 0.0;
        if (stage == 0) {                       // expanding circles
          float r = length(d);
          g = lines(r - 2.0 * f, 16.0, 1.1, 1.0) * (1.0 - 0.55 * smoothstep(6.0, 22.0, r));
          o = dot2(d, 1.6);
        } else if (stage == 1) {                // expanding diamonds
          float m = abs(d.x) + 2.0 * abs(d.y);
          g = lines(m - 4.0 * f, 32.0, 1.4, 2.2) * (1.0 - 0.5 * smoothstep(8.0, 32.0, m));
          o = dot2(d, 1.6);
        } else if (stage == 2) {                // nested diamonds
          g = lines(abs(d.x) + 2.0 * abs(d.y) - 4.0 * f, 32.0, 1.4, 2.2);
          o = lines(abs(e.x) + 2.0 * abs(e.y) - 2.0 * f, 16.0, 0.9, 2.2) * (1.0 - g);
        } else {                                // breathing nested squares
          g = lines(max(abs(d.x), abs(d.y)) - 2.0 * f, 16.0, 1.1, 1.0);
          float breath = 3.0 - 2.0 * cos(TAU * (f + 0.5) / 8.0);
          float sq = abs(max(abs(e.x), abs(e.y)) - breath);
          float aa = px();
          o = (1.0 - smoothstep(0.45 - aa, 0.45 + aa, sq)) * (1.0 - g);
        }
        float ag = g * alphas.x, ao = o * alphas.y;
        float a = ag + ao * (1.0 - ag);
        if (a < 0.001) discard;
        vec3 lineColour = mix(grey, own[stage], 0.92);
        gl_FragColor = vec4(mix(lineColour, own[stage], ao / a), a * fade);
        #include <colorspace_fragment>
      }`,
  }));
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = FLOOR_Y - 0.005;
  scene.add(backdrop);
  const shadows = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HALF_H * 2), new THREE.ShadowMaterial({ opacity: DARK ? 0.55 : 0.28 }));
  shadows.rotation.x = -Math.PI / 2;
  shadows.position.y = FLOOR_Y + 0.002;
  shadows.receiveShadow = true;
  scene.add(shadows);

  // the Walls
  // the Walls: the foreground toned down, so a pure-white theme does not set them ablaze
  const wallColour = mix('foreground', 'background', 0.3);
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColour, emissive: wallColour, emissiveIntensity: DARK ? 0.08 : 0.05, roughness: 0.4 });
  const lipColour = mix('foreground', 'background', 0.2);
  const lipMat = new THREE.MeshStandardMaterial({ color: lipColour, emissive: lipColour, emissiveIntensity: DARK ? 0.1 : 0.04, roughness: 0.5 });
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 0.8 + WALL_RUN * 2, WALL_TOP - PAGE_Y, 0.8), wallMat);
    wall.position.set(0, (WALL_TOP + PAGE_Y) / 2, s * (HALF_H + 0.4));
    wall.castShadow = wall.receiveShadow = true;
    scene.add(wall);
    // a bright lip along the top, so the Wall's height reads from above
    const lip = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 0.8 + WALL_RUN * 2, 0.06, 0.8), lipMat);
    lip.position.set(0, WALL_TOP + 0.03, s * (HALF_H + 0.4));
    scene.add(lip);
  }
  // the Net: dashes that light up with the Rally length
  const dashGeo = new THREE.BoxGeometry(0.3, 0.12, 0.5);
  for (let z = -HALF_H + 0.5, i = 0; z < HALF_H; z += 1, i++) {
    const dash = new THREE.Mesh(dashGeo, new THREE.MeshStandardMaterial({ color: PALETTE.muted, emissive: PALETTE.accent, emissiveIntensity: 0 }));
    dash.position.set(0, FLOOR_Y + 0.06, z);
    scene.add(dash);
    netDashes.push(dash);
  }
  // Serves left, above the top Wall
  const dotGeo = new THREE.SphereGeometry(0.22, 12, 8);
  for (let i = 0; i < MATCH_SERVES; i++) {
    const dot = new THREE.Mesh(dotGeo, new THREE.MeshStandardMaterial({ color: PALETTE.accent, emissive: PALETTE.accent, emissiveIntensity: 0.4 }));
    dot.position.set((i - (MATCH_SERVES - 1) / 2) * 0.9, WALL_TOP + 0.1, -HALF_H - 0.4);
    dot.castShadow = true;
    scene.add(dot);
    serveDots.push(dot);
  }
  // the Playground's end Walls, closing the Court's open ends
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.5, WALL_TOP - PAGE_Y, HALF_H * 2 + 1.6), wallMat);
    wall.position.set(s * (HALF_W + 0.25), (WALL_TOP + PAGE_Y) / 2, 0);
    wall.castShadow = wall.receiveShadow = true;
    wall.visible = false;
    scene.add(wall);
    endWalls.push(wall);
  }

  // Points, painted on the Court either side of the Net, as on the C64; the Ball passes over them
  for (const s of [-1, 1]) {
    const board = makeBoard(512, 256, 8, 4);
    board.mesh.position.set(s * 4.6, FLOOR_Y + 0.005, -HALF_H + 3.1);
    board.side = s; board.pop = 0;
    pointsBoards.push(board);
  }

  paddles = [makePaddle(-1, PALETTE.cyan), makePaddle(1, PALETTE.orange)];

  const GOAL_BEAM_GAP = 0.9;   // the height between the stacked goal beams
  // the goal lines: a laser beam along each of the floor's open ends, between the Walls, in its defender's colour,
  // a thin white-hot core inside a soft additive glow, and a faint glow where it meets the floor
  const beamGlow = canvasTexture(16, 128);
  {
    const { ctx } = beamGlow, g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.42, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.58, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 128);
    beamGlow.texture.needsUpdate = true;
  }
  const glowBlend = DARK ? THREE.AdditiveBlending : THREE.NormalBlending;
  paddles.forEach(p => {
    const line = new THREE.Group();
    const len = HALF_H * 2;
    const coreMat = new THREE.MeshBasicMaterial({ color: p.colour.clone().lerp(new THREE.Color('#ffffff'), 0.6), toneMapped: false });
    const glowMat = new THREE.MeshBasicMaterial({ map: beamGlow.texture, color: p.colour, transparent: true, depthWrite: false,
      blending: glowBlend, opacity: DARK ? 0.9 : 0.6, side: THREE.DoubleSide, toneMapped: false });
    // three beams stacked up the Wall's height: the one at the floor, one below it and one above
    for (const y of [-GOAL_BEAM_GAP, 0, GOAL_BEAM_GAP]) {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, len, 12), coreMat);
      core.rotation.x = Math.PI / 2;
      core.position.y = y;
      line.add(core);
      for (const turn of [0, Math.PI / 2]) {           // two crossed planes, so it glows from any angle
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.4), glowMat);
        glow.rotation.set(turn, Math.PI / 2, 0, 'YXZ');
        glow.position.y = y;
        glow.userData.glow = true;
        line.add(glow);
      }
    }
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.6), glowMat.clone());
    floorGlow.material.opacity *= 0.35;
    floorGlow.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    floorGlow.position.y = 0.004 - 0.08;
    floorGlow.userData.glow = true;
    line.add(floorGlow);
    line.position.set(p.side * GOAL_X, FLOOR_Y + 0.08, 0);   // where the Ball counts as a goal
    line.userData = { glowMat, floorMat: floorGlow.material, base: glowMat.opacity };
    scene.add(line);
    goalLines.push(line);
  });

  // the Ball, its trail, and the ripples a touch leaves
  const ballColour = C('foreground');
  ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshStandardMaterial({ color: ballColour, emissive: ballColour, emissiveIntensity: DARK ? 0.9 : 0.25, roughness: 0.2 }));
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  // a round soft dot for the sparks (Points draw as squares without one)
  const dot = canvasTexture(128, 128);
  const grad = dot.ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  dot.ctx.fillStyle = grad; dot.ctx.fillRect(0, 0, 128, 128);
  dot.texture.needsUpdate = true;
  softDot = dot.texture;
  if (DARK) {
    ballHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, color: ballColour, transparent: true, depthWrite: false,
      opacity: 0.25, blending: THREE.AdditiveBlending }));
    scene.add(ballHalo);
  }
  buildHitboxes();
  for (let i = 0; i < 6; i++) {
    const ghost = new THREE.Mesh(ballMesh.geometry, new THREE.MeshBasicMaterial({ color: ballColour, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(ghost);
    ghosts.push(ghost);
  }
  const ringGeo = new THREE.RingGeometry(0.42, 0.6, 40);
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: PALETTE.foreground, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = FLOOR_Y + 0.05;
    ring.userData.age = 1;
    scene.add(ring);
    ripples.push(ring);
  }

  // sparks and fire
  const N = 500;
  partData = { n: N, pos: new Float32Array(N * 3), col: new Float32Array(N * 3), vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), base: [], next: 0 };
  for (let i = 0; i < N; i++) { partData.pos[i * 3 + 1] = -50; partData.base.push(new THREE.Color()); }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(partData.pos, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(partData.col, 3));
  parts = new THREE.Points(pg, new THREE.PointsMaterial({ map: softDot, size: 0.45, vertexColors: true, transparent: true, depthWrite: false,
    blending: DARK ? THREE.AdditiveBlending : THREE.NormalBlending }));
  parts.frustumCulled = false;
  scene.add(parts);

  // slow dust over the Court: a layer just above the sunk floor, under the Ball, Paddles and Wall tops,
  // so every solid thing hides the stars behind it while the floor's pattern never does
  const D = 70, dp = new Float32Array(D * 3);
  for (let i = 0; i < D; i++) { dp[i * 3] = (random() - 0.5) * HALF_W * 2; dp[i * 3 + 1] = FLOOR_Y + 0.08 + random() * 0.9; dp[i * 3 + 2] = (random() - 0.5) * HALF_H * 2; }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.09, color: PALETTE.foreground, transparent: true, opacity: DARK ? 0.35 : 0.25, depthWrite: false }));
  scene.add(dust);

  // low and to the side, so the Ball's and Paddles' shadows fall clear of them on the sunk floor
  sun.position.set(0, 20, 9);
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 60 });
  sun.shadow.camera.updateProjectionMatrix();
}

function resized() {
  // a long lens: a narrow field of view from further back keeps the perspective's keystone small, so the
  // side Walls and the Paddles stand nearly square to the screen instead of leaning in as if the Court were turned
  camera.fov = 24; camera.far = 400;
  camera.up.set(0, 1, 0);   // no roll: the Walls run level with the screen's top edge
  camera.updateProjectionMatrix();
  fitCamera(HALF_W * 2 + 1.5, VIEW_HALF_H * 2 + 5, { tilt: 1.22, target: [0, 0, 0], margin: 0.94 });
  if (composer) { composer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); }
}

