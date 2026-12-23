// Tuck's body, built from code: no models, no textures to download. Used by beach.js.
import * as THREE from './lib/three/three.module.min.js';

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
  const NS = 220, NP = 32, pos = [], col = [], idx = [];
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

export { makeShell, makeCrab, RAD, V, mat, mesh, group, limb };
