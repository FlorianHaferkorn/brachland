/**
 * D1369: Wurzelkeiler mit Skelett, gebackenen Karten und Borsten. Reines Node.
 *   Blender … --python tools/tierframe.py -- ausgabe wurzelkeiler .cache/keiler/koerper      (Körper, Fellfelder, Hartteile)
 *   node tools/tiere/keilerfein.mjs .cache/keiler/koerper <ausgabe.glb>
 * Form: `tierframe.py`, dort an Fotos gemessen (`docs/referenz/tiere-quellen.json`; iNaturalist 26, wurzelkeiler-03 und -08).
 * Wurzeln: Verlauf an der Zielbildtafel `codex/tierziele30/Atlas/wurzelkeiler.png` abgelesen, Stufe „Schwer“ (`BAHNEN`).
 * Schritt: `keilerclips.mjs` nach Muybridge, Tafel 674. Netze: Fell, Haare, Glanz, Befall und zwei Fernstufen.
 * Achsen: −z vorn, y oben, links = −x, Meter. Gelenknamen wie `RIG_VIERBEINER` in `src/figur/vierbeiner.ts`; der Lauf endet dort an
 * Handwurzel und Sprunggelenk (`IKFrontLeg…`, `IKBackLeg…`), Mittelfuss und Klaue hängen daran.
 */
import { readFile, stat } from 'node:fs/promises';
import { Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { fern, glatt, klemme, kurve, misch, mischF, netz, normiere, streu } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, einheit, faserzug, haarkarten, karte, mal, netzUV, quer, rau3, rindenatlas, schreibe, seil, streue, zug } from './hautbau.mjs';
import { schreibeClips } from './keilerclips.mjs';
import { dateien, glattgewicht, haengean, hautbaum, hebe, kuerze, normalenfeld, schlanke } from './tierkoerper.mjs';

const [quelle, ziel] = process.argv.slice(2); if (!quelle || !ziel) throw Error('Aufruf: node tools/tiere/keilerfein.mjs <ausgabe von tierframe.py> <ausgabe.glb>');
const io = await dateien(12), K = JSON.parse(await readFile(quelle + '.json', 'utf8')), roh8 = await readFile(quelle + '.bin'), speicher = roh8.buffer.slice(roh8.byteOffset, roh8.byteOffset + roh8.length);
const feld = ([ab, n, typ]) => (typ === 'f32' ? new Float32Array(speicher, ab, n) : new Uint32Array(speicher, ab, n));
let lauf = 0; const wuerfel = () => streu(++lauf, 29, 11), zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Körper aus Blender
const quellnetz = K.netze.find(n => n.felder?.farbe), F = Object.fromEntries(Object.entries(quellnetz.felder).map(([k, v]) => [k, feld(v)]));
const roh = { pos: Float32Array.from(feld(quellnetz.pos)), idx: Uint32Array.from(feld(quellnetz.idx)), col: Float32Array.from(F.farbe) }, ECKEN = roh.pos.length / 3;
const TEIL = K.teilnamen, teilVon = i => TEIL[Math.round(F.teil[i])], weg = K.wege;
const v3 = (f, i) => [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]];

// ---- Ohren: breite, gewölbte Dreiecke mit runder Spitze, offen nach aussen und vorn (Foto wurzelkeiler-08 und Zieltafel). Das Blender-Werkzeug baut sie als Rohr.
const OHR = { lang: .82, halb: .050, dick: .007, wanne: .020 }, ohrlage = new Float32Array(ECKEN);
for (const s of [-1, 1]) {
  const I = []; for (let i = 0; i < ECKEN; i++) if (teilVon(i) === 'ohr' && Math.sign(roh.pos[i * 3]) === s) I.push(i);
  const mitte = L => [0, 1, 2].map(k => L.reduce((a, i) => a + roh.pos[i * 3 + k], 0) / L.length), h = I.map(i => roh.pos[i * 3 + 1]).sort((a, b) => a - b), tief = h[Math.floor(h.length * .06)], hoch = h[Math.floor(h.length * .94)];
  const fuss = mitte(I.filter(i => roh.pos[i * 3 + 1] <= tief)), kopf = mitte(I.filter(i => roh.pos[i * 3 + 1] >= hoch)), lang = Math.hypot(...kopf.map((v, k) => v - fuss[k])), a = einheit(kopf.map((v, k) => v - fuss[k])), f = anliegend([s * .72, 0, -.69], a), u = quer(a, f);
  const je = I.map(i => { const q = v3(roh.pos, i).map((v, k) => v - fuss[k]), t = mal(q, a) / lang; return [i, t, mal(q, u), mal(q, f)]; }), dickeBei = t => { let r = .001; for (const [, T, x, y] of je) if (Math.abs(T - t) < .06) r = Math.max(r, Math.hypot(x, y)); return r; }, R = Array.from({ length: 21 }, (_, k) => dickeBei(k / 20));
  for (const [i, t, x, y] of je) {
    const T = klemme(t), r = R[Math.round(T * 20)], X = x / r, Y = y / r, form = .62 + .38 * glatt(0, .35, T), W = OHR.halb * form * Math.sqrt(klemme(1 - glatt(.30, 1.02, T) ** 1.5, .02, 1)), w = glatt(-.02, .20, t);
    const neu = [0, 1, 2].map(k => fuss[k] + a[k] * t * lang * OHR.lang + u[k] * X * W + f[k] * (Y * OHR.dick + OHR.wanne * form * (X * X - .35))); for (let k = 0; k < 3; k++) roh.pos[i * 3 + k] = misch(roh.pos[i * 3 + k], neu[k], w); ohrlage[i] = T * w;
    // Haarlage am Ohr: vom Ansatz zum Rand.
    const st = einheit([0, 1, 2].map(k => a[k] + u[k] * X * .55)); for (let k = 0; k < 3; k++) F.fluss[i * 3 + k] = st[k];
  }
}

// ---- Skelett. Orte: `anatomie` (am Foto gesetzt) und die Laufwege des Körpers, die links und rechts um den Stand versetzt sind.
const A = K.anatomie, pfad = (n, y) => { const P = weg[n]; for (let i = 1; i < P.length; i++) if (P[i][1] <= y) { const t = (P[i - 1][1] - y) / (P[i - 1][1] - P[i][1]); return [0, 1, 2].map(k => misch(P[i - 1][k], P[i][k], t)); } return P.at(-1).slice(0, 3); };
const J = {}, eltern = {}, gelenk = (n, e, p) => { J[n] = p; eltern[n] = e; };
gelenk('Body', null, [0, .60, .10]);
gelenk('Back', 'Body', [0, .74, .10]);
gelenk('Tail1', 'Back', weg.schwanz[0].slice(0, 3)); gelenk('Tail2', 'Tail1', weg.schwanz[1].slice(0, 3));
gelenk('Torso', 'Back', [0, .74, -.05]); gelenk('Torso2', 'Torso', [0, .75, -.20]); gelenk('Torso3', 'Torso2', [0, .74, -.36]);
gelenk('Neck1', 'Torso3', [0, .69, -.48]); gelenk('Neck2', 'Neck1', [0, .65, -.54]); gelenk('Neck3', 'Neck2', [0, .61, -.60]); gelenk('Head', 'Neck3', [0, .58, -.65]);
const SOHLE = {};
for (const [S, s, v, h] of [['L', -1, 'vl', 'hl'], ['R', 1, 'vr', 'hr']]) {
  const x = Math.abs(pfad(v, .2)[0]) * s, vor = y => pfad(v, y)[2], hin = y => pfad(h, y)[2], e = vor(.34) - weg.vl[1][2];
  gelenk('FrontShoulder' + S, 'Torso3', [x * .55, .86, -.37]); gelenk('FrontUpperLeg' + S, 'FrontShoulder' + S, [x, A.schulter[1], A.schulter[2]]); gelenk('FrontLowerLeg' + S, 'FrontUpperLeg' + S, [x, A.ellbogen[1], A.ellbogen[2] + (s > 0 ? e * .4 : 0)]);
  gelenk('IKFrontLeg' + S, null, [x, .205, vor(.205)]); gelenk('FF' + S, 'IKFrontLeg' + S, [x, .068, vor(.068)]);
  gelenk('BackUpperLeg' + S, 'Back', [x * .8, .72, .11]); gelenk('BackLowerLeg' + S, 'BackUpperLeg' + S, [x, .385, hin(.37) - .02]);
  gelenk('IKBackLeg' + S, null, [x, .235, hin(.235)]); gelenk('FFB' + S, 'IKBackLeg' + S, [x, .068, hin(.068)]);
}
// ---- Klauen: Ihre Mitte am Boden ist der Auftritt.
const harte = K.netze.filter(n => n !== quellnetz && !n.felder?.riss).map(n => ({ ...n, P: feld(n.pos), I: feld(n.idx) }));
for (const [f, g] of [['vl', 'FFL'], ['vr', 'FFR'], ['hl', 'FFBL'], ['hr', 'FFBR']]) {
  let u = [9, 9], o = [-9, -9]; for (const n of harte) if (/huf|klaue/i.test(n.stoff + n.name)) for (let i = 0; i < n.P.length; i += 3) if (n.P[i + 1] < .02 && Math.hypot(n.P[i] - J[g][0], n.P[i + 2] - J[g][2]) < .14) { u = [Math.min(u[0], n.P[i]), Math.min(u[1], n.P[i + 2])]; o = [Math.max(o[0], n.P[i]), Math.max(o[1], n.P[i + 2])]; }
  SOHLE[f] = u[0] < 8 ? [(u[0] + o[0]) / 2, 0, (u[1] + o[1]) / 2] : [J[g][0], 0, J[g][2] - .03];
}
for (const [f, g, n] of [['vl', 'FFL', 'FrontLowerLegL'], ['vr', 'FFR', 'FrontLowerLegR'], ['hl', 'FFBL', 'BackLowerLegL'], ['hr', 'FFBR', 'BackLowerLegR']]) gelenk(n + '_Sohle', g, SOHLE[f]);
const d = new Document(), puffer = d.createBuffer(), szene = d.createScene('Wurzelkeiler'), wurzel = d.createNode('Wurzelkeiler'), knoten = {}; d.getRoot().setDefaultScene(szene); szene.addChild(wurzel);
for (const [n, p] of Object.entries(J)) { const e = eltern[n]; knoten[n] = d.createNode(n).setTranslation(p.map((v, k) => v - (e ? J[e][k] : 0))); (e ? knoten[e] : wurzel).addChild(knoten[n]); }
const GELENKE = Object.keys(J).filter(n => !n.endsWith('_Sohle')), NR = Object.fromEntries(GELENKE.map((n, i) => [n, i])), binde = new Float32Array(GELENKE.length * 16);
GELENKE.forEach((n, i) => binde.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -J[n][0], -J[n][1], -J[n][2], 1], i * 16));
const skin = d.createSkin('Keiler').setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(binde).setBuffer(puffer)); for (const n of GELENKE) skin.addJoint(knoten[n]);
console.log(schreibeClips(d, SOHLE));

// ---- Gewichte aus den Teilen des Körpers: Der Rumpf folgt der Wirbelsäule, jeder Lauf seinen Höhenstufen. Danach auf der Haut geglättet.
const strecke = (p, a, b) => { const e = b.map((v, k) => v - a[k]), t = klemme(e.reduce((s, v, k) => s + v * (p[k] - a[k]), 0) / e.reduce((s, v) => s + v * v, 0)); return Math.hypot(...p.map((v, k) => v - a[k] - e[k] * t)); };
const WIRBEL = [['Back', .06], ['Torso', -.12], ['Torso2', -.28], ['Torso3', -.42], ['Neck1', -.51], ['Neck2', -.57], ['Neck3', -.625], ['Head', -.70]];
function wirbel(z, g, w) { let i = 0; while (i < WIRBEL.length - 1 && z < WIRBEL[i + 1][1]) i++; if (i === WIRBEL.length - 1 || z >= WIRBEL[0][1]) { g.push([NR[WIRBEL[i][0]], w]); return; } const t = glatt(WIRBEL[i][1], WIRBEL[i + 1][1], z); g.push([NR[WIRBEL[i][0]], w * (1 - t)], [NR[WIRBEL[i + 1][0]], w * t]); }
function rohgewicht(i) {
  const p = v3(roh.pos, i), n = teilVon(i), S = p[0] < 0 ? 'L' : 'R', g = [];
  if (n === 'ohr') return [[NR.Head, 1]];
  if (n === 'schwanz') { const t = glatt(.69, .58, p[1]); return [[NR.Tail1, 1 - t], [NR.Tail2, t]]; }
  // Kopf und Hals laufen schräg: Die Grenze kippt mit der gesenkten Kopfhaltung.
  const z = p[2] + (p[2] < -.45 ? (p[1] - .60) * .45 : 0);
  if (n[0] === 'v' || n[0] === 'h') {
    const vorn = n[0] === 'v', s = n[1] === 'l' ? 'L' : 'R', [o, m, ik, f] = (vorn ? ['FrontUpperLeg', 'FrontLowerLeg', 'IKFrontLeg', 'FF'] : ['BackUpperLeg', 'BackLowerLeg', 'IKBackLeg', 'FFB']).map(k => k + s), y = p[1];
    const a = glatt(J[f][1] + .022, J[f][1] - .012, y), b = glatt(J[ik][1] + .030, J[ik][1] - .022, y), c = glatt(J[m][1] + .075, J[m][1] - .045, y), oben = glatt(.40, .56, y);
    g.push([NR[f], a], [NR[ik], b * (1 - a)], [NR[m], c * (1 - b)], [NR[o], (1 - c) * (1 - oben)]);
    if (oben > 0) { g.push([NR[vorn ? 'FrontShoulder' + s : o], (1 - c) * oben * .6]); wirbel(z, g, (1 - c) * oben * .4); }
    return g;
  }
  // Schulterblatt und Keule liegen unter der Schwarte und nehmen sie zum Teil mit.
  const seite = glatt(.05, .13, Math.abs(p[0])), blatt = seite * .75 * glatt(.17, .05, strecke(p, [Math.sign(p[0]) * .16, .80, J['FrontShoulder' + S][2]], [Math.sign(p[0]) * .16, .56, J['FrontUpperLeg' + S][2] + .08])), arm = seite * .6 * glatt(.50, .40, p[1]) * glatt(.16, .07, strecke(p, J['FrontUpperLeg' + S], J['FrontLowerLeg' + S]));
  const keule = seite * .85 * glatt(.22, .08, strecke(p, J['BackUpperLeg' + S], J['BackLowerLeg' + S])) * glatt(.74, .60, p[1]), rest = Math.max(0, 1 - blatt * (1 - arm) - arm - keule);
  g.push([NR['FrontShoulder' + S], blatt * (1 - arm)], [NR['FrontUpperLeg' + S], arm], [NR['BackUpperLeg' + S], keule]); wirbel(z, g, rest); return g;
}
let such = hautbaum([{ pos: roh.pos, col: roh.col, idx: roh.idx }]); const ecke = p => such.ecke(p), ao = (p, n) => such.ao(p, n), wurf = (p, h) => such.wurf(p, h);
const schluessel = (x, y, z) => x + ',' + y + ',' + z, zuerst = new Map(); for (let i = 0; i < ECKEN; i++) { const k = schluessel(...v3(roh.pos, i)); if (!zuerst.has(k)) zuerst.set(k, i); }
const hautgewicht = glattgewicht(roh, (x, y, z) => normiere(rohgewicht(zuerst.get(schluessel(x, y, z)))), GELENKE.length, 14);
const gewicht = (x, y, z) => hautgewicht[ecke([x, y, z])], KOPF = [[NR.Head, 0, 0, 0], [1, 0, 0, 0]];

// ---- Wurzeln: an der Zielbildtafel abgelesen. [Halbmesser mm am Ansatz, am Ende, Bildpunkte …]; Schnauze 190, Kruppe 1310, Boden 700, Widerrist 60.
const STARK = 1.25, px = (x, y) => [(700 - y) / 690, -.92 + (x - 190) / 875];
const BAHNEN = [
  [22, 9, [540, 230], [560, 190], [600, 165], [660, 125], [725, 118], [790, 128], [832, 85], [880, 52], [940, 42], [990, 75]],
  [19, 8, [520, 270], [555, 205], [620, 150], [690, 100], [760, 72], [825, 58]],
  [25, 10, [520, 395], [580, 352], [640, 302], [705, 240], [780, 208], [845, 180], [872, 120], [950, 112], [1010, 165], [1095, 190]],
  [23, 13, [850, 180], [842, 222], [792, 262], [820, 310], [868, 358], [882, 420]],
  [20, 11, [600, 335], [690, 316], [780, 330], [850, 362], [888, 428]],
  [19, 7, [612, 320], [592, 380], [562, 428], [540, 462]],
  [16, 6, [690, 335], [712, 380], [742, 420], [722, 470]],
  [24, 9, [760, 385], [800, 440], [826, 495], [790, 540], [735, 545], [705, 590]],
  [15, 6, [880, 75], [960, 92], [1035, 150], [1092, 192]],
  [21, 8, [950, 150], [942, 235], [962, 300], [1000, 352], [1012, 425]],
  [14, 5, [640, 300], [650, 360], [625, 430], [640, 500]],
  [13, 5, [720, 240], [740, 290], [722, 340], [760, 385]],
  [13, 5, [900, 210], [905, 280], [880, 340], [905, 400]],
];
/** Haut auf der Seite `s` an (y, z), um `hoch` abgehoben; über dem Rückenfirst liegt der Punkt obenauf. */
function anHaut(y, z, s, hoch) {
  for (let k = 0; k < 14; k++) { const Y = y - k * .016, h = wurf([s * .6, Y, z], [-s, 0, 0]); if (h !== undefined && h < .59) { const p = [s * (.6 - h), Y, z], n = v3(NORMAL, ecke(p)); return { p: p.map((v, j) => v + n[j] * hoch), n }; } }
  return null;
}
const NORMAL = normalenfeld(roh.pos, roh.idx), BAHN = [];
for (const s of [-1, 1]) for (const [r0, r1, ...P] of BAHNEN) {
  const v = s < 0 ? 0 : 1, punkte = P.map(([x, y], i) => { const [Y, Z] = px(x, y); return anHaut(Y + v * .022 * (streu(i, x, 5) - .5), Z + v * (.03 + .03 * (streu(i, y, 9) - .5)), s, .010 + r0 * .0006); }).filter(Boolean);
  // Dichter entlang der Haut: Zwischen den Stützpunkten hält die Bahn denselben Abstand, die Wurzel steckt halb in der Schwarte.
  const L = kurve(punkte.map(q => q.p), punkte.length * 5).map((q, i, alle) => { const h = anHaut(q[1], q[2], s, .006 + .010 * (.5 + .5 * rau3(q[1] * 9, q[2] * 9, s * 3 + r0))); return h && Math.hypot(...h.p.map((w, k) => w - q[k])) < .06 ? h.p : q; });
  BAHN.push({ s, r0: r0 / 1000 * STARK, r1: r1 / 1000 * STARK, P: L });
}
const BAHNPUNKTE = BAHN.flatMap(b => b.P.map((p, i) => [p, misch(b.r0, b.r1, i / (b.P.length - 1)), einheit(p.map((v, k) => (b.P[Math.min(b.P.length - 1, i + 1)][k] - b.P[Math.max(0, i - 1)][k]) || v * 1e-6))]));
/** Abstand der Haut zur nächsten Wurzel, m, und deren Laufrichtung. */
const anWurzel = p => { let w = 9, t = null; for (const [q, , e] of BAHNPUNKTE) { const D = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (D < w) { w = D; t = e; } } return [w, t]; };
const befallEcke = new Float32Array(ECKEN).fill(-1), zugEcke = new Array(ECKEN);
/** 0 = Fell, 1 = offene, harzige Schwarte zwischen den Wurzeln. */
function befall(p) { const i = ecke(p); if (befallEcke[i] < 0) { const q = v3(roh.pos, i), [w, t] = anWurzel(q); zugEcke[i] = t; befallEcke[i] = teilVon(i) === 'ohr' || q[2] < -.62 || q[1] < .30 ? 0 : glatt(.30, .44, q[1]) * klemme(glatt(.095, .030, w + .035 * rau3(q[0] * 16, q[1] * 16, q[2] * 16) + .018 * rau3(q[0] * 44, q[1] * 44, q[2] * 44))); } return befallEcke[i]; }

// ---- Haut: Das Fell trägt auf. Die Fläche liegt auf einem Drittel der Haarlänge, die Karten darüber lösen den Umriss auf.
const laenge = i => F.laenge[i] * klemme(F.dichte[i]), dick = Float32Array.from({ length: ECKEN }, (_, i) => laenge(i) * .30 * (1 - .8 * befall(v3(roh.pos, i))));
const urort = Float32Array.from(roh.pos), hautnetz = { pos: roh.pos, idx: roh.idx, col: roh.col };
{ let i = 0; hebe(hautnetz, () => dick[i++]); }
such = hautbaum([{ pos: roh.pos, col: roh.col, idx: roh.idx }]);
const haut = kuerze(hautnetz, gewicht, 12000, .02); console.log(`Körper: ${roh.idx.length / 3} → ${haut.idx.length / 3} Dreiecke`);
const strich = p => { const i = ecke(p); return [F.fluss[i * 3], F.fluss[i * 3 + 1], F.fluss[i * 3 + 2] || 1e-3]; };

// ---- Stoff der Haut. Töne: Fellfelder aus `tierframe.py`, an die Zielbildtafel angehoben (dort nasses Graubraun mit hellen Spitzen).
const HELL = 2.1, warm = f => [f[0] * 1.06, f[1], f[2] * .90], grund = i => warm(v3(F.farbe, i)).map(v => v * HELL), hellspitze = i => warm(v3(F.spitze, i)).map(v => v * HELL * 1.55 + .012);
const HARZ = [.105, .042, .017], FLEISCH = [.030, .018, .012], MYZEL = [.36, .30, .22];
function stoff(p, n) {
  const i = ecke(p), kahl = 1 - klemme(F.dichte[i] * 1.6), st = anliegend(strich(p), n), b = befall(p), kurz = glatt(.030, .010, F.laenge[i]);
  const l1 = zug(p, st, 330, 620, kurz, .0022, 9), l2 = zug(p, st, 105, 210, kurz, .0050, 7, 9), l3 = faserzug(p, st, 38, .009, 4, 17), buesch = klemme(.5 + .62 * l2 + .25 * l3), haar = klemme(.5 + .75 * l1);
  let f = mischF(grund(i).map(v => v * misch(.32, 1.05, buesch)), hellspitze(i), klemme(haar * 1.25 - .55) * misch(.35, .85, buesch)), r = misch(.86, .66, buesch), h = (.0030 * buesch + .0011 * haar) * misch(1, .4, kurz);
  if (kahl > 0) { const poren = rau3(p[0] * 420, p[1] * 420, p[2] * 420); const scheibe = glatt(-.84, -.90, p[2]); f = mischF(f, mischF(v3(F.haut, i).map(v => v * 1.9), [.046, .031, .027], scheibe).map(v => v * (1 + .18 * poren)), kahl); r = misch(r, .42, kahl); h = misch(h, .0005 * poren, kahl); }
  // Lehm an den Läufen: trocken und stumpf, nach oben auslaufend.
  const lehm = glatt(.24, .03, p[1] + .05 * l3) * .55; f = mischF(f, [.060, .044, .030], lehm); r = misch(r, .92, lehm);
  if (b > .01) {
    const t = anliegend(zugEcke[i] ?? [0, 1, 0], n), g = a => 1 - Math.abs(a), s1 = g(faserzug(p, t, 60, .007, 7, 3)) ** 2.2, s2 = g(faserzug(p, einheit(t.map((v, k) => v + quer(n, t)[k] * .7)), 95, .005, 6, 31)) ** 3, grube = rau3(p[0] * 26, p[1] * 26, p[2] * 26 + 5), netzwerk = klemme(Math.max(s1, s2) * 1.6 - .75);
    const harz = klemme(.15 + 1.5 * rau3(p[0] * 15 + 3, p[1] * 15, p[2] * 15)), tief = mischF(FLEISCH.map(v => v * (1 + .4 * grube)), HARZ, harz * .8), c = mischF(tief, mischF([.12, .070, .038], MYZEL, glatt(.55, 1, netzwerk) * .5), netzwerk);
    const deck = klemme(b * 1.7 - .35 + .35 * grube); f = mischF(f, c, deck); r = misch(r, misch(.34, .72, netzwerk), deck); h = misch(h, .0052 * netzwerk + .0030 * grube, deck);
  }
  const dunkel = misch(.38, 1, klemme((ao(p, n) - .12) / .75)); return { f: f.map(v => v * dunkel), r, h };
}
const t0 = Date.now(), ATLAS = 2048;
const atlas = abwickeln(haut, ATLAS, { teil: (p, n) => { const i = ecke(p), t = teilVon(i); return t === 'ohr' ? [1, 1.2] : p[2] < -.62 ? [2, 1.7] : t[0] === 'v' || t[0] === 'h' ? [3, .9] : t === 'schwanz' ? [4, .8] : n[1] < -.6 ? [5, .55] : [0, 1]; } });
const fellbild = await bilder(backe(atlas, stoff), { farbeQ: 66, normalQ: 52, normalB: 1024, rauB: 512, rauQ: 50 }); console.log(`Fell gebacken: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Object.values(fellbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Borsten: Karten mit steifen, geraden Haaren; Kamm lang und aufgestellt, Läufe und Kopf kurz.
const FELD = (s, z) => [s, z, 4, 4];
const haarbild = await haarkarten(512, 4, 4, (s, z) => {
  const r = i => streu(i, s * 7 + 3, z * 13 + 5), aus = [], zahl = [20, 15, 11, 8][z], w = [1, .96, .9, .86][z];
  for (let k = 0; k < zahl; k++) { const x0 = klemme(.12 + .76 * (k + r(k)) / zahl, .05, .95), l = w * misch(.55, 1, r(k + 40)), x1 = klemme(.5 + (x0 - .5) * misch(.55, 1.05, r(k + 80)) + (r(k + 120) - .5) * .16, .04, .96), bug = (r(k + 160) - .5) * .06, dunkel = r(k + 240) < .35;
    aus.push({ punkte: [[x0, 0], [misch(x0, x1, .4) + bug, l * .4], [misch(x0, x1, .75) + bug * .7, l * .75], [x1, l]], dick: misch(.012, .019, r(k + 200)), hell: dunkel ? .55 : misch(.75, 1, r(k + 280)), wurzel: .42, band: t => (dunkel ? 1 : misch(.72, 1.35, glatt(.55, .95, t))) }); }
  return aus;
}, { qualitaet: 70 });
const klemme1 = v => klemme(v), haare = netzUV(), kamm = p => { const i = ecke(p); return klemme((F.heben[i] - .3) / .35); };
const borste = ({ p, n, g }, L = 1) => {
  const i = ecke(p), l0 = F.laenge[i]; if (l0 < .008) return; const b = befall(p), k = kamm(p), st = strich(p).map(v => v + zwischen(-.22, .22)), S = anliegend(st, n), l = l0 * L * zwischen(.85, 1.35) * (1 + .15 * k), hub = klemme(F.heben[i] * zwischen(.75, 1.4) + .06, .08, misch(.95, .58, k));
  karte(haare, p, n, S, l, Math.max(.012, l * zwischen(.42, .62)), hub, mischF(grund(i), hellspitze(i), zwischen(.35, .95) * misch(1, .62, k)).map(v => klemme(v * 1.25 * misch(1, .6, b))), g, FELD(Math.floor(wuerfel() * 4), k > .4 ? 2 + Math.floor(wuerfel() * 2) : Math.floor(wuerfel() * 3)), { fall: .10 * (1 - k), unten: .004, tief: .004 });
};
streue(haut, 2350, p => { const i = ecke(p); return laenge(i) < .008 ? 0 : (.35 + 9 * Math.min(.07, F.laenge[i])) * (1 - .85 * befall(p)); }, wuerfel, e => borste(e), { abstand: true });
streue(haut, 330, p => kamm(p) * (1 - .5 * befall(p)), wuerfel, e => borste(e, .95), { abstand: true });
// Ohrhaar steht über den Rand und füllt die Muschel, am Schwanz sitzt die Quaste (beides Foto wurzelkeiler-08).
const straehne = (l0, breit) => ({ p, n, g }) => { const i = ecke(p), l = l0 * zwischen(.7, 1.3); karte(haare, p, n, anliegend(strich(p).map(v => v + zwischen(-.25, .25)), n), l, l * breit, zwischen(.15, .4), mischF(grund(i), hellspitze(i), zwischen(.2, .8)).map(klemme1), g, FELD(Math.floor(wuerfel() * 4), Math.floor(wuerfel() * 2)), { fall: .05, unten: .01 }); };
streue(haut, 190, p => (teilVon(ecke(p)) === 'ohr' ? .4 + ohrlage[ecke(p)] : 0), wuerfel, e => straehne(.036, .5)(e), { abstand: true });
streue(haut, 46, p => (teilVon(ecke(p)) === 'schwanz' && p[1] < .56 ? 1 : 0), wuerfel, e => straehne(.085, .3)(e), { abstand: true });

// ---- Hartteile: Klauen, Gewaff, Rüsselscheibe, Augen
const glanz = netz(), TON = [[/zahn|hauer/i, [.56, .47, .33]], [/huf|klaue/i, [.050, .040, .032]], [/ruessel/i, [.052, .035, .030]], [/dunkel/i, [.008, .006, .006]], [/auge|iris/i, [.030, .016, .008]], [/lid/i, [.022, .016, .013]]];
const ohne = new Set(), hartgewicht = p => (p[1] < .16 && p[2] > -.62 ? normiere([[NR[['FFL', 'FFR', 'FFBL', 'FFBR'].map(n => [n, Math.hypot(J[n][0] - p[0], J[n][2] - p[2])]).sort((a, b) => a[1] - b[1])[0][0]], 1]]) : KOPF);
for (const n of harte) {
  const P = Float32Array.from(n.P), m = v3(P, 0), ton = TON.find(([r]) => r.test(n.stoff + ' ' + n.name))?.[1]; if (!ton) { ohne.add(n.stoff); continue; }
  const zahn = /zahn|hauer/i.test(n.stoff + n.name), g = hartgewicht(m), col = new Float32Array(P.length); let u = 9, o = -9; for (let i = 1; i < P.length; i += 3) { u = Math.min(u, P[i]); o = Math.max(o, P[i]); }
  if (zahn) { const fuss = [0, 1, 2].map(k => { let a = 0, z = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < u + .006) { a += P[i + k]; z++; } return a / z; }); for (let i = 0; i < P.length; i++) P[i] = fuss[i % 3] + (P[i] - fuss[i % 3]) * 1.4; o = u + (o - u) * 1.4; }   // Gewaff wie an der Zieltafel: rund ein Drittel länger als am Fotokeiler.
  for (let i = 0; i < P.length / 3; i++) col.set(ton.map(v => v * (zahn ? misch(.45, 1.05, glatt(u, u + (o - u) * .6, P[i * 3 + 1])) : 1 + .2 * rau3(P[i * 3] * 60, P[i * 3 + 1] * 60, P[i * 3 + 2] * 60))), i * 3);
  haengean(glanz, kuerze({ pos: P, idx: Uint32Array.from(n.I), col }, () => g, Math.min(n.I.length / 3, zahn ? 130 : /ruessel/i.test(n.stoff) ? 180 : 70), .06));
}

console.log('Nicht übernommen:', [...ohne].join(', '));   // Pilze und Leuchtpunkte zeigt die Zieltafel am Keiler nicht, die Hornhaut deckte das Auge zu.

// ---- Wurzeln als Seile, dazu Nebenwurzeln und hängende Fasern
const RINDE = { tief: [.050, .028, .016], mitte: [.215, .135, .074], grat: [.44, .30, .175], saum: [.50, .30, .150], moos: [.085, .085, .034], hut: [.12, .07, .04], hutTief: [.03, .02, .012], falte: [.2, .14, .1], falteTief: [.05, .03, .02], moosig: .35 };
const rinde = await rindenatlas(1024, RINDE, { farbeQ: 74, normalQ: 58, normalB: 512, rauB: 512, rauQ: 50 }), wurzeln = netzUV(), anKoerper = (_, p) => gewicht(...p), ton = k => { const h = zwischen(.8, 1.1) * k; return () => [h, h * zwischen(.96, 1), h * .95]; };
for (const { P, r0, r1, s } of BAHN) {
  const saat = Math.round(P[0][2] * 1000) + s * 7;
  seil(wurzeln, P, t => misch(r0, r1, t ** 1.2) * (1 + .16 * rau3(t * 9, saat, 1)) * misch(.6, 1, glatt(0, .06, t)) * misch(.25, 1, glatt(1, .90, t)), anKoerper, { seiten: 8, streifen: [0, .375], meter: .22, farbe: ton(1), beule: .22, saat, flach: .82 });
  // Nebenwurzeln zweigen schräg ab und laufen auf der Haut aus.
  for (let k = 0; k < 3; k++) {
    const i = Math.floor(zwischen(.12, .9) * (P.length - 2)), a = P[i], t = einheit(P[i + 1].map((v, j) => v - a[j])), n = v3(NORMAL, ecke(a)), q = quer(n, t), z = zwischen(.35, 1.1) * (wuerfel() < .5 ? -1 : 1), B = [a]; let e = einheit(t.map((v, j) => v + q[j] * z)), o = a;
    for (let j = 0; j < 11; j++) { e = einheit([e[0] + zwischen(-.3, .3), e[1] + zwischen(-.42, .18), e[2] + zwischen(-.3, .3)]); const w = o.map((v, m) => v + e[m] * .021), h = anHaut(w[1], w[2], s, .004); if (!h || Math.hypot(...h.p.map((v, m) => v - o[m])) > .06) break; B.push(o = h.p); }
    if (B.length > 4) { const r = misch(r0, r1, i / P.length) * zwischen(.28, .5); seil(wurzeln, kurve(B, B.length), t => r * (1 - .85 * t), anKoerper, { seiten: 5, streifen: [.375, .5], meter: .16, farbe: ton(.95), beule: .15, saat: saat + k }); }
  }
}
// Hängende Faserwurzeln: nur unterhalb der Schulter, wie an der Tafel. Sie hängen lotrecht und folgen der Haut, an der sie wachsen.
for (let k = 0; k < 74; k++) {
  const b = BAHN[Math.floor(wuerfel() * BAHN.length)], p = b.P[Math.floor(zwischen(.35, 1) * (b.P.length - 1))]; if (p[1] > .62 || p[1] < .22) continue;
  const l = Math.min(zwischen(.05, .17), p[1] - .10), g = gewicht(...p), x = zwischen(-.03, .03), z = zwischen(-.03, .03), B = [0, .33, .66, 1].map(t => [p[0] + b.s * .012 * Math.sin(t * 2) + x * t * t, p[1] - l * t, p[2] + z * t]);
  seil(wurzeln, kurve(B, 6), t => .0042 * (1 - .8 * t), g, { seiten: 4, streifen: [.375, .5], meter: .12, farbe: ton(.85), beule: 0, saat: k });
}

// ---- Fernstufen, Datei
const ohneUV = (n, c) => ({ ...n, col: n.col.map((v, i) => v * c[i % 3]) });
const fernfell = kuerze({ pos: roh.pos, idx: roh.idx, col: Float32Array.from({ length: ECKEN * 3 }, (_, k) => { const i = Math.floor(k / 3), j = k % 3, b = befallEcke[i] > 0 ? befallEcke[i] : 0; return misch(misch(grund(i)[j], hellspitze(i)[j], .35), [.075, .034, .016][j], b) * .85; }) }, gewicht, 2100, .06);
haengean(fernfell, fern(glanz, 220)); const fernwurzel = fern(ohneUV(wurzeln, RINDE.mitte), 1700);
const summe = schreibe(d, wurzel, skin, [
  { name: 'Fell', netz: atlas.netz, bilder: fellbild, farben: false }, { name: 'Haare', netz: haare, rau: .62, bilder: { farbe: haarbild }, maske: .4, doppelt: true, raster: 4096, uvB: 8 },
  { name: 'Glanz', netz: glanz, rau: .34 }, { name: 'Befall', netz: wurzeln, bilder: rinde, raster: 4096 },
  { name: 'Fell_fern', netz: fernfell, rau: .82 }, { name: 'Befall_fern', netz: fernwurzel, rau: .7 },
]);
for (const m of d.getRoot().listMaterials()) if (/^(Fell|Haare|Fell_fern)$/.test(m.getName())) m.setExtras({ streulicht: [.6, 2.4] });
d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(dedup({ propertyTypes: ['Accessor'] }), prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d); await schlanke(ziel); console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
