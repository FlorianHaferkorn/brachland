/**
 * D923: Kleidung der Brachgängerin für `heldfein.mjs`. Feldjacke und Schultertuch kommen simuliert aus `assets/kleid/brachgaengerin`, der Rest entsteht hier:
 * Pullover im Ausschnitt, Hemdschoss, Strickbündchen, aufgesetzte Taschen mit Klappe, Flicken mit Stichen, Knöpfe. Ersetzt die Teile der Studie,
 * deren Taschen, Aufschläge und Schulterbesatz zerrissen und deren Manschetten schwarz waren. Vorbild ist das eigene Zielbild G-150.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { GAENGERKOERPER, gewichte, ladeSkelett, mische, normalen, raster, spannweite, traeger, verdichte } from './kleidbau.mjs';
import { schossgewichte } from './gaengerschnitt.mjs';
import { buegle, glatterRand, haende, knopf, krume, lade, mischeFarbe, raender, saum, zu } from './magdkleid.mjs';
import { band, gewichteVon, netz, richteAus, verbinde } from './magdteile.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Bildlagen in der Reihenfolge des Stapels, Kachel in Metern (`stoffbild` in `magdkleid.mjs`). */
export const GAENGERLAGEN = [['Leinen', .15], ['Strick', .1], ['Rippe', .1], ['Hemd', .1]];
/** Danach folgen im Stapel die Stoffe der Studie: 4 Köper, 5 Leder, 6 Kragen, 7 Holz, 8 Messing. */
const KOEPER = 4, LEDER = 5, MESSING = 8;
// Farben aus dem Zielbild gemessen (`g150-brachgaengerin-studie-01.png`) und auf das Licht des Prüfstands umgerechnet.
/** D1825 · Ärmel der Studie quer zum Glied, [Ort, Breite von hinten, Tiefe] in Metern. Ort: 0 Schulter, 1 Ellenbogen, 2 Handgelenk. Abgelesen wie `mess/gliedmass.json`, von vorn und hinten gemittelt. */
const AERMEL = [[.3, .076, .14], [.4, .079, .141], [.55, .086, .139], [.7, .092, .137], [.85, .102, .141], [1, .107, .145], [1.2, .102, .14], [1.38, .089, .133], [1.55, .086, .124], [1.68, .1, .118]];
/** Führt Breite und Tiefe des gefallenen Ärmels je Ort auf die Studie, wie D1818 am Hosenbein. Der Fall ließ ihn rund werden: von hinten ein Viertel zu breit, von der Seite zu flach. Falten bleiben, sie werden mitgestaucht. `ort(name)` = Gelenk in der Standhaltung. */
function formeAermel(k, ort) {
  const P = k.P.map(p => [...p]), soll = (o, c) => { const j = Math.max(1, AERMEL.findIndex(a => a[0] >= o)), A = AERMEL[j - 1], B = AERMEL[j] ?? A, f = klemme((o - A[0]) / (B[0] - A[0])); return A[c] + (B[c] - A[c]) * f; };
  for (const s of ['r', 'l']) {
    const G = ['upperarm_', 'lowerarm_', 'hand_'].map(n => ort(n + s)), achse = [0, 1].map(i => sub(G[i + 1], G[i])), Z = 60, lauf = new Map(), netz = Array.from({ length: Z }, () => [[], []]);
    k.P.forEach((p, i) => { const arm = k.G[i].reduce((w, [n, g]) => w + (/^(upperarm|lowerarm|hand)/.test(n) && n.endsWith('_' + s) ? g : 0), 0); if (arm < .5) return;
      const f = achse.map((a, j) => dot(sub(p, G[j]), a) / dot(a, a)), j = f[0] > 1 && f[1] > 0 ? 1 : 0, o = j ? 1 + f[1] : Math.min(1, f[0]), a = eins([achse[j][0], achse[j][1], 0]), m = [0, 1, 2].map(c => G[j][c] + achse[j][c] * (o - j)), q = (p[0] - m[0]) * -a[1] + (p[1] - m[1]) * a[0], z = p[2] - m[2]; if (o < .1 || o > 1.95) return;
      lauf.set(i, { o, q, z, a, arm }); const b = Math.floor(o / 2 * Z); netz[b][0].push(q); netz[b][1].push(z); });
    const rand = netz.map(b => b[0].length > 5 ? b.flatMap(v => [Math.min(...v), Math.max(...v)]) : null); for (let b = 0; b < Z; b++) rand[b] ??= rand.slice(0, b).reverse().find(Boolean) ?? rand.slice(b).find(Boolean);
    const glatt = rand.map((_, b) => [0, 1, 2, 3].map(c => { let w = 0, v = 0; for (let d = -3; d <= 3; d++) { const r = rand[Math.min(Z - 1, Math.max(0, b + d))], g = Math.exp(-d * d / 3); w += g; v += g * r[c]; } return v / w; }));
    for (const [i, { o, q, z, a, arm }] of lauf) { const x = Math.min(Z - 1.001, Math.max(0, o / 2 * Z - .5)), b = Math.floor(x), r = glatt[b].map((v, c) => v + (glatt[b + 1][c] - v) * (x - b)), w = stufe(.18, .36, o) * stufe(1.72, 1.64, o) * stufe(.5, .85, arm);
      const mq = (r[0] + r[1]) / 2, mz = (r[2] + r[3]) / 2, aussen = (s === 'r' ? .5 : -.5) * (r[1] - r[0] - soll(o, 1)) * stufe(1.05, .6, o), /* Am Oberarm bleibt die Außenkante stehen, sonst wiche er unter dem Schultertuch zurück. */ dq = w * ((soll(o, 1) / (r[1] - r[0]) - 1) * (q - mq) + aussen), dz = w * (soll(o, 2) / (r[3] - r[2]) - 1) * (z - mz); P[i] = [P[i][0] - a[1] * dq, P[i][1] + a[0] * dq, P[i][2] + dz]; }
  }
  return { ...k, P };
}
/** So weit liegt der Schulterbesatz auf der Stoffkarte neben der Jacke (40 Kacheln zu 15 cm), D1818. */
export const TUCHPLATZ = 6;
const TUCH = zu('#3e342c'), LODEN = zu('#3b372a'), WOLLE = zu('#33302e'), HEMD = zu('#4b3f31'), ERDE = zu('#5a4a38'), HORN = zu('#2b211a'), GRAU = zu('#403b36'), GARN = zu('#6b5a41'), RIEMEN = zu('#3b2c25') /* D1825: Gurtband wie in der Studie, kein rotes Leder */, MESSINGTON = zu('#6e6040'), SAUMHOEHE = .885;
/** Segeltuch: an Kanten, Ellenbogen und Schultern hell gescheuert, am Schoss mit Erde. */
/** D1823: Mit Abriebkarte (`ABRIEB`) kommen Nähte, Kanten und Falten aus der Studie. Hier bleiben Wolken im Wachs und trockener Lehm an Saum und Ellenbogen. D1825: ohne `faltenton`, der malte Schatten in die Farbe. */
const fWachs = p => { const a = Math.abs(p[0]), lehm = Math.max(stufe(1.02, .9, p[1]), .8 * stufe(.3, .36, a) * stufe(.5, .43, a) * stufe(.02, .05, p[2])) * stufe(.38, .7, .6 * krume(p, .035, 13) + .4 * krume(p, .012, 29)); return mischeFarbe(TUCH.map(v => v * .8 * (.9 + .2 * krume(p, .07, 5))), ERDE, .5 * lehm); };
const fSegel = p => { const f = .74 + .5 * krume(p, .06, 5), kante = Math.max(stufe(.955, .925, p[1]), Math.abs(p[0]) > .3 ? stufe(.575, .625, Math.abs(p[0])) : 0, .7 * stufe(1.44, 1.475, p[1])), alt = klemme(stufe(.5, .82, krume(p, .1, 9)) + .8 * kante * stufe(.25, .6, krume(p, .018, 23))), erde = stufe(1.06, .93, p[1]) * stufe(.4, .75, krume(p, .04, 13)); return mischeFarbe(mischeFarbe(TUCH.map(v => v * f), TUCH.map(v => v * 1.9), .55 * alt), ERDE, .45 * erde); };
const fLoden = p => { const f = .82 + .36 * krume(p, .05, 3), alt = stufe(.52, .8, krume(p, .09, 15)); return mischeFarbe(LODEN.map(v => v * f), [LODEN[0] * 1.4, LODEN[1] * 1.3, LODEN[2] * 1.2], .5 * alt); };
const fTuch = process.env.ABRIEB ? fWachs : fSegel;
/** Die Kapuze ist jünger und dunkler als der Schulterbesatz, wie im Zielbild. */
const fKapuze = p => fLoden(p).map((c, k) => c * [.94, 1.04, 1][k]);
/** Die Lage der Kapuze am Rücken sieht man nie. Sie weicht 12 mm zurück, sonst sticht sie in tiefen Falten durch die äussere. Karte: 4 + 20 Maschen von 15,5 mm sind aussen, der Rest innen. */
function innenZurueck(k) {
  const u = new Map(); k.F.forEach((q, f) => q.forEach((e, j) => u.set(e, k.karte[f][j]))); let tief = 0; for (const [, v] of u.values()) tief = Math.max(tief, v);
  return { ...k, P: k.P.map((p, i) => { const [a, v] = u.get(i) ?? [4, 0], s = klemme(-Math.sin((a - 4) / .0155 / 40 * 2 * Math.PI) * 2.5) * stufe(tief, .8 * tief, v); return [p[0], p[1], p[2] - .012 * s]; }) };
}
/** Abstand der Axtachse hinter der Körpermitte. Steht als `axtTiefe` im Modell, `trageAmKoerper` (RegionsSzene) hängt die Axt danach auf. */
export const AXTTIEFE = .243;
/** Der Axtstiel (Achse durch 0/1,22, Richtung .42/.9, 24 mm dick) drückt eine Mulde in die weiche Kapuze. Sonst steckt er im Stoff. */
function stielmulde(k) {
  const l = Math.hypot(.42, .9), platt = .176, grund = AXTTIEFE - .032;
  return { ...k, P: k.P.map(p => { const quer = Math.abs((p[0] * .9 - (p[1] - 1.22) * .42) / l), t = 1 - stufe(.026, .085, quer); if (p[2] <= platt || t <= 0) return p; const tief = p[2] - platt, enge = (grund - platt) * (1 - Math.exp(-tief / (grund - platt))); return [p[0], p[1], platt + tief + (enge - tief) * t]; }) };
}
/** Falten auch in der Farbe: Auf dem Grat ist das Tuch abgewetzt und heller, in der Kehle sitzt der Dreck. Höhe eines Punkts über der auf rund 2 cm geglätteten Fläche. */
function faltenton(k, ruhe) {
  const nach = k.P.map(() => new Set()); for (const q of k.F) q.forEach((a, j) => { const b = q[(j + 1) % q.length]; nach[a].add(b); nach[b].add(a); });
  const N = normalen(k.F, k.P); let g = k.P; for (let r = 0; r < 14; r++) g = g.map((p, i) => { const n = [...nach[i]]; return [0, 1, 2].map(c => .4 * p[c] + .6 * n.reduce((s, e) => s + g[e][c], 0) / n.length); });
  const h = k.P.map((p, i) => klemme(dot(sub(p, g[i]), N[i]) / .0028, -1, 1)), nah = raster(ruhe);
  return (p, c) => { const e = nah(p, 3), w = e.map(([d]) => 1 / (d + .002)), t = e.reduce((s, [, i], j) => s + w[j] * h[i], 0) / w.reduce((a, b) => a + b, 0); return t < 0 ? c.map(v => v * (1 + .5 * t)) : mischeFarbe(c, c.map(v => v * 1.7), .5 * t * (.5 + krume(p, .02, 31))); };
}
const matt = (c, saat) => p => c.map(v => v * (.85 + .3 * krume(p, .04, saat)));

/**
 * D1351: Der Ärmel endete auf der Handwurzel (x = 0,643 m, das Gelenk liegt bei 0,641), das Bündchen erst 1,6 cm dahinter auf dem Handballen: Der Daumenballen
 * stach durch die Wolle, die Hand sass ohne Handgelenk im Ärmel. Jetzt endet der Ärmel 2,6 cm davor, das Bündchen 1 cm davor an der schmalsten Stelle. Unter dem Ärmel reicht es nur 3 cm weit, länger stach es beim Drehen durch.
 */
const KURZ = .026, kuerze = n => { for (let i = 0; i < n.pos.length; i += 3) { const a = Math.abs(n.pos[i]); if (a > .5 && n.pos[i + 1] > 1.2) n.pos[i] -= Math.sign(n.pos[i]) * KURZ * stufe(.5, .64, a); } };
/** Schlauch aus Ringen um das Handgelenk: geripptes Bündchen, das unter dem Ärmel hervorschaut. */
function buendchen(t, s) {
  const arm = t.P.filter(p => p[0] * s > .53 && p[0] * s < .645 && p[1] > 1.25), R = [], B = 28;
  for (const [x, d] of [[.592, .001], [.599, .003], [.609, .0048], [.619, .0052], [.628, .0044], [.63, .0026], [.625, .0012], [.613, .0008]]) {
    const nah = arm.filter(p => Math.abs(p[0] * s - x) < .014), m = [0, 1, 2].map(k => nah.reduce((a, p) => a + p[k], 0) / nah.length);
    R.push(Array.from({ length: B }, (_, j) => { const w = j / B * 2 * Math.PI, e = [Math.cos(w), Math.sin(w)]; let r = 0, g = 0; for (const p of nah) { const u = [p[1] - m[1], p[2] - m[2]], l = Math.hypot(...u), c = (u[0] * e[0] + u[1] * e[1]) / l, q = Math.max(0, c) ** 24; r += l * q; g += q; } r = r / g + d; return [x * s, m[1] + e[0] * r, m[2] + e[1] * r]; }));
  }
  const P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < B; j++) { const k = (j + 1) % B, q = [[i, j, j], [i, k, j + 1], [i + 1, k, j + 1], [i + 1, j, j]]; if (s < 0) q.reverse(); F.push(q.map(([a, b]) => a * B + b)); karte.push(q.map(([a, , u]) => [u / B * .2, a * .012])); }
  return { P, F, karte };
}
/**
 * Hemdschoss unter der Jacke: ein Ring mit weichen Falten, hinten länger. D1818: Mit der geschneiderten Hose hängt er wie in der Studie 6 bis 8 cm
 * unter der Jacke hervor, weiter als das Hosenbein darunter und vorn unter dem letzten Knopf offen.
 */
function schoss(t, hose = null) {
  const koerper = spannweite(t.P), beine = hose && spannweite(hose), spann = (y, w) => Math.max(koerper(y, w), beine ? beine(y, w) - .004 : 0), B = 96, Z = hose ? 13 : 9, LANG = hose ? .07 : 0, R = []; let r0 = new Array(B).fill(0);
  for (let z = 0; z < Z; z++) { const f = z / (Z - 1); r0 = r0.map((r, j) => Math.max(r + .0008, spann(1.03 - (.175 + LANG) * f, j / B * 2 * Math.PI) + .017)); R.push(r0.map((r, j) => { const w = j / B * 2 * Math.PI, y = 1.03 - (.152 + LANG + (hose ? .014 * stufe(.75, 1, Math.cos(w)) : 0) + .016 * stufe(.3, -.8, Math.cos(w)) + .008 * Math.sin(3 * w + 1) + .004 * Math.sin(8 * w)) * f, a = .0032 * f * (Math.sin(9 * w + Math.sin(2 * w)) + .7 * Math.sin(14 * w + 2)); return [Math.sin(w) * (r + a), y, .02 - Math.cos(w) * (r + a)]; })); }
  const SCHLITZ = Math.ceil(Z * .68); // D1818: Die offene Knopfleiste läuft oben spitz zu. Als gerader Streifen sah sie aus wie ausgestanzt.
  if (hose) for (let z = SCHLITZ; z < Z; z++) { const f = (z - SCHLITZ) / (Z - 1 - SCHLITZ), m = R[z][0].map((v, k) => (v + R[z][1][k]) / 2); for (const j of [0, 1]) R[z][j] = m.map((v, k) => v + (R[z][j][k] - v) * (.04 + .96 * f)); }
  const P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < Z; i++) for (let j = 0; j < B; j++) { const k = (j + 1) % B; if (hose && !j && i >= SCHLITZ) continue; F.push([(i + 1) * B + j, (i + 1) * B + k, i * B + k, i * B + j]); karte.push([[(j) / B * 1.1, (i + 1) * .023], [(j + 1) / B * 1.1, (i + 1) * .023], [(j + 1) / B * 1.1, i * .023], [j / B * 1.1, i * .023]]); }
  F.forEach(q => q.reverse()); karte.forEach(q => q.reverse()); // Aussenseite nach aussen
  return { P, F, karte, G: P.map(p => schossgewichte(p, [['pelvis', 1]])) };
}
/** Stich aus Garn: 9 mm langes, 1,6 mm dickes Band quer über die Kante. */
const stich = (p, n, quer) => band([-.0045, 0, .0045].map((d, i) => ({ p: plus(plus(p, quer, d), n, i === 1 ? .0022 : .0008), n })), .0018, .5);
/** Fläche über ihrer Bildkarte: Ort, Normale und Kartenachsen an einer Stelle, örtlich linear angepasst. So entstehen Taschen mit geraden Kanten, unabhängig vom Netz darunter. */
export function kartenflaeche(k, N, weit = .009) {
  const Z = .012, zellen = new Map(), da = new Set(); k.F.forEach((q, f) => q.forEach((e, j) => { const [u, v] = k.karte[f][j], s = e + ',' + Math.round(u * 1e4); if (da.has(s)) return; da.add(s); const z = Math.floor(u / Z) + ',' + Math.floor(v / Z); (zellen.get(z) ?? zellen.set(z, []).get(z)).push([u, v, e]); }));
  return (u, v) => {
    const A = [0, 0, 0, 0, 0, 0], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], a = Math.floor(u / Z), b = Math.floor(v / Z); let m = [0, 0, 0], nah = null, zahl = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [x, y, e] of zellen.get((a + i) + ',' + (b + j)) ?? []) { const du = x - u, dv = y - v, d = du * du + dv * dv, w = Math.exp(-d / weit ** 2); if (w < 1e-3) continue; zahl++; [1, du, dv, du * du, du * dv, dv * dv].forEach((t, q) => { A[q] += w * t; }); [1, du, dv].forEach((t, q) => k.P[e].forEach((o, c) => { B[q][c] += w * t * o; })); m = plus(m, N[e], w); if (!nah || d < nah[0]) nah = [d, e]; }
    if (zahl < 4) return null; const [a00, a01, a02, a11, a12, a22] = A, c00 = a11 * a22 - a12 * a12, c01 = a02 * a12 - a01 * a22, c02 = a01 * a12 - a02 * a11, D = a00 * c00 + a01 * c01 + a02 * c02; if (Math.abs(D) < 1e-14) return null;
    const c11 = a00 * a22 - a02 * a02, c12 = a01 * a02 - a00 * a12, c22 = a00 * a11 - a01 * a01, x = [[c00, c01, c02], [c01, c11, c12], [c02, c12, c22]].map(r => [0, 1, 2].map(c => (r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]) / D)), n = eins(kreuz(x[1], x[2]));
    return { p: x[0], n: dot(n, m) < 0 ? n.map(v => -v) : n, um: eins(x[1]), auf: eins(x[2]), e: nah[1] };
  };
}
/** Aufgesetztes Stück: `ecke(s, t)` gibt die Kartenstelle, `dick(s, t)` den Abstand zum Stoff darunter. Rundum schliesst eine Kante. */
export function stueck(ort, ecke, dick, nu, nv) {
  const P = [], F = [], karte = [], uv = [], B = nu + 3; let gut = true;
  for (let j = -1; j <= nv + 1; j++) for (let i = -1; i <= nu + 1; i++) { const s = klemme(i / nu), t = klemme(j / nv), rand = i < 0 || j < 0 || i > nu || j > nv, [u, v] = ecke(s, t), o = ort(u, v); if (!o) { gut = false; P.push([0, 0, 0]); } else { let q = plus(o.p, o.n, rand ? -.001 : dick(s, t)); if (rand) q = plus(plus(q, o.um, i < 0 ? -.0008 : i > nu ? .0008 : 0), o.auf, j < 0 ? -.0008 : j > nv ? .0008 : 0); P.push(q); } uv.push([u + (i < 0 ? -.004 : i > nu ? .004 : 0), v + (j < 0 ? -.004 : j > nv ? .004 : 0)]); }
  if (!gut) { console.log('Aufsatz ohne Stoff darunter'); return { P: [], F: [], karte: [] }; }
  for (let j = 0; j + 1 < nv + 3; j++) for (let i = 0; i + 1 < B; i++) { const q = [j * B + i, j * B + i + 1, (j + 1) * B + i + 1, (j + 1) * B + i]; F.push(q); karte.push(q.map(e => uv[e])); }
  const o = ort(...ecke(.5, .5)), m = F[((nv + 2) >> 1) * (B - 1) + ((nu + 2) >> 1)], n = kreuz(sub(P[m[1]], P[m[0]]), sub(P[m[3]], P[m[0]])); if (dot(n, o.n) < 0) { F.forEach(q => q.reverse()); karte.forEach(q => q.reverse()); }
  return { P, F, karte };
}
/** Stiche rund um ein Stück, 13 mm auseinander, leicht unregelmässig. */
export function naht(ort, ecke, saat) {
  const aus = [], um = []; for (let i = 0; i <= 160; i++) { const w = i / 160 * 4, k = Math.floor(w) % 4, f = w - Math.floor(w); um.push(ecke(...[[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][k])); } let weg = 0, nr = 0;
  for (let i = 0; i < 160; i++) { const d = sub([...um[i + 1], 0], [...um[i], 0]), l = Math.hypot(d[0], d[1]); weg += l; if (weg < .016 || l < 1e-6) continue; weg = 0; nr++; const o = ort(...um[i]); if (!o) continue; const dreh = .5 * (krume([nr * .37, saat, 0], 1, 3) - .5), q = eins(plus(plus([0, 0, 0], o.um, d[1] / l + dreh * d[0] / l), o.auf, -d[0] / l + dreh * d[1] / l)); aus.push(stich(plus(o.p, o.n, .0035), o.n, q)); }
  return aus;
}
/** Alle Teile wie `magdkleid`: Netze mit `lage`, Hände, Rückweg in die Standhaltung. `riemen(p)` schiebt Punkte vor Jacke und Schultertuch. */
/** Köper der Hose (Lage 4): Farbe des Tuchs im Ton der bisherigen Hose, `mittel` ist deren Mittelwert. `kachel` rechnet Meter in die Kachel der Studie um. */
export async function gaengerkleid(ordner = 'assets/kleid/brachgaengerin', beinkleid = null) {
  const s = await ladeSkelett(), t = traeger(s.orte, GAENGERKOERPER), nr = s.nr, teile = new Map(), stand = s.haltung('Idle', .92), dreh = (m, p, w) => { const e = m.elements; return [0, 1, 2].map(k => e[k] * p[0] + e[4 + k] * p[1] + e[8 + k] * p[2] + e[12 + k] * w); };
  const hin = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr), p, 1)) }), her = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr).invert(), p, 1)) });
  const lege = (name, g, G, lage, farbe, art) => { const n = netz(g.P, g.F, g.karte, G, nr, farbe, { P: hin({ P: g.P, G }).P, zurueck: (v, i) => eins(dreh(mische(G[i], stand, nr).invert(), v, 0)) }), z = n.pos.length / 3; n.lage = Array.from({ length: z }, (_, i) => art ? art(n.uv.slice(2 * i, 2 * i + 2)) : lage); teile.set(name, n); };
  const gelenk = n => { const e = stand[nr.get(n)].elements; return dreh({ elements: e }, s.orte.get?.(n) ?? s.orte[n], 1); }, J = formeAermel(glatterRand(buegle(hin(lade(ordner, 'feldjacke')), .005), 8), gelenk), T = glatterRand(buegle(hin(lade(ordner, 'schultertuch')), .005), 6), NJ = normalen(J.F, J.P), NT = normalen(T.F, T.P);
  const falte = faltenton(J, her(J).P);
  lege('Feldjacke', her(saum(J, .0032, .016)), saum(J, .0032, .016).G, 0, p => process.env.ABRIEB ? fTuch(p) : falte(p, fTuch(p))); const tuch = saum(T, .0026, .01); const tuchfalte = faltenton(T, her(T).P); lege('Schultertuch', her({ ...tuch, karte: tuch.karte.map(q => q.map(([u, v]) => [u + TUCHPLATZ, v])) }), tuch.G, 0, p => process.env.ABRIEB ? fLoden(p) : tuchfalte(p, fLoden(p))); // Eigener Platz auf der Abriebkarte, ganze Kacheln daneben: Das Gewebe bleibt gleich.
  const ort = kartenflaeche(J, NJ);
  /** Abstand eines Punkts zur äussersten der Lagen, mit Normale und Gewichten. */
  const lageZu = (lagen, p) => { let b = null; for (const l of lagen) { let g; try { g = l.nah(p, 4); } catch { continue; } if (g[0][0] > .06) continue; // `raster` wirft, wenn weit und breit kein Stoff liegt.
    let s = 0, d = 0, n = [0, 0, 0]; for (const [e, i] of g) { const w = 1 / (e + .003); s += w; d += w * dot(sub(p, l.P[i]), l.N[i]); n = plus(n, l.N[i], w); } if (!b || d / s < b.d) b = { d: d / s, n: eins(n), g: gewichte(g, l.G) }; } return b; };
  const Js = { P: J.P, G: J.G, N: NJ, nah: raster(J.P) };
  const auf = (name, g, lage, farbe) => { const nah = raster(J.P), G = g.G ?? g.P.map(p => gewichte(nah(p, 4), J.G)); lege(name, her({ ...g, G }), G, lage, farbe); };
  // Aufgesetzte Taschen: Beutel mit Kellerfalte, darüber die Klappe mit Knopf. Karte: Meter um den Rumpf, Höhe.
  const knoepfe = [], stiche = [];
  for (const v of [1]) { // Links hängt die Umhängetasche davor.
    const x0 = v < 0 ? -.232 : .098, breit = .134, rund = (s, t) => (2 * s - 1) * (1 - .1 * stufe(.16, 0, t)) / 2 + .5;
    const beutel = stueck(ort, (s, t) => [x0 + breit * rund(s, t), .948 + .128 * t + .004 * (2 * s - 1) ** 2 * stufe(.2, 0, t)], (s, t) => .003 + .011 * Math.min(1, 2.6 * Math.sin(Math.PI * s)) * stufe(0, .14, t) * stufe(1.15, .7, t) - .003 * Math.exp(-(((s - .5) / .05) ** 2)), 12, 8);
    const klappe = stueck(ort, (s, t) => [x0 - .005 + (breit + .01) * s, 1.046 + .055 * t - .007 * (1 - Math.abs(2 * s - 1)) * (1 - t)], (s, t) => .0045 + .0105 * stufe(1, .35, t) * Math.min(1, 3 * Math.sin(Math.PI * s) + .35), 12, 5);
    auf('Tasche' + v, beutel, 0, p => fTuch(p).map(c => c * .94)); auf('Klappe' + v, klappe, 0, p => fTuch(p).map(c => c * 1.1)); const o = ort(x0 + breit / 2, 1.057); if (o) knoepfe.push(knopf(plus(o.p, o.n, .0155), o.n));
  }
  // Knopfleiste an der linken Kante.
  for (const y of [1.33, 1.245, 1.16, 1.075, .99]) { let b = null; J.P.forEach((p, i) => { if (Math.abs(p[1] - y) < .012 && p[2] < 0 && p[0] < 0 && p[0] > -.14 && (!b || p[0] > b[0])) b = [p[0], i]; }); if (!b) continue; const nah = raster(J.P)(plus(J.P[b[1]], [-.02, 0, 0]), 4), p = nah.reduce((a, e) => plus(a, J.P[e[1]], .25), [0, 0, 0]), n = eins(nah.reduce((a, e) => plus(a, NJ[e[1]]), [0, 0, 0])); knoepfe.push(knopf(plus(p, n, .0012), n)); }
  { // Kappnähte: 9 mm breit, 1,3 mm hoch, an Knopfleiste, Rückenmitte, Saum und Ärmelbund. Dazu Riegel mit Knopf an den Ärmeln.
    const rund = (u, v) => ort(u, v) ?? ort(u > 0 ? u - 2 * Math.PI * .17 : u + 2 * Math.PI * .17, v), vorn = v => { const L = []; raender(J.F).flat().forEach(i => { const p = J.P[i]; if (p[2] < 0 && Math.sign(p[0]) === v && Math.abs(p[0]) < .16) L.push([p[1], Math.atan2(p[0], -(p[2] - .02)) * .17]); }); return y => { let s = 0, u = 0; for (const [h, w] of L) { const g = Math.exp(-(((h - y) / .012) ** 2)); s += g; u += g * w; } return u / s; }; }, naehte = [], linie = (q, a, b, n, hoch = true, dick = .0016) => naehte.push(stueck(rund, (s, t) => { const w = a + (b - a) * (hoch ? t : s), c = q(w); return hoch ? [c + (s - .5) * .009, w] : [w, c + (t - .5) * .009]; }, () => dick, hoch ? 1 : n, hoch ? n : 1));
    for (const v of [-1, 1]) { const u = vorn(v); linie(y => u(y) + v * .034, .94, 1.33, 20); }
    linie(() => Math.PI * .17, .94, 1.3, 18); const saumlinie = [vorn(-1)(.94), vorn(1)(.94)]; linie(() => .936, saumlinie[1] + .012, Math.PI * .17 - .012, 16, false, .0052); linie(() => .936, -Math.PI * .17 + .012, saumlinie[0] - .012, 16, false, .0052);
    for (const v of [1, 3]) { linie(() => .604, v - .172, v + .172, 14, false); const u0 = v === 3 ? v + .1 : v + .1; naehte.push(stueck(ort, (s, t) => [u0 - .034 + .062 * s, .57 + .024 * t + (t - .5) * .012 * stufe(.75, 1, s) * -1], () => .0042, 5, 2)); const o = ort(u0 + .014, .582); if (o) knoepfe.push(knopf(plus(o.p, o.n, .0052), o.n)); }
    auf('Naehte', verbinde(naehte.filter(g => g.F.length)), 0, p => fTuch(p).map(c => c * .82)); }
  // Flicken: rechter Ellenbogen aussen, Rücken rechts unten, mit der Tasche dort links.
  [[3.138, .385, .044, .058, .5, 3], [.41, .995, .046, .042, .12, 7]].forEach(([u0, v0, b, h, rundung, saat], i) => {
    const ecke = (s, t) => { const x = 2 * s - 1, y = 2 * t - 1, w = 1.6 * (krume([x * 1.3, y * 1.3, saat], 1, 5) - .5), f = 1 - rundung * .5 * x * x * y * y; return [u0 + b * f * x * (1 + .12 * w), v0 + h * f * y * (1 - .1 * w)]; };
    const f = stueck(ort, ecke, () => .0028, 9, 9), weg = i ? 1.05 : -1.05; f.karte = f.karte.map(q => q.map(([u, v]) => [u + weg, v])); // D1825: Sieben Gewebekacheln weiter liegt kein Platz der Abriebkarte. Sonst erbte der Flicken die Scheuerspur des Ellenbogens darunter.
    auf('Flicken' + i, f, 0, matt(GRAU, saat)); stiche.push(...naht(ort, ecke, saat)); });
  auf('Knoepfe', verbinde(knoepfe), LEDER, () => HORN);
  if (stiche.length) auf('Stiche', verbinde(stiche), 3, () => GARN);
  const K = stielmulde(innenZurueck(buegle(hin(lade(ordner, 'kapuze')), .004))), sackfalte = faltenton(K, her(K).P); lege('Kapuzensack', her(K), K.G, 0, p => process.env.ABRIEB ? fKapuze(p) : sackfalte(p, fKapuze(p))); // Fällt seit D923 selbst als Stoff.
  { // Kappnaht über die Mitte der Kapuze, aussen am Rücken (Karte: siehe `kapuze` in `gaengerschnitt.mjs`).
    const g = stueck(kartenflaeche(K, normalen(K.F, K.P)), (s, t) => [4.155 + .011 * (s - .5), .008 + .172 * t], s => .0018 + .0008 * Math.sin(Math.PI * s), 3, 30); if (g.F.length) { const nah = raster(K.P), G = g.P.map(p => gewichte(nah(p, 4), K.G)); lege('Kapuzennaht', her({ ...g, G }), G, 0, p => fKapuze(p).map(c => c * 1.35)); } }
  // Pullover: Vorderseite im offenen Ausschnitt, mit rundem Halsbund.
  const F = t.F.filter(q => { const m = [0, 1, 2].map(k => q.reduce((x, i) => x + t.P[i][k], 0) / 4); return m[1] > .9 && m[1] < 1.43 && Math.abs(m[0]) < .13 && m[2] < .02; }), v = verdichte(F, t.P), pull = glatterRand({ P: v.P.map((p, i) => plus(p, t.N[v.von[i]], .007)), F: v.F, G: v.von.map(i => t.G[i]), karte: v.F.map(q => q.map(i => [v.P[i][0], v.P[i][1]])) }, 10), ps = saum(pull, .003, .008);
  const drunter = (g, abstand, wo) => { const steh = hin(g); return her({ ...steh, P: steh.P.map(p => { const w = wo(p); if (!w) return p; const e = lageZu([Js], p); return e && e.d > -abstand ? plus(p, e.n, -w * (e.d + abstand)) : p; }) }); };
  const pu = drunter(ps, .005, () => 1); lege('Pullover', pu, pu.G, 1, matt(WOLLE, 6));
  teile.forEach(kuerze);
  const B = verbinde([-1, 1].map(v => buendchen(t, v))); lege('Buendchen', B, gewichteVon(B.P, t), 2, matt(WOLLE.map(v => v * 1.35), 8));
  const beintuch = beinkleid && JSON.parse(gunzipSync(readFileSync(beinkleid.datei))), Hb = drunter(schoss(t, beintuch?.P.filter((p, i) => p[1] > .74 && p[1] < .98)), .009, p => stufe(SAUMHOEHE - .03, SAUMHOEHE, p[1]));
  // D1818: Mit eigenen Gewichten schob das hintere Bein den Hemdschoss durch die Jacke. Er folgt jetzt der Jacke, unter der er liegt, und unter ihrem Saum den Beinen.
  // D1825: Mit den neuen Gewichten wird es aus derselben Standhaltung zurückgelegt. Vorher rutschte es dabei 1 cm vor die Jacke und warf Schatten auf sie, ohne selbst zu sehen zu sein.
  if (beinkleid) { const aussen = her(J).P, nah = raster(aussen), steh = hin(Hb); Hb.G = Hb.P.map((p, i) => { const w = stufe(SAUMHOEHE - .04, SAUMHOEHE, p[1]), m = new Map(Hb.G[i].map(([b, v]) => [b, v * (1 - w)])); for (const [b, v] of gewichte(nah(p, 8), J.G)) m.set(b, (m.get(b) ?? 0) + v * w); const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), n = l.reduce((a, b) => a + b[1], 0); return l.map(([b, v]) => [b, v / n]); }); Hb.P = her({ ...steh, G: Hb.G }).P; }
  const hs = saum(Hb, beinkleid ? .0036 : .0016, beinkleid ? .003 : .006); lege('Hemdschoss', hs, hs.G, 3, p => mischeFarbe(matt(HEMD, 4)(p), ERDE, .4 * stufe(.95, .86, p[1])));
  // D1818: Beim Gehen und beim Hieb stach der Hemdschoss hinten durch die Jacke. Über ihrem Saum liegt er in der Tiefe 6 cm dahinter (`lagenstoff.ts`), wie der Bund der Magd.
  if (beinkleid) { const n = teile.get('Hemdschoss'); n.lage = n.lage.map((l, i) => l + .3 * stufe(SAUMHOEHE - .004, SAUMHOEHE + .012, n.pos[3 * i + 1]) * stufe(.42, .6, Math.abs(Math.atan2(n.pos[3 * i], .02 - n.pos[3 * i + 2])))); } // Nicht in der offenen Front: Dort läge er hinter dem Pullover.
  if (beinkleid) { // D1818: Hose aus dem Schnittmuster, gefallen in `schneiderei/hose.py`, zurückgelegt von `schneiderei/gaengerhose.mjs`.
    const h = beintuch, steh = hin(h), ton = faltenton(steh, h.P), grund = matt(beinkleid.mittel, 12), karte = h.karte.map(q => q.map(e => e.map(v => v / beinkleid.kachel * .3)));
    for (const [name, wahl, f] of [['Hose', 0, 1], ['Hosenbesatz', 1, .9]]) { const F = h.F.map((q, i) => [q, i]).filter(([, i]) => h.teil[i] === wahl), v = verdichte(F.map(e => e[0]), h.P); lege(name, { P: v.P, F: v.F, karte: F.map(e => karte[e[1]]) }, v.von.map(i => h.G[i]), KOEPER, p => ton(p, grund(p).map(c => c * f))); } }
  // ---- Umhängetasche: Riemen von der rechten Schulter zur linken Hüfte, straff über Schultertuch, Jacke und Pullover. Gerechnet in der Standhaltung.
  const sitz = (() => { // Platz der Tasche in der Bindepose: links vorn an der Hüfte, dort schlägt der Arm nicht an.
    const Jb = her(J), w = -.86, y = .97, r = spannweite(Jb.P.filter(p => Math.abs(p[0]) < .3 && p[1] < 1.2)), n = [Math.sin(w), 0, -Math.cos(w)], weit = Math.max(...[-.05, -.02, .02, .05, .08].map(d => r(y + d, w))), p = [n[0] * weit, y, .02 + n[2] * weit], nah = raster(Jb.P)([p[0], 1.02, p[2]], 12); const h = -.62; return { p, n: [Math.sin(h), 0, -Math.cos(h)], quer: [Math.cos(h), 0, Math.sin(h)], g: gewichte(nah, Jb.G) }; })(); // Sie hängt frei und schaut weiter nach vorn als die Hüfte dahinter.
  { const Ps = hin(pu), Ns = normalen(Ps.F, Ps.P), Q = [[J.P, NJ], [T.P, NT], [Ps.P, Ns]], ecke = v => dreh(mische(sitz.g, stand, nr), plus(plus(plus(sitz.p, sitz.quer, v * .052), sitz.n, .004), [0, 1, 0], .048), 1), S = [.098, 1.478, .018];
    const bahn = (seite, ziel) => { // Seite −1 vorn, +1 hinten: gerade im Aufriss, in der Tiefe die straffe Hülle über allem, was darunter liegt.
      const Z = 32, L = []; for (let i = 0; i <= Z; i++) { const f = i / Z, x = S[0] + (ziel[0] - S[0]) * f, y = S[1] + (ziel[1] - S[1]) * f; let z = null, n = [0, 0, 0]; for (const [P, N] of Q) P.forEach((p, j) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d > .017 || N[j][2] * seite < -.2) return; if (z === null || p[2] * seite > z) z = p[2] * seite; n = plus(n, N[j], 1 - d / .02); }); L.push({ x, y, z, n: eins(n) }); }
      L[0].z ??= S[2] * seite; L[Z].z = ziel[2] * seite; for (let i = 1; i < Z; i++) L[i].z ??= -9; for (let r = 0; r < 900; r++) for (let i = 1; i < Z; i++) L[i].z = Math.max(L[i].z, (L[i - 1].z + L[i + 1].z) / 2);
      for (let r = 0; r < 14; r++) for (let i = 1; i < Z; i++) L[i].n = eins([0, 1, 2].map(k => L[i - 1].n[k] + 2 * L[i].n[k] + L[i + 1].n[k])); for (let r = 0; r < 3; r++) for (let i = 1; i < Z; i++) L[i].z = Math.max(L[i].z, .25 * L[i - 1].z + .5 * L[i].z + .25 * L[i + 1].z);
      return L.map(({ x, y, z, n }) => ({ p: plus([x, y, z * seite], n, .0045), n })); };
    const vorn = bahn(-1, ecke(1)), hinten = bahn(1, ecke(-1)), schnallen = [];
    for (const [L, i] of [[vorn, 8], [vorn, 20], [hinten, 17]]) { const { p, n } = L[i], laengs = eins(sub(L[i + 1].p, L[i - 1].p)), quer = eins(kreuz(laengs, n)), stab = (a, b) => schnallen.push(richteAus(band([a, b].map(([x, y]) => ({ p: plus(plus(plus(p, quer, x), laengs, y), n, .0042), n })), .0042), plus(p, n, .002))); stab([-.023, -.014], [.023, -.014]); stab([-.023, .014], [.023, .014]); stab([-.021, -.016], [-.021, .016]); stab([.021, -.016], [.021, .016]); stab([-.02, 0], [.02, 0]); }
    const nah = raster([...J.P, ...T.P]), GG = [...J.G, ...T.G], riemen = verbinde([band(vorn, .034), band(hinten, .034, .2)]), leg = (name, g, lage, farbe) => { const G = g.P.map(p => gewichte(nah(p, 6), GG)); lege(name, her({ ...g, G }), G, lage, farbe); };
    leg('Riemen', riemen, 3 /* gewebtes Gurtband */, p => RIEMEN.map(v => v * (.8 + .4 * krume(p, .03, 4)))); leg('Schnallen', verbinde(schnallen), MESSING, () => MESSINGTON); }
  const posiere = n => { const aus = { pos: [], nor: [], idx: n.idx }; for (let i = 0; i < n.pos.length / 3; i++) { const m = new Array(16).fill(0); for (let k = 0; k < 4; k++) { const w = n.gew[4 * i + k]; if (w) stand[n.gel[4 * i + k]].elements.forEach((v, e) => { m[e] += v * w; }); } const f = { elements: m }; aus.pos.push(...dreh(f, n.pos.slice(3 * i, 3 * i + 3), 1)); aus.nor.push(...eins(dreh(f, n.nor.slice(3 * i, 3 * i + 3), 0))); } return aus; };
  const hemd = { /* vor dem Säumen: nur die Aussenseite, sonst heben sich die Normalen auf */ P: Hb.P, G: Hb.G, N: normalen(Hb.F, Hb.P), nah: raster(Hb.P) };
  return { teile, haende: haende(t.koerper, s), orte: s.orte, posiere, sitz: { ...sitz, g: sitz.g.map(([k, w]) => [nr.get(k), w]) }, hemd: p => { const e = lageZu([hemd], p); return e && { ...e, g: e.g.map(([k, w]) => [nr.get(k), w]) }; } };
}

/** Zusammenhängende Teile eines Netzes, gleiche Orte zählen als verbunden. */
function inseln(n) {
  const z = n.pos.length / 3, v = Uint32Array.from({ length: z }, (_, i) => i), w = i => { while (v[i] !== i) i = v[i] = v[v[i]]; return i; }, ort = new Map(), aus = new Map();
  for (let i = 0; i < z; i++) { const s = n.pos.slice(3 * i, 3 * i + 3).map(x => Math.round(x * 1e4)).join(); if (ort.has(s)) v[w(i)] = w(ort.get(s)); else ort.set(s, i); }
  for (let i = 0; i < n.idx.length; i += 3) { v[w(n.idx[i])] = w(n.idx[i + 1]); v[w(n.idx[i + 1])] = w(n.idx[i + 2]); }
  for (let i = 0; i < n.idx.length; i += 3) { const r = w(n.idx[i]), a = aus.get(r) ?? aus.set(r, { idx: [], lo: [9, 9, 9], hi: [-9, -9, -9] }).get(r); for (let q = 0; q < 3; q++) { const e = n.idx[i + q]; a.idx.push(e); for (let c = 0; c < 3; c++) { a.lo[c] = Math.min(a.lo[c], n.pos[3 * e + c]); a.hi[c] = Math.max(a.hi[c], n.pos[3 * e + c]); } } }
  return [...aus.values()];
}
/** Von den Aufsätzen der Studie bleibt die Umhängetasche. Knopfleiste, Saum und Brusttaschen waren zerrissen, der Riemen zu starr. */
export function teileTasche(n) { return { ...n, idx: inseln(n).filter(a => (a.lo[0] + a.hi[0]) / 2 < -.09 && a.lo[0] > -.2 && a.hi[0] < -.05 && a.hi[1] < 1.07 && a.hi[2] < -.06).flatMap(a => a.idx) }; }
/** Hängt die Tasche der Studie an ihren Platz: gedreht wie die Hüfte dort, ein Drittel flacher, starr mit einem Satz Gewichte. */
export function haengeTasche(netze, sitz) {
  const P = netze.flatMap(n => Array.from({ length: n.pos.length / 3 }, (_, i) => n.pos.slice(3 * i, 3 * i + 3))), lo = [0, 1, 2].map(k => Math.min(...P.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...P.map(p => p[k]))), m = lo.map((v, k) => (v + hi[k]) / 2); let a = 0, b = 0, c = 0; for (const p of P) { const x = p[0] - m[0], z = p[2] - m[2]; a += x * x; b += x * z; c += z * z; }
  const w = .5 * Math.atan2(2 * b, a - c), quer = [Math.cos(w), 0, Math.sin(w)], raus = eins([quer[2], 0, -quer[0]]); if (raus[2] > 0) { raus[0] *= -1; raus[2] *= -1; } if (dot(quer, sitz.quer) < 0) quer.forEach((v, k) => { quer[k] = -v; });
  const T = P.map(p => dot(sub(p, m), raus)), tief = Math.min(...T), FLACH = .66, wandle = (v, ort) => { const q = dot(v, quer), r = dot(v, raus); return ort ? plus(plus([sitz.p[0], sitz.p[1] + v[1], sitz.p[2]], sitz.quer, q), sitz.n, (r - tief) * FLACH + .004) : eins(plus(plus([0, v[1], 0], sitz.quer, q), sitz.n, r / FLACH)); };
  const G = sitz.g, s = G.reduce((x, g) => x + g[1], 0); for (const n of netze) for (let i = 0; i < n.pos.length / 3; i++) { wandle(sub(n.pos.slice(3 * i, 3 * i + 3), m), true).forEach((v, k) => { n.pos[3 * i + k] = v; }); wandle(n.nor.slice(3 * i, 3 * i + 3), false).forEach((v, k) => { n.nor[3 * i + k] = v; }); for (let k = 0; k < 4; k++) { n.gel[4 * i + k] = G[k]?.[0] ?? 0; n.gew[4 * i + k] = (G[k]?.[1] ?? 0) / s; } }
}
/** Hosenbund unter das Hemd: Über dem Saum folgt die Hose dem Hemd und bleibt 9 mm dahinter, weiter oben fällt sie weg. */
export function hoseDrunter(n, hemd, ab = .79, voll = .875) {
  const idx = []; for (let t = 0; t < n.idx.length; t += 3) if ([0, 1, 2].some(k => n.pos[3 * n.idx[t + k] + 1] < .985)) idx.push(...n.idx.slice(t, t + 3)); n.idx = idx;
  for (let i = 0; i < n.pos.length / 3; i++) { const p = n.pos.slice(3 * i, 3 * i + 3), w = stufe(ab, voll, p[1]); if (!w) continue; const e = hemd(p); if (!e) continue; if (e.d > -.009) plus(p, e.n, -w * (e.d + .009)).forEach((v, k) => { n.pos[3 * i + k] = v; });
    const g = new Map(); for (let k = 0; k < 4; k++) g.set(n.gel[4 * i + k], (g.get(n.gel[4 * i + k]) ?? 0) + n.gew[4 * i + k] * (1 - w)); for (const [b, v] of e.g) g.set(b, (g.get(b) ?? 0) + v * w); const l = [...g].sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0); for (let k = 0; k < 4; k++) { n.gel[4 * i + k] = l[k]?.[0] ?? 0; n.gew[4 * i + k] = (l[k]?.[1] ?? 0) / s; } }
}
