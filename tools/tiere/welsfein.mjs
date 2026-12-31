/**
 * D843, D1020–D1024: Flussvater, feine Fassung. Abstandsfunktion auf dem Skelett von `flussvater-wehr.glb`, gebackene Karten, reines Node.
 *   node tools/tiere/welsfein.mjs <ausgabe.glb> [karte=2048] [haut=<nur diese Farbkarte.webp>]
 * Körper am Seiten- und Aufriss von docs/bilder/messvorlage/g150-flussvater-studie-01.png abgemessen (Spalte 105 bis 1665, Rücken Zeile 40, Bauch 263,
 * Aufriss um Zeile 463; 0,00471 m je Bildpunkt), Arme nach studie-02 (`T`: Ähnlichkeit vom Armraum in den Körperraum). Gebaut wird 7,35 m lang,
 * am Ende um GROSS auf das Bett gestellt: 8,8 m, so passt er in den Bach. Im Studienbild ist er doppelt so lang (Maul 3,3 m breit neben dem Mann); im Staubecken
 * zeigt das Spiel ihn deshalb 1,7-fach, also 15 m (`WELSGROESSE`, D1313). Ursprung 1,1 m über dem Bett (`REGENT_WASSERHOEHE`),
 * Wasserspiegel am Lager gemessen bei −0,10 m, im Becken −0,01 m (D1318): Der Bauch liegt auf, der Rücken ragt heraus. Abweichung (D398): Ein Wels wird knapp drei Meter lang.
 * Studie 02 zeigt die Augen vorn, Studie 01 seitlich; gebaut ist die Anatomie von 01. Die Eigenfarben sind im Spiel unter `klartag` abgeglichen.
 * Netze: Haut (mit Flossen und Barteln, `extras.wasser`: Spanten für `src/world/welswasser.ts`), Augen, Befall (Arme, Rippen, Wurzelwerk, Stauwehrstahl; geheilt ausgeblendet).
 */
import { readFile, stat, writeFile } from 'node:fs/promises';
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
/** Zusätzliche Neigung in der Wehrhaltung (Radiant, + hebt nach vorn): Der Vorderleib steigt, der Kopf liegt waagerechter, der Schwanz bleibt auf dem Bett. Studie 02 zeigt Stirn und Rücken, nicht das Kinn. */
const NEIGE = { Wehrhaltung: { Rumpf: .15, Kopf: -.44, Schwanz_1: -.455 } };
/** Barteln am Bild von Studie 02 gemessen, in Metern von der Wurzel in der Wehrhaltung: nach aussen, nach oben, nach vorn. Die rechte hängt durch, berührt den
 * Wasserrand (Höhe −1 = Wasserspiegel), liegt aussen dem Ufer auf und rollt die Spitze ein. Die linke hebt er tastend vor das steigende Ufer; ein so langer Bartel trägt sich
 * sonst nicht (D398: gehalten wird er vom Knorpelstab, den auch der Wels in der Bartel hat). */
const BAHN = { R: [[.22, -.10, .06], [.45, -.36, .17], [.66, -.68, .28], [.84, -.85, .38], [1.02, -.56, .46], [1.20, -.33, .50], [1.37, -.06, .50], [1.43, .22, .46], [1.35, .44, .40], [1.18, .50, .36], [1.03, .36, .34], [1.00, .13, .33]],
  L: [[.15, -.06, .08], [.37, .01, .20], [.58, .20, .32], [.81, .40, .42], [1.06, .52, .46], [1.30, .51, .44], [1.46, .38, .38], [1.47, .21, .33], [1.34, .10, .31]] };
const BARTELWURZEL = f => [[.42 * f, -.600, -3.24], [.60 * f, -.594, -3.40]], BARTEL = {};
/** Gelenke im Körperraum; für die Filterbögen im Armraum. */
const NEU = { Rumpf: [0, -.53, -.48], Kopf: [0, -.52, -2.14], Kiefer: [0, -.64, -3.02], Rueckenflosse: [0, -.03, -1.22], Schwanz_1: [0, -.53, -.40], Schwanz_2: [0, -.55, .72], Schwanz_3: [0, -.58, 1.92], Schwanzflosse: [0, -.61, 2.98] };
for (const [f, L] of [[-1, 'L'], [1, 'R']]) { Object.assign(NEU, { ['Brustflosse_' + L]: [.43 * f, -.82, -2.24], ['Bauchflosse_' + L]: [.20 * f, -.96, -.50], ['Bartel_' + L]: [.56 * f, -.595, -3.37], ['Bartelspitze_' + L]: [.9 * f, -.60, -3.6], ['Kiemendeckel_' + L]: [.52 * f, -.50, -2.72] }); for (let i = 1; i < 6; i++) NEU[`Lamelle_${L}_${i}`] = [.46 * f, -.36, -2.42 + .18 * i]; }
/** Armraum → Körperraum und zurück. */
const AM = 1.09, AH = -.421, AT = .101, T = p => [p[0] * AM, p[1] * AM + AH, p[2] * AM + AT], TZU = p => [p[0] / AM, (p[1] - AH) / AM, (p[2] - AT) / AM];
NEU.Filterbogen_L = T([-.71, .54, -1.5]); NEU.Filterbogen_R = T([.70, .53, -1.2]);
/** Vor den Kiemen ist der Kopf breiter und flacher als der Aufriss von Studie 01: In Studie 02 ist er am Maul gut doppelt so breit wie hoch. */
const HALS = [-2.15, -2.95], ACHSE = -.62, BREITER = 1.32, kopfmass = z => { const w = glatt(...HALS, z), r = glatt(2.4, .2, z); return [1 + .24 * r + .46 * w, 1 - .10 * w]; };
const ENDE = p => { const [b, h] = kopfmass(p[2]); return [p[0] * GROSS * b, (ACHSE + (p[1] - ACHSE) * h - BETT) * GROSS + BETT + .02, p[2] * GROSS]; };
const ENDEZU = q => { const z = q[2] / GROSS, [b, h] = kopfmass(z); return [q[0] / GROSS / b, ((q[1] - .02 - BETT) / GROSS + BETT - ACHSE) / h + ACHSE, z]; };
// `Faeulnis` und `Stroemen` spielt das Spiel nicht ab; hier kosteten sie 45 KB. In `flussvater-wehr.glb` bleiben sie.
for (const a of wurzel.listAnimations()) if (/Faeulnis|Stroemen/.test(a.getName())) { for (const s of a.listSamplers()) s.dispose(); for (const c of a.listChannels()) c.dispose(); a.dispose(); }
const erledigt = new Set(), R = Object.fromEntries(gelenke.map(g => [g.getName(), new Quaternion().fromArray(g.getParentNode()?.getWorldRotation() ?? [0, 0, 0, 1])])), ORT = Object.fromEntries(gelenke.map(g => [g.getName(), ENDE(NEU[g.getName()] ?? [0, BETT * (1 - 1 / GROSS), 0])])), alt = Object.fromEntries(gelenke.map(g => [g.getName(), g.getTranslation()]));
const lokal = Object.fromEntries(gelenke.map(g => { const n = g.getName(), e = ORT[g.getParentNode()?.getName()] ?? [0, 0, 0]; return [n, NEU[n] ? new Vector3(...ORT[n].map((v, k) => v - e[k])).applyQuaternion(R[n].clone().invert()).toArray() : alt[n]]; }));
for (const g of gelenke) if (!NEU[g.getName()] && Math.hypot(...g.getWorldTranslation()) > 1e-4) throw new Error('Gelenk ohne Ort: ' + g.getName());
for (const g of gelenke) g.setTranslation(lokal[g.getName()]);
for (const a of wurzel.listAnimations()) for (const c of a.listChannels()) {
  const s = c.getSampler(), o = s.getOutput(), name = c.getTargetNode().getName(); if (erledigt.has(s)) continue; erledigt.add(s);
  if (c.getTargetPath() === 'translation') s.setOutput(o.clone().setNormalized(false).setArray(Float32Array.from(o.getArray(), (v, i) => (v - alt[name][i % 3]) * MASS * GROSS + lokal[name][i % 3])));
  const w = NEIGE[a.getName()]?.[name]; if (w && c.getTargetPath() === 'rotation') { const auf = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0).applyQuaternion(R[name].clone().invert()), w), q = new Quaternion(), f = new Float32Array(o.getCount() * 4); for (let i = 0; i < o.getCount(); i++) q.fromArray(o.getElement(i, [])).premultiply(auf).toArray(f, i * 4); s.setOutput(o.clone().setNormalized(false).setArray(f)); }
}
// Atmung wie beim Fisch: Erst öffnet das Maul und saugt, dann hebt sich der Kiemendeckel und drückt das Wasser hinaus. Ein Zug je Durchlauf; das Zeitmass setzt die Szene.
const NR_RUHE = Object.fromEntries(gelenke.map(g => [g.getName(), g.getRotation()])), ATEM = { Stauen: [2.4, 6], Geheilt: [2, 5], Wehrhaltung: [3.6, 8.5] }, NACHLAUF = .30;
for (const a of wurzel.listAnimations()) { const zug = ATEM[a.getName()]; if (!zug) continue; const K = a.listChannels().filter(c => c.getTargetPath() === 'rotation'), dauer = Math.max(...K.map(c => c.getSampler().getInput().getArray().at(-1))), n = 24, puffer = wurzel.listBuffers()[0], zeit = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from({ length: n + 1 }, (_, i) => dauer * i / n));
  for (const [name, grad, achse, nach] of [['Kiefer', -zug[0], [1, 0, 0], 0], ['Kiemendeckel_R', zug[1], [0, 1, 0], NACHLAUF], ['Kiemendeckel_L', -zug[1], [0, 1, 0], NACHLAUF]]) {
    const c = K.find(c => c.getTargetNode().getName() === name), alt = c.getSampler().getOutput(), mittel = new Quaternion(0, 0, 0, 0), q = new Quaternion(), ax = new Vector3(...achse).applyQuaternion(R[name].clone().invert()), f = new Float32Array((n + 1) * 4);
    for (let i = 0; i < alt.getCount(); i++) { q.fromArray(alt.getElement(i, [])); const v = q.dot(new Quaternion().fromArray(alt.getElement(0, []))) < 0 ? -1 : 1; mittel.set(mittel.x + v * q.x, mittel.y + v * q.y, mittel.z + v * q.z, mittel.w + v * q.w); } mittel.normalize(); if (name === 'Kiefer') mittel.slerp(q.fromArray(NR_RUHE[name]), .55); // Im Zielbild steht das Maul nur einen Spalt offen; die alten Clips hielten es weiter auf.
    for (let i = 0; i <= n; i++) new Quaternion().setFromAxisAngle(ax, grad / 57.296 * (.5 - .5 * Math.cos((i / n - nach) * 2 * Math.PI)) ** 1.5).multiply(mittel).toArray(f, i * 4);
    a.removeChannel(c); const s = d.createAnimationSampler().setInput(zeit).setOutput(d.createAccessor().setBuffer(puffer).setType('VEC4').setArray(f)).setInterpolation('LINEAR'); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(c.getTargetNode()).setTargetPath('rotation').setSampler(s)); } }
const J = NEU;
// ---- Wehrhaltung: Barteln und Wurzelvorhang werden dort gebaut, wo sie hängen, und in die Bindelage zurückgerechnet.
const NULL = [0, 0, 0];
const drehung = (v, z = new Quaternion()) => { const l = Math.hypot(...v); return l < 1e-7 ? z.identity() : z.setFromAxisAngle(new Vector3(...v).divideScalar(l), l); };
/** Höhe des Grunds quer zum Lager bei z −4 … 2. `BACH`: links steigt das Ufer an, rechts liegt es flach. `BECKEN` (D1313, `content/staubecken.json` durch seine Grösse geteilt):
 * links die Kiesbank knapp unter dem Spiegel, rechts der Kolk; `PEGEL` ist die Höhe, auf der ein Arm auf Wasser schlägt (D1318: im Becken liegt er tiefer). Die Schläge sind für das Becken gebaut, für den Bach steht eine zweite Tafel der Fallwinkel in der Datei. */
const BACH = [[-4, 1.0], [-3, .60], [-2, -.12], [-1.4, -.75], [0, -1.05], [1, -.32], [2, .15], [3, .10], [6, 0]], BECKEN = [[-6, .116], [-4.4, .096], [-1.35, -.084], [-1.05, -1.0], [0, -1.1], [6, -1.1]], PEGEL = new Map([[BACH, -.16], [BECKEN, .015]]); let GRUND = BECKEN;
const grund = x => { let i = 0; while (i < GRUND.length - 2 && x > GRUND[i + 1][0]) i++; const [a, b] = [GRUND[i], GRUND[i + 1]]; return misch(a[1], b[1], klemme((x - a[0]) / (b[0] - a[0]))); };
const wehr = wurzel.listAnimations().find(a => a.getName() === 'Wehrhaltung'); let STAND, BINDE, WEHR;
function stelle() {
  STAND = Object.fromEntries(gelenke.map(g => [g.getName(), { r: new Quaternion().fromArray(g.getRotation()), t: g.getTranslation() }]));
  for (const c of wehr.listChannels()) { const e = c.getSampler().getOutput().getElement(0, []), z = STAND[c.getTargetNode().getName()]; if (c.getTargetPath() === 'rotation') z.r = new Quaternion().fromArray(e).normalize(); else if (c.getTargetPath() === 'translation') z.t = e; }
  BINDE = Object.fromEntries(gelenke.map(g => [g.getName(), new Matrix4().fromArray(g.getWorldMatrix()).invert()])); WEHR = lage({});
}
const inRaum = (name, v) => { const p = R[name].clone(); return p.clone().invert().multiply(drehung(v)).multiply(p).multiply(STAND[name].r); };
/** Weltlage der Gelenke zu Drehvektoren. */
const lage = D => { const W = {}, welt = g => { const n = g.getName(); if (!STAND[n]) return new Matrix4().fromArray(g.getWorldMatrix()); return W[n] ??= (g.getParentNode() ? welt(g.getParentNode()).clone() : new Matrix4()).multiply(new Matrix4().compose(new Vector3(...STAND[n].t), inRaum(n, D[n] ?? NULL), new Vector3(1, 1, 1))); }; gelenke.forEach(welt); return W; };
const haltung = gew => { const e = Array(16).fill(0); for (const [n, w] of gew) WEHR[n].clone().multiply(BINDE[n]).elements.forEach((v, i) => { e[i] += v * w; }); return new Matrix4().fromArray(e); };
/** Körperraum → Wehrhaltung (Meter) und zurück, mit den Gewichten der Stelle. */
const inHaltung = (gew, p) => new Vector3(...ENDE(p)).applyMatrix4(haltung(gew)).toArray(), zurueck = (gew, p) => ENDEZU(new Vector3(...p).applyMatrix4(haltung(gew).invert()).toArray());
// Barteln schwanken langsam und mit Nachlauf: die rechte fast nur mit dem Wasser, die linke tastet.
const SCHWANKEN = { Bartel_R: [[.015, .05, .010], 0], Bartelspitze_R: [[.02, .10, .015], .18], Bartel_L: [[.04, .06, .05], .35], Bartelspitze_L: [[.06, .12, .08], .53] };
for (const a of wurzel.listAnimations()) { if (!ATEM[a.getName()]) continue; const dauer = Math.max(...a.listChannels().map(c => c.getSampler().getInput().getArray().at(-1))), n = 20, puffer = wurzel.listBuffers()[0]; for (const c of a.listChannels()) if (/^Bartel/.test(c.getTargetNode().getName())) a.removeChannel(c);
  const zeit = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from({ length: n + 1 }, (_, i) => dauer * i / n));
  for (const [name, [w, spaet]] of Object.entries(SCHWANKEN)) { const p = R[name], ruhe = new Quaternion().fromArray(NR_RUHE[name]), f = new Float32Array((n + 1) * 4); for (let i = 0; i <= n; i++) p.clone().invert().multiply(drehung(w.map((v, k) => v * Math.sin(2 * Math.PI * (i / n - spaet) - k * 1.1)))).multiply(p).multiply(ruhe).toArray(f, i * 4);
    const s = d.createAnimationSampler().setInput(zeit).setOutput(d.createAccessor().setBuffer(puffer).setType('VEC4').setArray(f)).setInterpolation('LINEAR'); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(gelenke[NR[name]]).setTargetPath('rotation').setSampler(s)); } }
stelle(); for (const [f, L] of [[1, 'R'], [-1, 'L']]) {
  const W = BARTELWURZEL(f), K = [['Kopf', 1]], o = inHaltung(K, W[1]); BARTEL[L] = [...W, ...BAHN[L].map(([a, h, v]) => zurueck(K, [o[0] + f * a * BREITER, o[1] + h * (f > 0 ? o[1] + .07 : BREITER), o[2] - v * BREITER]))];
  const n = 'Bartelspitze_' + L, b = ORT['Bartel_' + L]; NEU[n] = kurve(BARTEL[L], 46)[18]; ORT[n] = ENDE(NEU[n]); gelenke[NR[n]].setTranslation(new Vector3(...ORT[n].map((v, k) => v - b[k])).applyQuaternion(R[n].clone().invert()).toArray());
  console.log(`Bartel ${L}: Wurzel ${o.map(v => v.toFixed(2)).join(', ')}, Bahn ${BARTEL[L].slice(2).map(p => inHaltung(K, p).map(v => v.toFixed(2)).join(' ')).join(' | ')}`);
}
stelle();
skin.setInverseBindMatrices(skin.getInverseBindMatrices().clone().setArray(Float32Array.from(gelenke.flatMap(g => new Matrix4().fromArray(g.getWorldMatrix()).invert().toArray()))));
const G = l => normiere(l.map(([n, w]) => [NR[n], w]));

// ---- Körper: [z, Mitte, halbe Breite, oben, unten]
const SCHNITT = [[-3.800, -0.720, 0.050, 0.070, 0.010], [-3.776, -0.698, 0.170, 0.134, 0.074], [-3.706, -0.673, 0.320, 0.202, 0.142], [-3.517, -0.647, 0.425, 0.270, 0.210], [-3.329, -0.630, 0.510, 0.320, 0.260], [-3.141, -0.614, 0.540, 0.360, 0.300], [-2.952, -0.600, 0.550, 0.393, 0.333], [-2.670, -0.590, 0.550, 0.435, 0.375], [-2.387, -0.583, 0.525, 0.485, 0.425], [-2.104, -0.571, 0.525, 0.520, 0.460], [-1.822, -0.564, 0.560, 0.541, 0.481], [-1.374, -0.555, 0.590, 0.555, 0.495], [-0.998, -0.530, 0.550, 0.525, 0.525], [-0.527, -0.537, 0.465, 0.518, 0.518], [-0.056, -0.546, 0.380, 0.490, 0.490], [0.415, -0.546, 0.310, 0.424, 0.424], [0.886, -0.551, 0.245, 0.353, 0.353], [1.357, -0.565, 0.195, 0.273, 0.273], [1.828, -0.584, 0.145, 0.203, 0.203], [2.299, -0.603, 0.095, 0.141, 0.141], [2.770, -0.612, 0.055, 0.094, 0.094], [3.029, -0.614, 0.035, 0.082, 0.082]], ENDEZ = SCHNITT.at(-1)[0];
const S = [0, 0, 0, 0];
function schnitt(z) { let i = 0; while (i < SCHNITT.length - 2 && z > SCHNITT[i + 1][0]) i++; const a = SCHNITT[Math.max(0, i - 1)], b = SCHNITT[i], c = SCHNITT[i + 1], e = SCHNITT[Math.min(SCHNITT.length - 1, i + 2)], t = klemme((z - b[0]) / (c[0] - b[0])), L = c[0] - b[0];
  for (let k = 1; k < 5; k++) { const m0 = i ? (c[k] - a[k]) / (c[0] - a[0]) * L : (c[k] - b[k]), m1 = (e[k] - b[k]) / (e[0] - b[0]) * L, t2 = t * t, t3 = t2 * t; S[k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1; } return S; }
/** Lippen im Aufriss: Bogen um die Schnauze, Winkel 0 vorn, ±85° in den Mundwinkeln. */
const lippe = (a, oben) => { const s = Math.sin(a), q = s * s; return [.50 * s, oben ? -.488 - .195 * q : -.606 - .145 * q, -3.165 - (oben ? .592 : .566) * Math.cos(a)]; };
const maulmitte = q => -.547 - .168 * q;
const LIPPEN = [true, false].map(o => Array.from({ length: 23 }, (_, i) => lippe((i - 11) / 11 * 1.45, o)));
const strecke = (p, a, b) => { const d0 = b[0] - a[0], d1 = b[1] - a[1], d2 = b[2] - a[2], t = klemme(((p[0] - a[0]) * d0 + (p[1] - a[1]) * d1 + (p[2] - a[2]) * d2) / (d0 * d0 + d1 * d1 + d2 * d2)); return [Math.hypot(p[0] - a[0] - d0 * t, p[1] - a[1] - d1 * t, p[2] - a[2] - d2 * t), t]; };
const zug = (p, P, r) => { let m = 9; for (let i = 0; i < P.length - 1; i++) { const [w, t] = strecke(p, P[i], P[i + 1]); m = Math.min(m, w - r((i + t) / (P.length - 1))); } return m; };
const AUGE = [.435, -.415, -3.24], KAMMER = { m: [.55, -.47, -1.88], r: [.20, .235, .52] };
const ANSATZ = [.42, -.07, -1.38], STUMPF = [[.40, -.585, -3.22], [.51, -.584, -3.33], [.60, -.594, -3.40]];
/** Hinterkante des Kiemendeckels über der Höhe. */
const deckelrand = y => -2.38 + .10 * ((y + .47) / .3) ** 2;
function haut(x, y, z) {
  const ax = Math.abs(x); if (z > 3.3 || z < -4.0) return 1; schnitt(klemme(z, -3.80, ENDEZ)); const [cy, rx, o, u] = S, dy = y - cy, ry = dy > 0 ? o : u, e = 2 + .45 * glatt(-1.6, -2.7, z), k = ((ax / rx) ** e + (Math.abs(dy) / ry) ** e) ** (1 / e);
  let q = (k - 1) * Math.min(rx, ry) * .92; q = Math.max(q, -3.80 - z, z - ENDEZ); const p = [ax, y, z];
  if (z < -2.9 && q < .25) {
    const lo = zug(p, LIPPEN[0], () => 0), lu = zug(p, LIPPEN[1], () => 0), s2 = klemme((ax / .50) ** 2), ecke = s2 * s2, mitte = maulmitte(s2);
    // Wülste mit einer Falte dahinter: Die Oberlippe hängt über, die Unterlippe trägt sie.
    q = vereine(q, lo - .079 + .018 * ecke, .040); q = vereine(q, lu - .066 + .018 * ecke, .040);
    q += .017 * Math.exp(-(((lo - .121) / .020) ** 2)) * glatt(-.02, .03, y - mitte) + .013 * Math.exp(-(((lu - .104) / .020) ** 2)) * glatt(.02, -.03, y - mitte);
    const plan = Math.hypot(ax / .47, Math.min(0, z + 3.165) / .66) - 1, tief = glatt(-.10, -.34, plan), spalt = Math.max(plan * .4, Math.abs(y - mitte) - (.0145 + .013 * tief) * (1 - s2 * .15), z + 3.02); q = Math.max(q, -spalt);
    q += .034 * Math.exp(-(((y - mitte) / .017) ** 2)) * glatt(-2.93, -3.03, z) * glatt(-.09, -.02, q);
    // Fleischiger Kegel, aus dem die Bartel wächst
    q = vereine(q, zug(p, STUMPF, t => misch(.072, .043, t)), .05);
    q = vereine(q, Math.hypot(ax - AUGE[0], (y - AUGE[1]) * 1.1, z - AUGE[2]) - .056, .045); q = Math.max(q, -(Math.hypot(ax - AUGE[0] - .014, y - AUGE[1] - .012, z - AUGE[2] + .006) - .043));
    // Mundwinkel: eine Hautfalte hängt über den Ansatz der Unterlippe, dahinter eine Kerbe
    q = vereine(q, Math.hypot((ax - .485) * 1.1, (y + .737) * .75, (z + 3.12) * .8) - .056, .05); q += .022 * Math.exp(-(((z + 3.0 + .5 * (y + .742)) / .022) ** 2)) * glatt(.36, .46, ax) * glatt(-.92, -.84, y) * glatt(-.58, -.66, y);
    q = vereine(q, Math.hypot(ax - .17, (y + .455) * .8, z + 3.63) - .020, .022);
  }
  if (z > -2.9 && z < -1.2 && q < .3) {
    // Kiemendeckel: wulstige Hinterkante, dahinter die offene Kammer
    const f = z - deckelrand(y), seite = glatt(.26, .40, ax) * glatt(-.95, -.80, y) * glatt(-.12, -.24, y); q -= .034 * Math.exp(-(((f + .035) / .045) ** 2)) * seite; q += .030 * Math.exp(-(((f - .045) / .032) ** 2)) * seite;
    const w = Math.hypot((ax - KAMMER.m[0]) / KAMMER.r[0], (y - KAMMER.m[1]) / KAMMER.r[1], (z - KAMMER.m[2]) / KAMMER.r[2]); q = -vereine(-q, (w - 1) * .20, .03);
    q -= .030 * Math.exp(-(((w - 1.14) / .11) ** 2)) * glatt(.28, .40, ax) * glatt(-.62, -.45, y);
  }
  // Fleischiger Ansatz der Arme: Sie wachsen aus dem Rücken, statt in ihm zu stecken. Geheilt bleibt der Wulst als Narbe.
  if (z > -2.1 && z < -.6 && q < .3) q = vereine(q, (Math.hypot((ax - ANSATZ[0]) / .21, (y - ANSATZ[1]) / .17, (z - ANSATZ[2]) / .50) - 1) * .16, .15);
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
const t0 = Date.now(), flaeche = oberflaeche(haut, [-.80, -1.13, -3.92], [1.60, 1.30, 7.1], .0225), koerper = verringere(flaeche, haut, (x, y, z) => [glatt(-.45, -.75, y), rausch(x * 3, y * 3, z * 3) > 0 ? .6 : .4, 0], gewicht, 17600);
console.log(`Körper: ${koerper.idx.length / 3} Dreiecke, ${Date.now() - t0} ms`);

// ---- Haut: oliv und braun marmoriert, Bauch hell mit Sprenkeln, Narben, Lippen
/** Eigenfarben ohne Glanzlicht (linear). Den Glanz der Nässe gibt im Spiel der gespiegelte Himmel (`Flussvater.tsx`), nicht die Farbe. */
const TON = { tief: [.021, .022, .019], mitte: [.060, .058, .040], strich: [.310, .268, .165], bauch: [.32, .277, .206], fleck: [.052, .048, .031], roh: [.215, .100, .072] };
/** D1370, `haut=<datei.webp>`: nur eine zweite Farbkarte für dasselbe Netz (Vorgabe, zurück mit `?welshaut=0`). Rücken geschlossen dunkel statt gestreift, Lippen fleischig hell, dahinter das Band der Bürstenzähne und ein dunkler Rachen (Zieltafel Flussvater und Studie 02). */
const HAUTKARTE = process.argv.find(a => a.startsWith('haut='))?.slice(5);
const FRISCH = { rahm: [.300, .228, .142], rosig: [.205, .128, .086], zahn: [.46, .37, .28], gaumen: [.115, .042, .036], rachen: [.009, .005, .004] };
const NARBEN = [[.42, -.22, -.35, .30, .05], [-.40, -.20, -.25, .30, .05], [-.38, -.52, .02, .16, .05], [.32, -.45, .7, .22, .04], [-.50, -.42, -2.75, .16, .03]];
function hautstoff(ort, n) {
  // Muster und Falten in 1,55-facher Dichte: gerechnet ab der Bettlinie, damit Kopf und Schwanz zusammenpassen.
  const [xk, yk, zk] = ort, ax = Math.abs(xk), [x, y, z] = ort.map(v => v * 1.55);
  schnitt(klemme(zk, -3.8, ENDEZ)); const hoch = (yk - S[0]) / (yk > S[0] ? S[2] : S[3]), gross = rau3(x * 1.7, y * 2.2, z * 1.3), mittel = rau3(x * 5.2, y * 5.2, z * 3.6 + 9), klein = rau3(x * 15, y * 15, z * 11), korn = rau3(x * 62, y * 62, z * 62), pore = rau3(x * 150, y * 150, z * 150);
  // Zeichnung nach Studie 02: lange Schlieren laufen am Rumpf schräg nach vorn unten, am Kopf nach hinten; am Rücken dicht und dunkel, zur Flanke hin hell aufgerissen, der Bauch rahmweiss mit dunkler Marmorierung.
  const um = Math.atan2(ax, yk - S[0]) * (S[1] + S[2]) / 2, lauf = zk * 1.1 - um * .46 + .30 * xk, querzu = um + .42 * zk + .38 * xk, seite = xk * 4.6, wirr = .10 * mittel + .05 * klein, strich = .58 * rau3(lauf * 1.5, (querzu + wirr) * 12, seite) + .42 * rau3(lauf * 3.8, (querzu + wirr) * 29, seite + 7), fein = rau3(lauf * 9, (querzu + wirr) * 46, seite + 3);
  const mar = klemme(.5 + .16 * gross + .48 * strich + .22 * mittel + .12 * klein), riss = glatt(.56, .84, .5 + .55 * strich + .16 * fein + .12 * klein + .10 * gross) * misch(1, .80, glatt(.05, .80, hoch)), bauch = glatt(.02, -.52, hoch + .22 * mittel + .20 * strich + .08 * klein), feiner = rau3(x * 27 + 2.2 * mittel, y * 27, z * 19 + 4), ader = 1 - 3.2 * Math.abs(rau3(x * 7 + 1.1 * klein, y * 8, z * 4.4 + 2)),
    // Marmor aus feinen Sprenkeln und Adern, keine grossen Tupfen
    sprenkel = glatt(-.10, .38, .44 * klein + .40 * feiner + .16 * mittel + .20 * klemme(ader, -1, 1) + .40 * glatt(-.95, -.10, hoch) - .20);
  let f = mischF(TON.tief, TON.mitte, glatt(.24, .66, mar)); f = mischF(f, TON.strich, klemme(riss * (.80 + .4 * fein)) * (HAUTKARTE ? misch(.42, .10, glatt(-1.6, -2.8, zk)) : 1)); if (HAUTKARTE) f = mischF(f, [.098, .092, .056], .55 * glatt(.05, .55, .7 * rau3(x * 3.4 + 5, y * 3.8, z * 3.0) + .35 * mittel + .25 * klein)); f = mischF(f, [.105, .085, .050], .4 * glatt(.45, .85, .5 + .5 * rau3(x * 2.6 + 7, y * 2.6, z * 2.1)) * (1 - riss));
  f = mischF(f, mischF(mischF(TON.bauch, [.32, .250, .180], klemme(.45 + mittel)), TON.fleck, sprenkel * .84), bauch); f = f.map(v => v * (1 + .20 * korn));
  let h = .0020 * korn + .0008 * pore + .0065 * klein, film = glatt(-.25, .35, gross + .4 * mittel), r = klemme(misch(.30, .115, film) + .06 * korn + .05 * bauch, .09, .5);
  const falte = Math.abs(rau3(x * 4 + 2 * mittel, y * 9, z * 7)), kopfnah = glatt(-1.5, -2.4, zk); const falz = glatt(.22, 0, falte) * glatt(-.1, .5, gross + mittel) * (.25 + .75 * kopfnah); h -= .0038 * falz; f = f.map(v => v * (1 - .30 * falz));
  for (const [nx, ny, nz, l, b] of NARBEN) { const q = Math.hypot((zk - nz) / l, (yk - ny + .07 * rau3(z * 9, nx, 3)) / b, Math.sign(nx) * xk > .05 ? 0 : 9), m = glatt(1.05, .15, q + .55 * klein + .25 * korn); if (m > 0) { f = mischF(f, TON.roh, m * .8); h -= .006 * m; r = misch(r, .2, m); } }
  const s2 = klemme((xk / .50) ** 2), a = [Math.abs(xk), yk, zk], vorn = zk < -3.0, lo = vorn ? zugfern(a, LIPPEN[0]) : 1, lu = vorn ? zugfern(a, LIPPEN[1]) : 1, lip = Math.min(lo, lu), l = glatt(.118, .076, lip);
  if (l > 0) {
    // Oberlippe so dunkel wie der Rücken, mit rahmgelben Spritzern; Unterlippe oben dunkel, nach unten hell gemasert
    const oben = glatt(-.012, .012, yk - maulmitte(s2)), quert = Math.abs(rau3(x * 34, 2, z * 34)), unterkante = -.606 - .145 * s2, dunkel = glatt(-.62, .50, (yk - unterkante) / .062 + .9 * klein + .5 * feiner);
    const fo = mischF(mischF(TON.tief, TON.mitte, klemme(.5 + mittel + .4 * klein)), [.265, .215, .125], .80 * glatt(.16, .46, .62 * klein + .48 * feiner + .2 * mittel)), fu = mischF(mischF(TON.bauch, [.29, .222, .158], klemme(.5 + feiner)), [.046, .040, .027], klemme(dunkel * .74 + .42 * glatt(.12, .46, .26 * klein + .74 * feiner)));
    if (HAUTKARTE) { const weg = oben ? glatt(.062, .104, lo + .030 * klein + .018 * mittel) : 0, pigment = klemme(glatt(-.12, .34, .50 * klein + .45 * feiner + .30 * mittel) + weg), rahm = mischF(FRISCH.rahm, FRISCH.rosig, klemme(.30 + .8 * mittel + .5 * klein)); f = mischF(f, mischF(rahm, TON.mitte, pigment * (oben ? .86 : .58)), l * .94); }
    else f = mischF(f, mischF(fu, fo, oben), l * .92); h -= .0035 * glatt(.14, 0, quert) * l; r = misch(r, .20, l * .6);
  }
  const falz2 = Math.exp(-(((lo - .121) / .016) ** 2)) * glatt(-.02, .03, yk - maulmitte(s2)) + Math.exp(-(((lu - .104) / .016) ** 2)) * glatt(.02, -.03, yk - maulmitte(s2)); if (vorn) f = f.map(v => v * (1 - .55 * falz2));
  if (vorn) { const linie = Math.exp(-(((yk - maulmitte(s2)) / .013) ** 2)) * glatt(-3.0, -3.06, zk); f = mischF(f, [.022, .015, .011], linie * (HAUTKARTE ? .3 : .85)); }
  // Mundhöhle: am Rand der Lippe feucht graurosa, dahinter dunkel
  if (vorn && zk > -3.74) { const plan = Math.hypot(xk / .47, Math.min(0, zk + 3.165) / .60) - 1, in2 = glatt(.02, -.08, plan) * glatt(.075, .045, Math.abs(yk - maulmitte(s2))); if (in2 > 0) { const biss = glatt(.0, -.03, plan) * glatt(-.15, -.10, plan) * glatt(-.25, .25, rau3(x * 95, y * 70, z * 95)); f = mischF(f, HAUTKARTE ? mischF(mischF(FRISCH.gaumen, FRISCH.rachen, glatt(-.10, -.26, plan)), FRISCH.zahn, biss * .85) : mischF([.058, .033, .027], [.010, .006, .005], glatt(-.04, -.22, plan)), in2); r = misch(r, .46, in2); } }
  const w = Math.hypot((a[0] - KAMMER.m[0]) / KAMMER.r[0], (yk - KAMMER.m[1]) / KAMMER.r[1], (zk - KAMMER.m[2]) / KAMMER.r[2]), k = glatt(1.12, .97, w); if (k > 0) f = mischF(f, [.010, .006, .005], k * .95); const saum = Math.exp(-(((w - 1.14) / .09) ** 2)) * glatt(-.70, -.50, yk); f = mischF(f, TON.roh, saum * .6 * klemme(.6 + klein));
  // Gedehnte, wunde Haut am Ansatz der Arme
  const an = Math.hypot((ax - ANSATZ[0]) / .24, (yk - ANSATZ[1] - .02) / .22, (zk - ANSATZ[2]) / .52), wund = glatt(1.05, .55, an + .35 * klein + .22 * mittel); if (wund > 0) { f = mischF(f, mischF(TON.roh, [.36, .235, .175], klemme(.5 + .9 * fein)), wund * .75); h += .004 * fein * wund; r = misch(r, .22, wund); }
  return { f: f.map(v => klemme(v)), r, h };
}
const zugfern = (p, P) => { let m = 9; for (let i = 0; i < P.length - 1; i++) m = Math.min(m, strecke(p, P[i], P[i + 1])[0]); return m; };
const flosse = (u, v) => { const n = 22, s = Math.abs((u * n) % 1 - .5) * 2, strahl = glatt(.55, .95, s), fl = rauP(u * 16, v * 5, 16, 97), k = rauP(u * 64, v * 14, 64, 97, 3); return { f: mischF(mischF([.070, .059, .042], [.255, .205, .135], strahl), [.030, .026, .021], glatt(.1, .6, fl) * .75).map(q => q * (1 + .25 * k)), r: .34 + .1 * k, h: 3.2 * strahl + .8 * k }; };
/** Barteln schlammbraun mit kurzen, ausgefransten dunklen Binden, drei bis acht Zentimeter lang (Studie 02), feine Querfalten. */
const bartel = (u, v) => { const a = rauP(u * 27, v * 2, 27, 2, 5), b = rauP(u * 74, v * 5, 74, 5, 15), k = rauP(u * 90, v * 8, 90, 8, 1), ring = Math.abs(rauP(u * 64, .5, 64, 3, 8)), dunkel = glatt(-.24, .17, a + .62 * b + .26 * k); return { f: mischF(mischF([.33, .288, .228], [.205, .156, .112], klemme(.5 + 1.2 * b)), mischF([.044, .040, .036], [.098, .064, .046], klemme(.5 + 1.2 * a)), dunkel * .78).map(q => q * (1 + .14 * k)), r: .26, h: 1.0 * k - .5 * glatt(.08, 0, ring) }; };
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
  faecher(s => [c[0] - .06 * f, c[1] + .02, c[2] - .05 + .14 * s], s => { const w = misch(.6, 1.6, s), l = .46 - .10 * s; return [c[0] + f * Math.cos(w) * l * .7, c[1] - .09, c[2] + Math.sin(w) * l]; }, (p, t) => G([['Bauchflosse_' + L, glatt(-.05, .3, t)], ['Rumpf', 1 - glatt(-.05, .3, t)]]), f * 3 + 1, { U: 14, u1: .6 });
}
const boden = z => { schnitt(z); return S[0] - S[3] * .96; }, axe = p => G(Object.entries(achsgewicht(p[2])));
faecher(s => { const z = misch(.02, 2.94, s); return [0, boden(z) + .03, z]; }, s => { const z = misch(.02, 2.94, s); return [.02 * Math.sin(s * 23), Math.max(-1.08, boden(z) - .165 * Math.sin(Math.PI * klemme(s * .85 + .1)) ** .6), z + .11]; }, axe, 3, { U: 54, V: 3, u1: 3 });
faecher(s => [0, misch(-.535, -.70, s), 2.97], s => { const w = misch(1.15, -1.15, s); return [.02 * Math.sin(s * 8), -.61 + .27 * Math.sin(w), 3.10 + .43 * Math.cos(w * .75)]; }, p => G([['Schwanzflosse', glatt(2.88, 3.05, p[2])], ['Schwanz_3', 1 - glatt(2.88, 3.05, p[2])]]), 8, { U: 26 });
faecher(s => [0, -.05, misch(-1.36, -1.10, s)], s => [.012, misch(.155, .10, s), misch(-1.20, -.98, s)], (p, t) => G([['Rueckenflosse', t], ['Rumpf', 1 - t]]), 4, { U: 10, u1: .45 });
for (const [f, L] of [[-1, 'L'], [1, 'R']]) {
  const bahn = BARTEL[L];
  const g = s => G([['Kopf', glatt(.12, .04, s)], ['Bartel_' + L, glatt(.04, .12, s) * glatt(.52, .28, s)], ['Bartelspitze_' + L, glatt(.28, .52, s)]]), K = kurve(bahn, 46); seil(N, K, s => .0050 + .038 * (1 - s) ** .78 + .012 * Math.exp(-s / .07), (s) => g(typeof s === 'number' ? s : 0), { seiten: 8, streifen: BA, meter: 1.5, beule: .06, saat: f, farbe: s => { const q = glatt(.05, .42, s), v = misch(.38, 1, q); return [v, v * misch(.90, 1, q), v * misch(.80, 1, q)]; } });
}
/** Kinnfläche von vorn gesucht: Die Kinnbarteln wachsen aus ihr heraus, dick am Ansatz. */
const kinn = (x, y) => { let z = -3.95; while (z < -2.9 && haut(x, y, z) > 0) z += .006; return z; };
for (const [i, [x, l, s]] of [[.31, .46, .13], [.17, .30, .06], [.06, .38, -.03], [-.17, .20, -.03], [-.29, .44, -.08], [-.38, .29, -.08]].entries()) { const y = -.735 - .07 * (x / .5) ** 2, z = kinn(x, y), auf = ([px, py, pz]) => [px, Math.max(-1.13, py), pz + Math.max(0, -1.13 - py) * 1.4], b = .016 * Math.sin(i * 2.4 + 1); seil(N, kurve([[x * .95, y + .03, z + .07], [x, y, z + .006], [x + s * .18, y - l * .13, z - .035], [x + s * .50 + b, y - l * .45, z - .045 + b], [x + s * .85 - b * .4, y - l * .78, z - .01], [x + s * 1.05 + b * .6, y - l, z + .05 - b]].map(auf), 11), t => .0140 * (1 - t) ** .9 + .0014 + .023 * glatt(.24, .05, t), () => G([['Kiefer', 1]]), { seiten: 6, streifen: BA, meter: 2, beule: .05, saat: i + 9, farbe: t => { const v = misch(.50, .92, glatt(.08, .40, t)); return [v, v * .97, v * .92]; } }); }
{ // Lamellen der Kiemenkammer
  for (const [f, L] of [[-1, 'L'], [1, 'R']]) for (let i = 0; i < 9; i++) { const q = i / 8, z = misch(-2.27, -1.50, q), n = 1 + Math.min(4, Math.floor(q * 5)), h = .20 * Math.sqrt(Math.max(.1, 1 - ((z - KAMMER.m[2]) / .50) ** 2)), y = KAMMER.m[1]; band(N, kurve([[f * .39, y + h, z - .04], [f * .475, y + h * .45, z + .02], [f * .485, y - h * .35, z + .04], [f * .41, y - h, z + .01]], 8), t => .070 * Math.sin(Math.PI * klemme(t * .8 + .1)) + .012, () => [f * .55, 0, -.8], () => G([[`Lamelle_${L}_${n}`, .7], ['Rumpf', .3]]), FL, { farbe: [.95, .52, .27], meter: .9, versatz: i * .13 }); }
}
if (HAUTKARTE) { const { farbe } = await bilder(zwei.felder, { farbeQ: 64 }); await writeFile(HAUTKARTE, farbe); console.log(`${HAUTKARTE}: ${(farbe.length / 1024).toFixed(0)} KB`); process.exit(0); }
const hautbild = await bilder(zwei.felder, { farbeQ: 64, normalQ: 46, normalB: 1024, rauB: 512, rauQ: 46 }); console.log(`Haut: ${N.idx.length / 3} Dreiecke, Karten ${Object.values(hautbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB, ${Date.now() - t0} ms`);

// ---- Augen
const augen = netz(); for (const f of [-1, 1]) kugel(augen, [(AUGE[0] + .012) * f, AUGE[1] + .011, AUGE[2] - .005], [.043, .043, .043], n => { const w = Math.hypot(n[1] - .28, n[2] + .30), aus = n[0] * f; return aus < .2 ? [.05, .04, .03] : w < .30 ? [.003, .003, .003] : w < .62 ? [.23, .135, .035] : [.035, .028, .02]; }, G([['Kopf', 1]]), 18, 12);

// ---- Arme: Kern als Abstandsfunktion, darauf Wurzelstränge, Rippen, Stahl
const ARM = [ // rechts gross mit Stahl, links kleiner: Mittellinie am Zielbild, Halbmesser
  { L: 'Filterbogen_R', f: 1, P: [[.60, .10, -1.28], [.90, .50, -1.24], [1.18, .90, -1.22], [1.39, 1.32, -1.26], [1.40, 1.74, -1.40], [1.16, 2.08, -1.58], [.76, 2.25, -1.76], [.32, 2.25, -1.92], [.08, 2.09, -2.04], [-.04, 1.82, -2.10]], R: [.42, .43, .44, .44, .41, .36, .29, .21, .12, .02] },
  { L: 'Filterbogen_L', f: -1, P: [[-.60, .06, -1.50], [-.90, .40, -1.48], [-1.17, .70, -1.46], [-1.36, 1.02, -1.50], [-1.36, 1.32, -1.62], [-1.14, 1.53, -1.76], [-.78, 1.55, -1.90], [-.40, 1.38, -2.00], [-.14, 1.10, -2.06]], R: [.38, .39, .39, .37, .33, .28, .20, .12, .02] },
].map(a => { const n = 26, K = kurve(a.P, n), radius = s => { const q = s * (a.R.length - 1), i = Math.min(a.R.length - 2, Math.floor(q)); return misch(a.R[i], a.R[i + 1], glatt(0, 1, q - i)); }; let u = [0, 0, 1]; const T = K.map((_, i) => einheit(K[Math.min(n, i + 1)].map((v, k) => v - K[Math.max(0, i - 1)][k]))), U = T.map(t => (u = anliegend(u, t))), W = T.map((t, i) => quer(t, U[i])); return { ...a, n, K, T, U, W, radius }; }).map((a, nr) => ({ ...a, M: nr ? [-.74, .78, -2.95] : [.86, 1.28, -2.95] }));
/** Nächste Stelle auf einem Arm: Abstand zur Mittellinie, Lauf 0…1, Winkel um die Achse (0 = +z). */
function amArm(a, p) { let m = 9, s = 0, i0 = 0; for (let i = 0; i < a.n; i++) { const [w, t] = strecke(p, a.K[i], a.K[i + 1]); if (w < m) { m = w; s = (i + t) / a.n; i0 = i; } } const o = p.map((v, k) => v - misch(a.K[i0][k], a.K[i0 + 1][k], s * a.n - i0)), w = Math.atan2(o[0] * a.W[i0][0] + o[1] * a.W[i0][1] + o[2] * a.W[i0][2], o[0] * a.U[i0][0] + o[1] * a.U[i0][1] + o[2] * a.U[i0][2]); const zu = a.M.map((v, k) => v - (p[k] - o[k])); return [m, s, w, i0, (o[0] * zu[0] + o[1] * zu[1] + o[2] * zu[2]) / (Math.hypot(...o) * Math.hypot(...zu) || 1)]; }
const straenge = (w, s) => { const a = Math.abs(Math.sin(w * 2.5 + s * 7 + .8 * rausch(s * 9, w, 1))), b = Math.abs(Math.sin(w * 4 - s * 10 + 1.2 * rausch(s * 7, w, 5))); return Math.max(a ** .7, .85 * b ** .8); };
/** Der Bogen ist zur Mitte und nach vorn ausgehöhlt wie eine Welle: aussen Schale, innen eine dunkle Höhle, aus der die Reusenrippen hängen (`TIEFE`: Anteil am Halbmesser). */
const TIEFE = .74;
const rinne = (innen, s) => glatt(.14, .62, innen) * glatt(.16, .32, s) * glatt(.99, .90, s);
const armform = (x, y, z) => { const a = ARM[x > .0 || (y > 1.85) ? 0 : 1], [m, s, w, , innen] = amArm(a, [x, y, z]), r = a.radius(s) * (1 - TIEFE * rinne(innen, s)); if (m - r > .2) return m - r; return m - r * (.74 + .30 * straenge(w, s)) - .03 * rausch(x * 9, y * 9, z * 9) * glatt(1, .85, s); };
const armgewicht = (x, y, z) => { const a = ARM[x > 0 || y > 1.85 ? 0 : 1], [, s] = amArm(a, [x, y, z]), w = glatt(.03, .22, s); return G([[a.L, w], ['Rumpf', 1 - w]]); };
const arme = verringere(oberflaeche(armform, [-2.30, -.50, -2.60], [4.95, 3.40, 2.15], .031), armform, () => [0, 0, 0], armgewicht, 8200);
/** D1317: rohes, nasses Fleisch: dunkle Fugen, rotbraune Fasern, blasse Sehnen. Vorher las sich der Arm als Holz. */
const RINDE = [[.020, .0105, .0085], [.150, .080, .062], [.56, .440, .350]];
function armstoff(p, n) {
  const a = ARM[p[0] > 0 || p[1] > 1.85 ? 0 : 1], [, s, w, i, innen] = amArm(a, p), st = anliegend(a.T[i], n), k = straenge(w, s), f1 = faserzug(p, st, 26, .035, 7, 2), f2 = faserzug(p, st, 70, .016, 7, 6), fl = rau3(p[0] * 4, p[1] * 4, p[2] * 4), l = klemme(.08 + .56 * k ** 2 + .38 * f1 + .34 * f2);
  let f = mischF(mischF(RINDE[0], RINDE[1], klemme(l * 1.7)), RINDE[2], klemme((l - .56) * 1.7) * klemme(.55 + fl)); const wund = glatt(.02, .42, rau3(p[0] * 2.4 + 5, p[1] * 2.4, p[2] * 2.4) + .28 * fl), sehne = glatt(.62, .86, k) * glatt(.0, .5, f1);
  f = mischF(f, mischF([.095, .030, .025], [.265, .108, .086], klemme(.15 + .7 * k + .3 * f1)), .45 * wund); f = mischF(f, [.56, .43, .345], .55 * wund * sehne); f = mischF(f, [.066, .062, .026], .45 * glatt(.10, .75, n[1]) * glatt(-.30, .25, fl + .35 * f1) * (1 - .6 * wund));
  // Der Platz liegt im Baumschatten: Ohne gerichtetes Licht zeigen nur dunkle Fugen, dass der Arm aus Strängen besteht.
  f = f.map(v => v * (1 - .93 * rinne(innen, s)) * misch(.20, 1.30, glatt(.16, .62, l)));
  return { f: f.map(v => klemme(v)), r: klemme(.30 + .20 * (1 - l) + .08 * f2, .2, .6), h: .021 * l + .005 * f2 };
}
const ba = abwickeln(arme, 1024, { teil: () => [0, 1] });
// Streifen: Fasern (Wurzeln), Elfenbein, Rost, Haut der Rückwand
const elfenbein = (u, v) => { const a = rauP(u * 7, v * 3, 7, 3, 2), l = rauP(u * 5, v * 26, 5, 26, 4), k = rauP(u * 60, v * 9, 60, 9, 7); const m = rauP(u * 13, v * 9, 13, 9, 12), spalt = glatt(.16, .03, Math.abs(l)) * glatt(-.1, .4, m), gruen = glatt(.15, .7, rauP(u * 11, v * 2, 11, 2, 21)); return { f: mischF(mischF(mischF([.74, .615, .405], [.42, .275, .140], klemme(.34 + .9 * a + .45 * m)), [.150, .135, .062], gruen * .50), [.040, .025, .016], klemme(glatt(.40, .78, Math.abs(l)) * .6 + spalt * .8)).map(q => q * (1 + .22 * k)), r: klemme(.30 + .14 * m, .2, .5), h: 2.2 * l + 1.1 * k - 2.6 * spalt }; };
const rost = (u, v) => { const a = rauP(u * 12, v * 4, 12, 4, 3), b = rauP(u * 46, v * 14, 46, 14, 6), k = rauP(u * 150, v * 46, 150, 46, 9), kante = glatt(.42, .5, Math.abs(v - .5)); return { f: mischF(mischF([.070, .038, .027], [.245, .094, .044], klemme(.42 + .7 * a + .4 * b)), [.50, .205, .080], glatt(.30, .85, b) * .65).map(q => q * (1 + .3 * k)).map(q => q * (1 - .3 * kante)), r: klemme(.62 + .2 * a, .4, .9), h: 2.2 * b + 1.2 * k }; };
const wand = (u, v) => { const a = rauP(u * 40, v * 3, 40, 3, 1), b = rauP(u * 90, v * 7, 90, 7, 4), c = rauP(u * 9, v * 4, 9, 4, 8), l = klemme(.42 + .6 * a + .3 * b); return { f: mischF(mischF([.008, .0045, .0035], [.060, .026, .019], l), [.20, .115, .075], glatt(.62, 1, l + .3 * c) * .8), r: .34, h: 4 * l }; };
const b1 = mitFasern(backe(ba, armstoff), 112, { tief: RINDE[0], mitte: RINDE[1], hell: RINDE[2] }), b2 = mitStreifen(b1.felder, 64, elfenbein), b3 = mitStreifen(b2.felder, 96, rost), b4 = mitStreifen(b3.felder, 128, wand);
const befall = ba.netz, KERN = befall.pos.length / 3, v3 = v => b4.v(v), v2 = v => v3(b3.v(v)), v1 = v => v2(b2.v(v)), FASER = b1.streifen.map(v1), BEIN = b2.streifen.map(v2), ROST = b3.streifen.map(v3), WAND = b4.streifen; befall.uv = befall.uv.map((x, i) => (i % 2 ? v1(b1.v(x)) : x));
const ARMLAUF = Float32Array.from({ length: KERN }, (_, i) => { const p = befall.pos.slice(i * 3, i * 3 + 3); return amArm(ARM[p[0] > 0 || p[1] > 1.85 ? 0 : 1], p)[1]; });
befall.col = Array.from({ length: befall.pos.length / 3 }, (_, i) => { const p = befall.pos.slice(i * 3, i * 3 + 3), n = befall.nor.slice(i * 3, i * 3 + 3); let ao = 1; for (const r of [.04, .11]) ao -= .34 * klemme((r - armform(...p.map((v, k) => v + n[k] * r))) / r); const [, s, , , innen] = amArm(ARM[p[0] > 0 || p[1] > 1.85 ? 0 : 1], p), v = klemme(ao, .3, 1) * (1 - .74 * rinne(innen, s)); return [v, v, v]; }).flat();
const armort = (a, s, w, h) => { const q = klemme(s) * a.n, i = Math.min(a.n - 1, Math.floor(q)), t = q - i, r = a.radius(s) * h; return [0, 1, 2].map(k => misch(a.K[i][k], a.K[i + 1][k], t) + (a.U[i][k] * Math.cos(w) + a.W[i][k] * Math.sin(w)) * r); };
/** Winkel um die Achse, dessen Richtung `r` am nächsten liegt. */
const winkel = (a, s, r) => { const i = Math.min(a.n - 1, Math.floor(klemme(s) * a.n)); return Math.atan2(r[0] * a.W[i][0] + r[1] * a.W[i][1] + r[2] * a.W[i][2], r[0] * a.U[i][0] + r[1] * a.U[i][1] + r[2] * a.U[i][2]); };
/** Rückenhöhe im Armraum. */
const ruecken = (x, z) => { schnitt(z * AM + AT); return (S[0] + S[2] * Math.sqrt(Math.max(.02, 1 - Math.min(.98, Math.abs(x) * AM / S[1]) ** 2)) - AH) / AM; }, WASSER = (-.476 - AH) / AM;
/** Tönung eines Strangs: Jeder vierte ist eine blasse Sehne, jeder dritte fast schwarz. */
const ton = (a, b) => { const roh = zwischen(a, b), w = (roh * 977.13) % 1, v = roh * (w < .33 ? .42 : 1), h = w > .75 ? 1.18 : 1; return () => [v * h, v * h * .98, v * h * .95]; };
const SPITZEN = [];
for (const [nr, a] of ARM.entries()) {
  const g = s => { const w = glatt(.03, .22, s); return G([[a.L, w], ['Rumpf', 1 - w]]); };
  // D1317: Die Öffnung des Bogens bleibt frei. Winkel um die Achse zählen ab ihrer Mitte; `aussen` hält jeden Strang auf der Aussenseite, zwischen den beiden Lippen.
  const LIPPE = 1.30, zuMitte = s => einheit(a.M.map((v, k) => v - armort(a, s, 0, 0)[k])), offen = s => winkel(a, s, zuMitte(s)), lippe = s => LIPPE * glatt(.10, .28, s), aussen = (s, d) => offen(s) + klemme(d, lippe(s), 2 * Math.PI - lippe(s));
  /** Vorzeichen der vorderen, dem Blick zugewandten Lippe. */
  const vorn = armort(a, .5, offen(.5) + LIPPE, 1)[2] < armort(a, .5, offen(.5) - LIPPE, 1)[2] ? 1 : -1;
  // Sehnen: wenige dicke, dazwischen dünne, die den Arm umschlingen und stellenweise durchhängen
  for (let i = 0; i < 34; i++) { const grob = i < 4, s0 = grob ? zwischen(0, .30) : zwischen(0, .75) ** 1.5, s1 = Math.min(.97, s0 + (grob ? zwischen(.45, .7) : zwischen(.18, .5))), d0 = LIPPE + (grob ? (i + .5) / 4 : (i * .618034) % 1) * (2 * Math.PI - 2 * LIPPE), dreh = zwischen(-1.7, 1.7), h = grob ? zwischen(.95, 1.05) : zwischen(.98, 1.10), dick = grob ? zwischen(.020, .034) : zwischen(.005, .013), n = grob ? 15 : 12, welle = zwischen(.10, .30), ph = wuerfel() * 6.3, durch = !grob && i % 4 === 0 ? zwischen(.04, .12) : 0;
    const K = Array.from({ length: n }, (_, k) => { const t = k / (n - 1), s = misch(s0, s1, t), A = armort(a, s, aussen(s, d0 + dreh * t + welle * Math.sin(t * 13 + ph)), h * (1 + .07 * Math.sin(t * 21 + ph * 2))); A[1] -= durch * Math.sin(Math.PI * t); return A; });
    seil(befall, K, t => dick * (.35 + .65 * Math.sin(Math.PI * klemme(t * .9 + .08))) * (grob ? 1 + .30 * Math.sin(t * 17 + ph) * Math.sin(t * 7 + i) : 1), t => g(misch(s0, s1, typeof t === 'number' ? t : .5)), { seiten: grob ? 5 : 3, streifen: FASER, meter: .55, farbe: ton(.45, 1.15), beule: grob ? .34 : .2, saat: i + nr * 60 }); }
  // Fleischmatte: flache, ausgefranste Streifen längs des Arms, die sich überlappen und an den Enden ablösen. Sie nehmen der Oberfläche das Glatte.
  for (let i = 0; i < 54; i++) { const s0 = .02 + .74 * ((i * .618034) % 1), l = zwischen(.13, .30), d0 = LIPPE + .1 + ((i * .381966 + .2) % 1) * (2 * Math.PI - 2 * LIPPE - .2), schief = zwischen(-.35, .35), ab = zwischen(.02, .16), B = zwischen(.024, .070), ph = wuerfel() * 6.3, P = Array.from({ length: 7 }, (_, k) => { const t = k / 6, s = s0 + l * (1 - t), A = armort(a, s, aussen(s, d0 + schief * t + .12 * Math.sin(t * 7 + ph)), 1.0 + .05 * Math.sin(t * 9 + ph) + ab * glatt(.55, 1, t)); A[1] -= ab * .9 * glatt(.6, 1, t); return A; }), m = armort(a, s0 + l / 2, 0, 0), n = einheit(P[3].map((v, k) => v - m[k]));
    band(befall, P, t => B * Math.sin(Math.PI * klemme(.12 + .86 * t)) ** .6 + .002, () => n, () => g(s0 + l / 2), [misch(...FASER, (i % 4) / 4), misch(...FASER, (i % 4 + 1) / 4)], { farbe: ton(.40, 1.25)(), meter: .5, versatz: wuerfel() }); }
  // Sehnen des Ansatzes, die über den Rücken greifen
  for (let i = 0; i < 9; i++) { const w = i / 9 * 6.283, A = armort(a, .24, w, 1.0), B = armort(a, .10, w + .2, 1.08), z = -1.4 + zwischen(-.75, .85), x = a.f * zwischen(.16, .58), y = ruecken(x, z), dick = zwischen(.018, .038); seil(befall, kurve([A, B, [misch(B[0], x, .6), misch(B[1], y, .7) + .06, misch(B[2], z, .5)], [x, y + .01, z], [x * .96, y - .07, z + Math.sign(z + 1.4) * .22]], 12), t => dick * (1.1 - .85 * t), t => { const q = typeof t === 'number' ? t : .5; return G([[a.L, .5 * glatt(.3, 0, q)], ['Rumpf', 1 - .5 * glatt(.3, 0, q)]]); }, { seiten: 5, streifen: FASER, meter: .5, farbe: ton(.6, 1.2), beule: .2, saat: i + nr * 50 + 7 }); }
  // Reusenrippen (D1317): Vorn eine freie Reihe an der vorderen Lippe, dahinter eine kürzere, dunklere. Sie hängen lotrecht vor der Höhle, der Bauch zum Schaft, die Spitzen zur Mitte.
  const knochen = (hell = 1) => { const v0 = zwischen(.72, 1.05) * hell, schmutz = zwischen(.18, .50), fleck = wuerfel() * 40; return t => { const q = typeof t === 'number' ? t : .5, k = v0 * misch(.30, 1, glatt(0, schmutz, q)) * (1 - .42 * glatt(.05, .55, rau3(q * 5.5, fleck, 3))), b = klemme(glatt(schmutz + .25, 0, q) + .5 * glatt(0, .5, rau3(q * 4, fleck, 9))); return [k, k * misch(1, .80, b), k * misch(1, .60, b)]; }; }, bein = { seiten: 6, streifen: BEIN, meter: 1.1, beule: .05 }, flaeche = (s, dw) => 1 - TIEFE * rinne(Math.cos(dw), s);
  for (const e of [vorn, -vorn]) { const erste = e === vorn, zahl = (nr ? 8 : 11) - (erste ? 0 : 3); for (let i = 0; i < zahl; i++) { const q = klemme((i + (erste ? 0 : .5) + zwischen(-.24, .24)) / (zahl - .5)), s = misch(.47, .90, q), A = armort(a, s, offen(s) + e * (LIPPE - .06), .90), bruch = i > 1 && wuerfel() < .16, lang = misch(1.06, .50, q ** .9) * (nr ? .74 : 1) * (erste ? 1 : .72) * (bruch ? zwischen(.45, .65) : zwischen(.76, 1.10)), dick = misch(.046, .027, q) * zwischen(.78, 1.15) * (nr ? .88 : 1) * (erste ? 1 : .85), quer2 = zwischen(-.13, .13), O = (hin, tief, vor) => [A[0] - a.f * lang * hin, A[1] - lang * tief, A[2] - lang * (vor + quer2 * tief)];
    if (erste) SPITZEN.push([a.L, O(bruch ? -.02 : .13, 1, -.06)]);
    seil(befall, kurve([A, O(-.09, .22, .05), O(-.13, .50, .06), O(-.06, .80, .02), O(bruch ? -.02 : .13, 1, -.06)], 9), t => dick * (1 + .08 * Math.sin(t * 11 + i)) * (bruch ? 1 - .35 * t : (1 - glatt(.50, 1.04, t)) ** .75) + .003, () => g(s), { ...bein, farbe: knochen(erste ? 1 : .5), beule: .22, saat: i + nr * 30 + e * 3 });
    // Am Ansatz greift Fleisch über den Knochen, dazwischen hängen einzelne Fasern.
    if (erste) for (let j = 0; j < 3; j++) { const l = lang * zwischen(.14, .34), x = (j - 1) * dick * .9, V = O(-.05, .10, .06); band(befall, [[A[0] + x * 1.6, A[1] + .05, A[2] - dick * .5], [V[0] + x * 1.2, V[1], V[2] - dick * .85], [A[0] + x * .8 + a.f * l * .30, A[1] - l, A[2] - lang * .05 - dick * .80]], t => dick * misch(1.9, .25, t), () => [0, .1, -1], () => g(s), [misch(...FASER, j / 4), misch(...FASER, (j + 1) / 4)], { farbe: ton(.55, 1.1)(), meter: .5, versatz: wuerfel() }); }
    if (erste && i % 2) { const F0 = armort(a, klemme(s + .02), offen(s) + e * (LIPPE - .02), .92), l = zwischen(.25, .62); seil(befall, kurve([F0, [F0[0] + zwischen(-.03, .03), F0[1] - l * .5, F0[2] - .03], [F0[0] + zwischen(-.05, .05), F0[1] - l, F0[2]]], 5), t => .007 * (1.1 - .8 * t), () => g(s), { seiten: 3, streifen: FASER, meter: .5, farbe: ton(.5, 1), beule: .3, saat: i }); } } }
  // Bügel und Spanten am Schaft: Der grosse Bügel folgt der vorderen Lippe vom Dach bis zur Schulter, dahinter liegen gleichlaufende Spanten frei vor der Höhlenwand und laufen unten zusammen.
  for (let i = 0; i < 7; i++) { const d0 = vorn * (LIPPE + .02 - .37 * i), s1 = .66 - .014 * i, s0 = .11 + .020 * i, hd = i ? zwischen(.72, 1.05) : 1.5, P = Array.from({ length: 9 }, (_, k) => { const t = k / 8, s = misch(s1, s0, t), d = misch(d0, vorn * .75, .62 * t * t), b = Math.sin(Math.PI * t); return armort(a, s, offen(s) + d, (i ? flaeche(s, d) + .10 + .20 * b : .98 + .12 * b)); });
    seil(befall, kurve(P, 16), t => .036 * hd * (1 + .07 * Math.sin(t * 13 + i * 2)) * (nr ? .86 : 1) * (.45 + .55 * glatt(0, .30, t)) * (1 - .72 * glatt(.60, 1, t)), t => g(misch(s1, s0, typeof t === 'number' ? t : .5)), { ...bein, farbe: knochen(i ? misch(.95, .5, i / 6) : 1.05), beule: .20, saat: i + nr * 30 + 71 }); }
  // Hängendes Wurzelwerk, nur an der Aussenseite: Büschel, deren Stränge versetzt ansetzen, sich queren und in wenigen Spitzen zusammenlaufen
  for (let b = 0; b < 9; b++) {
    const sm = zwischen(.14, .88), wm = winkel(a, sm, [a.f, -.45, zwischen(-.2, .9)]), M0 = armort(a, sm, wm, .9), frei = M0[1] - WASSER, lang = Math.min(frei, zwischen(.16, .50) * (sm < .5 ? 1.5 : 1)), sp = [M0[0] + a.f * zwischen(-.06, .12), M0[1] - lang, M0[2] + zwischen(-.10, .18)]; if (lang < .1) continue;
    for (let i = 0; i < 6; i++) { const s = klemme(sm + zwischen(-.07, .07), .08, .96), A = armort(a, s, wm + zwischen(-.45, .45), .93), l = zwischen(.45, 1.08), E = [0, 1, 2].map(k => misch(A[k], sp[k], k === 1 ? l : l * .75)), w = zwischen(.03, .11), ph = wuerfel() * 6.3, B = i ? zwischen(.008, .022) : zwischen(.022, .042);
      band(befall, kurve([0, .22, .46, .72, 1].map(t => [misch(A[0], E[0], t) + w * Math.sin(ph + t * 5.2) * t * (1.2 - t) * 2, misch(A[1], E[1], t), misch(A[2], E[2], t) + w * Math.cos(ph * 1.7 + t * 4.4) * t * (1.2 - t) * 2]), 8), t => B * (1.15 - t) + .003, () => [a.f * Math.cos(ph) * .8, .1, Math.sin(ph) - .3], () => g(s), [misch(...FASER, (i % 4) / 4), misch(...FASER, (i % 4 + 1) / 4)], { farbe: ton(.45, 1.15)(), meter: .5, versatz: wuerfel() }); }
  }
  // Vorhang: Von der Aussenseite hängen nasse Strähnen lotrecht herab, die meisten enden über dem Wasser. Zwischen ihnen bleibt der schlanke Unterarm zu sehen.
  for (let b = 0; b < 13; b++) { const s = misch(.20, .60, (b % 7 + zwischen(.15, .85)) / 7), w = winkel(a, s, [a.f, -.25, [-.45, .5][b % 2] + zwischen(-.3, .3)]), fuss = [zwischen(-.09, .06) * a.f, zwischen(-.10, .10)], tiefe = b % 3 ? zwischen(.35, .75) : 1;
    for (let i = 0; i < 5; i++) { const A = armort(a, klemme(s + (i ? zwischen(-.045, .045) : 0), .08, .7), w + (i ? zwischen(-.25, .25) : 0), i ? 1 : .93), o = inHaltung([[a.L, 1]], T(A)), unten = misch(o[1], Math.max(-.24, grund(o[0]) - .03), tiefe * (i ? zwischen(.6, 1) : 1)), B = i ? zwischen(.014, .042) : zwischen(.045, .085), ph = wuerfel() * 6.3, weit = zwischen(.015, .055), zusammen = i ? .75 : 1; if (o[1] - unten < .15) continue;
      const gw = t => { const q = .35 * glatt(.3, 1, t); return [[a.L, 1 - q], ['Rumpf', q]]; }, P = Array.from({ length: 8 }, (_, k) => { const t = k / 7, z = glatt(0, .9, t) * zusammen; return TZU(zurueck(gw(t), [o[0] + fuss[0] * z + weit * t * Math.sin(ph + t * 6), misch(o[1], unten, t), o[2] + fuss[1] * z + weit * t * Math.cos(ph * 1.7 + t * 5)])); }); let k = 0;
      band(befall, P, t => B * (i ? 1.1 - 1.04 * t : 1 - .84 * t ** 1.5) * misch(.6, 1, glatt(0, .12, t)), () => [a.f * (.45 + .4 * Math.sin(ph)), .1, -.72], () => G(gw(k++ / 7)), i ? [misch(...FASER, (i % 4) / 4), misch(...FASER, (i % 4 + 1) / 4)] : FASER, { farbe: ton(i ? .5 : .34, i ? 1.15 : .6)(), meter: .5, versatz: wuerfel() }); } }
  // Fruchtkörper des Befalls: Stecknadeln in kleinen Gruppen am Dach des Bogens, die Köpfe in der Signalfarbe. Nur Punkte, nie Flächen; `welswasser.ts` lässt sie leuchten.
  for (let b = 0; b < (nr ? 5 : 7); b++) { const sm = misch(.40, .90, (b + zwischen(.2, .8)) / (nr ? 5 : 7)), wm = winkel(a, sm, a.M.map((v, k) => v - armort(a, sm, 0, 0)[k])) + zwischen(-1.1, 1.1);
    for (let i = 0; i < 4; i++) { const s = klemme(sm + zwischen(-.03, .03)), w = wm + zwischen(-.28, .28), A = armort(a, s, w, .74 * flaeche(s, w - winkel(a, s, zuMitte(s)))), m = armort(a, s, 0, 0), aus = einheit(A.map((v, k) => v - m[k])), l = zwischen(.10, .19), r = zwischen(.005, .010), E = [A[0] + aus[0] * l, A[1] + aus[1] * l - .02, A[2] + aus[2] * l]; seil(befall, kurve([A, [misch(A[0], E[0], .6), misch(A[1], E[1], .5) + .015, misch(A[2], E[2], .6)], E], 3), t => .006 - .002 * t, () => g(s), { seiten: 3, streifen: BEIN, meter: 1, farbe: () => [.8, .78, .7] }); perle(E, r, g(s)); } }
}
{ // Rückwand: Hautsegel zwischen den Armen, oben eingerissen
  const U = 26, V = 9, ab = befall.pos.length / 3, P = []; for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) { const s = u / U, t = v / V, x = misch(-1.42, 1.72, s), bogen = 4 * s * (1 - s), oben = misch(1.30, 1.95, s) - .34 * bogen ** .7 + .10 * rau3(s * 9, 2, 4) + .05 * rau3(s * 31, 7, 4), z = -1.42 + .85 * bogen ** .8; const y0 = ruecken(klemme(x, -.54, .54), z) - .10; P.push([misch(klemme(x, -.54, .54), x, glatt(0, .55, t)) + .04 * rau3(s * 8, t * 4, 1), misch(y0, Math.max(y0 + .1, oben), t), z + .10 * rau3(s * 7, t * 3, 9) + .12 * t]); }
  P.forEach((p, i) => { const u = i % (U + 1), v = (i - u) / (U + 1), a = P[v * (U + 1) + Math.min(U, u + 1)], b = P[v * (U + 1) + Math.max(0, u - 1)], c = P[Math.min(V, v + 1) * (U + 1) + u], e = P[Math.max(0, v - 1) * (U + 1) + u], s = u / U, h = misch(.16, .72, v / V), r = glatt(.6, 1, s) * v / V, l = glatt(.4, 0, s) * v / V; eckeUV(befall, p, einheit(quer(a.map((x, k) => x - b[k]), c.map((x, k) => x - e[k]))), [h, h, h], G([['Filterbogen_R', r], ['Filterbogen_L', l], ['Rumpf', 1 - r - l]]), [s * 1.0, misch(WAND[1], WAND[0], v / V)]); if (u < U && v < V) { const o = ab + i; befall.idx.push(o, o + 1, o + U + 1, o + 1, o + U + 2, o + U + 1); } });
  const rand = P.slice(V * (U + 1)); for (let j = 0; j < 3; j++) seil(befall, rand.map((p, i) => [p[0], p[1] + .03 * Math.sin(i * 1.3 + j * 2), p[2] + .04 * Math.cos(i * .9 + j * 2)]), t => .013 + .007 * Math.sin(t * 9 + j), t => { const s = typeof t === 'number' ? t : .5, r = glatt(.6, 1, s), l = glatt(.4, 0, s); return G([['Filterbogen_R', r], ['Filterbogen_L', l], ['Rumpf', 1 - r - l]]); }, { seiten: 5, streifen: FASER, meter: .5, farbe: ton(.6, 1), beule: .25, saat: j + 90 });
}
{ // Stahl vom Wehr: Träger auf dem grossen Arm, Schellen, Nieten; am kleinen zwei Laschen
  const rahmen = (a, s, h) => { const w = winkel(a, s, [a.f * misch(1, .15, glatt(.35, .7, s)), misch(.1, 1, glatt(.3, .6, s)), -.62]), m = armort(a, s, w, h), aus = einheit(m.map((v, k) => v - armort(a, s, 0, 0)[k])), i = Math.min(a.n - 1, Math.floor(s * a.n)); return { m, aus, T: a.T[i], q: quer(a.T[i], aus) }; };
  const a = ARM[0], g = () => G([[a.L, 1]]), n = 26, L = Array.from({ length: n + 1 }, (_, i) => { const s = misch(.33, .90, i / n), r = rahmen(a, s, 1.20); return { ...r, b: .085 * misch(1, .62, i / n), s }; });
  for (const seite of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ab = befall.pos.length / 3; L.forEach((r, i) => { for (const e of [-1, 1]) { const y = seite[0] ? seite[0] * .026 : e * .026, x = seite[0] ? e * r.b : seite[1] * r.b, no = seite[0] ? r.aus.map(v => v * seite[0]) : r.q.map(v => v * seite[1]); eckeUV(befall, r.m.map((v, k) => v + r.aus[k] * y + r.q[k] * x), no, [1, 1, 1], g(), [i / n * 1.6, seite[0] ? misch(...ROST, (e + 1) / 2) : ROST[0]]); } if (i < n) { const o = ab + i * 2; if (seite[0] - seite[1] > 0) befall.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); else befall.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }); }
  for (const e of [-1, 1]) for (const j of [0, 1]) { const ab = befall.pos.length / 3; L.forEach((r, i) => { for (const c of [0, 1]) eckeUV(befall, r.m.map((v, k) => v + r.q[k] * e * (r.b + (j ? .012 : 0)) + r.aus[k] * (c ? .085 : -.05)), r.q.map(v => v * (j ? 1 : -1) * e), [.9, .9, .9], g(), [i / n * 1.6, misch(...ROST, c)]); if (i < n) { const o = ab + i * 2; befall.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }); }
  // Schellen: Flachstahl, der sich um den Arm legt, verschieden weit herumreicht und an den Enden aufgebogen ist, je Ende eine Niete
  const schelle = (a, s, h, breit, bogen, schief) => { const w0 = winkel(a, s, rahmen(a, s, 1).aus), n = 7, ab = befall.pos.length / 3, gs = G([[a.L, 1]]), dick = .018, R = Array.from({ length: n + 1 }, (_, k) => { const t = k / n * 2 - 1, w = w0 + t * bogen, auf = h + .10 * Math.abs(t) ** 6, m = armort(a, klemme(s + schief * t), w, auf), i = Math.min(a.n - 1, Math.floor(s * a.n)), aus = einheit(m.map((v, j) => v - armort(a, klemme(s + schief * t), 0, 0)[j])); return { m, aus, T: a.T[i] }; });
    for (const [o0, b0, o1, b1, no] of [[1, -1, 1, 1, r => r.aus], [1, 1, -1, 1, r => r.T], [-1, -1, 1, -1, r => r.T.map(v => -v)]]) { const e0 = befall.pos.length / 3; R.forEach((r, k) => { for (const [o, b, v] of [[o0, b0, 0], [o1, b1, 1]]) eckeUV(befall, r.m.map((x, j) => x + r.aus[j] * o * dick + r.T[j] * b * breit), no(r), [1, 1, 1], gs, [k / n * .5 + s, misch(...ROST, v)]); if (k < n) { const o = e0 + k * 2; befall.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }); }
    for (const r of [R[1], R[n - 1]]) kugelUV(r.m.map((v, j) => v + r.aus[j] * dick), .024, gs); };
  for (const [s, bogen, schief] of [[.40, .62, .012], [.53, .50, -.016], [.66, .66, .010], [.79, .55, -.012]]) schelle(a, s, 1.24, .062 * (1 - .4 * (s - .4)), bogen, schief);
  for (const r of L.filter((_, i) => i % 2)) for (const e of [-1, 1]) kugelUV(r.m.map((v, k) => v + r.aus[k] * .030 + r.q[k] * e * r.b * .68), .017, g());
  schelle(ARM[1], .56, 1.09, .055, .72, .02); schelle(ARM[1], .74, 1.10, .046, .60, -.02);
}
function perle(m, r, g) { const ab = befall.pos.length / 3; for (let v = 0; v <= 3; v++) for (let u = 0; u <= 5; u++) { const a = v / 3 * Math.PI, b = u / 5 * 6.283, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; eckeUV(befall, m.map((x, k) => x + n[k] * r), n, [.62, .82, .89], g, [.3, misch(...BEIN, .5)]); if (v < 3 && u < 5) { const q = ab + v * 6 + u; befall.idx.push(q, q + 1, q + 6, q + 1, q + 7, q + 6); } } }
function kugelUV(m, r, g) { const ab = befall.pos.length / 3; for (let v = 0; v <= 3; v++) for (let u = 0; u <= 6; u++) { const a = v / 3 * Math.PI, b = u / 6 * 6.283, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; eckeUV(befall, m.map((x, k) => x + n[k] * r), n, [1.1, 1.1, 1.1], g, [u / 40, misch(...ROST, .4 + v / 15)]); if (v < 3 && u < 6) { const q = ab + v * 7 + u; befall.idx.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); } } }
/** Wasser am Körper (`src/world/welswasser.ts`): Spanten des Rumpfs mit ihren Gelenken, Ansatzpunkte der Fäden in den Bögen. */
const rund3 = v => Math.round(v * 1e3) / 1e3, wasser = { spanten: [], gelenke: [], faeden: [], stroeme: [] };
for (let i = 0; i <= 43; i++) {
  const z = misch(-3.80, ENDEZ, (i / 43) ** 1.25), [cy, rx, o, u] = (schnitt(z), S), m = ENDE([0, cy, z]), e = 2 + .45 * glatt(-1.6, -2.7, z);
  // Halbe Breite an der fertigen Haut gemessen, oben und unten getrennt (mittlerer von drei Werten): Lippen und Kiemendeckel stehen über den glatten Bauplan vor.
  const [oben, unten] = [[.25, .5, .7], [-.25, -.5, -.7]].map(l => rx * klemme(l.map(t => { const dy = t * (t > 0 ? o : u); let x = .80; while (x > 0 && haut(x, cy + dy, z) > 0) x -= .006; return x / (rx * (1 - Math.abs(t) ** e) ** (1 / e)); }).sort((a, b) => a - b)[1], .5, 2.5));
  const [b, h] = kopfmass(z); wasser.spanten.push([m[2], m[1], oben * GROSS * b, o * GROSS * h, u * GROSS * h, e, unten * GROSS * b].map(rund3)); wasser.gelenke.push(Object.entries(achsgewicht(z)).filter(([, w]) => w > .004).map(([n, w]) => [n, rund3(w)])); }
for (let i = 0; i < 56; i++) { const a = ARM[i % 5 < 3 ? 0 : 1], s = zwischen(.34, .95), aussen = i % 3 === 0; wasser.faeden.push([a.L, ...ENDE(T(armort(a, s, winkel(a, s, aussen ? [a.f, -.5, zwischen(-.5, .5)] : [0, -1, zwischen(-.9, .3)]), .92))).map(rund3), rund3(zwischen(1.2, 3.4))]); }
// D1319, nur im Staubecken: breite Abläufe von der Aussenseite und der vorderen Lippe der Bögen, dazu ein Faden an jeder Rippenspitze. Wo sie ansetzen, sammelt sich das Wasser aus der Matte.
for (const [nr, a] of ARM.entries()) for (let i = 0; i < (nr ? 11 : 13); i++) { const aussen = i % 2 === 0, k = (i >> 1) / (nr ? 5 : 6), s = aussen ? misch(.24, .62, k) + zwischen(-.02, .02) : misch(.46, .90, k) + zwischen(-.03, .03), w = aussen ? winkel(a, s, [a.f, -.10, [-1.1, .3, -.8, -1.3, .5, -.9, -.4][i >> 1]]) : winkel(a, s, [0, .35, -1]); wasser.stroeme.push([a.L, ...ENDE(T(armort(a, s, w, aussen ? 1.14 : 1.04))).map(rund3), 3.6, rund3(aussen ? zwischen(.10, .22) : zwischen(.03, .08))]); }
for (const [L, p] of SPITZEN) wasser.stroeme.push([L, ...ENDE(T(p)).map(rund3), 3.4, 0]);
/** Umlaufsinn nach den Eckennormalen: Beidseitige Flächen dreht der Lader sonst gegen das Licht. */
const richteAus = n => { let k = 0; for (let t = 0; t < n.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(j => n.idx[t + j] * 3), e = [0, 1, 2].map(j => n.pos[b + j] - n.pos[a + j]), f = [0, 1, 2].map(j => n.pos[c + j] - n.pos[a + j]), m = quer(e, f); let q = 0; for (const i of [a, b, c]) for (let j = 0; j < 3; j++) q += m[j] * n.nor[i + j]; if (q < 0) { [n.idx[t + 1], n.idx[t + 2]] = [n.idx[t + 2], n.idx[t + 1]]; k++; } } return k; };
console.log(`${richteAus(befall)} + ${richteAus(N)} Dreiecke gewendet`);
const pilzbild = await bilder(b4.felder, { farbeQ: 62, normalQ: 40, rauB: 512, rauQ: 46 });
console.log(`Befall: ${befall.idx.length / 3} Dreiecke, Karten ${Object.values(pilzbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB, ${Date.now() - t0} ms`);

// ---- Datei
const elter = wurzel.listNodes().find(k => k.getMesh()).getParentNode() ?? wurzel.listScenes()[0]; for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); } for (const t of wurzel.listTextures()) t.dispose(); for (const m of wurzel.listMaterials()) m.dispose();
console.log(`${ruhespuren(wurzel)} ruhende Spuren entfernt`);
for (let i = 0; i < befall.pos.length; i += 3) T(befall.pos.slice(i, i + 3)).forEach((v, k) => { befall.pos[i + k] = v; });
for (const n of [N, augen]) for (let i = 0; i < n.pos.length; i += 3) { const [x, y, z] = n.pos.slice(i, i + 3); if (z > 2.4) continue; const [b, h] = kopfmass(z), [b2, h2] = kopfmass(z + 1e-3), nx = n.nor[i] / b, ny = n.nor[i + 1] / h; einheit([nx, ny, n.nor[i + 2] - nx * x * (b2 - b) * 1e3 - ny * (y - ACHSE) * (h2 - h) * 1e3]).forEach((v, k) => { n.nor[i + k] = v; }); }
for (const n of [N, augen, befall]) for (let i = 0; i < n.pos.length; i += 3) ENDE(n.pos.slice(i, i + 3)).forEach((v, k) => { n.pos[i + k] = v; });
// ---- Kampf (D1024): Bewegungen zu `content/regentenkampf/flussvater.json`. Der Treffer liegt genau am Ende der Ansage. Alle Drehungen sind
// Drehvektoren im Raum des Körpers (Radiant; +x hebt den Kopf und legt einen Arm nach hinten, −z kippt ihn nach rechts), dazugesetzt zur Wehrhaltung.
/** Ansage, Treffer, Ausklang in Sekunden, aus den Kampfdaten gelesen: Nach einer Änderung dort diese Datei neu bauen. */
const REGELN = JSON.parse(await readFile('content/regentenkampf/flussvater.json', 'utf8')), ZEIT = Object.fromEntries(REGELN.schlaege.map(s => [s.move, [s.vorlauf, s.aktiv, s.erholung]])), kampf = {}, fall = {};
const VERLAUF = { s: q => q * q * (3 - 2 * q), /** Fall: gleichmässig beschleunigt bis zum Aufschlag. */ f: q => q * q, /** Ausrollen */ a: q => 1 - (1 - q) ** 2 };
const spurwert = (S, t) => { let i = 1; while (i < S.length - 1 && t > S[i][0]) i++; const a = S[i - 1], b = S[i], e = VERLAUF[b[2] ?? 's'](klemme((t - a[0]) / (b[0] - a[0]))); return a[1].map((v, k) => v + (b[1][k] - v) * e); };
const plus = (...l) => [0, 1, 2].map(k => l.reduce((s, v) => s + v[k], 0));
/** Ein Arm fällt um `w` in die Richtung `grad` (0 = nach vorn, 90 = nach rechts). */
const faellt = (grad, w) => [-Math.cos(grad / 57.296) * w, 0, -Math.sin(grad / 57.296) * w];
/** Ecken des Armkerns oberhalb der Schulter; der Ansatz steht immer im Wasser. */
const armecken = Object.fromEntries(['Filterbogen_R', 'Filterbogen_L'].map(n => { const l = []; for (let i = 0; i < KERN; i += 3) { const p = befall.pos.slice(i * 3, i * 3 + 3); if (ARMLAUF[i] > .36 && (p[0] > 0 || p[1] > ENDE(T([0, 1.85, 0]))[1] ? 'Filterbogen_R' : 'Filterbogen_L') === n) l.push(new Vector3(...p)); } return [n, l]; }));
/** Fallwinkel, bei dem der Arm auf Ufer oder Wasser schlägt; `D` ist die Haltung des Körpers dabei. */
function aufschlag(name, grad, D, tiefer = .08) { let a = 0, b = 2.2; for (let i = 0; i < 18; i++) { const w = (a + b) / 2, M = lage({ ...D, [name]: faellt(grad, w) })[name].multiply(BINDE[name]); let m = 9; for (const p of armecken[name]) { const q = p.clone().applyMatrix4(M); m = Math.min(m, q.y - Math.max(PEGEL.get(GRUND), grund(q.x))); } if (m > -tiefer) a = w; else b = w; } return a; }
/** Ecken an Kopf und Kiefer mit den Kinnbarteln: Damit taucht kein Schlag das Kinn unter das Bett. */
const kopfecken = []; for (let i = 0; i < N.pos.length / 3; i++) { let b = 0; for (let k = 1; k < 4; k++) if (N.we[i * 4 + k] > N.we[i * 4 + b]) b = k; const n = gelenke[N.jo[i * 4 + b]].getName(); if ((n === 'Kopf' || n === 'Kiefer') && N.pos[i * 3 + 1] < -.55) kopfecken.push([n, new Vector3(...N.pos.slice(i * 3, i * 3 + 3))]); }
/** Der Beckengrund liegt im Raum des Tiers bei −1,39 m. Im Bach ohne Becken (−1,1 m) reicht das Kinn beim Klärstrom 19 cm darunter, in der Betäubung der rechte Bogen 25 cm. */
const KINNTIEF = -1.19;
/** Grösste Neigung des Vorderleibs nach unten bis `w`, bei der das Kinn über dem Bett bleibt. */
function senke(w, kopf = NULL, roll = 0) { let a = 0, b = w; const tief = x => { const W = lage({ Rumpf: [-x, 0, roll], Kopf: kopf }), M = { Kopf: W.Kopf.clone().multiply(BINDE.Kopf), Kiefer: W.Kiefer.clone().multiply(BINDE.Kiefer) }; let m = 9; const q = new Vector3(); for (const [n, p] of kopfecken) m = Math.min(m, q.copy(p).applyMatrix4(M[n]).y); return m; }; if (tief(w) > KINNTIEF) return w; for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (tief(c) > KINNTIEF) a = c; else b = c; } return a; }
/** Clip aus Spuren: Barteln und Bartelspitzen folgen dem Kopf verzögert, der Schwanz bleibt auf dem Bett liegen. */
function schlag(name, zeiten, spuren, zittern = () => ({}), takt = 20) {
  const T = zeiten.reduce((s, v) => s + v, 0), marken = new Set([0, T]); for (const S of Object.values(spuren)) for (const [t] of S) marken.add(Math.min(T, t)); for (let i = 1; i < T * takt; i++) if (![...marken].some(m => Math.abs(m - i / takt) < .018)) marken.add(i / takt);
  const zeit = [...marken].sort((a, b) => a - b), puffer = wurzel.listBuffers()[0], neu = d.createAnimation(name), ein = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from(zeit)), H = t => plus(spurwert(spuren.Rumpf ?? [[0, NULL], [T, NULL]], t), spurwert(spuren.Kopf ?? [[0, NULL], [T, NULL]], t));
  const folge = []; { let a = [...NULL], b = [...NULL], j = 0; for (let i = 0; i <= T * 240 + 1; i++) { const t = i / 240, h = H(Math.min(T, t)); a = a.map((v, k) => v + (h[k] - v) / 240 / .16); b = b.map((v, k) => v + (a[k] - v) / 240 / .20); while (j < zeit.length && zeit[j] <= t + 1e-6) { folge.push([a.map((v, k) => (v - h[k]) * .9), b.map((v, k) => (v - a[k]) * .8)]); j++; } } }
  const aus = t => 1 - glatt(T - .25, T, t), D = zeit.map((t, i) => { const o = Object.fromEntries(Object.entries(spuren).map(([n, S]) => [n, spurwert(S, t)])), z = zittern(t), rumpf = o.Rumpf ?? NULL, [f1, f2] = folge[i];
    for (const [n, v] of Object.entries(z)) o[n] = plus(o[n] ?? NULL, v); o.Schwanz_1 = plus(o.Schwanz_1 ?? NULL, [-rumpf[0], -rumpf[1] * .6, -rumpf[2] * .8]);
    o.Bartel_R = plus(o.Bartel_R ?? NULL, [0, 0, 2.6 * Math.max(0, -rumpf[0])]); for (const L of ['L', 'R']) { o['Bartel_' + L] = plus(o['Bartel_' + L] ?? NULL, f1.map(v => v * aus(t))); o['Bartelspitze_' + L] = plus(o['Bartelspitze_' + L] ?? NULL, f2.map(v => v * aus(t))); } return o; });
  // Nur bewegte Gelenke tragen Spuren: Das Spiel legt den Schlag als Zusatz auf die laufende Wehrhaltung, er atmet dabei weiter.
  for (const n of new Set(D.flatMap(o => Object.keys(o)))) { let vor = null; const werte = D.flatMap(o => { const q = inRaum(n, o[n] ?? NULL); if (vor && vor.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); vor = q; return q.toArray(); });
    const s = d.createAnimationSampler().setInput(ein).setOutput(d.createAccessor().setBuffer(puffer).setType('VEC4').setArray(Float32Array.from(werte))).setInterpolation('LINEAR'); neu.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(gelenke[NR[n]]).setTargetPath('rotation').setSampler(s)); }
  kampf[name] = zeiten;
}
const paar = f => ({ Filterbogen_R: f(1), Filterbogen_L: f(-1) }), deckel = l => Object.fromEntries([['R', 1], ['L', -1]].map(([L, f]) => ['Kiemendeckel_' + L, l.map(([t, w, a]) => [t, [0, w * f, 0], a])]));
const maul = l => l.map(([t, w, a]) => [t, [-w, 0, 0], a]);
// Wehrschlag: Er holt zur Gegenseite aus und hält den Arm oben, bis 0,56 s vor dem Aufschlag: So lange fällt er unter seinem Gewicht. Dann fällt ein Arm seitlich auf das Ufer. Rechts und links; nach hinten schlägt der Schwanz.
for (const f of [1, -1]) { const L = f > 0 ? 'R' : 'L', M = f > 0 ? 'L' : 'R', rumpf = [-.03, 0, -.09 * f], tafelFuer = boden => { GRUND = boden; const t = [25, 50, 75, 100, 125].map(q => [q, rund3(aufschlag('Filterbogen_' + L, q * f, { Rumpf: rumpf }, .22))]); GRUND = BECKEN; return t; }, tafel = tafelFuer(BECKEN), bach = tafelFuer(BACH), w = aufschlag('Filterbogen_' + L, 70 * f, { Rumpf: rumpf }, .22), F = q => faellt(70 * f, q), [v, a, e] = ZEIT.wehrschlag, T = v + a + e, H = v - .56; for (const z of [...tafel, ...bach]) z[1] = rund3(Math.min(z[1], w * 1.4)); fall[L] = { w: rund3(w), tafel, bach }; console.log(`Wehrschlag_${L}: Fall um ${(w * 57.3).toFixed(0)}°, je Richtung ${tafel.map(([q, x]) => `${q}°: ${(x * 57.3).toFixed(0)}`).join(', ')}`);
  const holt = f > 0 ? .40 : .34; schlag('Wehrschlag_' + L, ZEIT.wehrschlag, { Rumpf: [[0, NULL], [.42, [.02, 0, .045 * f]], [H, [.024, 0, .052 * f]], [v, rumpf, 'f'], [T - .55, [-.02, 0, -.055 * f]], [T, NULL]], Kopf: [[0, NULL], [.42, [.02, .05 * f, 0]], [H, [.02, .05 * f, 0]], [v, [0, -.10 * f, 0], 'f'], [T - .5, [0, -.08 * f, 0]], [T, NULL]],
    ['Filterbogen_' + L]: [[0, NULL], [.42, plus(F(-holt), [.06, 0, 0])], [H, plus(F(-holt * 1.06), [.06, 0, 0])], [v, F(w), 'f'], [v + .05, F(w - .035), 'a'], [v + a, F(w), 'f'], [v + a + .22, F(w)], [T, NULL]], ['Filterbogen_' + M]: [[0, NULL], [.42, faellt(-70 * f, .17)], [v, faellt(-70 * f, .10)], [T - .5, faellt(-70 * f, .10)], [T, NULL]],
    Kiefer: maul([[0, 0], [.4, .03], [v, .13, 'f'], [v + .3, .05], [T, 0]]), ...deckel([[0, 0], [.4, .16], [v, .04], [T - .4, .10], [T, 0]]) }); }
{ const [v, a, e] = ZEIT.wehrschlag, T = v + a + e, S = q => [[0, NULL], [.50, [-q, 0, 0]], [v - .35, [-q * 1.04, 0, 0]], [v, NULL, 'f'], [v + .07, [-q * .10, 0, 0], 'a'], [v + a, NULL, 'f'], [T, NULL]];
  schlag('Wehrschlag_S', ZEIT.wehrschlag, { Rumpf: [[0, NULL], [.42, [.03, 0, 0]], [v, [-.03, 0, 0], 'f'], [T - .4, [-.02, 0, 0]], [T, NULL]], Schwanz_1: S(.06), Schwanz_2: S(.11), Schwanz_3: S(.14), Schwanzflosse: [[0, NULL], [.32, [.10, 0, 0]], [.55, [-.16, 0, 0]], [v - .1, [.14, 0, 0]], [v, NULL, 'f'], [T, NULL]], ...paar(f => [[0, NULL], [.42, [-.10, 0, 0]], [v, [.12, 0, 0], 'f'], [T - .4, [.08, 0, 0]], [T, NULL]]), Kiefer: maul([[0, 0], [v, .10, 'f'], [v + .3, .03], [T, 0]]), ...deckel([[0, 0], [.42, .14], [v, .03], [T, 0]]) }); }
{ // Stauwelle: Er zieht Wasser ein, hebt den Vorderleib und die Arme nach hinten, dann fällt alles zugleich nach vorn.
  const [v, a, e] = ZEIT.stauwelle, T = v + a + e, tauch = senke(.25, [-.03, 0, 0]), rumpf = [-tauch, 0, 0], w = Object.fromEntries([1, -1].map(f => [f, aufschlag(f > 0 ? 'Filterbogen_R' : 'Filterbogen_L', 35 * f, { Rumpf: rumpf })])); console.log(`Stauwelle: Fall um ${(w[1] * 57.3).toFixed(0)}° und ${(w[-1] * 57.3).toFixed(0)}°`);
  schlag('Stauwelle', ZEIT.stauwelle, { Rumpf: [[0, NULL], [.66, [.09, 0, 0]], [.76, [.09, 0, 0]], [v, rumpf, 'f'], [v + .08, [-tauch * .95, 0, 0], 'a'], [v + a, rumpf, 'f'], [v + a + .5, [-tauch * .96, 0, 0]], [T, NULL]], Kopf: [[0, NULL], [.66, [.05, 0, 0]], [.76, [.05, 0, 0]], [v, [-.03, 0, 0], 'f'], [v + .6, [-.02, 0, 0]], [T, NULL]],
    ...paar(f => [[0, NULL], [.66, faellt(35 * f, -.34)], [.76, faellt(35 * f, -.34)], [v, faellt(35 * f, w[f]), 'f'], [v + .06, faellt(35 * f, w[f] - .03), 'a'], [v + a, faellt(35 * f, w[f]), 'f'], [v + a + .35, faellt(35 * f, w[f])], [T, NULL]]),
    Kiefer: maul([[0, 0], [.80, .20], [1.18, .20], [v, 0, 'f'], [T, 0]]), ...deckel([[0, 0], [1.2, 0], [v, .30, 'f'], [v + .5, .22], [T, 0]]), Bartel_R: [[0, NULL], [.85, [.22, 0, .10]], [v, [.06, 0, 0], 'f'], [T, NULL]], Bartel_L: [[0, NULL], [.85, [.22, 0, 0]], [v, [-.10, 0, 0], 'f'], [T, NULL]] }); }
{ // Schlickgriff: Beide Arme gehen hoch und schlagen zugleich links und rechts in den Schlamm, dann wühlen sie nach hinten.
  const [v, a, e] = ZEIT.schlickgriff, T = v + a + e, rumpf = [-senke(.13), 0, 0], w = Object.fromEntries([1, -1].map(f => [f, aufschlag(f > 0 ? 'Filterbogen_R' : 'Filterbogen_L', 90 * f, { Rumpf: rumpf })])); console.log(`Schlickgriff: Fall um ${(w[1] * 57.3).toFixed(0)}° und ${(w[-1] * 57.3).toFixed(0)}°`);
  schlag('Schlickgriff', ZEIT.schlickgriff, { Rumpf: [[0, NULL], [.52, [-.06, 0, 0]], [.68, [-.06, 0, 0]], [v, rumpf, 'f'], [v + a + .35, rumpf.map(x => x * .92)], [T, NULL]], ...paar(f => [[0, NULL], [.52, plus(faellt(90 * f, -.32), [.10, 0, 0])], [.68, plus(faellt(90 * f, -.32), [.10, 0, 0])], [v, faellt(90 * f, w[f]), 'f'], [v + .05, faellt(90 * f, w[f] - .03), 'a'], [v + a, faellt(94 * f, w[f]), 'f'], [v + a + .38, faellt(116 * f, w[f] * .96)], [T, NULL]]),
    Kiefer: maul([[0, 0], [.52, .12], [v, .12], [v + .4, .06], [T, 0]]), ...deckel([[0, 0], [.6, .20], [v, .05], [T - .4, .12], [T, 0]]), Bartel_R: [[0, NULL], [.55, [.42, 0, .12]], [v, [.04, -.22, 0], 'f'], [T, NULL]], Bartel_L: [[0, NULL], [.55, [.42, 0, 0]], [v, [-.16, .22, 0], 'f'], [T, NULL]] },
    t => ({ Kopf: [0, .055 * Math.sin((t - v) * 11) * glatt(v, v + .15, t) * glatt(T - .15, v + .4, t), 0] })); }
{ // Klärstrom: Er duckt sich ins Wasser, saugt mit offenem Maul und schliesst die Arme über dem Rücken. Dann schnappt das Maul zu, und die Kiemen drücken alles hinaus.
  const [v, a, e] = ZEIT.klaerstrom, T = v + a + e, duck = senke(.20), zu = f => plus(faellt(90 * f, -.16), [.24, 0, 0]);
  schlag('Klaerstrom', ZEIT.klaerstrom, { Rumpf: [[0, NULL], [.78, [-duck * .95, 0, 0]], [v - .1, [-duck, 0, 0]], [v + .20, [-duck * .55, 0, 0]], [v + .8, [-duck * .65, 0, 0]], [T, NULL]], ...paar(f => [[0, NULL], [.80, zu(f)], [v - .22, zu(f)], [v + .02, plus(zu(f).map(x => x * .5), faellt(90 * f, .12)), 'f'], [v + .26, faellt(90 * f, .24), 'a'], [v + .8, faellt(90 * f, .20)], [T, NULL]]),
    Kiefer: maul([[0, 0], [.70, .26], [v - .18, .26], [v, 0, 'f'], [T, 0]]), ...deckel([[0, 0], [v - .1, .02], [v, .42, 'f'], [v + .6, .30], [T, 0]]) },
    t => { const k = glatt(.8, v, t) * glatt(v + .12, v, t), b = glatt(v - .02, v + .06, t) * glatt(v + 1.1, v + .2, t), o = {}; for (const [L, f] of [['R', 1], ['L', -1]]) { o['Filterbogen_' + L] = [0, 0, .011 * k * Math.sin(t * 31 + f)]; for (let i = 1; i < 6; i++) o[`Lamelle_${L}_${i}`] = [0, .16 * f * b * Math.sin(t * 31 - i * .9), 0]; } return o; }, 26); }
{ // Betäubt: Der Vorderleib sackt auf das Bett, er verliert wie jeder betäubte Fisch das Gleichgewicht und kippt zum tiefen Wasser hin, er schnappt nach Wasser. Am Ende richtet er sich auf.
  // Der rechte Bogen schlägt ins Tiefe, der linke hebt sich: Fiele er zur Seite, läge er auf der Kiesbank und begrübe die Figur, gerade wenn sie zuschlagen darf.
  const ROLLT = -.27, HAENGT = .10, T = REGELN.betaeubt, schlaff = [.05, .05, .03], sack = senke(.27, schlaff, ROLLT), rumpf = [-sack, 0, ROLLT], w = { 1: aufschlag('Filterbogen_R', 62, { Rumpf: rumpf }), [-1]: HAENGT };
  schlag('Betaeubt', [T], { Rumpf: [[0, NULL], [.48, rumpf, 'f'], [.56, [-sack * .95, 0, ROLLT * .94], 'a'], [.66, rumpf, 'f'], [1.15, [-sack * .96, 0, ROLLT * .95]], [1.65, rumpf], [T, NULL]], Kopf: [[0, NULL], [.5, schlaff, 'f'], [1.65, schlaff], [T, NULL]], Filterbogen_R: [[0, NULL], [.55, faellt(62, w[1]), 'f'], [.62, faellt(62, w[1] - .04), 'a'], [.72, faellt(62, w[1]), 'f'], [1.55, faellt(62, w[1])], [T, NULL]], Filterbogen_L: [[0, NULL], [.06, NULL], [.62, faellt(-62, w[-1]), 'f'], [.70, faellt(-62, w[-1] - .04), 'a'], [.80, faellt(-62, w[-1]), 'f'], [1.60, faellt(-62, w[-1])], [T, NULL]],
    Kiefer: maul([[0, 0], [.4, .16], [.9, .08], [1.3, .20], [1.75, .07], [T, 0]]), ...deckel([[0, 0], [.5, .20], [1.1, .10], [1.55, .26], [T, 0]]), Bartel_R: [[0, NULL], [.6, [.06, 0, 0], 'f'], [1.7, [.06, 0, 0]], [T, NULL]], Bartel_L: [[0, NULL], [.6, [-.05, 0, .06], 'f'], [1.7, [-.05, 0, .06]], [T, NULL]] }); }
{ // Phasenwechsel: Er bäumt sich auf, Arme weit nach hinten geöffnet, Maul und Kiemen offen, und bebt. Von der Betäubung ist er so auf einen Blick zu trennen.
  const T = REGELN.umschalten; schlag('Umschalten', [T], { Rumpf: [[0, NULL], [.6, [.09, 0, 0]], [2.0, [.09, 0, 0]], [T, NULL]], Kopf: [[0, NULL], [.6, [.07, 0, 0]], [2.0, [.07, 0, 0]], [T, NULL]], ...paar(f => [[0, NULL], [.65, faellt(128 * f, .40)], [2.0, faellt(128 * f, .42)], [T, NULL]]), Kiefer: maul([[0, 0], [.5, .24], [2.0, .22], [T, 0]]), ...deckel([[0, 0], [.55, .40], [2.0, .38], [T, 0]]) },
    t => { const k = glatt(.5, .8, t) * glatt(2.15, 1.8, t), o = { Kopf: [.012 * k * Math.sin(t * 27), .02 * k * Math.sin(t * 19), 0] }; for (const [L, f] of [['R', 1], ['L', -1]]) o['Filterbogen_' + L] = [0, 0, .016 * k * Math.sin(t * 29 + 2 * f)]; return o; }, 26); }

// ---- Netze und Datei
const summe = schreibe(d, elter, skin, [{ name: 'Haut', netz: N, bilder: hautbild, doppelt: true }, { name: 'Augen', netz: augen, rau: .06 }, { name: 'Befall', netz: befall, bilder: pilzbild, doppelt: true, raster: 4096 }]);
wurzel.listNodes().find(k => k.getName() === 'Haut').setExtras({ wasser, kampf, fall, bein: BEIN.map(v => +v.toFixed(4)) });
d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(prune({ keepLeaves: true, keepAttributes: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${((await stat(ziel)).size / 1024).toFixed(0)} KB, ${Date.now() - t0} ms`);
