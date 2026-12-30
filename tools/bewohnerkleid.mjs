/**
 * D929: Kleidung und Hände von Bursche, Wirt und der Alten für `heldfein.mjs`. Hemd, Hose, Weste, Strickjacke und Rock kommen simuliert aus
 * `assets/kleid/<figur>` (Schnitt: `bewohnerschnitt.mjs`), Kragen, Leisten, Aufschläge, Gürtel, Taschen, Flicken und Schnürstiefel entstehen hier.
 * Vorbild sind die Ganzkörperbilder unter `docs/bilder/zielbild/g150-*-ganz-01.jpg`. Meter, Bindepose, vorn −z.
 */
import { armloch } from './foersterfalten.mjs';
import { liesFall } from './foersterfall.mjs';
import { SCHULTER } from './faltenkarte.mjs';
import { gewichte, ladeSkelett, mische, normalen, raster, spannweite, traeger, verdichte } from './kleidbau.mjs';
import { BEWOHNER, masse, SCHURZ, trenneBeine } from './bewohnerschnitt.mjs';
import { buegle, glatterRand, haende, knopf, krume, lade, mischeFarbe, raender, saum, zu } from './magdkleid.mjs';
import { aermelform, hosenform, MANSCHETTE, manschette, unterarm, schienbein, schliesseHose, umschlag, WESTENMASS, westenform } from './foersterschnitt.mjs';
import { kartenflaeche, naht, stueck } from './gaengerkleid.mjs';
import { band, gewichteVon, hebeKragen, hemdkragen, netz, raus, richteAus, saumRein, unterBlatt, verbinde } from './magdteile.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const kurve = (S, t) => { const i = Math.min(S.length - 2, Math.floor(t)), f = t - i, g = k => S[klemme(k, 0, S.length - 1)], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); };

/** Bildlagen je Figur, Kachel in Metern (`stoffbild` in `magdkleid.mjs`). */
export const BEWOHNERLAGEN = {
  bursche: [['Leinen', .13], ['Hose', .14], ['Leder', .28], ['Hemd', .1], ['Metall', .2]],
  wirt: [['Hemd', .11], ['Hose', .14], ['Leder', .28], ['Leinen', .12], ['Metall', .2]],
  alte: [['Strick', .12], ['Rippe', .12], ['Leder', .28], ['Leinen', .13], ['Hemd', .1]],
  foerster: [['Knitter', .132], ['Tweed', .122], ['Leder', .28], ['Filz', .126], ['Metall', .2]], // D1406
  schmiedin: [['Leinen', .11], ['Hose', .14], ['Leder', .28], ['Hemd', .1], ['Metall', .2]],
};
/** Kragen und Hals gegenüber der Magd: Halsweite, Höhe, `eng` und `ende` siehe `hemdkragen`. Der Männerkopf sitzt 5 cm höher auf dem Skelett, sein Halsansatz 3 cm. */
export const KRAGENMASS = { bursche: { m: 1.06, dy: .045, eng: 1, ende: .5 }, wirt: { m: 1.08, dy: .043, eng: 1, ende: .38 }, foerster: { m: 1.12, dy: .034 } /* nur Halsweite für `heldfein.mjs`, sein Hemd trägt einen Bund (`hemdbund`) */, schmiedin: { m: 1.07, dy: -.004, eng: 1, ende: .33, schmal: .66 } };
/** Gemessen an Flos Ganzbildern (23.12.2026): erste Fassung zeigte die Hose 2,4-mal, das Hemd 1,3-mal so hell. Kohlegrau bleibt heller als im Foto (dort 1,7 %), sonst wird es im Spielschatten schwarz. */
const FARBEN = {
  bursche: { hemd: '#978b78', hose: '#443a30', flick: ['#7d6f56', '#5a4c3a'], leder: '#4b372a', guertel: '#3b2519', knopf: '#c2b8a3', garn: '#8d7d61' },
  wirt: { hemd: '#2d2e31', hose: '#352d27', weste: '#2b2822', flick: ['#40352b', '#3a3026'], leder: '#3a2f27', guertel: '#33211a', knopf: '#221e1b', garn: '#5a4c3b' },
  foerster: { hemd: '#8b857e', hose: '#352e29', weste: '#1e1d19', flick: ['#615749', '#554b40'], leder: '#352e26', guertel: '#2a1f18', knopf: '#5e4838', hemdknopf: '#786b58', garn: '#756450' },
  schmiedin: { hemd: '#383739', hose: '#2f2a26', schurz: '#181310', flick: ['#40352b', '#3a3026'], leder: '#30261f', guertel: '#4a3021', knopf: '#33353a', garn: '#5a4636' },
  alte: { jacke: '#5f4e51', oben: '#1b1b1e', rock: '#25242a', strumpf: '#1e1d20', leder: '#352d26', knopf: '#432f39', garn: '#4b4650' },
};
const ERDE = zu('#6f5c45'), MESSING = zu('#6d6047'), RUSS = zu('#2b2621');
const matt = (hex, m, tiefe, saat) => { const c = typeof hex === 'string' ? zu(hex) : hex; return p => c.map(v => v * (1 - tiefe / 2 + tiefe * krume(p, m, saat))); };
/** Arbeitshose: Schenkel und Knie hell gescheuert, dazwischen Ruß und Erde, unten am dunkelsten. */
const fHose = (hex, flaechenabrieb = true) => { const f = matt(hex, .06, .34, 5); return p => { const alt = stufe(.45, .8, krume(p, .09, 9)) * stufe(.12, -.02, p[2]) * stufe(.2, .5, p[1]), schmutz = stufe(.42, .75, krume(p, .055, 13)) * (.3 + .4 * stufe(.6, .15, p[1])), rand = stufe(.26, .1, p[1]); let c = f(p); c = c.map(v => v * (1 + (flaechenabrieb ? .5 * alt : 0))); c = mischeFarbe(c, RUSS, .55 * schmutz); return mischeFarbe(c, ERDE.map(v => v * .8), .3 * rand * krume(p, .03, 3)); }; };
const fLeder = hex => { const f = matt(hex, .05, .4, 4); return p => { const spitze = stufe(-.1, -.165, p[2]) * stufe(.02, .05, p[1]), staub = stufe(.5, .85, .6 * krume(p, .035, 8) + .4 * krume(p, .012, 3) + .3 * stufe(.06, .015, p[1])); return mischeFarbe(mischeFarbe(f(p), zu('#7d6850'), .3 * spitze * krume(p, .018, 6)), ERDE, .28 * staub); }; };

/** D1407: Zehenkappe mit Steppnaht, vorn hell gescheuert, dazu die Naht des Vorderblatts zur Ferse hin. */
const kappe = f => p => {
  // D1574: Abrieb an der Stosskante, oben bleibt das gefettete Leder.
  // Die Ferse scheuert etwas höher als die Spitze (Setzungen in m).
  const [x, y, z] = p;
  const schramme = .6 * krume(p, .018, 12) + .4 * krume(p, .007, 6);
  const hoehe = y + .021 * (schramme - .5) + .003 * Math.sin(110 * x);
  const rand = Math.max(stufe(-.119, -.15, z) * stufe(.056, .031, hoehe),
    .78 * stufe(.109, .14, z) * stufe(.078, .04, hoehe)) * stufe(.018, .029, y);
  const staub = stufe(.09, .018, p[1]) * krume(p, .03, 3);
  const c = mischeFarbe(f(p), ERDE, .18 * staub);
  return mischeFarbe(c, zu('#99816a'), rand * (.047 + .56 * stufe(.43, .73, schramme)));
};

/** D1570: Überwendlich genähte Flicken. Der Faden tritt im Grundstoff
 * ein und im Flicken aus, auf der Kante liegt er höchstens 3,5 mm hoch. */
function flicknaht(ort, ecke, saat) {
  const stiche = [];
  for (const rand of [t => [t, 0], t => [1, t], t => [1 - t, 1], t => [0, 1 - t]]) {
    const an = t => ecke(...rand(t)), a = an(0), b = an(1);
    const zahl = Math.max(2, Math.round(Math.hypot(...sub(b, a)) / .007));
    for (let i = 0; i < zahl; i++) {
      const w = krume([i, a[0], a[1]], .03, saat) - .5;
      const t = (i + .5 + .4 * w) / zahl, o = ort(...an(t));
      if (!o) continue;
      const [x, y] = sub(an(t + .01), an(t - .01));
      const quer = eins(plus(o.um.map(v => v * (y + w * x)), o.auf, w * y - x));
      const breit = eins(kreuz(o.n, quer)), P = [], F = [];
      for (const [d, h] of [[-.004, .0017], [-.002, .0034], [0, .0035], [.0035 + .002 * w, -.0003]]) {
        const p = plus(plus(o.p, quer, d), o.n, h);
        for (const r of [-.0006, .0006]) P.push(plus(p, breit, r));
      }
      for (const j of [0, 2, 4]) F.push([j, j + 2, j + 3, j + 1]);
      stiche.push({ P, F, karte: F.map(q => q.map(j => [j % 2 * .0012, Math.floor(j / 2) * .003])) });
    }
  }
  return stiche;
}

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
// D1573: Schnittsetzungen in m. Der Rahmen folgt der Projektion des
// unteren Leders. Stützgeraden mit 3 mm Zugabe, zur Taille leicht hohl.
// Die Lauffläche liegt am Ballen und am Absatz auf, die Spitze steigt an.
const sprengung = z => .007 * stufe(-.104, -.162, z);
const auflage = z => .016 + sprengung(z) + .01 * stufe(-.044, .049, z);
function rahmensohle(P, flaeche) {
  const leder = P.filter(p => p[1] <= .052);
  const vorn = Math.min(...leder.map(p => p[2])) - .003;
  const hinten = Math.max(...leder.map(p => p[2])) + .003;
  const kante = (z, v) => {
    let x = Infinity;
    for (let j = -30; j <= 30; j++) {
      const anstieg = Math.tan(j * Math.PI / 62);
      let stuetze = -Infinity;
      for (const [a, , b] of leder) {
        const d = z - b;
        stuetze = Math.max(stuetze, v * a + d * anstieg - .93 * d * d);
      }
      x = Math.min(x, stuetze + .003 * Math.hypot(1, anstieg));
    }
    return v * x;
  };
  // Gemeinsame Querlinien oben und unten. So bleibt das Gewölbe frei,
  // auch wenn sich der Vorfuss am Ballengelenk abrollt.
  const z = [vorn, vorn + .002, vorn + .005, vorn + .011, vorn + .02, vorn + .033,
    -.105, -.08, -.055, -.037, -.018, .004, .024, .044, .047, .052, .071, .093,
    hinten - .029, hinten - .016, hinten - .007, hinten - .002, hinten];
  const rand = z.map(t => [kante(t, -1), kante(t, 1)]);
  const ende = z.length - 1, umfang = 2 * ende;
  const lagen = [[.004, 0], [.001, 0], [0, -.0015], [.0003, -.005], [.002, -.0065],
    [.0017, -.008], [.0025, null]].map(([einzug, tiefe]) => {
    const punkt = (i, v) => {
      const t = z[i] + einzug * (stufe(.045, 0, z[i] - vorn) - stufe(.045, 0, hinten - z[i]));
      const boden = sprengung(t) + .012 * stufe(-.044, .026, t) * stufe(.047, .044, t);
      const x = i === 0 || i === ende ? (rand[i][0] + rand[i][1]) / 2 : rand[i][v] + (v ? -1 : 1) * einzug;
      return [x, tiefe === null ? boden : auflage(t) + tiefe, t];
    };
    return [...z.map((_, i) => punkt(i, 1)), ...z.slice(1, -1).map((_, i) => punkt(ende - 1 - i, 0))];
  });
  const g = flaeche(lagen, (i, j) => [j / umfang * .7, .005 * i]);
  for (const ab of [0, (lagen.length - 1) * umfang]) {
    const links = i => ab + (umfang - i) % umfang;
    for (let i = 0; i < ende; i++) {
      const q = [...new Set([ab + i, links(i), links(i + 1), ab + i + 1])];
      if (ab) q.reverse();
      g.F.push(q);
      g.karte.push(q.map(e => [g.P[e][0], g.P[e][2]]));
    }
  }
  return g;
}

// Profil der Ösenleiste von der Zunge bis ins Quartier. Winkel in rad,
// Höhe in m und Helligkeitsfaktor (Setzungen). Die Senkel reiben nur
// den inneren Grat blank, die vertiefte Naht bleibt dunkel.
const LEISTENRAND = [
  [.29, -.0015, .61], [.335, .0028, 1.36], [.45, .0021, 1.05], [.56, .0021, .9],
  [.731, .0021, .92], [.78, .0011, .54], [.823, .002, 1.15], [.85, -.001, .72],
];
const leistenleder = matt('#40352b', .028, .21, 17);
const leistenfarbe = (p, _n, i) => leistenleder(p).map(c => c * LEISTENRAND[i % LEISTENRAND.length][2]);

export function schnuerstiefel(seite, x0, gross = 1, schleife = true, naehte = false) {
  const laenge1 = z => .085 + (z - .085) * (z < .085 ? .93 : 1) * gross; // Fussspitze 31 cm vor der Ferse, bei der Alten 28 cm.
  const leisten = naehte ? LEISTEN.map(([z, y, hinten, unten, breite], i) =>
    [z, y, i === 4 ? .137 : hinten, i === 3 ? .044 : unten, breite * (i < 5 ? .904 : .935)]) : LEISTEN;
  const NR = naehte ? 66 : 50, B = 34, R = [], lauf = [], stelle = (t, p) => { // `p` = 0 vorn oben, ±π hinten bzw. Sohle
    const [vz, vy, hz, hy, w] = kurve(leisten, t), m = [(vz + hz) / 2, (vy + hy) / 2], a = [(vz - hz) / 2, (vy - hy) / 2], c = Math.cos(p), s = Math.sin(p), sohle = stufe(4.6, 6, t), C = Math.sign(c) * Math.abs(c) ** (1 - (c < 0 ? .35 * sohle : 0)), S = Math.sign(s) * Math.abs(s) ** (1 - (c < 0 ? .28 * sohle : 0));
    const falte = (stufe(1.3, 2.1, t) * stufe(3.6, 2.8, t) + stufe(5.2, 5.9, t) * stufe(7.2, 6.6, t)) * stufe(-.75, .1, c) * (.0013 * Math.sin(t * 7.5 + 1.1 * s) + .0006 * Math.sin(t * 13 + 2.3 * c)), q = Math.abs(p), blatt = .0026 * stufe(.4, .48, q) * stufe(5.4, 5.1, t), kappe = .0017 * stufe(7.45, 7.6, t), ferse = .0014 * stufe(2.05, 2.2, q) * stufe(4.6, 4.2, t), r = 1 + (falte + blatt + kappe + ferse) / .05, x1 = x0 + .008 * seite * stufe(2.6, 0, t) + (t > 6 ? -.005 * (1 - Math.abs(c)) * seite * stufe(6, 9, t) : 0);
    if (naehte) {
      // Die Quartiere überdecken die Zunge. Zwei schräge, auslaufende
      // Gehfalten im biegsamen Blatt hinter der steifen Zehenkappe.
      const schnuerung = stufe(.82, 1.53, t) * stufe(5.43, 4.86, t);
      const zunge = stufe(.4, .26, q) * schnuerung;
      const rand = stufe(.25, .39, q) * stufe(.86, .68, q) * schnuerung;
      const bruch = (ort, breite) => Math.exp(-(((t - ort) / breite) ** 2));
      const ballen = stufe(1.55, .4, q) * (.0042 * bruch(5.72 + .33 * s, .23)
        - .0032 * bruch(6.09 + .21 * s, .21) + .0036 * bruch(6.5 - .24 * s, .27));
      const zehe = .002 * stufe(7.23, 7.52, t) * stufe(10.5, 9.2, t) * stufe(-.25, .6, c);
      // D1574: Gegenhalt hinten durch die steife Fersenkappe. Darüber
      // zieht die Schnürung das Leder ein. Schräger Knick am Spann.
      const knick = stufe(2.4, .94, q) * (.0028 * bruch(2.48 + .32 * s, .24)
        - .0036 * bruch(2.91 + .23 * s, .25));
      const f = C * (r - falte / .05) + (.002 * rand - .003 * zunge + knick) / Math.hypot(...a);
      const y = m[1] + a[1] * f + zehe + ballen;
      const achilles = stufe(1.7, 2.85, q) * Math.exp(-(((y - .111) / .026) ** 2));
      const z = laenge1(m[0] + a[0] * f) - .008 * achilles;
      const sitz = auflage(z);
      const taille = .004 * bruch(2.48 - .21 * s, .62);
      return [x1 + S * (w * (r - falte / .05) - taille), Math.max(sitz - .003, y - .005 * stufe(.065, .021, y)), z];
    }
    return [x1 + S * w * r, Math.max(.014, m[1] + a[1] * C * r), laenge1(m[0] + a[0] * C * r)]; };
  let l = 0; for (let i = 0; i <= NR; i++) { const t = i / NR * (LEISTEN.length - 1), ring = Array.from({ length: B }, (_, j) => stelle(t, j / B * 2 * Math.PI - Math.PI)); if (i) l += laenge(sub(ring[B / 2], R.at(-1)[B / 2])); lauf.push(l); R.push(ring); }
  const flaeche = (L, uv, zu = true) => { const b = L[0].length, P = L.flat(), F = [], karte = []; for (let i = 0; i + 1 < L.length; i++) for (let j = 0; j < (zu ? b : b - 1); j++) { const k = (j + 1) % b; F.push([i * b + j, i * b + k, (i + 1) * b + k, (i + 1) * b + j]); karte.push([uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)]); } return { P, F, karte }; };
  const schaft = flaeche(R, (i, j) => [j / B * .32 + (seite > 0 ? .5 : 0), lauf[i]]); { const z = R.at(-1), ab = schaft.P.length; schaft.P.push([0, 1, 2].map(k => z.reduce((s, p) => s + p[k], 0) / B)); for (let j = 0; j < B; j++) { schaft.F.push([ab - B + j, ab - B + (j + 1) % B, ab]); schaft.karte.push([[0, l], [.01, l], [.005, l + .01]]); } }
  // Gepolsterter Rand oben, innen 5 cm tief.
  const mo = [0, 1, 2].map(k => R[0].reduce((s, p) => s + p[k], 0) / B), kragen = flaeche([R[0], ...[[.0025, .002], [.0032, .006], [.0005, .009], [-.004, .007], [-.0055, 0], [-.007, -.05]].map(([r, h]) => R[0].map(p => { const d = eins([p[0] - mo[0], 0, p[2] - mo[2]]); return plus([p[0], p[1] + h, p[2]], d, r); }))], (i, j) => [j / B * .32, .7 + i * .008]); kragen.F.forEach(q => q.reverse()); kragen.karte.forEach(q => q.reverse());
  // Sohle mit Rahmen und Absatz.
  const platte = naehte ? rahmensohle(schaft.P, flaeche) : (() => {
    const umriss = Array.from({ length: 44 }, (_, j) => {
      const p = j / 44 * 2 * Math.PI, sin = Math.sin(p);
      const z = -.0205 - .1605 * Math.cos(p), t = klemme((z + .181) / .321), w = .057 * sin * (1 - .24 * stufe(.3, .6, t) + .05 * stufe(.62, .85, t));
      return [x0 + w * (1 + .1 * stufe(.45, .1, t)) - .005 * seite * stufe(.6, .1, t), z];
    });
    // Unter dem Rahmen zieht sich die Sohle vor der Laufkante ein.
    const profil = [[.95, .03], [1.03, .0265], [1.035, .02], [1.02, .0175], [1.025, .012], [1.015, 0]];
    const lagen = profil.map(([g, y], i) => umriss.map(([x, z]) => { const absatz = stufe(.036, .042, z), hoch = y + (i < 4 ? .006 * absatz : 0); return [x0 + (x - x0) * g, i === 5 && z > -.045 && !absatz ? .009 * stufe(-.045, .01, z) : hoch - (i < 4 ? .004 * stufe(.0, -.1, z) : 0), laenge1(-.0205 + (z + .0205) * (1 + (g - 1) * .35))]; }));
    const platte = flaeche(lagen, (i, j) => [j / 44 * .7 + 1.1, .6 + i * .008]);
    const deckel = (anfang, y) => {
      const ab = platte.P.length;
      platte.P.push([x0, y, -.0205]);
      for (let j = 0; j < 44; j++) {
        const a = anfang + j, b = anfang + (j + 1) % 44;
        platte.F.push([a, b, ab]);
        platte.karte.push([[1.1, .7], [1.11, .7], [1.1, .71]]);
      }
    };
    deckel((lagen.length - 1) * 44, .004);
    return platte;
  })();
  // Schnürung über Kreuz, oben eine Schleife.
  const riemen = [], oesen = schleife ? [.25, 1.05, 1.85, 2.65, 3.45, 4.25] : naehte ? [1.72, 2.38, 3.12, 3.91, 4.68] : [1.85, 2.65, 3.45, 4.25], /* unter der Hose keine Schleife, sie stiesse durch den Stoff */ aussen = (t, p, h) => { const q = stelle(t, p), a = stelle(t, p + .12), b = stelle(t + .1, p), n = eins(kreuz(sub(a, q), sub(b, q))), m = stelle(t, Math.PI), raus = dot(n, sub(q, m)) < 0 ? n.map(v => -v) : n; return { p: plus(q, raus, h), n: raus }; }, senkel = (L, b = .0042) => riemen.push(band(L, b, .4));
  for (let i = 0; i + 1 < oesen.length; i++) for (const s of [-1, 1]) senkel(Array.from({ length: 7 }, (_, k) => { const f = k / 6, bog = Math.sin(Math.PI * f); return aussen(oesen[i] + (oesen[i + 1] - oesen[i]) * f, s * (.56 - 1.12 * f), (naehte ? .0033 : .0012) + (naehte ? .005 : .0034) * bog + (s > 0 ? (naehte ? .0026 : .0012) * bog : 0)); }));
  senkel(Array.from({ length: 5 }, (_, k) => aussen(oesen.at(-1), .56 - 1.12 * k / 4, (naehte ? .0035 : .0014) + .002 * Math.sin(Math.PI * k / 4))));
  if (naehte) { // Doppelnaht der Zehenkappe und Kante des Vorderblatts, beide liegen auf dem Leder.
    for (const t of [7.42, 7.62]) senkel(Array.from({ length: 13 }, (_, k) => aussen(t, -1.75 + 3.5 * k / 12, .0009)), .0022);
    for (const s of [-1, 1]) senkel(Array.from({ length: 9 }, (_, k) => { const f = k / 8; return aussen(5.3 - 3.2 * f, s * (.5 + 1.15 * f ** 1.6), .001); }), .0026); }
  // D1575: Das aufgedoppelte Leder läuft von der Zunge bis über die
  // Ösen hinaus. Beide Kanten tauchen ins Quartier. Setzung 2,1 mm
  // Stärke unter dem Beschlag und eingelassene Naht neben der Aussenkante.
  const leistenband = [];
  if (naehte) for (const v of [-1, 1]) {
    const reihen = Array.from({ length: 21 }, (_, i) => {
      const t = 1.24 + i * .2, ende = stufe(1.24, 1.72, t) * stufe(5.24, 4.7, t);
      return LEISTENRAND.map(([w, h]) => aussen(t, v * w, h * ende).p);
    });
    const leiste = flaeche(reihen, (i, j) => [j * .0035, i * .007], false);
    leistenband.push(richteAus(leiste, [x0, .06, .056]));
  }
  // D1571: Die Enden liegen bei ±0,56 rad. Die Messinglippe steigt vom
  // Leder zum Loch an. 5 mm Loch für 4,2 mm Band (Setzungen).
  const oese = (e, s) => {
    const { p, n } = aussen(e, s * .56, .0021), q = eins(kreuz([0, 1, 0], n)), r = kreuz(n, q);
    const lippe = [[.0049, -.0003], [.0035, .0018], [.0025, .0003]];
    const g = flaeche(lippe.map(([radius, h]) => Array.from({ length: 8 }, (_, j) => {
      const w = j * Math.PI / 4;
      return plus(plus(plus(p, n, h), q, radius * Math.cos(w)), r, radius * Math.sin(w));
    })), (i, j) => [j * .003, i * .002]);
    return richteAus(g, plus(p, n, -.01));
  };
  const oesenring = oesen.flatMap(e => [-1, 1].map(s => { if (naehte) return oese(e, s); const { p, n } = aussen(e, s * .62, .0012), q = eins(kreuz([0, 1, 0], n)), r = kreuz(n, q), P = [plus(p, n, .0002)], F = [], k = []; for (let i = 0; i < 6; i++) { const w = i / 3 * Math.PI; P.push(plus(plus(plus(p, q, .0052 * Math.cos(w)), r, .0052 * Math.sin(w)), n, .0016)); F.push([0, 1 + i, 1 + (i + 1) % 6]); k.push([[0, 0], [.004, 0], [.004, .004]]); } return richteAus({ P, F, karte: k }, plus(p, n, -.01)); }));
  const kn = aussen(.45, 0, .006); if (schleife) for (const s of [-1, 1]) { senkel(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 2 * Math.PI, d = .5 - .5 * Math.cos(a), h = Math.sin(a); return { p: [kn.p[0] + s * (.003 + .034 * d), kn.p[1] - .024 * d ** 1.3 + .006 * h * d, kn.p[2] - .003 - .006 * h - .002 * d], n: eins([s * .3 * h, .3 * h, -1]) }; }), .0045); senkel(Array.from({ length: 8 }, (_, i) => { const f = i / 7; return { p: [kn.p[0] + s * (.004 + .017 * f), kn.p[1] - .046 * f, kn.p[2] - .003 - .012 * f], n: eins([s * .3, .1, -1]) }; }), .0045); }
  const m = [x0, .1, 0]; return { leder: verbinde([richteAus(schaft, [x0, .06, -.02]), kragen]), sohle: richteAus(platte, [x0, .012, -.02]), senkel: verbinde(riemen), oesenleiste: verbinde(leistenband), oesen: verbinde(oesenring), m };
}

/**
 * D1403: Die Schürze folgt schon 9 cm unter dem Hüftgelenk ganz dem Oberschenkel, unter dem Knie dem Schienbein. Mit dem weicheren Übergang aus dem Zuschnitt stach
 * der Oberschenkel beim Gehen durch das Leder. `k` steht in der Haltung, in der gerechnet wurde: Der Sitz im Stand bleibt gleich.
 */
const beinleder = (k, huefte = .93) => k.G.map((g, i) => {
  const [x, y] = k.P[i], bein = .96 * stufe(huefte + .04, huefte - .09, y), da = g.reduce((s, [b, w]) => s + (/^(thigh|calf)/.test(b) ? w : 0), 0); if (bein <= da) return g;
  const r = stufe(-.14, .14, x), knie = .8 * stufe(.56, .43, y), n = new Map(g.filter(([b]) => !/^(thigh|calf)/.test(b)).map(([b, w]) => [b, w * (1 - bein) / Math.max(1e-6, 1 - da)]));
  for (const [s, w] of [['l', 1 - r], ['r', r]]) { n.set('thigh_' + s, bein * w * (1 - knie)); n.set('calf_' + s, bein * w * knie); }
  const l = [...n].filter(e => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), z = l.reduce((a, b) => a + b[1], 0); return l.map(([b, w]) => [b, w / z]);
});
/** D1406: Das Fadenkreuz in der Mitte eines Knopfs, zwei gekreuzte Stiche von 4 mm. */
const faden = (p, n) => { const t = eins(kreuz([0, 1, 0], n)), q = kreuz(n, t), P = [], F = []; for (const [a, b] of [[1, 1], [1, -1]]) { const l = P.length, d = t.map((v, k) => (v * a + q[k] * b) * .0015), s = t.map((v, k) => (v * a - q[k] * b) * .00055); for (const [e, f] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) P.push(p.map((v, k) => v + n[k] * .0029 + d[k] * e + s[k] * f)); F.push([l, l + 1, l + 2, l + 3]); } return richteAus({ P, F, karte: F.map(f => f.map(i => [P[i][0], P[i][1]])) }, plus(p, n, -.01)); };
/** D1406: Der Zuschnitt wechselt 11 cm unter der Achsel vom Körper auf die hängende Form und liess dort eine harte Querfalte über die ganze Brust stehen. Nur dieser Streifen wird geglättet. */
const glatteBrust = (k, breit = .15) => {
  const w = k.P.map(p => .5 * Math.exp(-(((p[1] - 1.355) / .05) ** 2)) * stufe(breit + .05, breit, Math.abs(p[0]))), N = k.P.map(() => new Set()), rand = new Set(raender(k.F).flat()); for (const q of k.F) q.forEach((a, e) => { const c = q[(e + 1) % q.length]; N[a].add(c); N[c].add(a); }); let P = k.P;
  for (let r = 0; r < 24; r++) P = P.map((p, i) => { if (w[i] < .02) return p; const g = [...N[i]].filter(j => !rand.has(i) || rand.has(j)); return p.map((v, e) => v + w[i] * (g.reduce((x, j) => x + P[j][e], 0) / g.length - v)); });
  return { ...k, P };
};
/**
 * D1353, D1407: Stehkragen aus Walkstoff auf der Halskante der Weste. `ring` = ihr Rand, `ruhe` = dieselben Ecken in der Bindepose. Hinten 30 mm hoch, vorn an beiden Enden gerundet. Er
 * wächst aus der Fläche heraus: hinten nach oben, vorn schräg zum Hals, wie im Seitenbild.
 */
function stehkragen(k, ring, ruhe) {
  let bogen = []; const n = ring.length, am = ring.map(e => ruhe[e][1] > WESTENMASS.halskante && Math.abs(ruhe[e][0]) < .11);
  for (let a = 0; a < n; a++) if (am[a] && !am.at(a - 1)) { const l = []; for (let i = 0; i < n && am[(a + i) % n]; i++) l.push(ring[(a + i) % n]); if (l.length > bogen.length) bogen = l; }
  const nach = new Map(bogen.map(e => [e, new Set()])), rand = new Set(ring); for (const q of k.F) for (const a of q) if (nach.has(a)) for (const b of q) if (!rand.has(b)) nach.get(a).add(b);
  const glatt = (L, r) => { for (; r--;) L = L.map((p, i) => i && i < L.length - 1 ? p.map((v, c) => .5 * v + .25 * (L[i - 1][c] + L[i + 1][c])) : p); return L; };
  const L = glatt(bogen.map(e => k.P[e]), 8), N = glatt(bogen.map(e => k.N[e]), 20).map(eins), W = glatt(bogen.map((e, i) => { const g = [...nach.get(e)], d = g.length ? sub(k.P[e], [0, 1, 2].map(c => g.reduce((s, b) => s + k.P[b][c], 0) / g.length)) : [0, 0, 0]; return eins(sub(d, N[i].map(v => v * dot(d, N[i])))); }), 20).map(eins);
  const lauf = [0]; for (let i = 1; i < L.length; i++) lauf.push(lauf[i - 1] + laenge(sub(L[i], L[i - 1]))); const g = lauf.at(-1), Z = 72, ort = (M, s) => { let i = 1; while (i < L.length - 1 && lauf[i] < s) i++; const t = (s - lauf[i - 1]) / (lauf[i] - lauf[i - 1] || 1); return M[i - 1].map((v, c) => v + t * (M[i][c] - v)); }, R = [];
  for (let i = 0; i <= Z; i++) { const s = i / Z * g, p = ort(L, s), m = eins(ort(N, s)), auf = eins(plus(ort(W, s), [0, 1, 0], .9 * stufe(0, .09, Math.min(s, g - s)))), d = eins(sub(m, auf.map(v => v * dot(m, auf)))), ende = Math.min(s, g - s), h = (.014 + .009 * stufe(.04, .18, ende) + .009 * stufe(.075, .1, p[2])) * Math.sqrt(Math.min(1, ende / .009)) + .003, D = .0042; // Profil: aussen vom Stoff hoch, oben rund, innen hinab
    // D1572: Die seitliche Oberkante legt sich über das Hemdblatt.
    // Am Nacken bleibt das Spiel aus D1571 (Setzungen in m).
    const einzug = .007 + .005 * stufe(.045, .082, Math.abs(p[0])) * stufe(.095, .045, p[2]);
    R.push([[.0035, -.009], [.0042, .002], [.003, .4 * h], [.001, .8 * h], [-.0005, h], [-.003, h + .0016], [-.003 - .5 * D, h - .001], [-D - .001, .7 * h], [-D + .0005, .3 * h], [-D + .001, -.008]].map(([r, y]) => plus(plus(p, d, r - einzug * Math.max(0, y / .03) ** 1.4), auf, y))); }
  const b = R[0].length, F = [], karte = []; for (let i = 0; i < Z; i++) for (let j = 0; j + 1 < b; j++) { F.push([i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1]); const u = [i, i + 1].map(q => q / Z * g); karte.push([[u[0], j * .008], [u[1], j * .008], [u[1], j * .008 + .008], [u[0], j * .008 + .008]]); }
  const o = { P: R.flat(), F, karte }, NO = normalen(o.F, o.P); let s = 0; for (let i = 0; i <= Z; i++) s += dot(NO[i * b + 2], ort(N, i / Z * g)); if (s < 0) { F.forEach(q => q.reverse()); karte.forEach(q => q.reverse()); }
  console.log('Stehkragen', bogen.length, 'Randecken,', (100 * g).toFixed(0), 'cm'); return o;
}

// D1573: Das Armloch bewegt sich zwischen Brustkorb und Arm. Die
// geglättete Kontur braucht ebenso stetige Knochenanteile, sonst zieht
// beim Senken des Arms ein einzelner Punkt den Saum zur Spitze.
function schulterrand(k) {
  const rand = new Set(raender(k.F).flat());
  const nachbarn = k.P.map(() => new Set());
  for (const q of k.F) q.forEach((a, i) => {
    nachbarn[a].add(q.at(i - 1));
    nachbarn[a].add(q[(i + 1) % q.length]);
  });
  const aussen = k.P.map(([x, y]) => stufe(1.21, 1.31, y) * stufe(.122, .16, Math.abs(x)));
  let G = k.G, P = k.P;
  for (let r = 0; r < 5; r++) {
    const vor = P;
    P = vor.map((p, i) => {
      if (!aussen[i]) return p;
      const n = [...nachbarn[i]].filter(j => !rand.has(i) || rand.has(j));
      if (!n.length) return p;
      const mitte = p.map((_, c) => n.reduce((x, j) => x + vor[j][c], 0) / n.length);
      return plus(p, sub(mitte, p), .44 * aussen[i]);
    });
    G = G.map((g, i) => {
      if (!aussen[i]) return g;
      const n = nachbarn[i], anteil = .55 * aussen[i], summe = new Map();
      for (const j of [i, ...n]) for (const [knochen, gewicht] of G[j]) {
        const w = gewicht * (i === j ? 1 - anteil : anteil / n.size);
        summe.set(knochen, (summe.get(knochen) ?? 0) + w);
      }
      const vier = [...summe].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const gesamt = vier.reduce((s, [, w]) => s + w, 0);
      return vier.map(([knochen, w]) => [knochen, w / gesamt]);
    });
  }
  // D1574: Die äusseren 26 mm des Walkstoffs biegen sich über
  // die Ärmelkugel. Das Armloch darunter behält seine freie Weite.
  P = P.map(([x, y, z]) => [x, y - .007 * stufe(.141, .167, Math.abs(x)) * stufe(1.4, 1.47, y), z]);
  return { ...k, P, G };
}

/** D1409: Halbe Weite des offenen Hemds über seiner Spitze, nach `g150-foerster-vorn-01.jpg`: unten rund, dann steil zum Hals. */
const HEMDAUSSCHNITT = h => { const L = [[0, 0], [.01, .009], [.025, .023], [.042, .04], [.06, .057], [.08, .069], [.1, .078]]; if (h <= 0) return -1; for (let i = 1; i < L.length; i++) if (h < L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (h - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); return .078; };
/**
 * D1409: Hemdkragen des Försters nach `g150-foerster-vorn-01.jpg` und `-profil-01.jpg`: ein schmaler Steg auf der Halskante, darüber ein 2 cm breites, umgelegtes Blatt. Das Blatt endet auf
 * jeder Seite offen vor der Mitte (`BLATTENDE`, Weg ab der Spitze); darunter läuft nur der dünne, ausgefranste Steg bis zur Spitze des V, eine Seite über die andere. Ein kleiner Knopf sitzt auf seiner
 * rechten Seite. `k` in der Bindepose, `ringe` = Säume des Hemds, `t` = Körper.
 */
const BLATTENDE = .026; // D1574: Blatt bis dicht an den Stegknopf (Setzung in m)
function hemdbund(k, ringe, t, nacken, probe) {
  const NK = normalen(k.F, k.P), roh = ringe.map(e => e.r).filter(r => r.every(e => Math.abs(k.P[e][0]) < .14 && k.P[e][1] > 1.36)).sort((a, b) => b.length - a.length)[0], ab = roh.reduce((b, e, i) => k.P[e][1] < k.P[roh[b]][1] ? i : b, 0), ring = [...roh.slice(ab), ...roh.slice(0, ab + 1)], rand = new Set(roh), nach = new Map(roh.map(e => [e, new Set()]));
  for (const q of k.F) for (const a of q) if (nach.has(a)) for (const b of q) if (!rand.has(b)) nach.get(a).add(b);
  const glatt = (L, r) => { for (; r--;) L = L.map((p, i) => i && i < L.length - 1 ? p.map((v, c) => .5 * v + .25 * (L[i - 1][c] + L[i + 1][c])) : p); return L; };
  const L = glatt(ring.map(e => k.P[e]), 14), N = glatt(ring.map(e => NK[e]), 24).map(eins), W = glatt(ring.map((e, i) => { const g = [...nach.get(e)], d = g.length ? sub(k.P[e], [0, 1, 2].map(c => g.reduce((s, b) => s + k.P[b][c], 0) / g.length)) : [0, 0, 0]; return eins(sub(d, N[i].map(v => v * dot(d, N[i])))); }), 24).map(eins);
  const lauf = [0]; for (let i = 1; i < L.length; i++) lauf.push(lauf[i - 1] + laenge(sub(L[i], L[i - 1]))); const g = lauf.at(-1), Z = 96, seite = Math.sign(L[Math.round(L.length * .12)][0]), ort = (M, s) => { let i = 1; while (i < L.length - 1 && lauf[i] < s) i++; const f = (s - lauf[i - 1]) / (lauf[i] - lauf[i - 1] || 1); return M[i - 1].map((v, c) => v + f * (M[i][c] - v)); }, haut = { P: t.P, N: t.N }; let R = [], U = [];
  for (let i = 0; i <= Z; i++) { const s = i / Z * g, ende = Math.min(s, g - s), p = ort(L, s), m = eins(ort(N, s)), steht = stufe(.021, .11, ende), auf = eins(plus(ort(W, s), [0, 1, 0], .15 + 1.9 * steht)), d = eins(sub(m, auf.map(v => v * dot(m, auf)))), franse = (krume([s, 0, 0], .012, 62) - .5) * .0008, h = .0065 + .0195 * steht + .5 * franse;
    const neigung = (.012 + .01 * stufe(.04, .07, Math.abs(p[0]))) * stufe(.088, .036, p[2]);
    // Profil: untere Kante aussen, Bruch oben, innen hinab. Der Bund neigt sich zum Hals.
    R.push([[.0003, -.0065 + franse], [.0014, -.006 + franse], [.0018, .001], [.0018, .5 * h], [.0008, .92 * h], [-.0004, h], [-.0016, .94 * h], [-.0014, .5 * h], [-.0012, -.002]].map(([r, y], j) => { let q = plus(plus(p, d, r - neigung * steht * Math.max(0, y / h) ** 1.5), auf, y); q = raus(q, [haut], j < 6 ? .003 : .0012); const v = s < g / 2 ? seite : -seite; if (ende < .09) q[0] = v * Math.max(v * seite > 0 ? -.006 : -.002, v * q[0]); if (v === seite) q = plus(q, m, .0011 * stufe(.02, .006, ende)); return q; }));
    if (ende > BLATTENDE - g / Z / 2) {
      // Die vorderen 24 mm rollen zur Naht zurück. Der Umschlag wird
      // schmaler und endet gerundet statt quer abgeschnitten.
      const auslauf = stufe(BLATTENDE + .024, BLATTENDE, ende), rund = -.0015 * auslauf;
      const B = Math.min(h + .004, .019 + .4 * franse) - .003 * auslauf;
      U.push({ i, z: [[-.0008, h - .002], [.0004, h + .0014], [.0022, h + .0016], [.0036, h - .002], [.0042 + .6 * rund, h - .5 * B], [.0044 + rund, h - B], [.0034 + rund, h - B - .0008], [.003 + .6 * rund, h - .5 * B], [.0022, h - .0035]].map(([r, y]) => raus(plus(plus(p, d, r - neigung * steht * Math.max(0, y / h) ** 1.5), auf, y), [haut], .003)) }); } }
  for (let r = 0; r < 7; r++) U = U.map((e, i) => i && i < U.length - 1 ? { ...e, z: e.z.map((p, j) => p.map((v, c) => .6 * v + .2 * (U[i - 1].z[j][c] + U[i + 1].z[j][c]))) } : e);
  for (let r = 0; r < 7; r++) R = R.map((z, i) => i && i < Z ? z.map((p, j) => p.map((v, c) => .6 * v + .2 * (R[i - 1][j][c] + R[i + 1][j][c]))) : z);
  for (const [ende, neben] of [[U[0], U[1]], [U.at(-1), U.at(-2)]]) {
    ende.z = ende.z.map((p, j) => plus(p, sub(neben.z[j], p), [0, .24, .24, 0, 0, .58, .58, 0, 0][j]));
  }
  // D1573: Stegenden 3 mm überlappen lassen und die obere Lage um
  // eine Stoffstärke vorziehen. Der Stegknopf sitzt daneben.
  for (const v of [-1, 1]) for (let i = 0; i < 5; i++) {
    const z = R[v === seite ? i : Z - i], zug = stufe(5, 0, i);
    for (const p of z) {
      p[0] -= v * .003 * zug;
      if (v > 0) p[2] -= .002 * zug;
    }
  }
  // Der gerechnete Körper endet schmaler als der Nacken des Försters.
  // Steg und Blatt zusammen ausstellen, sonst bohrt sich die Haut nach dem
  // Glätten durch die Falzkante. Setzung: 7 mm Spiel, Stützradius 20 mm.
  const abstand = R.map(z => {
    const [x, y, hinten] = z[5];
    if (hinten < .055) return 0;
    let weg = 0;
    for (const [a, b, c] of nacken) {
      const d = (x - a) ** 2 + (y - b) ** 2;
      if (d < .02 ** 2) weg = Math.max(weg, c + .007 - hinten - d / .055);
    }
    return stufe(.055, .087, hinten) * weg;
  });
  const hebe = (z, i) => {
    const weg = Math.max(abstand[i], .7 * (abstand[i - 1] ?? 0), .7 * (abstand[i + 1] ?? 0));
    if (!weg) return;
    for (const p of z) p[2] += weg * stufe(R[i][0][1] - .003, R[i][5][1] - .009, p[1]);
  };
  R.forEach(hebe);
  U.forEach(({ z, i }) => hebe(z, i));
  // Nach dem Glätten nur die freie Blattkante aufrauen. Beide Lagen
  // gemeinsam bewegen, die umgelegte Rundung und der Nacken bleiben.
  const flor = { P: [], F: [], karte: [] };
  if (probe) for (const { z, i } of U) {
    const s = i*g/Z, frei = stufe(.07,.025,z[5][2]);
    const d = eins(sub(z[5],z[4])), n = eins(ort(N,s));
    // Zur Blattspitze läuft der Knick des Umschlags in die freie Kante.
    // Der Steg am Hals und die Rundung des Kragens ändern sich nicht.
    const ende = Math.min(s,g-s);
    // Feinrunde: Wellenlänge 48 mm, bis 2,4 mm Abheben und
    // 1,3 mm Bewegung in Blattrichtung (Setzungen). Auch in der
    // Aufsicht bleibt der gewellte Saum im Umriss erhalten.
    const phase = ende*2*Math.PI/.048 + (s < g/2 ? 0 : .8);
    const vorn = probe === 5 ? stufe(.16,.08,ende) : 0;
    const welle = .0032*(krume([s,0,0],.021,41)-.5) + vorn*.0012*(1+Math.sin(phase));
    const rand = .0024*(krume([s,0,0],.005,48)-.5) + vorn*.0013*Math.cos(phase);
    for (const j of [4,5,6,7]) {
      const f = j === 5 || j === 6 ? 1 : .45;
      z[j] = raus(plus(plus(z[j],d,rand*frei*f),n,welle*frei*f),[haut],.003);
    }
    if (probe === 5) continue;
    // Kleine Flachsbüschel wachsen direkt aus der Bruchkante. Setzung
    // 0,55 mm am Ansatz, freie Länge 0,8 bis 2,6 mm.
    if (!frei || krume([s,0,0],.005,33) < .26) continue;
    const a = flor.P.length, l = .0008+.0018*krume([s,0,0],.008,87);
    const quer = eins(kreuz(d,n)); // Aussenseite wie die Blattkante
    flor.P.push(plus(z[5],quer,-.00028), plus(z[5],quer,.00028),
      plus(plus(plus(z[5],d,l),n,.0006),quer,rand));
    flor.F.push([a,a+1,a+2]);
    flor.karte.push([[s,0],[s+.00055,0],[s+.00028,l]]);
  }
  // Erst nach dem Formen beide Fusspunkte jedes Büschels auf die
  // fertige Blattkante legen. Breite 0,7–1 mm, Länge 1–2,7 mm
  // (Setzungen). Das freie Ende behält die Gewichte seines Ansatzes.
  if (probe === 5) for (let j = 0; j+1 < U.length; j++) {
    const { z,i } = U[j], s = i*g/Z, p = z[5];
    if (p[2] > .055 || krume([s,0,0],.005,33) < .22) continue;
    const quer = eins(sub(U[j+1].z[5],p)), d = eins(sub(p,z[4])), n = eins(ort(N,s));
    const breite = .0007+.0003*krume([s,0,0],.007,39);
    const lang = .001+.0017*krume([s,0,0],.008,87);
    const neigung = .0012*(krume([s,0,0],.006,48)-.5);
    const a = flor.P.length;
    flor.P.push(p,plus(p,quer,breite),plus(plus(plus(p,d,lang),n,.0006),quer,neigung));
    const q = [a,a+1,a+2], uv = [[s,0],[s+breite,0],[s,lang]];
    if (dot(kreuz(quer,d),n) < 0) { q.reverse(); uv.reverse(); }
    flor.F.push(q);
    flor.karte.push(uv);
  }
  const b = R[0].length, F = [], karte = []; for (let i = 0; i < Z; i++) for (let j = 0; j + 1 < b; j++) { F.push([i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1]); const u = [i, i + 1].map(q => q / Z * g); karte.push([[u[0], j * .006], [u[1], j * .006], [u[1], j * .006 + .006], [u[0], j * .006 + .006]]); }
  const wende = (o, L, j) => { const NO = normalen(o.F, o.P); let s = 0; L.forEach((i, e) => { s += dot(NO[e * b + j], ort(N, i / Z * g)); }); if (s < 0) { o.F.forEach(q => q.reverse()); o.karte.forEach(q => q.reverse()); } return o; };
  const FU = [], KU = []; for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < b; j++) { FU.push([i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1]); const u = [U[i].i, U[i + 1].i].map(q => q / Z * g); KU.push([[u[0], .1 + j * .006], [u[1], .1 + j * .006], [u[1], .106 + j * .006], [u[0], .106 + j * .006]]); }
  // Beide Stirnkanten des doppelt gelegten Leinens schliessen.
  for (const ab of [0, (U.length - 1) * b]) {
    for (const l of [[0, 1, 2, 8], [8, 2, 3], [8, 3, 4, 7], [7, 4, 5, 6]]) {
      const q = (ab ? l.reverse() : l).map(i => ab + i);
      FU.push(q);
      KU.push(q.map(i => [U[ab / b].z[i - ab][0], U[ab / b].z[i - ab][1]]));
    }
  }
  const o = verbinde([wende({ P: R.flat(), F, karte }, R.map((_, i) => i), 3), wende({ P: U.flatMap(e => e.z), F: FU, karte: KU }, U.map(e => e.i), 4)]);
  o.flor = flor;
  console.log('Hemdkragen', ring.length, 'Randecken,', (100 * g).toFixed(0), 'cm');
  o.knoepfe = [seite > 0 ? .013 : g - .013].map(s => { const i = Math.round(s / g * Z), p = R[i][3], n = eins(ort(N, s)), kn = knopf(plus(p, n, .0012), n); return { ...kn, P: kn.P.map(q => p.map((v, c) => v + .75 * (q[c] - v))) }; });
  return o;
}

/** Alle Teile wie `magdkleid`: Netze mit `lage`, Hände, Rückweg in die Standhaltung. */
export async function bewohnerkleid(name, ordner = 'assets/kleid/' + name, nacken = [], stofffall, probe = false) {
  const vierte = name === 'foerster' && !!probe, folge = vierte && probe === 5;
  const WESTE = name === 'wirt' || name === 'foerster', plan = BEWOHNER[name], T = folge ? { ...FARBEN[name], hose: '#382f26' } : FARBEN[name], s = await ladeSkelett(plan.skelett), t = traeger(s.orte, plan.koerper), m = t.mass = masse(s.orte), nr = s.nr, teile = new Map(), stand = (t.G = trenneBeine(t.P, t.G, m), s.haltung('Idle', .92)), dreh = (e, p, w) => [0, 1, 2].map(k => e.elements[k] * p[0] + e.elements[4 + k] * p[1] + e.elements[8 + k] * p[2] + e.elements[12 + k] * w);
  const hin = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr), p, 1)) }), her = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr).invert(), p, 1)) }), L = art => { const i = BEWOHNERLAGEN[name].findIndex(l => l[0] === art || art === 'Hose' && l[0] === 'Tweed'); if (i < 0) throw new Error(name + ': Stoff ' + art + ' fehlt'); return i; };
  const TUCH = Math.max(0, BEWOHNERLAGEN[name].findIndex(l => l[0] === 'Hemd')); // Flicken und Stiche; der Förster hat dafür nur sein Leinen
  /** `g` in der Bindepose; Normalen aus der Standhaltung, dort ist der Stoff glatt. `bruch` = Tiefenversatz hinter die Lage davor. */
  const lege = (teil, g, G, lage, farbe, bruch = 0) => { if (!g.F.length) return; fall?.lege?.(teil, g); const n = netz(g.P, g.F, g.karte, G, nr, farbe, { P: hin({ P: g.P, G }).P, zurueck: (v, i) => eins(dreh(mische(G[i], stand, nr).invert(), v, 0)) }), z = n.pos.length / 3; n.lage = Array.from({ length: z }, (_, i) => lage + (typeof bruch === 'function' ? bruch(n.pos.slice(3 * i, 3 * i + 3)) : bruch)); teile.set(teil, n); };
  /** Rund um den Schritt liegen in der Rechnung mehrere Lagen übereinander und werfen Beulen. Dort wird der Stoff geglättet und bleibt 6 mm vor dem Körper. */
  const glattSchritt = k => {
    const s = m.huefte - .13, b = her(k).P, w = b.map(p => .5 * Math.exp(-(((p[1] - s - .02) / .07) ** 2)) * stufe(.15, .06, Math.abs(p[0]))), K = hin({ P: t.P, G: t.G }).P, KN = normalen(t.F, K), nah = raster(K), N = k.P.map(() => new Set()); for (const q of k.F) q.forEach((a, e) => { const c = q[(e + 1) % q.length]; N[a].add(c); N[c].add(a); }); let P = k.P;
    for (let r = 0; r < 16; r++) P = P.map((p, i) => { if (w[i] < .02) return p; const g = [...N[i]], z = p.map((v, e) => v + w[i] * (g.reduce((x, j) => x + P[j][e], 0) / g.length - v)); if (r % 4 !== 3) return z; const [d, c] = nah(z, 1)[0], h = dot(sub(z, K[c]), KN[c]); return d < .04 && h < .006 ? plus(z, KN[c], .006 - h) : z; });
    return { ...k, P };
  };
  const fall = name === 'foerster' ? stofffall ?? liesFall(probe) : null;
  let aermelende, westenauflage;
  const flaeche = (teil, weit, runden, weg, forme, quelle, nachRand) => { let k = buegle(hin(quelle ?? lade(ordner, teil)), weit); if (forme) k = forme(k); if (teil === 'lederschuerze') k.G = beinleder(k); if (weg) { const b = her(k); k = schneide(k, (_, i) => weg([0, 1, 2].map(c => k.F[i].reduce((x, e) => x + b.P[e][c], 0) / k.F[i].length))); } if (teil === 'hose') k = glattSchritt(k); k = mitgezogen(k, glatterRand(k, runden));
    if (nachRand) k = nachRand(k);
    if (name === 'foerster' && teil === 'hemd') {
      // Erst nach dem Glätten einziehen, damit der Rand nicht wieder aufspringt.
      const b = her(k);
      aermelende = Math.max(...b.P.map(p => Math.abs(p[0])));
      // D1572: Nur im Ärmel die kurzen Knicke der alten Standpose
      // vor dem neuen Zuschnitt auf 4 mm (weiche Grenze) abflachen.
      const glatt = buegle(b, .004).P;
      const roh = b.P.map((p, i) => plus(p, sub(glatt[i], p), stufe(.31, .39, Math.abs(p[0]))));
      const P = aermelform(roh, t.P, m.elle, aermelende);
      const G = P.map(([x], i) => Math.abs(x) > aermelende - .115 ? unterarm(Math.sign(x)) : b.G[i]);
      k = hin({ ...b, P, G });
    }
    if (name === 'foerster' && teil === 'hose') {
      const b = her(k);
      const glatt = buegle(b, .0014).P;
      const roh = b.P.map((p, i) => plus(p, sub(glatt[i], p), stufe(.763, .617, p[1])));
      k = hin(schliesseHose({ ...b, P: hosenform(roh) }, m.bein, s.orte.get('calf_l')[1]));
    }
    // Die Auflagen entstehen erst auf dem gefallenen Tuch. Index und
    // Gewichte bleiben erhalten, die Nähte schwingen mit derselben Bahn.
    if (fall) k = fall(teil, k, { t, s, stand, bindung: her(k).P, aermelende });
    if (vierte && teil === 'hemd') {
      // Die Armkugel legt sich an den Deltamuskel. In der Bindepose
      // bis zu 11 mm Weite herausnehmen, mit 3 mm Auflage wie im Fall.
      // Das Schnittmuster der Weste stammt von der ursprünglichen
      // Armkugel. Deren Stützpunkte bestimmen die Eckenfolge im Backstand.
      const b = her(k), haut = { P: t.P, N: t.N }, N = normalen(b.F,b.P);
      westenauflage = b;
      const P = b.P.map((p,i) => {
        const a = Math.abs(p[0]);
        const druck = stufe(.203,.244,a)*stufe(.379,.279,a)*stufe(m.arm.y-.06,m.arm.y+.015,p[1]);
        if (!druck) return p;
        // Der Nahtkamm ist bereits im Faltenprofil enthalten.
        return raus(plus(p,N[i],-.011*druck),[haut],.003);
      });
      k = hin({ ...b, P });
    }
    k.N = normalen(k.F, k.P); k.nah = raster(k.P); k.ort = kartenflaeche(k, k.N); k.ringe = raender(k.F).map(r => ({ r, m: [0, 1, 2].map(c => r.reduce((x, e) => x + her({ P: [k.P[e]], G: [k.G[e]] }).P[0][c], 0) / r.length) })); return k; };
  /** Legt ein in der Standhaltung gerechnetes Stück auf die Fläche `k`. */
  const auf = (teil, g, k, lage, farbe, bruch) => { const G = g.P.map(p => gewichte(k.nah(p, 4), k.G)); lege(teil, her({ ...g, G }), G, lage, farbe, bruch); };
  const am = (k, u, v, h) => { const o = k.ort(u, v); return o && { p: plus(o.p, o.n, h), n: o.n }; }, knoepfe = [], faeden = [], hemdknoepfe = [], stiche = [], naehte = [];
  const strich = (k, a, b, breit = .008, dick = .0015, n = 14) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), q = [-d[1] / l, d[0] / l]; return stueck(k.ort, (s, f) => [a[0] + d[0] * f + q[0] * (s - .5) * breit, a[1] + d[1] * f + q[1] * (s - .5) * breit], () => dick, 1, n); };
  const haut = (g, k, lage, farbe, teil) => { g = verbinde(g.filter(e => e.F.length)); if (g.F.length) auf(teil, g, k, lage, farbe); };

  const guertel = (H, hose) => { // Über allem, was am Bund liegt: Leder folgt keiner Falte.
    const Hb = her(H), Ob = her(hose), y = m.bund - .006, spann = spannweite([...Hb.P, ...Ob.P].filter(p => Math.abs(p[1] - y) < .019 && Math.abs(p[0]) < .24)), ring = (h, w0, w1, z, dy = 0) => Array.from({ length: z + 1 }, (_, i) => { const w = w0 + (w1 - w0) * i / z, r = spann(y, w) + h; return { p: [Math.sin(w) * r, y + dy, .02 - Math.cos(w) * r], n: [Math.sin(w), 0, -Math.cos(w)] }; });
    const g = verbinde([band(ring(.0035, -Math.PI, Math.PI, 96), .036), band(ring(.0062, -.62, .04, 12), .034, .2)]), G = gewichteVon(g.P, t); lege('Guertel', g, G, L('Leder'), matt(T.guertel, .03, .45, 4));
    const schlaufen = verbinde([-.46, .46, 1.55, -1.55, Math.PI].map(w => { const r = spann(y, w), n = [Math.sin(w), 0, -Math.cos(w)]; return band([-.027, -.02, 0, .02, .027].map((d, i) => ({ p: [n[0] * (r + (i % 4 ? .0085 : .003)), y + d, .02 + n[2] * (r + (i % 4 ? .0085 : .003))], n })), .011); })); lege('Schlaufen', schlaufen, gewichteVon(schlaufen.P, t), L('Hose'), fHose(T.hose, !folge));
    if (name === 'foerster') {
      // Messingrahmen (Setzung 54 × 42 mm). Der Dorn liegt unter der
      // durchgezogenen Zunge und ragt nur am Loch bis zum Rahmen heraus.
      const o = ring(.01, 0, .001, 1)[0], punkt = (x, h, tief = 0) => ({
        p: [x - .01, y + h, o.p[2] - tief], n: o.n,
      });
      const rahmen = [[-.024, -.021], [.024, -.021], [.027, -.018], [.027, .018],
        [.024, .021], [-.024, .021], [-.027, .018], [-.027, -.018], [-.024, -.021]];
      const sch = verbinde([band(rahmen.map(([x, h]) => punkt(x, h)), .0045),
        band([punkt(.006, 0, .0036), punkt(.027, .001, .002)], .0032)]);
      lege('Schnalle', sch, gewichteVon(sch.P, t), L('Metall'), () => MESSING);
      const ende = verbinde([band([punkt(.008, 0, .001), punkt(-.014, 0, .002),
        punkt(-.027, 0, .004), punkt(-.036, 0, .002), punkt(-.046, 0, -.004)], .031),
        band([punkt(-.038, -.02, .001), punkt(-.038, -.014, .005),
          punkt(-.038, .014, .005), punkt(-.038, .02, .001)], .009)]);
      lege('Guertelende', ende, gewichteVon(ende.P, t), L('Leder'), matt('#473226', .019, .27, 8));
      return;
    }
    const o = ring(.0088, 0, .001, 1)[0], q = [1, 0, 0], stab = (a, b) => richteAus(band([a, b].map(([x, z]) => ({ p: plus(plus(o.p, q, x), [0, 1, 0], z), n: o.n })), .005), plus(o.p, o.n, .001)), sch = verbinde([stab([-.024, -.022], [.024, -.022]), stab([-.024, .022], [.024, .022]), stab([-.0225, -.024], [-.0225, .024]), stab([.0225, -.024], [.0225, .024]), stab([-.022, 0], [.02, .001])]); lege('Schnalle', sch, gewichteVon(sch.P, t), L('Metall'), () => MESSING);
  };
  const beinkleid = (H, breite) => {
    const O = flaeche('hose', name === 'foerster' ? .009 : .014, 8), f0 = fHose(T.hose, !folge);
    // D1575: Druckstellen auf der Vorderhose. Unregelmässig aufgehellte
    // Kuppen am Knie und schräg unter den Taschen, innen bleibt der Tweed dunkel.
    const f = name === 'foerster' ? (p, normal, i) => {
      const [x,y,z] = p, a = Math.abs(x), knie = s.orte.get('calf_l')[1];
      const feld = (u,v,b,h) => Math.exp(-(((a-u)/b)**2 + ((y-v)/h)**2));
      const rieb = stufe(.34,.72,krume(p,.047,16)) * .56 + .44;
      if (folge) {
        // Abrieb durch Knien und Reibung an den Faltengraten der
        // Vorderbahn. Setzungen in m und linearen Farbanteilen nach G150.
        // Aufgesetzte Teile haben keine Zuordnung zum Fall der Hose.
        const grat = O.kuppen?.[i] ?? 0;
        const kontakt = stufe(.055,-.032,z)*stufe(.028,.075,a)*stufe(.88,.81,y);
        const kniespiegel = feld(m.bein+.014,knie,.049,.048);
        const blank = kontakt*rieb*Math.max(kniespiegel,grat);
        return f0(p).map(c => c*1.87*(1-.12*stufe(.59,.82,y)+1.55*blank));
      }
      const vorne = stufe(.015,-.054,z);
      // Die Innenseite und die Partie direkt unter dem Gürtel bleiben
      // geschützt. Der Abrieb folgt dem schrägen Tascheneingriff.
      const last = vorne*rieb*(feld(.118,knie,.065,.069) + feld(.126,.66+.46*a,.048,.12)
        + .42*feld(.165,.746+.62*a,.042,.022));
      return f0(p).map(c => c*1.87*(1-.12*stufe(.59,.82,y)+(vierte ? 1.94 : 1.08)*last));
    } : f0;
    const Q = saum(O, .0024, .012); lege('Hose', her(Q), Q.G, L('Hose'), f, p => .3 * (name === 'schmiedin' ? stufe(.42, .5, p[1]) : stufe(.84, .9, p[1]))); // Nur hinter Hemd und Weste, sonst träte der Stiefel davor.
    if (breite) for (const { r, m: c } of O.ringe) if (c[1] < .3) auf('Umschlag' + (c[0] < 0 ? 'L' : 'R'), kantenband(O, r, (a, p) => { const w = .0022 * (krume(p, .02, 5) - .5), l = breite * (1 + .12 * (krume(p, .04, 8) - .5)); return breite > .02 ? [[.002, -.003], [-.003, 0], [-.002, .0055 + w], [.4 * l, .0068 + 2 * w], [l, .006 + w], [l + .002, .003], [l, .0006]] : [[-.0005, 0], [.001, .0014], [l, .0014], [l + .002, .0003]]; }), O, L('Hose'), p => f(p).map(v => v * (breite > .02 ? 1.12 : .85)));
    // Hosenschlitz, Eingriffe, Seitennaht
    const bund = m.bund - .02, un = m.huefte - .1;
    // Doppelter Tweed an der Schlitzkante, zur Schrittnaht läuft die Lage aus.
    const eingriffe = [-1, 1].map(v => strich(O, [v * .185, bund], [v * .238, un + .015], .011, .002, 10));
    if (name === 'foerster') {
      // D1572: Die Kartenachse läuft nach +x. In dieser Reihenfolge liegt
      // auch der umgeschlagene Rand von stueck ausserhalb des Übertritts.
      // Im Zwickel ist der Winkel der Hosenkarte mehrdeutig. Nur auf
      // der Vorderhose nach Breite und Höhe in der Bindepose zuschneiden.
      const P = her(O).P;
      const F = O.F.filter(q => q.every(i => P[i][2] < -.025 && Math.abs(P[i][0]) < .09));
      const vorn = kartenflaeche({ P: O.P, F, karte: F.map(q => q.map(i => P[i].slice(0, 2))) }, O.N);
      // Die hintere Mittelnaht liegt auf der Gesässfläche. Die geteilte
      // Winkelkarte der Beine springt dort um einen ganzen Umfang.
      const hinten = O.F.filter(q => q.every(i => P[i][2] > .04 && Math.abs(P[i][0]) < .08));
      const gesaess = kartenflaeche({ P: O.P, F: hinten, karte: hinten.map(q => q.map(i => P[i].slice(0, 2))) }, O.N);
      haut([strich({ ort: gesaess }, [0, un - .01], [0, bund], .006, .0023, 18)],
        O, L('Hose'), p => f(p).map(c => c * .56), 'Gesaessnaht');
      const ecke = (s, t) => [.003 - .032 * (1 - s) * (1 - .72 * stufe(.28, 0, t)), un - .012 + (bund - un + .012) * t];
      const dick = (s, t) => .0015 + .0035 * stufe(.56, 1, s) * stufe(0, .2, t);
      haut([stueck(vorn, ecke, dick, 5, 14)], O, L('Hose'), p => f(p).map(v => v * 1.08), 'Schlitz');
      haut(eingriffe, O, L('Hose'), p => f(p).map(v => v * 1.4), 'Taschenrand');
      haut([-1, 1].map(v => strich(O, [v * .179, bund], [v * .232, un + .015], .004, .0017, 10)),
        O, L('Hose'), p => f(p).map(c => c * .43), 'Eingriff');
      haut([strich({ ort: vorn }, [.005, un], [.005, bund], .003, .0016)], O, L('Hose'), p => f(p).map(v => v * .32), 'Schlitzkante');
    } else {
      haut([stueck(O.ort, (s, f) => [-.034 * s * (1 - .55 * stufe(.3, 0, f)), un + (bund - un) * f], () => .0022, 3, 10), ...eingriffe], O, L('Hose'), p => f(p).map(v => v * .9), 'Schlitz');
    }
    haut([-1, 1].map(v => strich(O, [4 + v + v * .135, .2], [4 + v + v * .135, un - .05], .007, vierte ? .0022 : .0012, 26)), O, L('Hose'), p => f(p).map(v => v * (name === 'foerster' ? (vierte ? .34 : .51) : .72)), 'Seitennaht'); return O;
  };
  const flicken = (O, liste) => liste.forEach(([u0, v0, b, h, ton, saat], i) => { const ecke = (s, f) => { const x = 2 * s - 1, y = 2 * f - 1, w = krume([x * 1.3, y * 1.3, saat], 1, 5) - .5; if (name === 'foerster') {
      const saum = .0016 * (krume([x, y, saat], .24, 7) - .5);
      return [u0 + b * (x * (1 - .13 * y * y + .09 * w) + .075 * y) + saum,
        v0 + h * (y * (1 - .08 * x * x) - .06 * x + .08 * w) - saum];
    }
    return [u0 + b * x * (1 + .1 * w) * (1 - .06 * y * y), v0 + h * y * (1 - .1 * w)]; };
    // D1574: Die Reparatur ist an den Stichen niedergedrückt. Zwischen
    // Naht und Kniespiegel steht der umgelegte Rand leicht auf.
    const abstand = (s, t) => 2 * Math.min(b * s, b * (1 - s), h * t, h * (1 - t));
    const foerster = name === 'foerster', knie = foerster ? s.orte.get('calf_l')[1] : 0;
    const dick = (s, t) => {
      const d = abstand(s, t);
      return .0015 + .0021 * stufe(0, .009, d) - .0014 * stufe(.01, .022, d);
    };
    const g = stueck(O.ort, ecke, foerster ? dick : () => .0026, 7, 8);
    if (!g.F.length) return;
    const farbe = matt(T.flick[ton], .025, .4, saat);
    const getragen = p => {
      const rieb = stufe(.35, .76, krume(p, .017, saat)) * stufe(.082, .022, Math.abs(p[1] - knie));
      return farbe(p).map(c => c * (.84 + .39 * rieb));
    };
    // Ein Wollrest, quer zum Fadenlauf eingesetzt. Helligkeit auf
    // das dunklere Tweedbild umrechnen wie bei der Vorderhose.
    if (foerster) g.karte = g.karte.map(q => q.map(([u,v]) => [v-v0, u0-u]));
    auf('Flicken' + i, g, O, foerster ? L('Tweed') : TUCH,
      foerster ? p => getragen(p).map(c => c * 1.87) : farbe);
    stiche.push(...(foerster ? flicknaht : naht)(O.ort, ecke, saat));
  });
  const stiefel = () => { const S = [-1, 1].map(v => schnuerstiefel(v, m.bein * v, name === 'alte' ? .92 : 1, name === 'alte', name === 'foerster')), h = m.fuss, G = P => P.map(p => { const c = p[0] < 0 ? '_l' : '_r', f = stufe(name === 'foerster' ? .162 : h + .1, h - .005, p[1]), b = f * stufe(-.045, -.1, p[2]); return [['calf' + c, 1 - f], ['foot' + c, f - b], ['ball' + c, b]].filter(e => e[1] > 1e-3).sort((a, d) => d[1] - a[1]); }); for (const [teil, art, farbe] of [['Stiefel', 'leder', name === 'foerster' ? kappe(matt(T.leder, .045, .36, 4)) : fLeder(T.leder)], ['Sohle', 'sohle', name === 'foerster'
    ? p => matt('#221e1a', .04, .35, 5)(p).map(c => c * (1 + 1.48 * stufe(-.007, -.003, p[1] - auflage(p[2]))))
    : matt('#2c251f', .04, .4, 5)], ['Senkel', 'senkel', matt(name === 'foerster' ? '#3d332b' : '#2d2721', .02, .3, 6)], ...(name === 'foerster' ? [['Oesenleiste', 'oesenleiste', leistenfarbe],
      ['Oesen', 'oesen', () => zu('#78694e')]] : [])]) { const g = verbinde(S.map(e => e[art])); lege(teil, g, G(g.P), teil === 'Oesen' ? L('Metall') : L('Leder'), farbe); } };
  /** Hemd mit Knopfleiste, Kragen und Ärmelabschluss. `spitz` = Tiefe des offenen Ausschnitts. */
  const hemd = (spitz, auszieh, fH) => {
    const H = flaeche('hemd', .012, 10, c => c[2] < .02 && Math.abs(c[0]) < (typeof auszieh === 'function' ? auszieh(c[1] - spitz) : auszieh * (c[1] - spitz)), name === 'foerster' ? glatteBrust : undefined);
    const Q = saum(H, .0016, name === 'foerster' ? .003 : .008);
    if (name === 'foerster') {
      // 9 mm Nahtzugabe unter dem Bund, keine zweite Stofflage bis zur Hand.
      const b = her(Q).P, ab = aermelende - MANSCHETTE + .009;
      const da = Q.F.map(q => q.some(e => Math.abs(b[e][0]) < ab));
      Q.F = Q.F.filter((_, i) => da[i]);
      Q.karte = Q.karte.filter((_, i) => da[i]);
    }
    lege('Hemd', her(Q), Q.G, 0, fH, p => {
      if (!WESTE && name !== 'schmiedin') return 0;
      // Im offenen Spalt darf der Tiefenversatz unter der Weste die
      // Knopfleiste nicht vor dem Hemd schweben lassen (lagenstoff.ts).
      const spalt = name === 'foerster' ? stufe(.037, .017, Math.abs(p[0])) * stufe(0, -.045, p[2]) : 0;
      return .3 * stufe(1.37, 1.3, p[1]) * stufe(m.schulter + .01, m.schulter - .03, Math.abs(p[0])) * (1 - spalt);
    });
    const hemdgarn = [];
    const oben = spitz + (name === 'foerster' ? -.004 /* endet unter dem Bund */ : .004), un = m.bund + .012, quer = name === 'foerster' ? -.006 : 0 /* Die linke Seite liegt oben, Knöpfe und Leiste sitzen neben der Mitte. */; haut([stueck(H.ort, (s, f) => [quer + (s - .5) * (name === 'foerster' ? .023 : .032), un + (oben - un) * f],
      (s,t) => {
        if (name !== 'foerster') return .0026 + .0006 * Math.abs(2*s-1);
        const grund = .0006 + .0013*stufe(.32,.92,s);
        if (!vierte) return grund;
        const ab = (oben-un)*(1-t) - .013;
        const zug = ab - .0886*Math.round(ab/.0886);
        return grund + .0018*stufe(.003,.019,Math.abs(zug))*stufe(.044,.018,Math.abs(zug))
          * (.35+.65*s)*(.72+.56*krume([s*.016,ab,0],.019,59));
      }, 4, vierte ? 62 : 30)], H, 0, p => fH(p).map(v => v * (name === 'foerster' ? .91 : 1.04)), 'Leiste');
    for (let y = oben - (name === 'foerster' ? .013 : .012); y > (name === 'schmiedin' ? 1.33 : name === 'foerster' ? un + .03 : un); y -= name === 'foerster' ? .0886 : .082) { const o = am(H, quer, y, name === 'foerster' ? .0019 : .003); if (o) {
      const g = knopf(o.p, o.n);
      if (name === 'foerster') {
        // 11 mm Hemdknopf (Setzung). Das Garn sitzt im vertieften
        // Spiegel der Scheibe und folgt derselben Leiste.
        const klein = p => plus(o.p, sub(p, o.p), .65);
        g.P = g.P.map(klein);
        const kreuz = faden(o.p, o.n);
        kreuz.P = kreuz.P.map(p => plus(klein(p), o.n, -.0003));
        hemdgarn.push(kreuz);
      }
      (T.hemdknopf ? hemdknoepfe : knoepfe).push(g);
    } }
    if (hemdgarn.length) auf('Hemdgarn', verbinde(hemdgarn), H, 0, () => zu('#534737'));
    // Kragen im Mass der Magd gerechnet und zurückgelegt.
    if (name === 'foerster') return { H, kragen: () => {
      const Hb = her(H), nah = raster(Hb.P), g = hemdbund(Hb, H.ringe, t, nacken, probe);
      const gewicht = p => gewichte(nah(p, 4), Hb.G);
      for (const e of ['Hemd', 'Weste']) { const n = teile.get(e); n.idx = saumRein(n); }
      lege('Hemdkragen', g, g.P.map(gewicht), 0, fH);
      if (folge) {
        // Blattreihen 4–7 einschliesslich aller Faseransätze vor
        // Meshopt schützen. UV in m wie in hemdbund, vor der Kachelung.
        const blatt = teile.get('Hemdkragen');
        blatt.fest = Uint8Array.from(blatt.lage, (_,i) => {
          const v = blatt.uv[2*i+1];
          return +(v > .121 && v < .145 && blatt.pos[3*i+2] < .07);
        });
      }
      if (g.flor.F.length) {
        const G = g.flor.P.map((p,i) => gewicht(folge ? g.flor.P[i-i%3] : p));
        lege('Kragenfasern', g.flor, G, 0, p => fH(p).map(c => 1.26*c));
      }
      for (const k of g.knoepfe) hemdknoepfe.push({ ...k, P: hin({ P: k.P, G: k.P.map(gewicht) }).P });
    } };
    const K = KRAGENMASS[name], M = .034, zur = p => [p[0] / K.m, p[1] - K.dy, M + (p[2] - M) / K.m], aus = p => [p[0] * K.m, p[1] + K.dy, M + (p[2] - M) * K.m], Hb = her(H), f = { P: Hb.P.map(zur), N: normalen(Hb.F, Hb.P) }; return { H, kragen: weitere => { const kr = hemdkragen([f, ...weitere.map(w => { const b = her(w); return { P: b.P.map(zur), N: normalen(b.F, b.P) }; })], f, K), g = { ...kr, P: kr.P.map(aus) }; const offen = hebeKragen(g, ['Hemd', 'Leiste', 'Weste'].map(e => teile.get(e)).filter(Boolean)); if (offen) console.log('Kragen: noch', offen, 'Ecken davor'); for (const e of ['Hemd', 'Weste']) { const n = teile.get(e); if (n) n.idx = saumRein(n); } lege('Hemdkragen', g, gewichteVon(g.P, t), 0, p => fH(p).map(v => v * 1.03)); } };
  };

  const westenstiche = [];
  if (name === 'bursche') {
    const fH = p => { const c = matt(T.hemd, .07, .2, 6)(p), fleck = stufe(.6, .85, krume(p, .06, 21)) * stufe(1.25, 1, p[1]); return mischeFarbe(c, ERDE.map(v => v * 1.3), .22 * fleck); }, { H, kragen } = hemd(1.352, .42, fH); kragen([]); const O = beinkleid(H, .034); guertel(H, O);
    for (const { r, m: c } of H.ringe) if (Math.abs(c[0]) > .3) auf('Aermel' + (c[0] < 0 ? 'L' : 'R'), kantenband(H, r, (a, p, l) => { const w = .0035 * (krume(p, .022, 5) - .5), g = .046 * (1 + .1 * Math.sin(2 * Math.PI * l + 1)); return [[.004, -.004], [-.004, 0], [-.0035, .007 + w], [.012, .0115 + 2 * w], [.026, .0095 - w], [.028, .0075], [.029, .0095 + w], [g, .0085 + w], [g + .003, .004], [g, .0008]]; }), H, 0, p => fH(p).map(v => v * 1.05));
    const tasche = (s, f) => [-.112 + .05 * (2 * s - 1), 1.178 + .115 * f - .014 * (1 - Math.abs(2 * s - 1)) * (1 - f)]; haut([stueck(H.ort, tasche, (s, f) => .0024 + .0035 * Math.sin(Math.PI * s) * stufe(.2, .9, f), 8, 9), stueck(H.ort, (s, f) => [-.112 + .051 * (2 * s - 1), 1.273 + .018 * f], () => .0062, 8, 1)], H, 0, p => fH(p).map(v => v * .97), 'Brusttasche');
    flicken(O, [[5.03, .68, .026, .024, 0, 3], [2.985, .655, .02, .015, 1, 5], [5.018, .43, .046, .078, 1, 7], [2.972, .375, .034, .038, 1, 9]]); stiefel();
  } else if (name === 'foerster') {
    // D1353: verwaschenes Leinen, darüber eine gewalkte Wollweste mit Stehkragen, Holzknöpfen und Flicken auf der linken Brust.
    // D1575/4: Alterung im Raum der Bindepose, unabhängig von der Garnkachel.
    const leinen = zu(T.hemd);
    const fH = p => {
      const ab = stufe(m.hand - .135, m.hand - .04, Math.abs(p[0]));
      const mitte = stufe(.09, .06, Math.abs(p[0])) * stufe(0, -.03, p[2])
        * stufe(1.45, 1.42, p[1]) * stufe(.95, 1, p[1]);
      const grund = leinen.map(v => v * (1 + .21 * mitte - .08 * ab));
      if (!vierte) return grund;
      if (folge) {
        // Setzung: sanfte Vergilbung über 95 und 180 mm. Die Armlochnaht
        // schattet nur durch ihr Relief, ohne dunkles Band in der Färbung.
        const druck = stufe(.005,.001,Math.abs(Math.abs(p[0]+.006)-.0115))*mitte;
        const alt = stufe(.19,.89,.6*krume(p,.18,38)+.4*krume(p,.095,57));
        return grund.map((v,i) => v * (1-[.022,.066,.136][i]*alt) * (1-.13*druck));
      }
      const fleck = stufe(.39,.8,.68*krume(p,.054,57)+.32*krume(p,.021,25));
      const naht = stufe(.009,.002,Math.abs(armloch(p[0],p[1],m)))*stufe(m.arm.y-.129,m.arm.y-.068,p[1]);
      return grund.map((v,i) => v * (1-[.037,.111,.227][i]*fleck) * (1-.32*naht));
    };
    const { H, kragen } = hemd(1.453, HEMDAUSSCHNITT, fH),
      O = beinkleid(H, 0),
      // D1405: Das Armloch endet auf der Schulter statt 3 cm davor. Die Westenschulter war 46 statt 39 cm breit.
      W = (() => { // D1407: eigene Fläche nach dem Bild, siehe `foersterschnitt.mjs`
        const Hb = westenauflage ?? her(H), arm = g => g.reduce((x, [b, w]) => x + (/arm|hand/.test(b) ? w : 0), 0), st = [...Hb.P.filter((p, i) => Math.abs(p[0]) < .2 && arm(Hb.G[i]) < .5), ...t.P.filter((p, i) => Math.abs(p[0]) < .2 && arm(t.G[i]) < .5)].filter(p => p[1] > .84 && p[1] < 1.56), alt = lade(ordner, 'weste'), nah = raster(alt.P);
        const roh = schulterrand(westenform(st, p => gewichte(nah(p, 6), alt.G)));
        // Der geschlossene Gürtel und die Lederschlaufen stehen unter
        // dem Saum vor. Der Filz fällt aussen darüber (Setzung 15 mm
        // einschliesslich Schlaufe), sonst schattet die Schlaufe ihn ab.
        const y = m.bund - .006;
        const bund = spannweite([...Hb.P, ...her(O).P].filter(p => Math.abs(p[1] - y) < .019 && Math.abs(p[0]) < .24));
        roh.P = roh.P.map(([x, h, z]) => {
          const anteil = stufe(.082, .027, Math.abs(h - y));
          if (!anteil) return [x, h, z];
          const w = Math.atan2(x, .02 - z), r = Math.hypot(x, z - .02);
          const mehr = anteil * Math.max(0, bund(y, w) + .015 - r);
          return [x + mehr * Math.sin(w), h, z - mehr * Math.cos(w)];
        });
        const vorHemd = k => ({ ...k, P: k.P.map(p => {
          const schulter = stufe(1.39, 1.44, p[1]) * stufe(.112, .155, Math.abs(p[0]));
          return raus(p, [H], .0065 + .003 * stufe(1.41, 1.44, p[1]) - .004 * schulter);
        }) });
        // Der Tascheneingriff sitzt unterhalb der Gürtelschlaufen.
        // Nach dem Glätten in derselben Standpose über die Hose legen.
        // 2 mm Taschenrand + 4,2 mm Filz + 5,8 mm Bewegungsspiel (Setzung).
        const vorTasche = k => ({ ...k, P: k.P.map(p => {
          const anteil = stufe(y + .052, y, p[1]) * stufe(.068, .135, Math.abs(p[0]));
          return anteil ? plus(p, sub(raus(p, [O], .012), p), anteil) : p;
        }) });
        const k = flaeche('weste', .03, 10, null, vorHemd, roh, vorTasche);
        k.tuch = roh.tuch;
        return k;
      })();
    // Ein Filzton auf beiden Seiten, auch unter Streiflicht. Keine
    // eingebrannte Lichtquelle am Rücken. Bildmittel aus D1406.
    const filz = matt(T.weste, .05, .14, 5);
    // D1574: Auch auf dunklem Filz soll das Relief oberhalb der
    // Tonwertanhebung des Lagenstoffs bleiben. Gleiche Setzung ringsum.
    const fW = p => filz(p).map(v => v * 3.6);
    // D1406: Auf der Schulter zöge die Karte aus Winkel und Höhe die Fasern lang, dort liegt sie von oben. Der Übergang fällt im Filz nicht auf.
    const NW = normalen(W.F, W.P), oben = q => q.reduce((s, i) => s + NW[i][1], 0) / q.length > .5;
    const WK = { ...W, karte: W.karte.map((_, f) => oben(W.F[f])
      ? W.F[f].map(i => [SCHULTER + W.P[i][0], 1.3 + W.P[i][2]]) : W.tuch[f]) };
    const Q = saum(WK, .0042, .006); lege('Weste', her(Q), Q.G, L('Filz'), fW); kragen([]);
    guertel(H, O);
    // Der Kartenstoss des Filzes liegt genau auf der Rückennaht.
    // In der Bindepose quer über beide Bahnen projizieren.
    {
      const P = her(W).P, F = W.F.filter(q => q.every(i => P[i][2] > .07 && Math.abs(P[i][0]) < .07));
      const ort = kartenflaeche({ P: W.P, F, karte: F.map(q => q.map(i => P[i].slice(0, 2))) }, W.N, .014);
      // Aufgeworfene Naht mit abgeriebenem Grat. Die Flanken tragen
      // denselben Filz wie die beiden Bahnen (Breite 11 mm, Setzung).
      const naht = stueck(ort, (s, t) => [.011 * (s - .5), .945 + .487 * t],
        s => .0006 + .0034 * Math.sin(Math.PI * s), 2, 36);
      haut([naht], W, L('Filz'), p => fW(p).map(c => c * (1 + 1.35 * stufe(.005, .001, Math.abs(p[0])))), 'Rueckennaht');
    }
    for (const v of [-1, 1]) {
      const g = manschette(t.P, v, aermelende);
      lege('Manschette' + (v < 0 ? 'L' : 'R'), richteAus(g, g.innen), g.G, 0, p => fH(p).map(c => c * .98));
    }
    // D1572: Am Armloch genügt der 4,2 mm dicke, nach innen gelegte
    // Filzsaum. Die zweite Borte ragte über die Schulter hinaus.
    W.ringe.sort((a, b) => b.r.length - a.r.length);
    auf('Westenkante0', kantenband(W, W.ringe[0].r, () => [[-.001, -.002], [-.0016, .0008],
      [.001, .0022], [.0065, .0019], [.008, .0002]], 4), W, L('Filz'), fW);
    { const s = stehkragen(W, W.ringe[0].r, her(W).P); auf('Westenkragen', s, W, L('Filz'), p => fW(p).map(v => v * 1.02)); }
    const kante = v => { const R = W.ringe.flatMap(e => e.r).map(i => W.P[i]).filter(p => p[2] < 0 && Math.sign(p[0]) === v && Math.abs(p[0]) < .13).map(p => [p[1], Math.atan2(p[0], -(p[2] - .02)) * .165]); return y => { let a = 0, u = 0; for (const [h, w] of R) { const g = Math.exp(-(((h - y) / .012) ** 2)); a += g; u += g * w; } return u / a; }; }, rechts = kante(1);
    for (const y of WESTENMASS.knoepfe) { const o = am(W, rechts(y) + .017, y, .001); if (o) { knoepfe.push(knopf(o.p, o.n)); faeden.push(faden(o.p, o.n)); } }
    // D1406: Knopflöcher auf der anderen Vorderkante, ein dunkler Schlitz im Filz.
    { const links = kante(-1); haut(WESTENMASS.knoepfe.slice(0, 6).map(y => strich(W, [links(y) - .012, y], [links(y) - .034, y + .001], .0028, .0017, 4)), W, L('Filz'), p => fW(p).map(v => v * .49), 'Knopfloecher'); }
    // Die äussere Taschenecke liegt höher. Die festgenähten Enden
    // halten die doppelte Leiste, ihre freie Oberkante steht etwas auf.
    haut([-1, 1].map(v => stueck(W.ort, (s, f) => [
      v * .161 + .079 * (s - .5),
      1.098 + .031 * (f - .5) + .011 * v * (s - .5) - .003 * Math.sin(s * Math.PI),
    ], (s, f) => .0026 + .004 * f * Math.sin(s * Math.PI), 10, 4)),
    W, L('Filz'), p => fW(p).map(v => v * 1.28), 'Leistentaschen');
    { // Schräger Brustflicken in der Vorderansicht. Karte aus Breite und Höhe.
      const Wb = her(W).P, F = W.F.filter(q => q.every(e => Wb[e][2] < -.02 && Wb[e][0] < -.03)), vorn = kartenflaeche({ P: W.P, F, karte: F.map(q => q.map(e => [Wb[e][0], Wb[e][1]])) }, W.N), ecke = (s, f) => { const x = 2 * s - 1, y = 2 * f - 1; const rand = .002 * (krume([x, y, 0], .32, 8) - .5);
        return [-.124 + .022 * x + .006 * y + rand, 1.417 + .020 * y - .004 * x - rand]; }, g = stueck(vorn, ecke, () => .0028, 6, 7); auf('Westenflicken', g, W, 0, matt('#544a42', .02, .4, 3)); westenstiche.push(...flicknaht(vorn, ecke, 3)); }
    const saumfarbe = fHose(T.hose);
    for (const v of [-1, 1]) {
      const g = umschlag(v, m.bein);
      lege('Umschlag' + (v < 0 ? 'L' : 'R'), richteAus(g, g.innen), g.P.map(() => schienbein(v)), L('Hose'),
        p => saumfarbe(p).map(c => c * (1.04 + .28 * stufe(.163, .191, p[1]))));
    }
    flicken(O, [[5.0, .5, .043, .055, 0, 3], [3.0, .5, .02, .02, 1, 5]]); stiefel();
  } else if (name === 'schmiedin') {
    // D1354: Arbeitshemd mit hochgekrempelten Ärmeln, darüber die Lederschürze an zwei genieteten Trägern, der Bindriemen vorn verknotet.
    const fH = p => { const c = matt(T.hemd, .06, .26, 6)(p), hell = stufe(.5, .82, krume(p, .07, 11)), russ = stufe(.6, .86, krume(p, .05, 23)); return mischeFarbe(mischeFarbe(c, zu('#4e5055'), .35 * hell), RUSS, .4 * russ); }, { H, kragen } = hemd(1.392, .5, fH), O = beinkleid(H, .012);
    for (const { r, m: c } of H.ringe) if (Math.abs(c[0]) > .3) auf('Aermel' + (c[0] < 0 ? 'L' : 'R'), kantenband(H, r, (a, p, l) => { const w = .0035 * (krume(p, .022, 5) - .5), g = .05 * (1 + .1 * Math.sin(2 * Math.PI * l + 1)); return [[.004, -.004], [-.004, 0], [-.0035, .007 + w], [.012, .0115 + 2 * w], [.026, .0095 - w], [.028, .0075], [.029, .0095 + w], [g, .0085 + w], [g + .003, .004], [g, .0008]]; }), H, 0, p => fH(p).map(v => v * 1.04));
    const S0 = flaeche('lederschuerze', .016, 6), fS = p => { const c = matt(T.schurz, .06, .4, 4)(p), schurf = stufe(.52, .8, .6 * krume(p, .05, 8) + .4 * krume(p, .017, 3)), russ = stufe(.55, .85, krume(p, .08, 19)), rand = stufe(.5, .4, p[1]); return mischeFarbe(mischeFarbe(c, zu('#3b2c22'), .38 * schurf), RUSS, .45 * russ + .2 * rand * krume(p, .03, 7)); };
    const Q = saum(S0, .0026, .01); lege('Schurz', her(Q), Q.G, L('Leder'), fS); kragen([]);
    const vorn = her(S0).P, oben = SCHURZ.taille + SCHURZ.hoch * SCHURZ.masche, ecke = v => vorn.reduce((b, p) => { const w = 2 * p[1] + v * p[0]; return p[2] < 0 && (!b || w > b[0]) ? [w, p] : b; }, null)[1];
    // Träger: vom Latz neben dem Kragen über die Schulter, hinten gekreuzt bis zum Bindriemen.
    const Hb = her(H), hemdb = { P: Hb.P, N: normalen(Hb.F, Hb.P) }, nahH = raster(Hb.P), traeger = [-1, 1].map(v => { const e = ecke(v), wege = [[e[0] * .86, e[1] - .045, e[2]], [e[0] * .87, e[1], e[2]], [v * .112, oben + .05, -.08], [v * .11, 1.44, -.045], [v * .106, 1.462, .02], [v * .098, 1.44, .08], [v * .055, 1.36, .12], [0, 1.26, .125], [-v * .055, 1.16, .115], [-v * .1, SCHURZ.taille + .004, .1]];
      let G0 = Array.from({ length: 64 }, (_, i) => kurve(wege, i / 63 * (wege.length - 1))); const S1 = her(S0), Sb = { P: S1.P, N: normalen(S1.F, S1.P) }; for (let r = 0; r < 9; r++) { G0 = G0.map((p, i) => i && i < 63 ? p.map((c, k) => .5 * c + .25 * (G0[i - 1][k] + G0[i + 1][k])) : p); G0 = G0.map((p, i) => { const auflage = i < 9 ? Sb : hemdb, n = (auflage.nah ??= raster(auflage.P))(p, 5); let s = 0, h = 0, N = [0, 0, 0]; for (const [d, j] of n) { const w = 1 / (d + .004); s += w; h += w * dot(sub(p, auflage.P[j]), auflage.N[j]); N = plus(N, auflage.N[j], w); } return plus(p, eins(N), (i < 9 ? .0045 : v > 0 ? .0045 : .006) - h / s); }); }
      return G0.map((p, i) => { const f = i < 9 ? Sb : hemdb, N = f.nah(p, 6).reduce((s, [, j]) => plus(s, f.N[j]), [0, 0, 0]); return { p, n: eins(N) }; }); });
    const riemen = [...traeger.map((l, i) => band(l, .036, .1 * i))]; { // Bindriemen um die Taille, vorn rechts der Mitte geknotet, zwei Enden hängen.
      const y = SCHURZ.taille - .012, Sh = her(S0).P, spann = spannweite([...Hb.P, ...Sh, ...her(O).P].filter(p => Math.abs(p[1] - y) < .026 && Math.abs(p[0]) < .27)), an = (w, h, dy = 0) => { const r = spann(y, w) + h; return { p: [Math.sin(w) * r, y + dy, .02 - Math.cos(w) * r], n: [Math.sin(w), 0, -Math.cos(w)] }; }; riemen.push(band(Array.from({ length: 97 }, (_, i) => an(-Math.PI + i / 96 * 2 * Math.PI, .003, .0015 * Math.sin(3 * i / 15))), .024, .3));
      const w0 = -.36, k = an(w0, .008), ende = (dx, l, s) => band(Array.from({ length: 15 }, (_, i) => { const f = i / 14, q = [k.p[0] + dx * f + .004 * Math.sin(5 * f + s), y - .008 - l * f, k.p[2]], g = Sh.reduce((b, p) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]) + (p[2] > 0 ? 9 : 0); return d < b[0] ? [d, p] : b; }, [9, q])[1]; return { p: [q[0], q[1], Math.min(k.p[2] + .012, g[2] - .006 - .002 * Math.sin(6 * f + s))], n: eins([.12 * Math.sin(4 * f + s), 0, -1]) }; }), .02, .35);
      riemen.push(ende(-.03, .23, 0), ende(.022, .3, 2), band(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * 2 * Math.PI; return { p: plus(plus(k.p, [0, 1, 0], .014 * Math.sin(a)), k.n, .007 * Math.cos(a) + .003), n: eins(plus([0, Math.sin(a), 0], k.n, Math.cos(a))) }; }), .024, .4)); }
    const R = verbinde(riemen); lege('Riemen', R, gewichteVon(R.P, t), L('Leder'), p => fS([p[0], p[1], p[2]]).map(v => v * 1.12));
    { const nieten = traeger.map(l => { const { p, n } = l[4]; return knopf(plus(p, n, .0012), n); }), g = verbinde(nieten); lege('Nieten', g, gewichteVon(g.P, t), L('Metall'), () => zu('#8f8168')); }
    flicken(O, [[5.0, .3, .03, .03, 1, 3]]); stiefel();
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
  const kn = verbinde(knoepfe), grund = teile.get(WESTE ? 'Weste' : name === 'alte' ? 'Jacke' : 'Hemd'); if (kn.F.length) { const P = []; for (let i = 0; i < grund.steh.length; i += 3) P.push(grund.steh.slice(i, i + 3)); const ecken = P.map((_, i) => [0, 1, 2, 3].map(k => [[...nr].find(([, v]) => v === grund.gel[4 * i + k])?.[0], grund.gew[4 * i + k]]).filter(e => e[1] > 1e-3)), k = { nah: raster(P), G: ecken }; auf('Knoepfe', kn, k, L('Leder'), () => zu(T.knopf)); if (faeden.length) auf('Knopffaeden', verbinde(faeden), k, 0, () => zu(T.garn).map(v => v * .3)); }
  if (hemdknoepfe.length) { const g = verbinde(hemdknoepfe), n = teile.get('Hemd'), P = []; for (let i = 0; i < n.steh.length; i += 3) P.push(n.steh.slice(i, i + 3)); const namen = [...nr.keys()]; auf('Hemdknoepfe', g, { nah: raster(P), G: P.map((_, i) => [0, 1, 2, 3].map(q => [namen[n.gel[4 * i + q]], n.gew[4 * i + q]]).filter(e => e[1] > 1e-3)) }, L('Leder'), () => zu(T.hemdknopf)); }
  if (westenstiche.length) { const n = teile.get('Weste'), P = []; for (let i = 0; i < n.steh.length; i += 3) P.push(n.steh.slice(i, i + 3)); const namen = [...nr.keys()]; auf('Westenstiche', verbinde(westenstiche), { nah: raster(P), G: P.map((_, i) => [0, 1, 2, 3].map(q => [namen[n.gel[4 * i + q]], n.gew[4 * i + q]]).filter(e => e[1] > 1e-3)) }, 0, () => zu(T.garn)); }
  if (stiche.length) { const k = teile.get(name === 'alte' ? 'Rock' : 'Hose'), P = []; for (let i = 0; i < k.steh.length; i += 3) P.push(k.steh.slice(i, i + 3)); const namen = [...nr.keys()], G = P.map((_, i) => [0, 1, 2, 3].map(q => [namen[k.gel[4 * i + q]], k.gew[4 * i + q]]).filter(e => e[1] > 1e-3)); auf('Stiche', verbinde(stiche), { nah: raster(P), G }, TUCH, () => zu(T.garn)); }
  const posiere = n => { const aus = { pos: [], nor: [], idx: n.idx }; for (let i = 0; i < n.pos.length / 3; i++) { const e = new Array(16).fill(0); for (let k = 0; k < 4; k++) { const w = n.gew[4 * i + k]; if (w) stand[n.gel[4 * i + k]].elements.forEach((v, q) => { e[q] += v * w; }); } const f = { elements: e }; aus.pos.push(...dreh(f, n.pos.slice(3 * i, 3 * i + 3), 1)); aus.nor.push(...eins(dreh(f, n.nor.slice(3 * i, 3 * i + 3), 0))); } return aus; };
  return { teile, falten: fall?.backe ? await fall.backe() : fall?.bild, haende: haende(t.koerper, s, name === 'bursche' || name === 'schmiedin' ? m.elle - .02 : m.hand - .05), orte: s.orte, posiere, traeger: t };
}
