/**
 * D960: Auge des K7-Wolfs. Eigene Form statt des verbogenen Fuchsauges: Augapfel, Lidrand und Übergang zur Haut.
 * Die Lidkurve ist am Zielbild abgemessen (Kamera aus `zielkamera.ts`, Bildpunkte in die Augenebene der Bindelage gerechnet): 28 × 20 mm, Iris 20 mm.
 * Augenebene: a nach aussen, v nach oben, w nach vorn, in Metern, Ursprung in der Irismitte.
 */
import { glatt, klemme, misch, mischF } from './formnetz.mjs';
import { einheit, mal, quer, rau3 } from './hautbau.mjs';

const KUGEL = .0165, IRIS = .0100;
const RAHMEN = [-1, 1].map(s => { const w = einheit([s * .42, .08, -.90]), a = einheit([s - w[0] * s * w[0], -w[1] * s * w[0], -w[2] * s * w[0]]), v = quer(w, a).map(x => x * -s); return { o: [s * .0525, .914, -.985], a, v, w }; });
/** Stelle im Rahmen des Auges, das auf derselben Seite liegt. */
export const augmass = p => { const R = RAHMEN[p[0] < 0 ? 0 : 1], d = p.map((x, k) => x - R.o[k]); return [mal(d, R.a), mal(d, R.v), mal(d, R.w)]; };
const inRaum = (R, a, v, w) => R.o.map((x, k) => x + R.a[k] * a + R.v[k] * v + R.w[k] * w);

/** Lidkurve, geschlossen: innerer Winkel, Oberlid, äusserer Winkel, Unterlid (mm). */
const LID = [[-13.6, -7.6], [-11.4, -1.2], [-7.2, 4.0], [0, 7.0], [7.8, 7.0], [13.2, 4.5], [15.4, 1.2], [13.4, -4.2], [9.8, -8.6], [3.2, -11.8], [-4.4, -11.6], [-10.2, -9.9]].map(p => p.map(x => x / 1000));
const kurve = (n => Array.from({ length: n }, (_, i) => { const t = i / n * LID.length, j = Math.floor(t), f = t - j, [A, B, C, D] = [-1, 0, 1, 2].map(k => LID[(j + k + LID.length) % LID.length]); return [0, 1].map(k => .5 * (2 * B[k] + (C[k] - A[k]) * f + (2 * A[k] - 5 * B[k] + 4 * C[k] - D[k]) * f * f + (3 * B[k] - A[k] - 3 * C[k] + D[k]) * f ** 3)); }))(96);
/** Abstand zum Lidrand in der Augenebene: aussen positiv, in der Öffnung negativ. */
export function lidabstand(a, v) {
  let m = 9, innen = false; for (let i = 0; i < kurve.length; i++) { const p = kurve[i], q = kurve[(i + 1) % kurve.length], dx = q[0] - p[0], dy = q[1] - p[1], t = klemme(((a - p[0]) * dx + (v - p[1]) * dy) / (dx * dx + dy * dy)); m = Math.min(m, Math.hypot(a - p[0] - dx * t, v - p[1] - dy * t)); if ((p[1] > v) !== (q[1] > v) && a < p[0] + (v - p[1]) / dy * dx) innen = !innen; }
  return innen ? -m : m;
}
const tiefe = (a, v) => Math.sqrt(Math.max(1e-6, KUGEL ** 2 - a * a - v * v)) - KUGEL;

/** Augapfel und Lider beider Seiten. `wurf(von, hin)` trifft die Kopfhaut; `N` Teilungen um die Öffnung. */
export function augenbau(wurf, N = 24) {
  const auge = { pos: [], col: [], idx: [] }, lid = { pos: [], col: [], idx: [] }, reihe = (n, l) => { const ab = n.pos.length / 3; for (const p of l) { n.pos.push(...p); n.col.push(.02, .02, .02); } return ab; };
  for (const [seite, R] of RAHMEN.entries()) {
    // Teilung nach Bogenlänge, sonst drängen sich die Ecken an den Winkeln.
    const L = [0]; for (let i = 0; i < kurve.length; i++) { const q = kurve[(i + 1) % kurve.length]; L.push(L[i] + Math.hypot(q[0] - kurve[i][0], q[1] - kurve[i][1])); }
    const P = Array.from({ length: N }, (_, k) => { const s = k / N * L.at(-1); let i = 0; while (L[i + 1] < s) i++; const f = (s - L[i]) / (L[i + 1] - L[i]), q = kurve[(i + 1) % kurve.length]; return [misch(kurve[i][0], q[0], f), misch(kurve[i][1], q[1], f)]; });
    const aus = P.map((p, k) => { const a = P[(k + N - 1) % N], b = P[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const verbinde = (n, A, B) => { for (let k = 0; k < N; k++) { const m = (k + 1) % N, D = [A + k, A + m, B + m, A + k, B + m, B + k]; if (!seite) D.reverse(); n.idx.push(...D); } };
    // Augapfel: Mitte und drei Ringe, der letzte liegt unter dem Lid.
    const mitte = [-.0004, -.0024], M = reihe(auge, [inRaum(R, ...mitte, tiefe(...mitte))]); let vor = -1;
    for (const t of [.36, .72, 1.10]) { const r = reihe(auge, P.map(p => { const a = misch(mitte[0], p[0], t), v = misch(mitte[1], p[1], t); return inRaum(R, a, v, tiefe(a, v)); })); if (vor < 0) for (let k = 0; k < N; k++) { const D = [M, r + (k + 1) % N, r + k].reverse(); if (!seite) D.reverse(); auge.idx.push(...D); } else verbinde(auge, r, vor); vor = r; }
    // Lid: nasse Kante, Wulst, Übergang; der letzte Ring steckt in der Haut.
    const haut = (a, v) => { const t = wurf(inRaum(R, a, v, .05), R.w.map(x => -x)); return t === undefined || t > .085 ? tiefe(a, v) * .6 : .05 - t; };
    const fern = P.map((p, k) => haut(p[0] + aus[k][0] * .0150, p[1] + aus[k][1] * .0150)); vor = -1;
    for (const [d, auf] of [[-.0006, -.0004], [.0002, .0020], [.0026, .0030], [.0062, .0022], [.0108, .0008], [.0150, -.0022]]) {
      const w = glatt(.001, .013, d), r = reihe(lid, P.map((p, k) => { const a = p[0] + aus[k][0] * d, v = p[1] + aus[k][1] * d; return inRaum(R, a, v, misch(tiefe(...p), fern[k], w) + auf); })); if (vor >= 0) verbinde(lid, r, vor); vor = r;
    }
  }
  return [auge, lid].map(n => ({ pos: new Float32Array(n.pos), col: new Float32Array(n.col), idx: Uint32Array.from(n.idx) }));
}

/** Farbe des Augapfels an einer Stelle. */
export function augfarbe(p) {
  const [a, v] = augmass(p), r = Math.hypot(a, v) / IRIS, F = .5 + .5 * rau3(Math.atan2(v, a) * 7, r * 2.5, 2 + Math.sign(p[0])), d = lidabstand(a, v);
  let c = mischF([.270, .155, .046], [.115, .056, .015], klemme(glatt(.55, 1, r) * .75 + .35 * F - .1)); c = mischF(c, [.058, .026, .009], .55 * glatt(.56, .42, r));
  c = mischF(c, [.004, .003, .003], Math.max(glatt(.40, .34, r), glatt(.92, 1.03, r))); c = c.map(x => x * misch(1, .16, glatt(-.0085, -.0010, d) * glatt(-.003, .005, v)));   // das Oberlid wirft Schatten
  return mischF(c, [.75, .78, .80], .85 * glatt(.0013, .0006, Math.hypot(a + .0018, v - .0034)));
}
/** Anteil Schwarz am Lidrand, mit Tränenstreif zur Nase und Strich nach aussen. */
export function lidstrich(a, v) {
  const d = lidabstand(a, v), strecke = (A, B, r) => { const dx = B[0] - A[0], dy = B[1] - A[1], t = klemme(((a - A[0]) * dx + (v - A[1]) * dy) / (dx * dx + dy * dy)); return glatt(r * misch(1, .55, t), r * .45 * misch(1, .5, t), Math.hypot(a - A[0] - dx * t, v - A[1] - dy * t)); };
  return Math.max(glatt(.0058, .0032, d), strecke([-.0130, -.0085], [-.0205, -.0190], .0056), .85 * strecke([.0145, .0030], [.0340, .0070], .0040));
}
/** Richtung vom Auge weg und ihr Gewicht: Rings um die Lider wächst das Haar nach aussen, nie über das Auge. */
export function augweg(p) {
  const [a, v, w] = augmass(p); if (Math.abs(w) > .05 || Math.abs(a) > .05 || Math.abs(v) > .05) return null;
  const R = RAHMEN[p[0] < 0 ? 0 : 1], l = Math.hypot(a, v) || 1, g = glatt(.024, .006, lidabstand(a, v)); return g > 0 ? { g, d: R.a.map((x, k) => (x * a + R.v[k] * v) / l) } : null;
}
/** Zeichnung ums Auge: dunkler Lidstrich, heller Fleck über dem inneren Winkel, heller Bogen unter dem Auge. */
export function augton(p) {
  const [a, v, w] = augmass(p); if (Math.abs(w) > .05 || Math.abs(a) > .06 || Math.abs(v) > .06) return null;
  const d = lidabstand(a, v); return { strich: lidstrich(a, v), hell: Math.max(glatt(1.15, .55, Math.hypot((a + .031) / .014, (v - .011 - (a + .031) * -.35) / .017)), .8 * glatt(.0055, .0090, d) * glatt(.024, .013, d) * glatt(.006, -.002, v) * glatt(-.010, .002, a)) };
}
