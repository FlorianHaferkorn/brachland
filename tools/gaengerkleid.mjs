/**
 * D923: Kleidung der Brachgängerin für `heldfein.mjs`. Feldjacke und Schultertuch kommen simuliert aus `assets/kleid`, der Rest entsteht hier:
 * Pullover im Ausschnitt, Hemdschoss, Strickbündchen, aufgesetzte Taschen mit Klappe, Flicken mit Stichen, Knöpfe. Ersetzt die Teile der Studie,
 * deren Taschen, Aufschläge und Schulterbesatz zerrissen und deren Manschetten schwarz waren. Vorbild ist das eigene Zielbild G-150.
 */
import { join } from 'node:path';
import { GAENGERKOERPER, gewichte, ladeSkelett, mische, normalen, raster, spannweite, traeger, verdichte } from './kleidbau.mjs';
import { schossgewichte } from './gaengerschnitt.mjs';
import { buegle, flicken, glatterRand, haende, knopf, krume, lade, mischeFarbe, saum, zu } from './magdkleid.mjs';
import { band, gewichteVon, netz, verbinde } from './magdteile.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Bildlagen in der Reihenfolge des Stapels, Kachel in Metern (`stoffbild` in `magdkleid.mjs`). */
export const GAENGERLAGEN = [['Leinen', .15], ['Strick', .1], ['Rippe', .1], ['Hemd', .1], ['Gummi', .3]];
const TUCH = zu('#5d4636'), LODEN = zu('#4c5238'), WOLLE = zu('#3f3c39'), HEMD = zu('#5f5038'), ERDE = zu('#6f5a42'), HORN = zu('#3b2c20'), GRAU = zu('#5a5852'), GARN = zu('#8a7452');
/** Segeltuch: an Kanten, Ellenbogen und Schultern hell gescheuert, am Schoss mit Erde. */
const fTuch = p => { const f = .8 + .4 * krume(p, .06, 5), alt = stufe(.5, .82, krume(p, .1, 9)), erde = stufe(.95, .8, p[1]) * stufe(.4, .75, krume(p, .04, 13)); return mischeFarbe(mischeFarbe(TUCH.map(v => v * f), TUCH.map(v => v * 1.45), .5 * alt), ERDE, .45 * erde); };
const fLoden = p => { const f = .82 + .36 * krume(p, .05, 3), alt = stufe(.52, .8, krume(p, .09, 15)); return mischeFarbe(LODEN.map(v => v * f), [LODEN[0] * 1.4, LODEN[1] * 1.3, LODEN[2] * 1.2], .5 * alt); };
const matt = (c, saat) => p => c.map(v => v * (.85 + .3 * krume(p, .04, saat)));

/** Schlauch aus Ringen um das Handgelenk: geripptes Bündchen, das unter dem Ärmel hervorschaut. */
function buendchen(t, s) {
  const arm = t.P.filter(p => p[0] * s > .56 && p[0] * s < .672 && p[1] > 1.25), R = [], B = 28;
  for (const [x, d] of [[.575, .004], [.61, .005], [.632, .0062], [.646, .0068], [.655, .0055], [.657, .003], [.652, .0012], [.64, .0008]]) {
    const nah = arm.filter(p => Math.abs(p[0] * s - x) < .014), m = [0, 1, 2].map(k => nah.reduce((a, p) => a + p[k], 0) / nah.length);
    R.push(Array.from({ length: B }, (_, j) => { const w = j / B * 2 * Math.PI, e = [Math.cos(w), Math.sin(w)]; let r = 0, g = 0; for (const p of nah) { const u = [p[1] - m[1], p[2] - m[2]], l = Math.hypot(...u), c = (u[0] * e[0] + u[1] * e[1]) / l, q = Math.max(0, c) ** 24; r += l * q; g += q; } r = r / g + d; return [x * s, m[1] + e[0] * r, m[2] + e[1] * r]; }));
  }
  const P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < B; j++) { const k = (j + 1) % B, q = [[i, j, j], [i, k, j + 1], [i + 1, k, j + 1], [i + 1, j, j]]; if (s < 0) q.reverse(); F.push(q.map(([a, b]) => a * B + b)); karte.push(q.map(([a, , u]) => [u / B * .2, a * .012])); }
  return { P, F, karte };
}
/** Hemdschoss unter der Jacke: ein Ring mit weichen Falten, hinten länger. */
function schoss(t) {
  const spann = spannweite(t.P), B = 96, Z = 9, R = []; let r0 = new Array(B).fill(0);
  for (let z = 0; z < Z; z++) { const f = z / (Z - 1); r0 = r0.map((r, j) => Math.max(r + .0008, spann(.93 - .19 * f, j / B * 2 * Math.PI) + .017)); R.push(r0.map((r, j) => { const w = j / B * 2 * Math.PI, y = .93 - (.185 + .02 * stufe(.3, -.8, Math.cos(w)) + .007 * Math.sin(5 * w + 1)) * f, a = .0055 * f * (Math.sin(17 * w) + .6 * Math.sin(29 * w + 2)); return [Math.sin(w) * (r + a), y, .02 - Math.cos(w) * (r + a)]; })); }
  const P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < Z; i++) for (let j = 0; j < B; j++) { const k = (j + 1) % B; F.push([(i + 1) * B + j, (i + 1) * B + k, i * B + k, i * B + j]); karte.push([[(j) / B * 1.1, (i + 1) * .023], [(j + 1) / B * 1.1, (i + 1) * .023], [(j + 1) / B * 1.1, i * .023], [j / B * 1.1, i * .023]]); }
  return { P, F, karte, G: P.map(p => schossgewichte(p, [['pelvis', 1]])) };
}
/** Stich aus Garn: 9 mm langes, 1,6 mm dickes Band quer über die Kante. */
const stich = (p, n, quer) => band([-.0045, 0, .0045].map((d, i) => ({ p: plus(plus(p, quer, d), n, i === 1 ? .0022 : .0008), n })), .0018, .5);
/** Stiche rund um einen Flicken in der Bildkarte des Stoffs. `ort` liefert Lage und Normale zu einer Kartenstelle. */
function naht(ort, [x0, y0, x1, y1], abstand = .013) {
  const aus = [], um = [[x0, y0, x1, y0, [0, 1]], [x1, y0, x1, y1, [-1, 0]], [x1, y1, x0, y1, [0, -1]], [x0, y1, x0, y0, [1, 0]]];
  for (const [a, b, c, d] of um) { const l = Math.hypot(c - a, d - b), n = Math.max(2, Math.round(l / abstand)); for (let i = 0; i < n; i++) { const f = (i + .5) / n, u = a + (c - a) * f, v = b + (d - b) * f, o = ort(u, v), e = ort(u + (d - b) / l * .004, v - (c - a) / l * .004); if (o && e) aus.push(stich(plus(o.p, o.n, .003), o.n, eins(sub(e.p, o.p)))); } }
  return aus;
}

/** Alle Teile wie `magdkleid`: Netze mit `lage`, Hände, Rückweg in die Standhaltung. `riemen(p)` schiebt Punkte vor Jacke und Schultertuch. */
export async function gaengerkleid(ordner = 'assets/kleid') {
  const s = await ladeSkelett(), t = traeger(s.orte, GAENGERKOERPER), nr = s.nr, teile = new Map(), stand = s.haltung('Idle', .92), dreh = (m, p, w) => { const e = m.elements; return [0, 1, 2].map(k => e[k] * p[0] + e[4 + k] * p[1] + e[8 + k] * p[2] + e[12 + k] * w); };
  const hin = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr), p, 1)) }), her = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr).invert(), p, 1)) });
  const lege = (name, g, G, lage, farbe, art) => { const n = netz(g.P, g.F, g.karte, G, nr, farbe, { P: hin({ P: g.P, G }).P, zurueck: (v, i) => eins(dreh(mische(G[i], stand, nr).invert(), v, 0)) }), z = n.pos.length / 3; n.lage = Array.from({ length: z }, (_, i) => art ? art(n.uv.slice(2 * i, 2 * i + 2)) : lage); teile.set(name, n); };
  const J = glatterRand(buegle(hin(lade(ordner, 'feldjacke')), .016), 8), T = glatterRand(buegle(hin(lade(ordner, 'schultertuch')), .012), 6), NJ = normalen(J.F, J.P), NT = normalen(T.F, T.P);
  lege('Feldjacke', her(saum(J, .0032, .016)), saum(J, .0032, .016).G, 0, fTuch); const tuch = saum(T, .0026, .01); lege('Schultertuch', her(tuch), tuch.G, 0, fLoden);
  /** Stelle der Jacke zu einem Ort der Bildkarte. */
  const mitten = J.karte.map(k => [0, 1].map(a => k.reduce((x, e) => x + e[a], 0) / 4)), ort = (u, v) => { let b = null; mitten.forEach((m, f) => { const d = Math.hypot(m[0] - u, m[1] - v); if (d < .02 && (!b || d < b[0])) b = [d, f]; }); if (!b) return null; const q = J.F[b[1]], K = J.karte[b[1]], w = K.map(k => 1 / (1e-5 + Math.hypot(k[0] - u, k[1] - v))), g = w.reduce((x, y) => x + y); return { p: [0, 1, 2].map(c => q.reduce((x, e, i) => x + J.P[e][c] * w[i], 0) / g), n: eins([0, 1, 2].map(c => q.reduce((x, e, i) => x + NJ[e][c] * w[i], 0))), g: J.G[q[0]] }; };
  const auf = (name, g, lage, farbe) => { const nah = raster(J.P), G = g.G ?? g.P.map(p => gewichte(nah(p, 4), J.G)); lege(name, her({ ...g, G }), G, lage, farbe); };
  // Aufgesetzte Taschen: Beutel mit Kellerfalte, darüber die Klappe mit Knopf. Karte: Meter um den Rumpf, Höhe.
  const knoepfe = [], stiche = [];
  for (const v of [-1, 1]) {
    const a = v * .098, b = v * .232, x0 = Math.min(a, b), x1 = Math.max(a, b), beutel = flicken(J, NJ, [x0, .835, x1, .985], 0), klappe = flicken(J, NJ, [x0 - .006, .955, x1 + .006, 1.012], 0), NB = normalen(beutel.F, beutel.P), NK = normalen(klappe.F, klappe.P);
    beutel.P = beutel.P.map((p, i) => plus(p, NB[i], .0035)); klappe.P = klappe.P.map((p, i) => plus(p, NK[i], .0085 - .003 * stufe(.985, 1.01, p[1])));
    auf('Tasche' + v, beutel, 0, p => fTuch(p).map(c => c * .94)); auf('Klappe' + v, klappe, 0, p => fTuch(p).map(c => c * 1.08)); const o = ort((x0 + x1) / 2, .97); if (o) knoepfe.push(knopf(plus(o.p, o.n, .0125), o.n));
  }
  // Knopfleiste an der linken Kante.
  for (const y of [1.33, 1.24, 1.15, 1.06, .97, .88]) { let b = null; J.P.forEach((p, i) => { if (Math.abs(p[1] - y) < .012 && p[2] < 0 && p[0] < 0 && p[0] > -.14 && (!b || p[0] > b[0])) b = [p[0], i]; }); if (!b) continue; const nah = raster(J.P)(plus(J.P[b[1]], [-.02, 0, 0]), 4), p = nah.reduce((a, e) => plus(a, J.P[e[1]], .25), [0, 0, 0]), n = eins(nah.reduce((a, e) => plus(a, NJ[e[1]]), [0, 0, 0])); knoepfe.push(knopf(plus(p, n, .0012), n)); }
  auf('Knoepfe', verbinde(knoepfe), 4, () => HORN);
  // Flicken: rechter Ellenbogen, Rücken rechts unten.
  const flecken = [[[3 - .06, .33, 3 + .055, .44], .25, 3], [[.36, .87, .46, .965], .1, 7]];
  flecken.forEach(([feld, winkel, saat], i) => { const f = flicken(J, NJ, feld, winkel); if (!f.F.length) { console.log('Flicken ohne Fläche', i); return; } auf('Flicken' + i, f, 0, matt(GRAU, saat)); stiche.push(...naht(ort, feld)); });
  if (stiche.length) auf('Stiche', verbinde(stiche), 3, () => GARN);
  // Pullover: Vorderseite im offenen Ausschnitt, mit rundem Halsbund.
  const F = t.F.filter(q => { const m = [0, 1, 2].map(k => q.reduce((x, i) => x + t.P[i][k], 0) / 4); return m[1] > .9 && m[1] < 1.43 && Math.abs(m[0]) < .13 && m[2] < .02; }), v = verdichte(F, t.P), pull = glatterRand({ P: v.P.map((p, i) => plus(p, t.N[v.von[i]], .007)), F: v.F, G: v.von.map(i => t.G[i]), karte: v.F.map(q => q.map(i => [v.P[i][0], v.P[i][1]])) }, 10), ps = saum(pull, .003, .008);
  lege('Pullover', ps, ps.G, 1, matt(WOLLE, 6));
  const B = verbinde([-1, 1].map(v => buendchen(t, v))); lege('Buendchen', B, gewichteVon(B.P, t), 2, matt(WOLLE.map(v => v * 1.35), 8));
  const H = schoss(t), hs = saum(H, .0016, .006); lege('Hemdschoss', hs, hs.G, 3, p => mischeFarbe(matt(HEMD, 4)(p), ERDE, .4 * stufe(.83, .74, p[1])));
  // Riemen und Tasche der Studie liegen auf der neuen Kleidung auf: Abstand zur vordersten Fläche, in der Bindepose.
  const Jb = her(J), Tb = her(T), lagen = [Jb, Tb].map(k => ({ P: k.P, N: normalen(k.F, k.P), nah: raster(k.P) }));
  const tiefe = p => { let b = null; for (const l of lagen) { const g = l.nah(p, 4); if (g[0][0] > .06) continue; let s = 0, d = 0, n = [0, 0, 0]; for (const [e, i] of g) { const w = 1 / (e + .003); s += w; d += w * dot(sub(p, l.P[i]), l.N[i]); n = plus(n, l.N[i], w); } if (!b || d / s < b.d) b = { d: d / s, n: eins(n) }; } return b; };
  const posiere = n => { const aus = { pos: [], nor: [], idx: n.idx }; for (let i = 0; i < n.pos.length / 3; i++) { const m = new Array(16).fill(0); for (let k = 0; k < 4; k++) { const w = n.gew[4 * i + k]; if (w) stand[n.gel[4 * i + k]].elements.forEach((v, e) => { m[e] += v * w; }); } const f = { elements: m }; aus.pos.push(...dreh(f, n.pos.slice(3 * i, 3 * i + 3), 1)); aus.nor.push(...eins(dreh(f, n.nor.slice(3 * i, 3 * i + 3), 0))); } return aus; };
  return { teile, haende: haende(t.koerper, s), orte: s.orte, posiere, tiefe };
}
