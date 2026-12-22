/**
 * D763: Myzelmolch (Feuersalamander) aus einer Abstandsfunktion, mit Gelenken und Clips. Reines Node, kein Blender, kein Fremdmodell.
 *   node tools/tiere/molchbau.mjs <ausgabe.glb>
 * Netze: Koerper (gesund und gereinigt allein sichtbar), Augen, Befall (Haut, Faltenfächer und Fäden der Stufe „schwer“).
 * Dazu je eine Fernstufe `…_fern` von Körper und Befall für Abstände ab rund 14 m.
 * Blick −Z, Boden y = 0. Abweichung von der Wirklichkeit (D398): 2,1 m lang statt rund 0,2 m, wie das bisherige Spielmodell.
 */
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Bone, Quaternion, Vector3 } from 'three';
import { fern, glatt, kapsel, klemme, misch, netz, normale, oberflaeche, rausch, streu, vereine } from './formnetz.mjs';

const ziel = process.argv[2];
if (!ziel) throw Error('Aufruf: node tools/tiere/molchbau.mjs <ausgabe.glb>');
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const ZELLE = .0065, KOERPER_DREIECKE = 26000;

// ---- Werkzeug in formnetz.mjs
let saat = 71; const wuerfel = () => { saat = Math.imul(saat ^ (saat >>> 15), 2246822519) + 1013904223 | 0; return ((saat ^ (saat >>> 13)) >>> 0) / 4294967296; };

// ---- Form. Längsschnitt: z, Mitte y, halbe Breite, halbe Höhe
const SCHNITT = [[-1.078, .232, .012, .008], [-1.07, .233, .045, .028], [-1.045, .235, .078, .046], [-1.0, .238, .107, .062], [-.94, .243, .133, .076],
  [-.87, .247, .15, .085], [-.79, .25, .152, .088], [-.71, .248, .124, .086], [-.63, .247, .128, .097], [-.52, .248, .152, .115], [-.36, .245, .172, .128],
  [-.12, .24, .178, .133], [.08, .238, .16, .124], [.2, .238, .132, .112], [.32, .232, .1, .096], [.48, .212, .078, .08], [.66, .176, .06, .064],
  [.82, .132, .043, .047], [.96, .086, .027, .03], [1.05, .052, .014, .016], [1.075, .043, .006, .007]];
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
const GELENK = { v: { schulter: [.115, .25, -.5], ellbogen: [.285, .262, -.445], hand: [.36, .045, -.545] }, h: { schulter: [.095, .24, .225], ellbogen: [.275, .268, .15], hand: [.36, .045, .27] } };
const DICKE = { v: [.056, .043, .033], h: [.066, .05, .036] };
const ZEHEN = {
  v: [[-62, .072], [-24, .1], [12, .098], [50, .074]], h: [[-66, .068], [-32, .094], [0, .108], [30, .1], [62, .07]],
};
/** Zehen fächern nach vorn aussen; Winkel gegen die Fussachse. */
const zehen = Object.fromEntries(['v', 'h'].map(b => [b, ZEHEN[b].map(([grad, lang]) => {
  const w = (grad + 34) * Math.PI / 180, h = GELENK[b].hand, r = [Math.sin(w), -Math.cos(w)];
  const von = [h[0] + r[0] * .018, .026, h[2] + r[1] * .018], bis = [h[0] + r[0] * lang, .014, h[2] + r[1] * lang];
  return [von, [misch(von[0], bis[0], .55), .024, misch(von[2], bis[2], .55)], bis];
})]));
function bein(b, x, y, z) {
  const g = GELENK[b], [r0, r1, r2] = DICKE[b];
  let d = vereine(kapsel(x, y, z, g.schulter, g.ellbogen, r0, r1), kapsel(x, y, z, g.ellbogen, g.hand, r1 * .98, r2), .035);
  const q = Math.hypot((x - g.hand[0]) / .046, (y - .022) / .021, (z - g.hand[2]) / .046);
  d = vereine(d, (q - 1) * .021, .028);
  for (const [a, m, e] of zehen[b]) d = vereine(d, Math.min(kapsel(x, y, z, a, m, .0135, .0115), kapsel(x, y, z, m, e, .0115, .0125)), .012);
  return d;
}
const AUGE = [.1, .295, -.925], AUGE_R = .0245;
const KIEFER = { y: .222, z: -.8, winkel: .24 };
const p3 = [0, 0, 0];
function rumpf(x, y, z) {
  const zk = schnitt(z, p3), [cy, rx, ry] = p3, ax = Math.abs(x);
  const ex = x / rx, ey = (y - cy) / (y < cy && z > -.7 && z < .2 ? ry * .93 : ry), k0 = Math.hypot(ex, ey), k1 = Math.hypot(ex / rx, ey / ry);
  let d = k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry);
  if (z !== zk) d = Math.hypot(Math.max(d, 0), z - zk) + Math.min(d, 0);
  if (z < -.62) {
    // Ohrdrüse und Lidwulst.
    const o = Math.hypot((ax - .108) / .048, (y - .302) / .036, (z + .775) / .085); d = vereine(d, (o - 1) * .036, .03);
    d = vereine(d, Math.hypot(ax - AUGE[0] + .006, y - AUGE[1] + .003, z - AUGE[2]) - .034, .022);
    d = Math.max(d, -(Math.hypot(ax - AUGE[0] - .006, y - AUGE[1] - .003, z - AUGE[2]) - AUGE_R - .002));
    const n = Math.hypot(ax - .04, y - .252, z + 1.062); d += .008 * Math.exp(-n * n / .00006);
    // Kehlfalte.
    d += .008 * glatt(.27, .2, y) * Math.exp(-(((z + .7) / .012) ** 2));
  }
  if (z > -.5 && z < .2) d += .0075 * Math.pow(Math.abs(Math.cos(Math.PI * (z + ax * .12) / .058)), 9) * glatt(.05, .13, ax) * glatt(.13, .2, y);
  if (z > .3) d += .0035 * Math.pow(Math.abs(Math.cos(Math.PI * z / .042)), 7) * glatt(1.05, .85, z);
  return d;
}
const co = Math.cos(KIEFER.winkel), si = Math.sin(KIEFER.winkel);
/** Lage eines Punkts im geschlossenen Kiefer. In der Bindepose steht das Maul offen, die Clips schliessen es. */
const zuKiefer = (y, z) => { const a = y - KIEFER.y, b = z - KIEFER.z; return [KIEFER.y + a * co - b * si, KIEFER.z + a * si + b * co]; };
function kopfteil(x, y, z) {
  if (z > -.74) return [rumpf(x, y, z), 0];
  const d = rumpf(x, y, z), gaumen = .01 * glatt(.1, .03, Math.abs(x)) * glatt(-1.03, -.96, z);
  const oben = Math.max(d, KIEFER.y + gaumen - y), hinten = Math.max(d, KIEFER.z - z);
  const [ky, kz] = zuKiefer(y, z);
  const unten = Math.max(rumpf(x, ky, kz), ky - KIEFER.y + gaumen * .6, kz - KIEFER.z - .02);
  const fest = Math.min(oben, hinten);
  return [Math.min(fest, unten), unten < fest ? 1 : 0];
}
function grob(x, y, z) {
  const ax = Math.abs(x); let d = kopfteil(x, y, z)[0];
  if (z > -.72 && z < -.3) d = vereine(d, bein('v', ax, y, z), .045);
  if (z > -.02 && z < .5) d = vereine(d, bein('h', ax, y, z), .045);
  return d;
}
/** Körnige Haut mit Drüsenporen; nur für die Normalen und die letzte Verschiebung. */
const fein = (x, y, z) => .0011 * rausch(x * 95, y * 95, z * 95) + .0016 * rausch(x * 38 + 7, y * 38, z * 38);
const haut = (x, y, z) => grob(x, y, z) + fein(x, y, z);

const { punkte, dreiecke } = oberflaeche(haut, [-.5, -.02, -1.13], [1, .42, 2.25], ZELLE);
console.log(`Raster: ${punkte.length / 3} Ecken, ${dreiecke.length / 3} Dreiecke`);

// ---- Farbe
const GELB = [.66, .285, .018], SCHWARZ = [.0125, .0115, .012];
const FLECKEN = [[.108, .325, -.79, .078], [.1, .335, -.925, .042], [.135, .225, -.9, .05], [.05, .37, -.62, .05], [.085, .36, -.47, .062], [.075, .365, -.3, .055], [.1, .35, -.14, .066], [.07, .36, .03, .05],
  [.075, .345, .16, .05], [.05, .33, .3, .05], [.035, .29, .44, .046], [.04, .25, .58, .042], [.028, .21, .7, .036], [.02, .165, .82, .03], [.012, .12, .92, .024],
  [.165, .24, -.36, .036], [.17, .22, -.18, .042], [.155, .24, -.02, .034], [.17, .29, -.485, .042], [.3, .27, -.45, .034], [.335, .13, -.51, .03], [.165, .28, .2, .044], [.285, .27, .16, .036], [.34, .13, .22, .03], [.36, .035, -.6, .018], [.36, .035, .21, .018]];
function farbe(x, y, z, n) {
  const ax = Math.abs(x), s = x < 0 ? 0 : 31;                      // Links und rechts tragen verschiedene Ränder.
  let m = 9;
  const w1 = rausch(x * 24 + s, y * 24, z * 24) * .3 + rausch(x * 60, y * 60 + s, z * 60) * .13;
  for (const [i, f] of FLECKEN.entries()) {
    const vz = (streu(i, s, 3) - .5) * .05, g = .66 + streu(i, s, 9) * .4;
    m = Math.min(m, Math.hypot(ax - f[0], (y - f[1]) * .9, (z - f[2] - vz) * .82) / (f[3] * g));
  }
  const gelb = glatt(1.05, .93, m + w1), korn = .85 + .3 * rausch(x * 70, y * 70, z * 70);
  const bauch = glatt(-.35, -.85, n[1]) * glatt(.2, .14, y);
  const rgb = [0, 1, 2].map(k => misch(misch(SCHWARZ[k], [.052, .044, .037][k], bauch) * korn, GELB[k] * (1 - .28 * glatt(.45, 1, m + w1)) * (.93 + .1 * korn), gelb * (1 - bauch * .7)));
  let ao = 1; for (const r of [.012, .03, .06]) ao -= .42 * klemme((r - grob(x + n[0] * r, y + n[1] * r, z + n[2] * r)) / r) * .6;
  const maul = z < -.8 && rumpf(x, n[1] < 0 ? y : zuKiefer(y, z)[0], n[1] < 0 ? z : zuKiefer(y, z)[1]) < -.009 && Math.abs(n[1]) > .8 && (() => { const [ky] = zuKiefer(y, z); return Math.abs(y - KIEFER.y) < .013 && n[1] < 0 || Math.abs(ky - KIEFER.y) < .013 && n[1] > 0; })();
  return (maul ? [.24, .085, .07] : rgb).map(v => klemme(v * klemme(ao, .35, 1)));
}

// ---- Gelenke
const KNOCHEN = [['Wurzel', null, [0, 0, 0]], ['Becken', 'Wurzel', [0, .238, .22]], ['Rumpf1', 'Becken', [0, .24, .02]], ['Rumpf2', 'Rumpf1', [0, .243, -.22]], ['Brust', 'Rumpf2', [0, .247, -.48]],
  ['Hals', 'Brust', [0, .247, -.66]], ['Kopf', 'Hals', [0, .25, -.77]], ['Kiefer', 'Kopf', [0, KIEFER.y, KIEFER.z]], ['Kehle', 'Hals', [0, .19, -.74]],
  ['Schwanz1', 'Becken', [0, .23, .34]], ['Schwanz2', 'Schwanz1', [0, .205, .51]], ['Schwanz3', 'Schwanz2', [0, .172, .67]], ['Schwanz4', 'Schwanz3', [0, .13, .82]], ['Schwanz5', 'Schwanz4', [0, .086, .95]],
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
  if (z > -.72 && z < -.3) b = 'v'; else if (z > -.02 && z < .5) b = 'h';
  if (b) {
    const L = GELENK[b], db = bein(b, ax, y, z), dr = rumpf(x, y, z);
    beinteil = glatt(-.012, .042, dr - db) * glatt(L.schulter[0] - .015, L.schulter[0] + .075, ax);
    if (beinteil > 0) {
      const auf = (p, q) => { const d = q.map((v, i) => v - p[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return ((ax - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / l; };
      const du = kapsel(ax, y, z, L.schulter, L.ellbogen, .04, .04), dv = kapsel(ax, y, z, L.ellbogen, L.hand, .04, .04), t2 = auf(L.ellbogen, L.hand);
      const unten = glatt(-.018, .018, du - dv), fuss = glatt(.8, 1.02, t2);
      g['Ober_' + b + s] = beinteil * (1 - unten) * (1 - fuss); g['Unter_' + b + s] = beinteil * unten * (1 - fuss); g['Fuss_' + b + s] = beinteil * fuss;
    }
  }
  achse(z, g, 1 - beinteil);
  if (z < -.7) {
    const unten = kopfteil(x, y, z)[1], k = unten ? glatt(KIEFER.z + .02, KIEFER.z - .03, z) : 0;
    for (const n of Object.keys(g)) g[n] *= 1 - k; g.Kiefer = k;
  }
  const kehle = glatt(-.66, -.72, z) * glatt(-.83, -.77, z) * glatt(.215, .175, y) * .9;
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
  const ab = augen.pos.length / 3, U = 20, V = 14;
  for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
    const a = v / V * Math.PI, b = u / U * 2 * Math.PI, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    augen.pos.push((AUGE[0] + .004) * f + n[0] * AUGE_R, AUGE[1] + .002 + n[1] * AUGE_R, AUGE[2] + n[2] * AUGE_R); augen.nor.push(...n);
    const rand = glatt(.86, .8, n[0] * f * .93 - n[2] * .3 + n[1] * .12); augen.col.push(misch(.006, .02, rand), misch(.005, .013, rand), misch(.005, .008, rand));
    augen.jo.push(NR.Kopf, 0, 0, 0); augen.we.push(1, 0, 0, 0);
    if (v < V && u < U) { const q = ab + v * (U + 1) + u; augen.idx.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); }
  }
}

// ---- Befall: Pilzhaut über Nacken und linker Schulter, darauf Falten und Fäden
const befall = netz(), HERD = [-.1, .3, -.52];
const herd = (x, y, z) => glatt(.3, .06, Math.hypot((x - HERD[0]) * .85, (y - HERD[1]) * .8, (z - HERD[2]) * .72) + rausch(x * 17, y * 17, z * 17) * .07 + rausch(x * 55, y * 55, z * 55) * .03);
{
  const nr = new Map();
  for (let t = 0; t < koerper.idx.length; t += 3) {
    const e = koerper.idx.slice(t, t + 3), h = e.map(i => herd(...koerper.pos.slice(i * 3, i * 3 + 3)));
    if (Math.max(...h) < .02 || e.some(i => koerper.pos[i * 3 + 2] < -.86)) continue;
    for (const i of e) {
      if (!nr.has(i)) {
        nr.set(i, befall.pos.length / 3);
        const p = koerper.pos.slice(i * 3, i * 3 + 3), n = koerper.nor.slice(i * 3, i * 3 + 3), w = herd(...p);
        const faser = rausch(p[0] * 130, p[1] * 22 + p[2] * 60, p[2] * 40), hoch = -.004 + w * (.02 + .011 * faser);
        befall.pos.push(...p.map((v, k) => v + n[k] * hoch)); befall.nor.push(...n);
        const hell = klemme(.5 + .5 * faser) * w; befall.col.push(misch(.075, .3, hell), misch(.04, .21, hell), misch(.034, .155, hell));
        befall.jo.push(...koerper.jo.slice(i * 4, i * 4 + 4)); befall.we.push(...koerper.we.slice(i * 4, i * 4 + 4));
      }
      befall.idx.push(nr.get(i));
    }
  }
}
/** Sucht die Hautstelle zu Längslage und Winkel um den Körper (0 = Rücken, positiv = links). */
function stelle(z, w) {
  schnitt(z, p3); const cy = p3[0], r = [-Math.sin(w), Math.cos(w)]; let a = .02, b = .32;
  for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (grob(r[0] * m, cy + r[1] * m, z) < 0) a = m; else b = m; }
  return [r[0] * a, cy + r[1] * a, z];
}
const falten = [];
const FALTEN = 9;
for (let f = 0; f < FALTEN; f++) {
  // Jede Falte wurzelt schräg über Flanke und Rücken, steigt auf und legt sich nach hinten.
  const q = f / (FALTEN - 1), w0 = misch(1.72, -.45, q), lang = .17 + .25 * Math.sin(Math.PI * (.12 + q * .72)), U = 42, V = 12, ab = befall.pos.length / 3, ph = f * 2.31, rand = [];
  const raster = [];
  for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
    const s = u / U, t = v / V, z = misch(-.7, -.28, s) + q * .05, w = w0 + (s - .5) * .42 + .1 * Math.sin(s * 5 + ph), p = stelle(z, w), n = normale(grob, ...p, .02);
    const L = lang * (.5 + .5 * Math.sin(Math.PI * klemme(s * .86 + .1))) * (1 + .16 * rausch(s * 5, f * 7, 1) + .05 * rausch(s * 13, f * 5, 9));
    const auf = L * (t - .22 * t * t), zurueck = L * .85 * t * t, welle = t * t * (.05 * Math.sin(s * 15 + ph + t * 1.4 + 1.5 * rausch(s * 3, f, t)) + .02 * Math.sin(s * 33 + ph * 3 + t) * t);
    const quer = [n[1], -n[0]], ql = Math.hypot(...quer) || 1;
    raster.push([p[0] + n[0] * (auf - .008) + quer[0] / ql * welle, p[1] + n[1] * (auf * .9 - .008) + .16 * auf + quer[1] / ql * welle - .05 * t * t * L, p[2] + n[2] * auf * .4 + zurueck + .022 * t * t * Math.sin(s * 15 + ph + 1.5)]);
    const ader = Math.pow(Math.abs(Math.sin(s * 19 + 1.1 * Math.sin(t * 4 + ph) + ph)), 5) * (1 - t * .6), saum = glatt(.84, 1, t);
    const grund = [misch(.1, .33, t), misch(.045, .22, t), misch(.036, misch(.125, .05, q), t)], k = (.86 + .3 * ader) * (.88 + .16 * rausch(s * 40, t * 25, f));
    befall.col.push(misch(grund[0], .55, saum) * k, misch(grund[1], .45, saum) * k, misch(grund[2], .27, saum) * k);
    const g = {}; achse(z, g, 1); const vier = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 4); while (vier.length < 4) vier.push(['Wurzel', 0]);
    befall.jo.push(...vier.map(e => NR[e[0]])); befall.we.push(...vier.map(e => e[1]));
    // Zum Rand hin ist die Membran eingerissen.
    const riss = t > .85 && rausch(s * 9 + f * 3, 3, f) > .5;
    if (v < V && u < U && !riss) { const a = ab + v * (U + 1) + u; befall.idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); }
    if (v >= 6) rand.push({ p: raster.at(-1), vier });
  }
  for (const [i, p] of raster.entries()) {
    const u = i % (U + 1), v = (i - u) / (U + 1), a = raster[v * (U + 1) + Math.min(U, u + 1)], b = raster[v * (U + 1) + Math.max(0, u - 1)], c = raster[Math.min(V, v + 1) * (U + 1) + u], d = raster[Math.max(0, v - 1) * (U + 1) + u];
    const n = new Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize();
    befall.pos.push(...p); befall.nor.push(n.x, n.y, n.z);
  }
  falten.push(rand);
}
function faden(a, b, dick, vierA, vierB, farbeF) {
  const S = 7, ab = befall.pos.length / 3, A = new Vector3(...a), D = new Vector3(...b).sub(A), l = D.length(), q = D.clone().normalize(), u = new Vector3(0, 1, 0).cross(q); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize(); const v = q.clone().cross(u);
  for (let i = 0; i <= S; i++) for (let k = 0; k < 3; k++) {
    const t = i / S, w = k * 2.0944, r = dick * (.55 + 1.6 * (2 * t - 1) ** 4), n = u.clone().multiplyScalar(Math.cos(w)).addScaledVector(v, Math.sin(w));
    befall.pos.push(A.x + D.x * t + n.x * r, A.y + D.y * t + n.y * r - l * .13 * 4 * t * (1 - t), A.z + D.z * t + n.z * r); befall.nor.push(n.x, n.y, n.z); befall.col.push(...farbeF);
    const vier = t < .5 ? vierA : vierB; befall.jo.push(...vier.map(e => NR[e[0]])); befall.we.push(...vier.map(e => e[1]));
    if (i < S) { const o = ab + i * 3 + k, p = ab + i * 3 + (k + 1) % 3; befall.idx.push(o, p, o + 3, p, p + 3, o + 3); }
  }
}
const anhaut = (z, w) => { const p = stelle(z, w), [j, g] = gewichte(...p); return [p, j.map((n, i) => [KNOCHEN[n][0], g[i]])]; };
for (let i = 0; i < 46; i++) {
  const f = Math.floor(wuerfel() * (FALTEN - 1)), a = falten[f][Math.floor(wuerfel() * falten[f].length)], ton = .7 + wuerfel() * .5, c = [.36 * ton, .27 * ton, .17 * ton];
  if (i % 3) {
    const nah = falten[f + 1].map(b => [Math.hypot(...b.p.map((v, k) => v - a.p[k])), b]).sort((x, y) => x[0] - y[0])[Math.floor(wuerfel() * 12)][1]; faden(a.p, nah.p, .0017, a.vier, nah.vier, c);
  } else { const [p, vier] = anhaut(misch(-.84, -.3, wuerfel()), misch(.4, 1.9, wuerfel())); if (Math.hypot(...p.map((v, k) => v - a.p[k])) < .3) faden(p, a.p, .002, vier, a.vier, c); }
}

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
  const pol = new Vector3(f * .55, 1, b === 'v' ? .25 : -.3), a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); pol.addScaledVector(weg, -pol.dot(weg)).normalize();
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
  setze('Becken', 0, biegung, 0); for (const n of ['Rumpf1', 'Rumpf2', 'Brust']) setze(n, 0, -biegung * 2 / 3, 0); setze('Hals', 0, biegung * .55, 0); setze('Kopf', 0, biegung * .45, 0);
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
    const a = glatt(.1, .9, t), b = glatt(.5, 1.4, t); grundhaltung(.16 * a, 0, 0, .2 * b); knochen.Becken.position.y -= .1 * a; setze('Hals', -.12 * a, .1 * a, 0); setze('Kopf', -.04 * b, .16 * b, .1 * b); schwanz(1.2, .16 * a); for (let i = 1; i <= 2; i++) knochen['Schwanz' + i].quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -.1 * a)); fuesse(() => [.05 * b, 0, 0]);
  }],
};

// ---- Datei
const d = new Document(), puffer = d.createBuffer(), szene = d.createScene('Myzelmolch'), acc = (typ, feld) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
const knoten = {}; for (const [n, e] of KNOCHEN) { knoten[n] = d.createNode(n).setTranslation(ruhe[n].toArray()); if (e) knoten[e].addChild(knoten[n]); }
const figur = d.createNode('Myzelmolch').addChild(knoten.Wurzel); szene.addChild(figur);
const skin = d.createSkin('Myzelmolch').setSkeleton(knoten.Wurzel).setInverseBindMatrices(acc('MAT4', Float32Array.from(KNOCHEN.flatMap(([, , p]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1]))));
for (const [n] of KNOCHEN) skin.addJoint(knoten[n]);
for (const [name, n, rau, doppelt] of [['Koerper', koerper, .34, false], ['Augen', augen, .06, false], ['Befall', befall, .42, true], ['Koerper_fern', fern(koerper, 3400), .34, false], ['Befall_fern', fern(befall, 2400), .42, true]]) {
  const ecken = n.pos.length / 3; assert(ecken < 65536 && n.idx.every(i => i < ecken) && [...n.pos, ...n.nor, ...n.col, ...n.we].every(Number.isFinite), name);
  const prim = d.createPrimitive().setIndices(acc('SCALAR', Uint16Array.from(n.idx))).setMaterial(d.createMaterial(name).setRoughnessFactor(rau).setMetallicFactor(0).setDoubleSided(doppelt))
    .setAttribute('POSITION', acc('VEC3', Float32Array.from(n.pos))).setAttribute('NORMAL', acc('VEC3', Float32Array.from(n.nor)))
    .setAttribute('COLOR_0', acc('VEC3', Uint16Array.from(n.col, v => Math.round(65535 * klemme(v)))).setNormalized(true)).setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(n.jo))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(n.we)));
  figur.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(prim)).setSkin(skin)); console.log(`${name}: ${n.idx.length / 3} Dreiecke`);
}
for (const [name, [dauer, pose]] of Object.entries(CLIPS)) {
  const bilder = Math.round(dauer * 30), zeiten = acc('SCALAR', Float32Array.from({ length: bilder + 1 }, (_, i) => i / bilder * dauer)), q = {}, p = {}, clip = d.createAnimation(name);
  for (const [n] of KNOCHEN) { q[n] = []; p[n] = []; }
  for (let i = 0; i <= bilder; i++) { pose(i / bilder * dauer); for (const [n] of KNOCHEN) { const b = knochen[n].quaternion.toArray(), v = q[n].slice(-4); q[n].push(...(v.length && v.reduce((s, x, k) => s + x * b[k], 0) < 0 ? b.map(x => -x) : b)); p[n].push(...knochen[n].position.toArray()); } }
  const spur = (n, pfad, typ, werte) => { const s = d.createAnimationSampler().setInput(zeiten).setOutput(acc(typ, Float32Array.from(werte))); clip.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(knoten[n]).setTargetPath(pfad).setSampler(s)); };
  for (const [n] of KNOCHEN) { if (n !== 'Wurzel') spur(n, 'rotation', 'VEC4', q[n]); if (n === 'Becken' || n === 'Kehle') spur(n, 'translation', 'VEC3', p[n]); }
}
console.log(`Grösster Rest der Fussführung: ${(groessterRest * 1000).toFixed(1)} mm`);
d.getRoot().setExtras({ schrittlaenge: SCHRITT, takt: TAKT });
await d.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 10 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(ziel, d); console.log(`${ziel}: ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
