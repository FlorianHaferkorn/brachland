/**
 * D929: Kleidung und Hände von Bursche, Wirt und der Alten für `heldfein.mjs`. Hemd, Hose, Weste, Strickjacke und Rock kommen simuliert aus
 * `assets/kleid/<figur>` (Schnitt: `bewohnerschnitt.mjs`), Kragen, Leisten, Aufschläge, Gürtel, Taschen, Flicken und Schnürstiefel entstehen hier.
 * Vorbild sind die Ganzkörperbilder unter `docs/bilder/zielbild/g150-*-ganz-01.jpg`. Meter, Bindepose, vorn −z.
 */
import { gewichte, ladeSkelett, mische, normalen, raster, spannweite, traeger, verdichte } from './kleidbau.mjs';
import { BEWOHNER, masse, trenneBeine } from './bewohnerschnitt.mjs';
import { buegle, glatterRand, haende, knopf, krume, lade, mischeFarbe, raender, saum, zu } from './magdkleid.mjs';
import { kartenflaeche, naht, stueck } from './gaengerkleid.mjs';
import { band, gewichteVon, hebeKragen, hemdkragen, netz, richteAus, saumRein, unterBlatt, verbinde } from './magdteile.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const kurve = (S, t) => { const i = Math.min(S.length - 2, Math.floor(t)), f = t - i, g = k => S[klemme(k, 0, S.length - 1)], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); };

/** Bildlagen je Figur, Kachel in Metern (`stoffbild` in `magdkleid.mjs`). */
export const BEWOHNERLAGEN = {
  bursche: [['Leinen', .13], ['Hose', .14], ['Leder', .28], ['Hemd', .1], ['Metall', .2]],
  wirt: [['Hemd', .11], ['Hose', .14], ['Leder', .28], ['Leinen', .12], ['Metall', .2]],
  alte: [['Strick', .12], ['Rippe', .12], ['Leder', .28], ['Leinen', .13], ['Hemd', .1]],
};
/** Kragen und Hals gegenüber der Magd: Halsweite, Höhe, `eng` und `ende` siehe `hemdkragen`. Der Männerkopf sitzt 5 cm höher auf dem Skelett, sein Halsansatz 3 cm. */
export const KRAGENMASS = { bursche: { m: 1.06, dy: .045, eng: 1, ende: .5 }, wirt: { m: 1.08, dy: .043, eng: 1, ende: .38 } };
/** Gemessen an Flos Ganzbildern (23.12.2026): erste Fassung zeigte die Hose 2,4-mal, das Hemd 1,3-mal so hell. Kohlegrau bleibt heller als im Foto (dort 1,7 %), sonst wird es im Spielschatten schwarz. */
const FARBEN = {
  bursche: { hemd: '#978b78', hose: '#443a30', flick: ['#7d6f56', '#5a4c3a'], leder: '#4b372a', guertel: '#3b2519', knopf: '#c2b8a3', garn: '#8d7d61' },
  wirt: { hemd: '#2d2e31', hose: '#352d27', weste: '#2b2822', flick: ['#40352b', '#3a3026'], leder: '#3a2f27', guertel: '#33211a', knopf: '#221e1b', garn: '#5a4c3b' },
  alte: { jacke: '#5f4e51', oben: '#1b1b1e', rock: '#25242a', strumpf: '#1e1d20', leder: '#352d26', knopf: '#432f39', garn: '#4b4650' },
};
const ERDE = zu('#6f5c45'), MESSING = zu('#6d6047'), RUSS = zu('#2b2621');
const matt = (hex, m, tiefe, saat) => { const c = typeof hex === 'string' ? zu(hex) : hex; return p => c.map(v => v * (1 - tiefe / 2 + tiefe * krume(p, m, saat))); };
/** Arbeitshose: Schenkel und Knie hell gescheuert, dazwischen Ruß und Erde, unten am dunkelsten. */
const fHose = hex => { const f = matt(hex, .06, .34, 5); return p => { const alt = stufe(.45, .8, krume(p, .09, 9)) * stufe(.12, -.02, p[2]) * stufe(.2, .5, p[1]), schmutz = stufe(.42, .75, krume(p, .055, 13)) * (.3 + .4 * stufe(.6, .15, p[1])), rand = stufe(.26, .1, p[1]); let c = f(p); c = c.map(v => v * (1 + .5 * alt)); c = mischeFarbe(c, RUSS, .55 * schmutz); return mischeFarbe(c, ERDE.map(v => v * .8), .3 * rand * krume(p, .03, 3)); }; };
const fLeder = hex => { const f = matt(hex, .05, .4, 4); return p => { const spitze = stufe(-.1, -.165, p[2]) * stufe(.02, .05, p[1]), staub = stufe(.5, .85, .6 * krume(p, .035, 8) + .4 * krume(p, .012, 3) + .3 * stufe(.06, .015, p[1])); return mischeFarbe(mischeFarbe(f(p), zu('#7d6850'), .3 * spitze * krume(p, .018, 6)), ERDE, .28 * staub); }; };

/** Band entlang einer Stoffkante. `profil(i, p)` nennt je Stelle Punkte [nach innen, vom Stoff weg]; die Fläche folgt dem Stoff. Damit entstehen Bündchen, Manschetten, Aufschläge und gerollte Ärmel. */
function kantenband(k, ring, profil, glatt = 6) {
  const N = k.N ?? normalen(k.F, k.P), nah = k.nah ?? raster(k.P), am = new Set(ring), nach = new Map(ring.map(e => [e, new Set()])); for (const q of k.F) for (const a of q) if (am.has(a)) for (const b of q) if (!am.has(b)) nach.get(a).add(b);
  const n = ring.length, weich = L => { for (let r = 0; r < glatt; r++) L = L.map((d, i) => d.map((v, c) => .5 * v + .25 * (L.at(i - 1)[c] + L[(i + 1) % n][c]))); return L; };
  const ort = weich(ring.map(e => k.P[e])), innen = weich(ring.map(e => { const g = [...nach.get(e)]; if (!g.length) return [0, 0, 0]; const d = sub([0, 1, 2].map(c => g.reduce((s, i) => s + k.P[i][c], 0) / g.length), k.P[e]); return eins(sub(d, N[e].map(v => v * dot(d, N[e])))); })).map(eins), normal = weich(ring.map(e => N[e])).map(eins);
  const P = [], F = [], karte = [], lauf = [0]; for (let i = 1; i <= n; i++) lauf.push(lauf[i - 1] + laenge(sub(ort[i % n], ort[i - 1]))); let b = 0;
  const R = ort.map((p, i) => { const Q = profil(i / n, p, lauf[i] / lauf[n]); b = Q.length; let quer = 0; return Q.map(([l, h], j) => { let q = plus(p, innen[i], l), m = normal[i]; if (l > .006) { const g = nah(q, 5); let s = 0, t = 0, e = [0, 0, 0]; for (const [d, o] of g) { const w = 1 / (d + .003); s += w; t += w * dot(sub(q, k.P[o]), N[o]); e = plus(e, N[o], w); } m = eins(e); q = plus(q, m, -t / s); } if (j) quer += Math.hypot(l - Q[j - 1][0], h - Q[j - 1][1]); return { p: plus(q, m, h), quer }; }); });
  for (const r of R) for (const e of r) P.push(e.p);
  for (let i = 0; i < n; i++) for (let j = 0; j + 1 < b; j++) { const e = (i + 1) % n; F.push([i * b + j, e * b + j, e * b + j + 1, i * b + j + 1]); karte.push([[lauf[i], R[i][j].quer], [lauf[i + 1], R[e][j].quer], [lauf[i + 1], R[e][j + 1].quer], [lauf[i], R[i][j + 1].quer]]); }
  // Aussen ist, wo der Stoff hinzeigt.
  const g = { P, F, karte }, NB = normalen(F, P); let s = 0; P.forEach((p, i) => { s += dot(NB[i], normal[Math.floor(i / b)]); }); if (s < 0) { F.forEach(q => q.reverse()); karte.forEach(q => q.reverse()); }
  // In einer engen Ecke laufen breite Bänder über ihre eigene Mitte hinaus und klappen um. Diese Flächen fallen weg, darunter liegt der Stoff.
  const gut = F.map(q => { const j = Math.max(...q.map(e => e % b)); if (j < b / 2 || Math.min(...q.map(e => e % b)) < 2) return true; const m = kreuz(sub(P[q[2]], P[q[0]]), sub(P[q[3]], P[q[1]])); return dot(m, normal[Math.floor(q[0] / b)]) > 0; });
  return { P, F: F.filter((_, i) => gut[i]), karte: karte.filter((_, i) => gut[i]) };
}
/** Der Stoff folgt seiner geglätteten Kante: Sonst bleibt an jeder Ecke ein Zipfel stehen, wo nur der Rand nach innen gerückt ist. */
function mitgezogen(vor, k, weit = .05) {
  const R = [...new Set(raender(k.F).flat())].map(e => ({ e, d: sub(k.P[e], vor.P[e]) })), am = new Set(R.map(r => r.e)); if (!R.length) return k;
  const fach = p => p.map(v => Math.floor(v / weit)), gitter = new Map(); R.forEach((r, j) => { const s = fach(vor.P[r.e]).join(); (gitter.get(s) ?? gitter.set(s, []).get(s)).push(j); });
  const nah = p => { const c = fach(p), f = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (const j of gitter.get([c[0] + a, c[1] + b, c[2] + d].join()) ?? []) f.push([laenge(sub(p, vor.P[R[j].e])), j]); return f.filter(([d]) => d < weit).sort((x, y) => x[0] - y[0]).slice(0, 6); };
  return { ...k, P: k.P.map((p, i) => { if (am.has(i)) return p; const g = nah(p); if (!g.length) return p; let s = 0, v = [0, 0, 0]; for (const [d, j] of g) { const w = 1 / (d + .002) ** 2; s += w; v = plus(v, R[j].d, w); } return plus(p, v, stufe(weit, .004, g[0][0]) / s); }) };
}
/** Schneidet Flächen heraus, deren Mitte `weg` erfüllt. */
/** Vierecke in je vier teilen. Entlang der groben Körperflächen geschnitten stand der Halsausschnitt in Zacken (D932). */
function vierteln(t) {
  const P = t.P.map(p => [...p]), N = t.N.map(n => [...n]), G = t.G.map(g => g), neu = new Map();
  const mitte = ids => { const s = [...ids].sort((a, b) => a - b).join(); if (neu.has(s)) return neu.get(s); const m = new Map(), n = ids.length; for (const i of ids) for (const [k, w] of t.G[i]) m.set(k, (m.get(k) ?? 0) + w / n);
    P.push([0, 1, 2].map(k => ids.reduce((x, i) => x + t.P[i][k], 0) / n)); N.push(eins([0, 1, 2].map(k => ids.reduce((x, i) => x + t.N[i][k], 0)))); const g = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), l = g.reduce((x, e) => x + e[1], 0); G.push(g.map(([k, w]) => [k, w / l])); neu.set(s, P.length - 1); return P.length - 1; };
  return { P, N, G, F: t.F.flatMap(q => { const z = mitte(q), k = q.map((a, i) => mitte([a, q[(i + 1) % q.length]])); return q.map((a, i) => [a, k[i], z, k[(i + q.length - 1) % q.length]]); }) };
}
function schneide(k, weg) { const f = k.F.map((_, i) => i).filter(i => !weg([0, 1, 2].map(c => k.F[i].reduce((s, e) => s + k.P[e][c], 0) / k.F[i].length), i)), v = verdichte(f.map(i => k.F[i]), k.P); return { P: v.P, F: v.F, G: v.von.map(i => k.G[i]), karte: f.map(i => k.karte[i]) }; }

// ---- Schnürstiefel. Je Stütze: Vorderkante (z, y), Hinterkante bzw. Sohle (z, y), halbe Breite.
const LEISTEN = [
  [.02, .212, .141, .206, .049], [.018, .175, .143, .16, .0465], [.006, .142, .143, .105, .046], [-.016, .12, .14, .056, .0465], [-.048, .103, .124, .027, .0475], [-.082, .088, .06, .018, .0495],
  [-.112, .076, -.02, .016, .053], [-.136, .067, -.085, .016, .054], [-.155, .058, -.125, .016, .051], [-.168, .046, -.15, .018, .0445], [-.1745, .033, -.168, .021, .03], [-.177, .026, -.176, .024, .012],
];
export function schnuerstiefel(seite, x0, gross = 1, schleife = true) {
  const laenge1 = z => .085 + (z - .085) * (z < .085 ? .93 : 1) * gross; // Fussspitze 31 cm vor der Ferse, bei der Alten 28 cm.
  const NR = 50, B = 34, R = [], lauf = [], stelle = (t, p) => { // `p` = 0 vorn oben, ±π hinten bzw. Sohle
    const [vz, vy, hz, hy, w] = kurve(LEISTEN, t), m = [(vz + hz) / 2, (vy + hy) / 2], a = [(vz - hz) / 2, (vy - hy) / 2], c = Math.cos(p), s = Math.sin(p), sohle = stufe(4.6, 6, t), C = Math.sign(c) * Math.abs(c) ** (1 - (c < 0 ? .35 * sohle : 0)), S = Math.sign(s) * Math.abs(s) ** (1 - (c < 0 ? .28 * sohle : 0));
    const falte = (stufe(1.3, 2.1, t) * stufe(3.6, 2.8, t) + stufe(5.2, 5.9, t) * stufe(7.2, 6.6, t)) * stufe(-.75, .1, c) * (.0013 * Math.sin(t * 7.5 + 1.1 * s) + .0006 * Math.sin(t * 13 + 2.3 * c)), q = Math.abs(p), blatt = .0026 * stufe(.4, .48, q) * stufe(5.4, 5.1, t), kappe = .0017 * stufe(7.45, 7.6, t), ferse = .0014 * stufe(2.05, 2.2, q) * stufe(4.6, 4.2, t), r = 1 + (falte + blatt + kappe + ferse) / .05, x1 = x0 + .008 * seite * stufe(2.6, 0, t) + (t > 6 ? -.005 * (1 - Math.abs(c)) * seite * stufe(6, 9, t) : 0);
    return [x1 + S * w * r, Math.max(.014, m[1] + a[1] * C * r), laenge1(m[0] + a[0] * C * r)]; };
  let l = 0; for (let i = 0; i <= NR; i++) { const t = i / NR * (LEISTEN.length - 1), ring = Array.from({ length: B }, (_, j) => stelle(t, j / B * 2 * Math.PI - Math.PI)); if (i) l += laenge(sub(ring[B / 2], R.at(-1)[B / 2])); lauf.push(l); R.push(ring); }
  const flaeche = (L, uv, zu = true) => { const b = L[0].length, P = L.flat(), F = [], karte = []; for (let i = 0; i + 1 < L.length; i++) for (let j = 0; j < (zu ? b : b - 1); j++) { const k = (j + 1) % b; F.push([i * b + j, i * b + k, (i + 1) * b + k, (i + 1) * b + j]); karte.push([uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)]); } return { P, F, karte }; };
  const schaft = flaeche(R, (i, j) => [j / B * .32 + (seite > 0 ? .5 : 0), lauf[i]]); { const z = R.at(-1), ab = schaft.P.length; schaft.P.push([0, 1, 2].map(k => z.reduce((s, p) => s + p[k], 0) / B)); for (let j = 0; j < B; j++) { schaft.F.push([ab - B + j, ab - B + (j + 1) % B, ab]); schaft.karte.push([[0, l], [.01, l], [.005, l + .01]]); } }
  // Gepolsterter Rand oben, innen 5 cm tief.
  const mo = [0, 1, 2].map(k => R[0].reduce((s, p) => s + p[k], 0) / B), kragen = flaeche([R[0], ...[[.0025, .002], [.0032, .006], [.0005, .009], [-.004, .007], [-.0055, 0], [-.007, -.05]].map(([r, h]) => R[0].map(p => { const d = eins([p[0] - mo[0], 0, p[2] - mo[2]]); return plus([p[0], p[1] + h, p[2]], d, r); }))], (i, j) => [j / B * .32, .7 + i * .008]); kragen.F.forEach(q => q.reverse()); kragen.karte.forEach(q => q.reverse());
  // Sohle mit Rahmen und Absatz.
  const umriss = Array.from({ length: 44 }, (_, j) => { const p = j / 44 * 2 * Math.PI, z = -.0205 - .1605 * Math.cos(p), t = klemme((z + .181) / .321), w = .057 * Math.sin(p) * (1 - .24 * stufe(.3, .6, t) + .05 * stufe(.62, .85, t)); return [x0 + w * (1 + .1 * stufe(.45, .1, t)) - .005 * seite * stufe(.6, .1, t), z]; });
  const lagen = [[.95, .03], [1.03, .0265], [1.035, .02], [1.02, .0175], [1.025, .012], [1.015, 0]].map(([g, y], i) => umriss.map(([x, z]) => { const absatz = stufe(.036, .042, z), hoch = y + (i < 4 ? .006 * absatz : 0); return [x0 + (x - x0) * g, i === 5 && z > -.045 && !absatz ? .009 * stufe(-.045, .01, z) : hoch - (i < 4 ? .004 * stufe(.0, -.1, z) : 0), laenge1(-.0205 + (z + .0205) * (1 + (g - 1) * .35))]; }));
  const platte = flaeche(lagen, (i, j) => [j / 44 * .7 + 1.1, .6 + i * .008]); { const ab = platte.P.length; platte.P.push([x0, .004, -.0205]); for (let j = 0; j < 44; j++) { platte.F.push([5 * 44 + j, 5 * 44 + (j + 1) % 44, ab]); platte.karte.push([[1.1, .7], [1.11, .7], [1.1, .71]]); } }
  // Schnürung über Kreuz, oben eine Schleife.
  const riemen = [], oesen = schleife ? [.25, 1.05, 1.85, 2.65, 3.45, 4.25] : [1.85, 2.65, 3.45, 4.25], /* unter der Hose keine Schleife, sie stiesse durch den Stoff */ aussen = (t, p, h) => { const q = stelle(t, p), a = stelle(t, p + .12), b = stelle(t + .1, p), n = eins(kreuz(sub(a, q), sub(b, q))), m = stelle(t, Math.PI), raus = dot(n, sub(q, m)) < 0 ? n.map(v => -v) : n; return { p: plus(q, raus, h), n: raus }; }, senkel = (L, b = .0042) => riemen.push(band(L, b, .4));
  for (let i = 0; i + 1 < oesen.length; i++) for (const s of [-1, 1]) senkel(Array.from({ length: 7 }, (_, k) => { const f = k / 6, bog = Math.sin(Math.PI * f); return aussen(oesen[i] + (oesen[i + 1] - oesen[i]) * f, s * (.56 - 1.12 * f), .0012 + .0034 * bog + (s > 0 ? .0012 * bog : 0)); }));
  senkel(Array.from({ length: 5 }, (_, k) => aussen(oesen.at(-1), .56 - 1.12 * k / 4, .0014 + .002 * Math.sin(Math.PI * k / 4))));
  const kn = aussen(.45, 0, .006); if (schleife) for (const s of [-1, 1]) { senkel(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 2 * Math.PI, d = .5 - .5 * Math.cos(a), h = Math.sin(a); return { p: [kn.p[0] + s * (.003 + .034 * d), kn.p[1] - .024 * d ** 1.3 + .006 * h * d, kn.p[2] - .003 - .006 * h - .002 * d], n: eins([s * .3 * h, .3 * h, -1]) }; }), .0045); senkel(Array.from({ length: 8 }, (_, i) => { const f = i / 7; return { p: [kn.p[0] + s * (.004 + .017 * f), kn.p[1] - .046 * f, kn.p[2] - .003 - .012 * f], n: eins([s * .3, .1, -1]) }; }), .0045); }
  const m = [x0, .1, 0]; return { leder: verbinde([richteAus(schaft, [x0, .06, -.02]), kragen]), sohle: richteAus(platte, [x0, .012, -.02]), senkel: verbinde(riemen), m };
}

/** Alle Teile wie `magdkleid`: Netze mit `lage`, Hände, Rückweg in die Standhaltung. */
export async function bewohnerkleid(name, ordner = 'assets/kleid/' + name) {
  const plan = BEWOHNER[name], T = FARBEN[name], s = await ladeSkelett(plan.skelett), t = traeger(s.orte, plan.koerper), m = t.mass = masse(s.orte), nr = s.nr, teile = new Map(), stand = (t.G = trenneBeine(t.P, t.G, m), s.haltung('Idle', .92)), dreh = (e, p, w) => [0, 1, 2].map(k => e.elements[k] * p[0] + e.elements[4 + k] * p[1] + e.elements[8 + k] * p[2] + e.elements[12 + k] * w);
  const hin = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr), p, 1)) }), her = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr).invert(), p, 1)) }), L = art => { const i = BEWOHNERLAGEN[name].findIndex(l => l[0] === art); if (i < 0) throw new Error(name + ': Stoff ' + art + ' fehlt'); return i; };
  /** `g` in der Bindepose; Normalen aus der Standhaltung, dort ist der Stoff glatt. `bruch` = Tiefenversatz hinter die Lage davor. */
  const lege = (teil, g, G, lage, farbe, bruch = 0) => { if (!g.F.length) return; const n = netz(g.P, g.F, g.karte, G, nr, farbe, { P: hin({ P: g.P, G }).P, zurueck: (v, i) => eins(dreh(mische(G[i], stand, nr).invert(), v, 0)) }), z = n.pos.length / 3; n.lage = Array.from({ length: z }, (_, i) => lage + (typeof bruch === 'function' ? bruch(n.pos.slice(3 * i, 3 * i + 3)) : bruch)); teile.set(teil, n); };
  /** Rund um den Schritt liegen in der Rechnung mehrere Lagen übereinander und werfen Beulen. Dort wird der Stoff geglättet und bleibt 6 mm vor dem Körper. */
  const glattSchritt = k => {
    const s = m.huefte - .13, b = her(k).P, w = b.map(p => .5 * Math.exp(-(((p[1] - s - .02) / .07) ** 2)) * stufe(.15, .06, Math.abs(p[0]))), K = hin({ P: t.P, G: t.G }).P, KN = normalen(t.F, K), nah = raster(K), N = k.P.map(() => new Set()); for (const q of k.F) q.forEach((a, e) => { const c = q[(e + 1) % q.length]; N[a].add(c); N[c].add(a); }); let P = k.P;
    for (let r = 0; r < 16; r++) P = P.map((p, i) => { if (w[i] < .02) return p; const g = [...N[i]], z = p.map((v, e) => v + w[i] * (g.reduce((x, j) => x + P[j][e], 0) / g.length - v)); if (r % 4 !== 3) return z; const [d, c] = nah(z, 1)[0], h = dot(sub(z, K[c]), KN[c]); return d < .04 && h < .006 ? plus(z, KN[c], .006 - h) : z; });
    return { ...k, P };
  };
  const flaeche = (teil, weit, runden, weg) => { let k = buegle(hin(lade(ordner, teil)), weit); if (weg) { const b = her(k); k = schneide(k, (_, i) => weg([0, 1, 2].map(c => k.F[i].reduce((x, e) => x + b.P[e][c], 0) / k.F[i].length))); } if (teil === 'hose') k = glattSchritt(k); k = mitgezogen(k, glatterRand(k, runden)); k.N = normalen(k.F, k.P); k.nah = raster(k.P); k.ort = kartenflaeche(k, k.N); k.ringe = raender(k.F).map(r => ({ r, m: [0, 1, 2].map(c => r.reduce((x, e) => x + her({ P: [k.P[e]], G: [k.G[e]] }).P[0][c], 0) / r.length) })); return k; };
  /** Legt ein in der Standhaltung gerechnetes Stück auf die Fläche `k`. */
  const auf = (teil, g, k, lage, farbe, bruch) => { const G = g.P.map(p => gewichte(k.nah(p, 4), k.G)); lege(teil, her({ ...g, G }), G, lage, farbe, bruch); };
  const am = (k, u, v, h) => { const o = k.ort(u, v); return o && { p: plus(o.p, o.n, h), n: o.n }; }, knoepfe = [], stiche = [], naehte = [];
  const strich = (k, a, b, breit = .008, dick = .0015, n = 14) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), q = [-d[1] / l, d[0] / l]; return stueck(k.ort, (s, f) => [a[0] + d[0] * f + q[0] * (s - .5) * breit, a[1] + d[1] * f + q[1] * (s - .5) * breit], () => dick, 1, n); };
  const haut = (g, k, lage, farbe, teil) => { g = verbinde(g.filter(e => e.F.length)); if (g.F.length) auf(teil, g, k, lage, farbe); };

  const guertel = (H, hose) => { // Über allem, was am Bund liegt: Leder folgt keiner Falte.
    const Hb = her(H), Ob = her(hose), y = m.bund - .006, spann = spannweite([...Hb.P, ...Ob.P].filter(p => Math.abs(p[1] - y) < .019 && Math.abs(p[0]) < .24)), ring = (h, w0, w1, z, dy = 0) => Array.from({ length: z + 1 }, (_, i) => { const w = w0 + (w1 - w0) * i / z, r = spann(y, w) + h; return { p: [Math.sin(w) * r, y + dy, .02 - Math.cos(w) * r], n: [Math.sin(w), 0, -Math.cos(w)] }; });
    const g = verbinde([band(ring(.0035, -Math.PI, Math.PI, 96), .036), band(ring(.0062, -.62, .04, 12), .034, .2)]), G = gewichteVon(g.P, t); lege('Guertel', g, G, L('Leder'), matt(T.guertel, .03, .45, 4));
    const schlaufen = verbinde([-.46, .46, 1.55, -1.55, Math.PI].map(w => { const r = spann(y, w), n = [Math.sin(w), 0, -Math.cos(w)]; return band([-.027, -.02, 0, .02, .027].map((d, i) => ({ p: [n[0] * (r + (i % 4 ? .0085 : .003)), y + d, .02 + n[2] * (r + (i % 4 ? .0085 : .003))], n })), .011); })); lege('Schlaufen', schlaufen, gewichteVon(schlaufen.P, t), L('Hose'), fHose(T.hose));
    const o = ring(.0088, 0, .001, 1)[0], q = [1, 0, 0], stab = (a, b) => richteAus(band([a, b].map(([x, z]) => ({ p: plus(plus(o.p, q, x), [0, 1, 0], z), n: o.n })), .005), plus(o.p, o.n, .001)), sch = verbinde([stab([-.024, -.022], [.024, -.022]), stab([-.024, .022], [.024, .022]), stab([-.0225, -.024], [-.0225, .024]), stab([.0225, -.024], [.0225, .024]), stab([-.022, 0], [.02, .001])]); lege('Schnalle', sch, gewichteVon(sch.P, t), L('Metall'), () => MESSING);
  };
  const beinkleid = (H, umschlag) => {
    const O = flaeche('hose', .014, 8), f = fHose(T.hose), Q = saum(O, .0024, .012); lege('Hose', her(Q), Q.G, L('Hose'), f, p => .3 * stufe(.84, .9, p[1])); // Nur hinter Hemd und Weste, sonst träte der Stiefel davor.
    for (const { r, m: c } of O.ringe) if (c[1] < .3) auf('Umschlag' + (c[0] < 0 ? 'L' : 'R'), kantenband(O, r, (a, p) => { const w = .0022 * (krume(p, .02, 5) - .5), l = umschlag * (1 + .12 * (krume(p, .04, 8) - .5)); return umschlag > .02 ? [[.002, -.003], [-.003, 0], [-.002, .0055 + w], [.4 * l, .0068 + 2 * w], [l, .006 + w], [l + .002, .003], [l, .0006]] : [[-.0005, 0], [.001, .0014], [l, .0014], [l + .002, .0003]]; }), O, L('Hose'), p => f(p).map(v => v * (umschlag > .02 ? 1.12 : .85)));
    // Hosenschlitz, Eingriffe, Seitennaht
    const bund = m.bund - .02, un = m.huefte - .1; haut([stueck(O.ort, (s, f) => [-.034 * s * (1 - .55 * stufe(.3, 0, f)), un + (bund - un) * f], () => .0022, 3, 10), ...[-1, 1].map(v => strich(O, [v * .185, bund], [v * .238, un + .015], .011, .002, 10))], O, L('Hose'), p => f(p).map(v => v * .9), 'Schlitz');
    haut([-1, 1].map(v => strich(O, [4 + v + v * .135, .2], [4 + v + v * .135, un - .05], .007, .0012, 26)), O, L('Hose'), p => f(p).map(v => v * .72), 'Seitennaht'); return O;
  };
  const flicken = (O, liste) => liste.forEach(([u0, v0, b, h, ton, saat], i) => { const ecke = (s, f) => { const x = 2 * s - 1, y = 2 * f - 1, w = krume([x * 1.3, y * 1.3, saat], 1, 5) - .5; return [u0 + b * x * (1 + .1 * w) * (1 - .06 * y * y), v0 + h * y * (1 - .1 * w)]; }; const g = stueck(O.ort, ecke, () => .0026, 7, 8); if (!g.F.length) return; auf('Flicken' + i, g, O, L('Hemd'), matt(T.flick[ton], .025, .4, saat)); stiche.push(...naht(O.ort, ecke, saat)); });
  const stiefel = () => { const S = [-1, 1].map(v => schnuerstiefel(v, m.bein * v, name === 'alte' ? .92 : 1, name === 'alte')), h = m.fuss, G = P => P.map(p => { const c = p[0] < 0 ? '_l' : '_r', f = stufe(h + .1, h - .005, p[1]), b = f * stufe(-.045, -.1, p[2]); return [['calf' + c, 1 - f], ['foot' + c, f - b], ['ball' + c, b]].filter(e => e[1] > 1e-3).sort((a, d) => d[1] - a[1]); }); for (const [teil, art, farbe] of [['Stiefel', 'leder', fLeder(T.leder)], ['Sohle', 'sohle', matt('#2c251f', .04, .4, 5)], ['Senkel', 'senkel', matt('#2d2721', .02, .3, 6)]]) { const g = verbinde(S.map(e => e[art])); lege(teil, g, G(g.P), L('Leder'), farbe); } };
  /** Hemd mit Knopfleiste, Kragen und Ärmelabschluss. `spitz` = Tiefe des offenen Ausschnitts. */
  const hemd = (spitz, auszieh, fH) => {
    const H = flaeche('hemd', .012, 10, c => c[2] < .02 && Math.abs(c[0]) < auszieh * (c[1] - spitz)), Q = saum(H, .0016, .008); lege('Hemd', her(Q), Q.G, 0, fH, p => name === 'wirt' ? .3 * stufe(1.37, 1.3, p[1]) * stufe(m.schulter + .01, m.schulter - .03, Math.abs(p[0])) : 0);
    const oben = spitz + .004, un = m.bund + .012; haut([stueck(H.ort, (s, f) => [(s - .5) * .032, un + (oben - un) * f], (s) => .0026 + .0006 * Math.abs(2 * s - 1), 4, 30)], H, 0, p => fH(p).map(v => v * 1.04), 'Leiste');
    for (let y = oben - .012; y > un; y -= .082) { const o = am(H, 0, y, .003); if (o) knoepfe.push(knopf(o.p, o.n)); }
    // Kragen im Mass der Magd gerechnet und zurückgelegt.
    const K = KRAGENMASS[name], M = .034, zur = p => [p[0] / K.m, p[1] - K.dy, M + (p[2] - M) / K.m], aus = p => [p[0] * K.m, p[1] + K.dy, M + (p[2] - M) * K.m], Hb = her(H), f = { P: Hb.P.map(zur), N: normalen(Hb.F, Hb.P) }; return { H, kragen: weitere => { const kr = hemdkragen([f, ...weitere.map(w => { const b = her(w); return { P: b.P.map(zur), N: normalen(b.F, b.P) }; })], f, K), g = { ...kr, P: kr.P.map(aus) }; const offen = hebeKragen(g, ['Hemd', 'Leiste', 'Weste'].map(e => teile.get(e)).filter(Boolean)); if (offen) console.log('Kragen: noch', offen, 'Ecken davor'); for (const e of ['Hemd', 'Weste']) { const n = teile.get(e); if (n) n.idx = saumRein(n); } lege('Hemdkragen', g, gewichteVon(g.P, t), 0, p => fH(p).map(v => v * 1.03)); } };
  };

  if (name === 'bursche') {
    const fH = p => { const c = matt(T.hemd, .07, .2, 6)(p), fleck = stufe(.6, .85, krume(p, .06, 21)) * stufe(1.25, 1, p[1]); return mischeFarbe(c, ERDE.map(v => v * 1.3), .22 * fleck); }, { H, kragen } = hemd(1.352, .42, fH); kragen([]); const O = beinkleid(H, .034); guertel(H, O);
    for (const { r, m: c } of H.ringe) if (Math.abs(c[0]) > .3) auf('Aermel' + (c[0] < 0 ? 'L' : 'R'), kantenband(H, r, (a, p, l) => { const w = .0035 * (krume(p, .022, 5) - .5), g = .046 * (1 + .1 * Math.sin(2 * Math.PI * l + 1)); return [[.004, -.004], [-.004, 0], [-.0035, .007 + w], [.012, .0115 + 2 * w], [.026, .0095 - w], [.028, .0075], [.029, .0095 + w], [g, .0085 + w], [g + .003, .004], [g, .0008]]; }), H, 0, p => fH(p).map(v => v * 1.05));
    const tasche = (s, f) => [-.112 + .05 * (2 * s - 1), 1.178 + .115 * f - .014 * (1 - Math.abs(2 * s - 1)) * (1 - f)]; haut([stueck(H.ort, tasche, (s, f) => .0024 + .0035 * Math.sin(Math.PI * s) * stufe(.2, .9, f), 8, 9), stueck(H.ort, (s, f) => [-.112 + .051 * (2 * s - 1), 1.273 + .018 * f], () => .0062, 8, 1)], H, 0, p => fH(p).map(v => v * .97), 'Brusttasche');
    flicken(O, [[5.03, .68, .026, .024, 0, 3], [2.985, .655, .02, .015, 1, 5], [5.018, .43, .046, .078, 1, 7], [2.972, .375, .034, .038, 1, 9]]); stiefel();
  } else if (name === 'wirt') {
    const fH = p => matt(T.hemd, .05, .3, 6)(p), { H, kragen } = hemd(1.424, .5, fH), W = flaeche('weste', .013, 14), fW = p => { const c = matt(T.weste, .07, .4, 5)(p), alt = stufe(.5, .82, krume(p, .08, 9)), rost = stufe(.55, .85, .6 * krume(p, .05, 17) + .4 * krume(p, .021, 3)); return mischeFarbe(c.map(v => v * (1 + .35 * alt)), zu('#5c4733'), .22 * rost); };
    const Q = saum(W, .003, .014); lege('Weste', her(Q), Q.G, L('Leinen'), fW); kragen([W]); const O = beinkleid(H, .012); guertel(H, O);
    for (const { r, m: c } of H.ringe) if (Math.abs(c[0]) > .3) auf('Manschette' + (c[0] < 0 ? 'L' : 'R'), kantenband(H, r, () => [[-.001, -.001], [-.001, .0022], [.012, .003], [.054, .0032], [.056, .0004]]), H, 0, p => fH(p).map(v => v * 1.06));
    for (const [i, { r }] of W.ringe.sort((a, b) => b.r.length - a.r.length).entries()) auf('Westenkante' + i, kantenband(W, r, () => [[.009, .0003], [.0095, .0016], [.0135, .0016], [.014, .0003]], 4), W, L('Leinen'), p => fW(p).map(v => v * 1.35));
    const kante = v => { const R = W.ringe.flatMap(e => e.r).map(i => W.P[i]).filter(p => p[2] < 0 && Math.sign(p[0]) === v && Math.abs(p[0]) < .13).map(p => [p[1], Math.atan2(p[0], -(p[2] - .02)) * .165]); return y => { let a = 0, u = 0; for (const [h, w] of R) { const g = Math.exp(-(((h - y) / .012) ** 2)); a += g; u += g * w; } return u / a; }; }, rechts = kante(1);
    for (const y of [1.285, 1.205, 1.125, 1.045, .965]) { const o = am(W, rechts(y) + .02, y, .001); if (o) knoepfe.push(knopf(o.p, o.n)); }
    haut([[.17, 1.035, .046, .009, .012], [-.17, 1.035, .046, .009, -.012], [-.135, 1.22, .034, .008, 0]].map(([u, v, b, h, schief]) => stueck(W.ort, (s, f) => [u + b * (2 * s - 1), v + h * (2 * f - 1) + schief * (2 * s - 1)], () => .0032, 8, 2)), W, L('Leinen'), p => fW(p).map(v => v * 1.15), 'Leistentaschen');
    flicken(O, [[5.012, .41, .055, .092, 0, 3], [2.985, .67, .028, .024, 1, 5]]); stiefel();
  } else {
    const fJ = p => { const c = matt(T.jacke, .045, .34, 5)(p), alt = stufe(.55, .8, krume(p, .1, 9)); return c.map((v, k) => v * (1 + alt * [.24, .22, .2][k])); }, fR = p => { const c = matt(T.rock, .08, .3, 3)(p), staub = stufe(.6, .25, p[1]) * stufe(.45, .8, krume(p, .05, 13)); return mischeFarbe(c, ERDE.map(v => v * .6), .3 * staub); };
    const J = flaeche('strickjacke', .012, 14), Q = saum(J, .0036, .014); lege('Jacke', her(Q), Q.G, 0, fJ);
    for (const { r, m: c } of J.ringe) { const arm = Math.abs(c[0]) > .3; auf('Bund' + (arm ? c[0] < 0 ? 'L' : 'R' : ''), kantenband(J, r, (a, p) => { const b = arm ? .055 : .03 + .024 * stufe(.93, .885, p[1]); return [[.002, -.004], [-.002, -.001], [-.0015, .002], [.004, .0035], [.5 * b, .0036], [b, .003], [b + .002, .0004]]; }, 8), J, L('Rippe'), p => fJ(p).map(v => v * .95)); }
    const kante = (() => { const R = J.ringe.flatMap(e => e.r).map(i => J.P[i]).filter(p => p[2] < 0 && p[0] < 0 && p[0] > -.16).map(p => [p[1], Math.atan2(p[0], -(p[2] - .02)) * .165]); return y => { let a = 0, u = 0; for (const [h, w] of R) { const g = Math.exp(-(((h - y) / .012) ** 2)); a += g; u += g * w; } return u / a; }; })(); for (const y of [1.38, 1.29, 1.2, 1.11, 1.02, .93]) { const o = am(J, kante(y) - .016, y, .0038); if (o) knoepfe.push(knopf(o.p, o.n)); }
    // Rock: unten schaut der Unterrock heraus, darüber liegt der Schürzenrock mit zwei Taschen.
    const R = flaeche('rock', .02, 2), hoch = i => R.karte[i].reduce((x, e) => x + e[1], 0) / R.karte[i].length, unter = schneide(R, (_, i) => hoch(i) > .47), U0 = schneide({ ...R, P: R.P.map((p, i) => plus(p, R.N[i], .006)) }, (_, i) => hoch(i) < .352), Us = saum(unter, .0016, .01); lege('Unterrock', her(Us), Us.G, L('Leinen'), p => fR(p).map(v => v * .8), .3);
    const U = { ...U0, N: normalen(U0.F, U0.P), nah: raster(U0.P) }; U.ort = kartenflaeche(U, U.N); const Uq = saum(U, .002, .012); lege('Rock', her(Uq), Uq.G, L('Leinen'), fR, p => .3 * stufe(.88, .93, p[1]));
    const tasche = v => (s, f) => [v * .185 + .052 * (2 * s - 1), .712 + .135 * f - .006 * (1 - Math.abs(2 * s - 1) ** 3) * (1 - f)]; haut([-1, 1].flatMap(v => [stueck(U.ort, tasche(v), (s, f) => .0022 + .004 * Math.sin(Math.PI * s) * stufe(.2, .9, f), 8, 9), stueck(U.ort, (s, f) => [v * .185 + .053 * (2 * s - 1), .83 + .02 * f], () => .0066, 8, 1)]), U, L('Leinen'), p => fR(p).map(v => v * 1.12), 'Rocktaschen');
    stiche.push(...naht(U.ort, (s, f) => [.2 + .017 * (2 * s - 1), .5 + .022 * (2 * f - 1)], 4)); // gestopfte Stelle
    const spann = spannweite(her(U).P.filter(p => p[1] > 1.03)), bd = band(Array.from({ length: 81 }, (_, i) => { const w = -Math.PI + i / 80 * 2 * Math.PI, r = spann(1.052, w) + .001; return { p: [Math.sin(w) * r, 1.056, .02 - Math.cos(w) * r], n: [Math.sin(w), 0, -Math.cos(w)] }; }), .042); lege('Rockbund', bd, gewichteVon(bd.P, t), L('Leinen'), p => fR(p).map(v => v * 1.1), .3);
    // Schwarzes Oberteil im offenen Ausschnitt und Strümpfe: Träger der Kleidung, wenige Millimeter über der Haut.
    const huelle = (teil, wahl, weit, lage, farbe, runden, tief) => { const fein = vierteln(t), v = verdichte(fein.F.filter(q => wahl([0, 1, 2].map(k => q.reduce((x, i) => x + fein.P[i][k], 0) / 4))), fein.P), k = saum(glatterRand({ P: v.P.map((p, i) => plus(p, fein.N[v.von[i]], weit)), F: v.F, G: v.von.map(i => fein.G[i]), karte: v.F.map(q => q.map(i => [Math.atan2(v.P[i][0], -(v.P[i][2] - .02)) * .15, v.P[i][1]])) }, runden), .0018, .006); lege(teil, k, k.G, lage, farbe, tief); };
    // D932: Über den Schultern läuft es rund um den Hals. Vorher hörte es dort auf, hinter dem Kragen lagen ein schwarzer Zipfel und Haut.
    huelle('Oberteil', c => c[1] > (c[2] < .02 ? 1.02 : 1.36) && c[1] < 1.53 && Math.abs(c[0]) < .13 && Math.hypot(c[0], (c[2] - .018) * (c[2] > .018 ? 1.5 : 1.25)) > .076, .008, L('Hemd'), matt(T.oben, .05, .3, 4), 40, p => .3 * stufe(1.4, 1.33, p[1]));
    { const n = teile.get('Oberteil'), vor = n.idx.length, jb = her(J); n.idx = unterBlatt(n, { P: jb.P, F: jb.F.filter(q => jb.P[q[0]][1] > 1.3 && jb.P[q[0]][1] < 1.468 && jb.P[q[0]][2] > .06 && Math.abs(jb.P[q[0]][0]) < .2) }); console.log('Oberteil unter der Jacke fort', (vor - n.idx.length) / 3, 'Dreiecke'); } // Am Schulterblatt stach es als schwarze Flecken durch den Strick (D935).
    huelle('Struempfe', c => c[1] < .52 && c[1] > .13, .004, L('Hemd'), matt(T.strumpf, .05, .3, 7), 4, .3); stiefel();
  }
  const kn = verbinde(knoepfe), grund = teile.get(name === 'wirt' ? 'Weste' : name === 'alte' ? 'Jacke' : 'Hemd'); if (kn.F.length) { const P = []; for (let i = 0; i < grund.steh.length; i += 3) P.push(grund.steh.slice(i, i + 3)); const ecken = P.map((_, i) => [0, 1, 2, 3].map(k => [[...nr].find(([, v]) => v === grund.gel[4 * i + k])?.[0], grund.gew[4 * i + k]]).filter(e => e[1] > 1e-3)), k = { nah: raster(P), G: ecken }; auf('Knoepfe', kn, k, L('Leder'), () => zu(T.knopf)); }
  if (stiche.length) { const k = teile.get(name === 'alte' ? 'Rock' : 'Hose'), P = []; for (let i = 0; i < k.steh.length; i += 3) P.push(k.steh.slice(i, i + 3)); const namen = [...nr.keys()], G = P.map((_, i) => [0, 1, 2, 3].map(q => [namen[k.gel[4 * i + q]], k.gew[4 * i + q]]).filter(e => e[1] > 1e-3)); auf('Stiche', verbinde(stiche), { nah: raster(P), G }, L('Hemd'), () => zu(T.garn)); }
  const posiere = n => { const aus = { pos: [], nor: [], idx: n.idx }; for (let i = 0; i < n.pos.length / 3; i++) { const e = new Array(16).fill(0); for (let k = 0; k < 4; k++) { const w = n.gew[4 * i + k]; if (w) stand[n.gel[4 * i + k]].elements.forEach((v, q) => { e[q] += v * w; }); } const f = { elements: e }; aus.pos.push(...dreh(f, n.pos.slice(3 * i, 3 * i + 3), 1)); aus.nor.push(...eins(dreh(f, n.nor.slice(3 * i, 3 * i + 3), 0))); } return aus; };
  return { teile, haende: haende(t.koerper, s, name === 'bursche' ? m.elle - .02 : m.hand - .05), orte: s.orte, posiere, traeger: t };
}
