/**
 * D929: Das Hemd steht vorn offen, beim Burschen bis zum Brustbein, das Kopfnetz endet am Schlüsselbein. Die Haut darunter ist die
 * Vorderseite des Körpers (`traeger`), am Hals knapp hinter die Halshaut gezogen, damit keine Stufe bleibt. Ein flaches Stück Haut stand hier
 * neben dem Hals als Streifen im Kragen.
 *
 * Ihre Farbe leiht sie sich von der Halshaut: von der Halskante abwärts gespiegelt, auf und ab, so läuft das Muster ohne Naht weiter.
 */
import { normalen } from './kleidbau.mjs';

const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const OBEN = 1.5, BREIT = .125, ACHSE = .034;
/** Pendelt zwischen 0 und `h`: 0 → h → 0 → h … */
const pendel = (x, h) => { const r = Math.abs(x) % (2 * h); return r > h ? 2 * h - r : r; };

/**
 * Hängt die Brust an das Kopfnetz `n` und gibt die Nummer der ersten neuen Ecke zurück.
 * `weg` = Versatz des Körpers gegen den Kopf, `namen` = Gelenke der Haut in ihrer Reihenfolge, `unten` = Tiefe des Ausschnitts, `weit` = bis unter den Stoff reichen (D1227, der Aufrufer legt die Haut dort darunter).
 */
export function brustbein(n, t, weg, namen, unten = 1.31, weit = false) {
  const vor = n.pos.length / 3, eck = i => n.pos.slice(3 * i, 3 * i + 3), D = [], ring = [];
  for (let q = 0; q < n.idx.length; q += 3) {
    const I = n.idx.slice(q, q + 3), [a, b, c] = I.map(eck); if (Math.min(a[1], b[1], c[1]) > 1.56) continue; ring.push([a, b, c]);
    if (Math.max(a[2], b[2], c[2]) > .02 || Math.abs(a[0]) > .11) continue; const f = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (f < -1e-9) D.push([I, a, b, c, f]);
  }
  /** Vorderste Halshaut in Blickrichtung: Ecken und Anteile. */
  const haut = (x, y) => { let z = 9, r = null; for (const [I, a, b, c, f] of D) { const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / f, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / f; if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue; const h = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]); if (h < z) { z = h; r = { I, w: [1 - v - w, v, w] }; } } return r; };
  const kante = x => { for (let y = 1.4; y < 1.53; y += .001) if (haut(x, y)) return y; return null; };
  /** Halbmesser des Halses um seine Achse, in Richtung `w` (0 = vorn) auf Höhe `y`; darunter gilt seine Unterkante. */
  const strahl = (ring, w, y) => { const s = Math.sin(w), c = -Math.cos(w); let r = 0; for (const T of ring) { if (Math.min(T[0][1], T[1][1], T[2][1]) > y || Math.max(T[0][1], T[1][1], T[2][1]) < y) continue; const S = []; for (let i = 0; i < 3; i++) { const p = T[i], q = T[(i + 1) % 3]; if (p[1] > y === q[1] > y) continue; const f = (y - p[1]) / (q[1] - p[1]); S.push([p[0] + f * (q[0] - p[0]), p[2] + f * (q[2] - p[2]) - ACHSE]); } if (S.length < 2) continue; const [p, q] = S, v = p[0] * c - p[1] * s, u = q[0] * c - q[1] * s; if (v > 0 === u > 0) continue; const f = v / (v - u), l = (p[0] + f * (q[0] - p[0])) * s + (p[1] + f * (q[1] - p[1])) * c; if (l > r) r = l; } return r; };
  const FELD = 91, weite = Array.from({ length: FELD }, (_, j) => { const w = (j / (FELD - 1) * 2 - 1) * 2.2, spalte = []; for (let y = 1.4; y < 1.531; y += .002) spalte.push([y, strahl(ring, w, y)]); const unten = spalte.findIndex(([, r]) => r > .02); return { kante: spalte[unten]?.[0] ?? 1.53, r: spalte.map(([, r], i) => i < unten || !r ? spalte[unten]?.[1] ?? .06 : r) }; });
  for (let r = 0; r < 4; r++) weite.forEach((o, j) => { const a = weite[Math.max(0, j - 1)], b = weite[Math.min(FELD - 1, j + 1)]; o.glatt = (a.kante + 2 * o.kante + b.kante) / 4; if (j) weite[j - 1].kante = weite[j - 1].glatt; });
  /** Unterkante und Halbmesser in Richtung `w`, zwischen den Stützstellen gemittelt. */
  const hals = (w, y) => { const j = Math.min(FELD - 1.001, Math.max(0, (w / 2.2 + 1) / 2 * (FELD - 1))), i = Math.floor(j), f = j - i, k = weite[i].kante + f * (weite[i + 1].kante - weite[i].kante), h = Math.min(weite[0].r.length - 1, Math.max(0, Math.round((Math.max(y, k + .004) - 1.4) / .002))); return { kante: k, r: weite[i].r[h] + f * (weite[i + 1].r[h] - weite[i].r[h]) }; };
  // Vorderseite des Körpers, einmal feiner geteilt: Die Bildkarte braucht am Umkehrpunkt kurze Kanten.
  const W = t.P.map(p => p.map((v, k) => v - weg[k])), G = [...t.G], E = [], mitte = new Map(), halb = (a, b) => { const k = Math.min(a, b) + ',' + Math.max(a, b); if (!mitte.has(k)) { const g = new Map(); for (const i of [a, b]) for (const [m, w] of G[i]) g.set(m, (g.get(m) ?? 0) + w / 2); mitte.set(k, W.length); W.push(W[a].map((v, e) => (v + W[b][e]) / 2)); G.push([...g].sort((x, y) => y[1] - x[1]).slice(0, 4)); } return mitte.get(k); };
  const drin = q => q.every(i => { const [x, y, z] = W[i]; return y > unten && y < OBEN && Math.abs(x) < (weit && y > 1.4 ? .14 : Math.min(BREIT, .045 + (y - unten) * .8)) && z < .03; }); // unten nur so breit wie der Ausschnitt, mit 2 cm Rand
  for (const q of t.F) { if (!drin(q)) continue; const [a, b, c, d] = q, ab = halb(a, b), bc = halb(b, c), cd = halb(c, d), da = halb(d, a), m = W.length; W.push([0, 1, 2].map(e => (W[a][e] + W[b][e] + W[c][e] + W[d][e]) / 4)); G.push(G[ab]); E.push([a, ab, m, da], [ab, b, bc, m], [m, bc, c, cd], [da, m, cd, d]); }
  // An den Hals: waagrecht zur Achse hin, nach unten auslaufend, danach über das Netz geglättet.
  const neu = new Map(), F = E.map(q => q.map(i => neu.get(i) ?? (neu.set(i, neu.size), neu.size - 1))), alt = [...neu.keys()], nachbar = alt.map(() => new Set()); for (const q of F) q.forEach((a, j) => { nachbar[a].add(q[(j + 1) % 4]); nachbar[q[(j + 1) % 4]].add(a); });
  const leib = t.F.flatMap(q => [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].map(d => d.map(i => W[i]))).filter(d => d.some(p => p[1] > 1.38 && p[1] < 1.56) && d.every(p => Math.abs(p[0]) < .16)), stufen = new Map(), sprung = w => { const j = Math.round(w / .05); if (!stufen.has(j)) { const k = hals(j * .05, 0).kante; stufen.set(j, hals(j * .05, k).r - (strahl(leib, j * .05, k) || hals(j * .05, k).r)); } return stufen.get(j); };
  let zug = alt.map(i => { const [x, y, z] = W[i], w = Math.atan2(x, ACHSE - z), r = Math.hypot(x, z - ACHSE), h = hals(w, y), u = stufe(h.kante - .002, h.kante + .006, y), innen = h.r - .0008 - .003 * stufe(.004, .016, y - h.kante) - r; return u * innen + (1 - u) * (sprung(w) - .0008) * stufe(h.kante - .05, h.kante, y); });
  for (let r = 0; r < 3; r++) zug = zug.map((v, i) => { const N = [...nachbar[i]]; return v / 2 + N.reduce((s, j) => s + zug[j], 0) / N.length / 2; });
  const X = alt.map((i, j) => { const [x, y, z] = W[i], r = Math.hypot(x, z - ACHSE), f = 1 + zug[j] / r; return [x * f, y, ACHSE + (z - ACHSE) * f]; });
  /** Halshaut in Richtung `w` auf Höhe `y`; wo keine liegt, die nächste zur Mitte hin. */
  const suche = (w, y) => { for (let f = 1; f > .1; f -= .03) { const b = haut(hals(w * f, y).r * Math.sin(w * f), y); if (b) return b; } return haut(0, 1.46); };
  const R = normalen(F, X), aussen = R.reduce((s, v) => s + v[2], 0) > 0 ? -1 : 1;
  X.forEach((p, i) => {
    // Am Hals genau die Haut, die davor liegt, darunter gespiegelt weiter und zur Mitte hin gerafft.
    const w = Math.atan2(p[0], ACHSE - p[2]), tief = hals(w, 0).kante - p[1], w1 = Math.max(-1.3, Math.min(1.3, w)) * (1 - .35 * stufe(0, .06, tief)), y1 = hals(w1, 0).kante + .004 + pendel(tief - .004, .055), b = suche(w1, y1), misch = (feld, z) => Array.from({ length: z }, (_, e) => b.I.reduce((s, j, q) => s + b.w[q] * n[feld][z * j + e], 0));
    n.pos.push(...p); const an = misch('nor', 3), t0 = stufe(-.002, .022, tief), no = R[i].map((v, k) => t0 * v * aussen + (1 - t0) * an[k]), l = Math.hypot(...no) || 1; n.nor.push(...no.map(v => v / l)); n.uv.push(...misch('uv', 2)); n.far.push(...misch('far', 3));
    const g = G[alt[i]], s = g.reduce((a, e) => a + e[1], 0); for (let e = 0; e < 4; e++) { n.gel.push(g[e] ? namen.indexOf(g[e][0]) : 0); n.gew.push(g[e] ? g[e][1] / s : 0); }
    for (const feld of ['lid', 'lidn', 'mimik', 'mimikn']) if (n[feld]?.length) n[feld].push(...new Array(n[feld].length / (vor + i)).fill(0));
  });
  const tiefDrin = weit ? X.map(p => p[1] > hals(Math.atan2(p[0], ACHSE - p[2]), 0).kante + .014) : []; // steckt ganz im Hals (D1227)
  for (const q of F) { if (weit && q.every(i => tiefDrin[i])) continue; const [a, b, c, d] = q.map(i => vor + i); aussen > 0 ? n.idx.push(a, b, c, a, c, d) : n.idx.push(a, c, b, a, d, c); }
  console.log('Brustbein', X.length, 'Ecken,', 2 * F.length, 'Dreiecke, Halskante Mitte', kante(0)?.toFixed(3)); return vor;
}
