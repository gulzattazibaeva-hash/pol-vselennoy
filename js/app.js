import * as THREE from 'three';
import { OBJECTS, CATS, TOUR, CLASSES, RSUN, LAYERS } from './data.js';
import { STARS } from './stars.js';
import { starInfo, starName, CONS, NOM } from './starinfo.js';
import { buildSystems } from './systems.js';
import { BUILD, Cloud, galaxyCloud, rng, tempColor, shared } from './models.js';
import { toScene, makeFlight, lyText, lenText, yearsText, voyagerYears, human, peaText, plural, LY_KM, R_EARTH_KM } from './nav.js';

const $ = s => document.querySelector(s), canvas = $('#sky');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(pointer: coarse)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone || devicePixelRatio < 2, stencil: false, powerPreference: 'high-performance' }); }
catch (e) { $('#loader').innerHTML = '<p>Браузер не смог включить 3D. Обнови браузер или включи аппаратное ускорение в его настройках.</p>'; throw e; }
const gpu = (() => { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; })();
const low = /HD Graphics( [2-5]\d{3})?\b|Mali-[4T]|Adreno \(TM\) [3-5]|SwiftShader|llvmpipe|Basic Render/i.test(gpu) || (navigator.hardwareConcurrency || 8) <= (phone ? 4 : 2); shared.low = low || phone;
const lite = low || phone; // меньше точек в фоне
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03050c);
const cam = new THREE.PerspectiveCamera(50, 1, .05, 3e5);
const VIEW = 10; // камера всегда в 10 единицах от точки, вокруг которой вращается; меняется масштаб мира
const DMAX = 1.7e11;

// ───── объекты ─────
const objs = OBJECTS.map(o => ({ ...o })), byId = Object.fromEntries(objs.map(o => [o.id, o]));
const hosts = [];
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
for (const o of objs) {
  if (o.centered || o.id === 'earth') o.P = [0, 0, 0];
  else o.P = toScene(o.ra, o.dec, o.d);
}
for (const o of objs) {
  const off = [.8, .12, .59];
  if (o.near) { const h = byId[o.near[0]]; o.P = h.P.map((c, i) => c + off[i] * o.near[1]); o.hostP = h.P; }
  if (o.host) { const [name, T, R, a, two] = o.host; o.hostP = o.P; o.P = o.P.map((c, i) => c + off[i] * a * 1.5813e-5);
    hosts.push({ id: 'host-' + o.id, name, kind: 'Звезда этой планеты', m: 'star', T, r: R * RSUN, P: o.hostP, minor: 1 });
    if (two) hosts.push({ id: 'host2-' + o.id, name, m: 'star', T: 3300, r: .226 * RSUN, P: o.hostP.map((c, i) => c + [.3, 0, -.4][i] * .22 * 1.5813e-5 / .5), minor: 1 }); }
}
const SY = buildSystems(byId); // Солнечная система на сегодня и системы у других звёзд
objs.push(...SY.objs); const all = [...objs, ...hosts.filter(h => h.id.startsWith('host2-'))];
for (const h of all) if (h.minor) h.P = byId[h.id.slice(6)].hostP.map((c, i) => c + [.3, 0, -.4][i] * .22 * 1.5813e-5 / .5);
const MARK = { star: 0, planet: '#8fd9c0', nebula: '#ff86ac', cluster: '#a9c6ff', extreme: '#c09bff', galaxy: '#ffdca6', big: '#ffb454', home: '#ffffff', solar: '#8fd9c0', system: '#ffe2a8' };
for (const o of all) { o.col = o.T ? tempColor(o.T) : new THREE.Color(o.solar && o.tint || MARK[o.cat] || '#fff').convertLinearToSRGB(); o.key = Math.log10(Math.max({ galaxy: Math.min(o.d, 3e9) * 1.2, big: o.r * 5, nebula: o.d * 1.5, cluster: o.d * 1.5, extreme: o.d * 1.5 }[o.cat] || o.d * 1.6, 8)); }
byId['milky-way'].key = 5.1; byId.earth.key = byId.sun.key = 1; if (byId.cmb) byId.cmb.key = 10.9;

// ───── фон: программные звёзды, наша Галактика, сеть галактик ─────
const layers = [];
function layer(cloud, P, scale, op) { scene.add(cloud); const l = { cloud, P, scale, op }; layers.push(l); return l; }
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (Math.log10(x) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)))); return t * t * (3 - 2 * t); };
const local = [];
{ // настоящие звёзды из каталога HYG
  const c = new Cloud();
  STARS.forEach((row, i) => { if (SY.hips.has(row[10])) return; const s = starInfo(row), P = toScene(row[0], row[1], row[2]), T = Math.round(s.T / 100) * 100;
    local.push({ id: 'gen-h' + i, gen: 1, real: s, row, d: row[2], en: row[6], name: s.name, kind: s.kind, cat: 'star', m: 'star', T, r: s.R * RSUN, P, col: tempColor(T), layers: LAYERS[s.lay] }); c.add(...P, .3 * Math.min(s.L, 3e4) ** .22, tempColor(T), 1); });
  layer(c.build({ min: 1.4, max: 8 }), [0, 0, 0], 1, D => 1 - step(8e3, 9e4, D));
}
{
  const R = rng(20261227), c = new Cloud();
  for (let i = 0; i < 5000; i++) {
    const q = 14 + 1700 * R() ** .62, u = 2 * R() - 1, f = R() * 6.2832, s = Math.sqrt(1 - u * u); let k = R(), cl = CLASSES[0]; for (const x of CLASSES) { cl = x; if ((k -= x[5]) < 0) break; }
    const t = R(), T = cl[1] + (cl[2] - cl[1]) * t, rad = cl[3] + (cl[4] - cl[3]) * t, P = [q * s * Math.cos(f), q * u * .55, q * s * Math.sin(f)], L = rad * rad * (T / 5772) ** 4;
    local.push({ id: 'gen-s' + i, gen: 1, cat: 'star', m: 'star', T: Math.round(T / 100) * 100, r: rad * RSUN, P, cls: cl, col: tempColor(T), layers: cl[6] });
    c.add(...P, .16 * L ** .22, tempColor(T), .7);
  }
  layer(c.build({ min: 1.3, max: 7 }), [0, 0, 0], 1, D => 1 - step(4e3, 6e4, D));
}
const mw = byId['milky-way'];
{
  const parts = galaxyCloud({ id: 'milky-way', look: 'spiral', arms: 4, wind: 3.4, bar: 4500, colors: ['#ffdcae', '#8fb0ff', '#ff6f9c'] }, lite ? 24000 : 52000);
  parts.forEach((p, i) => { // изнутри Галактика видна как мягкая полоса, снаружи как яркий диск
    const l = layer(p, mw.P, mw.r, (D, F) => { const out = Math.max(step(6e3, 5e4, D), F > 3e5 ? 1 : 0); l.cloud.material.uniforms.uMax.value = i ? (1.5 + 14 * out) * pxr : 200; return i ? .3 + .7 * out : .22 + .78 * out; });
  });
}
const fieldG = [], later = []; // далёкие галактики и указатель поиска готовим уже после первого кадра
{
  const R = rng(777), warm = new THREE.Color(1, .82, .62), blue = new THREE.Color(.62, .75, 1);
  const field = (N, ext, nodes, size, op) => {
    const c = new Cloud(), n = Array.from({ length: nodes }, () => { const u = 2 * R() - 1, f = R() * 6.2832, s = Math.sqrt(1 - u * u), q = ext * Math.cbrt(R()); return [q * s * Math.cos(f), q * u, q * s * Math.sin(f)]; });
    const E = []; n.forEach((a, i) => n.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), j]).sort((x, y) => x[0] - y[0]).slice(1, 4).forEach(e => E.push([a, n[e[1]]])));
    for (let i = 0, g = 0; i < N && g < N * 3; g++) { const [a, b] = E[Math.floor(R() * E.length)], t = R() ** 1.4, w = ext * .016, P = a.map((v, k) => v + (b[k] - v) * t + R.g() * w); if (Math.hypot(...P) < 1.6e7) continue; i++;
      const col = warm.clone().lerp(blue, R()); fieldG.push({ id: 'gen-g' + fieldG.length, gen: 1, cat: 'galaxy', m: 'galaxy', r: 2e4 + R() * 5e4, P, col, look: R() < .6 ? 'spiral' : R() < .7 ? 'elliptical' : 'irregular', far: ext > 1e9 }); c.add(P[0] / ext, P[1] / ext, P[2] / ext, size * (.5 + R()), col, .85); }
    layer(c.build({ kind: 2, min: 1.6, max: 14 }), [0, 0, 0], ext, op);
  };
  later.push(() => field(lite ? 3000 : 5000, 4.5e8, 260, .0022, (D, F) => Math.max(step(2e5, 6e6, D), F > 1.6e6 ? .75 : 0) * (1 - .85 * step(3e9, 3e10, D))));
  later.push(() => field(lite ? 4500 : 9000, 4.4e10, 520, .0016, (D, F) => Math.max(step(3e7, 1.5e9, D), F > 1.6e6 ? .5 : 0)));
}
// ───── линии орбит ─────
for (const q of SY.orbits) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.pts, 3)); q.line = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0x7f9fdc, transparent: true, depthWrite: false })); q.line.frustumCulled = false; q.line.visible = false; q.line.renderOrder = 1; scene.add(q.line); q.pts = null; }
function orbitPass(k, up) { const near = S.D < 1;
  for (const q of SY.orbits) { let op = 0; if (near) { tmp.set((q.P[0] - S.F[0]) * k, (q.P[1] - S.F[1]) * k, (q.P[2] - S.F[2]) * k); const dist = Math.max(tmp.distanceTo(cam.position), VIEW * .3), px = q.a * k / dist * up; op = dist > 4e4 ? 0 : Math.min(1, Math.max(0, (px - 9) / 22)) * step(q.a * .025, q.a * .12, S.D); }
    q.line.visible = op > .02; if (op > .02) { place(q.line, q.P, k, q.a * k); q.line.material.opacity = op * (S.focus?.id === q.of ? .85 : .38); } } }
// ───── метки объектов ─────
const mk = (() => { const c = new Cloud(); all.forEach(o => c.add(0, 0, 0, 1, o.col, 1)); const p = c.build({ min: 1, max: 60 }); p.geometry.attributes.position.usage = p.geometry.attributes.aSize.usage = THREE.DynamicDrawUsage; p.renderOrder = 4; scene.add(p); return p; })();
const labels = new Map();
for (const o of objs) { const b = document.createElement('button'); b.className = 'lab'; b.textContent = o.label || o.name; b.tabIndex = -1; b.onclick = () => go(o); $('#labels').append(b); labels.set(o, { el: b, on: false, w: 0 }); }

// ───── состояние камеры ─────
const S = { F: [0, 0, 0], D: 6e-9, th: .6, ph: 1.2, focus: byId.earth, flight: null, vth: 0, vph: 0, cut: false, gen: null, tour: -1, idle: 0 };
const camDir = (th = S.th, ph = S.ph) => new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
const viewSize = o => ({ blackhole: 4.6, galaxy: 2.6, nebula: 2.7, cluster: 2.6, gcluster: 2.5, cmb: 3.4, pulsar: 6, none: 2.9, system: 2.7 }[o.m] || (o.look === 'saturn' ? 6.4 : 4.2)) * (cam.aspect < .8 ? 1.7 : 1);
const toEarth = o => new THREE.Vector3(...unit(o.P.map(c => -c)));

function orient(o) { // ось модели и удобный ракурс
  if (o.q) return; const R = rng(o.id.length * 977 + Math.round((o.ra || 0) * 100) + (o.gen ? parseInt(o.id.slice(5)) : 0)), e = Math.hypot(...o.P) ? toEarth(o) : new THREE.Vector3(.4, .4, 1).normalize();
  const side = new THREE.Vector3(R() - .5, R() - .5, R() - .5).cross(e).normalize(); o.q = new THREE.Quaternion();
  if (o.m === 'galaxy') { side.crossVectors(e, new THREE.Vector3(0, 1, 0)).normalize(); const n = e.clone().applyAxisAngle(side, (o.tilt ?? R() * 80) * Math.PI / 180); o.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); const a = (['sombrero', 'dustlane'].includes(o.look) ? 76 : 50) * Math.PI / 180; o.view = n.clone().applyAxisAngle(side, -a); }
  else if (o.m === 'system') { const n = new THREE.Vector3(...o.n), ax = new THREE.Vector3(0, 1, 0).cross(n).normalize(); o.view = n.applyAxisAngle(ax, .92); }
  else if (o.m === 'none') { o.view = new THREE.Vector3(-.35, .8, .5).normalize(); }
  else if (o.m === 'nebula') { const m = new THREE.Matrix4().lookAt(e, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); o.q.setFromRotationMatrix(m); o.view = e.clone().applyAxisAngle(side, .2); }
  else if (o.m === 'blackhole') { o.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(.18, 1, .1).normalize()); o.view = new THREE.Vector3(.55, .16, .8).normalize(); }
  else if (o.m === 'planet' || o.m === 'earth') { const s = new THREE.Vector3(...unit((o.hostP || byId.sun.P).map((c, i) => c - o.P[i]))); o.sun = s; if (o.pole) o.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...o.pole));
    if (o.look === 'saturn') { const p = new THREE.Vector3(...o.pole), lit = Math.sign(s.dot(p)) || 1; o.view = s.clone().addScaledVector(p, -s.dot(p)).normalize().applyAxisAngle(p, .75).addScaledVector(p, lit * .42).normalize(); } else o.view = s.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), .85).add(new THREE.Vector3(0, .25, 0)).normalize(); }
  else o.view = e.clone().applyAxisAngle(side, .35);
}

function go(o, { D, fast } = {}) {
  if (o.gen && S.gen !== o) { if (S.gen?.model) { scene.remove(S.gen.model.group); S.gen.model = null; } S.gen = o; }
  orient(o); setCut(false); S.focus = o; const w1 = D || o.r * viewSize(o), v = o.view, th1 = Math.atan2(v.x, v.z), ph1 = Math.acos(Math.max(-.97, Math.min(.97, v.y)));
  const f = makeFlight(S.F, S.D, o.P, w1), T = fast || calm ? .01 : Math.min(7, Math.max(1.4, 1 + f.S * .11)); let dth = (th1 - S.th) % 6.28318; if (dth > Math.PI) dth -= 6.28318; if (dth < -Math.PI) dth += 6.28318;
  S.flight = { f, T, t: 0, th0: S.th, ph0: S.ph, dth, dph: ph1 - S.ph }; S.vth = S.vph = 0; showCard(o); if (!o.gen && !o.minor) history.replaceState(null, '', '#' + o.id);
}

// ───── кадр ─────
const tmp = new THREE.Vector3(); let W = 1, H = 1, last = 0, pxr = 1, quality = 1;
function resize() { W = innerWidth; H = innerHeight; pxr = Math.min(devicePixelRatio || 1, phone ? (low ? 1.25 : 1.6) : low ? 1 : 1.75) * quality; renderer.setPixelRatio(pxr); renderer.setSize(W, H, false); cam.aspect = W / H; shift(); cam.updateProjectionMatrix(); shared.uPx.value = H * pxr / 2 / Math.tan(cam.fov * Math.PI / 360); }
function shift() { // карточка не должна закрывать объект
  const open = !$('#card').hidden; if (!open) cam.clearViewOffset(); else if (W > 820) cam.setViewOffset(W, H, 200, 0, W, H); else cam.setViewOffset(W, H, 0, H * .24, W, H); cam.updateProjectionMatrix();
}
let LF = null, LD = 0;
const place = (g, P, k, s) => { g.position.set((P[0] - S.F[0]) * k, (P[1] - S.F[1]) * k, (P[2] - S.F[2]) * k); g.scale.setScalar(s); };

function frame(dt) {
  shared.uTime.value += dt;
  if (S.flight) { const q = S.flight; q.t = Math.min(1, q.t + dt / q.T); const e = q.t < .5 ? 4 * q.t ** 3 : 1 - (-2 * q.t + 2) ** 3 / 2, a = q.f.at(e); S.F = a.P; S.D = a.w; S.th = q.th0 + q.dth * e; S.ph = q.ph0 + q.dph * e; if (q.t >= 1) S.flight = null; }
  else { S.th += S.vth * dt; S.ph = Math.min(3.05, Math.max(.09, S.ph + S.vph * dt)); const d = Math.exp(-dt * 4); S.vth *= d; S.vph *= d; S.idle += dt; if (S.idle > 6 && !calm && !S.cut) S.th += dt * .025; }
  const k = VIEW / S.D, dir = camDir(); cam.position.copy(dir).multiplyScalar(VIEW); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const Fl = Math.hypot(...S.F), up = shared.uPx.value / pxr, far = Math.max(step(1e5, 3e6, S.D), Fl > 1.6e6 ? 1 : 0);
  for (const l of layers) { const op = l.op(S.D, Fl); l.cloud.visible = op > .01; if (!l.cloud.visible) continue; place(l.cloud, l.P, k, l.scale * k); l.cloud.material.uniforms.uScale.value = l.scale * k; l.cloud.material.uniforms.uOp.value = op; }
  const pos = mk.geometry.attributes.position, sz = mk.geometry.attributes.aSize; let built = 0; const n = all.length + (S.gen ? 1 : 0); orbitPass(k, up); let models = 0;
  for (let i = 0; i < n; i++) { const o = i < all.length ? all[i] : S.gen;
    tmp.set((o.P[0] - S.F[0]) * k, (o.P[1] - S.F[1]) * k, (o.P[2] - S.F[2]) * k); const dist = tmp.distanceTo(cam.position), px = o.r * k / dist * up; o.dist = dist; o.px = px; o.sepx = o.m === 'system' ? px * o.far / o.r : o.own ? byId[o.starOf].sepx ?? 0 : o.a ? o.a * k / dist * up : 1e9;
    let vis = o.m !== 'none' && o.m !== 'system' && px > (o === S.focus ? .8 : 2.2) && !(o.m === 'gcluster' && far < .02 && o !== S.focus) && !(o.m === 'cmb' && S.D < 4e9);
    if (vis && ['star', 'planet', 'earth', 'pulsar', 'blackhole'].includes(o.m) && dist > 2.5e5) vis = false;
    if (vis && !o.model && built < 1) { orient(o); o.model = BUILD[o.m](o, low); o.model.group.quaternion.copy(o.q); scene.add(o.model.group); built++; if (o.sun) o.model.setSun(o.sun); if (o === S.focus && S.cut) o.model.cut(true, dir); }
    if (o.model) { models++; const g = o.model.group; g.visible = vis; if (vis) { place(g, o.P, k, o.r * k); for (const c of o.model.clouds || []) { c.material.uniforms.uScale.value = o.r * k; c.material.uniforms.uOp.value = o.m === 'gcluster' ? Math.max(far, o === S.focus ? .6 : 0) * (o.look === 'web' && o !== S.focus ? .35 : 1) : 1; } if (o.model.mat) o.model.mat.uniforms.uOp.value = step(4e9, 6e10, S.D); o.model.update(dt, cam); } }
    if (i < all.length) { pos.setXYZ(i, tmp.x, tmp.y, tmp.z); const m = px > 7 || o.m === 'none' || o.m === 'system' || o.m === 'cmb' || o.a && o.sepx < 7 || (o.minor && dist > 1e6) || (o.m === 'gcluster' && far < .3) ? 0 : (o.starOf && byId[o.starOf].sepx > 40 ? 20 : o.cat === 'star' ? 9 : 8) * (1 - Math.max(0, px - 3) / 4); sz.setX(i, m * pxr * dist / shared.uPx.value); }
  }
  if (models > (lite ? 9 : 18)) evict();
  pos.needsUpdate = sz.needsUpdate = true; renderer.render(scene, cam); const still = !S.flight && !ptr.size && Math.abs(S.vth) < .02 && S.F === LF && S.D === LD; LF = S.F; LD = S.D; labelPass(still); hud();
}

function evict() { // самые далёкие невидимые модели убираем из памяти, при возвращении они построятся снова
  let far = null; for (const o of all) if (o.model && !o.model.group.visible && o !== S.focus && (!far || o.dist > far.dist)) far = o; if (!far) return;
  scene.remove(far.model.group); far.model.group.traverse(x => { if (x.isPoints || x.geometry?.type === 'RingGeometry') x.geometry.dispose(); if (x.material) { x.material.uniforms?.uTex?.value.dispose(); x.material.dispose(); } }); far.model = null;
}

let lt = 0;
const V = new THREE.Vector3(), FP = new THREE.Vector3();
function labelPass(still) {
  const now = performance.now(); if (still && now - lt < 120) return; const used = [], ld = Math.log10(Math.max(S.D, 25)), v = V, c = [];
  for (const o of objs) {
    if (o.m === 'system' ? o.quiet || o.sepx > 30 : o.own ? o.sepx <= 30 : o.sepx < 16) continue;
    const here = o.id === 'earth' && S.D > 2e3 && S.D < 3e6, same = here || S.D < 1 && o.dist < 4e4 && o !== S.focus, diff = Math.abs((o.key ?? 1) - ld);
    if (o === S.focus && o.px > 12) continue; if (o.m === 'cmb' && S.D < 2e10) continue; if (o.id === 'milky-way' && (S.D < 1.5e4 || Math.hypot(...S.F) > 3e7)) continue;
    if (!same && (diff > 2.6 || o.dist > 60 * VIEW * Math.max(S.D, 25) / S.D)) continue; c.push([same ? o.starOf ? -2 : -1 : diff, o]);
  }
  c.sort((a, b) => a[0] - b[0]); const show = new Set(), fp = FP.set(0, 0, 0); if (S.focus) fp.set(...S.focus.P.map((p, i) => (p - S.F[i]) * VIEW / S.D)); fp.project(cam);
  for (const [, o] of c) { v.set(o.P[0] - S.F[0], o.P[1] - S.F[1], o.P[2] - S.F[2]).multiplyScalar(VIEW / S.D).applyMatrix4(cam.matrixWorldInverse); if (v.z > 0) continue; v.applyMatrix4(cam.projectionMatrix);
    const x = (v.x + 1) * W / 2, y = (1 - v.y) * H / 2; if (x < -20 || x > W + 20 || y < 60 || y > H - 110) continue; if (S.focus?.px > 12 && S.focus.m !== 'system' && o !== S.focus && S.focus.dist < 50 && Math.hypot(v.x - fp.x, v.y - fp.y) < 1e-3) continue; const L = labels.get(o); if (o.id === 'earth') { const t = S.D > 2e3 ? 'Мы здесь' : o.name; if (L.el.textContent !== t) L.el.textContent = t; } L.w ||= (o.label || o.name).length * 7.4 + 14; const x0 = x + 9, box = [x0 - 14, y - 12, x0 + L.w, y + 12];
    if (used.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue; used.push(box); show.add(o); L.el.style.transform = `translate(${x0.toFixed(1)}px,${(y - 11).toFixed(1)}px)`; if (used.length > (W < 600 ? 12 : 26)) break; }
  for (const [o, L] of labels) { const on = show.has(o) && !(S.flight && S.flight.t < .92 && S.flight.t > .05); if (on !== L.on) { L.on = on; L.el.classList.toggle('on', on); } } lt = now;
}
let hudT = '', hudL = -2; const lvB = [...document.querySelectorAll('#levels button')];
function hud() { const w = 2 * S.D * Math.tan(cam.fov * Math.PI / 360) * cam.aspect * 120 / W, t = lenText(w); if (t !== hudT) { hudT = t; $('#scale span').textContent = t; } const Fl = Math.hypot(...S.F), lv = S.D < 1 ? (Fl > 1e-2 ? -1 : S.focus === byId.earth && S.D < 1e-6 ? 0 : 1) : S.D < 6e3 ? (Fl < 3e3 ? 2 : -1) : S.D < 6e5 ? (Fl < 1e5 ? 3 : -1) : S.D < 3e9 ? 4 : 5; if (lv !== hudL) { hudL = lv; lvB.forEach((b, i) => b.classList.toggle('on', i === lv)); } }
// Если кадры медленные, рисуем чуть менее чётко, чтобы полёт оставался плавным. Паузы скрытой вкладки не считаем.
const Q = { ema: .025, wait: 0, focus: null };
function adapt(dt) {
  if (S.focus !== Q.focus) { Q.focus = S.focus; Q.up = true; }
  if (dt > .3) return; Q.ema += (dt - Q.ema) * .12; if ((Q.wait += dt) < .7) return;
  if (Q.ema > .036 && quality > .5) { quality = Math.max(.5, quality * .8); Q.up = false; } else if (Q.ema < .021 && quality < 1 && Q.up) quality = Math.min(1, quality * 1.2); else return;
  Q.wait = 0; Q.ema = .028; resize();
}
// Когда ничего не трогают, рисуем около 30 кадров в секунду: телефон и ноутбук меньше греются
const resting = () => !S.flight && !ptr.size && S.idle > 2 && Math.abs(S.vth) + Math.abs(S.vph) < .02;
function loop(t) { requestAnimationFrame(loop); const rest = resting(); if (rest && t - last < 29) return; const dt = (t - last) / 1000 || 0; last = t; if (!rest) adapt(dt); frame(Math.min(.2, dt)); }

// ───── карточка ─────
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function describe(o) { // программные объекты: честная пометка
  if (!o.gen) return o; const d = Math.hypot(...o.P); o.d = d; o.ra = 0;
  if (o.real) { const s = o.real; return Object.assign(o, { what: s.what, why: s.why, size: `примерно ${s.R < 10 ? s.R.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : Math.round(s.R / (s.R > 100 ? 10 : 1)) * (s.R > 100 ? 10 : 1)} размера Солнца`, approx: d > 1000 ? 'Это далеко, поэтому расстояние измерено неточно.' : '',
    facts: [`Температура поверхности около ${human(o.T)} K.`, s.L >= 1.5 ? `Светит примерно в ${human(+s.L.toPrecision(2))} раз сильнее Солнца.` : s.L > .67 ? 'Светит почти как Солнце.' : 'Светит слабее Солнца.', s.mag < 1.5 ? 'Одна из самых ярких звёзд неба.' : s.mag < 3.5 ? 'Хорошо видна даже в городе.' : s.mag < 5 ? 'Видна глазом за городом.' : 'Видна глазом только в очень тёмном месте.'] }); }
  if (o.cat === 'star') { const [c, , , , , , , kind, txt] = o.cls; return Object.assign(o, { name: `Звезда № ${+o.id.slice(5) + 1}`, kind, what: txt, why: 'Её добавила программа, чтобы космос не был пустым: настоящих звёзд слишком много, и большинство никто не описал.', size: `${human(o.r / RSUN)} размера Солнца`, facts: [`Класс ${c}, температура поверхности около ${human(o.T)} °C.`, o.T > 7500 ? 'Чем горячее звезда, тем она голубее.' : 'Чем холоднее звезда, тем она краснее.'] }); }
  const g = { spiral: ['Спиральная галактика', 'Звёздный диск с рукавами, похожий на Млечный Путь.', ['Ядро', 'Балдж из старых звёзд', 'Диск с рукавами', 'Гало']], elliptical: ['Эллиптическая галактика', 'Шар из старых звёзд. Новые там почти не рождаются.', ['Ядро', 'Старые звёзды', 'Гало']], irregular: ['Неправильная галактика', 'Галактика без чёткой формы. Часто её исказили соседи.', ['Облака молодых звёзд', 'Газ и пыль']] }[o.look];
  o.colors ||= ['#ffdfae', '#8fb0ff', '#ff6f9c']; o.arms ||= 2 + (+o.id.slice(5) % 3);
  return Object.assign(o, { name: `Галактика № ${+o.id.slice(5) + 1}`, kind: g[0], what: g[1], layers: g[2].map(x => [x, 0, '']), why: 'Её добавила программа, чтобы показать, как галактики собраны в нити и скопления.', size: `около ${human(Math.round(o.r / 5e3) * 1e4)} световых лет`, facts: ['В видимой Вселенной от сотен миллиардов до триллионов галактик.'] });
}
const compare = o => {
  if (o.m === 'system') return '';
  const r = o.rh || o.r, q = r * LY_KM / R_EARTH_KM; if (o.id === 'earth') return ''; const who = o.rh ? 'горизонт событий' : 'этот объект';
  if (r > .01) return `<p>Поперёк него уместилось бы ${human(2 * r / (2 * RSUN))} Солнц в ряд.</p>`;
  let svg = ''; if (q < 150 && q > .02) { const R = q > 1 ? 46 : 46 * q, e = q > 1 ? 46 / q : 46; svg = `<svg viewBox="0 0 240 100" role="img" aria-label="Сравнение размеров"><circle cx="70" cy="50" r="${Math.max(.6, R)}" fill="var(--warm)"/><circle cx="180" cy="50" r="${Math.max(.6, e)}" fill="var(--earth)"/></svg><div class="cap"><span>${esc(o.name)}</span><span>Земля</span></div>`; }
  return svg + `<p>Если бы Земля была горошиной в 6 мм, ${who} был бы размером ${peaText(r)}.</p>`;
};
const kmText = ly => { const km = ly * LY_KM; return `${human(km)} км`; };
const lightText = ly => { const m = ly * 525960; return m < 1 ? `${(m * 60).toFixed(1).replace('.', ',')} секунды` : m < 90 ? `${Math.round(m)} ${plural(Math.round(m), 'минуту', 'минуты', 'минут')}` : `${(m / 60).toFixed(1).replace('.', ',')} часа`; };
const dot = o => `<i style="background:#${(o.dotc ||= o.col.clone().convertSRGBToLinear().getHexString())}"></i>`;
const kidsHtml = (o, L) => `<div class="kids">${L.map(id => { const x = byId[id]; return `<button data-go="${id}"${x === o ? ' aria-current="true"' : ''}>${dot(x)}${esc(x.label || x.name)}</button>`; }).join('')}</div>`;
function places(o) { // планеты системы, спутники и дорога к соседям
  const sys = byId[o.m === 'system' ? o.id : o.sys], up = o.par && byId[o.par], fam = up || o; if (!sys) return ''; let h = '';
  if (o.m === 'system') h += `<section><h2>Звезда и планеты</h2>${kidsHtml(o, [o.host, ...o.kids])}</section>`;
  if (fam.kids && fam.m !== 'system') h += `<section><h2>${fam.kids.length > 1 ? 'Спутники' : 'Спутник'}</h2>${kidsHtml(o, up ? [up.id, ...up.kids] : fam.kids)}</section>`;
  if (o.m !== 'system') h += `<section><h2>Чья это система</h2>${kidsHtml(o, [sys.id])}${up ? '' : kidsHtml(o, [sys.host, ...sys.kids].filter(x => x !== o.id))}</section>`;
  return h;
}
function showCard(o) {
  if (o.minor) { o.what ||= 'Звезда, вокруг которой летает эта планета.'; o.d ||= Math.hypot(...o.P); o.why ||= 'Даёт планете свет и тепло.'; o.size ||= `${human(o.r / RSUN)} размера Солнца`; o.facts ||= [`Температура поверхности около ${human(o.T)} K.`]; }
  describe(o); const c = $('#card'), solid = o.layers?.[0]?.[1], tour = S.tour >= 0;
  const dist = o.id === 'earth' ? '<p>Ты уже здесь.</p>' : o.id === 'sys-solar' ? '<p>Ты внутри неё.</p>' : o.id === 'sun' ? '<p><b>150 млн км</b></p><p>Свет долетает за 8 минут 20 секунд.</p>' : o.solar ? `<p><b>${kmText(o.d)}</b></p><p>Это сегодня: планеты движутся, и расстояние меняется. Свет летит ${lightText(o.d)}.</p>` : o.id === 'cmb' ? `<p><b>${lyText(o.d)}</b> во все стороны</p><p>Этот свет летел к нам ${o.lookback} лет.</p>` :
    `<p><b>${o.id === 'milky-way' ? 'до центра ' : ''}${lyText(o.d)}</b></p>${o.approx ? `<p>${esc(o.approx)}</p>` : ''}${o.lookback ? `<p>Свет летел к нам ${o.lookback} лет. За это время Вселенная расширилась, поэтому сейчас объект дальше.</p>` : `<p>Свет летит ${yearsText(o.d)}. Зонд «Вояджер-1» летел бы примерно ${yearsText(voyagerYears(o.d))}.</p>`}`;
  c.innerHTML = `<button class="x" aria-label="Закрыть">×</button><p class="kind">${esc(o.kind || '')}</p><h1>${esc(o.name)}</h1>${o.kk ? `<p class="kk">по-казахски: ${esc(o.kk)}</p>` : ''}${o.gen && !o.real ? '<p class="gen">Создано программой, такого объекта в каталогах нет</p>' : ''}
  <section><h2>Что это</h2><p>${esc(o.what)}</p></section>${o.m === 'system' ? places(o) : ''}
  ${o.layers ? `<section><h2>Что внутри</h2>${solid ? '<button class="cut" aria-pressed="false">Разрезать и посмотреть</button>' : ''}<ol class="lay">${o.layers.map(l => `<li>${l[2] ? `<i style="background:${l[2]}"></i>` : ''}${esc(l[0])}</li>`).join('')}</ol>${solid ? '<p class="note">Толщина слоёв показана условно.</p>' : ''}</section>` : ''}
  <section><h2>Зачем нужен</h2><p>${esc(o.why)}</p></section>
  <section><h2>Сколько от Земли</h2>${dist}</section>
  <section><h2>Размер</h2><p>${esc(o.size)}</p>${compare(o)}</section>
  <section><h2>Факты</h2><ul>${o.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul></section>${o.m === 'system' ? '' : places(o)}
  ${o.wiki ? `<p class="src"><a href="https://en.wikipedia.org/wiki/${encodeURIComponent(o.wiki.replace(/ /g, '_'))}" target="_blank" rel="noopener">Подробнее об объекте (Википедия, на английском)</a></p>` : ''}${o.src ? `<p class="src">${o.cat === 'planet' ? `Как выглядит эта планета, никто не видел вблизи: рисунок поверхности придуман.${o.guess ? ' Размер посчитан по массе.' : ''} ` : ''}Данные о планетах: <a href="https://exoplanetarchive.ipac.caltech.edu/" target="_blank" rel="noopener">архив экзопланет NASA</a>.</p>` : ''}${o.real ? `<p class="src">Настоящая звезда${o.real.hip ? `, HIP ${o.real.hip}` : ''}. Координаты, расстояние и яркость: <a href="https://github.com/astronexus/HYG-Database" target="_blank" rel="noopener">HYG Database</a>, CC BY-SA 4.0. Температура и размер посчитаны нами: настоящие могут отличаться в полтора-два раза.</p>` : ''}`;
  c.hidden = false; c.scrollTop = 0; document.body.classList.add('open'); shift(); c.querySelector('.x').onclick = closeCard; c.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.tour = -1; go(byId[b.dataset.go]); }); const b = c.querySelector('.cut'); if (b) b.onclick = () => setCut(!S.cut);
  const T = $('#tour'); T.hidden = !tour; if (tour) { T.querySelector('span').textContent = `Экскурсия: ${S.tour + 1} из ${TOUR.length}`; T.querySelector('.next').textContent = S.tour === TOUR.length - 1 ? 'Закончить' : 'Дальше'; T.querySelector('.prev').disabled = S.tour === 0; }
}
function closeCard() { setCut(false); $('#card').hidden = true; document.body.classList.remove('open'); shift(); }
function setCut(on) { S.cut = on; S.focus?.model?.cut(on, camDir()); const b = $('#card .cut'); if (b) { b.textContent = on ? 'Собрать обратно' : 'Разрезать и посмотреть'; b.setAttribute('aria-pressed', on); } }

// ───── управление ─────
const ptr = new Map(); let moved = 0, pinch = 0;
const zoom = f => { if (S.flight) return; const o = S.focus, m = o ? o.r * (o.m === 'none' ? .02 : o.m === 'blackhole' ? 2.5 : o.m === 'system' ? .03 : ['galaxy', 'nebula', 'cluster', 'gcluster', 'cmb'].includes(o.m) ? .35 : o.look === 'saturn' ? 2.4 : 1.7) : 1e-9; S.idle = 0; S.D = Math.min(DMAX, Math.max(m, S.D * f)); };
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; S.vth = S.vph = 0; S.idle = 0; $('#hint').classList.add('off'); });
canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); S.idle = 0;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom((pinch / d) ** 1.8); pinch = d; return; }
  if (S.flight) return; const s = .0052; S.th -= dx * s; S.ph = Math.min(3.05, Math.max(.09, S.ph - dy * s)); S.vth = -dx * s * 14; S.vph = -dy * s * 14; });
const upf = e => { const had = ptr.delete(e.pointerId); pinch = 0; if (had && e.type === 'pointerup' && moved < 7 && !ptr.size) pick(e.clientX, e.clientY); if (ptr.size) moved = 99; };
canvas.addEventListener('pointerup', upf); canvas.addEventListener('pointercancel', upf);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * .0032)); $('#hint').classList.add('off'); }, { passive: false });

function pick(x, y) {
  const v = new THREE.Vector3(), k = VIEW / S.D; let best = null, bs = 1e9;
  const scr = P => { v.set(P[0] - S.F[0], P[1] - S.F[1], P[2] - S.F[2]).multiplyScalar(k).applyMatrix4(cam.matrixWorldInverse); if (v.z > 0) return 1e9; v.applyMatrix4(cam.projectionMatrix); return Math.hypot((v.x + 1) * W / 2 - x, (1 - v.y) * H / 2 - y); };
  for (const o of all) { if (o.m === 'system' || o.a && o.sepx < 14) continue; if (o.m === 'none' || o.m === 'cmb' || o.m === 'gcluster' && !(o.model?.group.visible) || o.minor && !(o.px > .5)) continue; const d = scr(o.P), R = Math.max(15, Math.min(o.px, 260)); if (d < R && !(o === S.focus && o.px > 40)) { const s = d + o.px * .6; if (s < bs) { bs = s; best = o; } } }
  if (!best) { bs = 11; if (S.D < 1.5e4 && Math.hypot(...S.F) < 1e4) for (const o of local) { const d = scr(o.P); if (d < bs) { bs = d; best = o; } } if (S.D > 1e6 || Math.hypot(...S.F) > 1.6e6) for (const o of fieldG) { const d = scr(o.P); if (d < bs) { bs = d; best = o; } } }
  if (best) { S.tour = -1; go(best.own && best.sepx < 30 ? byId[best.starOf] : best); }
}

// ───── меню ─────
const panel = $('#panel'), q = $('#q'); let cat = '';
const norm = s => s.toLowerCase().replace(/ё/g, 'е');
const words = t => norm(t).split(/[^a-zа-яәіңғүұқөһ0-9]+/).filter(Boolean), stem = w => w.length > 5 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w;
const typo = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return false; let p = Array.from({ length: b.length + 1 }, (_, i) => i), pp = p; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? pp[j - 2] + 1 : 99); pp = p; p = c; } return p[b.length] <= max; };
const conOf = (() => { // созвездие объекта: берём у ближайшей на небе звезды каталога
  let V8; const seen = {}; return o => {
    if (o.solar || !o.d || o.r > 1e6 || o.id === 'sun') return ''; const key = o.ra + ' ' + o.dec; if (key in seen) return seen[key];
    if (!V8) { V8 = new Float32Array(STARS.length * 3); STARS.forEach((s, i) => V8.set(toScene(s[0], s[1], 1), i * 3)); }
    const [x, y, z] = toScene(o.ra, o.dec, 1); let best = -2, at = 0; for (let i = 0; i < STARS.length; i++) { const d = V8[i * 3] * x + V8[i * 3 + 1] * y + V8[i * 3 + 2] * z; if (d > best) { best = d; at = i; } }
    const con = STARS[at][9]; return seen[key] = `${CONS[con] || ''} ${NOM[con] || ''}`; }; })();
const GREEK = Object.fromEntries('α альфа|β бета|γ гамма|δ дельта|ε эпсилон|ζ дзета|η эта|θ тета|ι йота|κ каппа|λ лямбда|μ мю|ν ню|ξ кси|ο омикрон|π пи|ρ ро|σ сигма|τ тау|υ ипсилон|φ фи|χ хи|ψ пси|ω омега'.split('|').map(x => x.split(' ')));
const ALIAS = { кеплер: 'kepler', траппист: 'trappist', пегасус: 'пегаса' };
let INDEX; // что где искать: имя отдельно, остальное отдельно
const index = () => INDEX ||= [...objs.map(o => ({ o, n: words(o.name + ' ' + (o.label || '')), w: words([conOf(o),o.kind, o.kk, o.wiki, CATS[o.cat], o.sys && byId[o.sys].name].join(' ')), k: o.cat === 'solar' ? -.2 : 0 })), ...local.filter(o => o.real).map(o => ({ o, n: words(o.name + ' ' + (o.en || ''))
    .filter(w => norm(CONS[o.real.con] || '').indexOf(w) < 0), w: words(`${CONS[o.real.con] || ''} ${NOM[o.real.con] || ''} ${GREEK[starName([...o.row.slice(0, 6), '', ...o.row.slice(7)])[0]] || ''} звезда ${o.real.hip ? 'hip ' + o.real.hip : ''}`), k: 1 + o.real.mag / 12 }))];
function search(t, cat) {
  const T = words(t).map(w => ALIAS[w] || w), full = norm(t).trim(), out = []; if (!T.length) return [];
  const hip = full.match(/^hip\s*(\d+)$/); if (hip) return index().filter(e => e.o.real?.hip === +hip[1]).map(e => e.o);
  const run = f => { for (const e of index()) { if (cat && e.o.cat !== cat) continue; let s = 0; for (const q of T) { const v = f(e, q); if (v < 0) { s = -1; break; } s += v; } if (s >= 0) out.push([norm(e.o.label || e.o.name) === full ? -1 : s / T.length + e.k * .5, e.o]); } };
  run((e, q) => e.n.includes(q) ? 0 : e.n.some(w => w.startsWith(q)) ? 1 : e.w.includes(q) ? 2 : q.length > 2 && e.w.some(w => w.startsWith(q)) ? 2.2 : q.length > 3 && !/\d/.test(q) && [...e.n, ...e.w].some(w => w.startsWith(stem(q))) ? 3 : q.length > 3 && e.n.some(w => w.includes(q)) ? 4 : -1);
  if (!out.length) run((e, q) => q.length > 3 && e.n.some(w => typo(q, w, q.length > 6 ? 2 : 1)) ? 5 : -1);
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const farText = o => o.id === 'earth' || o.id === 'sys-solar' || o.m === 'cmb' ? '' : o.solar || o.id === 'sun' ? kmText(o.d) : `${human(o.d)} св. ${o.d < 1e4 && o.d >= 5 && Number.isInteger(+o.d.toFixed(1)) ? 'лет' : o.d >= 1e4 || o.d >= 100 ? 'лет' : 'года'}`;
const hit = (name, T) => { let h = esc(name); for (const q of T) if (q.length > 1) { const i = norm(h).indexOf(q); if (i >= 0 && !h.includes('<')) h = h.slice(0, i) + '<mark>' + h.slice(i, i + q.length) + '</mark>' + h.slice(i + q.length); } return h; };
$('#cats').innerHTML = ['', ...Object.keys(CATS)].map(c => `<button data-c="${c}">${c ? CATS[c] : 'Все'}</button>`).join('');
function list() {
  const t = q.value.trim(), T = words(t); document.querySelectorAll('#cats button').forEach(b => { const on = b.dataset.c === cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const row = o => `<li><button data-id="${o.id}">${dot(o)}<b>${hit(o.name, T)}</b><em>${farText(o)}</em><small>${esc(o.kind)}</small></button></li>`;
  if (t) { const L = search(t, cat); $('#list').innerHTML = (L.length > 60 ? `<li class="h">Нашлось ${L.length}, показаны первые 60</li>` : '') + L.slice(0, 60).map(row).join('') || `<li class="none">Ничего не нашлось${cat ? ' в этом разделе. Нажми «Все» и попробуй ещё раз.' : '. Попробуй другое слово, например «Юпитер» или «Орион».'}</li>`; }
  else $('#list').innerHTML = Object.keys(CATS).filter(c => !cat || c === cat).map(c => { const L = objs.filter(o => o.cat === c); return `<li class="h">${CATS[c]}</li>` + L.map(row).join(''); }).join('');
  $('#list').scrollTop = 0;
}
let typing = 0;
$('#cats').onclick = e => { const b = e.target.closest('button'); if (b) { cat = b.dataset.c; list(); } };
$('#list').onclick = e => { const b = e.target.closest('button'); if (b) { const o = byId[b.dataset.id] || local.find(x => x.id === b.dataset.id); S.tour = -1; openPanel(false); go(o); } };
const openPanel = on => { if (on === !panel.hidden) return; panel.hidden = !on; $('#qx').hidden = !on; q.setAttribute('aria-expanded', on); if (on) list(); else { clearTimeout(typing); q.value = ''; q.blur(); } };
q.onfocus = () => openPanel(true); q.oninput = () => { openPanel(true); clearTimeout(typing); typing = setTimeout(list, 60); };
$('#qx').onclick = () => { if (q.value) { q.value = ''; list(); q.focus(); } else openPanel(false); };
const steps = e => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const L = [...document.querySelectorAll('#list button')], i = L.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1); e.preventDefault(); e.stopPropagation(); (i < 0 ? q : L[Math.min(i, L.length - 1)])?.focus(); };
q.onkeydown = e => { if (e.key === 'Enter' && q.value.trim()) { clearTimeout(typing); list(); $('#list button')?.click(); } else steps(e); }; $('#list').onkeydown = steps;
canvas.addEventListener('pointerdown', () => openPanel(false));
$('#rand').onclick = () => { S.tour = -1; const L = objs.filter(o => o !== S.focus); go(L[Math.floor(Math.random() * L.length)]); };
const tourTo = i => { if (i >= TOUR.length) { S.tour = -1; $('#tour').hidden = true; return closeCard(); } S.tour = Math.max(0, i); go(byId[TOUR[S.tour]]); };
$('#tourb').onclick = () => { openPanel(false); tourTo(0); }; $('#tour .next').onclick = () => tourTo(S.tour + 1); $('#tour .prev').onclick = () => tourTo(S.tour - 1); $('#tour .x').onclick = () => { S.tour = -1; $('#tour').hidden = true; };
const LV = [() => go(byId.earth), () => go(byId['sys-solar']), () => wide([0, 0, 0], 60), () => go(mw), () => wide([0, 0, 0], 7e6), () => go(byId.cmb)];
function wide(P, D) { S.tour = -1; $('#tour').hidden = true; const f = makeFlight(S.F, S.D, P, D); closeCard(); S.focus = null; S.flight = { f, T: calm ? .01 : Math.min(6, 1.2 + f.S * .11), t: 0, th0: S.th, ph0: S.ph, dth: .4, dph: 1.1 - S.ph }; }
document.querySelectorAll('#levels button').forEach((b, i) => b.onclick = () => { S.tour = -1; LV[i](); });
$('#in').onclick = () => zoom(.55); $('#out').onclick = () => zoom(1.8);
addEventListener('keydown', e => { if (e.target === $('#list') || e.target.closest('#panel') && e.key !== 'Escape') return; if (e.key === 'Escape') { if (!panel.hidden) openPanel(false); else closeCard(); } if (e.target.closest('input')) return; if (e.key === '+' || e.key === '=') zoom(.7); if (e.key === '-') zoom(1.4); if (e.key === 'ArrowLeft') S.vth = -1; if (e.key === 'ArrowRight') S.vth = 1; if (e.key === '/') { e.preventDefault(); openPanel(true); } });
addEventListener('resize', resize); addEventListener('hashchange', () => { const o = byId[location.hash.slice(1)]; if (o && o !== S.focus) go(o); });

resize(); orient(byId.earth); { const v = byId.earth.view; S.th = Math.atan2(v.x, v.z); S.ph = Math.acos(v.y); }
S.D = byId.earth.r * 5; const start = byId[location.hash.slice(1)]; if (start && start.id !== 'earth') go(start);
requestAnimationFrame(t => { last = t; loop(t); $('#loader').classList.add('off'); setTimeout(() => $('#loader').remove(), 700); later.push(index); const next = () => { const f = later.shift(); if (f) { f(); setTimeout(next, 60); } }; setTimeout(next, 250); });
window.PV = { boot: Math.round(performance.now()), S, SY, all, objs, search, go, byId, frame, tourTo, renderer, local, fieldG, pick, setCut, gpu, low, quality: () => quality };
