/**
 * D842: Myzelmolch, feine Fassung mit gebackenen Karten. Abstandsfunktion, Gelenke und Clips, reines Node, kein Fremdmodell.
 *   node tools/tiere/molchfein.mjs <ausgabe.glb>
 * Der Körper folgt den Seitenrissen „Gesund“ und „Schwer“ aus docs/bilder/zielbild/g150-myzelmolch-studie-01.png
 * (108 Bildpunkte je Meter, Boden bei Zeile 921, z = 0 bei Spalte 136), der Fächer dem grossen Bild. Vorgänger: `molchbau.mjs`.
 * Netze: Koerper (gesund allein sichtbar), Augen, Befall (Haut, Fächer, Gewebe); je eine Fernstufe `…_fern`.
 * Blick −Z, Boden y = 0. Abweichung von der Wirklichkeit (D398): rund 2,3 m lang statt 0,2 m, wie das bisherige Spielmodell.
 */
import { stat } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Bone, Quaternion, Vector3 } from 'three';
import { band, mitFasern, mitStreifen, waben } from './befallbau.mjs';
import { fern, glatt, kapsel, klemme, kurve, misch, mischF, netz, normale, oberflaeche, rausch, streu, vereine } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, einheit, faserzug, netzUV, rau3, schreibe } from './hautbau.mjs';
import { ruhespuren } from './tierkoerper.mjs';

const ziel = process.argv[2];
if (!ziel) throw Error('Aufruf: node tools/tiere/molchfein.mjs <ausgabe.glb>');
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const ZELLE = .0085, KOERPER_DREIECKE = 19000;

// ---- Werkzeug in formnetz.mjs
let saat = 71; const wuerfel = () => { saat = Math.imul(saat ^ (saat >>> 15), 2246822519) + 1013904223 | 0; return ((saat ^ (saat >>> 13)) >>> 0) / 4294967296; };

// ---- Form. Längsschnitt: z, Mitte y, halbe Breite, halbe Höhe
const SCHNITT = [[-1.17, .424, .015, .01], [-1.164, .425, .05, .028], [-1.148, .428, .092, .048], [-1.12, .438, .13, .068], [-1.074, .448, .163, .088], [-1.028, .448, .182, .103], [-.98, .442, .194, .118],
  [-.889, .426, .205, .143], [-.796, .402, .203, .178], [-.704, .370, .188, .190], [-.611, .338, .192, .197], [-.519, .322, .210, .208], [-.333, .320, .228, .225], [-.148, .326, .232, .223],
  [.037, .333, .210, .204], [.13, .336, .184, .182], [.222, .324, .165, .157], [.315, .278, .142, .139], [.407, .227, .118, .125], [.5, .176, .10, .110], [.593, .131, .084, .092],
  [.685, .103, .069, .074], [.778, .083, .055, .056], [.87, .069, .042, .042], [.963, .049, .029, .029], [1.046, .036, .020, .020], [1.12, .028, .012, .012], [1.15, .025, .005, .005]];
function schnitt(z, aus) {
  z = klemme(z, SCHNITT[0][0], SCHNITT.at(-1)[0]);
  let i = 0; while (i < SCHNITT.length - 2 && z > SCHNITT[i + 1][0]) i++;
  const a = SCHNITT[i], b = SCHNITT[i + 1], t = (z - a[0]) / (b[0] - a[0]), h = b[0] - a[0];
  const v = SCHNITT[Math.max(0, i - 1)], n = SCHNITT[Math.min(SCHNITT.length - 1, i + 2)];
  for (let k = 1; k < 4; k++) {
    // Monotone Steigungen nach Fritsch und Carlson: Zwischen zwei Schnitten entsteht keine Beule.
    const s = (b[k] - a[k]) / h, s0 = i ? (a[k] - v[k]) / (a[0] - v[0]) : s, s1 = n === b ? s : (n[k] - b[k]) / (n[0] - b[0]);
    const m0 = s0 * s > 0 ? 2 * s0 * s / (s0 + s) : 0, m1 = s1 * s > 0 ? 2 * s1 * s / (s1 + s) : 0;
    const t2 = t * t, t3 = t2 * t;
    aus[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * m1;
  }
  return z;
}
const GELENK = { v: { schulter: [.15, .29, -.5], ellbogen: [.315, .235, -.37], hand: [.375, .045, -.475] }, h: { schulter: [.12, .285, .215], ellbogen: [.31, .285, .175], hand: [.385, .045, .305] } };
const DICKE = { v: [.072, .056, .043], h: [.088, .062, .046] };
const ZEHEN = {
  v: [[-62, .092], [-24, .125], [12, .122], [50, .095]], h: [[-66, .088], [-32, .12], [0, .136], [30, .125], [62, .09]],
};
/** Zehen fächern nach vorn aussen; Winkel gegen die Fussachse. */
const zehen = Object.fromEntries(['v', 'h'].map(b => [b, ZEHEN[b].map(([grad, lang]) => {
  const w = (grad + 34) * Math.PI / 180, h = GELENK[b].hand, r = [Math.sin(w), -Math.cos(w)];
  const von = [h[0] + r[0] * .018, .026, h[2] + r[1] * .018], bis = [h[0] + r[0] * lang, .014, h[2] + r[1] * lang];
  return [von, [misch(von[0], bis[0], .55), .027, misch(von[2], bis[2], .55)], bis];
})]));
function bein(b, x, y, z) {
  const g = GELENK[b], [r0, r1, r2] = DICKE[b];
  let d = vereine(kapsel(x, y, z, g.schulter, g.ellbogen, r0, r1), kapsel(x, y, z, g.ellbogen, g.hand, r1 * .98, r2), .035);
  const q = Math.hypot((x - g.hand[0]) / .058, (y - .024) / .023, (z - g.hand[2]) / .058);
  d = vereine(d, (q - 1) * .023, .034);
  for (const [a, m, e] of zehen[b]) d = vereine(d, Math.min(kapsel(x, y, z, a, m, .0185, .0155), kapsel(x, y, z, m, e, .0155, .0145)), .014);
  return d;
}
const AUGE = [.148, .505, -.965], AUGE_R = .036;
const KIEFER = { y: .398, z: -.875, winkel: .24 };
const p3 = [0, 0, 0];
function rumpf(x, y, z) {
  const zk = schnitt(z, p3), [cy, rx, ry] = p3, ax = Math.abs(x);
  const ex = x / rx, ey = (y - cy) / (y < cy && z > -.7 && z < .2 ? ry * .95 : ry), k0 = Math.hypot(ex, ey), k1 = Math.hypot(ex / rx, ey / ry);
  let d = k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry);
  if (z !== zk) d = Math.hypot(Math.max(d, 0), z - zk) + Math.min(d, 0);
  if (z < -.6) {
    // Ohrdrüse, Lidwulst und Überaugenrand
    const o = Math.hypot((ax - .135) / .062, (y - .525) / .042, (z + .80) / .125); d = vereine(d, (o - 1) * .042, .035);
    d = vereine(d, Math.hypot(ax - AUGE[0] + .010, (y - AUGE[1] - .004) * 1.05, (z - AUGE[2] - .004) * .9) - .0475, .03);
    d = Math.max(d, -(Math.hypot(ax - AUGE[0] - .012, y - AUGE[1] + .001, z - AUGE[2]) - AUGE_R - .002));
    const n = Math.hypot(ax - .05, y - .462, z + 1.142); d += .012 * Math.exp(-n * n / .00009);
    d += .012 * glatt(.36, .26, y) * Math.exp(-(((z + .735) / .016) ** 2)); // Kehlfalte
    d += .006 * Math.exp(-(((ax - .165) / .012) ** 2)) * glatt(-.94, -.90, z) * glatt(-.72, -.78, z) * glatt(.42, .46, y); // Furche unter der Drüse
  }
  if (z > -.5 && z < .2) d += .012 * Math.pow(Math.abs(Math.cos(Math.PI * (z + ax * .16) / .076)), 8) * glatt(.08, .17, ax) * glatt(.14, .24, y);
  if (z > .3) d += .005 * Math.pow(Math.abs(Math.cos(Math.PI * z / .055)), 7) * glatt(1.05, .85, z);
  return d;
}
const co = Math.cos(KIEFER.winkel), si = Math.sin(KIEFER.winkel);
/** Lage eines Punkts im geschlossenen Kiefer. In der Bindepose steht das Maul offen, die Clips schliessen es. */
const zuKiefer = (y, z) => { const a = y - KIEFER.y, b = z - KIEFER.z; return [KIEFER.y + a * co - b * si, KIEFER.z + a * si + b * co]; };
function kopfteil(x, y, z) {
  if (z > KIEFER.z + .06) return [rumpf(x, y, z), 0];
  const d = rumpf(x, y, z), gaumen = .014 * glatt(.16, .05, Math.abs(x)) * glatt(-1.13, -1.03, z);
  const oben = Math.max(d, KIEFER.y + gaumen - y), hinten = Math.max(d, KIEFER.z - z);
  const [ky, kz] = zuKiefer(y, z);
  const unten = Math.max(rumpf(x, ky, kz), ky - KIEFER.y + gaumen * .6, kz - KIEFER.z - .02);
  const fest = Math.min(oben, hinten);
  return [Math.min(fest, unten), unten < fest ? 1 : 0];
}
function grob(x, y, z) {
  const ax = Math.abs(x); let d = kopfteil(x, y, z)[0];
  if (z > -.78 && z < -.2) d = vereine(d, bein('v', ax, y, z), .055);
  if (z > -.08 && z < .56) d = vereine(d, bein('h', ax, y, z), .055);
  return d;
}
/** Körnige Haut mit Drüsenporen; nur für die Normalen und die letzte Verschiebung. */
const fein = (x, y, z) => .0009 * rausch(x * 34 + 7, y * 34, z * 34);
const haut = (x, y, z) => grob(x, y, z) + fein(x, y, z);

const { punkte, dreiecke } = oberflaeche(haut, [-.56, -.02, -1.24], [1.12, .66, 2.44], ZELLE);
console.log(`Raster: ${punkte.length / 3} Ecken, ${dreiecke.length / 3} Dreiecke`);

// ---- Farbe
const GELB = [.55, .225, .014], SCHWARZ = [.0115, .0105, .0115];
// Flecken nach dem Seitenriss „Gesund“: [z, Winkel vom Rücken, halbe Länge, halbe Breite in m]
const FLECKEN = [[-1.03, .62, .052, .038], [-.90, .62, .10, .036], [-.80, .80, .085, .045], [-.965, 1.55, .055, .022], [-1.02, 1.98, .10, .017], [-.64, .85, .03, .05], [-.70, 1.62, .022, .035], [-.68, 2.1, .03, .03], [-.48, .66, .062, .038], [-.24, .62, .080, .043], [-.014, .66, .075, .045], [.19, .72, .066, .036], [.375, .72, .046, .034], [.52, .8, .044, .034], [.64, .85, .052, .030], [.82, .9, .046, .024], [.98, .9, .03, .015],
  [-.12, 1.95, .055, .038], [.085, 1.75, .026, .055], [.045, 1.95, .018, .03], [-.36, 1.95, .035, .035], [-.02, 2.3, .05, .025], [.30, 1.7, .03, .03]];
const BEINFLECKEN = [[.255, .30, -.43, .046], [.345, .17, -.43, .042], [.37, .05, -.55, .03], [.23, .35, .20, .048], [.355, .19, .23, .04], [.385, .05, .36, .03]];
function gelbmass(x, y, z) {
  const ax = Math.abs(x), s = x < 0 ? 0 : 31; schnitt(z, p3); const [cy, rx, ry] = p3, w = Math.atan2(ax / rx, (y - cy) / ry), R = (rx + ry) / 2; let m = 9;
  if (Math.hypot(ax / rx, (y - cy) / ry) < 1.35) for (const [i, f] of FLECKEN.entries()) { const vz = (streu(i, s, 3) - .5) * .045, g = .82 + streu(i, s, 9) * .34; m = Math.min(m, Math.hypot((z - f[0] - vz) / (f[2] * g * 1.18), (w - f[1]) * R / (f[3] * g * 1.2))); }
  for (const [i, f] of BEINFLECKEN.entries()) m = Math.min(m, Math.hypot(ax - f[0], y - f[1], z - f[2]) / (f[3] * (.75 + streu(i, s, 5) * .45)));
  return m + rausch(x * 17 + s, y * 17, z * 17) * .62 + rausch(x * 46, y * 46 + s, z * 46) * .20 + Math.max(0, rausch(x * 120, y * 120, z * 120 + s) - .52) * 2.2;
}
const SDF_AO = (x, y, z, n) => { let ao = 1; for (const r of [.015, .04, .09]) ao -= .27 * klemme((r - grob(x + n[0] * r, y + n[1] * r, z + n[2] * r)) / r); return klemme(ao); };
/** Haut an einer Stelle: Farbe, Rauheit, Höhe. */
function haut3([x, y, z], n) {
  const m = gelbmass(x, y, z), gelb = glatt(1.05, .95, m), korn = rausch(x * 70, y * 70, z * 70), poren = rau3(x * 210, y * 210, z * 210), warze = rau3(x * 88 + 5, y * 88, z * 88), bauch = glatt(-.3, -.85, n[1]) * glatt(.30, .16, y - (z < -.6 ? .17 : 0));
  const dunkel = mischF(mischF(SCHWARZ, [.034, .030, .030], klemme(.35 + .5 * warze)), mischF([.05, .036, .03], [.23, .155, .105], klemme(.5 + .9 * korn + .3 * warze)), bauch * .8);
  let f = mischF(dunkel, mischF(GELB, [.66, .33, .04], klemme(.3 + .7 * korn)).map(v => v * misch(.62, 1.04, glatt(1.02, .72, m)) * (1 + .14 * warze)), gelb * (1 - bauch * .6)), h = .0008 * poren + .0011 * warze + .0008 * gelb, r = misch(misch(.13, .22, klemme(.5 + .6 * poren)), .30, gelb) + .12 * bauch;
  // Drüsenporen auf Ohrdrüse und Rücken
  const druese = glatt(1.5, .7, Math.hypot((Math.abs(x) - .135) / .062, (y - .535) / .05, (z + .80) / .125)), punkt = glatt(.32, .1, waben([x, y, z], .017).mitte) * druese; h -= .004 * punkt; f = f.map(v => v * (1 - .7 * punkt));
  const tz = z < KIEFER.z + .005, offen = tz && Math.abs(n[1]) > .8 && (() => { const [ky, kz] = zuKiefer(y, z), innen = rumpf(x, n[1] < 0 ? y : ky, n[1] < 0 ? z : kz) < -.010; return innen && (Math.abs(y - KIEFER.y) < .017 && n[1] < 0 || Math.abs(ky - KIEFER.y) < .017 && n[1] > 0); })();
  if (offen) { f = [.17, .058, .046]; r = .3; } const ao = misch(.3, 1, SDF_AO(x, y, z, n));
  return { f: f.map(v => klemme(v * ao)), r, h };
}
const farbe = (x, y, z, n) => haut3([x, y, z], n).f;

// ---- Gelenke
const KNOCHEN = [['Wurzel', null, [0, 0, 0]], ['Becken', 'Wurzel', [0, .32, .22]], ['Rumpf1', 'Becken', [0, .33, .02]], ['Rumpf2', 'Rumpf1', [0, .325, -.22]], ['Brust', 'Rumpf2', [0, .32, -.48]],
  ['Hals', 'Brust', [0, .35, -.68]], ['Kopf', 'Hals', [0, .39, -.81]], ['Kiefer', 'Kopf', [0, KIEFER.y, KIEFER.z]], ['Kehle', 'Hals', [0, .25, -.79]],
  ['Schwanz1', 'Becken', [0, .25, .36]], ['Schwanz2', 'Schwanz1', [0, .17, .51]], ['Schwanz3', 'Schwanz2', [0, .105, .68]], ['Schwanz4', 'Schwanz3', [0, .075, .83]], ['Schwanz5', 'Schwanz4', [0, .047, .97]],
  ...['v', 'h'].flatMap(b => [['l', -1], ['r', 1]].flatMap(([s, f]) => ['schulter', 'ellbogen', 'hand'].map((g, i) =>
    [['Ober', 'Unter', 'Fuss'][i] + '_' + b + s, i ? ['Ober', 'Unter'][i - 1] + '_' + b + s : b === 'v' ? 'Brust' : 'Becken', [GELENK[b][g][0] * f, GELENK[b][g][1], GELENK[b][g][2]]])))];
const NR = Object.fromEntries(KNOCHEN.map(([n], i) => [n, i])), LAGE = Object.fromEntries(KNOCHEN.map(([n, , p]) => [n, p]));
const ACHSE = ['Kopf', 'Hals', 'Brust', 'Rumpf2', 'Rumpf1', 'Becken', 'Schwanz1', 'Schwanz2', 'Schwanz3', 'Schwanz4', 'Schwanz5'];
/** Gewicht läuft zwischen zwei Gelenken weich über; die Haut an einem Gelenk gehört zu beiden Nachbarn. */
function achse(z, g, faktor) {
  let i = 0; while (i < ACHSE.length - 1 && z > LAGE[ACHSE[i + 1]][2]) i++;
  // Vor dem Becken liegt das Gelenk am hinteren Ende eines Glieds, dahinter am vorderen.
  const kopfwaerts = i < 5, a = ACHSE[i], b = ACHSE[Math.min(i + 1, ACHSE.length - 1)], za = LAGE[a][2], zb = LAGE[b][2];
  if (a === b || z < za) { g[a] = (g[a] ?? 0) + faktor; return; }
  const t = (z - za) / (zb - za);
  if (kopfwaerts) { const w = glatt(-.45, .45, t) * 1; const v = klemme((w - .5) * 2); g[a] = (g[a] ?? 0) + faktor * (1 - v); g[b] = (g[b] ?? 0) + faktor * v; }
  else { const v = glatt(.55, 1, t) * .5, u = glatt(.45, 0, t) * .5, vor = ACHSE[Math.max(0, i - 1)]; g[a] = (g[a] ?? 0) + faktor * (1 - v - u); g[b] = (g[b] ?? 0) + faktor * v; g[vor] = (g[vor] ?? 0) + faktor * u; }
}
function gewichte(x, y, z) {
  const g = {}, ax = Math.abs(x), s = x < 0 ? 'l' : 'r';
  let beinteil = 0, b = null;
  if (z > -.78 && z < -.2) b = 'v'; else if (z > -.08 && z < .56) b = 'h';
  if (b) {
    const L = GELENK[b], db = bein(b, ax, y, z), dr = rumpf(x, y, z);
    beinteil = glatt(-.012, .042, dr - db) * glatt(L.schulter[0] - .01, L.schulter[0] + .09, ax);
    if (beinteil > 0) {
      const auf = (p, q) => { const d = q.map((v, i) => v - p[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return ((ax - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / l; };
      const du = kapsel(ax, y, z, L.schulter, L.ellbogen, .04, .04), dv = kapsel(ax, y, z, L.ellbogen, L.hand, .04, .04), t2 = auf(L.ellbogen, L.hand);
      const unten = glatt(-.018, .018, du - dv), fuss = glatt(.8, 1.02, t2);
      g['Ober_' + b + s] = beinteil * (1 - unten) * (1 - fuss); g['Unter_' + b + s] = beinteil * unten * (1 - fuss); g['Fuss_' + b + s] = beinteil * fuss;
    }
  }
  achse(z, g, 1 - beinteil);
  if (z < KIEFER.z + .1) {
    const unten = kopfteil(x, y, z)[1], k = unten ? glatt(KIEFER.z + .02, KIEFER.z - .03, z) : 0;
    for (const n of Object.keys(g)) g[n] *= 1 - k; g.Kiefer = k;
  }
  const kehle = glatt(-.69, -.76, z) * glatt(-.90, -.83, z) * glatt(.31, .25, y) * .9;
  if (kehle > 0) { for (const n of Object.keys(g)) g[n] *= 1 - kehle; g.Kehle = kehle; }
  const vier = Object.entries(g).filter(e => e[1] > .004).sort((a, c) => c[1] - a[1]).slice(0, 4), summe = vier.reduce((t, e) => t + e[1], 0);
  while (vier.length < 4) vier.push(['Wurzel', 0]);
  return [vier.map(e => NR[e[0]]), vier.map(e => e[1] / summe)];
}

// ---- Körper verringern, Flecken bleiben scharf
const roh = Float32Array.from(punkte), beiwerk = new Float32Array(roh.length * 2);
for (let i = 0; i < roh.length; i += 3) {
  const p = [roh[i], roh[i + 1], roh[i + 2]], n = normale(haut, ...p); beiwerk.set(n, i * 2); beiwerk.set(farbe(...p, n), i * 2 + 3);
}
const [wenig, fehler] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(dreiecke), roh, 3, beiwerk, 6, [.25, .25, .25, .7, .7, .7], null, KOERPER_DREIECKE * 3, .02, ['Prune']);
const koerper = netz(), neu = new Map();
for (const i of wenig) {
  if (!neu.has(i)) {
    neu.set(i, koerper.pos.length / 3);
    const p = [roh[i * 3], roh[i * 3 + 1], roh[i * 3 + 2]], [j, w] = gewichte(...p);
    koerper.pos.push(...p); koerper.nor.push(...beiwerk.slice(i * 6, i * 6 + 3)); koerper.col.push(...beiwerk.slice(i * 6 + 3, i * 6 + 6)); koerper.jo.push(...j); koerper.we.push(...w);
  }
  koerper.idx.push(neu.get(i));
}
console.log(`Körper: ${koerper.idx.length / 3} Dreiecke, relativer Fehler ${fehler.toFixed(5)}`);

// ---- Augen
const augen = netz();
for (const f of [-1, 1]) {
  const ab = augen.pos.length / 3, U = 18, V = 12;
  for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
    const a = v / V * Math.PI, b = u / U * 2 * Math.PI, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    augen.pos.push((AUGE[0] + .010) * f + n[0] * AUGE_R, AUGE[1] - .001 + n[1] * AUGE_R, AUGE[2] + n[2] * AUGE_R); augen.nor.push(...n);
    const rand = glatt(.86, .8, n[0] * f * .93 - n[2] * .3 + n[1] * .12); augen.col.push(misch(.004, .015, rand), misch(.0035, .009, rand), misch(.003, .006, rand));
    augen.jo.push(NR.Kopf, 0, 0, 0); augen.we.push(1, 0, 0, 0);
    if (v < V && u < U) { const q = ab + v * (U + 1) + u; augen.idx.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); }
  }
}

// ---- Befall: Haut über Nacken und linker Schulter, daraus der Fächer aus breiten, gewellten Häuten, dazwischen gespanntes Gewebe
const G4 = l => { const v = l.filter(e => e[1] > .004).sort((a, c) => c[1] - a[1]).slice(0, 4), t = v.reduce((q, e) => q + e[1], 0); while (v.length < 4) v.push(['Wurzel', 0]); return [v.map(e => NR[e[0]]), v.map(e => e[1] / t)]; };
const KERN = [-.17, .36, -.60], herd = ([x, y, z]) => glatt(.31, .06, Math.hypot((x + .15) * .8, (y - .42) * .75, (z + .62) * .78) + rausch(x * 13, y * 13, z * 13) * .15 + rausch(x * 45, y * 45, z * 45) * .05);
const decke = netz();
{
  const nr = new Map();
  for (let t = 0; t < koerper.idx.length; t += 3) {
    const e = koerper.idx.slice(t, t + 3), O = e.map(i => koerper.pos.slice(i * 3, i * 3 + 3)); if (Math.max(...O.map(herd)) < .015 || O.some(p => p[2] < -1.0 || Math.hypot(Math.abs(p[0]) - AUGE[0], p[1] - AUGE[1], p[2] - AUGE[2]) < .052)) continue;
    for (const i of e) {
      if (!nr.has(i)) { nr.set(i, decke.pos.length / 3); const p = koerper.pos.slice(i * 3, i * 3 + 3), n = koerper.nor.slice(i * 3, i * 3 + 3), w = herd(p), hoch = -.0015 + w * (.016 + .022 * klemme(.5 + rausch(p[0] * 30, p[1] * 30, p[2] * 30))) + .010 * glatt(0, .2, w); decke.pos.push(...p.map((v, k) => v + n[k] * hoch)); decke.nor.push(...n); decke.col.push(1, 1, 1); decke.jo.push(...koerper.jo.slice(i * 4, i * 4 + 4)); decke.we.push(...koerper.we.slice(i * 4, i * 4 + 4)); }
      decke.idx.push(nr.get(i));
    }
  }
}
const FL = { tief: [.040, .015, .013], mitte: [.150, .078, .058], hell: [.42, .30, .21] };
function deckstoff(p, n) {
  const w = herd(p), st = anliegend(p.map((v, k) => v - KERN[k] + (k ? 0 : .001)), n), a = faserzug(p, st, 78, .016, 8, 3), b = faserzug(p, st, 170, .008, 8, 9), l = klemme(.40 + .42 * a + .34 * b), c = waben(p.map((v, k) => v + .02 * rau3(p[1] * 14 + k * 5, p[2] * 14, p[0] * 14)), .058), loch = glatt(.42, .16, c.mitte) * (c.nr > .55 ? 1 : 0) * glatt(.35, .7, w);
  let f = mischF(mischF(FL.tief, FL.mitte, klemme(l * 1.6)), FL.hell, klemme((l - .62) * 1.7)); f = mischF(f, [.016, .006, .006], loch * .9);
  const da = klemme(glatt(.02, .30, w + .30 * (l - .5)) * 1.1), q = haut3(p, n); return { f: mischF(q.f, f, da), r: misch(q.r, misch(.20, .42, l), da), h: misch(q.h, .0045 * l + .003 * c.grat * w - .008 * loch, da) };
}
/** Häutchen: `u` läuft von der Wurzel zur Spitze, `v` vom Grund zum Saum. */
function haeutchen(u, v) {
  const X = u * 3.4, Y = v * 1.5 + .16 * rau3(u * 5, v * 2, 3), g = waben([X * 1.7 + .3 * rau3(u * 8, v * 6, 1), Y * 3.1, .5], 1).grat, k = waben([X * 6, Y * 9 + .5 * rau3(u * 14, v * 9, 8), 4.5], 1).grat, lang = Math.max(0, 1 - Math.abs(Math.sin(v * 15 + 2.4 * rau3(u * 2.2, v * 3, 6) - u * 2)) * 4.2), adern = klemme(Math.max(g ** 5, lang * .9 * glatt(1, .3, u), .55 * k ** 5));
  const wolke = klemme(.5 + .8 * rau3(u * 4, v * 3.2, 11)), saum = glatt(.90, .985, v + .03 * rau3(u * 40, 2, 5)), wurzel = glatt(.42, .06, u + .15 * wolke - .1);
  let f = mischF([.225, .158, .100], [.40, .305, .205], wolke); f = mischF(f, [.34, .190, .014], .9 * glatt(.84, .5, v) * glatt(.12, .5, u)); f = mischF(f, [.125, .055, .042], wurzel * .92); f = mischF(f, [.52, .43, .29], adern * misch(.60, .30, wurzel)); f = mischF(f, [.66, .58, .47], saum * .85);
  return { f, r: misch(.30, .46, wolke) - .06 * adern, h: 2.2 * adern + 1.8 * wolke + 1.5 * saum };
}
const at = abwickeln(decke, 1024, { teil: () => [0, 1] }), eins = mitStreifen(backe(at, deckstoff), 320, haeutchen), zwei = mitFasern(eins.felder, 96, { tief: [.075, .032, .024], mitte: [.31, .185, .125], hell: [.66, .54, .40] });
const befall = at.netz, ab1 = v => zwei.v(eins.v(v)), [h0, h1] = eins.streifen.map(zwei.v), [s0, s1] = zwei.streifen; befall.uv = befall.uv.map((x, i) => (i % 2 ? ab1(x) : x)); befall.col = Array.from({ length: befall.pos.length / 3 }, () => [1, 1, 1]).flat();
const pilzbild = await bilder(zwei.felder, { farbeQ: 74, normalQ: 50, rauB: 512, rauQ: 50 });

/** Hautstelle zu Längslage und Winkel um den Körper (0 = Rücken, positiv = links). */
function stelle(z, w, hoch = 0) {
  schnitt(z, p3); const cy = p3[0], r = [-Math.sin(w), Math.cos(w)]; let a = .02, b = .4;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (grob(r[0] * m, cy + r[1] * m, z) < 0) a = m; else b = m; }
  return [r[0] * (a + hoch), cy + r[1] * (a + hoch), z];
}
// Umriss des Fächers am Seitenriss „Schwer“: [Winkel über der Waagrechten, Länge ab dem Kern]
const UMRISS = [[-.3, .60], [0, .88], [.35, .99], [.57, 1.0], [.89, .88], [1.07, .68], [1.24, .52], [1.74, .50], [2.2, .36]], weite = a => 1.05 * (() => { let i = 0; while (i < UMRISS.length - 2 && a > UMRISS[i + 1][0]) i++; const [p, q] = [UMRISS[i], UMRISS[i + 1]]; return misch(p[1], q[1], klemme((a - p[0]) / (q[0] - p[0]))); })();
const blaetter = [];
// Je Haut: Winkel des Saums, Winkel des Grunds, x innen, x aussen, Anteil der Länge
for (const [f, [saum, grund, xi, xa, la]] of [[-.27, .06, -.17, -.40, 1], [-.03, .28, -.17, -.47, 1], [.20, .51, -.13, -.50, 1], [.42, .73, -.08, -.47, 1], [.64, .95, -.03, -.41, 1], [.87, 1.18, .02, -.34, 1], [1.13, 1.42, .06, -.27, 1], [1.50, 1.74, .08, -.20, 1], [1.84, 2.06, .08, -.17, 1.12], [.02, 1.95, .05, .07, .80], [.60, .40, .02, .20, .84], [1.02, .82, .03, .20, .86]].entries()) {
  const U = 46, V = 11, ab = befall.pos.length / 3, ph = f * 2.31, P = [], rand = [];
  for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
    const s = u / U, t = v / V, w = misch(grund, saum, t ** 1.5), L = weite(w) * la * (1 + .05 * rau3(s * 2, t * 3, f * 5) + .09 * Math.sin(t * 9 + f * 2.7) * t), blatt = Math.sqrt(Math.max(0, 1 - s ** 5)) * glatt(-.02, .42, s), R = L * s * (1 - .10 * (1 - t) - .16 * (2 * t - 1) ** 4 * s ** 3);
    const krause = t * t * glatt(.08, .35, s), welle = krause * (.046 * Math.sin(s * 13 + ph + 1.6 * rau3(s * 2.4, f, 1)) + .020 * Math.sin(s * 29 + ph * 3 + 1.2 * rau3(s * 5, f, 4))), x = misch(KERN[0], misch(xi, xa * (1 + .10 * Math.sin(s * 11 + ph * 1.7)), t ** .8), blatt), haengt = .045 * Math.sin(Math.PI * klemme((t - .45) / .8)) * glatt(.1, .5, s);
    P.push([x + .3 * welle, Math.max(.03, KERN[1] + Math.sin(w) * R + Math.cos(w) * welle - haengt), KERN[2] + Math.cos(w) * R - Math.sin(w) * welle]);
  }
  P.forEach((p, i) => {
    const u = i % (U + 1), v = (i - u) / (U + 1), a = P[v * (U + 1) + Math.min(U, u + 1)], b = P[v * (U + 1) + Math.max(0, u - 1)], c = P[Math.min(V, v + 1) * (U + 1) + u], e = P[Math.max(0, v - 1) * (U + 1) + u], s = u / U, t = v / V, n = new Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new Vector3(c[0] - e[0], c[1] - e[1], c[2] - e[2])).normalize();
    const g = G4([['Brust', 1 - .55 * s], ['Rumpf2', .55 * s]]), hell = f === 9 ? .30 : misch(.15, 1.08, glatt(.52, .93, t) ** 1.2) * misch(.45, 1, s); befall.pos.push(...p); befall.nor.push(n.x, n.y, n.z); befall.jo.push(...g[0]); befall.we.push(...g[1]); befall.col.push(hell, hell * misch(.84, 1, t), hell * misch(.34, 1, glatt(.3, .95, t))); befall.uv.push(.03 + .94 * ((f % 2 ? s : s * .97 + .02)), misch(h0, h1, t));
    if (v < V && u < U && u > 0) { const o = ab + i; befall.idx.push(o, o + 1, o + U + 1, o + 1, o + U + 2, o + U + 1); }
    if (v > 6 && u > 8) rand.push({ p, g });
  });
  blaetter.push({ P, U, V, rand });
}
// Gewebe: gespannte Züge von Wange, Nacken, Brust und Arm in die Wurzeln der Häute, Fäden von Saum zu Saum, Tropffäden am Bauch
const zwischen = (a, b) => misch(a, b, wuerfel()), streif = i => [misch(s0, s1, (i % 3) / 3), misch(s0, s1, (i % 3 + 1) / 3)], aussen = (_, p) => einheit([p[0] - .02, (p[1] - .33) * .8, 0]);
for (let i = 0; i < 64; i++) {
  const { P, U } = blaetter[i % 9], v = Math.floor(zwischen(1, 9)), u = Math.floor(zwischen(5, 13)), ende = P[v * (U + 1) + u], vorn = i % 3 === 0, z = vorn ? zwischen(-.93, -.80) : zwischen(-.82, -.42), w = vorn ? zwischen(.7, 1.9) : zwischen(.2, 2.5), a = stelle(z, w, .004), m = stelle(misch(z, KERN[2], .5), misch(w, 1.45, .45), zwischen(.012, .035)), B = i % 9 === 0 ? zwischen(.022, .034) : zwischen(.005, .016), hell = i % 9 === 0 ? .9 : zwischen(.35, .8);
  band(befall, kurve([a, m, ende.map((x, k) => misch(x, KERN[k], .45) - (k ? 0 : .02)), ende], 9), t => B * (.34 + 1.0 * Math.max(0, .25 - t) * 3 + .9 * Math.max(0, t - .65)), aussen, p => (p[2] < -.45 && Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) < .12 ? gewichte(...p) : G4([['Brust', 1]])), streif(i), { farbe: [hell, hell, hell], versatz: wuerfel() });
}
for (let i = 0; i < 44; i++) { const f = Math.floor(wuerfel() * 7), a = blaetter[f].rand[Math.floor(wuerfel() * blaetter[f].rand.length)], nah = blaetter[f + 1].rand.map(b => [Math.hypot(...b.p.map((v, k) => v - a.p[k])), b]).sort((x, y) => x[0] - y[0])[Math.floor(wuerfel() * 14)][1], B = zwischen(.0025, .007), m = a.p.map((v, k) => misch(v, nah.p[k], .5) - (k === 1 ? .02 : 0)); band(befall, kurve([a.p, m, nah.p], 5), t => B * (.6 + 3 * (2 * t - 1) ** 6), () => [-1, .2, 0], () => a.g, streif(i), { versatz: wuerfel() }); }
for (let i = 0; i < 16; i++) { const a = stelle(zwischen(-.72, -.34), zwischen(1.9, 2.8), -.004), g = gewichte(...a), l = Math.min(a[1] - .012, zwischen(.05, .16)), B = zwischen(.002, .005); band(befall, kurve([a, [a[0] - .008, a[1] - l * .45, a[2] + .010], [a[0] - .004, a[1] - l, a[2] + .004]], 5), t => B * (.7 + 2.4 * (1 - t) ** 5 + 1.2 * t ** 7), () => [-1, 0, 0], () => g, streif(i), { versatz: wuerfel() }); }
console.log(`Pilzbild: ${Object.values(pilzbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Körperkarten
const hautatlas = abwickeln(koerper, 1024, { teil: p => (p[2] < -.72 ? [1, 1.5] : p[2] > .5 ? [2, .8] : p[1] < .13 ? [3, 1.1] : [0, 1]) }), hautbild = await bilder(backe(hautatlas, haut3), { farbeQ: 74, normalQ: 50, rauB: 512, rauQ: 50 }); console.log(`Hautbild: ${Object.values(hautbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Der Leib steht am Seitenriss höher als die Schnitte, die Füsse und die Schwanzspitze bleiben am Boden
const HUB = [[-1.2, .060], [-.75, .058], [-.45, .032], [.10, .026], [.32, .050], [.62, .075], [.85, .045], [1.06, 0], [2, 0]], hebe = (y, z) => { let i = 0; while (i < HUB.length - 2 && z > HUB[i + 1][0]) i++; const [a, b] = [HUB[i], HUB[i + 1]]; return y + misch(a[1], b[1], glatt(a[0], b[0], z)) * (z > .45 ? 1 : misch(glatt(.09, .26, y), 1, glatt(.3, .45, z))); };
for (const n of [koerper, augen, befall, hautatlas.netz]) for (let i = 0; i < n.pos.length; i += 3) n.pos[i + 1] = hebe(n.pos[i + 1], n.pos[i + 2]);
for (const p of [...KNOCHEN.slice(1).map(k => k[2]), ...['v', 'h'].flatMap(b => Object.values(GELENK[b]))]) p[1] = hebe(p[1], p[2]);

// ---- Clips. Alle Knochen ruhen ohne Drehung, die Füsse führt eine Zwei-Glied-Lösung
const knochen = {}; for (const [n, e, p] of KNOCHEN) { const b = new Bone(); b.name = n; if (e) { knochen[e].add(b); b.position.fromArray(p).sub(new Vector3(...LAGE[e])); } knochen[n] = b; }
const ruhe = Object.fromEntries(KNOCHEN.map(([n]) => [n, knochen[n].position.clone()])), WQ = new Quaternion(), V = () => new Vector3();
function setze(name, x, y, z) { knochen[name].quaternion.setFromAxisAngle(new Vector3(0, 1, 0), y).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), x)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z)); }
let groessterRest = 0;
function fuehre(b, s, dx, dy, dz, kipp = 0) {
  const f = s === 'l' ? -1 : 1, e = b + s, L = GELENK[b], O = knochen['Ober_' + e], U = knochen['Unter_' + e], F = knochen['Fuss_' + e];
  knochen.Wurzel.updateMatrixWorld(true);
  const S = O.getWorldPosition(V()), Z = new Vector3(L.hand[0] * f + dx * f, L.hand[1] + dy, L.hand[2] + dz), l1 = U.position.length(), l2 = F.position.length();
  const weg = Z.clone().sub(S), roh = weg.length(), l = klemme(roh, Math.abs(l1 - l2) + .001, l1 + l2 - .0005); groessterRest = Math.max(groessterRest, Math.abs(roh - l)); weg.normalize();
  const pol = new Vector3(f * .6, .75, b === 'v' ? .65 : -.35), a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); pol.addScaledVector(weg, -pol.dot(weg)).normalize();
  const E = S.clone().addScaledVector(weg, a).addScaledVector(pol, h), T = S.clone().addScaledVector(weg, l);
  const q1 = new Quaternion().setFromUnitVectors(U.position.clone().normalize(), E.clone().sub(S).normalize()), q2 = new Quaternion().setFromUnitVectors(F.position.clone().normalize(), T.clone().sub(E).normalize());
  O.quaternion.copy(O.parent.getWorldQuaternion(WQ).invert()).multiply(q1); U.quaternion.copy(q1).invert().multiply(q2);
  F.quaternion.copy(q2).invert().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), kipp));
}
const ZU = -KIEFER.winkel, TAU = Math.PI * 2;
/** Meter je Umlauf. Bei 0,5 m/s dauert ein Umlauf 0,72 s; die Laufzeit skaliert den Clip nach dem Tempo. */
const SCHRITT = .36, STAND = .7, TAKT = .72;
function grundhaltung(biegung, atem, kehle, maul = 0) {
  for (const n of Object.keys(knochen)) { knochen[n].quaternion.identity(); knochen[n].position.copy(ruhe[n]); }
  setze('Kiefer', -(ZU + maul), 0, 0);
  knochen.Kehle.position.y += -.007 * kehle; knochen.Becken.position.y += .0025 * atem;
  setze('Becken', 0, biegung, 0); for (const n of ['Rumpf1', 'Rumpf2', 'Brust']) setze(n, 0, -biegung * 2 / 3, 0); setze('Hals', -.05, biegung * .55, 0); setze('Kopf', .03, biegung * .45, 0);
}
const schwanz = (t, a, versatz = 0) => { for (let i = 1; i <= 5; i++) setze('Schwanz' + i, 0, versatz + a * (.5 + i * .16) * Math.sin(t - i * .75), 0); };
const fuesse = (f = () => [0, 0, 0]) => { for (const b of ['v', 'h']) for (const s of ['l', 'r']) fuehre(b, s, ...f(b, s)); };
const CLIPS = {
  Idle: [4, t => { grundhaltung(.035 * Math.sin(t * TAU / 4), Math.sin(t * TAU / 2), Math.max(0, Math.sin(t * TAU * 1.5)) * (.6 + .4 * Math.sin(t * TAU / 4))); schwanz(t * TAU / 4, .06); setze('Kopf', .03 * Math.sin(t * TAU / 4 + 1), .07 * Math.sin(t * TAU / 4 + .6), 0); fuesse(); }],
  Walk: [TAKT, t => {
    const p = t / TAKT; grundhaltung(-.2 * Math.cos(p * TAU), Math.cos(p * TAU * 2) * 1.6, .3); schwanz(p * TAU + .4, .13);
    fuesse((b, s) => {
      const start = { hl: 0, vr: .06, hr: .5, vl: .56 }[b + s]; let q = p - start; q -= Math.floor(q);
      const halb = SCHRITT * STAND / 2; if (q < STAND) return [0, 0, misch(-halb, halb, q / STAND)];
      const u = (q - STAND) / (1 - STAND), w = glatt(0, 1, u); return [.012 * Math.sin(Math.PI * u), .05 * Math.sin(Math.PI * u), misch(halb, -halb, w), .5 * Math.sin(TAU * u) * .5];
    });
  }],
  Attack: [.92, t => {
    const holt = glatt(0, .3, t) * glatt(.42, .34, t), vor = glatt(.32, .42, t) * glatt(.9, .52, t), auf = glatt(.16, .36, t) * glatt(.45, .41, t);
    grundhaltung(0, 0, 0, .62 * auf); knochen.Becken.position.z += .05 * holt - .13 * vor; knochen.Becken.position.y += .012 * vor; setze('Brust', -.05 * holt + .07 * vor, 0, 0); setze('Hals', .16 * holt - .06 * vor, .1 * holt, 0); setze('Kopf', .2 * holt - .05 * vor + .22 * auf, 0, .12 * vor); schwanz(t * 6, .1 * (holt + vor)); fuesse();
  }],
  ...Object.fromEntries([['Left', 1], ['Right', -1]].map(([n, f]) => ['Idle_HitReact_' + n, [.55, t => { const a = glatt(0, .09, t) * glatt(.55, .16, t); grundhaltung(.16 * a * f, -5 * a, 0, .25 * a); setze('Kopf', .14 * a, -.3 * a * f, .2 * a * f); schwanz(t * 9, .3 * a); fuesse(); }]])),
  Death: [1.6, t => {
    const a = glatt(.1, .9, t), b = glatt(.5, 1.4, t); grundhaltung(.16 * a, 0, 0, .2 * b); knochen.Becken.position.y -= .118 * a; setze('Hals', -.12 * a, .1 * a, 0); setze('Kopf', -.04 * b, .16 * b, .1 * b); schwanz(1.2, .16 * a); for (let i = 1; i <= 2; i++) knochen['Schwanz' + i].quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -.1 * a)); fuesse(() => [.05 * b, 0, 0]);
  }],
};

// ---- Datei
const d = new Document(), puffer = d.createBuffer(), szene = d.createScene('Myzelmolch'), acc = (typ, feld) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
const knoten = {}; for (const [n, e] of KNOCHEN) { knoten[n] = d.createNode(n).setTranslation(ruhe[n].toArray()); if (e) knoten[e].addChild(knoten[n]); }
const figur = d.createNode('Myzelmolch').addChild(knoten.Wurzel); szene.addChild(figur);
const skin = d.createSkin('Myzelmolch').setSkeleton(knoten.Wurzel).setInverseBindMatrices(acc('MAT4', Float32Array.from(KNOCHEN.flatMap(([, , p]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1]))));
for (const [n] of KNOCHEN) skin.addJoint(knoten[n]);
const flach = (n, c) => ({ ...n, col: n.col.map((v, i) => v * c[i % 3]) }), summe = schreibe(d, figur, skin, [
  { name: 'Koerper', netz: hautatlas.netz, bilder: hautbild, farben: false }, { name: 'Augen', netz: augen, rau: .05 }, { name: 'Befall', netz: befall, bilder: pilzbild, doppelt: true, raster: 4096 },
  { name: 'Koerper_fern', netz: fern(koerper, 3400), rau: .3 }, { name: 'Befall_fern', netz: fern(flach(befall, [.40, .29, .15]), 2400), rau: .4, doppelt: true },
]);
for (const [name, [dauer, pose]] of Object.entries(CLIPS)) {
  const bilder = Math.round(dauer * 30), zeiten = acc('SCALAR', Float32Array.from({ length: bilder + 1 }, (_, i) => i / bilder * dauer)), q = {}, p = {}, clip = d.createAnimation(name);
  for (const [n] of KNOCHEN) { q[n] = []; p[n] = []; }
  for (let i = 0; i <= bilder; i++) { pose(i / bilder * dauer); for (const [n] of KNOCHEN) { const b = knochen[n].quaternion.toArray(), v = q[n].slice(-4); q[n].push(...(v.length && v.reduce((s, x, k) => s + x * b[k], 0) < 0 ? b.map(x => -x) : b)); p[n].push(...knochen[n].position.toArray()); } }
  const spur = (n, pfad, typ, werte) => { const s = d.createAnimationSampler().setInput(zeiten).setOutput(acc(typ, Float32Array.from(werte))); clip.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(knoten[n]).setTargetPath(pfad).setSampler(s)); };
  for (const [n] of KNOCHEN) { if (n !== 'Wurzel') spur(n, 'rotation', 'VEC4', q[n]); if (n === 'Becken' || n === 'Kehle') spur(n, 'translation', 'VEC3', p[n]); }
}
console.log(`Grösster Rest der Fussführung: ${(groessterRest * 1000).toFixed(1)} mm`);
d.getRoot().setExtras({ schrittlaenge: SCHRITT, takt: TAKT });
ruhespuren(d.getRoot(), ['Becken']); d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
