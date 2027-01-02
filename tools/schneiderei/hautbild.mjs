/**
 * D1767 · Haut- und Haarbild des Wirts nach g150-wirt-ganz-01. Das Kopfbild stammt aus dem Porträt und trug dessen Falten und
 * Bartstoppeln doppelt so hart, wie sie im Ganzbild stehen; im neutralen Fotolicht war die Haut ein Viertel zu dunkel.
 * Gerechnet wird in linearem Licht, nur auf Hautpunkten. Augen, Mund und Haarkappe bleiben.
 */
import sharp from 'sharp';
import * as T from 'three';
import { netz } from './einkleiden.mjs';

/** Anteil, der von Falten (5 bis 28 Bildpunkte) und von Poren und Stoppeln (unter 5) bleibt; Helligkeit; Ausgleich der Farbflecken. */
/** D1819: mehr Falten, Poren und Farbflecken als in der ersten Fassung (.55/.7/.55). Dort war das Gesicht um 28 % glatter als im Ganzbild. */
export const HAUT = { falten: .72, fein: 1, hell: 1.26, flecken: .2 };
const linear = Float32Array.from({ length: 256 }, (_, i) => i <= 10 ? i / 255 / 12.92 : ((i / 255 + .055) / 1.055) ** 2.4);
const srgb = x => 255 * (x <= .0031308 ? 12.92 * x : 1.055 * Math.min(1, x) ** (1 / 2.4) - .055);
const stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
/** Glättung, die nur Punkte mit Gewicht zählt: drei Kastenläufe nähern die Glocke an. */
function glaette(feld, gewicht, B, H, sigma) {
  const r = Math.max(1, Math.round(sigma * .98)); let a = feld.map((v, i) => v * gewicht[i]), g = Float32Array.from(gewicht);
  const kasten = (q, n, m, dn, dm) => { const z = new Float32Array(q.length); for (let j = 0; j < m; j++) { let s = 0; const o = j * dm; for (let i = -r; i < n; i++) { if (i + r < n) s += q[o + (i + r) * dn]; if (i - r - 1 >= 0) s -= q[o + (i - r - 1) * dn]; if (i >= 0) z[o + i * dn] = s / (2 * r + 1); } } return z; };
  for (let k = 0; k < 3; k++) { a = kasten(kasten(a, B, H, 1, B), H, B, B, 1); g = kasten(kasten(g, B, H, 1, B), H, B, B, 1); }
  return a.map((v, i) => g[i] > 1e-4 ? v / g[i] : feld[i]);
}
export async function hautbild(d, { falten, fein, hell, flecken } = HAUT) {
  const bild = netz(d, 'Kopf').getMaterial().getBaseColorTexture(), { data, info: { width: B, height: H } } = await sharp(bild.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), n = B * H;
  const F = [0, 1, 2].map(k => Float32Array.from({ length: n }, (_, i) => linear[data[3 * i + k]])), Y = F[0].map((r, i) => Math.max(1e-4, .2126 * r + .7152 * F[1][i] + .0722 * F[2][i]));
  // Haut: links im Atlas, rötlich. Haarkappe und Brauen sind fast grau, Lippenspalt und Nasenlöcher sehr dunkel.
  const maske = Y.map((y, i) => i % B > B * .515 ? 0 : stufe(1.9, 3.2, F[0][i] / Math.max(1e-4, F[2][i])) * stufe(.012, .035, y));
  const breit = glaette(Y, maske, B, H, 28), eng = glaette(Y, maske, B, H, 5), ton = F.map(f => glaette(f.map((v, i) => v / Y[i]), maske, B, H, 14));
  const bart = jeBildpunkt(netz(d, 'Kopf'), B, H, bartdichte);
  // Der Schatten der Nasenlöcher stammt aus dem Porträt und lag nach der Kopfform 4 bis 8 mm tiefer auf der Oberlippe. Dort steht jetzt die Haut daneben.
  const rinne = jeBildpunkt(netz(d, 'Kopf'), B, H, (x, y, z, vorn) => stufe(.15, .45, vorn) * stufe(1.628, 1.631, y) * (1 - stufe(1.6385, 1.6405, y)) * (1 - stufe(.011, .015, Math.abs(x))) * (1 - stufe(-.075, -.07, z)));
  const rand = glaette(Y, maske, B, H, 14);
  for (let i = 0; i < n; i++) { const w = rinne[i] * (1 - stufe(.55, .85, Y[i] / rand[i])); if (!w) continue; for (let k = 0; k < 3; k++) F[k][i] = T.MathUtils.lerp(F[k][i], ton[k][i] * rand[i], w); Y[i] = T.MathUtils.lerp(Y[i], rand[i], w); maske[i] = Math.max(maske[i], w); eng[i] = T.MathUtils.lerp(eng[i], rand[i], w); }
  // D1844: Bart als weicher Schatten wie am Kinn in haltung-wirt.jpg.
  // Das Porensignal über die vorhandene 5-Punkt-Skala mitteln (ADR-0018).
  const schatten = glaette(Y.map((v, i) => 1 - stufe(.72, 1.04, v / eng[i])), maske, B, H, 5);
  let zahl = 0;
  for (let i = 0; i < n; i++) {
    const w = maske[i]; if (!w) continue; zahl++;
    const y = breit[i] * (eng[i] / breit[i]) ** falten * (Y[i] / eng[i]) ** fein * hell;
    // D1844: Im Bartbereich die braunen Inseln der Vorlage zum örtlichen Hautton hin glätten.
    const b = bart[i], stoppeln = b * schatten[i];
    for (let k = 0; k < 3; k++) {
      const c = F[k][i], haut = T.MathUtils.lerp(c / Y[i], ton[k][i], flecken + b * (1 - flecken));
      const grund = T.MathUtils.lerp(y, rand[i] * hell, .6 * b) * haut;
      data[3 * i + k] = Math.round(srgb(T.MathUtils.lerp(c, T.MathUtils.lerp(grund, .32 * eng[i] * hell, stoppeln), w)));
    }
  }
  bild.setImage(new Uint8Array(await sharp(data, { raw: { width: B, height: H, channels: 3 } }).webp({ quality: 88 }).toBuffer())).setMimeType('image/webp');
  return zahl / n;
}
/** Bartdichte aus der Lage auf dem Kopf (m, Bindelage): Oberlippe, Mundwinkel, Kiefer, unter dem Kinn auslaufend. */
function bartdichte(x, y, z) {
  if (z > .035 || y > 1.665) return 0;
  const a = Math.abs(x), linie = 1.606 + Math.max(0, a - .026) * 1.25; // Wangengrenze: Mundwinkel bis vor das Ohr
  // Haare stehen zur Wange hin lichter, nie an einer Linie: Die Grenze schwankt um 6 mm und läuft über 32 mm aus.
  const zack = .004 * Math.sin(430 * z + 3 * Math.sign(x)) + .002 * Math.sin(1130 * z + 700 * y);
  const kiefer = (1 - stufe(-.022, .010, y - linie + zack)) ** 1.3 * stufe(1.548, 1.572, y) * (1 - stufe(.005, .03, z)) * T.MathUtils.lerp(.45, 1, stufe(.012, .034, a + Math.max(0, 1.580 - y)));
  const lippe = .55 * stufe(1.610, 1.617, y) * (1 - stufe(1.630, 1.638, y)) * (1 - stufe(.028, .038, a)), mund = stufe(1, 1.35, Math.hypot(a / .030, (y - 1.603) / .010));
  return Math.max(kiefer, lippe) * mund;
}
/** Wertet `wert(x, y, z, wie weit nach vorn gewandt)` an jedem Bildpunkt des Gesichts aus. */
function jeBildpunkt(t, B, H, wert) {
  const P = t.getAttribute('POSITION'), N = t.getAttribute('NORMAL'), U = t.getAttribute('TEXCOORD_0'), I = t.getIndices().getArray(), aus = new Float32Array(B * H);
  for (let k = 0; k < I.length; k += 3) {
    const e = [0, 1, 2].map(m => ({ u: U.getElement(I[k + m], []), p: P.getElement(I[k + m], []), n: N.getElement(I[k + m], [])[2] })); if (Math.max(...e.map(q => q.p[1])) < 1.52) continue;
    const [a, b, c] = e.map(q => [q.u[0] * B - .5, q.u[1] * H - .5]), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (!det) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(B - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det; if (v < -.02 || w < -.02 || v + w > 1.02) continue;
      const q = [0, 1, 2].map(m => e[0].p[m] * (1 - v - w) + e[1].p[m] * v + e[2].p[m] * w); aus[y * B + x] = wert(...q, -(e[0].n * (1 - v - w) + e[1].n * v + e[2].n * w));
    }
  }
  return aus;
}
/** Graue Schläfen: Strähne für Strähne heller und kühler, oben bleibt das Haar braun. */
export function haargrau(d, name = 'Haar_Long') {
  const t = netz(d, name), P = t.getAttribute('POSITION'), alt = t.getAttribute('COLOR_0'), C = alt.clone(), I = t.getIndices().getArray(), wurzel = Int32Array.from({ length: P.getCount() }, (_, i) => i);
  const finde = i => { while (wurzel[i] !== i) i = wurzel[i] = wurzel[wurzel[i]]; return i; };
  for (let k = 0; k < I.length; k += 3) { const a = finde(I[k]); wurzel[finde(I[k + 1])] = a; wurzel[finde(I[k + 2])] = a; }
  const kopf = d.getRoot().listSkins()[0].listJoints().find(j => j.getName() === 'Head').getWorldTranslation(); let hoch = 0; for (let i = 0; i < P.getCount(); i++) hoch = Math.max(hoch, P.getElement(i, [])[1]);
  for (let i = 0; i < P.getCount(); i++) {
    const [x, y, z] = P.getElement(i, []), seit = Math.abs(Math.atan2(x - kopf[0], kopf[2] - .012 - z)) * 180 / Math.PI, w = stufe(40, 62, seit) * (1 - stufe(.055, .10, y - hoch + .13)); if (!w) continue;
    const zufall = Math.abs(Math.sin(finde(i) * 12.9898) * 43758.5453) % 1, f = C.getElement(i, []), h = (f[0] + f[1] + f[2]) / 3, ziel = T.MathUtils.lerp(1.45, 2.5, zufall);
    C.setElement(i, [.84, 1.0, 1.10].map((c, k) => Math.min(1, T.MathUtils.lerp(f[k], h * ziel * c, w))).concat(f.slice(3)));
  }
  t.setAttribute('COLOR_0', C);
}
/** Dieselbe Helligkeit für das Gesicht der Fernfigur, die nur Eckfarben trägt. */
export function fernhaut(fern, { hell } = HAUT) {
  const t = netz(fern, 'Fernfigur_Feet'), P = t.getAttribute('POSITION'), C = t.getAttribute('COLOR_0').clone(), kopf = fern.getRoot().listSkins()[0].listJoints().find(j => j.getName() === 'Head').getWorldTranslation(); let zahl = 0;
  for (let i = 0; i < P.getCount(); i++) { const f = C.getElement(i, []); if (P.getElement(i, [])[1] < kopf[1] - .06 || f[0] < 1.9 * f[2] || f[0] < .1) continue; C.setElement(i, f.map((v, k) => k < 3 ? Math.min(1, v * hell) : v)); zahl++; }
  t.setAttribute('COLOR_0', C); return zahl;
}
