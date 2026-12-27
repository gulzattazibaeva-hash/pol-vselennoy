// node tests/test.mjs
import assert from 'node:assert/strict';
import { OBJECTS, CATS, TOUR } from '../js/data.js';
import { toScene, makeFlight, lyText, yearsText, voyagerYears } from '../js/nav.js';

const ids = new Set(OBJECTS.map(o => o.id));
assert.equal(ids.size, OBJECTS.length, 'повторяются id');
for (const o of OBJECTS) {
  for (const f of ['name', 'kind', 'what', 'why', 'size', 'wiki', 'm']) assert.ok(o[f], `${o.id}: нет ${f}`);
  assert.ok(CATS[o.cat], o.id); assert.equal(o.facts.length, 3, o.id); assert.ok(o.layers?.length, `${o.id}: нет строения`);
  assert.ok(o.r > 0 && o.d >= 0 && o.ra >= 0 && o.ra < 360 && Math.abs(o.dec) <= 90, o.id);
}
// центр Галактики лежит на оси X, её северный полюс на оси Y
const gc = toScene(266.405, -28.936, 1), np = toScene(192.8595, 27.1283, 1);
assert.ok(gc[0] > .9999, gc); assert.ok(np[1] > .9999, np);
// перелёты точны даже между Землёй и самой далёкой галактикой
const bits = [[4e-9, 1e-7, 8.6], [4e-9, 1e-2, 5e7], [1e-2, 4e-9, 5e7], [1e3, 1.6e11, 3e10], [1, 1, 5]];
for (const [w0, w1, u] of bits) {
  const P1 = [u * .6, u * .64, u * .48], f = makeFlight([0, 0, 0], w0, P1, w1); let prev = 0;
  for (let i = 0; i <= 200; i++) { const a = f.at(i / 200), d = Math.hypot(...a.P); assert.ok(a.w > 0 && Number.isFinite(a.w) && Number.isFinite(d), `${u}`); assert.ok(d >= prev - 1e-6 * u, 'назад лететь нельзя'); prev = d; }
  const a = f.at(.49999999), b = f.at(.50000001); assert.ok(Math.abs(a.w / b.w - 1) < 1e-3 && Math.hypot(...a.P.map((c, i) => c - b.P[i])) < 1e-3 * a.w + 1e-6 * u, `разрыв посередине ${u}`);
  const e = f.at(1 - 1e-9); assert.ok(Math.hypot(...e.P.map((c, i) => c - P1[i])) < w1, 'промах мимо цели');
}
assert.equal(lyText(4.246), '4,2 светового года'); assert.equal(lyText(25), '25 световых лет'); assert.equal(yearsText(41), '41 год');
assert.ok(voyagerYears(4.246) > 70000 && voyagerYears(4.246) < 80000);
const { STARS } = await import('../js/stars.js'), { starInfo, tempOf, radiusOf, CONS } = await import('../js/starinfo.js');
assert.ok(STARS.length > 8600); assert.equal(Object.keys(CONS).length, 88);
for (const s of STARS) { const i = starInfo(s); assert.ok(i.name && CONS[s[9]] && i.T > 1500 && i.R > .05 && i.R < 6000, JSON.stringify([s, i.T, i.R])); }
const sunR = radiusOf(4.83, 5772); assert.ok(Math.abs(sunR - 1) < .05, `Солнце: ${sunR}`);
// измеренные радиусы ярких звёзд (в Солнцах): обычная ошибка расчёта до 1,3 раза, наибольшая до 2,5
const KNOWN = { Canopus: 72, Procyon: 2.05, Capella: 12, Achernar: 8, Altair: 1.8, Spica: 7.5, Pollux: 9.1, Deneb: 203, Fomalhaut: 1.84, Regulus: 4, Bellatrix: 5.8, Alnilam: 42, Gacrux: 84, Dubhe: 27, Alphard: 50.5, Mirach: 86, Hamal: 15, Kochab: 42, Enif: 211, Denebola: 1.73, Mirfak: 68, Saiph: 22, Wezen: 215, Scheat: 95, Rasalgethi: 284 };
const err = Object.entries(KNOWN).map(([n, R]) => [Math.exp(Math.abs(Math.log(starInfo(STARS.find(s => s[6] === n)).R / R))), n]).sort((a, b) => a[0] - b[0]);
console.log('Ошибка размера: обычная в', err[12][0].toFixed(2), 'раза, наибольшая в', err.at(-1)[0].toFixed(2), err.at(-1)[1]);
assert.match(starInfo(STARS.find(s => s[6] === 'Dubhe')).kind, /гигант/);
assert.ok(err[12][0] < 1.3 && err.at(-1)[0] < 2.5);
// планетные системы
const { buildSystems, helio, KEPT } = await import('../js/systems.js'), { AU } = await import('../js/data.js'), { readFileSync } = await import('node:fs');
const E0 = helio('earth', Date.UTC(2026, 0, 3, 17)); assert.ok(Math.abs(Math.hypot(...E0) - .9833) < 2e-4, 'перигелий Земли');
const lon = id => { const a = helio(id, Date.UTC(2020, 11, 21, 18)), b = helio('earth', Date.UTC(2020, 11, 21, 18)); return Math.atan2(a[1] - b[1], a[0] - b[0]) * 180 / Math.PI; };
assert.ok(Math.abs(lon('jupiter') - lon('saturn')) < .3, 'великое соединение 21.12.2020 не получилось');
const byId = Object.fromEntries(OBJECTS.map(o => [o.id, { ...o, P: toScene(o.ra, o.dec, o.d) }])), SY = buildSystems(byId, Date.UTC(2026, 11, 27));
const all = [...OBJECTS.map(o => byId[o.id]), ...SY.objs]; assert.equal(new Set(all.map(o => o.id)).size, all.length);
for (const o of SY.objs) {
  for (const f of ['name', 'kind', 'what', 'why', 'size', 'wiki', 'm']) assert.ok(o[f], `${o.id}: нет ${f}`);
  assert.ok(CATS[o.cat] && o.r > 0 && o.d >= 0 && o.P.every(Number.isFinite) && o.facts.length === 3, o.id); assert.ok(o.m === 'system' || o.layers.length >= 3, o.id);
  assert.ok(!/undefined|NaN|null/.test(JSON.stringify([o.name, o.kind, o.what, o.why, o.size, o.facts])), o.id);
  if (o.m === 'system') { assert.ok(byId[o.host].starOf === o.id && byId[o.host].sys === o.id && o.kids.length); for (const k of o.kids) assert.ok(byId[k].sys === o.id, k); }
  if (o.a && !o.solar) { const q = Math.hypot(...o.P.map((c, i) => c - o.hostP[i])); assert.ok(Math.abs(q / o.a - 1) < 1e-3, `${o.id}: не на орбите`); }
}
assert.ok(Object.values(KEPT).every(k => byId[k].sys)); TOUR.forEach(t => assert.ok(byId[t], t));
assert.ok(Math.abs(byId.moon.d / 4.0632e-8 - 1) < .01 && Math.abs(byId.sun.d / AU - .983) < .003);
const slim = readFileSync(new URL('../vendor/three/entry.js', import.meta.url), 'utf8'); for (const f of ['app', 'models']) for (const [, n] of readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8').matchAll(/THREE\.(\w+)/g)) assert.ok(new RegExp(`\\b${n}\\b`).test(slim), `нет в three.slim.js: ${n}`);
console.log(`Систем: ${SY.objs.filter(o => o.m === 'system').length}, планет и спутников: ${all.filter(o => o.m === 'planet').length}`);
console.log(`Каталог: ${STARS.length} звёзд`);
console.log(`Проверено объектов: ${OBJECTS.length}, всё в порядке`);
