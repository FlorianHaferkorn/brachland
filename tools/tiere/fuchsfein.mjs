/**
 * D840/D980–D994: Spürfuchs als Marionette, feine Fassung mit gebackenen Karten. Reines Node, rund eine Minute.
 *   node tools/tiere/fuchsfein.mjs <ausgabe.glb>
 * Körper: gesunder Rotfuchs aus `assets/referenz/duo02/rotfuchs.glb`, mit einer glatten Verformung an die Gelenke des geprüften
 * Marionettenskeletts (`assets/referenz/marionettenfuchs.glb`) gelegt. D980: Die Bindelage ist die Haltung des Zielbilds, alle Orte unten
 * stehen deshalb in Zielbild-Metern; Gewichte kommen aus dem Fuchskörper selbst. D981: Schritt und Trab rechnet `fuchsclips.mjs`.
 * Netze: Fell (Atlas), Geflecht (Rindenatlas), Haare (Karten mit Alpha), zwei Fernstufen.
 * Vorbild: docs/bilder/zielbild/g150-spuerfuchs-studie-06.png
 */
import { stat } from 'node:fs/promises';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix4, Vector3 } from 'three';
import { fern, glatt, klemme, kurve, misch, mischF, netz, normiere, streu } from './formnetz.mjs';
import { schreibeGang } from './fuchsclips.mjs';
import { abwickeln, anliegend, backe, bilder, eckeUV, einheit, faserzug, felder, haarkarten, karte, mal, netzUV, normalen, quer, rau3, rauP, schreibe, seil as strang, streue, zug } from './hautbau.mjs';
import { dateien, dehnfeld, glattgewicht, haengean, hautbaum, hebe, hole, kuerze, normalenfeld, ruhespuren, schlanke, stelleUm, stillespuren } from './tierkoerper.mjs';

const ziel = process.argv[2]; if (!ziel) throw Error('Aufruf: node tools/tiere/fuchsfein.mjs <ausgabe.glb>');
const io = await dateien(12);
const d = await io.read('assets/referenz/marionettenfuchs.glb'), wurzel = d.getRoot(), skin = wurzel.listSkins()[0];
const vorbild = await io.read('assets/referenz/duo02/rotfuchs.glb'), Q = Object.fromEntries(vorbild.getRoot().listSkins()[0].listJoints().map(g => [g.getName(), g.getWorldTranslation()]));
let lauf = 0; const wuerfel = () => streu(++lauf, 23, 7), zwischen = (a, b) => misch(a, b, wuerfel());
/** Bildpunkt der Studie 06 → Ort in Metern. `q`: seitlicher Ort, negativ zur Kamera. 1.408 Bildpunkte je Meter in der Körpermitte, Boden bei 885, Kamera 2,5 m entfernt: Was näher steht, erscheint grösser. */
const px = (x, y, q = 0) => { const k = (2.5 + q) / 2.5; return [q, .265 + ((885 - y) / 1408 - .265) * k, -.0867 + ((x - 890) / 1408 + .0867) * k]; };

// ---- Haltung in allen Clips
await d.transform(resample());   // vor der neuen Haltung: Danach teilen sich alle neuen Spuren eine Zeitachse je Clip, das hält den Dateikopf klein
{ // Die 60 Gelenke der Zugfäden entfallen: Ein Faden hängt mit seinen beiden Enden an Bogen und Kopf und folgt beiden (D980).
  for (const a of wurzel.listAnimations()) for (const c of a.listChannels()) if (/^Zugfaden/.test(c.getTargetNode()?.getName())) c.dispose();
  for (const g of skin.listJoints()) if (/^Zugfaden/.test(g.getName())) { skin.removeJoint(g); g.dispose(); }
}
const gelenke = skin.listJoints(), NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i]));
const binde = () => { const I = new Float32Array(gelenke.length * 16); gelenke.forEach((g, i) => new Matrix4().fromArray(g.getWorldMatrix()).invert().toArray(I, i * 16)); skin.setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(I).setBuffer(wurzel.listBuffers()[0])); }; binde();
/** Gelenke im Zielbild. Kopf aus Nase und beiden Augen eingemessen: um 0,87 kleiner als der Vorbildfuchs, 24° gesenkt (im Bild dazu 45° zur Kamera gedreht). */
const KOPF = { ort: [0, .236, -.393], mass: .87, nick: .42 }, kopf0 = [-.007, Q.Kopf[1], Q.Kopf[2]];
const kopfab = ([x, y, z]) => { const u = y - kopf0[1], f = kopf0[2] - z, c = Math.cos(KOPF.nick), s = Math.sin(KOPF.nick), m = KOPF.mass; return [KOPF.ort[0] + (x - kopf0[0]) * m, KOPF.ort[1] + (u * c - f * s) * m, KOPF.ort[2] - (f * c + u * s) * m]; };
const LAGE = {
  Hals: [0, .292, -.225], Kopf: KOPF.ort, Kiefer: kopfab([-.007, .409, -.352]), 'Ohr.L': kopfab([-.042, .500, -.292]), 'Ohr.R': kopfab([.032, .500, -.300]),
  Lunte1: [0, .282, .162], Lunte2: [-.004, .216, .220], Lunte3: [-.008, .144, .279], Lunte4: [-.010, .090, .342], Lunte5: [-.012, .056, .404],
  HakenSchulter1: px(598, 372, -.018), HakenSchulter2: px(690, 125, -.03), HakenSchulter3: px(450, 110, -.055), HakenSchulter4: px(225, 205, -.07),
  HakenBecken1: px(985, 372, .012), HakenBecken2: px(1090, 160, .03), HakenBecken3: px(1210, 32, .05), HakenBecken4: px(1250, 178, -.02),
};
{
  // Einmal in der Zielhaltung (`Halt` bei 0,5 s) messen, wohin jedes Gelenk rückt; derselbe örtliche Versatz gilt dann in allen Clips.
  const alle = wurzel.listNodes(), K = Object.fromEntries(alle.map(k => [k.getName(), k])), ruhe = alle.map(k => [k, k.getTranslation(), k.getRotation()]), ab = {};
  for (const c of wurzel.listAnimations().find(a => a.getName() === 'Halt').listChannels()) {
    const s = c.getSampler(), z = s.getInput().getArray(), k = c.getTargetNode(), dreh = c.getTargetPath() === 'rotation'; if (!dreh && c.getTargetPath() !== 'translation') continue;
    let i = 0; while (i < z.length - 1 && z[i + 1] <= .5) i++; const j = Math.min(z.length - 1, i + 1), f = j > i ? klemme((.5 - z[i]) / (z[j] - z[i])) : 0, A = s.getOutput().getElement(i, []), B = s.getOutput().getElement(j, []), v = dreh && A.reduce((q, x, n) => q + x * B[n], 0) < 0 ? -1 : 1, w = A.map((x, n) => misch(x, B[n] * v, f)), l = dreh ? Math.hypot(...w) : 1;
    if (dreh) k.setRotation(w.map(x => x / l)); else k.setTranslation(w);
  }
  const vor = K.Becken.getWorldTranslation()[2] - .12;
  // Die Vorderläufe standen 4 cm hinter dem Zielbild, der Hals wirkte dadurch zu lang und der vorgreifende Lauf blieb unter dem Kopf hängen (D985). Mit dem Schulterblatt rückt der ganze Lauf vor.
  for (const n of ['Schulterblatt.L', 'Schulterblatt.R']) { const [x, y, z] = K[n].getWorldTranslation(); LAGE[n] = [x, y, z - vor - .042]; }
  for (const [n, [x, y, z]] of Object.entries(LAGE)) { const k = K[n], t = k.getTranslation(), o = new Vector3(x, y, z + vor).applyMatrix4(new Matrix4().fromArray(k.getParentNode().getWorldMatrix()).invert()).toArray(); ab[n] = o.map((v, i) => v - t[i]); k.setTranslation(o); }
  for (const [k, t, o] of ruhe) k.setTranslation(t).setRotation(o);
  stelleUm(d, skin, Object.keys(LAGE), N => { for (const [n, v] of Object.entries(ab)) N[n].setTranslation(N[n].getTranslation().map((x, i) => x + v[i])); }, ['Halt', .5]);
  const o = new Vector3(...K.Becken.getWorldTranslation()); o.z = .12; K.Becken.setTranslation(o.applyMatrix4(new Matrix4().fromArray(K.Becken.getParentNode().getWorldMatrix()).invert()).toArray()); binde();
}
const J = Object.fromEntries(gelenke.map(g => [g.getName(), g.getWorldTranslation()]));
console.log(schreibeGang(d, ['Halt', 1.4166, .2438]));

// ---- Verformung Rotfuchs → Marionette. Die Umrisse stehen in Zielbild-Metern.
const paare = [], fuchs = hautbaum([hole(vorbild, 'Rotfuchs · gesunder Stand', p => p)]);
const kreis = (o, h) => { const t = fuchs.wurf(o, h); return t === undefined ? null : o.map((v, i) => v + h[i] * t); };
// Kopf: starr mit seinem Gelenk, damit Augen und Fang ihre Verhältnisse behalten.
for (const p of [[-.004, .402, -.441], [-.006, .429, -.42], [-.007, .452, -.40], [-.008, .477, -.38], [-.007, .504, -.33], [-.006, .503, -.30], [-.010, .385, -.43], [-.006, .374, -.36], [-.006, .374, -.32], [.060, .43, -.36], [-.070, .43, -.355], [.074, .43, -.28], [-.082, .43, -.275], [.0266, .4509, -.3794], [-.0473, .4509, -.3739], [0, .487, -.262]]) paare.push([p, kopfab(p)]);
// Ohren: im Zielbild 9 cm lang, seitlich nach hinten gelegt.
for (const [s, innen, aussen, spitze] of [[1, [.025, .507, -.314], [.072, .512, -.287], [.069, .5615, -.29]], [-1, [-.033, .507, -.306], [-.082, .514, -.282], [-.076, .5615, -.279]]]) {
  const I = kopfab(innen), A = kopfab(aussen).map((v, k) => v + [s * .006, -.004, .014][k]), S = [(I[0] + A[0]) / 2 + s * .024, (I[1] + A[1]) / 2 + .068, (I[2] + A[2]) / 2 + .050]; paare.push([innen, I], [aussen, A], [spitze, S]);
  // Auf halber Höhe am breitesten: Fuchsohren sind Blätter, keine Hörner.
  const quer1 = einheit(I.map((v, k) => v - A[k])), mitte = (p, q) => p.map((v, k) => misch(v, q[k], .5)); for (const [q, Z, r] of [[innen, I, .010], [aussen, A, -.014]]) paare.push([mitte(q, spitze), mitte(Z, S).map((v, k) => v + quer1[k] * r)]);
}
// Rückenlinie, dann Kehle, Brust und Bauch: [Fuchs y, z, Zielbild y, z]
for (const [y, z, Y, Z] of [[.438, -.22, .312, -.305], [.422, -.18, .320, -.245], [.417, -.14, .325, -.19], [.412, -.10, .325, -.135], [.403, -.02, .322, -.055], [.407, .06, .322, .02], [.410, .10, .322, .06], [.412, .14, .320, .10], [.412, .18, .316, .138], [.400, .22, .298, .176], [.387, .26, .268, .215],
  [.323, -.26, .172, -.340], [.290, -.24, .163, -.305], [.259, -.22, .156, -.265], [.228, -.18, .143, -.22], [.225, -.14, .142, -.17], [.229, -.10, .147, -.13], [.239, -.02, .164, -.055], [.246, .02, .176, -.02], [.255, .06, .186, .015]]) paare.push([[0, y, z], [0, Y, Z]]);
for (const s of [-1, 1]) {
  const L = s < 0 ? '.L' : '.R', je = (von, nach) => von && paare.push([von, nach]);
  for (const [x, y, z, X, Y, Z] of [[.062, .35, -.22, .056, .245, -.275], [.072, .318, -.16, .068, .240, -.20], [.069, .328, -.10, .068, .248, -.13], [.066, .339, -.02, .065, .252, -.055], [.058, .346, .08, .060, .258, .04], [.08, .292, .16, .073, .218, .122]]) je([s * x, y, z], [s * X, Y, Z]);
  // Läufe: Achse aus dem Skelett, halbe Dicke längs und quer nach dem Zielbild abzüglich der Haare. Ein Fuchs steht auf trockenen, schmalen Läufen.
  for (const [oben, unten, liste] of [['Unterarm', 'Vordermittelfuss', [[.05, .026, .021], [.35, .0195, .0165], [.68, .0155, .0135]]], ['Vordermittelfuss', 'Vorderzehen', [[0, .0150, .0135], [.55, .0135, .013]]], ['Unterschenkel', 'Hintermittelfuss', [[.35, .027, .019], [.72, .0165, .0135]]], ['Hintermittelfuss', 'Hinterzehen', [[.02, .0175, .012], [.35, .0140, .012], [.7, .0135, .0125]]]]) for (const [t, dz, dx] of liste) {
    const [a, b, A, B] = [Q[oben + L], Q[unten + L], J[oben + L], J[unten + L]], m = a.map((v, k) => misch(v, b[k], t)), M = A.map((v, k) => misch(v, B[k], t)), quer2 = (p, q) => einheit([0, q[2] - p[2], p[1] - q[1]]), v = quer2(a, b), V = quer2(A, B);
    for (const [h, H, r] of [[v, V, dz], [v.map(x => -x), V.map(x => -x), dz], [[1, 0, 0], [1, 0, 0], dx], [[-1, 0, 0], [-1, 0, 0], dx]]) je(kreis(m, h), M.map((x, k) => x + H[k] * r));
  }
  for (const n of ['Vorderzehen', 'Hinterzehen']) { const a = Q[n + L], b = J[n + L]; for (const [dx, y, dz] of [[0, 0, 0], [0, .012, -.032], [.014, .008, -.01], [-.014, .008, -.01]]) je([a[0] + dx, y, a[2] + dz], [b[0] + dx * .92, y + .001, b[2] + dz * 1.05]); }
}
// Lunte: im Zielbild mit Haar 13 cm dick, schon am Ansatz. Achse aus den Gelenken, Umfang der Haut ohne Haar.
const LUNTE = [1, 2, 3, 4, 5].map(i => J['Lunte' + i]);
LUNTE.forEach((p, i) => paare.push([Q['Lunte' + i], p]));
for (const [i, R] of [[0, .039], [1, .045], [2, .047], [3, .045], [4, .035]]) {
  const richt = (P, k) => einheit(P[Math.min(4, k + 1)].map((x, j) => x - P[Math.max(0, k - 1)][j])), q = [0, 1, 2, 3, 4].map(k => Q['Lunte' + k]), ta = richt(q, i), tb = richt(LUNTE, i), ua = anliegend([1, 0, 0], ta), ub = anliegend([1, 0, 0], tb), va = quer(ua, ta), vb = quer(ub, tb);
  for (const [a, b] of i ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 0], [-1, 0]]) { const p = kreis(q[i], [0, 1, 2].map(k => ua[k] * a + va[k] * b)); if (p) paare.push([p, LUNTE[i].map((x, k) => x + (ub[k] * a + vb[k] * b) * R)]); }
} paare.push([[0, .012, .46], [-.014, .036, .444]]);
const lege = dehnfeld(paare);
const urort = hole(vorbild, 'Rotfuchs · gesunder Stand', p => p).pos, roh = hole(vorbild, 'Rotfuchs · gesunder Stand', lege), rand = hole(vorbild, 'Lidwinkel und Nasenspiegel', lege), auge = hole(vorbild, 'Hornhaut und Iris', lege);

// ---- Gewichte: aus dem Fuchskörper, dessen Haut jeder Ecke ihr Gelenk schon zuweist. Schulterblatt, Ohr und Kiefer kommen dazu.
let baum = hautbaum([roh, rand, auge]); const naechste = p => baum.naechste(p), ecke = p => baum.ecke(p), art = () => baum.art(), ao = (p, n) => baum.ao(p, n), wurf = (p, h) => baum.wurf(p, h);
/** Ort derselben Hautstelle am unverformten Vorbild: Dort liegen Kopf, Ohr und Lunte fest, unabhängig von der Haltung. Die Lider und Augen gelten als Kopf. */
let zuletzt = [NaN], stelleQ = [0, 0, 0]; const quelle = p => { if (p[0] !== zuletzt[0] || p[1] !== zuletzt[1] || p[2] !== zuletzt[2]) { zuletzt = [p[0], p[1], p[2]]; const i = ecke(p) * 3; stelleQ = i < urort.length ? [urort[i], urort[i + 1], urort[i + 2]] : [-.007, .44, -.40]; } return stelleQ; };
const kopfmass = q => glatt(-.27, -.33, q[2]) * glatt(.33, .37, q[1]), ohrmass = q => glatt(.497, .520, q[1]) * glatt(-.23, -.26, q[2]) * glatt(.010, .026, Math.abs(q[0] + .007));
let hautgewicht; {
  const p = vorbild.getRoot().listNodes().find(k => k.getName() === 'Rotfuchs · gesunder Stand').getMesh().listPrimitives()[0], G = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), namen = vorbild.getRoot().listSkins()[0].listJoints().map(g => g.getName().replace(/^Lunte(\d)$/, (_, i) => 'Lunte' + (+i + 1))), wort = (x, y, z) => [x, y, z].map(v => Math.round(v * 1e5)).join(), buch = new Map(), strecke = (q, a, b) => { const e = b.map((v, k) => v - a[k]), t = klemme(e.reduce((s, v, k) => s + v * (q[k] - a[k]), 0) / e.reduce((s, v) => s + v * v, 0)); return Math.hypot(...q.map((v, k) => v - a[k] - e[k] * t)); };
  for (let i = 0; i < roh.pos.length / 3; i++) {
    const j = G.getElement(i, []), w = W.getElement(i, []), s = [urort[i * 3], urort[i * 3 + 1], urort[i * 3 + 2]], o = [roh.pos[i * 3], roh.pos[i * 3 + 1], roh.pos[i * 3 + 2]], e = new Map(); j.forEach((n, k) => { if (w[k]) e.set(namen[n], (e.get(namen[n]) ?? 0) + w[k]); });
    // Das Schulterblatt gleitet unter der Haut: Es nimmt der Brust über seinem Verlauf bis zu drei Viertel ab.
    const L = s[0] < 0 ? '.L' : '.R', nahe = .75 * glatt(.060, .022, strecke(o, J['Schulterblatt' + L].map((v, k) => (k ? v : v * 1.3)), J['Oberarm' + L])), b = e.get('Brust') ?? 0; if (nahe > 0 && b) { e.set('Brust', b * (1 - nahe)); e.set('Schulterblatt' + L, b * nahe); }
    const k = e.get('Kopf') ?? 0, ohr = ohrmass(s), maul = glatt(-.360, -.388, s[2]) * glatt(.404, .396, s[1] - (s[2] + .36) * .12); if (ohr > .01) { for (const [n, v] of e) e.set(n, v * (1 - ohr)); e.set(s[0] < -.007 ? 'Ohr.L' : 'Ohr.R', ohr); } else if (k && maul > .01) { e.set('Kopf', k * (1 - maul)); e.set('Kiefer', k * maul); }
    buch.set(wort(...o), normiere([...e].map(([n, v]) => [NR[n], v])));
  }
  hautgewicht = glattgewicht(roh, (x, y, z) => buch.get(wort(x, y, z)), gelenke.length, 10);
}
const gewicht = (x, y, z) => hautgewicht[ecke([x, y, z])] ?? kopfgewicht, kopfgewicht = [[NR.Kopf, 0, 0, 0], [1, 0, 0, 0]];

// ---- Befall: 0 = Fell, 1 = überwachsen. Gesicht, Läufe, Flankenfenster und Lunte bleiben Fuchs.
/** Fenster im Geflecht, am Zielbild abgelesen: Hals, Schulter, dann hochkant zwischen den Rippen, Flanke, Oberarm, Schenkel. [Bildpunkt x, y, halbe Breite m, halbe Höhe m] */
const FENSTER = [[425, 560, .030, .026], [515, 570, .026, .026], [651, 545, .015, .036], [708, 540, .014, .036], [749, 535, .012, .034], [786, 530, .011, .028], [842, 515, .024, .026], [640, 648, .034, .034], [1004, 652, .042, .040], [945, 590, .016, .022]].map(([x, y, b, h]) => { const [, Y, Z] = px(x, y, -.055); return [Y, Z, b, h]; });
const schwanz = q => glatt(.0, .045, q[2] - misch(.262, .205, glatt(.2, .33, q[1])));
function befall(p) {
  const [x, y, z] = p, q = quelle(p), w = .22 * rau3(x * 24, y * 24, z * 24) + .1 * rau3(x * 60 + 5, y * 60, z * 60), lun = schwanz(q);
  let b = glatt(.120, .185, y) * glatt(-.40, -.34, z);
  for (const s of [-1, 1]) b = Math.max(b, glatt(1.15, .65, Math.hypot((x - s * .05) / .05, (y - .30) / .08, (z + .19) / .08)), glatt(1.15, .6, Math.hypot((x - s * .05) / .05, (y - .28) / .08, (z - .12) / .075)));
  // Auf der Lunte reicht das Geflecht oben bis zur Mitte, unten bricht rasch das Fell durch.
  b = misch(b, glatt(.300, .235, z + (.30 - y) * .10) * glatt(-.03, .03, y - (.285 - (z - .162) * 1.05)) * .95, lun);
  for (const [Y, Z, br, ho] of FENSTER) b *= 1 - .92 * (1 - lun) * glatt(1.15, .6, Math.hypot((y - Y) / ho, (z - Z) / br) + .3 * w);
  b *= 1 - .9 * glatt(.140, .165, z) * glatt(.25, .22, y) * (1 - lun);   // unter dem Rutenansatz trägt der Fuchs Fell, sonst läge dort kahle, glänzende Haut
  // Gesicht und Ohren bleiben frei: nur Anflug am Scheitel und am Ohransatz.
  const gesicht = glatt(-.325, -.355, q[2]) * misch(1, .35, glatt(.475, .50, q[1])); b *= (1 - .97 * gesicht) * (1 - .85 * ohrmass(q)); b = Math.max(b, .7 * kopfmass(q) * glatt(.47, .495, q[1]) * (1 - ohrmass(q)) * glatt(-.375, -.35, q[2]));
  return klemme((b + w * (.3 + b) - .32) * 2.2);
}
// Der Wulst hebt die Haut an, bevor sie verringert wird: Schulter, Widerrist und Hüfte verlieren die Fuchskontur.
hebe(roh, p => { const b = befall(p) * glatt(.2, .27, p[1]); return b * (.002 + .008 * (.5 + .5 * rau3(p[0] * 34, p[1] * 34, p[2] * 22))) * (1 - kopfmass(quelle(p))) * (1 - .6 * schwanz(quelle(p))); });
baum = hautbaum([roh, rand, auge]); zuletzt = [NaN];
const haut = kuerze(roh, gewicht, 11000); console.log(`Körper: ${roh.idx.length / 3} → ${haut.idx.length / 3} Dreiecke`);
haengean(haut, kuerze(rand, () => kopfgewicht, 1000, .05));
haengean(haut, kuerze(auge, () => kopfgewicht, 600, .05));

// ---- Fellstrich: am Kopf nach hinten, am Rumpf nach hinten unten, an den Läufen abwärts, an der Lunte ihrer Achse nach
const LACHSE = LUNTE.map((p, i) => einheit(LUNTE[Math.min(4, i + 1)].map((v, k) => v - LUNTE[Math.max(0, i - 1)][k])));
function strich(p) {
  const [x, y, z] = p, q = quelle(p), lun = schwanz(q), ko = kopfmass(q), be = glatt(.20, .13, y) * (1 - lun) * (1 - ko), i = klemme((z - LUNTE[0][2]) / .06, 0, 3.999), e = LACHSE[Math.floor(i)].map((v, k) => misch(v, LACHSE[Math.floor(i) + 1][k], i % 1));
  // Kopfstrich im Vorbild: vom Nasenspiegel nach hinten, am Fang flacher; mit dem Kopf um 22° geneigt.
  const u = .18 - (q[1] < .43 ? .4 : 0), c = Math.cos(KOPF.nick), s = Math.sin(KOPF.nick), k = [(q[0] + .007) * 6, u * c + s, c - u * s];
  return [0, 1, 2].map(n => ([x * 1.5, -.42, 1][n] * (1 - lun) * (1 - ko) + k[n] * ko) * (1 - be) + [0, -1, .12][n] * be + e[n] * lun);
}
const RIND = { tief: [.0058, .0047, .0046], mitte: [.028, .0215, .0200], grat: [.098, .076, .064], saum: [.265, .118, .056], moos: [.105, .108, .024] };
/** Fuchsrot, wie es unter dem Tageslicht `klartag` am Zielbild ankommt: Die Welt sättigt Rot nach, deshalb steht es hier gebrochen. */
const rostig = (f, k) => { const l = .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; return mischF(f, [l * 1.58, l * .875, l * .52], k); };
/** Augen und dunkler Tränenstreif bis zum Fang, am Vorbildkopf abgegriffen (D990). */
const AUGEN = [[.0266, .4509, -.3794], [-.0473, .4509, -.3739]], AUGE = AUGEN.map(kopfab), TRAENE = AUGEN.map(([x, y, z]) => { const s = Math.sign(x + .007); return [kopfab([x - s * .008, y - .006, z - .010]), kopfab([-.007 + s * .017, .420, -.425])]; });
const amAuge = p => Math.min(...AUGE.map(a => Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2])));
const amStreif = p => Math.min(...TRAENE.map(([a, b]) => { const e = b.map((v, k) => v - a[k]), t = klemme(e.reduce((q, v, k) => q + v * (p[k] - a[k]), 0) / e.reduce((q, v) => q + v * v, 0)); return Math.hypot(...a.map((v, k) => v + e[k] * t - p[k])); }));
/** Fellfarbe ohne Büschel und Schatten: der Vorbildfuchs, im Regen dunkler und satter; Läufe schwarz gestiefelt, Lunte rostrot mit weisser Spitze wie im Zielbild. */
function fellgrund(p) {
  const c = naechste(p), q = quelle(p), lun = schwanz(q), ko = Math.max(kopfmass(q), ohrmass(q)), hell = glatt(.28, .6, c[2] / (c[0] + .01)); let f = c.map((v, k) => v * [.80, .80, .70][k]);
  // Kehle, Brust und Bauch hängen im Schlamm: Das Weiss des Vorbilds ist dort nass und dunkel. Nur Backe und Fang bleiben hell.
  f = mischF(f, [.070, .044, .028], hell * .88 * (1 - ko) * (1 - lun)); f = f.map(v => v * misch(1, .62, glatt(.235, .165, p[1]) * glatt(.08, .14, p[1]) * (1 - ko) * (1 - lun)));
  f = mischF(f, [.330, .160, .072], lun * .85 * glatt(.45, .3, c[2] / (c[0] + .01))); const l = p[2] - (p[1] - .10) * .5 + .014 * rau3(p[0] * 40, p[1] * 40, p[2] * 40), unten = klemme((LUNTE[0][1] - (p[2] - LUNTE[0][2]) * 1.02 - p[1]) / .05);
  // Läufe rostbraun bis zur Handwurzel, erst die Pfoten dunkel.
  f = mischF(f, [.17, .078, .034], .62 * glatt(.035, .10, p[1]) * glatt(.20, .15, p[1]) * glatt(.10, .03, c[0]) * (1 - ko) * (1 - lun));
  f = mischF(f, [.050, .033, .023], .85 * glatt(.21, .07, p[1]) * (1 - ko) * (1 - lun));
  f = mischF(f, [.060, .036, .023], lun * hell * glatt(.31, .27, l));   // unter dem Ansatz ist die Rute nass und dunkel, weiss ist nur die Spitze
  f = f.map(v => v * misch(1, .45, lun * unten)); f = mischF(f, [.62, .55, .45], lun * glatt(.296, .322, l));
  f = mischF(f, [.150, .082, .050], .7 * ohrmass(q));   // Ohrrücken: beim Vorbild schwarz, im Bild nasses Braun
  // Lidrand und Tränenstreif sind schwarzbraun, Lefze und Backe bleiben hell: Daran liest man das Gesicht auf einige Meter.
  if (ko > .3) f = mischF(f, [.022, .013, .010], ko * Math.max(.9 * glatt(.0150, .0095, amAuge(p)), .75 * glatt(.0068, .0025, amStreif(p))));
  // Nasse Strähnenfelder: ganze Büschel liegen dunkel, andere fangen Licht.
  const feld = misch(.68, 1.18, klemme(.5 + 1.1 * rau3(p[0] * 52, p[1] * 40, p[2] * 40)));
  return rostig(f, .75 * glatt(1.35, 2, f[0] / (f[1] + .001))).map((v, k) => v * misch(feld, [.47, .47, .48][k] * misch(1, 1.4, hell), ko));
}
/** Furchen zwischen den vier Zehen, am Vorbild gemessen: 0 = Zehenballen, 1 = Furche. */
const PFOTEN = ['Vorderzehen.L', 'Vorderzehen.R', 'Hinterzehen.L', 'Hinterzehen.R'].map(n => [n, Q[n]]), ZEH = .0085;
function furche(q) {
  if (q[1] > .046) return 0; const a = PFOTEN.map(e => e[1]).reduce((u, v) => (Math.hypot(v[0] - q[0], v[2] - q[2]) < Math.hypot(u[0] - q[0], u[2] - q[2]) ? v : u)), t = (q[0] - a[0]) / ZEH, vor = a[2] - q[2];
  return Math.abs(t) > 1.5 ? 0 : glatt(.0024, .0004, Math.abs(t - Math.round(t)) * ZEH) * glatt(-.006, .010, vor) * glatt(.046, .034, q[1]);
}
function stoff(p, n) {
  const grund = naechste(p), was = art(); if (was === 2) return { f: grund.map((v, k) => v * [1.05, 1, .7][k]), r: .07, h: 0 };
  const q0 = quelle(p), A = ao(p, n), b = befall(p), st = anliegend(strich(p), n), kopf = kopfmass(q0);
  const l1 = zug(p, st, 620, 930, kopf, .0011, 9), l2 = zug(p, st, 210, 315, kopf, .0022, 7, 9) * misch(1, .3, kopf), l3 = faserzug(p, st, 80, .004, 4, 17) * (1 - kopf), nass = glatt(.33, .1, p[1]) * .6 + .4;
  // Nasses Fell: Büschel mit dunklen Gassen, hellere Spitzen.
  const buesch = klemme(.5 + .62 * l2 + .22 * l3), haar = klemme(.5 + .7 * l1), nase = was === 1; let f = nase ? grund.map((v, k) => v * (amAuge(p) < .03 ? [.10, .075, .07] : [.45, .43, .41])[k]) : fellgrund(p);
  f = f.map(v => v * (nase ? 1 : misch(.36, 1.22, buesch ** 1.1) * misch(.62, 1.32, haar))); let h = nase ? .0002 * rau3(p[0] * 900, p[1] * 900, p[2] * 900) : (.0013 * buesch + .0006 * haar) * misch(1, .45, kopf), r = nase ? .28 : misch(.74, .5, buesch * nass);
  // Lehm an den Pfoten
  const lehm = glatt(.07, .01, p[1] + .02 * l3) * .55 * (1 - schwanz(q0)); f = mischF(f, [.03, .02, .013], lehm); const fu = furche(q0); if (fu) { f = f.map(v => v * (1 - .75 * fu)); h -= .0032 * fu; }
  if (b > .01) {
    // Geflecht: verdrehte Stränge laufen über den Rücken und umschliessen Schulter und Hüfte.
    const q = [p[0] + .012 * rau3(p[0] * 18, p[1] * 18, p[2] * 18), p[1] + .02 * rau3(p[0] * 14 + 7, p[1] * 14, p[2] * 14), p[2]], zug = anliegend(fluss(p), n), neben = quer(n, zug), zug2 = einheit(zug.map((v, k) => v + neben[k] * .5 * (rau3(p[0] * 16, p[1] * 16, p[2] * 16 + 9) > 0 ? 1 : -1)));
    const g = a => 1 - Math.abs(a), s1 = g(faserzug(q, zug, 118, .005, 7, 3)) ** 1.8, s2 = g(faserzug(q, zug2, 135, .004, 6, 31)) ** 2.4, s3 = g(faserzug(p, zug, 260, .003, 6, 47)) ** 2, s = Math.max(s1, s2 * .92) * .75 + s3 * .25, deck = klemme(b * 1.5 - .75 + s * 1.15), F = klemme(.5 + .7 * faserzug(p, zug, 640, .0014, 7, 60));
    const c = mischF(mischF(RIND.tief, RIND.mitte, s * 1.7 - .2), RIND.grat, klemme((s - .55) * 1.9) * (.45 + .75 * F)), moos = klemme(rau3(p[0] * 38, p[1] * 38, p[2] * 38) * 1.8 - .85 + n[1] * .4) * b; const cm = mischF(c, RIND.moos.map(v => v * (.5 + F)), moos * .85);
    f = mischF(f.map(v => v * misch(1, .45, b)), cm, deck); h = misch(h, .0008 + .0046 * s + .0005 * F, deck); r = misch(r, misch(.82, .56, s) + moos * .15, deck);
  }
  const dunkel = misch(.3, 1, klemme((A - .15) / .75)); return { f: f.map(v => v * dunkel), r: klemme(r, .08, 1), h };
}
/** Bildpunkt → Ort auf der Körperseite `s`, um `hoch` abgehoben. Trifft der Strahl den Körper nicht, rückt er zur Rumpfmitte. */
function anHaut(x, y, s, hoch = 0) { const [, Y, Z] = px(x, y, -.055); for (let k = 0; k < 9; k++) { const c = misch(Y, .235, k / 9), h = wurf([s * .3, c, Z], [-s, 0, 0]); if (h !== undefined && h < .31) return [s * (.3 - h + hoch), c + (k ? hoch * .5 : 0), Z]; } return [s * .05, .24, Z]; }
/** [Halbmesser in Bildpunkten, Bildpunkte …] */
const LEITUNG = [
  [12, [640, 452], [616, 485], [608, 535], [622, 585], [655, 612]], [10, [662, 446], [682, 482], [690, 532], [684, 580], [668, 612]], [10, [700, 448], [724, 486], [734, 536], [727, 585], [706, 616]], [9, [740, 455], [764, 492], [774, 536], [766, 586], [744, 620]], [8, [782, 462], [802, 500], [808, 542], [796, 590]],
  [12, [452, 498], [512, 484], [566, 508], [596, 556], [612, 606], [640, 640]], [9, [335, 478], [400, 498], [470, 520], [540, 560], [592, 604]], [7, [350, 522], [415, 532], [466, 562], [500, 612], [560, 650], [615, 646]], [9, [392, 424], [450, 440], [520, 438], [584, 428]], [6, [400, 468], [470, 476], [530, 520], [560, 590]],
  [11, [655, 600], [690, 634], [738, 646], [800, 612], [862, 570], [920, 540], [954, 500], [990, 468]], [7, [820, 640], [872, 590], [905, 530], [930, 470]], [9, [742, 402], [800, 388], [870, 388], [932, 402]], [9, [722, 424], [782, 442], [850, 452], [920, 442], [962, 420]],
  [12, [1010, 462], [1078, 486], [1122, 520], [1142, 556], [1190, 556], [1240, 548]], [8, [930, 592], [962, 562], [1002, 590], [1060, 612], [1092, 650], [1128, 690]], [9, [880, 440], [940, 430], [1000, 420], [1080, 440], [1150, 482], [1205, 512]], [7, [990, 520], [960, 570], [946, 620], [966, 668]],
];
/**
 * D992: Laufrichtung des Geflechts auf der Haut. Im Zielbild folgt alles den tragenden Strängen: Sie strahlen vom Fuss der Stämme aus und umfassen Rippen,
 * Schulter und Hüfte. Gemalte Stränge, dünne Körper und Filz laufen deshalb denselben Linien nach und werden zusammen als ein Verband gelesen.
 */
const FLUSS = [-1, 1].flatMap(s => LEITUNG.flatMap(([, ...P]) => { const b = kurve(P.map(([x, y]) => anHaut(x, y, s)), P.length * 4); return b.slice(1).map((p, i) => [p, einheit(p.map((v, k) => v - b[i][k]))]); }));
const FUSS = [J.HakenSchulter1, J.HakenBecken1], flussAn = new Map(), laengsAb = d => (d[0] * .1 - d[1] * .35 + d[2] < 0 ? d.map(v => -v) : d);
function fluss(p) {
  const nr = ecke(p), alt = flussAn.get(nr); if (alt) return alt; const f = [.02, -.06, .22];
  for (const [q, t] of FLUSS) { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e > .0036) continue; const w = 1 / (1 + e * 9000), z = laengsAb(t); for (let k = 0; k < 3; k++) f[k] += z[k] * w; }
  for (const h of FUSS) { const e = p.map((v, k) => v - h[k]), l = Math.hypot(...e), w = 2.4 * glatt(.11, .04, l), z = laengsAb(e); for (let k = 0; k < 3; k++) f[k] += z[k] / l * w; }
  const r = einheit(f); flussAn.set(nr, r); return r;
}
/** Güte der Karten: 0 = klein, 1 = fein. So gewählt, dass die Datei den Rahmen im Figurentor ausfüllt, seit die Dreiecke begrenzt sind. */
const GUETE = 0.16;
const t0 = Date.now();
const atlas = abwickeln(haut, 1024, { teil: p => { naechste(p); if (art()) return [5 + art(), art() === 2 ? 3 : 1.6]; const q = quelle(p); return q[2] < -.33 && q[1] > .36 ? [1, 2.1] : schwanz(q) > .5 ? [4, .85] : p[1] < .17 ? [p[2] < -.05 ? 2 : 3, .95] : [0, 1.12]; } });
const fellbild = await bilder(backe(atlas, stoff), { farbeQ: Math.round(64 + 20 * GUETE), normalQ: Math.round(44 + 20 * GUETE), rauB: 512, rauQ: 50 }); console.log(`Fell gebacken: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Object.values(fellbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Geflecht
/**
 * Stränge werden erst gesammelt und am Ende gemeinsam gebaut: Das Qualitätstor erlaubt 65.000 Dreiecke je Tier über alle Stufen (D111). Jeder Strang behält
 * die Stützpunkte, an denen er sich biegt. Die erlaubte Abweichung ergibt sich aus den Dreiecken, die nach Fell, Haar, Hüten und Fernstufen übrig sind.
 */
const SEILE = [], seil = (net, bahn, radius, gew, o = {}) => { SEILE.push({ net, bahn, R: bahn.map((_, i) => radius(i / (bahn.length - 1))), gew, o }); };
function baueSeile(frei) {
  const behalte = ({ bahn: B, R }, f) => {
    const L = B.length, K = [0]; let a = 0;
    while (a < L - 1) {
      let b = a + 1;
      weiter: for (let c = a + 2; c < L && c - a < 7; c++) {
        const e = B[c].map((v, k) => v - B[a][k]), q = e.reduce((s, v) => s + v * v, 0) || 1e-9;
        for (let i = a + 1; i < c; i++) { const w = B[i].map((v, k) => v - B[a][k]), t = klemme(w.reduce((s, v, k) => s + v * e[k], 0) / q); if (Math.hypot(...w.map((v, k) => v - e[k] * t)) > f * (.0003 + .3 * R[i])) break weiter; }
        b = c;
      }
      K.push(b); a = b;
    }
    return K;
  };
  const zahl = f => SEILE.reduce((s, e) => s + (behalte(e, f).length - 1) * (e.o.seiten ?? 6) * 2, 0); let u = 0, o = 8; for (let i = 0; i < 12; i++) { const m = (u + o) / 2; if (zahl(m) > frei) u = m; else o = m; }
  for (const e of SEILE) { const K = behalte(e, o), L = e.bahn.length - 1, i = t => K[Math.round(t * (K.length - 1))]; strang(e.net, K.map(k => e.bahn[k]), t => e.R[i(t)], typeof e.gew === 'function' ? (t, p) => e.gew(i(t) / L, p) : e.gew, { ...e.o, farbe: e.o.farbe && ((t, p) => e.o.farbe(i(t) / L, p)) }); }
  console.log(`${SEILE.length} Stränge: ${zahl(0)} → ${zahl(o)} Dreiecke, Abweichung ${(o * .3 * 100).toFixed(0)} % des Halbmessers`);
}
const geflecht = netzUV(), haare = netzUV(), anKoerper = (_, p) => gewicht(...p), FEIN = [.375, .5];
/** Hautstelle zu Längslage und Winkel um die Rumpfachse (0 = oben, positiv = rechts). */
function stelle(z, w, hoch = 0) { const cy = z < -.2 ? misch(.245, .240, klemme((-.2 - z) / .18)) : z > .12 ? misch(.245, .215, klemme((z - .12) / .1)) : .245, r = [Math.sin(w), Math.cos(w)]; const q = (wurf([0, cy, z], [r[0], r[1], 0]) ?? .05) + hoch; return [r[0] * q, cy + r[1] * q, z]; }
/** Normale der Haut, an Nähten gemittelt. */
const hautnormale = (() => { const n = normalenfeld(roh.pos, roh.idx), eins = new Map(), wort = i => [0, 1, 2].map(k => Math.round(roh.pos[i * 3 + k] * 1e5)).join(), z = n.length / 3; for (let i = 0; i < z; i++) { const w = wort(i), e = eins.get(w) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) e[k] += n[i * 3 + k]; eins.set(w, e); } return p => { const i = ecke(p); return i < z ? einheit(eins.get(wort(i))) : [0, 1, 0]; }; })();
/** Läuft ab `p` dem Fluss nach über die Haut: `n` Schritte zu `s` Metern, `wank` lenkt seitlich aus. Endet, wo die Haut oder der Befall endet. */
function spur(p, n, s, wank = () => 0) {
  const B = [p]; let q = p, vor = null;
  for (let i = 0; i < n; i++) {
    const N = hautnormale(q); let e = anliegend(fluss(q), N); const c = quer(N, e), w = wank(i); e = einheit(e.map((v, k) => v + c[k] * w)); if (vor && mal(e, vor) < 0) e = e.map(v => -v);
    const o = q.map((v, k) => v + e[k] * s + N[k] * .02), t = wurf(o, N.map(v => -v)); if (t === undefined || t > .045) break; const z = o.map((v, k) => v - N[k] * t); if (befall(z) < .25 || Math.hypot(...z.map((v, k) => v - q[k])) > s * 1.8) break; vor = e; q = z; B.push(q);
  }
  return B;
}
const seilton = (k, moos = 0) => { const h = zwischen(.75, 1.1) * k; return () => mischF([h, h, h], [.75 * h, 1.15 * h, .45 * h], moos); };
const spitzen = [], oben = [], S = i => NR['HakenSchulter' + i], B = i => NR['HakenBecken' + i];
/** Gelenkfolge entlang eines Arms: `folge` = [[Anteil, Gelenk], …], dazwischen gemischt. */
const reihe = folge => t => { let i = 0; while (i < folge.length - 2 && t > folge[i + 1][0]) i++; const [a, b] = [folge[i], folge[i + 1] ?? folge[i]], q = klemme((t - a[0]) / Math.max(1e-6, b[0] - a[0])); return b[1] === a[1] ? normiere([[a[1], 1]]) : normiere([[a[1], 1 - q], [b[1], q]]); };
/** Bögen des Zielbilds: [Bildpunkt x, y, seitlicher Ort m, Halbmesser in Bildpunkten]. Stämme zuerst; `versteckt` läuft hinter dem Stamm in die Tiefe, damit der Fächer auch von vorn trägt. */
const BOEGEN = [
  { n: 'Schulterstamm', f: -1, P: [[575, 415, .0, 66], [590, 350, -.014, 52], [620, 275, -.024, 42], [656, 200, -.03, 40], [682, 135, -.03, 42], [668, 82, -.032, 42], [610, 58, -.038, 40]], g: [[0, NR.Brust], [.16, S(1)], [.62, S(2)], [1, S(2)]], tau: 7 },
  { n: 'Schulterarm', f: -1, P: [[640, 66, -.034, 40], [565, 72, -.042, 40], [500, 100, -.05, 35], [430, 118, -.056, 32], [350, 137, -.064, 29], [275, 170, -.070, 26], [216, 218, -.070, 22], [184, 278, -.066, 16], [178, 335, -.061, 10], [194, 378, -.055, 2.5]], g: [[0, S(2)], [.4, S(3)], [.72, S(4)], [1, S(4)]], tau: 5 },
  { n: 'Schulterhorn', f: 1, P: [[690, 100, -.022, 34], [742, 72, -.004, 31], [786, 100, .012, 25], [810, 150, .024, 20], [796, 192, .030, 15], [752, 206, .032, 10], [722, 216, .032, 6], [718, 243, .03, 2]], g: [[0, S(2)], [1, S(2)]], tau: 4 },
  { n: 'Schulterkralle', f: -1, P: [[462, 116, -.052, 24], [408, 166, -.030, 20], [350, 217, -.012, 16], [320, 262, -.004, 11], [330, 293, .0, 6], [353, 299, .002, 2]], g: [[0, S(3)], [1, S(3)]], tau: 3 },
  { n: 'Schultertiefe', f: -1, P: [[688, 150, -.02, 30], [700, 104, .03, 27], [704, 96, .075, 23], [694, 130, .112, 18], [680, 190, .128, 12], [676, 236, .122, 7], [688, 262, .112, 2]], g: [[0, S(2)], [1, S(2)]], tau: 3, versteckt: true },
  { n: 'Hueftstamm', f: 1, P: [[955, 425, .006, 60], [985, 372, .012, 44], [1030, 305, .018, 35], [1068, 240, .025, 33], [1086, 185, .03, 33], [1092, 135, .032, 31]], g: [[0, NR.Becken], [.2, B(1)], [.7, B(2)], [1, B(2)]], tau: 6 },
  { n: 'Hueftarm', f: -1, P: [[1090, 160, .028, 28], [1040, 146, .006, 26], [982, 154, -.018, 24], [925, 184, -.036, 19], [880, 232, -.046, 14], [864, 280, -.046, 8], [889, 316, -.04, 2]], g: [[0, B(2)], [1, B(2)]], tau: 4 },
  { n: 'Hueftkralle', f: -1, P: [[1062, 158, .03, 16], [1014, 186, .046, 13], [987, 218, .052, 10], [984, 242, .05, 6], [1004, 253, .045, 2]], g: [[0, B(2)], [1, B(2)]], tau: 2 },
  { n: 'Hueftbogen', f: 1, P: [[1092, 150, .034, 30], [1108, 92, .040, 30], [1150, 54, .046, 29], [1206, 34, .050, 29], [1258, 54, .050, 26], [1288, 104, .048, 20], [1304, 152, .046, 13], [1324, 186, .044, 3]], g: [[0, B(2)], [.45, B(3)], [1, B(3)]], tau: 5 },
  { n: 'Huefthaken', f: 1, P: [[1058, 262, .018, 28], [1100, 205, .006, 28], [1152, 172, -.010, 28], [1212, 168, -.026, 28], [1284, 194, -.040, 27], [1340, 240, -.048, 22], [1356, 292, -.050, 17], [1326, 340, -.050, 11], [1284, 364, -.048, 7], [1243, 374, -.044, 2]], g: [[0, B(1)], [.2, B(2)], [.5, B(4)], [1, B(4)]], tau: 5 },
  { n: 'Hueftdorn', f: 1, P: [[1284, 196, -.036, 15], [1306, 238, -.022, 12], [1305, 282, -.014, 7], [1286, 318, -.012, 2]], g: [[0, B(4)], [1, B(4)]], tau: 2 },
  { n: 'Huefttiefe', f: 1, P: [[1082, 190, .03, 26], [1096, 152, .072, 23], [1106, 156, .108, 18], [1104, 205, .132, 12], [1090, 252, .134, 7], [1072, 276, .124, 2]], g: [[0, B(2)], [1, B(2)]], tau: 3, versteckt: true },
];
for (const [nr, b] of BOEGEN.entries()) {
  const stamm = nr === 0 || nr === 5, N = stamm ? 24 : Math.max(12, Math.round(b.P.length * 2.7)), mitte = kurve(b.P.map(p => px((nr < 5 ? 640 : 1085) + (p[0] - (nr < 5 ? 640 : 1085)) * .975, p[1] + 10 * glatt(300, 60, p[1]), p[2])), N), dicke = kurve(b.P.map(p => [p[3] / 1408 * (stamm ? .94 : .86), 0, 0]), N).map(v => Math.max(.0012, v[0])), gew = reihe(b.g), R = t => { const i = klemme(t) * N, k = Math.min(N - 1, Math.floor(i)); return misch(dicke[k], dicke[k + 1], i - k); };
  // Gewachsen, nicht gedrechselt: Knicke und Beulen, zur Spitze hin schwächer.
  mitte.forEach((p, i) => { const a = Math.min(.007, dicke[i] * .3) * glatt(0, 3, i); for (let k = 0; k < 3; k++) p[k] += a * rau3(i * .55 + nr * 9, k * 7 + 3, nr); });
  const dreibein = i => { const t = einheit(mitte[Math.min(N, i + 1)].map((v, k) => v - mitte[Math.max(0, i - 1)][k])), u = anliegend([1, 0, 0], t); return [u, quer(t, u)]; };
  // Ein dunkler Kern, darum daumendicke Stränge, aussen dünne Fasern: Die Tiefe zwischen den Lagen macht das Holz, nicht der Umriss.
  seil(geflecht, mitte, t => R(t) * .66, t => gew(t), { seiten: stamm ? 8 : 6, meter: .19, farbe: () => [.55, .55, .55], beule: .25, saat: nr });
  const lage = (zahl, bahnR, dick, drehung, seiten, meter, k0, frei = 0) => { for (let k = 0; k < zahl; k++) {
    const w0 = (k + k0) / zahl * 6.28 + zwischen(-.2, .2), dreh = drehung * zwischen(.2, 1.5) * b.f * (stamm ? 1 : N / 24), von = stamm ? zwischen(0, .06) : zwischen(0, .12), bis = zwischen(.80, .99), bahn = [], M = Math.round((bis - von) * N * (seiten > 3 ? .85 : .7)), los = wuerfel() < frei ? zwischen(.2, .5) : 0, ort = zwischen(.25, .8); if (M < 4) continue;
    for (let j = 0; j <= M; j++) { const s = misch(von, bis, j / M), i = klemme(s) * N, i0 = Math.min(N - 1, Math.floor(i)), [u, v] = dreibein(Math.round(i)), w = w0 + dreh * s + .55 * rau3(k * 7 + nr, s * 3.5, k0 + 4), r = R(s) * (bahnR + .16 * rau3(k * 5 + nr, s * 4, b.f + k0) + los * glatt(.22, .05, Math.abs(s - ort))); bahn.push([0, 1, 2].map(q => misch(mitte[i0][q], mitte[i0 + 1][q], i - i0) + (u[q] * Math.cos(w) + v[q] * Math.sin(w)) * r)); }
    seil(geflecht, bahn, t => dick(misch(von, bis, t), k, t) * glatt(1.02, .9, t) + .0004, t => gew(misch(von, bis, t)), { seiten, meter, streifen: FEIN, farbe: seilton(zwischen(.6, 1.15), wuerfel() < .25 && mitte[N >> 1][1] > .4 ? .6 : 0) });
  } };
  lage(stamm ? 13 : b.tau + 2, .74, (s, k, t) => R(s) * (misch(.12, .29, streu(k, nr, 9) ** 1.6) + .05 * rau3(k * 9, t * 6, nr)), 1.7, stamm ? 4 : 3, .14, 0, .15);
  lage(stamm ? 15 : b.tau + 2, .92, (s, k, t) => Math.min(R(s) * .2, misch(.0015, .0028, streu(k, nr, 5))) * (1 + .3 * rau3(k * 3, t * 12, 1)), 2.4, 3, .12, .5, .3);
  b.mitte = mitte; b.R = R; b.gew = gew; b.N = N; if (!stamm) spitzen.push([mitte[N], gew(1)]);
  mitte.forEach((p, i) => { const t = i / N; if (p[1] > .40) for (let k = 0; k < (dicke[i] > .015 ? 2 : 1); k++) oben.push([p, gew(t), dicke[i], b.f, dreibein(i)]); });
}
const STAMM = [BOEGEN[0], BOEGEN[5]];
// Wurzelstränge graben sich fächerförmig in Schulter, Hals und Hüfte.
for (const [h, h0] of [[STAMM[0], J.HakenSchulter1], [STAMM[1], J.HakenBecken1]]) for (let i = 0; i < 26; i++) {
  // Der Strang beginnt verjüngt am Stamm, läuft an ihm herab und erst dann in den Körper.
  const w = i / 26 * 6.28 + zwischen(-.3, .5), z1 = klemme(h0[2] + Math.cos(w) * zwischen(.10, .24), -.36, .21), w1 = Math.sin(w) * zwischen(.6, 1.9), so = zwischen(.18, .66), am = (s, q) => { const m = h.mitte[Math.round(s * h.N)], R = h.R(s) * q; return [m[0] + Math.sin(w + s * 3) * R, m[1], m[2] + Math.cos(w + s * 3) * R]; };
  const bahn = kurve([am(so, .7), am(so * .72, 1), am(so * .42, 1.02), [h0[0] * .5 + Math.sin(w) * zwischen(.034, .050), h0[1] + zwischen(-.004, .012), h0[2] + Math.cos(w) * zwischen(.040, .066)], stelle(misch(h0[2], z1, .55), w1 * .5 + zwischen(-.2, .2), .007), stelle(misch(h0[2], z1, .8), w1 * .8 + zwischen(-.25, .25), .004), stelle(z1, w1, .001)], 17);
  seil(geflecht, bahn, t => (t < .3 ? misch(.0022, .0054, t / .3) : misch(.0054, .0016, (t - .3) / .7)) * (.7 + .6 * streu(i, 3, 8)), (t, p) => (t < .5 ? h.gew(so * (1 - t * 1.6)) : gewicht(...p)), { seiten: 3, meter: .14, streifen: FEIN, farbe: seilton(zwischen(.65, 1.1)), beule: .25 });
}
// Vom Stamm ziehen Stränge über den Nacken bis zwischen die Ohren und nach hinten auf die Lunte: Im Zielbild trägt der Hals diese Spannung.
for (const [h, h0, zahl, ende, hoch] of [[STAMM[0], J.HakenSchulter1, 11, () => [zwischen(-.372, -.29), zwischen(-1.25, 1.25)], .020], [STAMM[1], J.HakenBecken1, 7, () => [zwischen(.15, .20), zwischen(-1.1, 1.1)], .010], [STAMM[1], J.HakenBecken1, 6, () => [zwischen(-.02, .03), zwischen(-1.1, 1.1)], .008], [STAMM[0], J.HakenSchulter1, 6, () => [zwischen(-.09, -.03), zwischen(-1.1, 1.1)], .008]]) for (let i = 0; i < zahl; i++) {
  const [z1, w1] = ende(), so = zwischen(.10, .40), i0 = Math.round(so * h.N), m = h.mitte[i0], R = h.R(so), vorn = Math.sign(z1 - h0[2]), a = [m[0] + Math.sin(w1) * R * .8, m[1], m[2] + vorn * R * .75], e = stelle(z1, w1, .001), bug = [0, 1, 2].map(k => misch(a[k], e[k], .45) + (k === 1 ? hoch - .35 * (a[1] - e[1]) : 0)), nah = stelle(misch(h0[2], z1, .82), w1, .007);
  seil(geflecht, kurve([a, [misch(a[0], bug[0], .3), a[1] - .035 * so, misch(a[2], bug[2], .3)], bug, nah, e], 15), t => misch(misch(.0024, .0048, glatt(0, .3, t)), .0016, glatt(.45, 1, t)) * (.7 + .6 * streu(i, 5, zahl)), (t, p) => (t < .45 ? h.gew(so * (1 - t)) : gewicht(...p)), { seiten: 3, meter: .15, streifen: FEIN, farbe: seilton(zwischen(.7, 1.1), i % 4 ? 0 : .5), beule: .25 });
}
for (const s of [-1, 1]) {
  // Tragende Stränge, am Zielbild nachgezogen: Schulterwulst, Rippenbögen, Leibstrang, Hüftstrang bis auf die Lunte. Rechts dieselben, leicht versetzt.
  for (const [nr, [r, ...P]] of LEITUNG.entries()) {
    // Jeder tragende Strang ist ein Bündel aus drei bis vier dünnen, die sich flach auf der Haut umeinander legen und an den Enden auffächern.
    const M = P.length * 3 + 2, bahn = kurve(P.map(([x, y], i) => anHaut(x + (s > 0 ? 9 * rau3(nr, i, 2) : 0), y + (s > 0 ? 9 * rau3(nr, i, 7) : 0), s, .0025)), M), n = (r > 8 ? 4 : 3) - (s > 0 ? 1 : 0), R = r / 1408;
    for (let k = 0; k < n; k++) { const ph = k / n * 6.28 + nr, von = Math.floor(zwischen(0, 2.99)), bis = M - Math.floor(zwischen(0, 2.99)), dick = zwischen(.30, .46) * R + .0005;
      seil(geflecht, bahn.slice(von, bis + 1).map((p, j) => { const i = j + von, e = einheit(bahn[Math.min(M, i + 1)].map((v, q) => v - bahn[Math.max(0, i - 1)][q])), N = einheit([s, .25, 0]), c = quer(N, e), w = ph + i * .34 * (nr % 2 ? 1 : -1), a = R * (.72 + 1.1 * Math.abs(i / M * 2 - 1) ** 3); return p.map((v, q) => v + c[q] * Math.cos(w) * a + N[q] * (Math.sin(w) * .5 + .4) * R); }), t => dick * (.45 + .55 * Math.sin(Math.PI * klemme(t, .05, .95)) ** .6) * (1 + .22 * rau3(nr * 3 + k, t * 9, s)), anKoerper, { seiten: 3, streifen: FEIN, meter: .13, farbe: seilton(zwischen(.62, 1.12), nr % 4 === 3 && !k ? .5 : 0), beule: .2 }); }
  }
  for (let i = 0; i < 8; i++) { const hals = i % 3 === 0, z0 = hals ? zwischen(-.37, -.31) : zwischen(-.30, -.02), z1 = hals ? zwischen(-.16, -.08) : zwischen(.0, .20), w0 = s * (hals ? zwischen(.4, 1.9) : zwischen(.05, 1.0)), w1 = s * zwischen(.2, 1.9), ph = zwischen(0, 6), amp = zwischen(.10, .26); seil(geflecht, Array.from({ length: 14 }, (_, k) => { const t = k / 13; return stelle(misch(z0, z1, t), misch(w0, w1, t) + amp * Math.sin(t * 7 + ph), .002 + .003 * Math.abs(Math.sin(t * 5 + ph))); }), t => .0030 * (.4 + .6 * Math.sin(Math.PI * klemme(t, .04, .96))), anKoerper, { seiten: 3, streifen: FEIN, meter: .13, farbe: seilton(1.05, i % 5 ? 0 : .5) }); }
  // Um Schulter und Schenkel gewickelt, nach unten dünner.
  for (const [a, b, r, n] of [['Oberarm', 'Unterarm', .034, 3], ['Oberschenkel', 'Unterschenkel', .05, 4], ['Unterschenkel', 'Hintermittelfuss', .022, 2]]) for (let i = 0; i < n; i++) { const L = s < 0 ? '.L' : '.R', A = J[a + L], D = J[b + L].map((v, k) => v - A[k]), t0 = einheit(D), u = anliegend([1, 0, 0], t0), v = quer(t0, u), w0 = i * 2.3; seil(geflecht, Array.from({ length: 13 }, (_, k) => { const t = k / 12, w = w0 + t * 4.2 * s, p = [0, 1, 2].map(j => A[j] + D[j] * (.02 + t * .9)), aus = [0, 1, 2].map(j => u[j] * Math.cos(w) + v[j] * Math.sin(w)); const h = wurf(p.map((q, j) => q + aus[j] * .11), aus.map(q => -q)), R = h !== undefined ? klemme(.11 - h, r * .4, r * 1.35) + .0015 : r; return p.map((q, j) => q + aus[j] * R); }), t => misch(.0052, .0018, t), anKoerper, { seiten: 4, streifen: FEIN, meter: .13, farbe: seilton(1) }); }
  // Durchhängende Schlingen unter Brust und Bauch.
  for (let i = 0; i < 5; i++) { const z0 = zwischen(-.24, -.04), z1 = z0 + zwischen(.07, .15), a = stelle(z0, s * zwischen(1.7, 2.2), .001), b = stelle(Math.min(.10, z1), s * zwischen(1.6, 2.1), .001), t = zwischen(.015, .035); seil(geflecht, Array.from({ length: 9 }, (_, k) => { const q = k / 8; return [0, 1, 2].map(j => misch(a[j], b[j], q) + (j === 1 ? -t * 4 * q * (1 - q) : 0)); }), () => .0019, anKoerper, { seiten: 3, streifen: FEIN, farbe: seilton(1) }); }
}
// Füllstränge: dünn, dicht, dem Fluss nach. Sie schliessen die Lücken zwischen den tragenden Bündeln, durch die vorher der Rumpf lag.
streue(haut, 105, p => (Math.max(kopfmass(quelle(p)), ohrmass(quelle(p))) > .3 || p[1] < .15 ? 0 : befall(p) > .45 ? 1 : 0), wuerfel, ({ p }) => {
  const ph = zwischen(0, 6), wank = zwischen(.1, .5), bahn = spur(p, Math.round(zwischen(7, 14)), .011, i => wank * Math.sin(i * .8 + ph)); if (bahn.length < 5) return; const r = zwischen(.0014, .0029), h = zwischen(.0010, .0045);
  seil(geflecht, bahn.map((q, i) => { const N = hautnormale(q); return q.map((v, k) => v + N[k] * (h * (.35 + .65 * Math.abs(Math.sin(i * .7 + ph))) - (i === 0 || i === bahn.length - 1 ? .003 : 0))); }), t => r * (.4 + .6 * Math.sin(Math.PI * klemme(t, .06, .94)) ** .7), anKoerper, { seiten: 3, streifen: FEIN, meter: .12, farbe: seilton(zwischen(.55, 1.15), wuerfel() < .12 ? .5 : 0), beule: .2 });
}, { abstand: true });
// Ausläufer auf der Lunte: Das Geflecht greift oben über den Ansatz und läuft zur Mitte aus.
for (let i = 0; i < 16; i++) { const w0 = zwischen(-1.9, 1.9), bis = zwischen(.9, 2.6), bahn = Array.from({ length: 11 }, (_, k) => { const t = k / 10 * bis, j = Math.min(3, Math.floor(t)), m = LUNTE[j].map((v, q) => misch(v, LUNTE[j + 1][q], t - j)), u = anliegend([1, 0, 0], LACHSE[j]), v = quer(u, LACHSE[j]), w = w0 + t * .5 * Math.sin(i * 3), aus = [0, 1, 2].map(q => u[q] * Math.sin(w) - v[q] * Math.cos(w)), hoch = aus[1] < -.2 && Math.abs(w) < 1 ? aus.map(q => -q) : aus, h = wurf(m, hoch) ?? .04; return m.map((q, n) => q + hoch[n] * (h + .002)); }); seil(geflecht, bahn, t => misch(.0050, .0011, t), anKoerper, { seiten: 3, streifen: FEIN, meter: .13, farbe: seilton(1) }); }
// Konsolenpilze am Zielbild: ein schwerer Fächer an der Schulter mit zwei kleineren daneben, einer an der Hüfte; rechts schwächer. An den Bögen sitzen Kränze.
/**
 * Lappiger Hut an `m` (Oberkante am Körper), am Zielbild abgegriffen (D986): Die Decke wölbt sich vorn ein Stück herab und fällt an den Flanken weiter, so
 * öffnet sich ein Bogen. Darunter ziehen die Lamellen als Fächer von einem schmalen Ansatz `tief` Halbmesser tiefer bis an den Saum. `schief` senkt eine Flanke.
 */
const HUTORT = [];   // Stellen auf den Decken, an denen Moos und Tropfen sitzen: [Ort, Gelenke, Halbmesser]
function setzHut(m, aus, r, g, { U = 16, R = 4, fall = .5, tief = .5, breit = 1, weit = .62, schief = zwischen(-.2, .2), lapp = 1, dom = .28, vorn = .6, mitte = 0, ranken = 0 } = {}) {
  const A = einheit([aus[0], 0, aus[2]]), Q = quer([0, 1, 0], A), [a1, a2, a3, a4] = [0, 1, 2, 3].map(() => wuerfel() * 6), z0 = zwischen(.85, 1.05), ton = [z0, z0 * zwischen(.93, 1), z0 * zwischen(.88, .97)];
  const stufe = x => { const z = x - Math.floor(x); return z < .8 ? z / .8 : 1 - (z - .8) / .2; };
  const P = (w, t, unten) => {
    const lappen = lapp * (.15 * Math.sin(w * 2.3 + a1) + .10 * Math.sin(w * 4.3 + a2) + .035 * Math.sin(w * 7.1 + a3)), l = r * t * (1 + lappen * t) * (unten ? misch(.5, 1, glatt(0, .75, t)) : 1), flanke = vorn + (1.2 - vorn) * Math.sin(w) ** 2 + schief * Math.sin(w) * t, u = 1 - t;
    const y = r * ((unten ? .35 : 1) * dom * Math.sin(Math.PI * Math.min(1, t * 1.12) ** .8) - fall * t ** 2.3 * flanke + lapp * (.11 * Math.sin(w * 3.4 + a4) + .025 * Math.sin(w * 8.2 + a2) + .5 * lappen) * t * t) + (unten ? -r * (.085 * (1 - t ** 14) + tief * u ** 1.05) : r * (.10 * rau3(w * 2.6 + a1, t * 3.4, a2) + .075 * (stufe(t * 3.2 + .35 * rau3(w * 2, t * 2, a3)) - .5)) * Math.min(1, u * 5));
    return [0, 1, 2].map(j => m[j] + A[j] * (Math.cos(w) * l * weit + (unten ? r * .20 * u * u : 0)) + Q[j] * (Math.sin(w) * l * breit + (unten ? r * mitte * u ** 1.2 : 0)) + (j === 1 ? y : 0));
  };
  for (const unten of [0, 1]) {
    const T = unten ? [0, .32, .66, .94, 1] : Array.from({ length: R + 1 }, (_, j) => j / R), ab = geflecht.pos.length / 3, [v0, v1] = unten ? [.75, 1] : [.5, .75], e = .02;
    for (const [j, t] of T.entries()) for (let i = 0; i <= U; i++) {
      const w = misch(-1.62, 1.62, i / U), tn = klemme(t, .1, .97), du = P(w + e, tn, unten).map((v, k) => v - P(w - e, tn, unten)[k]), dv = P(w, tn + .03, unten).map((v, k) => v - P(w, tn - .05, unten)[k]); let n = einheit(quer(du, dv)); if (n[1] < 0 !== !!unten) n = n.map(v => -v);
      // Oben zur Mitte fast schwarz und nass, zum Saum rostig. Unten im Ansatz dunkel, der Saum selbst schmal und rostig statt weiss.
      const f = unten ? (t === 1 ? [.36, .20, .12] : [1, 1, 1].map(v => v * misch(.30, .95, glatt(0, .6, t)))) : mischF([.80, .72, .66], [1.08, .97, .88], t ** 1.8);
      eckeUV(geflecht, P(w, t, unten), n, f.map((v, k) => v * ton[k]), g, [i / U * Math.max(1, Math.round(r / .036)), misch(v0 + .008, v1 - .008, t)]);
      if (j < T.length - 1 && i < U) { const q = ab + j * (U + 1) + i; geflecht.idx.push(...(unten ? [q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1] : [q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2])); }
    }
  }
  // Rückwand: Sonst sieht man bei Hüten auf der abgewandten Seite von hinten in den hellen Hohlraum.
  const K = [[-1.62, 1], [-1.62, .6], [-1.62, .25], [0, 0], [1.62, .25], [1.62, .6], [1.62, 1]], ab = geflecht.pos.length / 3; for (const [i, [w, t]] of K.entries()) for (const unten of [0, 1]) eckeUV(geflecht, P(w, t, unten), A.map(v => -v), [.32, .30, .28], g, [i * .04, .52 + unten * .03]);
  for (let i = 0; i < K.length - 1; i++) { const q = ab + i * 2; geflecht.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  for (const [w, t] of [[zwischen(-.9, -.2), .22], [zwischen(.2, .9), .28], [zwischen(-.5, .5), .5]]) HUTORT.push([P(w, t, 0), g, r]);
  // Der Hut wächst aus dem Geflecht: Ranken kriechen vom Ansatz über die Decke und verlieren sich vor dem Saum.
  for (let i = 0; i < ranken; i++) { const w0 = misch(-1.25, 1.25, (i + wuerfel()) / ranken), dw = zwischen(-.7, .7), bis = zwischen(.45, .85), dick = zwischen(.0017, .0032); seil(geflecht, [0, .12, .3, .5, .7, .86, 1].map(t => { const q = P(w0 + dw * t * t, klemme(t * bis, .02, 1), 0); return [q[0], q[1] + (t === 0 ? -.004 : t === 1 ? -.001 : .0018), q[2]]; }), t => dick * misch(1, .4, t), g, { seiten: 3, streifen: FEIN, meter: .12, farbe: seilton(zwischen(.7, 1.1)), beule: .2 }); }
}
// Zwei Gruppen am Zielbild, Schulter und Hüfte: ein grosser Hut, um ihn kleinere Lappen über- und untereinander, jeder mit eigener Lage.
// D993: gestaffelt wie Dachziegel. Der tragende Hut öffnet nur einen schmalen Fächer, die anderen zeigen Decke und Saum.
// [Bildpunkt des Ansatzes, Halbmesser, Drehung nach hinten, Abstand zur Mittelebene, Fall, Lamellentiefe, Senkung nach hinten, Wölbung, Fall vorn, Fuss der Lamellen nach vorn, auch rechts]
for (const [x, y, r, vor, ab, fall, tief, schief, dom, vorn, fuss, rechts] of [
  [668, 340, .050, .20, .022, .45, .28, .20, .30, .90, 0, 1], [575, 354, .062, -.25, .030, .45, .34, -.30, .34, .80, 0, 0], [630, 366, .084, 0, .042, .48, .92, -.22, .27, .62, .30, 1], [530, 425, .060, -.35, .052, .48, .46, -.30, .32, .68, .2, 1], [505, 458, .044, -.40, .058, .45, .50, -.20, .28, .62, .1, 0], [744, 348, .040, .50, .030, .50, .60, .10, .30, .50, 0, 0],
  [1043, 412, .042, .10, .042, .45, .30, .10, .30, .90, 0, 1], [1100, 470, .048, .30, .050, .45, .34, .30, .30, .75, 0, 0], [1062, 480, .070, .10, .055, .48, .90, .15, .27, .60, -.1, 1], [1000, 506, .050, -.30, .056, .46, .42, -.30, .30, .72, 0, 0], [1000, 580, .058, -.20, .057, .45, .32, 0, .30, .88, 0, 1]]) for (const s of [-1, 1]) {
  if (s > 0 && !rechts) continue; const [q, Y, Z] = px(x + (s > 0 ? 14 : 0), y - (s > 0 ? 8 : 0), -ab); setzHut([-s * q, Y, Z], [s, 0, vor], r * (s > 0 ? .92 : 1), gewicht(...anHaut(x, y + 60, s)), { U: Math.round(10 + r * 230), R: r > .06 ? 10 : 7, fall, tief: tief + .14, weit: tief > .8 ? .54 : .62, schief: -s * schief, dom, vorn, mitte: s * fuss, ranken: r > .045 ? 4 : 2 });
}
{ // Schädel: Stränge ziehen vom Nacken zwischen den Ohren bis über die Brauen, Konsolen sitzen vor den Ohren. Gelegt am Vorbildkopf, mit ihm verformt.
  const auf = (seit, y, z, h) => { const o = [-.007, y, z], r = einheit(seit), t = fuchs.wurf(o, r); return t === undefined ? null : lege(o.map((v, k) => v + r[k] * (t + h))); };
  for (let i = 0; i < 12; i++) { const w = misch(-.52, .52, i / 11), vorn = zwischen(-.385, -.36), P = [-.23, -.26, -.29, -.32, -.345, vorn].map((z, k) => auf([Math.sin(w * [1.6, 1.4, 1, .75, .85, 1][k]) + zwischen(-.05, .05), Math.cos(w), 0], misch(.40, .45, k / 5), z, .003)).filter(Boolean); if (P.length > 3) seil(geflecht, kurve(P, 16), t => misch(.0062, .0013, t ** 1.4) * zwischen(.85, 1.15), (t, p) => gewicht(...p), { seiten: 4, meter: .17, farbe: seilton(1), beule: .25 }); }
  for (const [seit, y, z, aus, gr, U] of [[[-1, .55, 0], .45, -.318, [-1, 0, -.25], .050, 22], [[-1, .85, 0], .46, -.338, [-1, 0, -.6], .036, 16], [[-1, .2, 0], .44, -.29, [-1, 0, .1], .034, 14], [[1, .6, 0], .45, -.325, [1, 0, -.4], .040, 18]]) { const p = auf(seit, y, z, -.004); if (p) setzHut([p[0], p[1] + gr * .22, p[2]], aus, gr * 1.05, kopfgewicht, { U: Math.round(U * .75), R: 3, fall: .42, tief: .55, dom: .24, vorn: .5, ranken: 2 }); }
}
// Pilzkränze auf den Bögen: an den Stellen des Zielbilds, dazwischen kleine.
for (const [b, t, r, s] of [[1, .22, .036, -1], [1, .30, .032, -1], [0, .93, .040, -1], [2, .18, .038, -1], [2, .10, .030, 1], [1, .74, .024, -1], [6, .34, .030, -1], [6, .18, .026, 1], [9, .42, .036, -1], [9, .52, .034, -1], [9, .62, .028, 1], [8, .5, .026, -1], [0, .45, .024, 1], [5, .6, .024, -1]]) { const h = BOEGEN[b], i = Math.round(t * h.N), p = h.mitte[i], R = h.R(t); setzHut([p[0] + s * R * .25, p[1] + R * .95, p[2]], [s, 0, zwischen(-.4, .4)], r * 1.2, h.gew(t), { U: 15, R: 4, fall: .46, tief: .55, dom: .28, vorn: .55 }); }
/** Orte auf der Oberseite der Bögen. Wo ein Bogen steil steht, gibt es keine: Dort hinge das Moos seitlich oder darunter. */
const OBENAUF = oben.filter(e => e[0][1] > .42 && Math.abs(e[4][1][1]) > .55), aufOberseite = ([, , , , [u, v]], w) => einheit(u.map((x, k) => x * Math.sin(w) + v[k] * Math.sign(v[1]) * Math.cos(w)));
// Tropfen auf kurzen Stielen (D994): Sporenträger in Reihen auf den Oberseiten der Bögen und an den Rändern der oberen Hüte. Vor hellem Grund trägt das die Silhouette.
for (let i = 0; i < 120; i++) {
  const hut = i % 5 === 4, e = hut ? HUTORT[Math.floor(wuerfel() * HUTORT.length)] : OBENAUF[Math.floor(wuerfel() * OBENAUF.length)]; if (e[0][1] < .44 || (!hut && rau3(e[0][2] * 21, e[0][1] * 21, e[0][0] * 21 + 8) < -.25)) { i -= .7; continue; }
  const w = zwischen(-.95, .95), h = misch(.008, .017, wuerfel() ** 1.4), k = zwischen(.0021, .0037), aus = hut ? [Math.sin(w), Math.cos(w), zwischen(-.35, .35)] : aufOberseite(e, w * .8), f = hut ? e[0] : e[0].map((v, j) => v + aus[j] * e[2] * .9), sp = f.map((v, j) => v + aus[j] * h), g = e[1], ton = zwischen(.75, 1.2);
  const ring = (q, r, y, ns, f) => { const ab = geflecht.pos.length / 3; for (let u = 0; u < ns; u++) { const a = u / ns * 6.283, n = [Math.cos(a), 0, Math.sin(a)]; eckeUV(geflecht, [q[0] + n[0] * r, q[1] + y, q[2] + n[2] * r], n, f, g, [u / ns * .02, .745]); } return ab; };
  const hell = [1.5 * ton, 1.32 * ton, 1.08 * ton], unten = ring(f, .0006, 0, 3, [.55, .46, .38]), oberhalb = ring(sp, .0006, 0, 3, [.7, .58, .46]); for (let u = 0; u < 3; u++) { const n = (u + 1) % 3; geflecht.idx.push(unten + u, oberhalb + u, unten + n, unten + n, oberhalb + u, oberhalb + n); }
  const guertel = ring(sp, k, 0, 4, hell), pol = geflecht.pos.length / 3; for (const y of [-1, 1]) eckeUV(geflecht, [sp[0], sp[1] + y * k, sp[2]], [0, y, 0], hell, g, [.01, .745]); for (let u = 0; u < 4; u++) { const n = (u + 1) % 4; geflecht.idx.push(guertel + u, pol + 1, guertel + n, guertel + n, pol, guertel + u); }
}
// Krallen: an jeder Zehe eine, 9 mm, stumpf gelaufen wie bei jedem Hundeartigen.
for (const [n, a] of PFOTEN) for (let i = 0; i < 4; i++) { const o = lege([a[0] + (i - 1.5) * ZEH, .013, a[2] - .004]), h = einheit([(i - 1.5) * .12, -.10, -1]), t = wurf(o, h); if (t === undefined || t > .05) continue; const w = [0, 1, 2].map(k => o[k] + h[k] * (t - .0015)), g = [[NR[n], 0, 0, 0], [1, 0, 0, 0]]; seil(geflecht, [w, [w[0] + h[0] * .005, w[1] - .0005, w[2] - .005], [w[0] + h[0] * .009, w[1] - .0050, w[2] - .0088]], q => misch(.0017, .0004, q), g, { seiten: 4, streifen: [.742, .748], farbe: () => [.55, .47, .40] }); }
// Zugfäden: zwischen Bogen und Kopf, Nacken, Rücken gespannt, oben zwischen den Bögen durchhängend. Jede Stelle folgt anteilig beiden Enden.
const aufKopf = (x, y, z) => { const r = einheit([x + .007, y - .44, 0]), t = fuchs.wurf([-.007, .44, z], r); return lege([-.007 + r[0] * (t ?? .05), .44 + r[1] * (t ?? .05), z]); }, amBogen = (b, t) => [BOEGEN[b].mitte[Math.round(t * BOEGEN[b].N)], BOEGEN[b].gew(t)], amRumpf = (z, w) => { const p = stelle(z, w, .002); return [p, gewicht(...p)]; };
const FAEDEN = [[amBogen(1, 1), [aufKopf(-.030, .53, -.325), kopfgewicht], .002], [amBogen(3, .92), [aufKopf(.010, .53, -.350), kopfgewicht], .003], [amBogen(3, .7), [aufKopf(-.004, .53, -.315), kopfgewicht], .006], [amBogen(0, .62), amRumpf(-.345, -.4), .012], [amBogen(0, .8), amRumpf(-.31, .3), .010],
  [amBogen(2, .35), amBogen(8, .12), .020], [amBogen(2, .55), amBogen(6, .42), .016], [amBogen(4, .5), amBogen(11, .4), .030], [amBogen(5, .55), amRumpf(-.10, -.3), .014], [amBogen(6, .8), amRumpf(-.075, .2), .018], [amBogen(9, .8), amRumpf(.17, -.4), .020], [amBogen(4, 1), amRumpf(-.24, .8), .006], [amBogen(11, 1), amRumpf(.10, .9), .008]];
const NETZFADEN = [[[1, .05], [6, .30], .045], [[2, .20], [8, .10], .030], [[2, .45], [6, .55], .040], [[2, .70], [6, .85], .030], [[0, .80], [6, .95], .050], [[4, .7], [11, .6], .045], [[3, .6], [0, .55], .030], [[1, .45], [3, .95], .020], [[8, .75], [9, .55], .025], [[10, .6], [9, .85], .020], [[5, .75], [9, .95], .040], [[6, .6], [7, .9], .015]].map(([a, b, h]) => [amBogen(...a), amBogen(...b), h])
  .concat([[2, .95, -.06, -.3], [2, .8, .02, -.6], [6, 1, .03, -.5], [6, .7, -.02, .3], [0, .5, -.03, -.5], [5, .45, .02, -.4], [9, 1, .19, -.5], [9, .9, .15, -.2], [10, 1, .20, .1], [1, .8, -.33, -.7], [3, 1, -.30, -.8], [5, .6, .19, -.7]].map(([b, t, z, w]) => [amBogen(b, t), amRumpf(z, w), zwischen(.012, .045)]));
const FEINFADEN = Array.from({ length: 13 }, (_, i) => [amBogen([0, 5, 4, 6, 9, 2, 8, 1][i % 8], zwischen(.25, .9)), amRumpf(misch(i % 8 < 1 || i % 8 > 6 ? -.33 : -.20, i % 2 ? .16 : -.02, wuerfel()), zwischen(-1, .6)), zwischen(.01, .05)]);
const FADENORT = [];
for (const [nr, [[a, ga], [b, gb], haengt]] of [...FAEDEN, ...NETZFADEN, ...FEINFADEN].entries()) {
  const zart = nr < FAEDEN.length ? 1 : nr < FAEDEN.length + NETZFADEN.length ? .75 : .5, weit = Math.hypot(...a.map((v, k) => v - b[k])), n = Math.max(8, Math.round(weit / (.028 / Math.sqrt(zart)))), ort = t => [0, 1, 2].map(j => misch(a[j], b[j], t) - (j === 1 ? haengt * 4 * t * (1 - t) : 0));
  const beide = t => { const e = new Map(); for (const [[jo, we], q] of [[ga, 1 - t], [gb, t]]) jo.forEach((x, k) => { if (we[k] * q > 0) e.set(x, (e.get(x) ?? 0) + we[k] * q); }); return normiere([...e]); };
  seil(geflecht, Array.from({ length: n + 1 }, (_, k) => ort(k / n).map((v, j) => v + .0016 * rau3(k * 1.7, j * 5, weit * 90))), t => .0017 * zart + .0009 * Math.max(0, Math.sin(t * n * 1.9)) ** 6, beide, { seiten: 3, streifen: FEIN, farbe: () => [1.2, 1.1, 1] });
  for (let k = 0; k < Math.round(weit * 13); k++) { const t = zwischen(.08, .92); FADENORT.push([ort(t), beide(t), .001]); }
}
/**
 * D992: Rindenatlas des Fuchses, Streifen wie `rindenatlas` in hautbau.mjs: Seil [0, .375], Faser [.375, .5], Huthaut [.5, .75], Lamellen [.75, 1].
 * Im Zielbild ist ein Strang selbst ein Bündel: dünne Stränge, miteinander verdreht, dazwischen fast schwarze Gassen. Nur die Grate glänzen nass, dadurch
 * zerfällt das Sonnenlicht in feine Linien statt in eine lackierte Fläche. Wasser steht in Tropfen darauf.
 */
async function strangatlas(B, F, opt) {
  const f = felder(B), h = new Float32Array(B * B), S = [0, .375, .5, .75, 1].map(v => Math.round(v * B)), mf = (a, b, t) => a.map((v, k) => misch(v, b[k], klemme(t))), grat = (x, w = 1) => (1 - Math.abs(((x % 1) + 1) % 1 * 2 - 1)) ** w;
  const fbm = (u, v, a, b, s) => .5 * rauP(u * a, v * b, a, b, s) + .3 * rauP(u * a * 2, v * b * 2, a * 2, b * 2, s + 1) + .2 * rauP(u * a * 4, v * b * 4, a * 4, b * 4, s + 2);
  /** Eine Lage aus `K` Strängen um den Umfang, je Wiederholung `dreh` Umläufe. Rückgabe: [Rundung 0…1, Nummer]. */
  const lage = (u, v, K, dreh, breit, anteil, saat) => { const x = (((v + u * dreh) * K + .55 * rauP(u * 5, v * 2, 5, 2, saat) + .22 * rauP(u * 13, v * 5, 13, 5, saat + 1)) % K + K) % K, i = Math.floor(x), q = Math.abs((x - i) * 2 - 1) / (breit * (.72 + .28 * streu(i, saat, 1)) * (1 + .2 * rauP(u * 9, i + .5, 9, 64, saat + 2))); return [q < 1 && streu(i, saat, 5) < anteil ? Math.sqrt(1 - q * q) : 0, i]; };
  const LAGEN = [[[9, 1, 1, 1, .08, .50], [6, 1, .80, .55, .34, .48], [4, 0, .34, .6, .62, .34]], [[4, 1, 1, 1, .10, .55], [3, 1, .72, .7, .40, .55]]];
  for (let y = 0; y < B; y++) { const st = y < S[1] ? 0 : y < S[2] ? 1 : y < S[3] ? 2 : 3, v = (y - S[st] + .5) / (S[st + 1] - S[st]); for (let x = 0; x < B; x++) {
    const u = (x + .5) / B, q = y * B + x; let H, c, r;
    if (st < 2) {
      H = 0; let ton = .5, dreh = 1; for (const [n, [K, d1, breit, anteil, sockel, hoch]] of LAGEN[st].entries()) { const [e, i] = lage(u, v, K, d1, breit, anteil, 100 + st * 40 + n * 10), z = e && sockel + hoch * e; if (z > H) { H = z; ton = misch(.62, 1.25, streu(i, n + st * 9, 7)); dreh = d1; } }
      const faser = fbm(u, v + u * dreh, 12, st ? 24 : 72, 30); H += faser * .10;
      c = mf(mf(F.tief, F.mitte, H * 1.7 - .28), F.grat, (H - .58) * 1.9 + faser * .45).map(z => z * ton); c = mf(c, F.saum, klemme(rauP(u * 40, v * 24, 40, 24, 50) - .66) * 1.2 * H); const mo = klemme(fbm(u, v, 5, 4, 60) * 2.4 - .75) * F.moosig; c = mf(c, F.moos, mo * .75 * (.4 + H));
      r = misch(.80, .30, klemme(H * 1.35 - .25)) + mo * .4; H *= (st ? 12 : 21) * B / 1024;
    } else if (st === 2) {
      // Huthaut: Zuwachszonen, Buckel und Warzen, fast schwarz; nur der Saum ist schmal und rostig.
      const w = .06 * rauP(u * 6, v * 3, 6, 64, 70) + .025 * rauP(u * 19, v * 9, 19, 64, 71), zone = grat((v + w) * 6.5, .8), buck = .5 + .5 * fbm(u, v, 20, 18, 72), warz = Math.max(0, rauP(u * 44, v * 38, 44, 256, 76)) ** 1.4; H = .46 * zone + .50 * buck + .28 * warz;
      const rand = klemme((v - .925 + .035 * rauP(u * 30, v * 3, 30, 64, 77)) / .05); c = mf(mf(F.hutTief, F.hut, H * 2.3 - .75), F.hutGrat, (H - .64) * 2.4); c = mf(c, F.saum, .24 * klemme(zone * 1.6 - .8) * klemme(rauP(u * 7, v * 5, 7, 64, 79) + .5) + rand); const mo = klemme(fbm(u, v, 7, 5, 78) * 2.2 - .7) * (1 - v) * F.moosig; c = mf(c, F.moos, mo); r = misch(.78, .28, klemme(H * 1.3 - .35)) + mo * .4 + rand * .2; H *= 25 * B / 1024;
    } else {
      // Lamellen laufen vom Ansatz zum Saum und gabeln sich nach aussen.
      const w = .016 * rauP(u * 12, v * 4, 12, 64, 80), a = grat((u + w) * 26, .8), b = grat((u + w) * 52 + .5, .9) * klemme((v - .4) * 3), l = Math.max(a, b * .8); H = l; c = mf(F.falteTief, F.falte, l * 1.15 - .1 + .15 * rauP(u * 60, v * 9, 60, 64, 81)); c = mf(c, F.hut, klemme((.16 - v) / .16) * .8 + klemme((v - .95) / .05) * .6); r = .68; H *= 11 * B / 1024;
    }
    h[q] = H; f.rau[q] = klemme(r, .05, 1); f.farbe.set(c.map(z => klemme(z)), q * 3);
  } }
  // Tropfen auf Strängen und Decken: 1 bis 3 mm, hell und glatt.
  for (let i = 0; i < 150; i++) { const st = i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 2, X = streu(i, 3, 41) * B, Y = misch(S[st] + 8, S[st + 1] - 20, streu(i, 5, 43)), r = misch(3, 7, streu(i, 7, 47)) * B / 1024 * (st === 1 ? .7 : 1); for (let y = Math.floor(Y - r); y <= Y + r; y++) for (let x = Math.floor(X - r); x <= X + r; x++) { const e = Math.hypot(x + .5 - X, (y + .5 - Y) * (st === 2 ? 2.5 : 1)) / r; if (e >= 1) continue; const q = y * B + ((x % B) + B) % B, z = Math.sqrt(1 - e * e); h[q] += r * .8 * z; f.rau[q] = misch(f.rau[q], .14, z); for (let k = 0; k < 3; k++) f.farbe[q * 3 + k] = misch(f.farbe[q * 3 + k], F.tropfen[k], .75 * z); } }
  normalen(f, h, y => (y < S[1] ? [0, S[1], true] : y < S[2] ? [S[1], S[2], true] : y < S[3] ? [S[2], S[3], false] : [S[3], S[4], false])); return bilder(f, opt);
}
const rinde = await strangatlas(1024, { ...RIND, hut: [.031, .0185, .0135], hutTief: [.0062, .0047, .0043], hutGrat: [.098, .056, .038], falte: [.37, .295, .220], falteTief: [.052, .037, .027], tropfen: [.30, .225, .150], moosig: .35 }, { farbeQ: Math.round(66 + 15 * GUETE), normalQ: Math.round(40 + 20 * GUETE), rauB: 512, rauQ: 50 });
console.log(`Rinde: ${Object.values(rinde).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Haare: nasse Fellsträhnen, Myzelfransen, hängende Perlenschnüre, Tasthaare
/** Ein Faktor für alle drei Kanäle: Je Kanal gewürfelt, wird aus Braun Grün oder Violett. */
const hell = (k, f) => f.map(v => klemme(v * k));
const FELD = (s, z) => [s, z, 4, 4], rand1 = x => klemme(x, .05, .95);
const haarbild = await haarkarten(512, 4, 4, (s, z) => {
  const r = i => streu(i, s * 7 + 3, z * 13 + 5), aus = [];
  // Nasses Fell liegt in Strähnen, die spitz zulaufen, mit offenen Lücken dazwischen: Aus einigen Metern verschwimmt eine gleichmässig gefüllte Karte zur Schindel (Lehre aus D966).
  if (z < 2) { const L = z ? 6 : 5; for (let j = 0; j < 3; j++) for (let k = 0; k < L; k++) {
    const q0 = j * 37 + k * 5; if (j === 2 && r(q0 + 5) < .4) continue;
    const m = rand1((k + .5 + (j % 2 ? .5 : 0)) / L + (r(q0) - .5) * .12), u0 = [0, .18, .40][j] + .08 * r(q0 + 6), hoch = Math.min(.975, u0 + (z ? misch(.34, .54, r(q0 + 1)) : misch(.42, .64, r(q0 + 1)))), sp = rand1(m + (r(q0 + 2) - .5) * .18 + (s - 1.5) * .04), bug = (r(q0 + 3) - .5) * .10, ton = misch([.42, .60, .78][j], [.62, .85, 1][j], r(q0 + 4)), breit = .54 / L;
    for (let i = 0; i < 8; i++) { const q = 200 + j * 211 + k * 41 + i * 7, x0 = rand1(m + (i / 7 - .5) * breit), u = Math.max(.012, u0 + (r(q + 6) - .5) * .06), l = misch(u, hoch, misch(.78, 1, 1 - Math.abs(i / 3.5 - 1)) * misch(.92, 1, r(q + 1))), x1 = sp + (i / 7 - .5) * breit * .2; aus.push({ punkte: [[x0, u], [misch(x0, x1, .3) + bug, misch(u, l, .35)], [misch(x0, x1, .7) + bug, misch(u, l, .7)], [rand1(x1), l]], dick: .0128, hell: ton * misch(.72, 1, r(q + 5)), wurzel: .7 }); }
  } }
  // Moosbart (D1306): hängende Fäden ungleicher Länge, dicht besetzt mit kurzen Seitentrieben.
  else if (z === 2 && s === 2) for (let i = 0; i < 5; i++) { const x = .14 + i * .18 + (r(i) - .5) * .12, l = misch(.22, .97, r(i + 9)), W = Array.from({ length: 6 }, (_, k) => (k ? r(i * 6 + k + 20) - .5 : 0) * .06), an = t => { const k = Math.min(4, Math.floor(t * 5)); return x + misch(W[k], W[k + 1], t * 5 - k); };
    aus.push({ punkte: [0, .25, .5, .75, 1].map(t => [rand1(an(t)), t * l]), dick: .012, lauf: t => 1 - .4 * t, hell: .55, wurzel: .8 }); for (let k = 0; k < 17; k++) { const t = (k + r(i * 31 + k)) / 17, e = (k % 2 ? 1 : -1) * misch(.02, .055, r(i * 37 + k)) * (1.2 - .7 * t); aus.push({ punkte: [[rand1(an(t)), t * l], [rand1(an(t) + e), Math.min(.97, t * l + .035)]], dick: .015, lauf: q => 1 - .4 * q, hell: misch(.55, 1.05, r(i * 41 + k)), wurzel: .9 }); } }
  // Fadennetz (D1305): blasse Fäden, die sich gabeln und wieder treffen. Liegt flach über Strängen und Fell.
  else if (z === 2 && s === 3) { const linie = (x, y, w, n, d, hell) => { const P = [[x, y]]; for (let k = 0; k < n; k++) { w += (r(P.length * 17 + Math.round(x * 97) + k) - .5) * 1.1; x = klemme(x + Math.sin(w) * .16, .03, .97); y = klemme(y + Math.cos(w) * .16, .02, .98); P.push([x, y]); } aus.push({ punkte: P, dick: d, hell, wurzel: 1, lauf: t => 1 - .35 * t }); return P; };
    for (let i = 0; i < 6; i++) { const P = linie(.10 + i * .16, .02, (r(i) - .5) * .5, 6, .0095, misch(.7, 1, r(i + 5))); for (const k of [1, 2, 3, 4]) linie(...P[k], (r(i * 9 + k) > .5 ? 1 : -1) * misch(.45, 1.1, r(i * 11 + k)), 2 + Math.floor(r(i * 13 + k) * 2), .0070, misch(.55, .95, r(i * 5 + k))); } }
  else if (z === 2) { for (let i = 0; i < 13; i++) { let x = misch(.08, .92, r(i * 9)); const l = misch(.35, .97, r(i * 9 + 1)), P = [[x, 0]]; for (let k = 1; k < 7; k++) { x += (r(i * 31 + k) - .5) * .13; P.push([klemme(x, .04, .96), l * k / 6]); } aus.push({ punkte: P, dick: misch(.006, .013, r(i * 9 + 2)), hell: misch(.35, .85, r(i * 9 + 3)), wurzel: .8 }); } }
  // Fäden mit Tropfen wie Perlen auf einer Schnur (D984), gemessen an Studie 06: Faden rund 1,5 mm, Tropfen im Mittel 2 bis 3 mm. Eine Karte ist 3 cm breit und
  // 4 bis 9 cm (Feld 1) oder 9 bis 17 cm lang (Feld 0): Im Feld liegt ein runder Tropfen deshalb als flache Ellipse, sonst hängen auf der Karte lange Spindeln.
  else if (s < 2) { for (let i = 0; i < 2; i++) { const x = .26 + i * .46 + (r(i + 40) - .5) * .10, l = i ? misch(.50, .80, r(i)) : .95, flach = s ? .018 : .010, W = Array.from({ length: 6 }, (_, k) => (k ? r(i * 6 + k) - .5 : 0) * .07), an = t => { const k = Math.min(4, Math.floor(t * 5)); return x + misch(W[k], W[k + 1], t * 5 - k); };
    aus.push({ punkte: [0, .2, .4, .6, .8, 1].map(t => [an(t), t * l]), dick: .019, lauf: t => 1 - .25 * t, hell: .36, wurzel: 1 });
    for (let k = 0, y = .10 + .06 * r(i + 50); y < l; k++, y += (s ? .15 : .085) * misch(.5, 1.7, r(60 + i * 17 + k))) { const b = misch(.008, .027, r(130 + i * 17 + k)), m = an(y / l); aus.push({ punkte: [[m - b, y], [m + b, y]], dick: flach * misch(.8, 1.15, r(90 + i * 17 + k)), lauf: () => 1, hell: misch(.7, 1.05, r(170 + i * 17 + k)), wurzel: 1 }); }
    const m = an(1); aus.push({ punkte: [[m - .028, l], [m + .028, l]], dick: flach * 1.5, lauf: () => 1, hell: 1.05, wurzel: 1 }); } }
  // Moospolster (D1306): viele kurze, krumme Triebe aus breitem Grund. Als Fächer aus einem Punkt las sich ein Büschel als Ahornblatt.
  else if (s === 2) for (let i = 0; i < 44; i++) { const x0 = misch(.05, .95, (i + r(i * 3)) / 44), l = misch(.30, .96, r(i * 3 + 1) ** 1.3) * (1 - 1.1 * Math.abs(x0 - .5) ** 1.6), krumm = (r(i * 3 + 2) - .5) * .34; aus.push({ punkte: [[x0, 0], [rand1(x0 + krumm * .3), l * .4], [rand1(x0 + krumm * .9), l * .78], [rand1(x0 + krumm * 1.1), l]], dick: .017, lauf: t => 1.1 - .5 * t, hell: misch(.38, 1.05, r(i * 7)), wurzel: .35 }); }
  else for (let i = 0; i < 3; i++) aus.push({ punkte: [[.18 + i * .3, 0], [.20 + i * .3, .5], [.16 + i * .33, .97]], dick: .034, lauf: t => 1 - .6 * t, hell: .95, wurzel: .9 });
  return aus;
});
console.log(`Haaratlas: ${(haarbild.length / 1024).toFixed(0)} KB`);
/** Fellzone am Zielbild: Dichte, Länge von/bis in Metern, Hub, Durchhang. Kurz an Gesicht und Läufen, Kragen an Backe und Kehle, die Lunte am längsten. */
function zone(p) {
  const q = quelle(p), lun = schwanz(q), ko = kopfmass(q); if (ohrmass(q) > .12) return null;
  if (lun > .5) { const mitte = glatt(.18, .26, p[2]) * glatt(.47, .43, p[2]), ende = glatt(.30, .37, p[2]); return { dicht: 2 + .9 * ende, l: [misch(.030, .042, mitte), misch(.042, .062, mitte)], hub: misch(.24, .38, mitte) + .12 * ende, fall: .06, unten: .004 }; }
  if (ko > .5) { if (q[2] < -.40) return null; const backe = glatt(-.36, -.30, q[2]) * glatt(.47, .43, q[1]); return { dicht: misch(1.6, 2.4, backe), l: [misch(.009, .024, backe), misch(.016, .042, backe)], hub: .2, fall: .12 * backe }; }
  if (p[1] < .045) return { dicht: .8, l: [.009, .016], hub: .14, fall: .10 };
  if (p[1] < .15) return { dicht: 1.5, l: [misch(.011, .022, glatt(.05, .14, p[1])), misch(.018, .034, glatt(.05, .14, p[1]))], hub: .16, fall: .08 };
  const kehle = glatt(-.27, -.32, p[2]) * glatt(.26, .20, p[1]), bauch = glatt(.20, .165, p[1]); const lang = Math.max(kehle, bauch), kurz = glatt(-.21, -.17, p[2]) * glatt(.0, -.04, p[2]) * (1 - lang); return { dicht: misch(1.15, 3.4, kurz), l: [misch(misch(.022, .014, kurz), .034, lang), misch(misch(.038, .024, kurz), .056, lang)], hub: misch(.2, .36, kurz), fall: .16 + .16 * bauch };
}
/** D1307: Locken auf der Lunte wie am Wolf (D1301): eigener Ton je Zelle, dunkle Furche dazwischen, die Karten laufen auf die Achse ihrer Locke zu. */
const LOCKE = { weite: .030, lang: 2.0 };
function locke(p, S) {
  const W = LOCKE.weite, c = p.map(v => Math.floor(v / W)); let a = 99, b = 99, best;
  for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) for (let k = -2; k < 3; k++) { const X = c[0] + i, Y = c[1] + j, Z = c[2] + k, n = X * 73 + Y * 179 + Z * 283, d = [(X + streu(n, 3, 1)) * W - p[0], (Y + streu(n, 5, 2)) * W - p[1], (Z + streu(n, 7, 3)) * W - p[2]], l = mal(d, S), q = d.map((v, m) => v - S[m] * l), D = Math.hypot(l / LOCKE.lang, ...q) / W; if (D < a) { b = a; a = D; best = { l, q, nr: streu(n, 11, 4) }; } else if (D < b) b = D; }
  const t = klemme(.5 - best.l / (W * LOCKE.lang * 1.5)), rand = klemme(1 - (b - a) * 2.2); return { ton: misch(.65, 1.45, t) * misch(1.2, .50, rand) * misch(.72, 1.38, best.nr), quer: best.q, t };
}
const fenstermass = p => Math.max(...FENSTER.map(([Y, Z, br, ho]) => glatt(1.15, .7, Math.hypot((p[1] - Y) / ho, (p[2] - Z) / br))));
streue(haut, 1950, p => { const Z = zone(p); return Z ? Z.dicht * (1 - .93 * befall(p)) : 0; }, wuerfel, ({ p, n, g }) => {
  const Z = zone(p); if (!Z) return; const st = strich(p); st[0] += zwischen(-.3, .3); st[1] += zwischen(-.22, .22); let S = anliegend(st, n), l = zwischen(...Z.l); const A = misch(.55, 1, ao(p, n)), lu = schwanz(quelle(p)) > .5 ? locke(p.map((v, k) => v + S[k] * l * .4), S) : null, h = zwischen(.8, 1.3) * A * (lu ? lu.ton : 1); if (lu) { S = anliegend(S.map((v, k) => v + lu.quer[k] / l * .7), n); l *= misch(.85, 1.25, lu.t); }
  karte(haare, p, n, S, l, l * zwischen(.5, .75) * (l > .028 ? .72 : 1), Z.hub, fellgrund(p).map(v => klemme(v * h * 1.15)), g, FELD(Math.floor(wuerfel() * 4), wuerfel() < .6 ? 0 : 1), { knick: l > .026, spitze: 1, unten: Z.unten ?? .004, fall: Z.fall });
}, { abstand: true });
const FADEN = [[.062, .042, .031], [.100, .068, .048], [.036, .025, .019]], faden = () => hell(zwischen(.8, 1.4) * (wuerfel() < .35 ? 2.2 : 1), FADEN[Math.floor(wuerfel() * 3)]);
// Fransen aus dem Geflecht, nur am Umriss: Dort lösen sie die Kante auf. Vor dem Körper sieht man sie kaum, sie kosten aber Bildzeit, weil jede Karte übermalt wird.
streue(haut, 190, p => (Math.max(kopfmass(quelle(p)), ohrmass(quelle(p))) > .3 ? 0 : befall(p)), wuerfel, ({ p, n, g }) => { if (Math.abs(n[0]) > .72) return; const S = anliegend([zwischen(-.5, .5), -1, zwischen(-.3, .6)], n), l = zwischen(.02, .045); karte(haare, p, n, S, l, l * .6, zwischen(.15, .6), faden(), g, FELD(Math.floor(wuerfel() * 2), 2), { knick: false, fall: .35, unten: .02, tief: -.003 }); });
// Fell in den Fenstern: Zwischen den Rippen lag die nackte Haut.
streue(haut, 330, p => fenstermass(p) * (1 - befall(p)), wuerfel, ({ p, n, g }) => { const st = strich(p); st[0] += zwischen(-.3, .3); st[1] += zwischen(-.6, .1); const S = anliegend(st, n), l = zwischen(.013, .024); karte(haare, p, n, S, l, l * .7, .22, hell(zwischen(.75, 1.35), fellgrund(p)), g, FELD(Math.floor(wuerfel() * 4), 1), { knick: false, fall: .12 }); }, { abstand: true });
// Fadennetz über Geflecht, Fell und Hüften (D1305).
streue(haut, 260, p => (Math.max(kopfmass(quelle(p)), ohrmass(quelle(p))) > .4 || p[1] < .16 ? 0 : .25 + .75 * befall(p)) * (1 - .8 * glatt(.22, .30, p[2])), wuerfel, ({ p, n, g }) => { const st = strich(p); st[1] += zwischen(-1.1, .2); st[2] += zwischen(-.5, .5); const S = anliegend(st, n), l = zwischen(.035, .060), b = befall(p), k = zwischen(.6, 1.15), hell = [.078, .061, .049]; karte(haare, p, n, S, l, l * .95, .04, hell.map(v => v * k), g, FELD(3, 2), { knick: true, fall: .02, tief: b > .4 ? -.0085 : -.0030 }); }, { abstand: true });
for (let i = 0; i < 340; i++) { const [p, g, r] = oben[Math.floor(wuerfel() * oben.length)], w = zwischen(-.7, .7) + (i % 3 ? Math.PI : 0), n = einheit([Math.sin(w), Math.cos(w), zwischen(-.4, .4)]), S = anliegend([zwischen(-.5, .5), -1, zwischen(-.7, .7)], n), l = zwischen(.018, .040); karte(haare, p.map((v, k) => v + n[k] * r * .85), n, S, l, l * .7, zwischen(.1, .5), faden(), g, FELD(Math.floor(wuerfel() * 2), 2), { knick: false, fall: .45 }); }
// Moos (D1306): Nester am Zielbild abgelesen. Oben und seitlich Polster aus flachen, fransigen Karten, darunter hängt ein Bart. [Bildpunkt x, y, Zahl der Polster, Bärte]
const MOOSB = [[330, 135, 5, 2], [395, 140, 7, 4], [455, 128, 6, 4], [520, 100, 5, 2], [560, 72, 7, 3], [610, 70, 8, 2], [660, 75, 7, 2], [215, 215, 4, 2], [270, 180, 4, 2], [790, 100, 4, 2], [925, 185, 5, 2], [1000, 158, 5, 2], [1090, 110, 5, 1], [1180, 50, 6, 1], [1240, 60, 4, 1], [1270, 200, 4, 2], [1330, 235, 4, 1], [1060, 262, 3, 1]], MOOSH = [[650, 326, 7], [700, 345, 5], [480, 440, 5], [560, 356, 4], [870, 432, 7], [905, 440, 6], [830, 440, 5], [1035, 408, 4], [1080, 455, 4], [1205, 600, 6], [1190, 585, 4]];
const MOOSTON = () => mischF([.165, .150, .036], [.400, .335, .095], wuerfel() ** 1.4), polster = (p, n, g, gross) => { const u = anliegend([1, .1, .2], n), v = quer(n, u); for (let k = 0; k < 3; k++) { const a = zwischen(0, 6.28), weg = zwischen(0, .011) * gross, w = zwischen(0, 6.28), S = einheit(u.map((x, q) => x * Math.cos(a) + v[q] * Math.sin(a) + n[q] * zwischen(.3, 1.3))), l = zwischen(.0085, .0150) * gross; karte(haare, p.map((x, q) => x + (u[q] * Math.cos(w) + v[q] * Math.sin(w)) * weg - S[q] * l * .3), n, S, l, l * zwischen(1.0, 1.5), zwischen(0, .3), MOOSTON(), g, FELD(2, 3), { knick: false, fall: .15, tief: 0, spitze: 1.3 }); } };
const nestAn = (x, y) => { const [, Y, Z] = px(x, y, -.03); let best = OBENAUF[0], w = 9; for (const e of oben) { const d = Math.hypot(e[0][1] + e[2] - Y, e[0][2] - Z); if (d < w) { w = d; best = e; } } return best; };
for (const [x, y, zahl, bart] of MOOSB) { const kern = nestAn(x, y), nahe = oben.filter(e => Math.hypot(...e[0].map((v, k) => v - kern[0][k])) < .032);
  for (let i = 0; i < zahl * 1.9; i++) { const e = nahe[Math.floor(wuerfel() * nahe.length)], n = aufOberseite(e, zwischen(-.95, .95)), p = e[0].map((v, k) => v + n[k] * e[2] * 1.12), hut = HUTORT.filter(([q]) => Math.hypot(q[0] - p[0], q[2] - p[2]) < .026 && q[1] > p[1] - .006 && q[1] < p[1] + .06).sort((a, b) => b[0][1] - a[0][1])[0];   // Sitzt dort ein Hut, wächst das Moos auf ihm, nicht darunter.
    if (hut) polster([hut[0][0] + zwischen(-.007, .007), hut[0][1] + .002, hut[0][2] + zwischen(-.007, .007)], einheit([zwischen(-.4, .4), 1, zwischen(-.4, .4)]), hut[1], zwischen(.7, 1.3)); else polster(p, n, e[1], zwischen(.7, 1.3)); }
  for (let i = 0; i < bart * .6; i++) { const e = nahe[Math.floor(wuerfel() * nahe.length)], a = zwischen(-.7, .7), n = einheit([zwischen(-1, -.3), 0, Math.sin(a)]), l = misch(.022, .095, wuerfel() ** 2); karte(haare, [e[0][0] - e[2] * .5, e[0][1] - e[2] * .45, e[0][2]], n, [0, -1, 0], l, Math.min(l * .8, .036), 0, MOOSTON(), e[1], FELD(2, 2), { knick: false, fall: 0, tief: 0, spitze: 1.2 }); } }
for (const [x, y, zahl] of MOOSH) for (const s of [-1, 1]) for (let i = 0; i < (s < 0 ? zahl : zahl - 2) * 1.6; i++) { const X = x + zwischen(-22, 22), Y = y + zwischen(-9, 9), huete = HUTORT.map(h => [Math.hypot(h[0][1] - px(X, Y, s * .05)[1], h[0][2] - px(X, Y, s * .05)[2]) + (Math.sign(h[0][0]) === s ? 0 : 1), h]).sort((a, b) => a[0] - b[0])[0], q = huete[0] < .022 ? huete[1] : null, p = q ? q[0].map(v => v + zwischen(-.008, .008)) : anHaut(X, Y, s, .007); polster(p, q ? einheit([s * .4, 1, zwischen(-.3, .3)]) : hautnormale(p), q ? q[1] : gewicht(...p), zwischen(.75, 1.35)); }
// Hängende Fäden mit Tropfen. An den Bögen alle ein bis zwei Zentimeter einer wie im Zielbild, am Bauch und an den Zugfäden einzeln.
for (let i = 0; i < 190 + FADENORT.length; i++) { const zug = i >= 190, e = zug ? FADENORT[i - 190] : i < spitzen.length ? [...spitzen[i], .002] : oben[Math.floor(wuerfel() * oben.length)], amK = !zug && i % 11 === 5, p = amK ? stelle(zwischen(-.24, .08), (i % 2 ? 1 : -1) * zwischen(1.9, 2.6), .001) : [e[0][0] + zwischen(-1, 1) * e[2] * .7, e[0][1] - e[2] * .6, e[0][2]], l = amK ? zwischen(.03, .07) : misch(.03, zug ? .09 : .18, wuerfel() ** 1.9), a = zwischen(0, 3.14), n = [Math.cos(a), 0, Math.sin(a)];
  karte(haare, p, n, [0, -1, 0], l, .030, 0, i % 4 ? [.205, .122, .054] : [.155, .120, .030], amK ? gewicht(...p) : e[1], FELD(l > .09 ? 0 : 1, 3), { knick: false, fall: 0, tief: 0, spitze: 1.2 }); }
// Tasthaare
for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = kopfab([-.007 + s * .016, .400 + (i % 3) * .003, -.428 + i * .006]); karte(haare, p, einheit([s, .15, 0]), einheit([s * .75, zwischen(-.45, .0), .5]), zwischen(.03, .05), .012, .02, [.5, .45, .38], kopfgewicht, FELD(3, 3), { fall: .15 }); }

// ---- Spuren, die nur die Ruhelage wiederholen, tragen nichts bei und machen den Kopf der Datei gross.
console.log(`${ruhespuren(wurzel, ['Becken'])} ruhende und ${stillespuren(wurzel)} stille Spuren gekürzt`);

// ---- Fernstufen aus denselben Netzen, Farbe an den Ecken
const fernfell = netz(); { const f = kuerze(roh, gewicht, 2100, .06); for (let i = 0; i < f.pos.length / 3; i++) { const p = f.pos.slice(i * 3, i * 3 + 3), n = f.nor.slice(i * 3, i * 3 + 3), b = befall(p), Z = zone(p), dick = Z ? (Z.l[0] + Z.l[1]) / 2 * Z.hub * .75 * Math.min(1, Z.dicht) * (1 - b) : 0;   // Das Haar fehlt in der Fernstufe, seine Dicke nicht.
  f.pos.splice(i * 3, 3, ...p.map((v, k) => v + n[k] * dick)); f.col.splice(i * 3, 3, ...mischF(fellgrund(p), [.036, .026, .020], b).map(v => v * misch(.35, 1, ao(p, n)))); } haengean(fernfell, f); }
baueSeile(64400 - [haut, haare, fernfell, geflecht].reduce((q, n) => q + n.idx.length / 3, 0) - 2800);
geflecht.uv = geflecht.uv.map(v => Math.round(v * 512) / 512);
const ohneUV = (n, c) => ({ ...n, col: n.col.map((v, i) => v * c[i % 3]) }), ferngeflecht = fern(ohneUV(geflecht, [.046, .033, .026]), 2800);

const elter = wurzel.listNodes().find(k => k.getName() === 'Spuerfuchs'); for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); } for (const t of wurzel.listTextures()) t.dispose();
const summe = schreibe(d, elter, skin, [
  { name: 'Fell', netz: atlas.netz, bilder: fellbild, farben: false }, { name: 'Geflecht', netz: geflecht, bilder: rinde, doppelt: true, raster: 2048 },
  { name: 'Haare', netz: haare, rau: .5, bilder: { farbe: haarbild }, maske: .4, doppelt: true, raster: 4096, uvB: 8 }, { name: 'Fell_fern', netz: fernfell, rau: .7 }, { name: 'Geflecht_fern', netz: ferngeflecht, rau: .5, doppelt: true },
]);
// Licht im Pelz (D989/D1046): Sonne 0,6, Umgebung 2,4. Gelesen von `streulicht` in src/world/haarzug.ts, ohne diese Funktion ändert der Eintrag nichts.
for (const m of wurzel.listMaterials()) if (/^(Fell|Haare|Fell_fern)$/.test(m.getName())) m.setExtras({ streulicht: [.6, 2.4] });
// D1304: Nasses Geflecht spiegelt den Himmel (`himmelsglanz`, gleiche Stelle), und zwischen den feinen Fasern streut das Licht wie im Fell.
for (const m of wurzel.listMaterials()) if (/^Geflecht/.test(m.getName())) m.setExtras({ streulicht: [.9, 2], himmelsglanz: 1.8 });
d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(dedup({ propertyTypes: ['Accessor'] }), prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d); await schlanke(ziel); console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
