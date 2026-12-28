/**
 * D920: Teile der Magd ohne Simulation: Gummistiefel, Hemdkragen, Schürzenbänder, Unterarme und Hände. Alle in der Bindepose, Meter, vorn −z.
 * Jedes Teil liefert `pos nor uv far gel gew idx` wie `heldfein.mjs`; `uv` in Metern Stoff, damit jede Kachel ihre wahre Grösse behält.
 */
import { MeshoptSimplifier } from 'meshoptimizer';
import { gewichte, raster, spannweite, TAILLE } from './kleidbau.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Catmull-Rom durch Stützwerte. */
const kurve = (S, t) => { const i = Math.min(S.length - 2, Math.floor(t)), f = t - i, g = k => S[klemme(k, 0, S.length - 1)], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); };

/**
 * Netz aus Ecken `P`, Vierecken `F` und Bildorten je Viereckecke. Gleiche Ecke mit gleichem Bildort bleibt eine Ecke.
 * `steh`: Orte in der Standhaltung und der Rückweg einer Normalen. Simulierter Stoff ist dort glatt, in der Bindepose zusammengeschoben.
 */
export function netz(P, F, karte, G, nr, farbe = () => [1, 1, 1], steh) {
  const Q = steh?.P ?? P; let N = P.map(() => [0, 0, 0]); for (const q of F) { const n = kreuz(sub(Q[q[2]], Q[q[0]]), sub(Q[q[3] ?? q[0]], Q[q[1]])); for (const i of q) for (let k = 0; k < 3; k++) N[i][k] += n[k]; }
  if (steh) N = N.map((n, i) => steh.zurueck(eins(n), i));
  const aus = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [], ...(steh ? { steh: [] } : {}) }, m = new Map(), ecke = (i, u) => { const s = i + ':' + u.map(v => v.toFixed(4)).join(); if (m.has(s)) return m.get(s); const j = aus.pos.length / 3; m.set(s, j); aus.pos.push(...P[i]); if (steh) aus.steh.push(...Q[i]); aus.nor.push(...eins(N[i])); aus.uv.push(...u); aus.far.push(...farbe(P[i], eins(N[i]), i)); for (let k = 0; k < 4; k++) { aus.gel.push(G[i][k] ? nr.get(G[i][k][0]) : 0); aus.gew.push(G[i][k]?.[1] ?? 0); } return j; };
  F.forEach((q, f) => { const e = q.map((i, j) => ecke(i, karte[f][j])); aus.idx.push(e[0], e[1], e[2]); if (q.length > 3) aus.idx.push(e[0], e[2], e[3]); }); return aus;
}
/** Wie im Figurenbau. MeshoptSimplifier.ready vor dem Aufruf abwarten.
 * n.fest schützt ausgewählte Ecken wie den vorderen Hemdkragen. */
export function verringere(n, dreiecke) {
  if (n.idx.length / 3 <= dreiecke) return n;
  const z = n.pos.length / 3, b = 11, merk = new Float32Array(z * b);
  // Der Lidschluss zählt als Merkmal mit (in cm), sonst reisst das geschlossene Lid an ausgedünnten Stellen auf.
  for (let i = 0; i < z; i++) merk.set([...n.nor.slice(3 * i, 3 * i + 3), ...n.uv.slice(2 * i, 2 * i + 2), ...n.far.slice(3 * i, 3 * i + 3),
    ...(n.lid ? n.lid.slice(3 * i, 3 * i + 3).map(v => v * 100) : [0, 0, 0])], b * i);
  const [idx, fehler] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(n.idx), Float32Array.from(n.steh ?? n.pos), 3,
    merk, b, [.35, .35, .35, .6, .6, .25, .25, .25, .5, .5, .5], n.fest ?? null, dreiecke * 3, .05, []);
  return { ...n, idx: [...idx], fehler };
}

/** Gitter aus Ringen gleicher Länge. `zu` schliesst jeden Ring. */
function ringe(R, zu, uv) {
  const b = R[0].length, P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < (zu ? b : b - 1); j++) { const k = (j + 1) % b; F.push([i * b + j, i * b + k, (i + 1) * b + k, (i + 1) * b + j]); karte.push([uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)]); }
  return { P, F, karte };
}
const wende = g => { g.F.forEach(q => q.reverse()); g.karte.forEach(q => q.reverse()); return g; };
export const verbinde = L => { const a = { P: [], F: [], karte: [] }; for (const g of L) { const ab = a.P.length; a.P.push(...g.P); a.F.push(...g.F.map(q => q.map(i => i + ab))); a.karte.push(...g.karte); } return a; };

// ---- Gummistiefel. Je Stütze: Vorderkante (z, y), Hinterkante bzw. Sohle (z, y), halbe Breite. Der Schaft endet unter dem Knie, die Kappe lässt den Zehen Luft.
const LEISTEN = [
  [.0, .4, .155, .397, .072], [.004, .335, .158, .33, .071], [.013, .25, .153, .245, .0645], [.017, .175, .142, .165, .056], [.004, .135, .139, .1, .051], [-.022, .115, .138, .045, .048], [-.055, .101, .124, .008, .046],
  [-.09, .087, .06, .001, .0465], [-.12, .074, -.02, .001, .0505], [-.144, .061, -.085, .001, .0515], [-.16, .05, -.125, .001, .0485], [-.17, .038, -.15, .003, .042], [-.1755, .024, -.168, .008, .027], [-.1785, .019, -.176, .012, .011],
];
export function stiefel(seite) {
  const x0 = .111 * seite, NR = 46, B = 30, R = [], lauf = []; let l = 0;
  for (let i = 0; i <= NR; i++) {
    const t = i / NR * (LEISTEN.length - 1), [vz, vy, hz, hy, w] = kurve(LEISTEN, t), m = [(vz + hz) / 2, (vy + hy) / 2], a = [(vz - hz) / 2, (vy - hy) / 2], ring = [], x1 = x0 + .01 * seite * stufe(3.4, 0, t); // Die Wade steht weiter aussen als der Knöchel.
    // Gummi knickt im Rist und an der Ferse, dort liegen flache Querfalten.
    const knick = stufe(1.6, 2.6, t) * stufe(5.6, 4.2, t);
    for (let j = 0; j < B; j++) {
      const p = j / B * 2 * Math.PI, c = Math.cos(p), s = Math.sin(p), sohle = stufe(6, 7.5, t), eckig = sohle * (c < 0 ? .5 : 0), C = Math.sign(c) * Math.abs(c) ** (1 - eckig * .7), S = Math.sign(s) * Math.abs(s) ** (1 - eckig * .55);
      const f = knick * (.0032 * Math.sin(t * 9.5 + 1.3 * s) + .0018 * Math.sin(t * 17 + 2 * c)), r = 1 + f / .055, innen = t > 7 ? .004 * (1 - Math.abs(c)) * seite : 0;
      ring.push([x1 + (S * w * r + innen), Math.max(.013, m[1] + a[1] * C * r), m[0] + a[0] * C * r]);
    }
    if (i) l += laenge(sub(ring[0], R.at(-1)[0])); lauf.push(l); R.push(ring);
  }
  const uv = (i, j) => [j / B * .34 + (seite > 0 ? .5 : 0), lauf[i]];
  // Umgeschlagener Rand oben, 5 mm dick, innen 6 cm tief: Man sieht in den Schaft hinein.
  const rand = [[.004, .0005], [.0045, .006], [.001, .0095], [-.004, .0075], [-.005, 0], [-.006, -.03], [-.007, -.06]].map(([r, h]) => R[0].map(p => { const d = [p[0] - x0 - .01 * seite, p[2] - .077], n = Math.hypot(...d); return [p[0] + d[0] / n * r, p[1] + h, p[2] + d[1] / n * r]; }));
  const schaft = ringe(R, true, uv); { const z = R.at(-1), ab = schaft.P.length, l = lauf.at(-1), u = seite > 0 ? .5 : 0; schaft.P.push([0, 1, 2].map(k => z.reduce((s, p) => s + p[k], 0) / B)); for (let j = 0; j < B; j++) { schaft.F.push([ab - B + j, ab - B + (j + 1) % B, ab]); schaft.karte.push([[j / B * .34 + u, l], [(j + 1) / B * .34 + u, l], [(j + .5) / B * .34 + u, l + .01]]); } } // Die Spitze ist geschlossen.
  const kragen = wende(ringe([R[0], ...rand], true, (i, j) => [j / B * .34 + (seite > 0 ? .5 : 0), .9 + i * .012]));
  // Sohle: 13 mm Platte, 4 mm breiter als das Oberteil, mit Absatz.
  const umriss = []; for (let j = 0; j < 40; j++) { const p = j / 40 * 2 * Math.PI, z = -.025 - .156 * Math.cos(p), t = klemme((z + .181) / .312), w = .0545 * Math.sin(p) * (1 - .24 * stufe(.3, .62, t) + .06 * stufe(.62, .85, t)); umriss.push([x0 + w * (1 + .1 * stufe(.45, .1, t)) + .005 * seite * stufe(.6, .1, t), z]); }
  const lagen = [[.985, .02], [1.03, .017], [1.03, .002], [.98, 0]].map(([g, y]) => umriss.map(([x, z]) => [x0 + (x - x0) * g, z > .035 ? y : Math.max(y, y < .01 && z > -.02 ? .004 : y), -.025 + (z + .025) * (1 + (g - 1) * .35)]));
  const platte = ringe(lagen, true, (i, j) => [j / 40 * .7 + 1.1, .6 + i * .014]); { const ab = platte.P.length; platte.P.push([x0, .002, -.025]); for (let j = 0; j < 40; j++) { platte.F.push([3 * 40 + j, 3 * 40 + (j + 1) % 40, ab]); platte.karte.push([[1.1, .7], [1.11, .7], [1.1, .71]]); } }
  const g = verbinde([schaft, kragen, platte]); return seite < 0 ? g : g;
}
export const richteAus = (g, innen) => { // Aussenseite einheitlich: Das Volumen über alle Flächen eines Teils muss positiv sein.
  let v = 0; for (const q of g.F) { const [a, b, c, d] = q.map(i => sub(g.P[i], innen)); v += dot(a, kreuz(b, c)); if (d) v += dot(a, kreuz(c, d)); } return v < 0 ? wende(g) : g;
};

// ---- Bänder auf dem Stoff
/** Zieht eine Linie auf die Oberfläche `P`/`N` und glättet sie. */
function anlegen(linie, nah, P, N, hoehe) { let L = linie; for (let r = 0; r < 7; r++) { L = L.map((p, i) => i && i < L.length - 1 ? p.map((v, k) => .5 * v + .25 * (L[i - 1][k] + L[i + 1][k])) : p); L = L.map(p => { const g = nah(p, 5), m = [0, 0, 0], n = [0, 0, 0]; let s = 0; for (const [d, i] of g) { const w = 1 / (d + .004); s += w; for (let k = 0; k < 3; k++) { m[k] += w * P[i][k]; n[k] += w * N[i][k]; } } const e = eins(n), h = dot(sub(p, m.map(v => v / s)), e); return p.map((v, k) => v + e[k] * (hoehe - h)); }); } return L.map(p => { const g = nah(p, 5), n = [0, 0, 0]; for (const [, i] of g) for (let k = 0; k < 3; k++) n[k] += N[i][k]; return { p, n: eins(n) }; }); }
/** Flaches Band mit gerundeten Kanten: fünf Punkte quer, 2,5 mm dick. */
export function band(L, breite, v0 = 0) {
  let l = 0; const lauf = []; const R = L.map(({ p, n }, i) => { const a = L[Math.max(0, i - 1)].p, b = L[Math.min(L.length - 1, i + 1)].p, t = eins(sub(b, a)), q = eins(kreuz(t, n)); if (i) l += laenge(sub(p, L[i - 1].p)); lauf.push(l); return [[-.5, -.0025], [-.5, .0004], [-.25, .0012], [0, .0014], [.25, .0012], [.5, .0004], [.5, -.0025]].map(([w, h]) => p.map((v, k) => v + q[k] * w * breite + n[k] * h)); });
  return ringe(R, false, (i, j) => [v0 + j / 6 * breite, lauf[i]]);
}
/** Zwei Träger vom Latz über die Schultern, am Rücken gekreuzt, und das Bindeband mit Schleife. `stoff` = Jacke samt Schürze in der Bindepose. */
export function baender(jacke, schuerze, ecken) {
  const nah = raster(jacke.P), alle = [...jacke.P, ...schuerze.P], NA = [...jacke.N, ...schuerze.N], nahAlle = raster(alle), aus = [];
  for (const s of [-1, 1]) {
    const e = ecken[s < 0 ? 0 : 1], wege = [[e[0] * .87, e[1] - .03, e[2]], [e[0] * .87, e[1] + .02, e[2] + .004], [s * .098, 1.41, -.085], [s * .088, 1.465, -.03], [s * .083, 1.482, .035], [s * .078, 1.455, .095], [s * .05, 1.37, .125], [0, 1.27, .125], [-s * .05, 1.17, .115], [-s * .085, TAILLE + .005, .1]];
    const roh = Array.from({ length: 70 }, (_, i) => kurve(wege, i / 69 * (wege.length - 1))); const weg = anlegen(roh, nah, jacke.P, jacke.N, s > 0 ? .004 : .0055); aus.push(band(weg.map(({ p, n }) => { const t = p[2] < 0 ? .0035 * stufe(e[1] + .02, e[1] - .002, p[1]) : 0; return { p: p.map((v, k) => v - n[k] * t), n }; }), .03, s > 0 ? .1 : 0)); // Vorn hinter den Latz genäht.
  }
  const spann = spannweite(alle.filter(p => Math.abs(p[1] - TAILLE) < .03 && Math.abs(p[0]) < .26)), rund = Array.from({ length: 97 }, (_, i) => { const w = -Math.PI + i / 96 * 2 * Math.PI, r = spann(TAILLE, w) + .003; return { p: [Math.sin(w) * r, TAILLE + .001 * Math.sin(3 * w), .02 - Math.cos(w) * r], n: [Math.sin(w), 0, -Math.cos(w)] }; });
  aus.push(band(rund, .034, .2)); const hinten = rund[0].p;
  // Schleife: Knoten, zwei Schlaufen, zwei Enden. Das Band ist 34 mm breit und hängt am Knoten.
  const schlaufe = s => Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2, d = .5 - .5 * Math.cos(a), h = Math.sin(a); return { p: [hinten[0] + s * (.006 + .062 * d), TAILLE - .004 - .034 * d ** 1.4 + .012 * h * d, hinten[2] + .008 + .009 * h + .004 * d], n: eins([s * .3 * h, h > 0 ? .35 : -.35, h || .2]) }; });
  const ende = (s, l) => Array.from({ length: 16 }, (_, i) => { const t = i / 15, y = TAILLE - .01 - l * t, q = nahAlle([hinten[0] + s * (.012 + .05 * t), y, hinten[2]], 1)[0][1]; return { p: [hinten[0] + s * (.01 + .04 * t + .006 * Math.sin(5 * t)), y, Math.max(alle[q][2], hinten[2] - .02 * t) + .006 + .003 * Math.sin(7 * t + s)], n: eins([.15 * Math.sin(6 * t), .1, 1]) }; });
  aus.push(band(schlaufe(-1), .026, .3), band(schlaufe(1), .026, .3), band(ende(-1, .21), .026, .3), band(ende(1, .17), .026, .3));
  aus.push(band(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2; return { p: [hinten[0] + .002, TAILLE - .002 + .015 * Math.sin(a), hinten[2] + .008 + .01 * Math.cos(a)], n: [0, Math.sin(a), Math.cos(a)] }; }), .022, .3));
  return verbinde(aus);
}

// ---- Hemdkragen: Steg und umgelegtes Blatt um den Hals, vorn offen mit zwei Spitzen, dazu die Hemdbrust im Ausschnitt.
/** Lauf des Kragens an der Stelle `b` (0 Nacken, 1 vordere Mitte): Fuss, Steghöhe, Halbmesser und Winkel zur Mitte. Vorn läuft der Bruch als V bis fast zur Mitte hinunter (Vorlage
 * `g150-magd-vorn-01.jpg`). Er endete als senkrechte Stufe über einem waagrechten Stück Haut. */
const KRAGENMITTE = .034, OFFEN = .4, SPITZE = .27;
const kragenlauf = b => { const vorn = stufe(.62, 1, b), v = stufe(.66, 1, b); return { vorn, v, y0: 1.508 - .018 * stufe(.1, .55, b) - .036 * stufe(.5, 1, b) - .011 * v, h: .033 - .028 * v, r: .0605 + .003 * vorn }; };
/** `eng` 0–1: Der Bruch bleibt am Hals, nur das Blatt legt sich auf die Schulter. Ohne das schob der breite Schulteransatz der Männer den ganzen Kragen 3 cm vom Hals (D929). */
/** `ende` (Bogenmass ab der Mitte): Dort trifft der Kragen auf die Kante eines offenen Hemds, und vorn folgt er dem Hemdrand, wie er genäht wird (D935). Vorher schloss er sich beim Burschen über dem Ausschnitt und endete 2 cm unter dem Rand. */
export function hemdkragen(unten, brust, { eng = 0, ende = 0, schmal = 1 } = {}) {
  const M = KRAGENMITTE, W = 88, R = [];
  /** Oberster Punkt des Hemds beim Winkel `a`, über ±0,07 gewichtet. */
  const rand = a => { let o = -1; const L = brust.P.filter(p => Math.hypot(p[0], p[2] - M) < .105 && p[1] > 1.36 && Math.abs(Math.atan2(p[0], M - p[2]) - a) < .07); for (const p of L) o = Math.max(o, p[1]); const N = L.filter(p => p[1] > o - .006); return N.length ? [0, 1, 2].map(k => N.reduce((s, p) => s + p[k], 0) / N.length) : null; };
  for (let i = 0; i <= W; i++) {
    const u = i / W * 2 - 1, b = Math.abs(u), w = Math.PI + u * (Math.PI - OFFEN), a0 = w > Math.PI ? w - 2 * Math.PI : w, { vorn, v, y0, h, r } = kragenlauf(b), a = a0 + Math.sign(a0) * (ende ? ende - OFFEN : -SPITZE) * v, amRand = ende ? stufe(1.45, .75, Math.abs(a)) : 0, r0 = r + .004 * Math.sin(a) ** 2 + .0012 * Math.sin(9 * u);
    // Profil quer: Steg innen hoch, Bruch, Blatt aussen herunter; zum vorderen Ende hin immer länger, dort sitzt die Spitze.
    const blatt = schmal * (.04 + (ende ? .014 : .02) * Math.max(0, 2 * b - 1) ** 2), aus = schmal * (.02 + .006 * (1 - vorn)), P = [[0, -.008 * (1 - v)], [.0005, h * .4], [.0015, h * .9], [.004, h * 1.04], [.008, h * 1.02], [.012, h * .84], [.018 * Math.min(1, 1.3 * schmal), h - blatt * .5], [aus, h - blatt], [aus - .001, h - blatt - .002], [.014, h - blatt * .5]];
    const o = amRand ? rand(a) : null, weg = o ? [o[0] - Math.sin(a) * r0, o[1] - y0, o[2] - M + Math.cos(a) * r0].map(v => v * amRand) : [0, 0, 0];
    R.push(P.map(([d, y], j) => { const zug = j > 5 ? (ende ? .22 : .62) * stufe(.55, 1, b) * (j === 6 || j === 9 ? .5 : 1) : 0, q = a + Math.sign(a) * zug; d += amRand * .5 * Math.max(0, .004 - y); // Die Spitzen fallen nach aussen auf die Schultern.
      return [Math.sin(q) * (r0 + d) + weg[0], y0 + y + weg[1], M - Math.cos(q) * (r0 + d) + weg[2]]; }));
  }
  const g = wende(ringe(R, false, (i, j) => [i / W * .44, j * .011])); // Das Blatt liegt auf Hemd und Jacke auf.
  if (ende) { // Der Rand ist aus einzelnen Ecken gelesen: Spalten weich nebeneinander.
    for (let r = 0; r < 6; r++) { const P = g.P; g.P = P.map((p, i) => { const a = P[i - 10], b = P[i + 10]; return a && b ? p.map((v, k) => .5 * v + .25 * (a[k] + b[k])) : p; }); }
  } else { // Vorn liegt der Steg auf der Hemdbrust. Je Spalte rückt er als Ganzes vor, der Weg läuft weich zu den Seiten aus.
    let vor = Array.from({ length: W + 1 }, (_, i) => { const m = [0, 0, 0]; if (Math.abs(i / W * 2 - 1) > .6 + .28 * eng) for (let j = 0; j < 5; j++) { const p = g.P[i * 10 + j], d = sub(raus(p, [brust], .0015), p); if (Math.hypot(...d) > Math.hypot(...m)) d.forEach((v, k) => { m[k] = v; }); } return m; });
    for (let r = 0; r < 8; r++) vor = vor.map((d, i) => { const a = vor[i - 1] ?? d, b = vor[i + 1] ?? d; return d.map((v, k) => .4 * v + .3 * (a[k] + b[k])); });
    g.P = g.P.map((p, i) => p.map((v, k) => v + vor[Math.floor(i / 10)][k])); }
  const roh = g.P; let D = roh.map((p, i) => i % 10 > 4 ? raus(p, unten, i % 10 === 9 ? .003 : .0055).map((v, k) => v - p[k]) : [0, 0, 0]);
  // Steifer Stoff: Er überspannt die Träger, statt sich an jeder Kante einzeln anzulegen.
  for (let r = 0; r < (eng ? 14 : 30); r++) D = D.map((d, i) => { const a = D[i - 10] ?? d, b = D[i + 10] ?? d, m = d.map((v, k) => (a[k] + b[k]) / 2); return Math.hypot(...m) > Math.hypot(...d) ? d.map((v, k) => .3 * v + .7 * m[k]) : d.map((v, k) => .8 * v + .2 * m[k]); });
  D = D.map((d, i) => i % 10 === 9 ? D[i - 3] : i % 10 === 8 ? D[i - 1] : d); // Die Unterseite geht mit der Oberseite, sonst stösst sie als dunkle Zacke hindurch.
  g.P = roh.map((p, i) => p.map((v, k) => v + D[i][k]));
  // Nach dem Glätten noch einmal: Wo das Blatt eng anliegt, stach die Schulter hindurch. Weich über die Nachbarn, die Unterseite geht mit.
  if (eng) for (let r = 0; r < 3; r++) { let E = g.P.map((p, i) => i % 10 > 4 && i % 10 < 8 ? raus(p, unten, .004).map((v, k) => v - p[k]) : [0, 0, 0]); for (let s = 0; s < 3; s++) E = E.map((d, i) => { const a = E[i - 10] ?? d, b = E[i + 10] ?? d, m = d.map((v, k) => (a[k] + b[k]) / 2); return Math.hypot(...m) > Math.hypot(...d) ? d.map((v, k) => .4 * v + .6 * m[k]) : d; }); E = E.map((d, i) => i % 10 === 9 ? E[i - 3] : i % 10 === 8 ? E[i - 1] : d); g.P = g.P.map((p, i) => p.map((v, k) => v + eng * E[i][k])); }
  return g;
}
/** Weg entlang `r` bis zum ersten Dreieck von `g`, 0 ohne Treffer bis `max`. Gesucht wird nur in 4-cm-Zellen rund um `p`. */
const strahlen = g => {
  const Z = .04, zelle = p => p.map(v => Math.floor(v / Z)), kiste = new Map(); for (const [a, b, c, d] of g.F) for (const q of [[a, b, c], [a, c, d]]) { const [A, B, C] = q.map(i => g.P[i]), s = zelle(A).join(), e = [A, sub(B, A), sub(C, A)]; kiste.has(s) ? kiste.get(s).push(e) : kiste.set(s, [e]); }
  return (p, r, max) => { const [x, y, z] = zelle(p); let nah = 0; for (let l = -1; l < 2; l++) for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) for (const [a, e, f] of kiste.get([x + l, y + m, z + n].join()) ?? []) { const h = kreuz(r, f), d = dot(e, h); if (Math.abs(d) < 1e-14) continue; const s = sub(p, a), u = dot(s, h) / d; if (u < 0 || u > 1) continue; const q = kreuz(s, e), v = dot(r, q) / d, t = dot(f, q) / d; if (v >= 0 && u + v <= 1 && t > 0 && t < max && (!nah || t < nah)) nah = t; } return nah; };
};
/** Nach aussen gerichtete Normale: Die Innenseite des Saums zeigt zum Hals. */
const nachAussen = (n, p) => { const m = eins(n); return dot(m, [p[0], .06, p[2] - KRAGENMITTE]) < 0 ? m.map(v => -v) : m; };
/** Hebt das Kragenblatt über den Stoff `P`, `N` (D935): Das Hemd stand bis 8 mm vor den Spitzen. Den Stoff zu verschieben oder wegzuschneiden riss Löcher, die man von der Seite sah. */
export function hebeKragen(g, stoffe) {
  const S = stoffe.flatMap(({ pos, nor }) => Array.from({ length: pos.length / 3 }, (_, i) => { const p = pos.slice(3 * i, 3 * i + 3); return { p, n: nachAussen(nor.slice(3 * i, 3 * i + 3), p) }; })).filter(({ p }) => Math.abs(p[0]) < .16 && p[1] > 1.38), TEIL = [0, 0, 0, .15, .5, 1, 1, 1, 1, 1]; let offen = 0;
  for (let r = 0; r < 8; r++) {
    const strahl = strahlen(g), E = g.P.map(() => [0, 0, 0]); offen = 0;
    for (const { p, n } of S) { if (strahl(p, n, .03)) continue; const t = strahl(p, n.map(v => -v), .016); if (!t) continue; offen++; const ort = p.map((v, k) => v - t * n[k]); g.P.forEach((q, i) => { if (i % 10 < 3) return; const d = Math.hypot(q[0] - ort[0], q[1] - ort[1], q[2] - ort[2]); if (d > .02) return; const w = (t + .002) * stufe(.02, .009, d); if (w > Math.hypot(...E[i])) E[i] = n.map(v => v * w); }); }
    if (!offen) break; let D = E;
    for (let s = 0; s < 12; s++) D = D.map((d, i) => { const a = D[i - 10] ?? d, b = D[i + 10] ?? d, m = d.map((v, k) => (a[k] + b[k]) / 2); return Math.hypot(...m) > Math.hypot(...d) ? d.map((v, k) => .4 * v + .6 * m[k]) : d; });
    D = D.map((d, i) => { const z = 10 * Math.floor(i / 10), l = [5, 6, 7].map(j => D[z + j]).reduce((x, y) => Math.hypot(...y) > Math.hypot(...x) ? y : x), j = i % 10, e = j < 5 ? l : [0, 1, 2].map(k => .5 * (l[k] + (j === 9 ? D[i - 3] : j === 8 ? D[i - 1] : d)[k])); return e.map(v => v * TEIL[j]); }); // Der Steg bleibt, das Blatt geht als Ganzes mit, die Unterseite mit der Oberseite.
    g.P = g.P.map((p, i) => p.map((v, k) => v + D[i][k]));
  }
  for (let r = 0; r < 5; r++) { const P = g.P; g.P = P.map((p, i) => { const a = P[i - 10], b = P[i + 10]; return i % 10 > 4 && a && b ? p.map((v, k) => .5 * v + .25 * (a[k] + b[k])) : p; }); }
  return offen;
}
/** Nimmt den Dreiecken `idx` eines Stoffs jene, die durch die Fläche `g` darüber stechen (D935, Oberteil unter der Strickjacke). Geprüft werden Ecken, Kantenmitten und Mitte. */
export function unterBlatt({ pos, nor, idx }, g) {
  const strahl = strahlen(g), rand = [0, 1, 2].map(k => { const w = g.F.flat().map(i => g.P[i][k]); return [Math.min(...w) - .02, Math.max(...w) + .02]; }), hol = (f, i) => f.slice(3 * i, 3 * i + 3), PROBEN = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3, 1 / 3, 1 / 3]], aus = [];
  for (let t = 0; t < idx.length; t += 3) { const e = idx.slice(t, t + 3), P = e.map(i => hol(pos, i)), N = e.map(i => hol(nor, i)), mix = (Q, w) => [0, 1, 2].map(k => w[0] * Q[0][k] + w[1] * Q[1][k] + w[2] * Q[2][k]);
    const sticht = !P[0].some((v, k) => v < rand[k][0] || v > rand[k][1]) && PROBEN.some(w => { const p = mix(P, w), n = nachAussen(mix(N, w), p); return strahl(p, n.map(v => -v), .016) && !strahl(p, n, .03); }); if (!sticht) aus.push(...e); }
  return aus;
}
/** Nimmt Dreiecke der Innenseite eines doppelten Stoffs weg, die vor seine Aussenseite treten (D935): Sie standen als schwarze Flecken neben dem Kragen. Dahinter liegt die Aussenseite, es bleibt kein Loch. Nur über `ab`, wo der Hals die Mitte ist. */
export function saumRein({ pos, nor, idx }, ab = 1.4) {
  const E = f => Array.from({ length: f.length / 3 }, (_, i) => f.slice(3 * i, 3 * i + 3)), P = E(pos), N = E(nor), drei = Array.from({ length: idx.length / 3 }, (_, i) => idx.slice(3 * i, 3 * i + 3)), oben = drei.filter(e => P[e[0]][1] > ab && Math.abs(P[e[0]][0]) < .16), innen = new Set(), F = [];
  for (const e of oben) { const p = [0, 1, 2].map(k => e.reduce((s, i) => s + P[i][k], 0) / 3), n = eins([0, 1, 2].map(k => e.reduce((s, i) => s + N[i][k], 0))); if (dot(n, eins([p[0], .06, p[2] - KRAGENMITTE])) < -.2) innen.add(e); else F.push([...e, e[2]]); }
  const strahl = strahlen({ P, F }), weg = new Set([...innen].filter(e => { const p = [0, 1, 2].map(k => e.reduce((s, i) => s + P[i][k], 0) / 3), n = eins([0, 1, 2].map(k => -e.reduce((s, i) => s + N[i][k], 0))); return !strahl(p, n, .008) && strahl(p, n.map(v => -v), .008); }));
  return drei.filter(e => !weg.has(e)).flat();
}
/** Haut unter dem Kragensteg: Der Steg umschliesst den Hals eng, was sonst durch den Stoff stiesse, rückt 2,5 mm nach innen. Vorn im Ausschnitt und 2 cm über dem Kragen bleibt der Hals, wie er ist. */
export function unterKragen(p) {
  const M = KRAGENMITTE, a = Math.atan2(p[0], M - p[2]), w = a < 0 ? a + 2 * Math.PI : a, b = Math.abs((w - Math.PI) / (Math.PI - OFFEN)), r = Math.hypot(p[0], p[2] - M); if (b >= 1.2) return p;
  const { y0, h, r: innen } = kragenlauf(b), grenze = innen - .0025 + .004 * Math.sin(a) ** 2; if (r <= grenze) return p;
  const t = stufe(1.2, 1.02, b) * stufe(y0 + h + .02, y0 + h - .002, p[1]), f = 1 + t * (grenze / r - 1); return [p[0] * f, p[1], M + (p[2] - M) * f];
}
/** Schiebt einen Punkt vor alle Flächen, bis er `min` davor liegt. */
export function raus(p, flaechen, min) { for (let r = 0; r < 3; r++) for (const f of flaechen) { const g = (f.nah ??= raster(f.P))(p, 4); let t = 0, n = [0, 0, 0], s = 0; for (const [d, i] of g) { const w = 1 / (d + .003); s += w; t += w * dot(sub(p, f.P[i]), f.N[i]); n = n.map((v, k) => v + w * f.N[i][k]); } const e = eins(n); if (g[0][0] < .04 && t / s < min) p = p.map((v, k) => v + e[k] * (min - t / s)); } return p; }
/** Hemdbrust: Träger der Kleidung vorn oben, 5 mm über der Haut, mit schmalem Ausschnitt. Nur so breit, wie der Ausschnitt sie zeigt:
 * An der Schulter stach sie bei gehobenen Armen als schwarzer Schlitz durch die Jacke. Am Halsansatz endet sie, sonst liegt je ein Stofffleck auf dem Hals. */
export function hemdbrust(t) {
  const F = t.F.filter(q => { const m = [0, 1, 2].map(k => q.reduce((s, i) => s + t.P[i][k], 0) / 4); return m[1] > 1.32 && m[1] < 1.497 && Math.abs(m[0]) < .09 && !(m[2] < .02 && Math.abs(m[0]) < .55 * (m[1] - 1.449)) && !(m[1] > 1.44 && Math.abs(m[0]) > .03 && Math.hypot(m[0], m[2] - .034) < .078); }), nr = new Map(), P = [], von = [];
  const G = F.map(q => q.map(i => nr.get(i) ?? (nr.set(i, P.length), von.push(i), P.push(t.P[i].map((v, k) => v + t.N[i][k] * .005)), P.length - 1)));
  return { P, F: G, karte: G.map(q => q.map(i => [P[i][0], P[i][1]])), G: von.map(i => t.G[i]) };
}
export const gewichteVon = (P, t, zahl = 5) => { const nah = raster(t.P); return P.map(p => gewichte(nah(p, zahl), t.G)); };
