/**
 * D772: Menschenkopf auf dem Grundnetz von MPFB (CC0), Form aus dem Gesichtslöser (`gesicht/`, D779). Saubere Vierecke um Augen, Nase und Mund statt der
 * Splitter der verringerten Studie. Studie und Grundnetz teilen dieselbe UV-Aufteilung: Darüber findet jede Ecke ihren alten Ort,
 * Hals, Gewichte, Porenrelief, Haar und Brauen wandern mit.
 * `formeKopf` rechnet in mm (x rechts, y hoch, z vorn, Ursprung zwischen den Hornhäuten), `baueKopf` liefert Meter mit vorn −z.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { KRANZ } from './haarbau.mjs';

export const MPFB = process.env.MPFB ?? join(homedir(), 'Library/Application Support/Blender/5.2/extensions/user_default/mpfb/data');
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- Grundnetz und Formziele
export function lade() {
  const V = [], T = [], F = [], FT = [], G = []; let g = '';
  for (const z of readFileSync(join(MPFB, '3dobjs/base.obj'), 'utf8').split('\n')) {
    const w = z.trim().split(/\s+/);
    if (w[0] === 'v') V.push(w.slice(1, 4).map(Number)); else if (w[0] === 'vt') T.push(w.slice(1, 3).map(Number)); else if (w[0] === 'g') g = w[1];
    else if (w[0] === 'f') { const e = w.slice(1).map(x => x.split('/').map(v => +v - 1)); F.push(e.map(x => x[0])); FT.push(e.map(x => x[1])); G.push(g); }
  }
  return { V, T, F, FT, G };
}
const puffer = new Map();
function ziel(name) {
  if (!puffer.has(name)) puffer.set(name, new Map(gunzipSync(readFileSync(join(MPFB, 'targets', name + '.target.gz'))).toString().split('\n').map(z => z.trim().split(/\s+/)).filter(w => w.length === 4 && w[0][0] !== '#').map(w => [+w[0], w.slice(1).map(Number)])));
  return puffer.get(name);
}
export const plus = (V, name, t) => { for (const [i, d] of ziel(name)) for (let k = 0; k < 3; k++) V[i][k] += t * d[k]; };

/**
 * Figuren mit gelöstem Kopf, gewählt mit `FIGUR=<name>` beim Aufruf (D779, D920). Der Plan formt Ohr, Mundhöhle und Lidziele des Grundkörpers, die Kopfform
 * selbst kommt aus dem Gesichtslöser (`tools/gesicht`): ein Ort in mm je Ecke des Grundnetzes. `iris`: Farben am Vorbild gemessen. `haar`: Abweichungen von der Frisur der Brachgängerin (`FRISUR` in `haarbau.mjs`).
 */
export const FIGUREN = {
  brachgaengerin: { alt: .55, geschlecht: 'female', kraft: 'averagemuscle', gewicht: 'averageweight', netz: 'assets/kopf/brachgaengerin.json', iris: { innen: [104, 84, 52], aussen: [76, 76, 67], leder: [138, 122, 114] },
    // Haarlinie aus beiden Bildern gemessen (D922): 15 mm höher als im alten Zielbild, in der Mitte ein leichter Spitz. Haar liegt flach zurück, wenige lose Strähnen hinter dem Ohr.
    zeichnung: 1.6, haar: { foto: 3, rein: true, gewellt: .8, angleichen: 'braun', auslauf: 1, dicht: 70, zipfel: 18, /* D1341, nur für die Einzelsträhnen */ unten: [2, 12], brauen: { je: 13 }, bild: { farbe: .4 }, schlaefe: 72, schlaefbis: 108, kappe: .2, stapel: .5, hub: .6, voll: .55, welle: .6, je: 7, ab: .4, lang: .65, kraus: 70, wickel: 72, faden: 8, vorohr: 0, licht: .78, zacken: 1.8, ohr: 9, scheitel: 3, luft: 2.5, ansatz: [[0, 77, -13], [7, 79, -16], [13, 80, -18], [20, 78, -20], [28, 75, -21], [37, 71, -22], [43, 65, -24], [50, 59, -27], [55, 53, -30], [59, 44, -34], [62, 32, -39], [65, 22, -44], [67, 15, -49], [68, 10, -55], [70, 3, -60], [72, -8, -66]],
      // Seit das Haar flach anliegt, hing der Knoten im Profil 1 bis 2 cm frei hinter dem Kopf.
      knoten: { mass: [1.1, 1.1, 1.12], schub: [0, .014, -.008] } } },
  // D1343: dieselbe Herkunft wie die Brachgängerin, als Mann: Augen, Narbe und Frisur gleich, eigenes Gesicht mit Stoppeln.
  brachgaenger: { alt: .55, geschlecht: 'male', kraft: 'averagemuscle', gewicht: 'averageweight', netz: 'assets/kopf/brachgaenger.json', halskorn: .6, stich: [.92, .66, .57], iris: { innen: [104, 84, 52], aussen: [76, 76, 67], leder: [138, 122, 114] },
    bart: true, stoppelhell: 1.1, zeichnung: 1.3, get haar() { return FIGUREN.brachgaengerin.haar; } },
  magd: { alt: .62, geschlecht: 'female', kraft: 'averagemuscle', gewicht: 'averageweight', netz: 'assets/kopf/magd.json', iris: { innen: [92, 58, 28], aussen: [58, 40, 24], leder: [134, 118, 110] },
    // Haar streng zurück, wenig Welle, graue Strähnen, grosser Knoten auf Augenhöhe. Ansatz an beiden Bildern gemessen, wie `ANSATZ` in `haarbau.mjs`.
    mimik: ['Lippen', 'Offen', 'Rund'], haar: { foto: 3, brauen: { je: 12 }, bild: { farbe: .6, ton: [1.05, 1, .92] }, kappe: .16, stapel: .45, hub: .5, voll: .5, welle: .42, je: 11, ab: .42, lang: .6, kraus: 150, wurzel: .16, ruhig: .7, ohr: 9, grau: .5, knotenton: .62, wickel: 72, faden: 13, dicht: 90, silber: 30, auslauf: 1, gewellt: 1, angleichen: 1, anliegend: 1, licht: .66, zacken: 2.6, scheitel: 3, luft: 0, ansatz: [[0, 72, -7], [15, 72, -9], [30, 68, -12], [41, 63, -16], [50, 56, -21], [56, 42, -24], [60, 29, -27], [63, 16, -32], [65, 3, -41], [67, -9, -56]], knoten: { mass: [1.05, 1.05, 1.1], schub: [0, .034, .004] } } },
  // D929: noch ohne eigene Kleidung und Körper. `kranz` = kurzes Haar (`haarkurz.mjs`), sonst Frisur mit Knoten.
  bursche: { alt: .1, geschlecht: 'male', kraft: 'averagemuscle', gewicht: 'averageweight', netz: 'assets/kopf/bursche.json', mimik: ['Offen', 'Rund'], halskorn: .45, straehnen: 21, stich: [.95, .7, .59], ohr: { 'trans-down': 0.35, 'wing-incr': 0.92, 'scale-vert-decr': 0.44 }, iris: { innen: [98, 101, 97], aussen: [60, 62, 60], leder: [146, 128, 120] },
    halskante: true, haar: { strich: 'foto', foto: 3, rein: true, brauen: { anliegen: .85, grau: false }, kranz: [[60, -21], [77, -21], ...KRANZ.slice(2)], quelle: [[-172, 72], [165, 66]], zug: [-.8, 0, -.3], seitlich: .3, lang: [.064, .027, .013, .015], stand: [.033, .010, .004, .003], wirr: .42, legen: .45, stirn: 5, fransen: 1, luecken: 70, schlaefe: .3, grau: [0, 0], kuehl: [1, 1, 1], ton: .7, lagen: { grund: [600, .12, .74, [0, 1], 1.35], mitte: [570, .55, .9, [0, 1, 3], 1.05], deck: [470, .95, 1, [0, 3, 1, 3], .95], einzeln: [170, 1.25, 1, [5, 6], .7] }, saum: 370, scheitel: 120, ansatz: [[0, 79, -12], [14, 78, -12], [28, 75, -15], [42, 69, -21], [53, 62, -28], [61, 53, -35], [65, 43, -39], [67, 28, -40], [70, 19, -49], [70, 4, -54], [71, -11, -57], [71, -19, -62]] } }, // Spitzen gemessen, Wurzeln 5 mm darüber
  wirt: { alt: .75, geschlecht: 'male', kraft: 'averagemuscle', gewicht: 'maxweight', netz: 'assets/kopf/wirt.json', mimik: ['Offen', 'Rund'], halskorn: .3, stich: [.88, .62, .54], ohr: { 'trans-down': 0.41, 'wing-incr': 0.97, 'scale-vert-incr': 0.05 }, iris: { innen: [84, 63, 47], aussen: [60, 47, 38], leder: [150, 130, 120] },
    halskante: true, stoppelhell: 1.1, haar: { strich: 'foto', brauen: true, foto: 3, kranz: [[60, -20], [77, -20], [83, -11], [103, -10], [108, -14], [113, -17], [119, -26], [130, -37], [152, -45], [180, -48]], /* bis ans Ohr, darüber stand ein kahler Bogen; dahinter höher als `KRANZ`, sonst hing seitlich am Hals ein Zöpfchen */ ansatz: [[0, 88, -20], [14, 88, -22], [28, 85, -34], [42, 79, -45], [53, 72, -58], [61, 64, -61], [65, 49, -51], [66, 34, -43], [68, 21, -44], [70, 11, -48], [73, -3, -55], [74, -16, -58]] } }, // gemessen: Geheimratsecken bis 6 cm hinter die Pupille
  // D1353, D1354: Vorlagen vom 26.12.2026.
  foerster: { roete: 1, handalt: .9, alt: .78, geschlecht: 'male', kraft: 'averagemuscle', gewicht: 'averageweight', netz: 'assets/kopf/foerster.json', mimik: ['Offen', 'Rund'], halskorn: .5, iris: { innen: [120, 122, 118], aussen: [78, 82, 82], leder: [146, 128, 118] }, halskante: true, haarkanal: [1, 1, 1] /* Die Kinnhaare sind fast weiss: Die Haarfarbe der Figur ist deshalb hell, der Ton steckt in den Eckfarben. */, vollbart: { farbe: .6, ton: .46, kuehl: [1.06, 1, .97] }, haarton: [1.8, 1.55],
    haar: { strich: 'foto', foto: 3, brauen: { je: 22 }, kranz: [[60, -20], [77, -20], [83, -11], [103, -10], [108, -14], [113, -17], [119, -26], [130, -37], [152, -45], [180, -48]], lang: [.058, .04, .024, .018], stand: [.03, .017, .007, .004], legen: .15, wirr: .95, fransen: 1, stirn: 5, luecken: 110, grundton: 1.7 /* Graues, lichtes Haar: Der dunkle Grund stand als schwarze Löcher darin */, farbe: .6, ton: .18, kuehl: [1.04, 1, 1] /* D1402: im weissen Licht der Vorlage gemessen, Grün zu Rot war .65 statt .86 */, grau: [.4, .85], lagen: { grund: [400, .12, .74, [0, 1], 1.35], mitte: [480, .55, .9, [0, 1, 3], 1.05], deck: [400, .95, 1, [3, 4, 0, 4], .9], einzeln: [280, 1.6, 1, [5, 6], .75] }, saum: 340, scheitel: 60, ansatz: [[0, 92, -38], [17, 89, -38], [31, 86, -46], [46, 79, -57], [59, 68, -68], [66, 47, -62], [69, 26, -56], [69, 8, -56], [71, -11, -54], [70, -20, -52]] } }, // Ansatz von Hand auf den Fotos gesetzt und über die Kameras auf den Kopf geworfen
  schmiedin: { roete: 1, alt: .4, geschlecht: 'female', kraft: 'averagemuscle', gewicht: 'maxweight', netz: 'assets/kopf/schmiedin.json', mimik: ['Offen', 'Rund'], halskorn: .4, halskante: true, haarkanal: [.66, .6, .54], handhell: 1.3, einseitig: [[55, -90, -29, 24], [52, -34, -8, 26]], iris: { innen: [72, 46, 26], aussen: [42, 28, 20], leder: [146, 128, 120] }, haarton: [1.8, 1.55],
    haar: { foto: 3, brauen: { je: 16, grau: false }, bild: { farbe: .6, ton: [.9, 1, 1.18] /* D1402: Vorlage ist fast unbunt */ }, kappe: .16, stapel: .8, wild: 1.8 /* D1402: abstehende Einzelsträhnen gegen die Magd */, hub: 2.1, voll: .9, welle: 1.05, abstand: .0087, je: 12, ab: .42, lang: .65, kraus: 40 /* D1402: Die krausen Karten standen seitlich als schwarze Haken ab; abstehendes Haar kommt von den Einzelsträhnen */, wurzel: .16, ruhig: .5, ohr: 9, grau: .55, knotenton: .8, wickel: 72, faden: 13, dicht: 90, silber: 40, auslauf: 1, gewellt: 1, angleichen: 1, anliegend: 1, licht: .66, zacken: 2.6, scheitel: 3, luft: 0, ansatz: [[0, 65, -9], [12, 64, -9], [24, 62, -11], [36, 57, -15], [48, 48, -22], [57, 37, -27], [61, 25, -30], [64, 13, -35], [67, -1, -40], [69, -15, -43], [70, -24, -46]], knoten: { mass: [1.2, 1.2, 1.2], schub: [0, .008, .006] } } }, // Ansatz mit Spitze in der Mitte, wie beim Förster gemessen
  alte: { alt: 1, geschlecht: 'female', kraft: 'averagemuscle', gewicht: 'averageweight', netz: 'assets/kopf/alte.json', mimik: ['Offen', 'Rund'], halskorn: .45, zeichnung: 1, stich: [.95, .685, .58], ohr: { 'trans-down': 0.37, 'wing-incr': 0.72, 'scale-vert-incr': 0.01 }, iris: { innen: [104, 98, 88], aussen: [82, 76, 70], leder: [153, 132, 122] },
    haar: { foto: 3, /* keine Brauenhärchen: Im Foto liegt die dünne Braue flach an (D1238) */ bild: { farbe: .8, ton: [1.05, 1, .93] }, hell: 1, nacken: .45, kappe: .16, stapel: .45, hub: .55, voll: .5, welle: .5, je: 11, ab: .42, lang: .6, kraus: 80, wurzel: .16, ruhig: .7, ohr: 9, saum: 110, scheitel: 3, luft: 0, ansatz: [[0, 84, -14], [14, 83, -15], [28, 80, -20], [42, 77, -27], [51, 71, -32], [58, 59, -34], [63, 47, -36], [65, 36, -38], [68, 26, -42], [70, 12, -50], [72, -3, -54], [73, -17, -57]], knoten: { mass: [1, 1, 1.05], schub: [0, .02, .004] } } },
};
export const NAME = process.env.FIGUR ?? 'brachgaengerin', FIGUR = FIGUREN[NAME]; assert(FIGUR, 'Unbekannte Figur ' + NAME);
/** Ecken, an denen zwei Bildinseln zusammenstossen: Lidkante (Gesicht/Lidtasche) und Lippenlinie (Gesicht/Mundhöhle). */
function saum(n) {
  const wo = u => u[0] > .63 && u[1] > .14 ? 'gesicht' : u[0] > .7 ? 'mund' : u[0] < .16 ? 'lid' : 'hals', an = new Map();
  for (const f of n.koerper) n.F[f].forEach((i, j) => (an.get(i) ?? an.set(i, new Set()).get(i)).add(wo(n.T[n.FT[f][j]])));
  const mit = (a, b) => [...an].filter(([, s]) => s.has(a) && s.has(b)).map(([i]) => i); n.insel = f => wo(n.T[n.FT[f][0]]);
  n.lidkante = mit('gesicht', 'lid').filter(i => Math.abs(n.P[i][0]) > .05); /* Am Nacken stösst eine Ecke in der Körpermitte an beide Bildinseln, bei der Alten galt sie als Lidwinkel. */ n.lippen = mit('gesicht', 'mund'); assert(n.lidkante.length > 40 && n.lippen.length > 20, 'Säume im Grundnetz');
}
/** Kopfform für einen Plan. Ergebnis: `P` in mm, `koerper` die Flächennummern von Kopf, Hals und Ausschnitt. */
export function formeKopf(plan = FIGUR) {
  const n = lade(); for (const [a, t] of [['young', 1 - plan.alt], ['old', plan.alt]]) { plus(n.V, `macrodetails/caucasian-${plan.geschlecht}-${a}`, t); plus(n.V, `macrodetails/universal-${plan.geschlecht}-${a}-${plan.kraft}-${plan.gewicht}`, t); }
  const e = new Set(n.F.filter((_, i) => n.G[i] === 'joint-l-eye').flat()), L = [0, 0, 0]; for (const i of e) for (let k = 0; k < 3; k++) L[k] += n.V[i][k] / e.size;
  const s = n.massstab = 31 / Math.abs(L[0]); n.P = n.V.map(v => [v[0] * s, (v[1] - L[1]) * s, (v[2] - L[2] - .12) * s]);
  n.koerper = n.F.map((_, i) => i).filter(i => n.G[i] === 'body' && n.F[i].every(j => n.P[j][1] > -262 && Math.abs(n.P[j][0]) < 125));
  if (plan.netz) for (const [i, p] of Object.entries(JSON.parse(readFileSync(plan.netz, 'utf8')).P)) n.P[i] = p;
  // Der Löser lässt die Ohren aus (die Google-Fläche hat keine brauchbaren), sie lagen flach am Kopf. `ohr` = Anteile der Ohrformen von MPFB, an der Vorderansicht gemessen (D929).
  for (const [name, t] of Object.entries(plan.ohr ?? {})) for (const s of ['l', 'r']) for (const [i, d] of ziel(`ears/${s}-ear-${name}`)) n.P[i] = n.P[i].map((v, k) => v + t * n.massstab * d[k]);
  saum(n); return n;
}

// ---- Unterteilung nach Catmull und Clark. Alte Ecken behalten ihre Nummer, dann folgen Kanten- und Flächenmitten.
export function teile(F, X, weich = true) {
  const d = X[0].length, K = new Map(), sl = (a, b) => a < b ? a * 1e6 + b : b * 1e6 + a, mitte = F.map(q => Array.from({ length: d }, (_, k) => q.reduce((s, i) => s + X[i][k], 0) / q.length));
  F.forEach((q, f) => q.forEach((a, j) => { const b = q[(j + 1) % q.length], k = sl(a, b); (K.get(k) ?? K.set(k, { a, b, f: [] }).get(k)).f.push(f); }));
  const aus = X.map(p => [...p]), kid = new Map(), grad = new Map(), an = i => grad.get(i) ?? grad.set(i, { r: [], e: [], f: [] }).get(i);
  F.forEach((q, f) => q.forEach(i => an(i).f.push(f)));
  for (const [k, e] of K) {
    an(e.a).e.push(e); an(e.b).e.push(e); if (e.f.length === 1) { an(e.a).r.push(e.b); an(e.b).r.push(e.a); }
    kid.set(k, aus.length); aus.push(X[e.a].map((v, j) => weich && e.f.length === 2 ? (v + X[e.b][j] + mitte[e.f[0]][j] + mitte[e.f[1]][j]) / 4 : (v + X[e.b][j]) / 2));
  }
  if (weich) for (const [i, g] of grad) {
    const p = X[i], n = g.f.length; if (g.r.length) { if (g.r.length === 2) aus[i] = p.map((v, j) => .75 * v + .125 * (X[g.r[0]][j] + X[g.r[1]][j])); continue; }
    aus[i] = p.map((v, j) => (g.f.reduce((s, f) => s + mitte[f][j], 0) / n + 2 * g.e.reduce((s, e) => s + (X[e.a][j] + X[e.b][j]) / 2, 0) / g.e.length + (n - 3) * v) / n);
  }
  const ab = aus.length; aus.push(...mitte); const kante = (a, b) => kid.get(sl(a, b)), neu = F.flatMap((q, f) => q.map((a, j) => [a, kante(a, q[(j + 1) % q.length]), ab + f, kante(q[(j + q.length - 1) % q.length], a)]));
  return { X: aus, F: neu, kante, ab };
}
const eckennormalen = (F, P) => { const N = P.map(() => [0, 0, 0]); for (const q of F) { const n = kreuz(sub(P[q[2]], P[q[0]]), sub(P[q[3]], P[q[1]])); for (const i of q) for (let k = 0; k < 3; k++) N[i][k] += n[k]; } return N; };

/** Augapfel: Halbmesser 12,2 mm wie beim Menschen, Mitte auf Pupillenhöhe. Gesucht ist nur die Tiefe, in der die Lidkanten 0,4 mm davor anliegen, ohne dass die Kugel durchstösst. */
function augapfel(n, seite) {
  const RA = 12.2, cx = 31 * seite, r = n.lidkante.map(i => n.P[i]).filter(p => Math.abs(p[0] - cx) < 10.5); let best = [9e9]; // Die Lidwinkel liegen neben der Kugel, innen sitzt das Tränenwärzchen.
  for (let z = -19; z <= -8; z += .1) { const v = r.reduce((a, p) => { const d = Math.hypot(p[0] - cx, p[1], p[2] - z) - RA - .4; return a + (d < 0 ? 9 : 1) * d * d; }, 0) / r.length; if (v < best[0]) best = [v, z]; }
  return { mitte: [cx, 0, best[1]], radius: RA, streuung: Math.sqrt(best[0]) };
}
/** Weitere Formen im Kopfnetz neben `Lidschluss`: Blick (Ausschlag `BLICK` Grad) und Ausdrücke aus den Mimikzielen von MPFB, Anteile je Ziel. */
export const MIMIK = ['BlickSeite', 'BlickHoch', 'Laecheln', 'Ernst', 'Sorge', ...(FIGUR.mimik ?? [])], BLICK = 12;
const AUSDRUCK = {
  Laecheln: { 'mouth-corner-puller': .5, 'eye-left-slit': .18, 'eye-right-slit': .18 },
  Ernst: { 'eyebrows-left-down': .6, 'eyebrows-right-down': .6, 'mouth-compression': .3, 'eye-left-slit': .15, 'eye-right-slit': .15 },
  Sorge: { 'eyebrows-left-inner-up': .7, 'eyebrows-right-inner-up': .7, 'mouth-depression': .25 },
  // Sprechen (D934): Der Kiefer geht beim lautesten A rund 9 mm auf, bei O und U kommen die Lippen vor.
  Offen: { 'mouth-open': .3 }, Rund: { 'mouth-pursing': .6, 'mouth-protusion': .35 },
  Lippen: { 'mouth-compression': .45 }, /* Doppelt so stark und breit gezogen sah es wie Schmunzeln aus (D934). */ // zusammengepresst, bevor die Magd antwortet (D920)
};
export const SPIELORT = p => [-p[0] / 1000, 1.6524 + p[1] / 1000, -.076 - p[2] / 1000];

/** Findet zu einer UV-Stelle Ort und Gewichte im alten Netz gleicher Aufteilung. */
function nachUv(alt) {
  const R = 160, gitter = new Map(); for (let t = 0; t < alt.idx.length; t += 3) { const u = [0, 1, 2].map(k => [alt.uv[2 * alt.idx[t + k]], alt.uv[2 * alt.idx[t + k] + 1]]), lo = [0, 1].map(k => Math.floor(R * Math.min(...u.map(v => v[k])))), hi = [0, 1].map(k => Math.floor(R * Math.max(...u.map(v => v[k])))); if (hi[0] - lo[0] > 20 || hi[1] - lo[1] > 20) continue; for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) (gitter.get(x * 1000 + y) ?? gitter.set(x * 1000 + y, []).get(x * 1000 + y)).push(t); }
  return ([u, v]) => {
    let best = null; const X = Math.floor(u * R), Y = Math.floor(v * R); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of gitter.get((X + i) * 1000 + Y + j) ?? []) {
      const e = [0, 1, 2].map(k => alt.idx[t + k]), [a, b, c] = e.map(q => [alt.uv[2 * q], alt.uv[2 * q + 1]]), D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-14) continue;
      const p = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / D, q = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / D, fehl = Math.max(0, -p, -q, p + q - 1); if (!best || fehl < best.fehl) best = { fehl, e, w: [1 - p - q, p, q] }; if (!fehl) return best;
    }
    return best && best.fehl < 1.5 ? best : null;
  };
}

/**
 * Baut den Kopf an die Stelle des alten. `alt` ist das Kopfnetz der Studie (Meter, vorn −z).
 * `verschiebe(p)` trägt Haar und Brauen der Studie auf den neuen Kopf.
 */
export function baueKopf(alt, plan = FIGUR) {
  const n = formeKopf(plan), suche = nachUv(alt), uv = i => [n.T[i][0], 1 - n.T[i][1]], altort = b => [0, 1, 2].map(k => b.e.reduce((s, e, j) => s + b.w[j] * alt.pos[3 * e + k], 0));
  // Je Ecke der alte Ort über die UV; unterhalb des Kiefers geht der neue Hals in den alten über, an dem Jacke und Kapuze sitzen.
  const uvVon = new Map(); for (const f of n.koerper) n.F[f].forEach((i, j) => { if (!uvVon.has(i) || n.insel(f) === 'gesicht') uvVon.set(i, uv(n.FT[f][j])); });
  const P = n.P.map(SPIELORT), daheim = new Map(); let ohne = 0;
  for (const [i, u] of uvVon) { const b = suche(u); if (!b) { ohne++; continue; } const q = altort(b), hinten = stufe(-20, -70, n.P[i][2]); daheim.set(i, { q, b }); const w = stufe(1.548 + .02 * hinten, 1.512, P[i][1]); P[i] = P[i].map((v, k) => v + w * (q[k] - v)); }
  assert(ohne < 20, 'Ecken ohne Gegenstück in der Studie: ' + ohne);
  const augen = [-1, 1].map(s => augapfel(n, s)), zuPlan = P.map(p => [...p]);
  // Lidschluss aus den Ausdruckszielen, danach auf die Kugel gelegt: Ein geschlossenes Lid liegt dem Auge an.
  const lidweg = new Map(); for (const s of ['left', 'right']) for (const [i, d] of ziel(`expression/units/caucasian/eye-${s}-closure`)) lidweg.set(i, d.map(v => v * n.massstab));
  const kugel = (p, luft) => { for (const a of augen) { const d = sub(p, a.mitte), l = laenge(d); if (l < a.radius + luft && d[2] > -4) return a.mitte.map((v, k) => v + d[k] / l * (a.radius + luft)); } return p; };
  const RUHE = 0; // Die Messpunkte sind schon die Ruhelage. Die Unterteilung zieht die Kante noch rund 0,7 mm vom Auge weg, die Vorgaben liegen deshalb enger als im Zielbild (D778).
  for (const [i, d] of lidweg) { const zu = kugel(n.P[i].map((v, k) => v + d[k]), .45), off = kugel(n.P[i].map((v, k) => v + RUHE * d[k]), .3), w = SPIELORT(off).map((v, k) => v - SPIELORT(n.P[i])[k]); if (!uvVon.has(i)) continue; P[i] = P[i].map((v, k) => v + w[k]); zuPlan[i] = SPIELORT(zu); }
  const formen = MIMIK.map(name => { const X = P.map(p => [...p]); if (name === 'BlickHoch') for (const i of lidweg.keys()) X[i] = X[i].map((v, k) => v - .25 * (zuPlan[i][k] - v)); // Das Oberlid folgt dem Blick.
    for (const [z, t] of Object.entries(AUSDRUCK[name] ?? {})) for (const [i, d] of ziel('expression/units/caucasian/' + z)) { const w = t * n.massstab / 1000; X[i][0] -= w * d[0]; X[i][1] += w * d[1]; X[i][2] -= w * d[2]; } return X; });
  // Unnötiges fällt weg: tiefe Lidtaschen und die Mundhöhle hinter den Lippen.
  const lippenZ = Math.min(...n.lippen.map(i => n.P[i][2])), flaechen = n.koerper.filter(f => { const z = Math.min(...n.F[f].map(i => n.P[i][2])), art = n.insel(f); return art === 'lid' ? n.F[f].some(i => n.lidkante.some(j => laenge(sub(n.P[i], n.P[j])) < 2.4)) : art === 'mund' ? z > lippenZ - 3 : plan.haar?.kranz || !n.F[f].every(i => { const [, y, t] = n.P[i]; return y > 88 || t < -95 && y > 5; }); }); // Scheitel und Hinterkopf liegen unter der Haarkappe. Kurzes Haar hat keine, dort trägt die Kopfhaut den dunklen Grund (D929).
  const F = flaechen.map(f => n.F[f]), FU = flaechen.map(f => n.FT[f]), U = n.T.map((_, i) => uv(i)), a1 = teile(F, P), z1 = teile(F, zuPlan), u1 = teile(FU, U, false), a2 = teile(a1.F, a1.X), z2 = teile(z1.F, z1.X), N = eckennormalen(a2.F, a2.X), NZ = eckennormalen(z2.F, z2.X), F2 = formen.map(X => { const a = teile(F, X), b = teile(a.F, a.X); return { X: b.X, N: eckennormalen(b.F, b.X) }; });
  // Fein nur, wo die Kante es braucht: sichtbares Gesicht und Ohr mit Kanten über 3 mm.
  const fein = flaechen.map((f, q) => { const p = n.F[f].map(i => n.P[i]), m = [0, 1, 2].map(k => p.reduce((s, v) => s + v[k] / 4, 0)), kante = Math.max(...p.map((v, j) => laenge(sub(v, p[(j + 1) % 4])))); return n.insel(f) === 'gesicht' && m[2] > -62 && m[1] < 74 && m[1] > -122 && kante > (Math.abs(m[0]) < 34 && m[1] > -95 && m[1] < 26 ? 3.2 : 5.4); });
  const kantenfein = new Set(); F.forEach((q, f) => { if (fein[f]) q.forEach((a, j) => kantenfein.add(a1.kante(a, q[(j + 1) % 4]))); });
  const aus = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [], lid: [], lidn: [], mimik: [], mimikn: [] }, merk = new Map(), gewicht = i => daheim.get(i)?.b;
  const quelle = new Map(); F.forEach(q => q.forEach(i => quelle.set(i, [i]))); F.forEach((q, f) => { q.forEach((a, j) => quelle.set(a1.kante(a, q[(j + 1) % 4]), [a, q[(j + 1) % 4]])); quelle.set(a1.ab + f, q); });
  const ecke = (i, u) => {
    const s = i + '/' + u; if (merk.has(s)) return merk.get(s); const nr = aus.pos.length / 3; merk.set(s, nr);
    const p = a2.X[i], z = z2.X[i], no = eins(N[i]), nz = eins(NZ[i]), g = new Map(); aus.pos.push(...p); aus.nor.push(...no); aus.uv.push(...u1.X[u]); aus.far.push(...(u1.X[u][0] > .7 && u1.X[u][1] > .862 ? [.42, .26, .26] : [1, 1, 1])); /* Innenseite der Lippen im Schatten */ aus.lid.push(...sub(z, p)); aus.lidn.push(...sub(nz, no)); for (const f of F2) { aus.mimik.push(...sub(f.X[i], p)); aus.mimikn.push(...sub(eins(f.N[i]), no)); }
    for (const q of quelle.get(i)) { const b = gewicht(q); if (!b) continue; b.e.forEach((e, j) => { for (let k = 0; k < 4; k++) g.set(alt.gel[4 * e + k], (g.get(alt.gel[4 * e + k]) ?? 0) + Math.max(0, b.w[j]) * alt.gew[4 * e + k]); }); }
    const v = [...g].sort((a, b) => b[1] - a[1]).slice(0, 4), su = v.reduce((a, b) => a + b[1], 0); assert(su > 0, 'Ecke ohne Gewicht'); for (let k = 0; k < 4; k++) { aus.gel.push(v[k]?.[0] ?? 0); aus.gew.push((v[k]?.[1] ?? 0) / su); } return nr;
  };
  F.forEach((q, f) => {
    const w = FU[f], m = [a1.ab + f, u1.ab + f]; if (fein[f]) { q.forEach((a, j) => { const v = (j + 3) % 4, k1 = [a1.kante(a, q[(j + 1) % 4]), u1.kante(w[j], w[(j + 1) % 4])], k0 = [a1.kante(q[v], a), u1.kante(w[v], w[j])], e = [ecke(a, w[j]), ecke(...k1), ecke(...m), ecke(...k0)]; aus.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]); }); return; }
    const ring = []; q.forEach((a, j) => { ring.push(ecke(a, w[j])); const k = a1.kante(a, q[(j + 1) % 4]); if (kantenfein.has(k)) ring.push(ecke(k, u1.kante(w[j], w[(j + 1) % 4]))); });
    if (ring.length === 4) aus.idx.push(ring[0], ring[1], ring[2], ring[0], ring[2], ring[3]); else { const c = ecke(...m); ring.forEach((a, j) => aus.idx.push(c, a, ring[(j + 1) % ring.length])); }
  });
  // Verschiebung alter Punkte: gewichtetes Mittel über die nächsten Ecken des alten Kopfs, am Hals null.
  const paare = [...daheim].filter(([i]) => n.P[i][1] > -150).map(([i, { q }]) => ({ q, d: sub(a2.X[i], q), z: [z2, ...F2].flatMap(f => sub(f.X[i], a2.X[i])) }));
  const ZELLE = .008, zelle = v => Math.floor(v / ZELLE) + 256, gitter = new Map(); for (const o of paare) { const k = (zelle(o.q[0]) * 512 + zelle(o.q[1])) * 512 + zelle(o.q[2]); (gitter.get(k) ?? gitter.set(k, []).get(k)).push(o); }
  const verschiebe = p => {
    const nah = [], nimm = o => { const d = Math.hypot(o.q[0] - p[0], o.q[1] - p[1], o.q[2] - p[2]); if (nah.length < 8 || d < nah[nah.length - 1][0]) { let i = nah.length; while (i && nah[i - 1][0] > d) i--; nah.splice(i, 0, [d, o]); if (nah.length > 8) nah.pop(); } }, g = p.map(zelle);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const o of gitter.get(((g[0] + a) * 512 + g[1] + b) * 512 + g[2] + c) ?? []) nimm(o);
    if (nah.length < 8 || nah[7][0] > ZELLE) { nah.length = 0; paare.forEach(nimm); } // weit vom Kopf oder Rand der Zelle: alle prüfen
    let W = 0; const d = [0, 0, 0], z = new Array(3 + 3 * MIMIK.length).fill(0), r = nah[0][0] + .0015; for (const [l, o] of nah) { const g = Math.exp(-((l / r) ** 2)); W += g; for (let k = 0; k < 3; k++) d[k] += g * o.d[k]; for (let k = 0; k < z.length; k++) z[k] += g * o.z[k]; } const m = z.map(v => v / W); return { ort: p.map((v, k) => v + d[k] / W), lid: m.slice(0, 3), mimik: m.slice(3) }; };
  return { netz: aus, augen: augen.map(a => ({ mitte: SPIELORT(a.mitte), radius: a.radius / 1000, streuung: a.streuung })), verschiebe, plan: n, lidkante: n.lidkante.map(i => ({ i, p: a2.X[i], zu: z2.X[i] })), lippen: n.lippen.map(i => ({ p: a2.X[i], weg: F2.flatMap(f => sub(f.X[i], a2.X[i])) })), rest: n.rest };
}

/**
 * D934: Dunkle Mundhöhle und obere Zahnreihe hinter den Lippen, gewölbt wie sie. Beide stehen fest am Schädel: Beim Sprechen geht nur der Kiefer.
 * Ohne sie sähe man durch den offenen Mund in den leeren Kopf. UV zeigt auf einen Punkt im Augenweiss, die Farbe steht in den Ecken.
 */
export function baueMund(lippen, gelenk, uv = [.12, .5]) {
  const aus = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [], lid: [], lidn: [], mimik: [], mimikn: [] }, leer = new Array(3 * MIMIK.length).fill(0);
  const halb = Math.max(...lippen.map(({ p }) => Math.abs(p[0]))), y0 = lippen.reduce((s, { p }) => s + p[1], 0) / lippen.length, vorn = Math.min(...lippen.map(({ p }) => p[2])), hinten = Math.max(...lippen.map(({ p }) => p[2]));
  const winkel = s => lippen.reduce((m, l) => l.p[0] * s > m.p[0] * s ? l : m).weg; // Der Rand der Höhle geht mit dem Mundwinkel, sonst stäche er beim Lächeln durch.
  const flaeche = (breit, spalten, reihen, tiefe, farbe, schale = false) => { const ab = aus.pos.length / 3;
    reihen.forEach((dy, r) => { for (let c = 0; c <= spalten; c++) { const w = 2 * c / spalten - 1, rand = schale && Math.abs(w) === 1, u = schale && !rand ? w * 1.2 : w, x = u * breit, k = x / halb; aus.pos.push(x, y0 + (rand ? .3 * dy : dy), vorn + (hinten - vorn) * k * k + (rand ? .0012 : tiefe)); aus.nor.push(...eins([(schale ? -.7 : .7) * u, 0, -1])); aus.uv.push(...uv); aus.far.push(...farbe(r, c, Math.abs(u))); aus.gel.push(gelenk, 0, 0, 0); aus.gew.push(1, 0, 0, 0); aus.lid.push(0, 0, 0); aus.lidn.push(0, 0, 0); aus.mimik.push(...(rand ? winkel(Math.sign(w)) : leer)); aus.mimikn.push(...leer);
      if (r && c) { const q = ab + r * (spalten + 1) + c, o = q - spalten - 1; aus.idx.push(o - 1, o, q, o - 1, q, q - 1); } } }); };
  flaeche(halb * .99, 8, [.011, -.002, -.015], .011, () => [.10, .035, .035], true); // Seitlich bis an die Lippen: Schräg von der Seite sah man sonst am Rand vorbei.
  // Zähne: oben Zahnfleisch, zur Seite dunkler, jede zweite Spalte eine Fuge.
  flaeche(halb * .68, 12, [.004, .0005, -.0055], .0072, (r, c, u) => { const h = .72 * (c % 2 ? 1 : .78) * (1 - .6 * u); return r ? [.92 * h, .98 * h, h] : [.5 * h, .2 * h, .2 * h]; });
  return aus;
}

/**
 * Beide Augäpfel als Netz: vordere Kugelschale mit vorgewölbter Hornhaut, dazu der Tränenfilm auf der Unterlidkante. UV 0 … 1 deckt `2 · halb` mm um die Pupille,
 * der Tränenfilm liest den Punkt `nass`. `gelenk` ist das Gewicht des Kopfs.
 */
const drehe = ([x, y, z], seite, hoch) => { const a = seite * Math.PI / 180, b = hoch * Math.PI / 180, z1 = z * Math.cos(b) + y * Math.sin(b), y1 = y * Math.cos(b) - z * Math.sin(b); return [x * Math.cos(a) + z1 * Math.sin(a), y1, z1 * Math.cos(a) - x * Math.sin(a)]; };
export function baueAugen(kopf, gelenk, { halb = 13, nass = [.02, .02] } = {}) {
  const aus = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [], lid: [], lidn: [], mimik: [], mimikn: [] }, leer = new Array(3 * MIMIK.length).fill(0), setze = (p, n, uv, lid = [0, 0, 0], mimik = leer, mimikn = leer) => { aus.mimik.push(...mimik); aus.mimikn.push(...mimikn); aus.pos.push(...p); aus.nor.push(...n); aus.uv.push(...uv); aus.far.push(1, 1, 1); aus.gel.push(gelenk, 0, 0, 0); aus.gew.push(1, 0, 0, 0); aus.lid.push(...lid); aus.lidn.push(0, 0, 0); return aus.pos.length / 3 - 1; };
  for (const a of kopf.augen) {
    const R = a.radius, RINGE = [0, .08, .16, .24, .32, .4, .46, .52, .6, .72, .9, 1.12, 1.35], SEG = 24, rand = .0061, H = Math.sqrt(R * R - rand * rand), r0 = .0081, z0 = H - Math.sqrt(r0 * r0 - rand * rand), ab = aus.pos.length / 3;
    // Hornhaut: engere Kugel (8,1 mm) durch den Rand der Iris, weich in die Lederhaut überführt.
    const profil = w => { const x = R * Math.sin(w), z = R * Math.cos(w), t = stufe(rand + .0007, rand - .0009, x), zc = z0 + Math.sqrt(Math.max(0, r0 * r0 - x * x)); return [x, z + t * (zc - z)]; };
    RINGE.forEach((w, i) => { const [x, z] = profil(w), [x1, z1] = profil(w + .004), [x2, z2] = profil(Math.max(0, w - .004)), n = eins([-(z1 - z2), x1 - x2]); for (let j = 0; j <= SEG; j++) { const v = j / SEG * 2 * Math.PI, c = Math.cos(v), s = Math.sin(v); const o = [-x * c, x * s, -z], no = [-n[0] * c, n[0] * s, -n[1]], weg = q => [...sub(drehe(q, BLICK, 0), q), ...sub(drehe(q, 0, BLICK), q), ...leer.slice(6)]; setze(o.map((v, k) => v + a.mitte[k]), no, [.5 + x * c * 1000 / (2 * halb), .5 - x * s * 1000 / (2 * halb)], undefined, weg(o), weg(no)); if (i && j) { const q = ab + i * (SEG + 1) + j, o = q - SEG - 1; if (i > 1) aus.idx.push(q, o, o - 1); aus.idx.push(q, o - 1, q - 1); } } });
    // Tränenfilm: schmales Band zwischen Unterlidkante und Augapfel, nach aussen gewölbt.
    const lid = kopf.lidkante.filter(l => (l.p[0] - a.mitte[0]) * 1 < .02 && Math.abs(l.p[0] - a.mitte[0]) < .02), mitteY = p => p[1] < a.mitte[1] - .0012, unten = lid.filter(l => mitteY(l.p) && Math.abs(l.p[0] - a.mitte[0]) < .0115).sort((x, y) => x.p[0] - y.p[0]); let vor = -1;
    unten.forEach((l, q) => { const d = sub(l.p, a.mitte), hoch = eins([d[0], d[1] + .0011, d[2]]), auf = a.mitte.map((v, k) => v + hoch[k] * (R + .00012)), vorn = l.p.map((v, k) => v + (k === 2 ? -.00005 : 0)), n = eins([d[0] * .4, .0052, d[2]]), breit = stufe(0, 2, Math.min(q, unten.length - 1 - q)), oben = auf.map((v, k) => vorn[k] + breit * (v - vorn[k])), i = setze(vorn, eins([d[0], .002, d[2]]), nass, sub(l.zu, l.p)); setze(oben, n, nass); if (vor >= 0) aus.idx.push(vor, i, i + 1, vor, i + 1, vor + 1); vor = i; });
    assert(unten.length > 6, 'Unterlid ohne Kante');
    // Bindehaut in beiden Winkeln: geschlossene Fläche von Lid zu Lid, läuft hinter den Augapfel, innen mit leicht gewölbtem Tränenwärzchen. Ohne sie sah man dort in die Lidtasche (D775).
    for (const nasal of [true, false]) { const auge = Math.sign(a.mitte[0]), seite = nasal ? auge : -auge, rand1 = kopf.lidkante.filter(l => l.p[0] * auge > 0), winkel = rand1.reduce((m, l) => l.p[0] * seite < m.p[0] * seite ? l : m), innen = l => (l.p[0] - winkel.p[0]) * seite, trenn = l => winkel.p[1] + (a.mitte[1] - winkel.p[1]) * Math.min(1, innen(l) / .012);
    const kante = oben => [winkel, ...rand1.filter(l => l !== winkel && innen(l) < .013 && (l.p[1] > trenn(l)) === oben)].sort((x, y) => innen(x) - innen(y)), bei = (reihe, w) => { let q = 1; while (q < reihe.length - 1 && innen(reihe[q]) < w) q++; const [u, v] = [reihe[q - 1], reihe[q]], f = Math.min(1, Math.max(0, (w - innen(u)) / Math.max(1e-6, innen(v) - innen(u)))), mix = k => u[k].map((c, r) => c + f * (v[k][r] - c)); return [mix('p'), sub(mix('zu'), mix('p'))]; };
    const obenan = kante(true), untenan = kante(false), REIHEN = 6, SPALTEN = 4, anf = aus.pos.length / 3; assert(obenan.length > 2 && untenan.length > 2, 'Lidwinkel ohne Kante');
    for (let r = 0; r <= REIHEN; r++) for (let c = 0; c <= SPALTEN; c++) {
      const w = .0095 * r / REIHEN, t = c / SPALTEN, [u, zu] = bei(untenan, w), [o, oz] = bei(obenan, w), warze = nasal * Math.max(0, 1 - ((w - .0032) / .0030) ** 2) * Math.sin(Math.PI * t) ** .7;
      const ort = u.map((v, k) => v + t * (o[k] - v)), d = sub(ort, a.mitte), kugel = eins([d[0], d[1], -Math.sqrt(Math.max(1e-6, R * R - d[0] * d[0] - d[1] * d[1]))]), an = stufe(.0015, .0065, w), flach = eins([seite * (.25 + .3 * (w - .0032) / .003), .5 * (t - .5), -1]), klemm = v => Math.min(.95, Math.max(.05, v));
      const q = setze(ort.map((v, k) => v + (k === 2 ? .0007 * Math.sin(Math.PI * t) + .00015 + .0034 * stufe(.0035, .0085, w) * Math.sin(Math.PI * t) ** .5 - .0009 * warze : 0)), eins(flach.map((v, k) => v + an * (kugel[k] - v))), [klemm(.5 - d[0] * 1000 / (2 * halb)), klemm(.5 - d[1] * 1000 / (2 * halb))], zu.map((v, k) => v + t * (oz[k] - v))), rosa = (nasal ? 1 : .35) * (1 - stufe(.0022, .0062, w)); [1 - .06 * rosa, 1 - .42 * rosa, 1 - .43 * rosa].forEach((v, k) => { aus.far[3 * q + k] = v; });
    }
    for (let r = 0; r < REIHEN; r++) for (let c = 0; c < SPALTEN; c++) { const p = anf + r * (SPALTEN + 1) + c, x = p + SPALTEN + 1; aus.idx.push(...(seite > 0 ? [p, p + 1, x, x, p + 1, x + 1] : [p, x, p + 1, x, x + 1, p + 1])); } }
    // Aussen liegt das Augenweiss im Schatten von Lid und Wimpern. Überall gleich hell wirkt es aufgerissen (D778).
    for (let q = ab; q < aus.pos.length / 3; q++) { if (aus.uv[2 * q] === nass[0]) continue; const f = stufe(5.2, 12, (aus.pos[3 * q] - a.mitte[0]) * Math.sign(a.mitte[0]) * 1000); [.42, .47, .48].forEach((v, k) => { aus.far[3 * q + k] *= 1 - v * f; }); }
  }
  return aus;
}
