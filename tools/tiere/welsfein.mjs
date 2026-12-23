/**
 * D843, D1020–D1022: Flussvater, feine Fassung. Abstandsfunktion auf dem Skelett von `flussvater-wehr.glb`, gebackene Karten, reines Node.
 *   node tools/tiere/welsfein.mjs <ausgabe.glb> [karte=2048]
 * Körper am Seiten- und Aufriss von docs/bilder/zielbild/g150-flussvater-studie-01.png abgemessen (Spalte 105 bis 1665, Rücken Zeile 40, Bauch 263,
 * Aufriss um Zeile 463; 0,00471 m je Bildpunkt), Arme nach studie-02 (`T`: Ähnlichkeit vom Armraum in den Körperraum). Gebaut wird 7,35 m lang,
 * am Ende um GROSS auf das Bett gestellt: 8,8 m, so gross wie neben dem Mann im Studienbild. Ursprung 1,1 m über dem Bett (`REGENT_WASSERHOEHE`),
 * Wasserspiegel am Lager gemessen bei −0,10 m: Der Bauch liegt auf, der Rücken ragt heraus. Abweichung (D398): Ein Wels wird knapp drei Meter lang.
 * Studie 02 zeigt die Augen vorn, Studie 01 seitlich; gebaut ist die Anatomie von 01. Die Eigenfarben sind im Spiel unter `klartag` abgeglichen.
 * Netze: Haut (mit Flossen und Barteln, `extras.wasser`: Spanten für `src/world/welswasser.ts`), Augen, Befall (Arme, Rippen, Wurzelwerk, Stauwehrstahl; geheilt ausgeblendet).
 */
import { stat } from 'node:fs/promises';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { band, mitFasern, mitStreifen, waben } from './befallbau.mjs';
import { glatt, klemme, kugel, kurve, misch, mischF, netz, normiere, oberflaeche, rausch, vereine, verringere } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, eckeUV, einheit, faserzug, quer, rau3, rauP, schreibe, seil } from './hautbau.mjs';
import { dateien, ruhespuren } from './tierkoerper.mjs';

const ziel = process.argv[2]; if (!ziel) throw new Error('Aufruf: node tools/tiere/welsfein.mjs <ausgabe.glb> [karte=2048]');
const KARTE = +(process.argv.find(a => a.startsWith('karte='))?.slice(6) ?? 2048), MASS = 1.2, GROSS = 1.2, BETT = -1.1;
let saat = 762; const wuerfel = () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Skelett: um MASS vergrössert und auf das Bett gesenkt
const io = await dateien(), d = await io.read('public/creatures/flussvater-wehr.glb'), wurzel = d.getRoot(), skin = wurzel.listSkins()[0], gelenke = skin.listJoints(), NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i]));
const AUF = { Wehrhaltung: .305, Stroemen: .20 };
/** Barteln: 2,7 m und 3,0 m lang, an der Wurzel 14 cm dick (Studie 02: 2,1 Kopfbreiten). Er trägt sie über dem Wasser, die Ufer liegen bei ±1,6 m. */
const BARTEL = { R: [[.42, -.60, -3.26], [.57, -.53, -3.46], [.82, -.36, -3.68], [1.12, -.18, -3.84], [1.42, -.05, -3.86], [1.66, .02, -3.72], [1.74, .02, -3.48], [1.62, -.02, -3.30], [1.48, -.04, -3.30]], L: [[-.42, -.60, -3.26], [-.58, -.50, -3.46], [-.84, -.24, -3.66], [-1.14, .06, -3.78], [-1.46, .26, -3.74], [-1.74, .28, -3.56], [-1.86, .12, -3.36], [-1.82, -.06, -3.24], [-1.70, -.12, -3.20]] };
/** Gelenke im Körperraum; für die Filterbögen im Armraum. */
const NEU = { Rumpf: [0, -.53, -.48], Kopf: [0, -.52, -2.14], Kiefer: [0, -.64, -3.02], Rueckenflosse: [0, -.03, -1.22], Schwanz_1: [0, -.53, -.40], Schwanz_2: [0, -.55, .72], Schwanz_3: [0, -.58, 1.92], Schwanzflosse: [0, -.61, 2.98] };
for (const [f, L] of [[-1, 'L'], [1, 'R']]) { Object.assign(NEU, { ['Brustflosse_' + L]: [.43 * f, -.82, -2.24], ['Bauchflosse_' + L]: [.20 * f, -.96, -.50], ['Bartel_' + L]: [.47 * f, -.58, -3.30], ['Bartelspitze_' + L]: BARTEL[L][3], ['Kiemendeckel_' + L]: [.52 * f, -.50, -2.72] }); for (let i = 1; i < 6; i++) NEU[`Lamelle_${L}_${i}`] = [.46 * f, -.36, -2.42 + .18 * i]; }
/** Armraum → Körperraum. */
const T = p => [p[0] * .76, p[1] * .76 - .333, p[2] * .76 - .324];
NEU.Filterbogen_L = T([-.71, .54, -1.5]); NEU.Filterbogen_R = T([.70, .53, -1.2]);
const ENDE = p => [p[0] * GROSS, (p[1] - BETT) * GROSS + BETT + .02, p[2] * GROSS];
const erledigt = new Set(), R = Object.fromEntries(gelenke.map(g => [g.getName(), new Quaternion().fromArray(g.getParentNode()?.getWorldRotation() ?? [0, 0, 0, 1])])), ORT = Object.fromEntries(gelenke.map(g => [g.getName(), ENDE(NEU[g.getName()] ?? [0, BETT * (1 - 1 / GROSS), 0])])), alt = Object.fromEntries(gelenke.map(g => [g.getName(), g.getTranslation()]));
const lokal = Object.fromEntries(gelenke.map(g => { const n = g.getName(), e = ORT[g.getParentNode()?.getName()] ?? [0, 0, 0]; return [n, NEU[n] ? new Vector3(...ORT[n].map((v, k) => v - e[k])).applyQuaternion(R[n].clone().invert()).toArray() : alt[n]]; }));
for (const g of gelenke) if (!NEU[g.getName()] && Math.hypot(...g.getWorldTranslation()) > 1e-4) throw new Error('Gelenk ohne Ort: ' + g.getName());
for (const g of gelenke) g.setTranslation(lokal[g.getName()]);
for (const a of wurzel.listAnimations()) for (const c of a.listChannels()) {
  const s = c.getSampler(), o = s.getOutput(), name = c.getTargetNode().getName(); if (erledigt.has(s)) continue; erledigt.add(s);
  if (c.getTargetPath() === 'translation') s.setOutput(o.clone().setNormalized(false).setArray(Float32Array.from(o.getArray(), (v, i) => (v - alt[name][i % 3]) * MASS * GROSS + lokal[name][i % 3])));
  // In der Wehrhaltung und im Strömen hebt er den Kopf (`AUF`, Radiant); der Schwanz liegt auf dem Bett und sinkt nicht hinein.
  if (AUF[a.getName()] && name === 'Schwanz_1' && c.getTargetPath() === 'rotation') { const auf = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0).applyQuaternion(R.Schwanz_1.clone().invert()), -AUF[a.getName()]), q = new Quaternion(), f = new Float32Array(o.getCount() * 4); for (let i = 0; i < o.getCount(); i++) q.fromArray(o.getElement(i, [])).premultiply(auf).toArray(f, i * 4); s.setOutput(o.clone().setNormalized(false).setArray(f)); }
}
// Atmung wie beim Fisch: Erst öffnet das Maul und saugt, dann hebt sich der Kiemendeckel und drückt das Wasser hinaus. Ein Zug je Durchlauf; das Zeitmass setzt die Szene.
const ATEM = { Stauen: [2.4, 6], Faeulnis: [4, 9], Stroemen: [4.5, 9], Geheilt: [2, 5], Wehrhaltung: [3.6, 8.5] }, NACHLAUF = .30;
for (const a of wurzel.listAnimations()) { const zug = ATEM[a.getName()]; if (!zug) continue; const K = a.listChannels().filter(c => c.getTargetPath() === 'rotation'), dauer = Math.max(...K.map(c => c.getSampler().getInput().getArray().at(-1))), n = 24, puffer = wurzel.listBuffers()[0], zeit = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from({ length: n + 1 }, (_, i) => dauer * i / n));
  for (const [name, grad, achse, nach] of [['Kiefer', -zug[0], [1, 0, 0], 0], ['Kiemendeckel_R', zug[1], [0, 1, 0], NACHLAUF], ['Kiemendeckel_L', -zug[1], [0, 1, 0], NACHLAUF]]) {
    const c = K.find(c => c.getTargetNode().getName() === name), alt = c.getSampler().getOutput(), mittel = new Quaternion(0, 0, 0, 0), q = new Quaternion(), ax = new Vector3(...achse).applyQuaternion(R[name].clone().invert()), f = new Float32Array((n + 1) * 4);
    for (let i = 0; i < alt.getCount(); i++) { q.fromArray(alt.getElement(i, [])); const v = q.dot(new Quaternion().fromArray(alt.getElement(0, []))) < 0 ? -1 : 1; mittel.set(mittel.x + v * q.x, mittel.y + v * q.y, mittel.z + v * q.z, mittel.w + v * q.w); } mittel.normalize();
    for (let i = 0; i <= n; i++) new Quaternion().setFromAxisAngle(ax, grad / 57.296 * (.5 - .5 * Math.cos((i / n - nach) * 2 * Math.PI)) ** 1.5).multiply(mittel).toArray(f, i * 4);
    a.removeChannel(c); const s = d.createAnimationSampler().setInput(zeit).setOutput(d.createAccessor().setBuffer(puffer).setType('VEC4').setArray(f)).setInterpolation('LINEAR'); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(c.getTargetNode()).setTargetPath('rotation').setSampler(s)); } }
const J = NEU;
skin.setInverseBindMatrices(skin.getInverseBindMatrices().clone().setArray(Float32Array.from(gelenke.flatMap(g => new Matrix4().fromArray(g.getWorldMatrix()).invert().toArray()))));
const G = l => normiere(l.map(([n, w]) => [NR[n], w]));

// ---- Körper: [z, Mitte, halbe Breite, oben, unten]
const SCHNITT = [[-3.800, -0.720, 0.050, 0.070, 0.010], [-3.776, -0.698, 0.170, 0.134, 0.074], [-3.706, -0.673, 0.320, 0.202, 0.142], [-3.517, -0.647, 0.425, 0.270, 0.210], [-3.329, -0.630, 0.510, 0.320, 0.260], [-3.141, -0.614, 0.540, 0.360, 0.300], [-2.952, -0.600, 0.550, 0.393, 0.333], [-2.670, -0.590, 0.550, 0.435, 0.375], [-2.387, -0.583, 0.525, 0.485, 0.425], [-2.104, -0.571, 0.500, 0.520, 0.460], [-1.822, -0.564, 0.475, 0.541, 0.481], [-1.374, -0.555, 0.455, 0.555, 0.495], [-0.998, -0.530, 0.430, 0.525, 0.525], [-0.527, -0.537, 0.385, 0.518, 0.518], [-0.056, -0.546, 0.340, 0.490, 0.490], [0.415, -0.546, 0.295, 0.424, 0.424], [0.886, -0.551, 0.245, 0.353, 0.353], [1.357, -0.565, 0.195, 0.273, 0.273], [1.828, -0.584, 0.145, 0.203, 0.203], [2.299, -0.603, 0.095, 0.141, 0.141], [2.770, -0.612, 0.055, 0.094, 0.094], [3.029, -0.614, 0.035, 0.082, 0.082]], ENDEZ = SCHNITT.at(-1)[0];
const S = [0, 0, 0, 0];
function schnitt(z) { let i = 0; while (i < SCHNITT.length - 2 && z > SCHNITT[i + 1][0]) i++; const a = SCHNITT[Math.max(0, i - 1)], b = SCHNITT[i], c = SCHNITT[i + 1], e = SCHNITT[Math.min(SCHNITT.length - 1, i + 2)], t = klemme((z - b[0]) / (c[0] - b[0])), L = c[0] - b[0];
  for (let k = 1; k < 5; k++) { const m0 = i ? (c[k] - a[k]) / (c[0] - a[0]) * L : (c[k] - b[k]), m1 = (e[k] - b[k]) / (e[0] - b[0]) * L, t2 = t * t, t3 = t2 * t; S[k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1; } return S; }
/** Lippen im Aufriss: Bogen um die Schnauze, Winkel 0 vorn, ±85° in den Mundwinkeln. */
const lippe = (a, oben) => { const s = Math.sin(a), q = s * s; return [.50 * s, oben ? -.488 - .235 * q : -.606 - .180 * q, -3.165 - (oben ? .560 : .582) * Math.cos(a)]; };
const maulmitte = q => -.547 - .207 * q;
const LIPPEN = [true, false].map(o => Array.from({ length: 23 }, (_, i) => lippe((i - 11) / 11 * 1.45, o)));
const strecke = (p, a, b) => { const d0 = b[0] - a[0], d1 = b[1] - a[1], d2 = b[2] - a[2], t = klemme(((p[0] - a[0]) * d0 + (p[1] - a[1]) * d1 + (p[2] - a[2]) * d2) / (d0 * d0 + d1 * d1 + d2 * d2)); return [Math.hypot(p[0] - a[0] - d0 * t, p[1] - a[1] - d1 * t, p[2] - a[2] - d2 * t), t]; };
const zug = (p, P, r) => { let m = 9; for (let i = 0; i < P.length - 1; i++) { const [w, t] = strecke(p, P[i], P[i + 1]); m = Math.min(m, w - r((i + t) / (P.length - 1))); } return m; };
const AUGE = [.435, -.415, -3.24], KAMMER = { m: [.55, -.47, -1.88], r: [.20, .235, .52] };
const ANSATZ = [.30, -.11, -1.36], STUMPF = [[.39, -.60, -3.22], [.50, -.565, -3.37], [.58, -.512, -3.465]];
/** Hinterkante des Kiemendeckels über der Höhe. */
const deckelrand = y => -2.38 + .10 * ((y + .47) / .3) ** 2;
function haut(x, y, z) {
  const ax = Math.abs(x); if (z > 3.3 || z < -4.0) return 1; schnitt(klemme(z, -3.80, ENDEZ)); const [cy, rx, o, u] = S, dy = y - cy, ry = dy > 0 ? o : u, e = 2 + .45 * glatt(-1.6, -2.7, z), k = ((ax / rx) ** e + (Math.abs(dy) / ry) ** e) ** (1 / e);
  let q = (k - 1) * Math.min(rx, ry) * .92; q = Math.max(q, -3.80 - z, z - ENDEZ); const p = [ax, y, z];
  if (z < -2.9 && q < .25) {
    const lo = zug(p, LIPPEN[0], () => 0), lu = zug(p, LIPPEN[1], () => 0), s2 = klemme((ax / .50) ** 2), ecke = s2 * s2, mitte = maulmitte(s2);
    // Wülste mit einer Falte dahinter: Die Oberlippe hängt über, die Unterlippe trägt sie.
    q = vereine(q, lo - .070 + .018 * ecke, .040); q = vereine(q, lu - .066 + .018 * ecke, .040);
    q += .017 * Math.exp(-(((lo - .112) / .020) ** 2)) * glatt(-.02, .03, y - mitte) + .013 * Math.exp(-(((lu - .104) / .020) ** 2)) * glatt(.02, -.03, y - mitte);
    const plan = Math.hypot(ax / .47, Math.min(0, z + 3.165) / .66) - 1, tief = glatt(-.10, -.34, plan), spalt = Math.max(plan * .4, Math.abs(y - mitte) - (.021 + .010 * tief) * (1 - s2 * .15), z + 3.02); q = Math.max(q, -spalt);
    q += .034 * Math.exp(-(((y - mitte) / .017) ** 2)) * glatt(-2.93, -3.03, z) * glatt(-.09, -.02, q);
    // Fleischiger Kegel, aus dem die Bartel wächst
    q = vereine(q, zug(p, STUMPF, t => misch(.080, .049, t)), .055);
    q = vereine(q, Math.hypot(ax - AUGE[0], (y - AUGE[1]) * 1.1, z - AUGE[2]) - .056, .045); q = Math.max(q, -(Math.hypot(ax - AUGE[0] - .014, y - AUGE[1] - .012, z - AUGE[2] + .006) - .043));
    // Mundwinkel: eine Hautfalte hängt über den Ansatz der Unterlippe, dahinter eine Kerbe
    q = vereine(q, Math.hypot((ax - .485) * 1.1, (y + .775) * .75, (z + 3.12) * .8) - .056, .05); q += .022 * Math.exp(-(((z + 3.0 + .5 * (y + .78)) / .022) ** 2)) * glatt(.36, .46, ax) * glatt(-.96, -.88, y) * glatt(-.62, -.70, y);
    q = vereine(q, Math.hypot(ax - .17, (y + .455) * .8, z + 3.63) - .020, .022);
  }
  if (z > -2.9 && z < -1.2 && q < .3) {
    // Kiemendeckel: wulstige Hinterkante, dahinter die offene Kammer
    const f = z - deckelrand(y), seite = glatt(.26, .40, ax) * glatt(-.95, -.80, y) * glatt(-.12, -.24, y); q -= .034 * Math.exp(-(((f + .035) / .045) ** 2)) * seite; q += .030 * Math.exp(-(((f - .045) / .032) ** 2)) * seite;
    const w = Math.hypot((ax - KAMMER.m[0]) / KAMMER.r[0], (y - KAMMER.m[1]) / KAMMER.r[1], (z - KAMMER.m[2]) / KAMMER.r[2]); q = -vereine(-q, (w - 1) * .20, .03);
    q -= .030 * Math.exp(-(((w - 1.14) / .11) ** 2)) * glatt(.28, .40, ax) * glatt(-.62, -.45, y);
  }
  // Fleischiger Ansatz der Arme: Sie wachsen aus dem Rücken, statt in ihm zu stecken. Geheilt bleibt der Wulst als Narbe.
  if (z > -2.1 && z < -.6 && q < .3) q = vereine(q, (Math.hypot((ax - ANSATZ[0]) / .17, (y - ANSATZ[1]) / .12, (z - ANSATZ[2]) / .42) - 1) * .12, .11);
  // Halsfalten und Hautwülste
  if (z > -3.4 && z < -1.4) q += .0065 * Math.sin(z * 52 + 3 * rausch(ax * 5, y * 5, z * 3) + ax * 6) * glatt(-3.2, -2.8, z) * glatt(-1.7, -2.2, z) * glatt(-.38, -.75, y);
  return q + .0075 * rausch(ax * 8 + 3, y * 8, z * 6) * glatt(.02, .10, rx);
}
function achsgewicht(z) {
  const g = {}; const K = [['Kopf', -9], ['Rumpf', -1.98], ['Schwanz_1', -.55], ['Schwanz_2', J.Schwanz_2[2]], ['Schwanz_3', J.Schwanz_3[2]], ['Schwanzflosse', J.Schwanzflosse[2]]]; let rest = 1;
  for (let i = K.length - 1; i > 0; i--) { const b = i === 1 ? .34 : i === 5 ? .14 : .42, w = glatt(K[i][1] - b, K[i][1] + b, z); g[K[i][0]] = rest * w; rest *= 1 - w; } g.Kopf = rest; return g;
}
function gewicht(x, y, z) {
  const g = achsgewicht(z), s2 = klemme((x / .50) ** 2), kiefer = glatt(maulmitte(s2) + .012, maulmitte(s2) - .012, y) * glatt(-2.75, -3.15, z), deckel = glatt(.28, .45, Math.abs(x)) * glatt(-2.85, -2.55, z) * glatt(-2.26, -2.33, z - .10 * ((y + .47) / .3) ** 2) * .6;
  for (const n of Object.keys(g)) g[n] *= (1 - kiefer) * (1 - deckel); g.Kiefer = kiefer * (1 - deckel); g[x < 0 ? 'Kiemendeckel_L' : 'Kiemendeckel_R'] = deckel; return G(Object.entries(g));
}
const t0 = Date.now(), flaeche = oberflaeche(haut, [-.74, -1.13, -3.92], [1.48, 1.22, 7.1], .0225), koerper = verringere(flaeche, haut, (x, y, z) => [glatt(-.45, -.75, y), rausch(x * 3, y * 3, z * 3) > 0 ? .6 : .4, 0], gewicht, 19000);
console.log(`Körper: ${koerper.idx.length / 3} Dreiecke, ${Date.now() - t0} ms`);

// ---- Haut: oliv und braun marmoriert, Bauch hell mit Sprenkeln, Narben, Lippen
/** Eigenfarben ohne Glanzlicht (linear). Den Glanz der Nässe gibt im Spiel der gespiegelte Himmel (`Flussvater.tsx`), nicht die Farbe. */
const TON = { tief: [.022, .022, .015], mitte: [.078, .071, .041], strich: [.275, .240, .145], bauch: [.37, .322, .240], fleck: [.052, .048, .031], roh: [.215, .100, .072] };
const NARBEN = [[.42, -.22, -.35, .30, .05], [-.40, -.20, -.25, .30, .05], [-.38, -.52, .02, .16, .05], [.32, -.45, .7, .22, .04], [-.50, -.42, -2.75, .16, .03]];
function hautstoff(ort, n) {
  // Muster und Falten in 1,55-facher Dichte: gerechnet ab der Bettlinie, damit Kopf und Schwanz zusammenpassen.
  const [xk, yk, zk] = ort, ax = Math.abs(xk), [x, y, z] = ort.map(v => v * 1.55);
  schnitt(klemme(zk, -3.8, ENDEZ)); const hoch = (yk - S[0]) / (yk > S[0] ? S[2] : S[3]), gross = rau3(x * 1.7, y * 2.2, z * 1.3), mittel = rau3(x * 5.2, y * 5.2, z * 3.6 + 9), klein = rau3(x * 15, y * 15, z * 11), korn = rau3(x * 62, y * 62, z * 62), pore = rau3(x * 150, y * 150, z * 150);
  // Zeichnung nach Studie 02: lange Schlieren laufen am Rumpf schräg nach vorn unten, am Kopf nach hinten; am Rücken dicht und dunkel, zur Flanke hin hell aufgerissen, der Bauch rahmweiss mit dunkler Marmorierung.
  const um = Math.atan2(ax, yk - S[0]) * (S[1] + S[2]) / 2, lauf = zk * 1.1 - um * .46, querzu = um + .42 * zk, seite = xk * 1.7, wirr = .10 * mittel + .05 * klein, strich = .62 * rau3(lauf * 1.9, (querzu + wirr) * 8.5, seite) + .38 * rau3(lauf * 4.6, (querzu + wirr) * 21, seite + 7), fein = rau3(lauf * 9, (querzu + wirr) * 46, seite + 3);
  const mar = klemme(.5 + .30 * gross + .34 * strich + .22 * mittel + .12 * klein), riss = glatt(.56, .84, .5 + .55 * strich + .16 * fein + .14 * klein + .20 * gross) * misch(1, .48, glatt(.05, .80, hoch)), bauch = glatt(.02, -.52, hoch + .22 * mittel + .20 * strich + .08 * klein), feiner = rau3(x * 27 + 2.2 * mittel, y * 27, z * 19 + 4), ader = 1 - 3.2 * Math.abs(rau3(x * 7 + 1.1 * klein, y * 8, z * 4.4 + 2)),
    // Marmor aus feinen Sprenkeln und Adern, keine grossen Tupfen
    sprenkel = glatt(-.10, .38, .44 * klein + .40 * feiner + .16 * mittel + .20 * klemme(ader, -1, 1) + .40 * glatt(-.95, -.10, hoch) - .20);
  let f = mischF(TON.tief, TON.mitte, glatt(.24, .66, mar)); f = mischF(f, TON.strich, klemme(riss * (.80 + .4 * fein))); f = mischF(f, [.105, .085, .050], .4 * glatt(.45, .85, .5 + .5 * rau3(x * 2.6 + 7, y * 2.6, z * 2.1)) * (1 - riss));
  f = mischF(f, mischF(mischF(TON.bauch, [.32, .250, .180], klemme(.45 + mittel)), TON.fleck, sprenkel * .84), bauch); f = f.map(v => v * (1 + .20 * korn));
  let h = .0020 * korn + .0008 * pore + .0065 * klein, film = glatt(-.25, .35, gross + .4 * mittel), r = klemme(misch(.30, .115, film) + .06 * korn + .05 * bauch, .09, .5);
  const falte = Math.abs(rau3(x * 4 + 2 * mittel, y * 9, z * 7)), kopfnah = glatt(-1.5, -2.4, zk); const falz = glatt(.22, 0, falte) * glatt(-.1, .5, gross + mittel) * (.25 + .75 * kopfnah); h -= .0038 * falz; f = f.map(v => v * (1 - .30 * falz));
  for (const [nx, ny, nz, l, b] of NARBEN) { const q = Math.hypot((zk - nz) / l, (yk - ny + .07 * rau3(z * 9, nx, 3)) / b, Math.sign(nx) * xk > .05 ? 0 : 9), m = glatt(1.05, .15, q + .55 * klein + .25 * korn); if (m > 0) { f = mischF(f, TON.roh, m * .8); h -= .006 * m; r = misch(r, .2, m); } }
  const s2 = klemme((xk / .50) ** 2), a = [Math.abs(xk), yk, zk], vorn = zk < -3.0, lo = vorn ? zugfern(a, LIPPEN[0]) : 1, lu = vorn ? zugfern(a, LIPPEN[1]) : 1, lip = Math.min(lo, lu), l = glatt(.118, .076, lip);
  if (l > 0) {
    // Oberlippe so dunkel wie der Rücken, mit rahmgelben Spritzern; Unterlippe oben dunkel, nach unten hell gemasert
    const oben = glatt(-.012, .012, yk - maulmitte(s2)), quert = Math.abs(rau3(x * 34, 2, z * 34)), unterkante = -.606 - .180 * s2, dunkel = glatt(-.62, .50, (yk - unterkante) / .062 + .9 * klein + .5 * feiner);
    const fo = mischF(mischF(TON.tief, TON.mitte, klemme(.5 + mittel + .4 * klein)), [.265, .215, .125], .80 * glatt(.16, .46, .62 * klein + .48 * feiner + .2 * mittel)), fu = mischF(mischF(TON.bauch, [.29, .222, .158], klemme(.5 + feiner)), [.046, .040, .027], klemme(dunkel * .82 + .5 * glatt(.10, .42, .5 * klein + .5 * feiner)));
    f = mischF(f, mischF(fu, fo, oben), l * .92); h -= .0035 * glatt(.14, 0, quert) * l; r = misch(r, .20, l * .6);
  }
  const falz2 = Math.exp(-(((lo - .112) / .016) ** 2)) * glatt(-.02, .03, yk - maulmitte(s2)) + Math.exp(-(((lu - .104) / .016) ** 2)) * glatt(.02, -.03, yk - maulmitte(s2)); if (vorn) f = f.map(v => v * (1 - .55 * falz2));
  if (vorn) { const linie = Math.exp(-(((yk - maulmitte(s2)) / .013) ** 2)) * glatt(-3.0, -3.06, zk); f = mischF(f, [.022, .015, .011], linie * .85); }
  // Mundhöhle: am Rand der Lippe feucht graurosa, dahinter dunkel
  if (vorn && zk > -3.74) { const plan = Math.hypot(xk / .47, Math.min(0, zk + 3.165) / .60) - 1, in2 = glatt(.02, -.08, plan) * glatt(.075, .045, Math.abs(yk - maulmitte(s2))); if (in2 > 0) { f = mischF(f, mischF([.105, .062, .052], [.012, .007, .006], glatt(-.06, -.30, plan)), in2); r = misch(r, .2, in2); } }
  const w = Math.hypot((a[0] - KAMMER.m[0]) / KAMMER.r[0], (yk - KAMMER.m[1]) / KAMMER.r[1], (zk - KAMMER.m[2]) / KAMMER.r[2]), k = glatt(1.12, .97, w); if (k > 0) f = mischF(f, [.010, .006, .005], k * .95); const saum = Math.exp(-(((w - 1.14) / .09) ** 2)) * glatt(-.70, -.50, yk); f = mischF(f, TON.roh, saum * .6 * klemme(.6 + klein));
  // Gedehnte, wunde Haut am Ansatz der Arme
  const an = Math.hypot((ax - ANSATZ[0]) / .24, (yk - ANSATZ[1] - .02) / .22, (zk - ANSATZ[2]) / .52), wund = glatt(1.05, .55, an + .35 * klein + .22 * mittel); if (wund > 0) { f = mischF(f, mischF(TON.roh, [.36, .235, .175], klemme(.5 + .9 * fein)), wund * .75); h += .004 * fein * wund; r = misch(r, .22, wund); }
  return { f: f.map(v => klemme(v)), r, h };
}
const zugfern = (p, P) => { let m = 9; for (let i = 0; i < P.length - 1; i++) m = Math.min(m, strecke(p, P[i], P[i + 1])[0]); return m; };
const flosse = (u, v) => { const n = 22, s = Math.abs((u * n) % 1 - .5) * 2, strahl = glatt(.55, .95, s), fl = rauP(u * 16, v * 5, 16, 97), k = rauP(u * 64, v * 14, 64, 97, 3); return { f: mischF(mischF([.070, .059, .042], [.255, .205, .135], strahl), [.030, .026, .021], glatt(.1, .6, fl) * .75).map(q => q * (1 + .25 * k)), r: .34 + .1 * k, h: 3.2 * strahl + .8 * k }; };
/** Barteln schlammbraun mit kurzen, ausgefransten dunklen Binden, drei bis acht Zentimeter lang (Studie 02), feine Querfalten. */
const bartel = (u, v) => { const a = rauP(u * 27, v * 2, 27, 2, 5), b = rauP(u * 74, v * 5, 74, 5, 15), k = rauP(u * 90, v * 8, 90, 8, 1), ring = Math.abs(rauP(u * 64, .5, 64, 3, 8)), dunkel = glatt(-.24, .17, a + .62 * b + .26 * k); return { f: mischF(mischF([.33, .288, .228], [.205, .156, .112], klemme(.5 + 1.2 * b)), mischF([.044, .040, .036], [.098, .064, .046], klemme(.5 + 1.2 * a)), dunkel * .88).map(q => q * (1 + .14 * k)), r: .26, h: 1.0 * k - .5 * glatt(.08, 0, ring) }; };
const at = abwickeln(koerper, KARTE, { teil: p => (p[2] < -2.6 ? [1, 1.5] : p[2] < -1 ? [2, 1.1] : p[2] > 1.6 ? [3, .75] : [0, .9]) }), eins = mitStreifen(backe(at, hautstoff), KARTE / 8, flosse), zwei = mitStreifen(eins.felder, KARTE / 32, bartel);
const N = at.netz, vb = v => zwei.v(eins.v(v)), FL = eins.streifen.map(zwei.v), BA = zwei.streifen; N.uv = N.uv.map((x, i) => (i % 2 ? vb(x) : x));
{ // Verschattung je Ecke: Kammer, Maul, Unterseite
  N.col = Array.from({ length: N.pos.length / 3 }, (_, i) => { const p = N.pos.slice(i * 3, i * 3 + 3), n = N.nor.slice(i * 3, i * 3 + 3); let ao = 1; for (const r of [.03, .08, .17]) ao -= .24 * klemme((r - haut(...p.map((v, k) => v + n[k] * r))) / r); const v = klemme(ao, .22, 1); return [v, v, v]; }).flat(); }
/** Flosse als Fächer aus Strahlen: `wurzel(s)` und `spitze(s)` geben Orte, `s` läuft 0…1 über die Breite. */
function faecher(wurzelort, spitze, g, saatF, { U = 22, V = 5, fransen = .10, u0 = 0, u1 = 1 } = {}) {
  const ab = N.pos.length / 3, P = []; for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) { const s = u / U, t = v / V, a = wurzelort(s), b = spitze(s), f = 1 - (v === V ? fransen * (.5 + .5 * rau3(s * 17, saatF, 1)) : 0), w = .016 * Math.sin(s * 9 + saatF) * t; P.push([0, 1, 2].map(k => misch(a[k], b[k], t * f) + (k === 1 ? w : 0))); }
  P.forEach((p, i) => { const u = i % (U + 1), v = (i - u) / (U + 1), a = P[v * (U + 1) + Math.min(U, u + 1)], b = P[v * (U + 1) + Math.max(0, u - 1)], c = P[Math.min(V, v + 1) * (U + 1) + u], e = P[Math.max(0, v - 1) * (U + 1) + u], hell = misch(.7, 1.05, v / V); eckeUV(N, p, einheit(quer(a.map((x, k) => x - b[k]), c.map((x, k) => x - e[k]))), [hell, hell, hell], g(p, v / V), [misch(u0, u1, u / U), misch(...FL, v / V)]); if (u < U && v < V) { const o = ab + i; N.idx.push(o, o + 1, o + U + 1, o + 1, o + U + 2, o + U + 1); } });
}
for (const [f, L] of [[-1, 'L'], [1, 'R']]) {
  const b = J['Brustflosse_' + L], c = J['Bauchflosse_' + L];
  faecher(s => [b[0] - .06 * f, b[1] - .02 + .02 * s, b[2] - .06 + .20 * s], s => { const w = misch(.55, 1.55, s), l = .74 - .16 * s; return [b[0] + f * Math.cos(w) * l * .9, b[1] - .20 + .06 * s, b[2] + Math.sin(w) * l]; }, (p, t) => G([['Brustflosse_' + L, glatt(-.05, .25, t)], ['Rumpf', 1 - glatt(-.05, .25, t)]]), f * 2 + 5);
  faecher(s => [c[0] - .06 * f, c[1] + .02, c[2] - .05 + .14 * s], s => { const w = misch(.6, 1.6, s), l = .46 - .10 * s; return [c[0] + f * Math.cos(w) * l * .7, c[1] - .10, c[2] + Math.sin(w) * l]; }, (p, t) => G([['Bauchflosse_' + L, glatt(-.05, .3, t)], ['Rumpf', 1 - glatt(-.05, .3, t)]]), f * 3 + 1, { U: 14, u1: .6 });
}
const boden = z => { schnitt(z); return S[0] - S[3] * .96; }, axe = p => G(Object.entries(achsgewicht(p[2])));
faecher(s => { const z = misch(.02, 2.94, s); return [0, boden(z) + .03, z]; }, s => { const z = misch(.02, 2.94, s); return [.02 * Math.sin(s * 23), Math.max(-1.08, boden(z) - .165 * Math.sin(Math.PI * klemme(s * .85 + .1)) ** .6), z + .11]; }, axe, 3, { U: 54, V: 3, u1: 3 });
faecher(s => [0, misch(-.535, -.70, s), 2.97], s => { const w = misch(1.15, -1.15, s); return [.02 * Math.sin(s * 8), -.61 + .27 * Math.sin(w), 3.10 + .43 * Math.cos(w * .75)]; }, p => G([['Schwanzflosse', glatt(2.88, 3.05, p[2])], ['Schwanz_3', 1 - glatt(2.88, 3.05, p[2])]]), 8, { U: 26 });
faecher(s => [0, -.05, misch(-1.36, -1.10, s)], s => [.012, misch(.155, .10, s), misch(-1.20, -.98, s)], (p, t) => G([['Rueckenflosse', t], ['Rumpf', 1 - t]]), 4, { U: 10, u1: .45 });
for (const [f, L] of [[-1, 'L'], [1, 'R']]) {
  const bahn = BARTEL[L];
  const g = s => G([['Kopf', glatt(.10, 0, s)], ['Bartel_' + L, glatt(0, .10, s) * glatt(.52, .28, s)], ['Bartelspitze_' + L, glatt(.28, .52, s)]]), K = kurve(bahn, 46); seil(N, K, s => .050 * (1 - s) ** .8 + .006, (s) => g(typeof s === 'number' ? s : 0), { seiten: 9, streifen: BA, meter: 2.2, beule: .06, saat: f, farbe: s => { const q = glatt(.05, .42, s), v = misch(.38, 1, q); return [v, v * misch(.90, 1, q), v * misch(.80, 1, q)]; } });
}
/** Kinnfläche von vorn gesucht: Die Kinnbarteln wachsen aus ihr heraus, dick am Ansatz. */
const kinn = (x, y) => { let z = -3.95; while (z < -2.9 && haut(x, y, z) > 0) z += .006; return z; };
for (const [i, [x, l, s]] of [[-.32, .30, -.12], [-.18, .34, -.05], [-.05, .28, -.04], [.15, .35, .05], [.29, .31, .12]].entries()) { const y = -.765 - .10 * (x / .5) ** 2, z = kinn(x, y); const auf = ([px, py, pz]) => [px, Math.max(-1.03, py), pz + Math.max(0, -1.03 - py) * 1.4]; seil(N, kurve([[x * .95, y + .035, z + .075], [x, y, z + .012], [x + s * .22, y - l * .22, z - .055], [x + s * .5, y - l * .55, z - .045], [x + s * .85, y - l * .85, z + .02], [x + s * 1.1, y - l, z + .09]].map(auf), 12), t => .026 * (1 - t) ** .85 + .003 + .026 * glatt(.26, .04, t), () => G([['Kiefer', 1]]), { seiten: 7, streifen: BA, meter: 3.1, beule: .05, saat: i + 9, farbe: t => { const v = misch(.50, .82, glatt(.10, .50, t)); return [v, v * .97, v * .92]; } }); }
{ // Lamellen der Kiemenkammer
  for (const [f, L] of [[-1, 'L'], [1, 'R']]) for (let i = 0; i < 9; i++) { const q = i / 8, z = misch(-2.27, -1.50, q), n = 1 + Math.min(4, Math.floor(q * 5)), h = .20 * Math.sqrt(Math.max(.1, 1 - ((z - KAMMER.m[2]) / .50) ** 2)), y = KAMMER.m[1]; band(N, kurve([[f * .39, y + h, z - .04], [f * .475, y + h * .45, z + .02], [f * .485, y - h * .35, z + .04], [f * .41, y - h, z + .01]], 8), t => .070 * Math.sin(Math.PI * klemme(t * .8 + .1)) + .012, () => [f * .55, 0, -.8], () => G([[`Lamelle_${L}_${n}`, .7], ['Rumpf', .3]]), FL, { farbe: [.95, .52, .27], meter: .9, versatz: i * .13 }); }
}
const hautbild = await bilder(zwei.felder, { farbeQ: 72, normalQ: 46, normalB: 1024, rauB: 512, rauQ: 46 }); console.log(`Haut: ${N.idx.length / 3} Dreiecke, Karten ${Object.values(hautbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB, ${Date.now() - t0} ms`);

// ---- Augen
const augen = netz(); for (const f of [-1, 1]) kugel(augen, [(AUGE[0] + .012) * f, AUGE[1] + .011, AUGE[2] - .005], [.043, .043, .043], n => { const w = Math.hypot(n[1] - .28, n[2] + .30), aus = n[0] * f; return aus < .2 ? [.05, .04, .03] : w < .30 ? [.003, .003, .003] : w < .62 ? [.23, .135, .035] : [.035, .028, .02]; }, G([['Kopf', 1]]), 18, 12);

// ---- Arme: Kern als Abstandsfunktion, darauf Wurzelstränge, Rippen, Stahl
const ARM = [ // rechts gross mit Stahl, links kleiner: Mittellinie am Zielbild, Halbmesser
  { L: 'Filterbogen_R', f: 1, P: [[.50, .28, -1.25], [.92, .66, -1.22], [1.50, .86, -1.20], [1.92, 1.22, -1.24], [1.92, 1.68, -1.38], [1.52, 2.06, -1.56], [.92, 2.27, -1.74], [.30, 2.30, -1.90], [-.06, 2.20, -2.02], [-.24, 2.00, -2.08]], R: [.42, .43, .45, .43, .39, .33, .26, .19, .11, .02] },
  { L: 'Filterbogen_L', f: -1, P: [[-.50, .26, -1.50], [-.82, .60, -1.48], [-1.24, .76, -1.46], [-1.57, .98, -1.50], [-1.55, 1.26, -1.62], [-1.26, 1.44, -1.76], [-.84, 1.48, -1.90], [-.46, 1.37, -2.00], [-.29, 1.16, -2.06]], R: [.40, .40, .40, .38, .34, .28, .20, .12, .02] },
].map(a => { const n = 26, K = kurve(a.P, n), radius = s => { const q = s * (a.R.length - 1), i = Math.min(a.R.length - 2, Math.floor(q)); return misch(a.R[i], a.R[i + 1], glatt(0, 1, q - i)); }; let u = [0, 0, 1]; const T = K.map((_, i) => einheit(K[Math.min(n, i + 1)].map((v, k) => v - K[Math.max(0, i - 1)][k]))), U = T.map(t => (u = anliegend(u, t))), W = T.map((t, i) => quer(t, U[i])); return { ...a, n, K, T, U, W, radius }; }).map((a, nr) => ({ ...a, M: nr ? [-.85, 1.02, -1.45] : [.98, 1.45, -1.45] }));
/** Nächste Stelle auf einem Arm: Abstand zur Mittellinie, Lauf 0…1, Winkel um die Achse (0 = +z). */
function amArm(a, p) { let m = 9, s = 0, i0 = 0; for (let i = 0; i < a.n; i++) { const [w, t] = strecke(p, a.K[i], a.K[i + 1]); if (w < m) { m = w; s = (i + t) / a.n; i0 = i; } } const o = p.map((v, k) => v - misch(a.K[i0][k], a.K[i0 + 1][k], s * a.n - i0)), w = Math.atan2(o[0] * a.W[i0][0] + o[1] * a.W[i0][1] + o[2] * a.W[i0][2], o[0] * a.U[i0][0] + o[1] * a.U[i0][1] + o[2] * a.U[i0][2]); const zu = a.M.map((v, k) => v - (p[k] - o[k])); return [m, s, w, i0, (o[0] * zu[0] + o[1] * zu[1] + o[2] * zu[2]) / (Math.hypot(...o) * Math.hypot(...zu) || 1)]; }
const straenge = (w, s) => { const a = Math.abs(Math.sin(w * 2.5 + s * 7 + .8 * rausch(s * 9, w, 1))), b = Math.abs(Math.sin(w * 4 - s * 10 + 1.2 * rausch(s * 7, w, 5))); return Math.max(a ** .7, .85 * b ** .8); };
/** Der Bogen ist zur Mitte hin ausgehöhlt wie eine Welle: aussen Schale, innen eine dunkle Rinne, aus der die Reusenrippen hängen. */
const rinne = (innen, s) => glatt(.30, .86, innen) * glatt(.18, .34, s) * glatt(.99, .88, s);
const armform = (x, y, z) => { const a = ARM[x > .0 || (y > 1.85) ? 0 : 1], [m, s, w, , innen] = amArm(a, [x, y, z]), r = a.radius(s) * (1 - .46 * rinne(innen, s)); if (m - r > .2) return m - r; return m - r * (.74 + .30 * straenge(w, s)) - .03 * rausch(x * 9, y * 9, z * 9) * glatt(1, .85, s); };
const armgewicht = (x, y, z) => { const a = ARM[x > 0 || y > 1.85 ? 0 : 1], [, s] = amArm(a, [x, y, z]), w = glatt(.03, .22, s); return G([[a.L, w], ['Rumpf', 1 - w]]); };
const arme = verringere(oberflaeche(armform, [-2.15, -.22, -2.45], [4.75, 3.02, 1.85], .029), armform, () => [0, 0, 0], armgewicht, 12000);
const RINDE = [[.021, .0172, .0125], [.150, .121, .090], [.43, .362, .275]];
function armstoff(p, n) {
  const a = ARM[p[0] > 0 || p[1] > 1.85 ? 0 : 1], [, s, w, i, innen] = amArm(a, p), st = anliegend(a.T[i], n), k = straenge(w, s), f1 = faserzug(p, st, 26, .035, 7, 2), f2 = faserzug(p, st, 70, .016, 7, 6), fl = rau3(p[0] * 4, p[1] * 4, p[2] * 4), l = klemme(.10 + .62 * k ** 2 + .30 * f1 + .18 * f2);
  let f = mischF(mischF(RINDE[0], RINDE[1], klemme(l * 1.7)), RINDE[2], klemme((l - .56) * 1.7) * klemme(.55 + fl)); f = mischF(f, [.255, .128, .094], .5 * glatt(.15, .6, rau3(p[0] * 3 + 5, p[1] * 3, p[2] * 3)) * k); f = mischF(f, [.060, .064, .023], .75 * glatt(.15, .8, n[1]) * glatt(-.2, .35, fl));
  f = f.map(v => v * (1 - .72 * rinne(innen, s)));
  return { f: f.map(v => klemme(v)), r: klemme(.30 + .20 * (1 - l) + .08 * f2, .2, .6), h: .020 * l + .004 * f2 };
}
const ba = abwickeln(arme, 1024, { teil: () => [0, 1] });
// Streifen: Fasern (Wurzeln), Elfenbein, Rost, Haut der Rückwand
const elfenbein = (u, v) => { const a = rauP(u * 7, v * 3, 7, 3, 2), l = rauP(u * 5, v * 26, 5, 26, 4), k = rauP(u * 60, v * 9, 60, 9, 7); return { f: mischF(mischF([.60, .50, .335], [.40, .285, .155], klemme(.35 + .7 * a)), [.095, .060, .036], glatt(.40, .78, Math.abs(l)) * .75).map(q => q * (1 + .12 * k)), r: .36, h: 1.6 * l + .7 * k }; };
const rost = (u, v) => { const a = rauP(u * 12, v * 4, 12, 4, 3), b = rauP(u * 46, v * 14, 46, 14, 6), k = rauP(u * 150, v * 46, 150, 46, 9), kante = glatt(.42, .5, Math.abs(v - .5)); return { f: mischF(mischF([.046, .029, .023], [.160, .064, .033], klemme(.42 + .7 * a + .4 * b)), [.36, .155, .068], glatt(.35, .9, b) * .55).map(q => q * (1 + .3 * k)).map(q => q * (1 - .3 * kante)), r: klemme(.62 + .2 * a, .4, .9), h: 2.2 * b + 1.2 * k }; };
const wand = (u, v) => { const a = rauP(u * 40, v * 3, 40, 3, 1), b = rauP(u * 90, v * 7, 90, 7, 4), c = rauP(u * 9, v * 4, 9, 4, 8), l = klemme(.42 + .6 * a + .3 * b); return { f: mischF(mischF([.008, .0045, .0035], [.060, .026, .019], l), [.20, .115, .075], glatt(.62, 1, l + .3 * c) * .8), r: .34, h: 4 * l }; };
const b1 = mitFasern(backe(ba, armstoff), 112, { tief: RINDE[0], mitte: RINDE[1], hell: RINDE[2] }), b2 = mitStreifen(b1.felder, 64, elfenbein), b3 = mitStreifen(b2.felder, 96, rost), b4 = mitStreifen(b3.felder, 128, wand);
const befall = ba.netz, v3 = v => b4.v(v), v2 = v => v3(b3.v(v)), v1 = v => v2(b2.v(v)), FASER = b1.streifen.map(v1), BEIN = b2.streifen.map(v2), ROST = b3.streifen.map(v3), WAND = b4.streifen; befall.uv = befall.uv.map((x, i) => (i % 2 ? v1(b1.v(x)) : x));
befall.col = Array.from({ length: befall.pos.length / 3 }, (_, i) => { const p = befall.pos.slice(i * 3, i * 3 + 3), n = befall.nor.slice(i * 3, i * 3 + 3); let ao = 1; for (const r of [.04, .11]) ao -= .34 * klemme((r - armform(...p.map((v, k) => v + n[k] * r))) / r); const v = klemme(ao, .3, 1); return [v, v, v]; }).flat();
const armort = (a, s, w, h) => { const q = klemme(s) * a.n, i = Math.min(a.n - 1, Math.floor(q)), t = q - i, r = a.radius(s) * h; return [0, 1, 2].map(k => misch(a.K[i][k], a.K[i + 1][k], t) + (a.U[i][k] * Math.cos(w) + a.W[i][k] * Math.sin(w)) * r); };
/** Winkel um die Achse, dessen Richtung `r` am nächsten liegt. */
const winkel = (a, s, r) => { const i = Math.min(a.n - 1, Math.floor(klemme(s) * a.n)); return Math.atan2(r[0] * a.W[i][0] + r[1] * a.W[i][1] + r[2] * a.W[i][2], r[0] * a.U[i][0] + r[1] * a.U[i][1] + r[2] * a.U[i][2]); };
/** Rückenhöhe im Armraum. */
const ruecken = (x, z) => { schnitt(z * .76 - .324); return (S[0] + S[2] * Math.sqrt(Math.max(.02, 1 - Math.min(.98, Math.abs(x) * .76 / S[1]) ** 2)) + .333) / .76; }, WASSER = -.10;
const ton = (a, b) => { const v = zwischen(a, b); return () => [v, v * .98, v * .95]; };
for (const [nr, a] of ARM.entries()) {
  const g = s => { const w = glatt(.03, .22, s); return G([[a.L, w], ['Rumpf', 1 - w]]); };
  // Stränge längs um den Arm
  for (let i = 0; i < 17; i++) { const s0 = zwischen(0, .35), s1 = zwischen(.6, .97), w0 = i / 17 * 6.283, dreh = zwischen(-2.4, 2.4), h = zwischen(.95, 1.12), dick = zwischen(.022, .050), K = Array.from({ length: 19 }, (_, k) => armort(a, misch(s0, s1, k / 18), w0 + dreh * k / 18 + .25 * Math.sin(k * 1.1 + i), h * (1 + .06 * Math.sin(k * 1.7 + i)))); seil(befall, K, t => dick * (.35 + .65 * Math.sin(Math.PI * klemme(t * .9 + .08))), t => g(misch(s0, s1, typeof t === 'number' ? t : .5)), { seiten: 5, streifen: FASER, meter: .55, farbe: ton(.55, 1.15), beule: .2, saat: i + nr * 40 }); }
  // Ansatzwurzeln, die über den Rücken greifen
  for (let i = 0; i < 11; i++) { const w = i / 11 * 6.283, A = armort(a, .24, w, 1.0), B = armort(a, .10, w + .2, 1.08), z = -1.4 + zwischen(-.75, .85), x = a.f * zwischen(.16, .58), y = ruecken(x, z), dick = zwischen(.028, .055); seil(befall, kurve([A, B, [misch(B[0], x, .6), misch(B[1], y, .7) + .06, misch(B[2], z, .5)], [x, y + .01, z], [x * .96, y - .07, z + Math.sign(z + 1.4) * .22]], 12), t => dick * (1.1 - .85 * t), t => { const q = typeof t === 'number' ? t : .5; return G([[a.L, .5 * glatt(.3, 0, q)], ['Rumpf', 1 - .5 * glatt(.3, 0, q)]]); }, { seiten: 5, streifen: FASER, meter: .5, farbe: ton(.6, 1.2), beule: .2, saat: i + nr * 50 + 7 }); }
  // Reusenrippen in zwei Reihen an den Kanten der Rinne: Sie hängen aus dem Dach des Bogens, die Spitzen zeigen zur Mitte.
  const zuMitte = s => einheit(a.M.map((v, k) => v - armort(a, s, 0, 0)[k])), bein = { seiten: 6, streifen: BEIN, meter: 1.1, farbe: t => { const v = misch(.42, 1.0, glatt(0, .30, typeof t === 'number' ? t : .5)); return [v, v, v]; }, beule: .05 };
  const zahl = nr ? 8 : 10; for (const e of [-1, 1]) for (let i = 0; i < zahl; i++) { const q = (i + (e > 0 ? .5 : 0)) / (zahl - .5), s = misch(.47, .90, q), A = armort(a, s, winkel(a, s, zuMitte(s)) + e * .85, .84), lang = misch(.78, .36, q) * (nr ? .80 : 1) * zwischen(.88, 1.10), nach = einheit([a.M[0] - A[0], 0, .25 * (a.M[2] - A[2])]), dick = misch(.052, .034, q) * zwischen(.9, 1.1); seil(befall, kurve([A, [A[0] + nach[0] * lang * .06, A[1] - lang * .32, A[2] + nach[2] * lang * .06], [A[0] + nach[0] * lang * .18, A[1] - lang * .66, A[2] + nach[2] * lang * .18], [A[0] + nach[0] * lang * .42, A[1] - lang * .96, A[2] + nach[2] * lang * .40]], 10), t => dick * (1 - t) ** .55 + .004, () => g(s), { ...bein, saat: i + nr * 30 + e * 3 }); }
  // Hauer am Schaft: Bögen, die der Innenwand folgen und unten zur Mitte ausschwingen
  for (let i = 0; i < 5; i++) { const zo = misch(-.34, .30, i / 4) * (nr ? .85 : 1), s1 = .56 - .015 * i, s0 = .17 + .022 * i, P = Array.from({ length: 6 }, (_, k) => { const s = misch(s1, s0, k / 5), z = zuMitte(s), A = armort(a, s, 0, 0), w = a.radius(s) * .62 + .02 + .16 * glatt(.55, 1, k / 5); return [A[0] + z[0] * w, A[1] + z[1] * w, A[2] + z[2] * w + zo]; }), E = P[5]; P.push([E[0] + (a.M[0] - E[0]) * .42, E[1] - .05, E[2] - .05]); seil(befall, kurve(P, 16), t => .078 * (nr ? .82 : 1) * (.55 + .45 * glatt(0, .35, t)) * (1 - glatt(.55, 1.02, t)) ** .7 + .004, t => g(misch(s1, s0, typeof t === 'number' ? t : .5)), { ...bein, seiten: 8, saat: i + nr * 30 + 71 }); }
  // Hängendes Wurzelwerk: Büschel, deren Stränge versetzt ansetzen, sich queren und in wenigen Spitzen zusammenlaufen
  for (let b = 0; b < 15; b++) {
    const sm = zwischen(.12, .92), aussen = b % 3, wm = winkel(a, sm, aussen ? [a.f, -.45, zwischen(-.8, .8)] : [0, -1, zwischen(-.6, .6)]), M0 = armort(a, sm, wm, .9), frei = M0[1] - WASSER, lang = Math.min(frei, zwischen(.16, .60) * (sm < .5 ? 1.7 : 1)), sp = [M0[0] + a.f * zwischen(-.12, .10), M0[1] - lang, M0[2] + zwischen(-.16, .16)]; if (lang < .1) continue;
    for (let i = 0; i < 5; i++) { const s = klemme(sm + zwischen(-.07, .07), .08, .96), A = armort(a, s, wm + zwischen(-.45, .45), .93), l = zwischen(.45, 1.08), E = [0, 1, 2].map(k => misch(A[k], sp[k], k === 1 ? l : l * .75)), w = zwischen(.03, .11), ph = wuerfel() * 6.3, B = i ? zwischen(.012, .032) : zwischen(.034, .060);
      band(befall, kurve([0, .22, .46, .72, 1].map(t => [misch(A[0], E[0], t) + w * Math.sin(ph + t * 5.2) * t * (1.2 - t) * 2, misch(A[1], E[1], t), misch(A[2], E[2], t) + w * Math.cos(ph * 1.7 + t * 4.4) * t * (1.2 - t) * 2]), 8), t => B * (1.15 - t) + .003, () => [a.f * Math.cos(ph) * .8, .1, Math.sin(ph) - .3], () => g(s), [misch(...FASER, (i % 4) / 4), misch(...FASER, (i % 4 + 1) / 4)], { farbe: ton(.45, 1.15)(), meter: .5, versatz: wuerfel() }); }
  }
  // Taue vom Ellbogen ins Wasser: verschieden dick, sie schlagen Bögen und berühren sich
  for (let i = 0; i < 7; i++) { const s = zwischen(.20, .5), A = armort(a, s, winkel(a, s, [a.f, -.6, zwischen(-.8, .8)]), .85), x = A[0] + a.f * zwischen(-.38, .06), z = A[2] + zwischen(-.45, .45), dick = zwischen(.014, .046), aus = zwischen(.04, .22); seil(befall, kurve([A, [A[0] + a.f * aus, misch(A[1], WASSER, .28), misch(A[2], z, .2) + zwischen(-.06, .06)], [misch(A[0], x, .55) + a.f * aus * .6, misch(A[1], WASSER, .62), misch(A[2], z, .7) + zwischen(-.08, .08)], [x, WASSER - .14, z]], 13), t => dick * (1.15 - .65 * t), t => { const q = glatt(1, .2, typeof t === 'number' ? t : .5); return G([[a.L, q], ['Rumpf', 1 - q]]); }, { seiten: 5, streifen: FASER, meter: .5, farbe: ton(.45, 1.05), beule: .25, saat: i + nr * 60 + 11 }); }
  // Fruchtkörper des Befalls: Stecknadeln in kleinen Gruppen am Dach des Bogens, die Köpfe in der Signalfarbe. Nur Punkte, nie Flächen; `welswasser.ts` lässt sie leuchten.
  for (let b = 0; b < (nr ? 5 : 7); b++) { const sm = misch(.40, .90, (b + zwischen(.2, .8)) / (nr ? 5 : 7)), wm = winkel(a, sm, a.M.map((v, k) => v - armort(a, sm, 0, 0)[k])) + zwischen(-1.1, 1.1);
    for (let i = 0; i < 4; i++) { const s = klemme(sm + zwischen(-.03, .03)), w = wm + zwischen(-.28, .28), A = armort(a, s, w, .72), m = armort(a, s, 0, 0), aus = einheit(A.map((v, k) => v - m[k])), l = zwischen(.10, .19), r = zwischen(.009, .017), E = [A[0] + aus[0] * l, A[1] + aus[1] * l - .02, A[2] + aus[2] * l]; seil(befall, kurve([A, [misch(A[0], E[0], .6), misch(A[1], E[1], .5) + .015, misch(A[2], E[2], .6)], E], 3), t => .006 - .002 * t, () => g(s), { seiten: 3, streifen: BEIN, meter: 1, farbe: () => [.8, .78, .7] }); perle(E, r, g(s)); } }
}
{ // Rückwand: Hautsegel zwischen den Armen, oben eingerissen
  const U = 26, V = 9, ab = befall.pos.length / 3, P = []; for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) { const s = u / U, t = v / V, x = misch(-1.42, 1.72, s), bogen = 4 * s * (1 - s), oben = misch(1.22, 1.80, s) - .46 * bogen ** .7 + .10 * rau3(s * 9, 2, 4) + .05 * rau3(s * 31, 7, 4), z = -1.42 + .85 * bogen ** .8; const y0 = ruecken(klemme(x, -.54, .54), z) - .10; P.push([misch(klemme(x, -.54, .54), x, glatt(0, .55, t)) + .04 * rau3(s * 8, t * 4, 1), misch(y0, Math.max(y0 + .1, oben), t), z + .10 * rau3(s * 7, t * 3, 9) + .12 * t]); }
  P.forEach((p, i) => { const u = i % (U + 1), v = (i - u) / (U + 1), a = P[v * (U + 1) + Math.min(U, u + 1)], b = P[v * (U + 1) + Math.max(0, u - 1)], c = P[Math.min(V, v + 1) * (U + 1) + u], e = P[Math.max(0, v - 1) * (U + 1) + u], s = u / U, h = misch(.35, 1, v / V), r = glatt(.6, 1, s) * v / V, l = glatt(.4, 0, s) * v / V; eckeUV(befall, p, einheit(quer(a.map((x, k) => x - b[k]), c.map((x, k) => x - e[k]))), [h, h, h], G([['Filterbogen_R', r], ['Filterbogen_L', l], ['Rumpf', 1 - r - l]]), [s * 1.0, misch(WAND[1], WAND[0], v / V)]); if (u < U && v < V) { const o = ab + i; befall.idx.push(o, o + 1, o + U + 1, o + 1, o + U + 2, o + U + 1); } });
  const rand = P.slice(V * (U + 1)); for (let j = 0; j < 3; j++) seil(befall, rand.map((p, i) => [p[0], p[1] + .03 * Math.sin(i * 1.3 + j * 2), p[2] + .04 * Math.cos(i * .9 + j * 2)]), t => .030 + .014 * Math.sin(t * 9 + j), t => { const s = typeof t === 'number' ? t : .5, r = glatt(.6, 1, s), l = glatt(.4, 0, s); return G([['Filterbogen_R', r], ['Filterbogen_L', l], ['Rumpf', 1 - r - l]]); }, { seiten: 5, streifen: FASER, meter: .5, farbe: ton(.6, 1), beule: .25, saat: j + 90 });
}
{ // Stahl vom Wehr: Träger auf dem grossen Arm, Schellen, Nieten; am kleinen zwei Laschen
  const quader = (m, A, B, C, g, uv = [0, 1]) => { for (const [n, s, t] of [[A, B, C], [B, C, A], [C, A, B]]) for (const v of [-1, 1]) { const ab = befall.pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) eckeUV(befall, m.map((x, k) => x + n[k] * v + s[k] * a + t[k] * b * v), einheit(n.map(x => x * v)), [1, 1, 1], g, [uv[0] + (a + 1) * .06, misch(...ROST, (b + 1) / 2)]); befall.idx.push(ab, ab + 1, ab + 2, ab, ab + 2, ab + 3); } };
  const rahmen = (a, s, h) => { const w = winkel(a, s, [a.f * misch(1, .15, glatt(.35, .7, s)), misch(.1, 1, glatt(.3, .6, s)), -.62]), m = armort(a, s, w, h), aus = einheit(m.map((v, k) => v - armort(a, s, 0, 0)[k])), i = Math.min(a.n - 1, Math.floor(s * a.n)); return { m, aus, T: a.T[i], q: quer(a.T[i], aus) }; };
  const a = ARM[0], g = () => G([[a.L, 1]]), n = 26, L = Array.from({ length: n + 1 }, (_, i) => { const s = misch(.33, .90, i / n), r = rahmen(a, s, 1.20); return { ...r, b: .13 * misch(1, .55, i / n), s }; });
  for (const seite of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ab = befall.pos.length / 3; L.forEach((r, i) => { for (const e of [-1, 1]) { const y = seite[0] ? seite[0] * .026 : e * .026, x = seite[0] ? e * r.b : seite[1] * r.b, no = seite[0] ? r.aus.map(v => v * seite[0]) : r.q.map(v => v * seite[1]); eckeUV(befall, r.m.map((v, k) => v + r.aus[k] * y + r.q[k] * x), no, [1, 1, 1], g(), [i / n * 1.6, seite[0] ? misch(...ROST, (e + 1) / 2) : ROST[0]]); } if (i < n) { const o = ab + i * 2; if (seite[0] - seite[1] > 0) befall.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); else befall.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }); }
  for (const e of [-1, 1]) for (const j of [0, 1]) { const ab = befall.pos.length / 3; L.forEach((r, i) => { for (const c of [0, 1]) eckeUV(befall, r.m.map((v, k) => v + r.q[k] * e * (r.b + (j ? .012 : 0)) + r.aus[k] * (c ? .085 : -.05)), r.q.map(v => v * (j ? 1 : -1) * e), [.9, .9, .9], g(), [i / n * 1.6, misch(...ROST, c)]); if (i < n) { const o = ab + i * 2; befall.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }); }
  for (const s of [.40, .53, .66, .79]) { const r = rahmen(a, s, 1.27), k = 1 - .4 * (s - .4); quader(r.m, r.aus.map(v => v * .075 * k), r.q.map(v => v * .20 * k), r.T.map(v => v * .055 * k), g(), [s, 1]); for (const e of [-1, 1]) quader(r.m.map((v, q) => v + r.q[q] * e * .20 * k - r.aus[q] * .13), r.aus.map(v => v * .17 * k), r.q.map(v => v * .022), r.T.map(v => v * .06 * k), g(), [s + .3, 1]); }
  for (const r of L.filter((_, i) => i % 2)) for (const e of [-1, 1]) kugelUV(r.m.map((v, k) => v + r.aus[k] * .030 + r.q[k] * e * r.b * .68), .017, g());
  const b = ARM[1]; for (const s of [.58, .74]) { const r = rahmen(b, s, 1.16); quader(r.m, r.aus.map(v => v * .035), r.q.map(v => v * .13), r.T.map(v => v * .07), G([[b.L, 1]]), [s, 1]); }
}
function perle(m, r, g) { const ab = befall.pos.length / 3; for (let v = 0; v <= 3; v++) for (let u = 0; u <= 5; u++) { const a = v / 3 * Math.PI, b = u / 5 * 6.283, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; eckeUV(befall, m.map((x, k) => x + n[k] * r), n, [.62, .82, .89], g, [.3, misch(...BEIN, .5)]); if (v < 3 && u < 5) { const q = ab + v * 6 + u; befall.idx.push(q, q + 1, q + 6, q + 1, q + 7, q + 6); } } }
function kugelUV(m, r, g) { const ab = befall.pos.length / 3; for (let v = 0; v <= 3; v++) for (let u = 0; u <= 6; u++) { const a = v / 3 * Math.PI, b = u / 6 * 6.283, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; eckeUV(befall, m.map((x, k) => x + n[k] * r), n, [1.1, 1.1, 1.1], g, [u / 40, misch(...ROST, .4 + v / 15)]); if (v < 3 && u < 6) { const q = ab + v * 7 + u; befall.idx.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); } } }
/** Wasser am Körper (`src/world/welswasser.ts`): Spanten des Rumpfs mit ihren Gelenken, Ansatzpunkte der Fäden in den Bögen. */
const rund3 = v => Math.round(v * 1e3) / 1e3, wasser = { spanten: [], gelenke: [], faeden: [] };
for (let i = 0; i <= 43; i++) {
  const z = misch(-3.80, ENDEZ, (i / 43) ** 1.25), [cy, rx, o, u] = (schnitt(z), S), m = ENDE([0, cy, z]), e = 2 + .45 * glatt(-1.6, -2.7, z);
  // Halbe Breite an der fertigen Haut gemessen, oben und unten getrennt (mittlerer von drei Werten): Lippen und Kiemendeckel stehen über den glatten Bauplan vor.
  const [oben, unten] = [[.25, .5, .7], [-.25, -.5, -.7]].map(l => rx * klemme(l.map(t => { const dy = t * (t > 0 ? o : u); let x = .80; while (x > 0 && haut(x, cy + dy, z) > 0) x -= .006; return x / (rx * (1 - Math.abs(t) ** e) ** (1 / e)); }).sort((a, b) => a - b)[1], .5, 2.5));
  wasser.spanten.push([m[2], m[1], oben * GROSS, o * GROSS, u * GROSS, e, unten * GROSS].map(rund3)); wasser.gelenke.push(Object.entries(achsgewicht(z)).filter(([, w]) => w > .004).map(([n, w]) => [n, rund3(w)])); }
for (let i = 0; i < 56; i++) { const a = ARM[i % 5 < 3 ? 0 : 1], s = zwischen(.34, .95), aussen = i % 3 === 0; wasser.faeden.push([a.L, ...ENDE(T(armort(a, s, winkel(a, s, aussen ? [a.f, -.5, zwischen(-.5, .5)] : [0, -1, zwischen(-.9, .3)]), .92))).map(rund3), rund3(zwischen(1.2, 3.4))]); }
/** Umlaufsinn nach den Eckennormalen: Beidseitige Flächen dreht der Lader sonst gegen das Licht. */
const richteAus = n => { let k = 0; for (let t = 0; t < n.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(j => n.idx[t + j] * 3), e = [0, 1, 2].map(j => n.pos[b + j] - n.pos[a + j]), f = [0, 1, 2].map(j => n.pos[c + j] - n.pos[a + j]), m = quer(e, f); let q = 0; for (const i of [a, b, c]) for (let j = 0; j < 3; j++) q += m[j] * n.nor[i + j]; if (q < 0) { [n.idx[t + 1], n.idx[t + 2]] = [n.idx[t + 2], n.idx[t + 1]]; k++; } } return k; };
console.log(`${richteAus(befall)} + ${richteAus(N)} Dreiecke gewendet`);
const pilzbild = await bilder(b4.felder, { farbeQ: 72, normalQ: 48, rauB: 512, rauQ: 46 });
console.log(`Befall: ${befall.idx.length / 3} Dreiecke, Karten ${Object.values(pilzbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB, ${Date.now() - t0} ms`);

// ---- Datei
const elter = wurzel.listNodes().find(k => k.getMesh()).getParentNode() ?? wurzel.listScenes()[0]; for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); } for (const t of wurzel.listTextures()) t.dispose(); for (const m of wurzel.listMaterials()) m.dispose();
console.log(`${ruhespuren(wurzel)} ruhende Spuren entfernt`);
for (let i = 0; i < befall.pos.length; i += 3) T(befall.pos.slice(i, i + 3)).forEach((v, k) => { befall.pos[i + k] = v; });
for (const n of [N, augen, befall]) for (let i = 0; i < n.pos.length; i += 3) ENDE(n.pos.slice(i, i + 3)).forEach((v, k) => { n.pos[i + k] = v; });
const summe = schreibe(d, elter, skin, [{ name: 'Haut', netz: N, bilder: hautbild, doppelt: true }, { name: 'Augen', netz: augen, rau: .06 }, { name: 'Befall', netz: befall, bilder: pilzbild, doppelt: true, raster: 4096 }]);
wurzel.listNodes().find(k => k.getName() === 'Haut').setExtras({ wasser });
d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(prune({ keepLeaves: true, keepAttributes: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${((await stat(ziel)).size / 1024).toFixed(0)} KB, ${Date.now() - t0} ms`);
