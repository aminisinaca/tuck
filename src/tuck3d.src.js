// Tuck in 3D. Everything is built from code: no models, no textures to download.
import * as THREE from 'three';

const C = {
  coral: 0xf4806a, deep: 0xd95f4b, belly: 0xffc7ad, gold: 0xf6b955, orange: 0xe8943a, cream: 0xfff1d6,
  ink: 0x2b2233, wood: 0x8a5a2b, sand: 0xd9b98a, leaf: 0x7fc27a, pink: 0xff6f8d,
};
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(geo, material, parent, pos, scale) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  if (scale) m.scale.set(...scale);
  m.castShadow = true; m.receiveShadow = true;
  parent?.add(m);
  return m;
}
const ball = (r, color, parent, pos, scale, o) => mesh(new THREE.SphereGeometry(r, 32, 24), mat(color, o), parent, pos, scale);
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
function limb(a, b, r, color, parent) {
  const d = b.clone().sub(a);
  const m = mesh(new THREE.CapsuleGeometry(r, d.length(), 6, 14), mat(color), parent);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}

// ---------- the shell: a real spiral, growing as it winds ----------
const TURNS = 3.1, K = 0.135, TUBE = 0.82, RAD = 0.5, TALL = 1.35;
function shellPoint(s, phi, lift = 0) {
  const th = (s - 1) * TURNS * Math.PI * 2;
  const g = Math.exp(-K * (1 - s) * TURNS * Math.PI * 2);
  const ridge = 1 + 0.028 * Math.sin(th * 15) + 0.012 * Math.sin(phi * 9);
  const r = TUBE * g * ridge + lift;
  const radial = V(Math.cos(th), 0, Math.sin(th));
  return radial.clone().multiplyScalar(RAD * g + r * Math.cos(phi)).add(V(0, TALL * (1 - g) / 0.93 + r * Math.sin(phi), 0));
}
function shellNormal(s, phi) { return shellPoint(s, phi, 0.05).sub(shellPoint(s, phi)).normalize(); }

function makeShell() {
  const NS = 360, NP = 56, pos = [], col = [], idx = [];
  const gold = new THREE.Color(C.gold), orange = new THREE.Color(C.orange), cream = new THREE.Color(C.cream), c = new THREE.Color();
  for (let i = 0; i <= NS; i++) {
    const s = i / NS, th = s * TURNS * Math.PI * 2;
    for (let j = 0; j <= NP; j++) {
      const phi = (j / NP) * Math.PI * 2;
      pos.push(...shellPoint(s, phi).toArray());
      const band = THREE.MathUtils.smoothstep(Math.sin(th * 5 + Math.sin(phi * 3) * 0.8), 0.2, 0.7);
      c.copy(gold).lerp(orange, band);
      if (Math.sin(th * 15) > 0.92) c.lerp(cream, 0.45);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NP; j++) {
    const a = i * (NP + 1) + j, b = a + NP + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const shell = new THREE.Group();
  mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }), shell);

  // the opening: a soft lip and a dark inside
  const lip = [];
  for (let j = 0; j < 64; j++) lip.push(shellPoint(1, (j / 64) * Math.PI * 2));
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip, true), 90, 0.07, 14, true), mat(C.cream), shell);
  mesh(new THREE.CircleGeometry(TUBE * 0.97, 48), mat(0xc9704a, { side: THREE.DoubleSide, roughness: 1, emissive: 0x5a2410, emissiveIntensity: 0.5 }), shell, [RAD, 0, -0.05]);
  ball(0.07, C.cream, shell, shellPoint(0, 0).toArray());

  // attach things flush to the surface
  const stick = (obj, s, phi, lift = 0) => {
    obj.position.copy(shellPoint(s, phi, lift));
    obj.quaternion.setFromUnitVectors(V(0, 0, 1), shellNormal(s, phi));
    shell.add(obj);
    return obj;
  };

  // a little lit window: this shell is a home
  const win = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffc857, emissiveIntensity: 0.9 });
  mesh(new THREE.CircleGeometry(0.19, 32), glass, win, [0, 0, 0.035]);
  mesh(new THREE.TorusGeometry(0.2, 0.045, 12, 36), mat(C.wood), win, [0, 0, 0.04]);
  mesh(new THREE.BoxGeometry(0.39, 0.03, 0.03), mat(C.wood), win, [0, 0, 0.05]);
  mesh(new THREE.BoxGeometry(0.03, 0.39, 0.03), mat(C.wood), win, [0, 0, 0.05]);
  mesh(new THREE.BoxGeometry(0.46, 0.07, 0.12), mat(C.wood), win, [0, -0.23, 0.06]);
  for (const [x, color] of [[-0.14, C.pink], [0, 0xffffff], [0.14, C.pink]]) ball(0.045, color, win, [x, -0.17, 0.1]);
  stick(win, 0.9, 0.12, 0.01);
  // a second window up front, so you can tell someone lives here
  stick(win.clone(), 0.752, 0.42, 0.012).scale.setScalar(0.74);

  // starfish sticker
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.07 : 0.18;
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const fish = new THREE.Group();
  mesh(new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4 }), mat(C.pink), fish);
  stick(fish, 0.695, 0.34, 0.012);

  for (const [s, phi, r] of [[0.94, 1.0, 0.065], [0.925, 0.86, 0.04], [0.76, 0.25, 0.05], [0.97, -0.5, 0.05]]) {
    const b = new THREE.Group();
    mesh(new THREE.TorusGeometry(r, r * 0.45, 8, 18), mat(C.cream, { roughness: 0.9 }), b);
    stick(b, s, phi, 0.01);
  }

  // a sprout growing from the tip
  const sprout = group(shell, ...shellPoint(0.04, Math.PI / 2).toArray());
  limb(V(0, 0, 0), V(0, 0.28, 0), 0.022, C.leaf, sprout);
  for (const side of [-1, 1]) ball(0.11, C.leaf, sprout, [side * 0.1, 0.32, 0], [1.2, 0.35, 0.7]).rotation.z = side * 0.45;

  return { shell, sprout, glass };
}

// ---------- the crab ----------
function makeEye(parent, side) {
  const stalk = group(parent, side * 0.22, 0.28, 0.2);
  limb(V(0, 0, 0), V(side * 0.07, 0.46, 0.08), 0.085, C.coral, stalk);
  const eye = group(stalk, side * 0.09, 0.6, 0.11);
  ball(0.235, 0xffffff, eye, null, null, { roughness: 0.2 });
  const look = group(eye);
  ball(0.145, C.ink, look, [0, 0, 0.14], [1, 1.05, 0.72], { roughness: 0.1 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mesh(new THREE.SphereGeometry(0.048, 16, 12), shine, look, [0.05, 0.065, 0.236]).castShadow = false;
  mesh(new THREE.SphereGeometry(0.022, 12, 10), shine, look, [-0.05, -0.045, 0.242]).castShadow = false;
  const lid = mesh(new THREE.SphereGeometry(0.262, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(C.coral, { side: THREE.DoubleSide }), eye);
  const lash = mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 24, Math.PI), mat(C.ink), eye, [0, 0.02, 0.255]);
  lash.rotation.z = Math.PI;
  lash.visible = false;
  return { stalk, eye, look, lid, lash };
}

function makeClaw(parent, side, size) {
  const arm = group(parent, side * 0.5, -0.08, 0.22);
  const elbow = V(side * 0.25, -0.06, 0.2);
  limb(V(0, 0, 0), elbow, 0.1 * size + 0.02, C.coral, arm);
  const hand = group(arm, elbow.x + side * 0.04, elbow.y, elbow.z + 0.12);
  hand.scale.setScalar(size);
  ball(0.2, C.deep, hand, [0, 0, 0], [1, 0.95, 1]);
  const jaw = (dir) => {
    const j = group(hand, 0, dir * 0.07, 0.1);
    ball(0.15, C.deep, j, [0, dir * 0.025, 0.13], [0.85, 0.52, 1.35]);
    ball(0.045, C.cream, j, [0, 0, 0.32]);
    return j;
  };
  return { arm, hand, top: jaw(1), bottom: jaw(-1) };
}

function makeCrab() {
  const crab = new THREE.Group();
  const body = group(crab);
  ball(0.6, C.coral, body, null, [1.08, 0.8, 0.88]);
  ball(0.5, C.belly, body, [0, -0.13, 0.1], [0.98, 0.7, 0.88]);
  for (const [x, y, z, r] of [[-0.1, 0.45, 0.24, 0.035], [0.06, 0.47, 0.17, 0.025], [0.02, 0.42, 0.33, 0.02], [-0.45, 0.28, 0.2, 0.03], [0.46, 0.26, 0.22, 0.025]])
    ball(r, C.deep, body, [x, y, z], [1, 0.5, 1]);

  // face
  for (const side of [-1, 1]) {
    const blush = ball(0.1, C.pink, body, [side * 0.38, 0.03, 0.46], [1.15, 0.65, 0.25], { transparent: true, opacity: 0.75 });
    blush.rotation.y = side * 0.6; blush.castShadow = false;
  }
  const smile = mesh(new THREE.TorusGeometry(0.135, 0.029, 10, 28, Math.PI), mat(C.ink), body, [0, 0.12, 0.57]);
  smile.rotation.z = Math.PI;
  const oh = ball(0.075, C.ink, body, [0, 0.04, 0.55], [1, 1.1, 0.4]);
  oh.visible = false;

  const eyes = [makeEye(body, -1), makeEye(body, 1)];

  const antennae = [-1, 1].map((side) => {
    const a = group(body, side * 0.035, 0.42, 0.3);
    const curve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0, 0.75, 0.18), V(side * 0.3, 0.92, 0.36));
    mesh(new THREE.TubeGeometry(curve, 24, 0.017, 8), mat(C.deep), a);
    ball(0.045, C.gold, a, curve.getPoint(1).toArray());
    return a;
  });

  const claws = [makeClaw(body, -1, 1.15), makeClaw(body, 1, 0.82)];

  const legs = [];
  for (const side of [-1, 1]) for (const i of [0, 1]) {
    const leg = group(crab, side * (0.42 - i * 0.04), -0.2, 0.08 - i * 0.3);
    const knee = V(side * 0.34, -0.02, 0.1 - i * 0.14), foot = V(side * 0.46, -0.45, 0.14 - i * 0.18);
    limb(V(0, 0, 0), knee, 0.085, C.coral, leg);
    limb(knee, foot, 0.062, C.deep, leg);
    ball(0.045, C.ink, leg, foot.clone().add(V(side * 0.015, -0.05, 0)).toArray());
    legs.push(leg);
  }
  return { crab, body, eyes, antennae, claws, legs, smile, oh };
}

// ---------- little floating symbols ----------
function sprite(draw, parent) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); draw(g);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.visible = false; parent.add(s);
  return s;
}
const heart = (g) => { g.fillStyle = '#ff6f8d'; g.beginPath(); g.moveTo(64, 108); g.bezierCurveTo(-8, 60, 20, 6, 64, 40); g.bezierCurveTo(108, 6, 136, 60, 64, 108); g.fill(); };
const zed = (g) => { g.fillStyle = '#fff1d6'; g.font = 'bold 92px ui-rounded, system-ui'; g.textAlign = 'center'; g.fillText('z', 64, 94); };
const note = (g) => { g.fillStyle = '#9fe0d0'; g.font = '96px serif'; g.textAlign = 'center'; g.fillText('♪', 64, 96); };

// ---------- the world ----------
export const TRICKS = { wave: 2.4, twirl: 4.2, hop: 1.9, dance: 4.4, hide: 5, nap: 6, treasure: 5 };

export function mountTuck(el, { onTrick } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  el.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%', touchAction: 'pan-y', cursor: 'grab' });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xdff4ff, 0x9a6a4a, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
  sun.position.set(-3, 6, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5 });
  sun.shadow.radius = 5; sun.shadow.bias = -0.0005;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7fd8ff, 1.2); rim.position.set(4, 2, -4); scene.add(rim);

  // a tiny island with things he has found
  const island = group(scene);
  mesh(new THREE.CylinderGeometry(2.15, 1.85, 0.3, 64), mat(C.sand, { roughness: 1 }), island, [0, -0.15, 0]);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = 1.35 + rnd() * 0.65, r = 0.035 + rnd() * 0.07;
    ball(r, [0xbfa37c, 0xeed9b3, 0x9db7b0, 0xe6a48c][i % 4], island, [Math.cos(a) * d, r * 0.35, Math.sin(a) * d], [1.3, 0.65, 1]);
  }
  const cap = mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.07, 18), mat(0x4aa8c9, { metalness: 0.6, roughness: 0.35 }), island, [-1.45, 0.04, 0.75]);
  cap.rotation.set(0.15, 0, 0.12);
  const pearl = ball(0.13, 0xfff6fb, island, [1.35, 0.12, 0.9], null, { metalness: 0.35, roughness: 0.12 });
  const pearlHome = pearl.position.clone();

  const bubbles = Array.from({ length: 16 }, () => {
    const b = ball(0.03 + rnd() * 0.05, 0xbfefff, scene, [(rnd() - 0.5) * 6, rnd() * 4, -1 - rnd() * 2], null, { transparent: true, opacity: 0.35, roughness: 0.1 });
    b.castShadow = b.receiveShadow = false;
    return { b, speed: 0.12 + rnd() * 0.25, x: b.position.x };
  });

  const tuck = group(scene);
  const squash = group(tuck);
  const { shell, sprout, glass } = makeShell();
  const shellHold = group(squash, 0, 0.9, -0.42);
  shellHold.add(shell);
  // tip the spiral up and back, then bring its opening to where the crab sits
  shell.rotation.set(-0.5, 0, -0.42, 'ZXY');
  shell.position.copy(V(RAD, 0, 0).applyEuler(shell.rotation).negate()).add(V(0, -0.05, 0.3));
  const crabHold = group(squash, 0, 0.74, 0.38);
  const SIZE = 1.1;
  const k = makeCrab();
  crabHold.add(k.crab);

  const hearts = [0, 1, 2].map(() => sprite(heart, tuck));
  const zeds = [0, 1, 2].map(() => sprite(zed, tuck));
  const notes = [0, 1, 2].map(() => sprite(note, tuck));
  const float = (list, t, on, x = 0.55) => list.forEach((s, i) => {
    const u = (t * 0.55 + i / list.length) % 1;
    s.visible = on;
    s.position.set(x + Math.sin(u * 6 + i) * 0.18 + (i - 1) * 0.12, 1.7 + u * 1.1, 0.7);
    s.scale.setScalar(0.18 + u * 0.2);
    s.material.opacity = Math.sin(u * Math.PI);
  });

  // ---------- behaviour ----------
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let trick = null, started = 0, nextAuto = 3.5, order = 0, t = 0;
  const play = (name) => {
    if (!TRICKS[name]) return;
    trick = name; started = t;
    onTrick?.(name);
  };

  let dragX = null, dragged = 0, yaw = -0.5, spinV = 0;
  const cv = renderer.domElement;
  const ray = new THREE.Raycaster();
  cv.addEventListener('pointerdown', (e) => { dragX = e.clientX; dragged = 0; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    const d = e.clientX - dragX; dragX = e.clientX; dragged += Math.abs(d);
    yaw += d * 0.011; spinV = d * 0.011;
  });
  cv.addEventListener('pointercancel', () => (dragX = null));
  cv.addEventListener('pointerup', (e) => {
    dragX = null;
    if (dragged > 6) return;
    const box = cv.getBoundingClientRect();
    ray.setFromCamera({ x: ((e.clientX - box.left) / box.width) * 2 - 1, y: -((e.clientY - box.top) / box.height) * 2 + 1 }, camera);
    if (ray.intersectObject(tuck, true).some((h) => h.object.visible && !h.object.isSprite)) {
      const names = Object.keys(TRICKS);
      play(names[Math.floor(Math.random() * names.length)]);
    }
  });

  function resize() {
    const w = el.clientWidth || 360, h = el.clientHeight || 360;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the whole island in frame on narrow screens
    const dist = Math.max(8.2, 7.4 / Math.min(1.4, camera.aspect));
    camera.position.set(0, 1.25 + dist * 0.25, dist);
    camera.lookAt(0, 1.05, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el); resize();

  const ease = (x) => x * x * (3 - 2 * x);
  const ramp = (u, a, b) => ease(THREE.MathUtils.clamp((u - a) / (b - a), 0, 1));
  const during = (u, a, b, c, d) => ramp(u, a, b) * (1 - ramp(u, c, d));

  function frame(time) {
    t = time;
    if (!trick && !calm && t > nextAuto) {
      const names = Object.keys(TRICKS);
      play(names[order++ % names.length]);
    }
    const u = trick ? (t - started) / TRICKS[trick] : 0;
    if (trick && u >= 1) { trick = null; nextAuto = t + 3; onTrick?.(null); }
    const now = trick || 'idle';

    // rest pose, with breathing, blinking and looking about
    const breathe = calm ? 0 : Math.sin(t * 2.4);
    tuck.position.set(0, 0, 0); tuck.rotation.set(0, 0, 0);
    squash.scale.set(1 - breathe * 0.006, 1 + breathe * 0.012, 1);
    crabHold.position.set(0, 0.74 + breathe * 0.015, 0.38);
    crabHold.scale.setScalar(SIZE);
    k.body.rotation.set(0, 0, 0);
    shellHold.rotation.set(0, 0, 0);
    let closed = (t % 4.3) < 0.16 ? 1 : 0, mouthOh = false, glow = 0.9;
    const gaze = V(Math.sin(t * 0.7) * 0.025, Math.sin(t * 0.43) * 0.015, 0);
    k.eyes.forEach((e, i) => { e.stalk.rotation.set(Math.sin(t * 1.7 + i) * 0.03, 0, Math.sin(t * 1.3 + i * 2) * 0.05); e.stalk.scale.setScalar(1); });
    k.claws.forEach((c, i) => { c.arm.rotation.set(0, 0, 0); c.top.rotation.x = -0.18; c.bottom.rotation.x = 0.18; });
    k.legs.forEach((l) => l.rotation.set(0, 0, 0));
    k.antennae.forEach((a, i) => a.rotation.set(Math.sin(t * 3 + i * 1.7) * 0.07, 0, Math.sin(t * 2.1 + i) * 0.09));
    sprout.rotation.z = Math.sin(t * 2) * 0.12;
    pearl.position.copy(pearlHome);

    if (now === 'wave') {
      const w = during(u, 0, 0.18, 0.82, 1), c = k.claws[0];
      c.arm.rotation.x = -w * 1.15;
      c.arm.rotation.z = -w * (0.75 + Math.sin(t * 11) * 0.45);
      c.top.rotation.x = -0.18 - w * 0.35;
      k.body.rotation.z = w * 0.1;
    } else if (now === 'twirl') {
      tuck.rotation.y = ramp(u, 0.05, 0.95) * Math.PI * 2;
      k.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 16 + i * Math.PI) * 0.3 * during(u, 0, 0.1, 0.9, 1)));
    } else if (now === 'hop') {
      const air = Math.abs(Math.sin(u * Math.PI * 2));
      tuck.position.y = air * 0.65;
      squash.scale.set(1.1 - air * 0.15, 0.88 + air * 0.18, 1.08 - air * 0.12);
      k.claws.forEach((c, i) => c.arm.rotation.set(-air * 0.9, 0, (i ? 1 : -1) * air * 0.7));
      closed = air > 0.7 ? 0.62 : closed;
      mouthOh = air > 0.5;
    } else if (now === 'dance') {
      const w = during(u, 0, 0.1, 0.9, 1), beat = Math.sin(t * 7.5);
      tuck.position.x = Math.sin(t * 3.75) * 0.32 * w;
      tuck.position.y = Math.abs(beat) * 0.12 * w;
      tuck.rotation.z = Math.sin(t * 3.75) * 0.11 * w;
      k.claws.forEach((c, i) => {
        c.arm.rotation.x = -w * (0.8 + beat * (i ? -0.5 : 0.5));
        c.arm.rotation.z = (i ? 1 : -1) * w * 0.6;
        const snap = Math.max(0, Math.sin(t * 15));
        c.top.rotation.x = -0.1 - snap * 0.4; c.bottom.rotation.x = 0.1 + snap * 0.4;
      });
      k.legs.forEach((l, i) => (l.rotation.z = Math.sin(t * 7.5 + i * 2) * 0.18 * w));
    } else if (now === 'hide') {
      const inside = during(u, 0.04, 0.17, 0.66, 0.9), peek = during(u, 0.38, 0.5, 0.66, 0.72);
      crabHold.position.z = 0.38 - inside * 0.76 + peek * 0.28;
      crabHold.position.y = 0.74 + inside * 0.04;
      crabHold.scale.setScalar(SIZE * (1 - inside * 0.62 + peek * 0.14));
      shellHold.rotation.z = Math.sin(t * 30) * 0.045 * during(u, 0.14, 0.18, 0.24, 0.32);
      gaze.x = Math.sin(u * 40) * 0.07 * peek;
      glow = 0.9 + inside * 1.4;
    } else if (now === 'nap') {
      const w = during(u, 0, 0.15, 0.82, 0.9);
      closed = w;
      squash.scale.set(1 + w * 0.03 + Math.sin(t * 1.6) * 0.012 * w, 1 - w * 0.05 + Math.sin(t * 1.6) * 0.025 * w, 1);
      crabHold.position.y -= w * 0.2;
      k.eyes.forEach((e, i) => { e.stalk.rotation.z = (i ? -1 : 1) * w * 0.3; e.stalk.rotation.x = w * 0.2; e.stalk.scale.setScalar(1 - w * 0.12); });
      glow = 0.9 - w * 0.65;
      mouthOh = w > 0.6 && Math.sin(t * 1.6) > 0.3;
    } else if (now === 'treasure') {
      const reach = during(u, 0.06, 0.3, 0.8, 0.95), c = k.claws[1];
      c.arm.rotation.z = reach * 0.45; c.arm.rotation.x = -reach * 0.8;
      c.top.rotation.x = -0.45; c.bottom.rotation.x = 0.45;
      k.body.rotation.y = reach * 0.25;
      scene.updateMatrixWorld();
      const tip = c.hand.localToWorld(V(0, 0, 0.36));
      pearl.position.lerpVectors(pearlHome, island.worldToLocal(tip), reach);
      gaze.set(0.06 * reach, 0.01, 0);
      mouthOh = u > 0.25 && u < 0.45;
      closed = u > 0.5 && u < 0.75 ? 0.42 : closed;
    }

    k.eyes.forEach((e) => { e.lid.rotation.x = THREE.MathUtils.lerp(-1.2, Math.PI / 2, closed); e.look.position.copy(gaze); e.look.visible = closed < 0.8; e.lash.visible = closed >= 0.8; });
    k.oh.visible = mouthOh; k.smile.visible = !mouthOh;
    glass.emissiveIntensity = glow;
    float(hearts, t, now === 'treasure' && u > 0.35 && u < 0.85, 0.8);
    float(zeds, t, now === 'nap' && u > 0.15 && u < 0.85);
    float(notes, t, now === 'dance', -0.8);
    bubbles.forEach(({ b, speed, x }, i) => {
      b.position.y = (b.position.y + speed * 0.012) % 4.4;
      b.position.x = x + Math.sin(t + i) * 0.1;
    });

    if (dragX === null) { yaw += spinV; spinV *= 0.93; }
    island.rotation.y = yaw + 0.5;
    tuck.rotation.y += yaw;
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop((ms) => frame(ms / 1000));

  return {
    play,
    // for screenshots: freeze on one moment of one trick
    pose(name, u = 0.5, turn = -0.5) {
      renderer.setAnimationLoop(null);
      yaw = turn; spinV = 0; trick = name; started = 10 - u * (TRICKS[name] || 1); nextAuto = 1e9;
      frame(10);
    },
  };
}
