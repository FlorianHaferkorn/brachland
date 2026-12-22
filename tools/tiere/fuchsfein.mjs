/**
 * D840: Spürfuchs als Marionette, feine Fassung mit gebackenen Karten. Reines Node, rund eine Minute.
 *   node tools/tiere/fuchsfein.mjs <ausgabe.glb>
 * Körper: gesunder Rotfuchs aus `assets/referenz/duo02/rotfuchs.glb`, mit einer glatten Verformung an die Gelenke des geprüften
 * Marionettenskeletts (`assets/referenz/marionettenfuchs.glb`) gelegt. Gewichte und Clips kommen vom Skelett, der Kopf wird
 * in allen Clips gesenkt wie im Zielbild. Netze: Fell (Atlas), Geflecht (Rindenatlas), Haare (Karten mit Alpha), zwei Fernstufen.
 * Vorbild: docs/bilder/zielbild/g150-spuerfuchs-studie-06.png
 */
import { stat } from 'node:fs/promises';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { fern, gewichtsfeld, glatt, klemme, kurve, misch, mischF, netz, normiere, streu } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, eckeUV, einheit, faserzug, haarkarten, karte, mal, netzUV, pilzhut, quer, rau3, rindenatlas, schreibe, seil, streue, zug } from './hautbau.mjs';
import { ausHaltung, dateien, dehnfeld, haengean, hautbaum, hebe, hole, kuerze, nicke, ruhespuren, stelleUm } from './tierkoerper.mjs';

const ziel = process.argv[2]; if (!ziel) throw Error('Aufruf: node tools/tiere/fuchsfein.mjs <ausgabe.glb>');
const io = await dateien();
const d = await io.read('assets/referenz/marionettenfuchs.glb'), wurzel = d.getRoot(), skin = wurzel.listSkins()[0], gelenke = skin.listJoints();
const NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i])), J = Object.fromEntries(gelenke.map(g => [g.getName(), g.getWorldTranslation()]));
const vorbild = await io.read('assets/referenz/duo02/rotfuchs.glb'), Q = Object.fromEntries(vorbild.getRoot().listSkins()[0].listJoints().map(g => [g.getName(), g.getWorldTranslation()]));
let lauf = 0; const wuerfel = () => streu(++lauf, 23, 7), zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Gewichte vom geprüften Körper
const alt = [];
for (const k of wurzel.listNodes()) { if (!['Rost, Creme und Silber · Fell', 'Schwerer schwarzer Myzelfilz'].includes(k.getName())) continue; const p = k.getMesh().listPrimitives()[0], [P, G, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map(s => p.getAttribute(s)); for (let i = 0; i < P.getCount(); i++) { const w = W.getElement(i, []), j = G.getElement(i, []); if (!j.some((n, q) => w[q] > .02 && /^(Haken|Zugfaden)/.test(gelenke[n].getName()))) alt.push({ p: P.getElement(i, []), j, w }); } }
const feld = gewichtsfeld(alt, .02, .25);
/** Die Ohrmuschel folgt nur ihrem Gelenk; das Umkreisfeld mischt dort Nacken und Geflecht hinein und knüllt sie. */
const gewicht = (x, y, z) => { const o = glatt(.478, .505, y) * glatt(-.22, -.25, z) * glatt(.01, .026, Math.abs(x)); if (o < .01) return feld(x, y, z); const n = NR[x < 0 ? 'Ohr.L' : 'Ohr.R']; return normiere([[NR.Kopf, 1 - o], [n, o]]); };
const kopfgewicht = [[NR.Kopf, 0, 0, 0], [1, 0, 0, 0]];

await d.transform(resample());   // vor der neuen Haltung: Danach teilen sich alle neuen Spuren eine Zeitachse je Clip, das hält den Dateikopf klein
// ---- Haltung in allen Clips: Kopf tief, Lunte hängend wie im Zielbild. Die Zugfäden enden am Kopf und folgen ihm.
const LUNTE = { Lunte1: -.031, Lunte2: -.087, Lunte3: -.072, Lunte4: -.034, Lunte5: .002 }, FAEDEN = [1, 2, 3, 4, 5, 6].map(i => Array.from({ length: 10 }, (_, j) => `Zugfaden${i}.${j + 1}`));
{
  const welt = k => new Matrix4().fromArray(k.getWorldMatrix()), I = skin.getInverseBindMatrices(), ende = FAEDEN.map(k => gewicht(...J[k[9]]));
  const haengt = ([jo, we], p) => { const o = new Vector3(); we.forEach((w, k) => { if (w) o.addScaledVector(new Vector3(...p).applyMatrix4(new Matrix4().fromArray(I.getElement(jo[k], []))).applyMatrix4(welt(gelenke[jo[k]])), w); }); return o; };
  const versatz = Object.entries(LUNTE).map(([n, dy], i, A) => { const e = gelenke[NR[n]].getParentNode(); return [n, new Vector3(0, dy - (i ? A[i - 1][1] : 0), 0).applyQuaternion(new Quaternion().fromArray(e.getWorldRotation()).invert())]; });
  stelleUm(d, skin, ['Hals', 'Kopf', ...Object.keys(LUNTE), ...FAEDEN.flat()], K => {
    const vor = FAEDEN.map((k, i) => haengt(ende[i], J[k[9]]));
    nicke(K.Hals, -.79); nicke(K.Kopf, .46); for (const [n, v] of versatz) K[n].setTranslation(new Vector3(...K[n].getTranslation()).add(v).toArray());
    FAEDEN.forEach((k, i) => { const weg = haengt(ende[i], J[k[9]]).sub(vor[i]); k.forEach((n, j) => { const g = K[n], ort = new Vector3(...g.getWorldTranslation()).addScaledVector(weg, (j / 9) ** 1.3); g.setTranslation(ort.applyMatrix4(welt(g.getParentNode()).invert()).toArray()); }); });
  }, []);
  // Ein Faden ist 2 mm dick: Die Drehung seiner Gelenke sieht niemand, ihre Spuren kosten 100 KB.
  for (const a of wurzel.listAnimations()) for (const c of a.listChannels()) if (/^Zugfaden/.test(c.getTargetNode()?.getName()) && c.getTargetPath() !== 'translation') c.dispose();
}
// ---- Verformung Rotfuchs → Marionette. Umrisse stehen in Zielbild-Metern (`umriss.mjs`, Haltung `Halt@0.5`) und werden in die Bindelage zurückgerechnet.
const BILD = ausHaltung(d, skin, 'Halt', .5, gewicht, [0, 0, -.2]), paare = [], fuchs = hautbaum([hole(vorbild, 'Rotfuchs · gesunder Stand', p => p)]);
const kreis = (o, h) => { const t = fuchs.wurf(o, h); return t === undefined ? null : o.map((v, i) => v + h[i] * t); };
// Kopf: gleichmässig vergrössert um sein Gelenk, damit Ohren, Augen und Fang ihre Verhältnisse behalten
for (const [x, y, z] of [[-.004, .402, -.441], [-.006, .429, -.42], [-.007, .452, -.40], [-.008, .477, -.38], [-.007, .504, -.33], [-.006, .503, -.30], [-.010, .385, -.43], [-.006, .374, -.36], [-.006, .374, -.32], [.060, .43, -.36], [-.070, .43, -.355], [.074, .43, -.28], [-.082, .43, -.275], [.0266, .4509, -.3794], [-.0473, .4509, -.3739],
  [0, .487, -.262]]) paare.push([[x, y, z], [(x + .006) * 1.12, J.Kopf[1] + (y - Q.Kopf[1]) * 1.12, J.Kopf[2] + (z - Q.Kopf[2]) * 1.12]]);
// Ohren: weiter vorn angesetzt, lang und nach hinten gelegt
for (const [a, b, Z] of [[[.025, .507, -.314], [-.033, .507, -.306], [.028, .298, -.425]], [[.072, .512, -.287], [-.082, .514, -.282], [.07, .27, -.396]], [[.058, .508, -.281], [-.067, .51, -.274], [.052, .298, -.374]], [[.069, .5615, -.29], [-.076, .5615, -.279], [.062, .374, -.364]]]) paare.push([a, BILD(Z)], [b, BILD([-Z[0], Z[1], Z[2]])]);
// Rückenlinie, dann Kehle, Brust und Bauch: [Fuchs y, z, Zielbild y, z]
for (const [y, z, Y, Z] of [[.438, -.22, .315, -.275], [.422, -.18, .323, -.225], [.417, -.14, .325, -.18], [.412, -.10, .325, -.135], [.403, -.02, .322, -.055], [.407, .06, .322, .02], [.410, .10, .322, .06], [.412, .14, .320, .10], [.412, .18, .300, .14], [.400, .22, .268, .18], [.387, .26, .238, .225],
  [.323, -.26, .188, -.315], [.290, -.24, .180, -.285], [.259, -.22, .165, -.255], [.228, -.18, .155, -.215], [.225, -.14, .155, -.17], [.229, -.10, .16, -.13], [.239, -.02, .178, -.055], [.246, .02, .19, -.02], [.255, .06, .198, .015]]) paare.push([[0, y, z], BILD([0, Y, Z])]);
for (const s of [-1, 1]) {
  const L = s < 0 ? '.L' : '.R', je = (von, nach) => von && paare.push([von, nach]);
  for (const [x, y, z, X, Y, Z] of [[.062, .35, -.22, .062, .25, -.26], [.072, .318, -.16, .073, .245, -.195], [.069, .328, -.10, .073, .25, -.13], [.066, .339, -.02, .07, .255, -.055], [.058, .346, .08, .062, .26, .04], [.08, .292, .16, .076, .22, .125]]) je([s * x, y, z], BILD([s * X, Y, Z]));
  // Läufe: Achse aus dem Skelett, halbe Dicke längs und quer nach dem Zielbild abzüglich der Haare
  for (const [oben, unten, liste] of [['Unterarm', 'Vordermittelfuss', [[.05, .027, .022], [.35, .025, .020], [.68, .022, .018]]], ['Vordermittelfuss', 'Vorderzehen', [[0, .020, .017], [.55, .019, .017]]], ['Unterschenkel', 'Hintermittelfuss', [[.35, .029, .021], [.72, .022, .017]]], ['Hintermittelfuss', 'Hinterzehen', [[.02, .022, .015], [.35, .018, .0145], [.7, .0175, .015]]]]) for (const [t, dz, dx] of liste) {
    const [a, b, A, B] = [Q[oben + L], Q[unten + L], J[oben + L], J[unten + L]], m = a.map((v, k) => misch(v, b[k], t)), M = A.map((v, k) => misch(v, B[k], t)), quer2 = (p, q) => einheit([0, q[2] - p[2], p[1] - q[1]]), v = quer2(a, b), V = quer2(A, B);
    for (const [h, H, r] of [[v, V, dz], [v.map(x => -x), V.map(x => -x), dz], [[1, 0, 0], [1, 0, 0], dx], [[-1, 0, 0], [-1, 0, 0], dx]]) je(kreis(m, h), M.map((x, k) => x + H[k] * r));
  }
  for (const n of ['Vorderzehen', 'Hinterzehen']) { const a = Q[n + L], b = J[n + L]; for (const [dx, y, dz] of [[0, 0, 0], [0, .012, -.032], [.014, .008, -.01], [-.014, .008, -.01]]) je([a[0] + dx, y, a[2] + dz], [b[0] + dx * 1.5, y * 1.45 + .001, b[2] + dz * 1.3]); }
}
for (const [a, b] of [['Lunte0', 'Lunte1'], ['Lunte1', 'Lunte2'], ['Lunte2', 'Lunte3'], ['Lunte3', 'Lunte4'], ['Lunte4', 'Lunte5']]) paare.push([Q[a], J[b]]);
for (const [a, v, b, V, R] of [['Lunte1', 'Lunte0', 'Lunte2', 'Lunte1', .038], ['Lunte2', 'Lunte1', 'Lunte3', 'Lunte2', .041], ['Lunte3', 'Lunte2', 'Lunte4', 'Lunte3', .038], ['Lunte4', 'Lunte3', 'Lunte5', 'Lunte4', .024]]) {   // Umfang der Lunte
  const ta = einheit(Q[a].map((x, k) => x - Q[v][k])), tb = einheit(J[b].map((x, k) => x - J[V][k])), ua = anliegend([1, 0, 0], ta), ub = anliegend([1, 0, 0], tb), va = quer(ua, ta), vb = quer(ub, tb);
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = kreis(Q[a], [0, 1, 2].map(k => ua[k] * i + va[k] * j)); if (p) paare.push([p, J[b].map((x, k) => x + (ub[k] * i + vb[k] * j) * R)]); }
} paare.push([[0, .012, .46], [-.022, .052, .472]]);
const lege = dehnfeld(paare);
const roh = hole(vorbild, 'Rotfuchs · gesunder Stand', lege), rand = hole(vorbild, 'Lidwinkel und Nasenspiegel', lege), auge = hole(vorbild, 'Hornhaut und Iris', lege);

// ---- Befall: 0 = Fell, 1 = überwachsen. Gesicht, Bauch, Flankenfenster und Lunte bleiben Fuchs.
const nahe = (p, m, r) => Math.hypot((p[0] - m[0]) / r[0], (p[1] - m[1]) / r[1], (p[2] - m[2]) / r[2]);
function befall(p) {
  const [x, y, z] = p, w = .22 * rau3(x * 24, y * 24, z * 24) + .1 * rau3(x * 60 + 5, y * 60, z * 60);
  let b = glatt(.205, .27, y) * glatt(-.345, -.29, z) * glatt(.27, .2, z);
  for (const s of [-1, 1]) b = Math.max(b, glatt(1.15, .65, nahe(p, [s * .05, .30, -.15], [.05, .075, .075])), glatt(1.15, .6, nahe(p, [s * .05, .30, .135], [.05, .07, .07])));
  b = Math.max(b, .75 * glatt(.13, .19, z) * glatt(.36, .28, z) * glatt(-.02, .02, y - (.3 - (z - .18) * .75)));
  // Zwischen den Rippensträngen schaut das Fell durch.
  const rippe = glatt(1.1, .5, nahe(p, [Math.sign(x) * .05, .285, .0], [.06, .055, .095])); b = Math.max(b * (1 - .7 * rippe), rippe * .45);
  // Fenster im Geflecht: Schulter, Flanke, Schenkel
  for (const [Y, Z, r] of [[.262, -.245, .034], [.285, .055, .03], [.225, .115, .036], [.235, -.165, .03]]) b *= 1 - .8 * glatt(1.15, .55, Math.hypot((y - Y) * .8, z - Z) / r + .25 * w);
  // Die Ohren bleiben Ohren: nur Anflug am Ansatz.
  const ohr = glatt(.462, .492, y) * glatt(-.22, -.26, z);
  return klemme((b + w - .32) * 2.2) * glatt(-.41, -.36, z + (y < .4 ? .06 : 0)) * (1 - .8 * ohr);
}
// Der Wulst hebt die Haut an, bevor sie verringert wird: Schulter, Widerrist und Hüfte verlieren die Fuchskontur.
hebe(roh, p => { const b = befall(p) * glatt(.2, .27, p[1]); return b * (.004 + .009 * (.5 + .5 * rau3(p[0] * 34, p[1] * 34, p[2] * 22))) * glatt(.01, .035, p[1] - .2) * glatt(-.31, -.2, p[2] - (p[1] < .36 ? .05 : 0)) * (1 - glatt(.405, .43, p[1]) * glatt(-.2, -.25, p[2])); });
const haut = kuerze(roh, gewicht, 12600); console.log(`Körper: ${roh.idx.length / 3} → ${haut.idx.length / 3} Dreiecke`);
haengean(haut, kuerze(rand, gewicht, 1100, .05));
haengean(haut, kuerze(auge, gewicht, 700, .05));

// ---- Nachschlagen auf der dichten Fläche: Farbe und Verschattung
// Drei Flächen in einem Baum: Körper (0), Lider mit Nase (1), Hornhaut (2).
const { naechste, art, ao, wurf } = hautbaum([roh, rand, auge]);

// ---- Fellstrich: am Kopf nach hinten, am Rumpf nach hinten unten, an den Läufen abwärts, an der Lunte ihrer Achse nach
function strich(p) { const [x, y, z] = p, lun = glatt(.19, .26, z) * glatt(.42, .34, y + (z - .2)), ko = glatt(-.29, -.34, z), be = glatt(.25, .17, y) * (1 - lun) * (1 - ko); const a = [x * 1.5, -.34, 1], b = [x * 6, .18 - (y < .37 ? .35 : 0), 1], c = [0, -1, .12], e = [-.05, -.75, .62]; return [0, 1, 2].map(k => (a[k] * (1 - lun) * (1 - ko) + b[k] * ko) * (1 - be) + c[k] * be + e[k] * lun); }
const RIND = { tief: [.008, .0045, .0035], mitte: [.042, .018, .011], grat: [.135, .06, .034], saum: [.42, .29, .18], moos: [.1, .105, .018] };
function stoff(p, n) {
  const grund = naechste(p), was = art(); if (was === 2) return { f: grund.map((v, k) => v * [1.5, 1.15, .7][k]), r: .07, h: 0 };
  const A = ao(p, n), b = befall(p), st = anliegend(strich(p), n), kopf = glatt(-.35, -.39, p[2]);
  const l1 = zug(p, st, 620, 930, kopf, .0011, 9), l2 = zug(p, st, 210, 315, kopf, .0022, 7, 9) * misch(1, .3, kopf), l3 = faserzug(p, st, 80, .004, 4, 17) * (1 - kopf), nass = glatt(.33, .1, p[1]) * .6 + .4;
  // Nasses Fell: Büschel mit dunklen Gassen, hellere Spitzen.
  const buesch = klemme(.5 + .62 * l2 + .22 * l3), haar = klemme(.5 + .7 * l1); let f = grund.map((v, k) => v * [.80, .58, .42][k]); const nase = was === 1, lu = glatt(.21, .27, p[2]) * glatt(.42, .3, grund[2] / (grund[0] + .01)); f = mischF(f, [.36, .105, .022], lu * .7);
  f = f.map(v => v * (nase ? 1 : misch(.2, 1.25, buesch ** 1.1) * misch(.62, 1.32, haar))); let h = nase ? .0002 * rau3(p[0] * 900, p[1] * 900, p[2] * 900) : (.0013 * buesch + .0006 * haar) * misch(1, .45, kopf), r = nase ? .28 : misch(.74, .5, buesch * nass);
  // Lehm an den Pfoten
  const lehm = glatt(.07, .01, p[1] + .02 * l3) * .55; f = mischF(f, [.03, .02, .013], lehm);
  if (b > .01) {
    // Geflecht: verdrehte Stränge laufen über den Rücken und umschliessen Schulter und Hüfte.
    const q = [p[0] + .012 * rau3(p[0] * 18, p[1] * 18, p[2] * 18), p[1] + .02 * rau3(p[0] * 14 + 7, p[1] * 14, p[2] * 14), p[2]], zug = anliegend([.25 * Math.sin(q[2] * 38), .9 * Math.sin(q[2] * 21 + q[1] * 9), 1], n), zug2 = anliegend([.1, -1, .55 * Math.sin(q[2] * 30)], n);
    const g = a => 1 - Math.abs(a), s1 = g(faserzug(q, zug, 62, .006, 6, 3)) ** 2.2, s2 = g(faserzug(q, zug2, 74, .005, 5, 31)) ** 2.6, s3 = g(faserzug(p, zug, 210, .003, 6, 47)) ** 2, s = Math.max(s1, s2 * .92) * .75 + s3 * .25, deck = klemme(b * 1.5 - .75 + s * 1.15), F = klemme(.5 + .7 * faserzug(p, zug, 640, .0014, 7, 60));
    const c = mischF(mischF(RIND.tief, RIND.mitte, s * 1.7 - .2), RIND.grat, klemme((s - .55) * 1.9) * (.45 + .75 * F)), moos = klemme(rau3(p[0] * 38, p[1] * 38, p[2] * 38) * 1.8 - .85 + n[1] * .4) * b; const cm = mischF(c, RIND.moos.map(v => v * (.5 + F)), moos * .85);
    f = mischF(f.map(v => v * misch(1, .45, b)), cm, deck); h = misch(h, .0008 + .0046 * s + .0005 * F, deck); r = misch(r, misch(.62, .3, s) + moos * .35, deck);
  }
  const dunkel = misch(.3, 1, klemme((A - .15) / .75)); return { f: f.map(v => v * dunkel), r: klemme(r, .08, 1), h };
}
const t0 = Date.now();
const atlas = abwickeln(haut, 1024, { teil: p => { naechste(p); if (art()) return [5 + art(), art() === 2 ? 3 : 1.6]; return p[2] < -.33 ? [1, 1.75] : p[1] < .2 && p[2] < .2 ? [p[2] < -.05 ? 2 : 3, .95] : p[2] > .2 && p[1] < .33 ? [4, .9] : [0, 1]; } });
const fellbild = await bilder(backe(atlas, stoff), { farbeQ: 64, normalQ: 44, rauB: 512, rauQ: 50 }); console.log(`Fell gebacken: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Object.values(fellbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Geflecht
const geflecht = netzUV(), haare = netzUV(), anKoerper = (_, p) => gewicht(...p), FEIN = [.375, .5];
/** Hautstelle zu Längslage und Winkel um die Rumpfachse (0 = oben, positiv = rechts). */
function stelle(z, w, hoch = 0) { const cy = z < -.2 ? misch(.3, .37, klemme((-.2 - z) / .12)) : z > .14 ? misch(.3, .27, (z - .14) / .1) : .295, r = [Math.sin(w), Math.cos(w)]; const q = (wurf([0, cy, z], [r[0], r[1], 0]) ?? .05) + hoch; return [r[0] * q, cy + r[1] * q, z]; }
const ton = (a, b = .25) => { const h = a * zwischen(1 - b, 1 + b); return () => [h, h * zwischen(.94, 1), h * .97]; }, seilton = (k, moos = 0) => { const h = zwischen(.75, 1.1) * k; return () => mischF([h, h, h], [.75 * h, 1.15 * h, .45 * h], moos); };
const HAKEN = ['Schulter', 'Becken'].map(n => ({ n, k: [1, 2, 3, 4].map(i => 'Haken' + n + i), wirt: n === 'Schulter' ? 'Brust' : 'Becken' })), spitzen = [], oben = [];
for (const h of HAKEN) {
  const g = h.k.map(n => J[n]), f = h.n === 'Schulter' ? -1 : 1, N = 40, ansatz = [g[0][0] * .3, g[0][1] - .045, g[0][2] - .035 * f], ende = [g[3][0] + .004, g[3][1] - .06, g[3][2] - .012 * f];
  const mitte = kurve([ansatz, [g[0][0] * .7, g[0][1] + .04, g[0][2] - .01 * f], [misch(g[0][0], g[1][0], .5), misch(g[0][1], g[1][1], .55), misch(g[0][2], g[1][2], .22)], g[1], [misch(g[1][0], g[2][0], .5), Math.max(g[1][1], g[2][1]) + .038, misch(g[1][2], g[2][2], .5)], g[2], g[3], ende], N);
  mitte.forEach((p, i) => { const s = i / N, a = .017 * glatt(.08, .3, s) * glatt(1, .85, s); p[0] += a * 1.3 * rau3(i * .3, f * 7, 1); p[1] += a * rau3(i * .3, f * 7, 4); p[2] += a * rau3(i * .3, f * 7, 9); });
  const gew = s => { const q = klemme(s * 7 - 1, 0, 5.999), S = [0, .5, 1, 1.5, 2, 3, 3], v = misch(S[Math.min(6, Math.floor(q))], S[Math.min(6, Math.floor(q) + 1)], q % 1), a = Math.floor(v), t = v - a, w = glatt(.2, .03, s); return normiere([[NR[h.wirt], w], [NR[h.k[a]], (1 - w) * (1 - t)], [NR[h.k[Math.min(3, a + 1)]], (1 - w) * t]]); };
  const dick = s => misch(.041, .0155, glatt(0, .9, s)) + .034 * glatt(.2, 0, s) - (s > .8 ? .0135 * glatt(.8, 1, s) : 0);
  seil(geflecht, mitte, s => dick(s) * .86, gew, { seiten: 10, meter: .26, farbe: (s, p) => { const m = klemme(rau3(p[0] * 20, p[1] * 20, p[2] * 14 + f) * 1.4); return mischF([.95, .95, .95], [.8, 1, .5], m * .7 * glatt(.35, .6, s)); }, beule: .3, saat: f });
  h.mitte = mitte; h.dick = dick; h.gew = gew;
  const dreibein = i => { const t = einheit(mitte[Math.min(N, i + 1)].map((v, k) => v - mitte[Math.max(0, i - 1)][k])), u = anliegend([1, 0, 0], t); return [u, quer(t, u)]; };
  // Verdrehte Aussenstränge reissen die Kontur auf.
  for (let k = 0; k < 6; k++) { const w0 = k / 6 * 6.28, dreh = (k % 2 ? 7 : 4.5) * f, von = zwischen(0, .12), bis = zwischen(.8, .99), i0 = Math.round(von * N), i1 = Math.round(bis * N), bahn = []; for (let i = i0; i <= i1; i += i % 3 === 2 ? 2 : 1) { const s = i / N, [u, v] = dreibein(i), w = w0 + dreh * s, r = dick(s) * (.86 + .26 * rau3(k * 5, s * 9, f)); bahn.push(mitte[i].map((m, q) => m + (u[q] * Math.cos(w) + v[q] * Math.sin(w)) * r)); } seil(geflecht, bahn, t => dick(misch(von, bis, t)) * (.3 + .1 * rau3(k * 9, t * 14, 2)) * glatt(1.02, .9, t), t => gew(misch(von, bis, t)), { seiten: 5, meter: .16, streifen: FEIN, farbe: seilton(.95) }); }
  // Seitenhaken: zweigen ab, steigen kurz und krümmen sich zur Kralle nach unten.
  for (const [s, seit, lang, vor] of [[.36, .5, .17, 1], [.44, -.8, .15, -.9], [.55, .9, .2, .55], [.62, -.55, .21, 1], [.74, .8, .14, .4], [.84, -.8, .11, .3]]) {
    const i = Math.round(s * N), p = mitte[i], G = gew(s), z = f * vor, bahn = kurve([p, [p[0] + seit * lang * .3, p[1] + lang * .16, p[2] + z * lang * .4], [p[0] + seit * lang * .5, p[1] - lang * .02, p[2] + z * lang * .82], [p[0] + seit * lang * .52, p[1] - lang * .42, p[2] + z * lang * .98], [p[0] + seit * lang * .44, p[1] - lang * .74, p[2] + z * lang * .8], [p[0] + seit * lang * .38, p[1] - lang * .84, p[2] + z * lang * .62]], 16).map((q, j) => q.map((v, k) => v + .006 * glatt(0, 4, j) * rau3(j * .5 + s * 40, k * 5, f)));
    const r0 = dick(s) * .62, R = t => misch(r0, .0022, t ** .85); seil(geflecht, bahn, R, G, { seiten: 7, meter: .18, farbe: seilton(.95, klemme(wuerfel() - .55)), beule: .3 });
    for (let k = 0; k < 2; k++) { const w0 = k * 3.1 + s * 9; seil(geflecht, bahn.map((q, j) => { const w = w0 + j * .55, r = R(j / 16) * .85; return [q[0] + Math.cos(w) * r, q[1] + Math.sin(w) * r, q[2] + Math.sin(w + 1.3) * r * .6]; }), t => R(t) * .42 + .0006, G, { seiten: 4, meter: .12, streifen: FEIN, farbe: seilton(.9) }); }
    spitzen.push([bahn[16], G]); bahn.forEach((q, j) => { if (j > 1) oben.push([q, G, R(j / 16), f]); });
  }
  spitzen.push([ende, gew(1)]); mitte.forEach((p, i) => { if (i > 8) oben.push([p, gew(i / N), dick(i / N), f], [p, gew(i / N), dick(i / N), f]); });
}
// Wurzelstränge graben sich fächerförmig in Schulter, Hals und Hüfte.
for (const h of HAKEN) for (let i = 0; i < 15; i++) {
  // Der Strang beginnt verjüngt am Stamm, läuft an ihm herab und erst dann in den Körper.
  const p0 = J[h.k[0]], w = i / 15 * 6.28 + .2, z1 = klemme(p0[2] + Math.cos(w) * zwischen(.09, .2), -.275, .23), w1 = Math.sin(w) * zwischen(1, 2.2), so = zwischen(.2, .42), am = (s, q) => { const m = h.mitte[Math.round(s * 40)], R = h.dick(s) * q; return [m[0] + Math.sin(w + s * 3) * R, m[1], m[2] + Math.cos(w + s * 3) * R]; };
  const bahn = kurve([am(so, .7), am(so * .72, 1), am(so * .48, 1.02), [p0[0] * .5 + Math.sin(w) * .055, p0[1] + .022, p0[2] + Math.cos(w) * .062], stelle(misch(p0[2], z1, .62), w1 * .55, .009), stelle(misch(p0[2], z1, .85), w1 * .8 + .1 * Math.sin(i), .006), stelle(z1, w1, .001)], 17);
  seil(geflecht, bahn, t => (t < .3 ? misch(.004, .0155, t / .3) : misch(.0155, .003, (t - .3) / .7)) * zwischen(.9, 1.1), (t, p) => (t < .5 ? h.gew(so * (1 - t * 1.3)) : gewicht(...p)), { seiten: 4, meter: .17, farbe: seilton(1), beule: .25 });
}
for (const s of [-1, 1]) {
  for (let i = 0; i < 8; i++) { const z = misch(-.1, .072, i / 7); seil(geflecht, Array.from({ length: 13 }, (_, k) => { const t = k / 12; return stelle(z + .04 * t - .035 * t * t + .004 * Math.sin(k * 1.7 + i), s * misch(.25, 2.45 + .2 * rau3(i, s, 1), t), .005); }), t => misch(.0125, .0042, t) * (.85 + .35 * rau3(i * 3, t * 9, s)), anKoerper, { seiten: 5, streifen: FEIN, meter: .15, farbe: seilton(1) }); }
  for (let i = 0; i < 22; i++) { const hals = i % 4 === 0, z0 = hals ? zwischen(-.33, -.29) : zwischen(-.33, -.02), z1 = hals ? zwischen(-.12, -.05) : zwischen(.0, .215), w0 = s * (hals ? zwischen(1, 1.8) : zwischen(.05, 1.35)), w1 = s * zwischen(.3, 1.9), ph = zwischen(0, 6), amp = zwischen(.12, .32); seil(geflecht, Array.from({ length: 14 }, (_, k) => { const t = k / 13; return stelle(misch(z0, z1, t), misch(w0, w1, t) + amp * Math.sin(t * 7 + ph), .003 + .004 * Math.abs(Math.sin(t * 5 + ph))); }), t => (i % 3 ? .0036 : .0074) * (.4 + .6 * Math.sin(Math.PI * klemme(t, .04, .96))), anKoerper, { seiten: i % 3 ? 4 : 5, streifen: FEIN, meter: .13, farbe: seilton(1.05, i % 5 ? 0 : .5) }); }
  // Um Schulter und Schenkel gewickelt, nach unten dünner.
  for (const [a, b, r, n] of [['Oberarm', 'Unterarm', .034, 3], ['Oberschenkel', 'Unterschenkel', .05, 4], ['Unterschenkel', 'Hintermittelfuss', .028, 3]]) for (let i = 0; i < n; i++) { const L = s < 0 ? '.L' : '.R', A = J[a + L], D = J[b + L].map((v, k) => v - A[k]), t0 = einheit(D), u = anliegend([1, 0, 0], t0), v = quer(t0, u), w0 = i * 2.3; seil(geflecht, Array.from({ length: 13 }, (_, k) => { const t = k / 12, w = w0 + t * 4.2 * s, p = [0, 1, 2].map(j => A[j] + D[j] * (.02 + t * .9)), aus = [0, 1, 2].map(j => u[j] * Math.cos(w) + v[j] * Math.sin(w)); const h = wurf(p.map((q, j) => q + aus[j] * .11), aus.map(q => -q)), R = h !== undefined ? klemme(.11 - h, r * .5, r * 1.35) + .0015 : r; return p.map((q, j) => q + aus[j] * R); }), t => misch(.0058, .0022, t), anKoerper, { seiten: 4, streifen: FEIN, meter: .13, farbe: seilton(1) }); }
  // Durchhängende Schlingen unter Brust und Bauch.
  for (let i = 0; i < 5; i++) { const z0 = zwischen(-.2, -.02), z1 = z0 + zwischen(.07, .15), a = stelle(z0, s * zwischen(1.7, 2.2), .001), b = stelle(Math.min(.12, z1), s * zwischen(1.6, 2.1), .001), t = zwischen(.02, .045); seil(geflecht, Array.from({ length: 9 }, (_, k) => { const q = k / 8; return [0, 1, 2].map(j => misch(a[j], b[j], q) + (j === 1 ? -t * 4 * q * (1 - q) : 0)); }), () => .0021, anKoerper, { seiten: 3, streifen: FEIN, farbe: seilton(1) }); }
}
// Konsolenpilze: drei schwere Fächer an der linken Schulter, zwei an der Hüfte, einer am Ohr; rechts schwächer. An den Haken sitzen kleine Kränze.
const HUT = { tief: .45 }; const setzHut = (p, aus, r, g, o = {}) => pilzhut(geflecht, p, aus, r, g, wuerfel, { ...HUT, farbe: [zwischen(.85, 1.05), zwischen(.85, 1), zwischen(.85, 1)], ...o });
for (const [s, z, w, r, vor, U] of [[-1, -.165, .95, .088, -.55, 26], [-1, -.115, .72, .112, -.1, 28], [-1, -.06, .55, .075, .3, 22], [-1, -.225, 1.15, .06, -.8, 20], [-1, .115, .85, .092, -.35, 26], [-1, .165, 1.15, .072, .1, 22], [-1, .1, .5, .055, .4, 18], [-1, .135, 1.75, .058, -.3, 18], [1, -.15, .9, .085, -.4, 24], [1, -.095, .62, .07, .2, 20], [1, .125, .85, .08, -.2, 22], [1, .165, 1.2, .055, .2, 18], [1, -.215, 1.15, .05, -.7, 16]]) { const p = stelle(z, s * w, -.006); setzHut(p, [s, 0, vor], r * 1.22, gewicht(...p), { U, R: 5 }); }
{ // Schädel: Stränge ziehen vom Nacken zwischen den Ohren bis über die Brauen, Konsolen sitzen vor den Ohren.
  const auf = (x, Z, h = .003) => { const p = BILD([x, .30, Z]), q = wurf([x * .6, p[1] - .05, p[2]], einheit([x * .4, .05, 0])); return q === undefined ? p : [0, 1, 2].map(k => [x * .6, p[1] - .05, p[2]][k] + einheit([x * .4, .05, 0])[k] * (q + h)); };
  for (let i = 0; i < 13; i++) { const x = misch(-.05, .05, i / 12), vorn = zwischen(-.452, -.425); seil(geflecht, kurve([-.30, -.33, -.36, -.385, -.41, vorn].map((z, k) => { const p = auf(x * [1.3, 1.2, 1, .85, .9, 1.05][k] + zwischen(-.005, .005), z, .004); return [p[0], p[1], p[2]]; }), 18), t => misch(.0075, .0016, t ** 1.4) * zwischen(.85, 1.15), (t, p) => gewicht(...p), { seiten: 4, meter: .17, farbe: seilton(1), beule: .25 }); }
  for (const [x, y, z, aus, gr, U] of [[-.052, .288, -.418, [-1, .1, -.35], .056, 22], [-.05, .30, -.392, [-1, .15, .15], .044, 18], [-.044, .272, -.436, [-.8, 0, -.8], .034, 16], [.05, .286, -.428, [1, .1, -.6], .046, 18], [.05, .30, -.40, [1, .15, 0], .034, 14]]) setzHut(BILD([x, y, z]), aus, gr, kopfgewicht, { U });
}
for (let i = 0; i < 15; i++) { const [p, g, r, f] = oben[Math.floor((i + .5) / 15 * oben.length)], s = i % 2 ? 1 : -1; setzHut([p[0] + s * r * .4, p[1] + r * .35, p[2]], [s, 0, zwischen(-.7, .7) * f], zwischen(.03, .052), g, { U: 14, R: 3, steil: .12, tief: .3 }); }
// Zugfäden folgen ihren eigenen Gelenken, damit die Spannung sichtbar bleibt.
for (let i = 1; i <= 6; i++) { const k = Array.from({ length: 10 }, (_, j) => `Zugfaden${i}.${j + 1}`); seil(geflecht, k.map(n => J[n]), t => .0017 + .0008 * Math.sin(t * 31), s => normiere([[NR[k[Math.round(s * 9)]], 1]]), { seiten: 3, streifen: FEIN, farbe: () => [1.2, 1.1, 1] }); }
const rinde = await rindenatlas(1024, { tief: [.006, .0035, .003], mitte: [.038, .0165, .0105], grat: [.135, .06, .034], saum: [.4, .26, .15], moos: [.12, .115, .014], hut: [.06, .021, .011], hutTief: [.01, .0045, .0035], falte: [.6, .47, .33], falteTief: [.1, .055, .032], moosig: .35 }, { farbeQ: 72, normalQ: 46, rauB: 512, rauQ: 55 });
console.log(`Rinde: ${Object.values(rinde).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Haare: Fellbüschel, Myzelfransen, hängende Perlenschnüre, Tasthaare
const FELD = (s, z) => [s, z, 4, 4];
const haarbild = await haarkarten(512, 4, 4, (s, z) => {
  const r = i => streu(i, s * 7 + 3, z * 13 + 5), aus = [];
  if (z < 2) { const n = z ? 16 : 30, eng = z ? .5 : .3; for (let i = 0; i < n; i++) { const x0 = misch(.1, .9, r(i * 9)), sp = misch(.5 + (s - 1.5) * .05, x0, eng + .25 * r(i * 9 + 1)), l = misch(.62, .98, r(i * 9 + 2)), b = (r(i * 9 + 3) - .5) * .16; aus.push({ punkte: [[x0, 0], [misch(x0, sp, .3) + b, l * .35], [misch(x0, sp, .72) + b, l * .7], [sp + b * .5, l]], dick: misch(.008, .016, r(i * 9 + 4)), hell: misch(.42, 1, r(i * 9 + 5)), wurzel: .4 }); } }
  else if (z === 2) { for (let i = 0; i < 13; i++) { let x = misch(.08, .92, r(i * 9)); const l = misch(.35, .97, r(i * 9 + 1)), P = [[x, 0]]; for (let k = 1; k < 7; k++) { x += (r(i * 31 + k) - .5) * .13; P.push([klemme(x, .04, .96), l * k / 6]); } aus.push({ punkte: P, dick: misch(.006, .013, r(i * 9 + 2)), hell: misch(.35, .85, r(i * 9 + 3)), wurzel: .8 }); } }
  else if (s < 2) { for (let i = 0; i < 4; i++) { const x = .14 + i * .24, l = misch(.55, .97, r(i)), P = [0, .25, .5, .75, 1].map((t, k) => [x + (r(i * 5 + k) - .5) * .05, t * l]); aus.push({ punkte: P, dick: .009, hell: .7, wurzel: 1, lauf: t => .75 + 1.7 * Math.max(0, Math.sin(t * 47 + i)) ** 9 + (t > .94 ? 1.7 : 0) }); } }
  else if (s === 2) { for (let i = 0; i < 46; i++) { const x = misch(.15, .85, r(i * 3)), w = (r(i * 3 + 1) - .5) * .5, l = misch(.3, .8, r(i * 3 + 2)); aus.push({ punkte: [[x, 0], [x + w * .4, l * .5], [x + w, l]], dick: .013, hell: misch(.35, 1, r(i * 7)), wurzel: .4 }); } }
  else for (let i = 0; i < 3; i++) aus.push({ punkte: [[.25 + i * .25, 0], [.25 + i * .25, .5], [.25 + i * .25, .97]], dick: .012, hell: .95, wurzel: .9 });
  return aus;
});
console.log(`Haaratlas: ${(haarbild.length / 1024).toFixed(0)} KB`);
const rein = p => naechste(p).map((v, k) => v * [.92, .70, .54][k] * 1.05);
streue(haut, 1850, (p, n) => { if (p[2] < -.40 || p[1] > .49) return 0; if (p[2] < -.33) return p[1] < .4 ? 1.1 : .25; const b = befall(p); return (p[1] < .05 ? .05 : p[1] < .16 ? .45 : p[2] > .2 ? 1.9 : 1) * (1 - .93 * b); }, wuerfel, ({ p, n, g }) => {
  const lun = p[2] > .2, bein = p[1] < .2 && !lun, st = strich(p); st[0] += zwischen(-.3, .3); st[1] += zwischen(-.22, .22); const S = anliegend(st, n), l = lun ? zwischen(.03, .055) : bein ? zwischen(.012, .022) : p[2] < -.3 ? zwischen(.02, .038) : p[1] < .27 ? zwischen(.03, .052) : zwischen(.024, .042), A = misch(.55, 1, ao(p, n)), h = zwischen(.75, 1.2) * A;
  karte(haare, p, n, S, l, l * zwischen(.45, .7), lun ? .34 : bein ? .16 : .2, rein(p).map(v => v * h), g, FELD(Math.floor(wuerfel() * 4), wuerfel() < .6 ? 0 : 1), { knick: !bein && p[2] > -.3, spitze: 1, unten: lun ? .05 : .004, fall: p[1] < .27 && !bein ? .3 : .1 });
});
const FADEN = [[.16, .085, .048], [.24, .15, .085], [.09, .05, .032]], faden = () => FADEN[Math.floor(wuerfel() * 3)].map(v => v * zwischen(.8, 1.4));
// Fransen aus dem Geflecht am Körper und an den Haken.
streue(haut, 460, (p) => (p[2] < -.36 ? 0 : befall(p)), wuerfel, ({ p, n, g }) => { const S = anliegend([zwischen(-.5, .5), -1, zwischen(-.3, .6)], n), l = zwischen(.022, .05); karte(haare, p, n, S, l, l * .6, zwischen(.15, .6), faden(), g, FELD(Math.floor(wuerfel() * 4), 2), { knick: false, fall: .35, unten: .02, tief: -.003 }); });
for (let i = 0; i < 480; i++) { const [p, g, r] = oben[Math.floor(wuerfel() * oben.length)], w = zwischen(0, 6.28), n = einheit([Math.sin(w), Math.cos(w), zwischen(-.4, .4)]), S = anliegend([zwischen(-.5, .5), -1, zwischen(-.7, .7)], n), l = zwischen(.02, .045); karte(haare, p.map((v, k) => v + n[k] * r * .85), n, S, l, l * .7, zwischen(.1, .5), faden(), g, FELD(Math.floor(wuerfel() * 4), 2), { knick: false, fall: .45 }); }
// Moos auf den Oberseiten
for (let i = 0; i < 210; i++) { const e = oben[Math.floor(wuerfel() * oben.length)], amK = i % 3 === 0, w = zwischen(-1.1, 1.1), p = amK ? stelle(zwischen(-.28, .19), zwischen(-1, 1), .004) : [e[0][0] + Math.sin(w) * e[2] * .9, e[0][1] + Math.cos(w) * e[2] * .9, e[0][2]], n = einheit([Math.sin(w), Math.cos(w), 0]), a = zwischen(0, 6.28), l = zwischen(.012, .024); karte(haare, p, n, anliegend([Math.cos(a), -.2, Math.sin(a)], n), l, l * 1.2, zwischen(.3, .8), mischF([.13, .14, .02], [.26, .2, .03], wuerfel()), amK ? gewicht(...p) : e[1], FELD(2, 3), { knick: false, fall: .5 }); }
// Hängende Perlenschnüre: gekreuzte Karten, unten ein Tropfen
for (let i = 0; i < 120; i++) { const e = i < 13 ? [spitzen[i % spitzen.length][0], spitzen[i % spitzen.length][1], .002] : oben[Math.floor(wuerfel() * oben.length)], amK = i % 6 === 5, p = amK ? stelle(zwischen(-.2, .1), (i % 2 ? 1 : -1) * zwischen(1.9, 2.6), .001) : [e[0][0] + zwischen(-1, 1) * e[2] * .6, e[0][1] - e[2] * .6, e[0][2]], l = amK ? zwischen(.02, .06) : zwischen(.04, .13), a = zwischen(0, 3.14), n = [Math.cos(a), 0, Math.sin(a)]; karte(haare, p, n, [0, -1, 0], l, zwischen(.02, .035), 0, i % 3 ? [.3, .2, .11] : [.2, .19, .04], amK ? gewicht(...p) : e[1], FELD(i % 2, 3), { knick: false, fall: 0, tief: 0, spitze: 1.4 }); }
// Tasthaare
for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = [s * .014, .368 + (i % 3) * .003, -.464 + i * .006]; karte(haare, p, einheit([s, .15, 0]), einheit([s * .75, zwischen(-.35, .1), .6]), zwischen(.03, .05), .012, .02, [.5, .45, .38], kopfgewicht, FELD(3, 3), { fall: .15 }); }

// ---- Spuren, die nur die Ruhelage wiederholen, tragen nichts bei und machen den Kopf der Datei gross.
console.log(`${ruhespuren(wurzel, ['Becken'])} ruhende Spuren entfernt`);

// ---- Fernstufen aus denselben Netzen, Farbe an den Ecken
const fernfell = netz(); { const f = kuerze(roh, gewicht, 2300, .06); for (let i = 0; i < f.pos.length / 3; i++) { const p = f.pos.slice(i * 3, i * 3 + 3), n = f.nor.slice(i * 3, i * 3 + 3), b = befall(p); f.col.splice(i * 3, 3, ...mischF(naechste(p).map((v, k) => v * [.8, .66, .55][k]), [.05, .028, .018], b).map(v => v * misch(.35, 1, ao(p, n)))); } haengean(fernfell, f); }
const ohneUV = (n, c) => ({ ...n, col: n.col.map((v, i) => v * c[i % 3]) }), ferngeflecht = fern(ohneUV(geflecht, [.075, .042, .028]), 3300);

const elter = wurzel.listNodes().find(k => k.getName() === 'Spuerfuchs'); for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); } for (const t of wurzel.listTextures()) t.dispose();
const summe = schreibe(d, elter, skin, [
  { name: 'Fell', netz: atlas.netz, bilder: fellbild, farben: false }, { name: 'Geflecht', netz: geflecht, bilder: rinde, doppelt: true, raster: 4096 },
  { name: 'Haare', netz: haare, rau: .5, bilder: { farbe: haarbild }, maske: .4, doppelt: true, raster: 4096 }, { name: 'Fell_fern', netz: fernfell, rau: .7 }, { name: 'Geflecht_fern', netz: ferngeflecht, rau: .5, doppelt: true },
]);
d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
