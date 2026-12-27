// Математика космоса без графики: координаты, плавный перелёт, понятные числа. Проверяется в tests/test.mjs.
export const LY_KM = 9.4607e12, R_EARTH_KM = 6371;

// Экваториальные координаты → сцена. X: к центру Галактики, Y: к её северному полюсу. Начало: Солнечная система.
export function toScene(ra, dec, d) {
  const a = ra * Math.PI / 180, b = dec * Math.PI / 180, x = Math.cos(b) * Math.cos(a), y = Math.cos(b) * Math.sin(a), z = Math.sin(b);
  const gx = -.0548755604 * x - .8734370902 * y - .4838350155 * z, gy = .4941094279 * x - .44482963 * y + .7469822445 * z, gz = -.867666149 * x - .1980763734 * y + .4559837762 * z;
  return [gx * d, gz * d, -gy * d];
}

// Перелёт ван Вейка: камера отдаляется, летит и приближается. Вторая половина считается от цели,
// чтобы на огромных расстояниях не терялась точность.
export function makeFlight(P0, w0, P1, w1, rho = 1.35) {
  const v = [P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]], u1 = Math.hypot(...v), r2 = rho * rho;
  if (u1 < 1e-9 * Math.max(w0, w1)) return { S: Math.abs(Math.log(w1 / w0)) / rho, at: t => ({ P: t < .5 ? P0 : P1, w: w0 * Math.pow(w1 / w0, t) }) };
  const n = v.map(c => c / u1), k = r2 * u1;
  const r0 = -Math.asinh(((w1 / k) * (w1 / w0) - w0 / k + r2 * u1 / w0) / 2);
  const rr1 = -Math.asinh(((w1 / k) - (w0 / k) * (w0 / w1) - r2 * u1 / w1) / 2);
  const S = (rr1 - r0) / rho;
  const from = (w, r, s) => { const x = rho * s, c = Math.cosh(x + r); return { u: w / r2 * Math.sinh(x) / c, w: w * Math.cosh(r) / c }; };
  return { S, at(t) {
    if (t <= 0) return { P: P0, w: w0 }; if (t >= 1) return { P: P1, w: w1 };
    if (t < .5) { const q = from(w0, r0, S * t); return { P: P0.map((c, i) => c + n[i] * q.u), w: q.w }; }
    const q = from(w1, -rr1, S * (1 - t)); return { P: P1.map((c, i) => c - n[i] * q.u), w: q.w };
  } };
}

const nf = (x, d = 0) => x.toLocaleString('ru-RU', { maximumFractionDigits: d });
export function human(x) {
  if (x >= 1e12) return nf(x / 1e12, x < 1e13 ? 1 : 0) + ' трлн'; if (x >= 1e9) return nf(x / 1e9, x < 1e11 ? 1 : 0) + ' млрд';
  if (x >= 1e6) return nf(x / 1e6, x < 1e8 ? 1 : 0) + ' млн'; if (x >= 1e4) return nf(Math.round(x / 100) / 10, x < 1e5 ? 1 : 0) + ' тыс.';
  if (x >= 100) return nf(x); if (x >= 1) return nf(x, 1); return nf(x, 3);
}
export function plural(n, one, few, many) { if (n !== Math.floor(n)) return few; const a = n % 100, b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; }
export function lyText(d) { const r = d < 100 ? Math.round(d * 10) / 10 : Math.round(d); return `${human(d)} ${d >= 1e4 ? 'световых лет' : r !== Math.floor(r) ? 'светового года' : plural(r, 'световой год', 'световых года', 'световых лет')}`; }
export function lenText(ly) {
  const km = ly * LY_KM; if (ly >= .1) return lyText(ly); if (km >= 1.496e8 * .5) return human(km / 1.496e8) + ' а. е.'; return human(km) + ' км';
}
export function yearsText(y) {
  if (y < 1 / 365) return nf(y * 365.25 * 24 * 60, 1) + ' мин'; const r = y < 100 ? Math.round(y * 10) / 10 : Math.round(y);
  return `${human(y)} ${y >= 1e4 ? 'лет' : r !== Math.floor(r) ? 'года' : plural(r, 'год', 'года', 'лет')}`;
}
// «Вояджер-1» летит примерно 17 км/с
export const voyagerYears = d => d * LY_KM / 17 / 3.15576e7;
// Земля как горошина 6 мм: какого размера был бы объект
export function peaText(rLy) {
  const mm = 6 * rLy * LY_KM / R_EARTH_KM; if (mm < .1) return `${nf(mm * 1000, 1)} микрометра`; if (mm < 10) return nf(mm, 1) + ' мм'; if (mm < 1000) return nf(mm / 10, 0) + ' см';
  if (mm < 1e6) return nf(mm / 1000, mm < 1e4 ? 1 : 0) + ' м'; return human(mm / 1e6) + ' км';
}
