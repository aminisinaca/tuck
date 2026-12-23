// Tuck's beach. Every shell is a real piece from his shelf, set down on the day he made it.
// Drag along the shore to walk through his life. Read from the page itself: no network, no storage.
import * as THREE from './lib/three/three.module.min.js';
import { makeShell, makeCrab, RAD, V, mat, mesh, group } from './crab.js';

const hero = document.getElementById('beach');
const holder = document.getElementById('shore');
const cards = [...document.querySelectorAll('#shelf .piece')];
const DAY = 9.5; // metres of beach per day
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;

// ---------- the hour where he lives decides the light ----------
const SKIES = {
  dawn: { top: '#6f86d8', low: '#ffd0b5', sea: '#3a7fa6', shoal: '#f3bfae', sand: '#f0c9a4', sun: '#ffd2a8', sunI: 2.2, hemi: ['#ffe3d6', '#b98a6c', 1.5], at: [-9, 5, -3] },
  day: { top: '#35a7e2', low: '#cdf0f4', sea: '#0f8ea6', shoal: '#7fe3d2', sand: '#f6d9a2', sun: '#fff1d2', sunI: 2.7, hemi: ['#e6f7ff', '#caa26a', 1.7], at: [-6, 11, 6] },
  dusk: { top: '#3b3a8c', low: '#ff9c6e', sea: '#2a4f86', shoal: '#f0a08c', sand: '#f0d6c4', sun: '#ffcfa6', sunI: 1.9, hemi: ['#f3cfe0', '#7a5f8c', 1.9], at: [9, 4.5, -2] },
  night: { top: '#070f33', low: '#2f5596', sea: '#0c2a57', shoal: '#4c8fc0', sand: '#a9aebf', sun: '#c6d6ff', sunI: 1.5, hemi: ['#9db1ea', '#3a3f66', 1.5], at: [5, 9, 3] },
};
const hour = (() => { try { const x = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()); return Number(x.find((y) => y.type === 'hour').value) + Number(x.find((y) => y.type === 'minute').value) / 60; } catch { return 12; } })();
const asked = new URLSearchParams(location.search).get('sky');
const skyName = SKIES[asked] ? asked : hour < 6 || hour >= 19 ? 'night' : hour < 8.5 ? 'dawn' : hour < 16 ? 'day' : 'dusk';
const sky = SKIES[skyName];

function start() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 700px)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.6 : 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  holder.replaceChildren(renderer.domElement);
  hero.dataset.sky = skyName;
  hero.classList.add('alive');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 260);
  const today = Number(hero.dataset.day) || 1;
  const xOf = (day) => (day - 1) * DAY;
  const seeded = (n) => { let s = (n * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

  // ---------- light ----------
  scene.add(new THREE.HemisphereLight(...sky.hemi));
  const sun = new THREE.DirectionalLight(sky.sun, sky.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 50 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  // ---------- sky ----------
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  // The pale end of the sky always meets the sea, whatever the shape of the window.
  const skyTo = (y) => { scene.background?.dispose(); scene.background = paint(4, 512, (g, w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, sky.top); k.addColorStop(clamp(y, 0.05, 1), sky.low); g.fillStyle = k; g.fillRect(0, 0, w, h); }); };
  const far = group(scene); // moves with the walker, so the sky never runs out
  const r0 = seeded(11);
  if (skyName === 'night') {
    const p = []; for (let i = 0; i < 420; i++) p.push((r0() - 0.5) * 230, 6 + r0() * 75, -120);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    far.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe9ff', size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.8 })));
  }
  const orb = new THREE.Mesh(new THREE.CircleGeometry(skyName === 'night' ? 4 : 5.5, 48), new THREE.MeshBasicMaterial({ color: { dawn: '#fff0d8', day: '#fffbe8', dusk: '#ffe0a8', night: '#f4f0dc' }[skyName], toneMapped: false }));
  orb.position.set(...({ dawn: [14, 8, -118], day: [44, 42, -118], dusk: [12, 7, -118], night: [40, 33, -118] }[skyName]));
  far.add(orb);
  const puff = new THREE.MeshBasicMaterial({ color: new THREE.Color({ dawn: '#ffe6da', day: '#ffffff', dusk: '#8a5a8f', night: '#3d5c9c' }[skyName]), toneMapped: false });
  const clouds = Array.from({ length: 7 }, (_, i) => {
    const c = group(far, -90 + i * 30 + r0() * 14, 13 + r0() * 20, -110);
    for (let j = 0; j < 6; j++) mesh(new THREE.SphereGeometry(1, 20, 14), puff, c, [(j - 2.5) * 2.1, Math.sin(j * 1.9) * 0.5 + 0.6, 0], [2.3 + r0() * 1.2, 1.1 + r0() * 0.9, 1]).castShadow = false;
    return c;
  });

  // ---------- sand ----------
  const height = (x, z) => {
    const dry = clamp((z + 3.6) / 3, 0, 1);
    return dry * (0.13 * Math.sin(x * 0.55 + Math.sin(z * 0.7)) + 0.09 * Math.sin(x * 1.3 - z * 0.9) + 0.06 * Math.max(0, z)) - 0.05 * (1 - dry);
  };
  const L = xOf(today) + 70, seg = Math.min(900, Math.round(L * 2.4));
  const sandGeo = new THREE.PlaneGeometry(L, 26, seg, 52); sandGeo.rotateX(-Math.PI / 2);
  const mid = xOf(today) / 2; const sp = sandGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) + mid, z = sp.getZ(i) + 3; sp.setXYZ(i, x, height(x, z), z); }
  sandGeo.computeVertexNormals();
  const grain = paint(512, 512, (g) => { const r = seeded(5); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(120,80,40,.16)' : v < 0.93 ? 'rgba(255,255,255,.5)' : 'rgba(200,90,60,.22)'; g.fillRect(r() * 512, r() * 512, 1 + r() * 1.8, 1 + r() * 1.8); } });
  const ripple = paint(256, 256, (g) => { const im = g.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const a = x / 256 * 6.2832, b = y / 256 * 6.2832; const v = 128 + 100 * Math.sin(b * 7 + Math.sin(a) * 1.4 + Math.sin(a * 2 + b) * 0.6); im.data.set([v, v, v, 255], (y * 256 + x) * 4); } g.putImageData(im, 0, 0); });
  for (const [t, a, b] of [[grain, L / 3.4, 26 / 3.4], [ripple, L / 3, 26 / 3]]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(a, b); t.anisotropy = 8; }
  const sand = new THREE.Mesh(sandGeo, new THREE.MeshStandardMaterial({ color: sky.sand, map: grain, bumpMap: ripple, bumpScale: 1.1, roughness: 1 }));
  sand.receiveShadow = true; scene.add(sand);

  // ---------- sea ----------
  const seaMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 }, deep: { value: new THREE.Color(sky.sea) }, shoal: { value: new THREE.Color(sky.shoal) }, low: { value: new THREE.Color(sky.low) }, foam: { value: new THREE.Color(skyName === 'night' ? '#b9d6ff' : '#ffffff') } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float t; uniform vec3 deep, shoal, low, foam;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float edge(float x, float s){ return -4.7 + s + .45*sin(x*.35+.6) + .28*sin(x*.9+t*.25) + .35*(n(vec2(x*1.3, t*.2))-.5); }
      void main(){
        float swash = .75*sin(t*.55) ;
        float e = edge(w.x, swash), reach = edge(w.x, .75) + .15;
        float d = e - w.z;
        if (d < 0.) {
          float wet = smoothstep(reach + .3, reach - .6, w.z);
          if (wet < .01) discard;
          gl_FragColor = vec4(deep * .55, wet * .30);
        } else {
          float away = clamp(d / 55., 0., 1.);
          vec3 c = mix(shoal, deep, smoothstep(0., 9., d));
          float swell = n(vec2(w.x*.35 + t*.12, w.z*1.1 + t*.5));
          c = mix(c, deep*.72, .35*smoothstep(.45,.9,swell)*(1.-away));
          c = mix(c, low, pow(away, 1.1)*.42);
          float lines = smoothstep(.93, 1., sin(d*1.25 - t*.9 + 2.2*n(vec2(w.x*.5, t*.1)))) * smoothstep(9.,1.2,d) * n(vec2(w.x*2.2, w.z*3.));
          float lace = smoothstep(.38,.62, n(vec2(w.x*5., w.z*5.+t*.6)));
          float f = smoothstep(.34,.0,d) + smoothstep(1.3,.1,d)*lace*.75 + lines;
          float glint = step(.988, h(floor(vec2(w.x*9., w.z*11.)) + floor(t*1.6))) * smoothstep(3.,9.,d) * smoothstep(.6,.2,away);
          c = mix(c, foam, clamp(f + glint*.8, 0., 1.));
          gl_FragColor = vec4(c, mix(.55, 1., smoothstep(0., 2.2, d)));
        }
        #include <colorspace_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 150), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.015, -76); scene.add(sea);

  // ---------- five kinds of shell, one for each kind of thing he makes ----------
  const spiral = (turns, K, tube, rad, tall, ribs) => {
    const NS = 84, NP = 14, pos = [], col = [], idx = [];
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NP; j++) {
      const s = i / NS, phi = (j / NP) * 6.2832, th = (s - 1) * turns * 6.2832, g = Math.exp(-K * (1 - s) * turns * 6.2832);
      const r = tube * g * (1 + 0.05 * Math.sin(th * ribs));
      const q = rad * g + r * Math.cos(phi);
      pos.push(Math.cos(th) * q, tall * (1 - g) + r * Math.sin(phi), Math.sin(th) * q);
      const v = Math.sin(th * ribs) > 0.35 ? 0.72 : 1; col.push(v, v * (v < 1 ? 0.9 : 1), v * (v < 1 ? 0.86 : 1));
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NP; j++) { const a = i * (NP + 1) + j, b = a + NP + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    return finish(pos, col, idx);
  };
  const finish = (pos, col, idx) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(V(0, 0, 0)), k = 1 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    g.translate(-c.x, -b.min.y, -c.z); g.scale(k, k, k); g.computeVertexNormals(); return g;
  };
  const fan = () => {
    const pos = [], col = [], idx = [], A = 60, R = 12;
    for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
      const a = (i / A - 0.5) * 2.7, r = j / R, rib = Math.cos(a * 17);
      const q = r * (1 + 0.035 * rib);
      pos.push(Math.sin(a) * q, 0.36 * Math.sin(Math.PI * (0.12 + 0.86 * r)) * Math.cos(a * 0.75) + 0.03 * rib * r, Math.cos(a) * q);
      const v = (rib > 0 ? 1 : 0.8) * (j % 4 === 3 ? 0.86 : 1); col.push(v, v, v);
    }
    for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    return finish(pos, col, idx);
  };
  const dollar = () => {
    const pos = [], col = [], idx = [], A = 60, R = 14;
    for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
      const a = (i / A) * 6.2832, r = j / R, petal = Math.abs(Math.cos(a * 2.5));
      const on = r > 0.12 && r < 0.16 + petal * 0.55 && petal > 0.72;
      pos.push(Math.cos(a) * r, 0.2 * (1 - r ** 4) + 0.02, Math.sin(a) * r); const v = on ? 0.6 : 1; col.push(v, v, v);
    }
    for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    return finish(pos, col, idx);
  };
  const KINDS = { play: spiral(3.1, 0.135, 0.82, 0.5, 1.35, 5), sound: spiral(7, 0.05, 0.5, 0.36, 4.2, 6), deep: spiral(2.6, 0.2, 0.95, 0.55, 0.7, 9), drawn: dollar(), text: fan() };
  const COLOURS = ['#ff7a5c', '#ffc247', '#ff9db4', '#fff6e8', '#b49bff', '#4fc6b8', '#c4557a', '#6fb1ff', '#ffe08a', '#f4633f', '#9fe0c4', '#e9b7ff'];
  const labels = [...new Set(cards.map((c) => c.dataset.label))];
  const byDay = new Map();
  const pieces = cards.map((el) => ({ el, day: Number(el.dataset.day) || 1, size: Number(el.dataset.size) || 2000, kind: KINDS[el.dataset.form] ? el.dataset.form : 'text', label: el.dataset.label, title: el.querySelector('h3').textContent, about: el.querySelector('p').textContent, href: el.getAttribute('href'), at: el.dataset.at }))
    .sort((a, b) => a.at.localeCompare(b.at));
  for (const q of pieces) { if (!byDay.has(q.day)) byDay.set(q.day, []); byDay.get(q.day).push(q); }
  const big = new Set((hero.dataset.big || '').split('|').filter(Boolean));
  for (const [day, list] of byDay) {
    const r = seeded(day * 97), ox = r(), oz = r();
    list.forEach((q, i) => {
      // An even scatter that never lines up, with room kept for his building site today.
      let u = (ox + i * 0.7549) % 1, v = (oz + i * 0.5698) % 1;
      q.x = xOf(day) + (u - 0.5) * (DAY - 0.9); q.z = -2.6 + v * 6.3;
      if (day === today && Math.hypot(q.x - xOf(today) - 2.6, (q.z + 0.6)) < 1.7) q.z = 2.2 + v * 1.6;
      q.s = (0.46 + 0.52 * clamp(Math.log(q.size / 700) / Math.log(24), 0, 1)) * (big.has(q.href) ? 2 : 1);
      q.y = height(q.x, q.z) - 0.05 * q.s;
      q.rot = new THREE.Euler((r() - 0.5) * 0.5, r() * 6.28, q.kind === 'sound' ? 1.35 : q.kind === 'play' || q.kind === 'deep' ? (r() - 0.5) * 1.1 : (r() - 0.5) * 0.35);
      q.lift = 0; q.c = V(q.x, q.y + q.s * 0.35, q.z);
    });
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  const place = (q) => { const k = q.s * (1 + q.lift * 0.28); M.compose(V(q.x, q.y + (q.kind === 'sound' ? 0.12 * k : 0) + q.lift * 0.35, q.z), Q.setFromEuler(q.rot), V(k, k, k)); q.mesh.setMatrixAt(q.i, M); q.mesh.instanceMatrix.needsUpdate = true; };
  for (const [kind, geo] of Object.entries(KINDS)) {
    const list = pieces.filter((q) => q.kind === kind); if (!list.length) continue;
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }), list.length);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
    list.forEach((q, i) => { q.mesh = im; q.i = i; im.setColorAt(i, new THREE.Color(COLOURS[labels.indexOf(q.label) % COLOURS.length])); place(q); });
    scene.add(im);
  }

  // ---------- day posts ----------
  const wood = mat(0x9a7350, { roughness: 1 });
  const post = (day, face) => {
    const g = group(scene, xOf(day) - DAY / 2 + 0.2, height(xOf(day) - DAY / 2, -2.9), -2.9);
    g.rotation.set(0, 0.12, (day % 3 - 1) * 0.05);
    mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 9), wood, g, [0, 0.7, 0]);
    mesh(new THREE.BoxGeometry(1.35, 0.56, 0.08), wood, g, [0.1, 1.22, 0.06]);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.52), new THREE.MeshBasicMaterial({ map: face, transparent: true, toneMapped: false })); m.position.set(0.1, 1.22, 0.105); g.add(m);
  };
  document.fonts.load('60px Modak').catch(() => {}).then(() => {
    for (let d = 1; d <= today; d++) post(d, paint(320, 128, (g) => { g.fillStyle = '#fff3dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '82px Modak, sans-serif'; g.fillText(`Day ${d}`, 160, 70); }));
  });

  // ---------- the building site: one tower for every step of his big project ----------
  const wetSand = mat(new THREE.Color(sky.sand).multiplyScalar(0.72), { roughness: 1 });
  const site = group(scene, xOf(today) + 2.6, height(xOf(today) + 2.6, -0.6), -0.6);
  const steps = Number(hero.dataset.steps) || 0, done = Number(hero.dataset.done) || 0;
  mesh(new THREE.CylinderGeometry(1.15, 1.4, 0.22, 40), wetSand, site, [0, 0.08, 0]);
  const n = steps || 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832 + 0.5, up = i < done, h = up ? 0.75 + (i % 3) * 0.16 : 0.1;
    const t = group(site, Math.cos(a) * 0.82, 0.18, Math.sin(a) * 0.82);
    mesh(new THREE.CylinderGeometry(0.2, 0.26, h, 16), wetSand, t, [0, h / 2, 0]);
    if (up) { mesh(new THREE.ConeGeometry(0.28, 0.36, 16), wetSand, t, [0, h + 0.17, 0]); for (let j = 0; j < 6; j++) mesh(new THREE.BoxGeometry(0.09, 0.1, 0.09), wetSand, t, [Math.cos(j * 1.047) * 0.2, h + 0.02, Math.sin(j * 1.047) * 0.2]); }
  }
  if (done) mesh(new THREE.CylinderGeometry(0.36, 0.46, 1.15, 20), wetSand, site, [0, 0.65, 0]);
  const pole = group(site, 0, done ? 1.2 : 0.1, 0);
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 6), wood, pole, [0, 0.45, 0]);
  const flag = mesh(new THREE.PlaneGeometry(0.62, 0.36, 10, 1), mat(0xff5d43, { side: THREE.DoubleSide, roughness: 0.8 }), pole, [0.33, 0.74, 0]);
  const flagRest = flag.geometry.attributes.position.array.slice();
  const siteBall = { c: V(site.position.x, site.position.y + 0.7, site.position.z), r: 1.35 };

  // ---------- Tuck ----------
  const tuck = group(scene); tuck.scale.setScalar(0.78);
  const squash = group(tuck);
  const { shell, sprout, glass } = makeShell();
  const shellHold = group(squash, 0, 0.9, -0.42); shellHold.add(shell);
  shell.rotation.set(-0.5, 0, -0.42, 'ZXY');
  shell.position.copy(V(RAD, 0, 0).applyEuler(shell.rotation).negate()).add(V(0, -0.05, 0.3));
  const crabHold = group(squash, 0, 0.74, 0.38); const k = makeCrab(); crabHold.add(k.crab);
  if (skyName === 'night') { const lamp = new THREE.PointLight('#ffcf7a', 9, 7, 1.8); lamp.position.set(0.9, 1.5, 1.2); tuck.add(lamp); }
  const home = xOf(today) - (small ? 2.4 : 1.5);
  const me = { x: home, z: 1.1, tx: home, tz: 1.1, dir: 0, act: 'wave', since: 0, next: 5 };
  const say = document.getElementById('crabsay');

  // ---------- walking the shore ----------
  const first = -DAY * 0.3, last = xOf(today) + 1.5;
  // Early in the day there is little to see yet, so he starts where yesterday meets today.
  const quiet = (byDay.get(today)?.length || 0) < 14;
  let camX = xOf(today) + (small ? (quiet ? -2.4 : -0.3) : quiet ? -2.6 : 0.2), goal = camX, v = 0, zoomed = null, hover = null, drag = null;
  const slider = document.getElementById('days'), dayName = document.getElementById('dayname');
  const go = (x) => { goal = clamp(x, first, last); v = 0; };
  slider?.addEventListener('input', () => go(xOf(Number(slider.value))));
  const nearest = (x) => clamp(Math.round(x / DAY) + 1, 1, today);
  const born = Date.parse(document.body.dataset.born || '2026-12-08T17:00:00Z');
  let shown = 0;
  const tellDay = () => {
    const d = nearest(camX); if (d === shown) return; shown = d;
    if (slider && document.activeElement !== slider) slider.value = String(d);
    const c = byDay.get(d)?.length || 0;
    const date = new Date(born + (d - 1) * 864e5).toLocaleDateString([], { month: small ? 'short' : 'long', day: 'numeric' });
    if (dayName) dayName.textContent = `Day ${d}, ${date}: ${c} thing${c === 1 ? '' : 's'}`;
    slider?.setAttribute('aria-valuetext', `Day ${d}, ${date}`);
  };

  const cv = renderer.domElement, ray = new THREE.Raycaster(), tip = document.getElementById('shelltip');
  const ball = new THREE.Sphere(), hit = V(0, 0, 0), ground = new THREE.Plane(V(0, 1, 0), -0.05);
  const aim = (e) => { const b = cv.getBoundingClientRect(); ray.setFromCamera({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: -((e.clientY - b.top) / b.height) * 2 + 1 }, camera); };
  const under = (slack) => {
    let best = null, dist = 1e9;
    for (const q of pieces) { if (Math.abs(q.x - camX) > 16) continue; ball.set(q.c, q.s * 0.5 * slack); if (ray.ray.intersectSphere(ball, hit)) { const d = hit.distanceTo(camera.position); if (d < dist) { dist = d; best = q; } } }
    ball.set(V(me.x, 0.85, me.z), 0.95); if (ray.ray.intersectSphere(ball, hit) && hit.distanceTo(camera.position) < dist) { dist = hit.distanceTo(camera.position); best = 'tuck'; }
    ball.set(siteBall.c, siteBall.r); if (ray.ray.intersectSphere(ball, hit) && hit.distanceTo(camera.position) < dist && !(best && best !== 'tuck')) best = 'site';
    return best;
  };
  const point = (what, e) => {
    hover = what; cv.style.cursor = what ? 'pointer' : 'grab';
    if (!what || !e) { tip.hidden = true; return; }
    tip.replaceChildren();
    const b = document.createElement('b'), s = document.createElement('span');
    if (what === 'tuck') { b.textContent = 'Tuck'; s.textContent = 'Say hello'; }
    else if (what === 'site') { b.textContent = hero.dataset.project || 'His building site'; s.textContent = steps ? `${done} of ${steps} steps built` : 'Waiting for his next big idea'; }
    else { b.textContent = what.title; s.textContent = what.label; }
    tip.append(b, s); tip.hidden = false;
    const r = hero.getBoundingClientRect(), x = clamp(e.clientX - r.left, 110, r.width - 110); tip.style.transform = `translate(${x}px, ${e.clientY - r.top - 18}px) translate(-50%, -100%)`;
  };
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, at: goal, moved: 0, last: e.clientX, id: e.pointerId }; v = 0; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) { if (e.pointerType === 'mouse') { aim(e); point(under(1.1), e); } return; }
    const d = e.clientX - drag.x; drag.moved = Math.max(drag.moved, Math.abs(d), Math.abs(e.clientY - drag.y));
    if (drag.moved > 6) { if (!cv.hasPointerCapture(e.pointerId)) cv.setPointerCapture(e.pointerId); point(null); cv.style.cursor = 'grabbing'; const m = metres(); v = -(e.clientX - drag.last) * m; goal = clamp(drag.at - d * m, first, last); }
    drag.last = e.clientX;
  });
  const metres = () => (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(camera.position.z, camera.position.y) * camera.aspect) / cv.clientWidth;
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('pointerleave', () => { if (!drag) point(null); });
  cv.addEventListener('pointerup', (e) => {
    const d = drag; drag = null; cv.style.cursor = 'grab'; if (!d || d.moved > 6) { goal = clamp(goal + v * 9, first, last); return; }
    aim(e); const what = under(e.pointerType === 'mouse' ? 1.1 : 1.5);
    if (what === 'tuck') { const acts = ['wave', 'hop', 'hide', 'dance']; act(acts[Math.floor(Math.random() * acts.length)]); greet(); }
    else if (what === 'site') document.getElementById('bench')?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
    else if (what) openPiece(what);
    else if (ray.ray.intersectPlane(ground, hit)) { me.tx = hit.x; me.tz = clamp(hit.z, -3.2, 3.6); me.next = clock + 9; }
  });
  cv.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); goal = clamp(goal + e.deltaX * 0.02, first, last); } }, { passive: false });

  // ---------- picking a shell up ----------
  const box = document.getElementById('viewer');
  const parts = box && Object.fromEntries(['title', 'label', 'about', 'frame', 'open'].map((x) => [x, box.querySelector(`[data-v="${x}"]`)]));
  let held = -1;
  function openPiece(q) {
    held = pieces.indexOf(q); point(null);
    parts.title.textContent = q.title; parts.label.textContent = `${q.label}, day ${q.day}`; parts.about.textContent = q.about; parts.open.href = q.href;
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.title = q.title; f.src = q.href; parts.frame.replaceChildren(f);
    if (!box.open) box.showModal();
    go(q.x);
  }
  box?.addEventListener('click', (e) => {
    if (e.target === box) return box.close();
    const b = e.target.closest('[data-go]'); if (b) openPiece(pieces[(held + Number(b.dataset.go) + pieces.length) % pieces.length]);
  });
  box?.addEventListener('close', () => parts.frame.replaceChildren());
  document.getElementById('surprise')?.addEventListener('click', () => openPiece(pieces[Math.floor(Math.random() * pieces.length)]));

  // ---------- his small life ----------
  let clock = 0;
  const act = (name) => { me.act = name; me.since = clock; me.next = clock + 6 + Math.random() * 5; };
  const LEN = { wave: 2.6, hop: 1.9, hide: 4.6, dance: 4, look: 2 };
  let sayTimer = 0;
  const greet = () => { if (!say) return; say.hidden = false; clearTimeout(sayTimer); sayTimer = setTimeout(() => { say.hidden = true; }, 7000); };
  const ease = (x) => x * x * (3 - 2 * x), ramp = (u, a, b) => ease(clamp((u - a) / (b - a), 0, 1)), during = (u, a, b, c, d) => ramp(u, a, b) * (1 - ramp(u, c, d));
  function crab(dt, t) {
    // He keeps you company: walk far enough and he hurries after you.
    const gap = camX - me.x, room = small ? 1.7 : 4.6;
    if (Math.abs(gap) > room + 1) me.tx = camX - Math.sign(gap) * room * 0.6;
    else if (t > me.next && !calm) { if (Math.random() < 0.55) { me.tx = camX + (Math.random() - 0.5) * room * 1.5; me.tz = 0.2 + Math.random() * 2.2; me.next = t + 7 + Math.random() * 5; } else act(['wave', 'hop', 'hide', 'dance'][Math.floor(Math.random() * 4)]); }
    const dx = me.tx - me.x, dz = me.tz - me.z, d = Math.hypot(dx, dz), sp = d > 0.06 ? Math.min(d * 3, 1.5 + Math.max(0, Math.abs(gap) - room) * 2.2) : 0;
    if (sp) { me.x += (dx / d) * sp * dt; me.z += (dz / d) * sp * dt; }
    me.dir = lerp(me.dir, sp ? clamp(dx / Math.max(d, 0.1), -1, 1) : 0, 1 - Math.exp(-dt * 6));
    const walk = clamp(sp / 1.2, 0, 1), u = (t - me.since) / (LEN[me.act] || 1), now = u < 1 && walk < 0.3 ? me.act : '';
    const beat = t * (9 + sp * 2.4);
    tuck.position.set(me.x, height(me.x, me.z) + 0.36 + Math.abs(Math.sin(beat)) * 0.07 * walk, me.z);
    tuck.rotation.set(0, me.dir * 0.55 - 0.18, -me.dir * 0.06 * walk);
    const br = Math.sin(t * 2.4); squash.scale.set(1 - br * 0.006, 1 + br * 0.012, 1);
    crabHold.position.set(0, 0.74, 0.38); crabHold.scale.setScalar(1.1); shellHold.rotation.set(0, 0, Math.sin(beat) * 0.05 * walk); k.body.rotation.set(0, 0, 0);
    let shut = t % 4.3 < 0.16 ? 1 : 0, oh = false, tucked = false;
    k.claws.forEach((c, i) => { c.arm.rotation.set(-0.25 * walk, 0, (i ? 1 : -1) * 0.12 * Math.sin(beat) * walk); c.top.rotation.x = -0.18; c.bottom.rotation.x = 0.18; });
    k.legs.forEach((l, i) => l.rotation.set(Math.sin(beat + i * 2.2) * 0.35 * walk, 0, Math.sin(beat + i * 2.2 + 1) * 0.35 * walk));
    k.antennae.forEach((a, i) => a.rotation.set(Math.sin(t * 3 + i * 1.7) * 0.07, 0, Math.sin(t * 2.1 + i) * 0.09 - me.dir * 0.2 * walk));
    k.eyes.forEach((e, i) => e.stalk.rotation.set(Math.sin(t * 1.7 + i) * 0.03, 0, Math.sin(t * 1.3 + i * 2) * 0.05 - me.dir * 0.12 * walk));
    sprout.rotation.z = Math.sin(t * 2) * 0.12 - me.dir * 0.25 * walk;
    if (now === 'wave') { const w = during(u, 0, 0.18, 0.82, 1), c = k.claws[0]; c.arm.rotation.x = -w * 1.15; c.arm.rotation.z = -w * (0.75 + Math.sin(t * 11) * 0.45); c.top.rotation.x -= w * 0.35; k.body.rotation.z = w * 0.1; }
    if (now === 'hop') { const a = Math.abs(Math.sin(u * 6.2832)); tuck.position.y += a * 0.55; k.claws.forEach((c, i) => c.arm.rotation.set(-a * 0.9, 0, (i ? 1 : -1) * a * 0.7)); oh = a > 0.5; }
    if (now === 'hide') { const q = during(u, 0.04, 0.17, 0.66, 0.9), pk = during(u, 0.38, 0.5, 0.66, 0.72); crabHold.position.z = 0.38 - q * 0.76 + pk * 0.28; crabHold.scale.setScalar(1.1 * (1 - q * 0.62 + pk * 0.14)); tucked = q > 0.8 && pk < 0.15; }
    if (now === 'dance') { const w = during(u, 0, 0.1, 0.9, 1), b = Math.sin(t * 7.5); tuck.position.y += Math.abs(b) * 0.1 * w; tuck.rotation.z = Math.sin(t * 3.75) * 0.13 * w; k.claws.forEach((c, i) => { c.arm.rotation.x = -w * (0.8 + b * (i ? -0.5 : 0.5)); c.arm.rotation.z = (i ? 1 : -1) * w * 0.6; }); }
    k.eyes.forEach((e) => { e.lid.rotation.x = lerp(-1.2, Math.PI / 2, shut); e.look.position.set(me.dir * 0.05 + Math.sin(t * 0.7) * 0.02, 0, 0); e.look.visible = shut < 0.8; e.lash.visible = shut >= 0.8; });
    k.crab.visible = !tucked; k.oh.visible = oh; k.smile.visible = !oh; glass.emissiveIntensity = skyName === 'night' || skyName === 'dusk' ? 1.8 : 0.9;
    if (say && !say.hidden) { const p = V(me.x, 2.75, me.z).project(camera); const w = hero.clientWidth; say.style.transform = `translate(${clamp((p.x * 0.5 + 0.5) * w, 150, w - 150)}px, ${(-p.y * 0.5 + 0.5) * hero.clientHeight}px) translate(-50%, -100%)`; }
  }

  function aimCamera() { const tall = camera.aspect < 0.8; camera.position.set(camX, tall ? 5.6 : 4.3, tall ? 12.5 : 11); camera.lookAt(camX, tall ? 1.7 : 1.55, -3); }
  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = camera.aspect < 0.8 ? 50 : camera.aspect < 1.3 ? 44 : 38; camera.updateProjectionMatrix(); aimCamera();
    camera.updateMatrixWorld(); skyTo(0.5 - V(camX, camera.position.y, -4000).project(camera).y / 2);
    if (calm) frame(performance.now());
  }
  let before = 0;
  function frame(ms) {
    const dt = Math.min(0.05, (ms - before) / 1000 || 0.016); before = ms; clock = ms / 1000;
    camX = drag ? goal : lerp(camX, goal, 1 - Math.exp(-dt * 4.5));
    aimCamera();
    sun.position.set(camX + sky.at[0], sky.at[1], sky.at[2]); sun.target.position.set(camX, 0, 0);
    far.position.x = camX; sea.position.x = camX; clouds.forEach((c, i) => { c.position.x = ((c.position.x + 105 + (calm ? 0 : dt) * (0.25 + i * 0.04)) % 210) - 105; });
    seaMat.uniforms.t.value = calm ? 2 : clock;
    for (const q of pieces) { const to = q === hover ? 1 : 0; if (Math.abs(q.lift - to) > 0.004) { q.lift = lerp(q.lift, to, 1 - Math.exp(-dt * 12)); place(q); } }
    const p = flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = flagRest[i * 3] + 0.31; p.setZ(i, Math.sin(x * 9 - clock * 5) * 0.07 * x * 1.6); } p.needsUpdate = true;
    crab(dt, clock); tellDay(); renderer.render(scene, camera);
  }
  new ResizeObserver(resize).observe(holder); resize();

  // Only draws while it can be seen.
  let on = null; const run = (yes) => { if (yes === on) return; on = yes; renderer.setAnimationLoop(yes ? frame : null); };
  let visible = true; const check = () => run(visible && !document.hidden && !(box && box.open));
  new IntersectionObserver((x) => { visible = x[0].isIntersecting; check(); }).observe(holder);
  document.addEventListener('visibilitychange', check);
  if (box) new MutationObserver(check).observe(box, { attributes: true, attributeFilter: ['open'] });
  check();
}

if (hero && holder) {
  try { start(); } catch (e) { hero.classList.add('flat'); console.warn('The beach needs WebGL. The shelf below has everything.', e?.message); }
}
