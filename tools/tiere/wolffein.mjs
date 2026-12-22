/**
 * D841: K7-Wolf, feine Fassung mit gebackenen Karten. Reines Node, rund eine halbe Minute.
 *   node tools/tiere/wolffein.mjs <ausgabe.glb>
 * Skelett, Gewichte und Clips kommen aus `public/creatures/k7-wolf-gelenk.glb` (D764). Der Körper ist der gesunde Rotfuchs aus
 * `assets/referenz/duo02/rotfuchs.glb`, glatt auf Wolfsmasse verformt: breiter Fang, kleine Augen und Ohren, tiefe Brust, Mähne.
 * Netze: Fell (Atlas), Haare (Karten), Glanz (Klemmrippen, Krallen), Befall (linke Schulter, abschaltbar), zwei Fernstufen.
 * Vorbild: docs/bilder/zielbild/g150-k7-studie-01.png
 */
import { stat } from 'node:fs/promises';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { fern, gewichtsfeld, glatt, klemme, kugel, kurve, misch, mischF, netz, normiere, setze, strang, streu } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, eckeUV, einheit, faserzug, haarkarten, karte, mal, netzUV, pilzhut, quer, rau3, rauP, rindenatlas, schreibe, seil, streue, zug } from './hautbau.mjs';
import { band, bolzen, gewebe, mitFasern, mitStreifen, platte, schiene, waben } from './befallbau.mjs';
import { dateien, dehnfeld, glaette, haengean, hautbaum, hebe, hole, kuerze, nicke, normalenfeld, richte, ruhespuren, stelleUm } from './tierkoerper.mjs';

const ziel = process.argv[2]; if (!ziel) throw Error('Aufruf: node tools/tiere/wolffein.mjs <ausgabe.glb>');
const io = await dateien();
const d = await io.read('public/creatures/k7-wolf-gelenk.glb'), wurzel = d.getRoot(), skin = wurzel.listSkins()[0], gelenke = skin.listJoints();
const NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i])), bind = skin.getInverseBindMatrices();
const vorbild = await io.read('assets/referenz/duo02/rotfuchs.glb'), Q = Object.fromEntries(vorbild.getRoot().listSkins()[0].listJoints().map(g => [g.getName(), g.getWorldTranslation()]));

// ---- Haltung und Beine nach dem Zielbild („Gesund“, Seitenriss). Kopf hoch, Rute hängt, Mittelfuss steht senkrecht.
const HALS = { Neck1: 1.05, Neck2: .72, Neck3: -.02 }, RUTE = { Tail1: .92, Tail2: 1.1, Tail3: 1.24, Tail4: 1.3, Tail5: 1.34, Tail6: 1.36, Tail7: 1.4 }, KETTE = { ...HALS, ...RUTE }, FOLGE = { Neck1: 'Neck2', Neck2: 'Neck3', Neck3: 'Head', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => ['Tail' + i, 'Tail' + (i + 1)])) };
// Anteil der neuen Haltung je Clip: im Gang trägt der Wolf den Kopf tiefer, im Angriff unter dem Rücken, im Galopp weht die Rute.
const ANTEIL = { Idle: [1, 1], Walk: [.55, .9], Attack: [.15, .8], Gallop: [.3, .3], Idle_HitReact_Left: [.7, 1], Idle_HitReact_Right: [.7, 1], Death: [0, 0] };
const BEIN = { schenkel: .241, schiene: .364, mittelfuss: .232 }, drehung = {}, ort = k => k.getWorldTranslation(), weg = (a, b) => b.map((v, i) => v - a[i]), lang = v => Math.hypot(...v);
let steil = 0;
const NEU = [...Object.keys(KETTE), 'Tail8', 'Head', ...['.L', '.R'].flatMap(s => ['BackLeg' + s, 'BackUpperLeg' + s, 'BackLowerLeg' + s])];
function haltung(K, clip) {
  const [hals, rute] = ANTEIL[clip]; let zuvor = 0; for (const n of Object.keys(HALS)) { nicke(K[n], (drehung[n] - zuvor) * hals); zuvor = drehung[n]; } nicke(K.Head, -zuvor * hals);
  zuvor = 0; for (const n of Object.keys(RUTE)) { nicke(K[n], (drehung[n] - zuvor) * rute); zuvor = drehung[n]; const k = K[FOLGE[n]]; k.setTranslation(k.getTranslation().map(v => v * .84)); }
  hinterlauf(K, steil);
}
/** Hinterläufe auf ihre Füsse stellen; `kipp` richtet den Mittelfuss auf. */
function hinterlauf(K, kipp) {
  for (const s of ['.L', '.R']) {
    const [hu, kn, sp] = ['BackLeg', 'BackUpperLeg', 'BackLowerLeg'].map(n => K[n + s]), H = ort(hu), K0 = ort(kn), S0 = ort(sp), A = ort(K['IKBackLeg' + s]), m = einheit(weg(A, S0)), c = Math.cos(kipp), si = Math.sin(kipp);
    let S = A.map((v, i) => v + BEIN.mittelfuss * [m[0], m[1] * c - m[2] * si, m[1] * si + m[2] * c][i]); const r = weg(H, S), L = lang(r), max = (BEIN.schenkel + BEIN.schiene) * .995; if (L > max) S = H.map((v, i) => v + r[i] * max / L);
    const D = Math.min(L, max), e = einheit(r), p = weg(H, K0), t = mal(p, e), quer0 = einheit(p.map((v, i) => v - e[i] * t)), a = (BEIN.schenkel ** 2 + D * D - BEIN.schiene ** 2) / (2 * D), h = Math.sqrt(Math.max(0, BEIN.schenkel ** 2 - a * a)), K1 = H.map((v, i) => v + e[i] * a + quer0[i] * h);
    richte(hu, p, weg(H, K1)); kn.setTranslation(kn.getTranslation().map(v => v * BEIN.schenkel / lang(p))); const g = ort(kn); richte(kn, weg(g, ort(sp)), weg(g, S)); sp.setTranslation(sp.getTranslation().map(v => v * lang(weg(g, S)) / lang(weg(K0, S0)))); const q = ort(sp); richte(sp, richtung(sp, s), weg(q, A));
  }
}
// Der Mittelfuss hat kein Endgelenk: Seine Richtung in eigenen Achsen ist der Weg zum Fuss in der Bindelage.
const eigen = {}; for (const s of ['.L', '.R']) { const k = gelenke[NR['BackLowerLeg' + s]], q = new Quaternion().fromArray(k.getWorldRotation()).invert(); eigen[s] = new Vector3(...weg(ort(k), ort(gelenke[NR['IKBackLeg' + s]]))).applyQuaternion(q).toArray(); }
function richtung(k, s) { return new Vector3(...eigen[s]).applyQuaternion(new Quaternion().fromArray(k.getWorldRotation())).toArray(); }
const umgestellt = stelleUm(d, skin, NEU, haltung, ['Idle', .5], K => {
  for (const [n, soll] of Object.entries(KETTE)) { const r = weg(ort(K[n]), ort(K[FOLGE[n]])); drehung[n] = soll - (n in HALS ? Math.atan2(r[1], -r[2]) : Math.atan2(-r[1], r[2])); }
  const m = weg(ort(K['IKBackLeg.L']), ort(K['BackLowerLeg.L'])); steil = Math.atan2(.008, .232) - Math.atan2(m[2], m[1]);
});
if (process.env.NUR_HALTUNG) { const z = k => { console.log(k.getName().padEnd(16), ort(k).map(v => v.toFixed(3)).join(' ')); k.listChildren().forEach(z); }; z(gelenke[0]); for (const n of ['IKBackLeg.L', 'FFB.L', 'IKFrontLeg.L', 'FF.L']) console.log(n, ort(gelenke[NR[n]]).map(v => v.toFixed(3)).join(' ')); }
// ---- Lauerstand (Zielbild, grosses Bild und „Schwer“): Vorderläufe weit gestellt, Brust tief, Kopf unter der Rückenlinie, Blick nach vorn.
{
  const vorbildclip = wurzel.listAnimations().find(a => a.getName() === 'Idle'), neu = d.createAnimation('Lauern'), abt = new Map();
  for (const c of vorbildclip.listChannels()) { const s = c.getSampler(); if (!abt.has(s)) { const k = d.createAnimationSampler().setInput(s.getInput()).setOutput(s.getOutput()).setInterpolation(s.getInterpolation()); neu.addSampler(k); abt.set(s, k); } neu.addChannel(d.createAnimationChannel().setTargetNode(c.getTargetNode()).setTargetPath(c.getTargetPath()).setSampler(abt.get(s))); }
  const welt = k => new Matrix4().fromArray(k.getWorldMatrix()), stelleOrt = (k, p) => { const v = new Vector3(...p).applyMatrix4(welt(k.getParentNode()).invert()); k.setTranslation(v.toArray()); }, setzeWelt = (k, m) => { const p = new Vector3(), q = new Quaternion(), g = new Vector3(); welt(k.getParentNode()).invert().multiply(m).decompose(p, q, g); k.setTranslation(p.toArray()).setRotation(q.toArray()); };
  const schienbein = {}; for (const s of ['.L', '.R']) { const k = gelenke[NR['FrontLowerLeg' + s]]; schienbein[s] = new Vector3(...weg(ort(k), ort(gelenke[NR['IKFrontLeg' + s]]))).applyQuaternion(new Quaternion().fromArray(k.getWorldRotation()).invert()).toArray(); }
  const FUSS = { 'IKFrontLeg.L': [-.235, .101, -.50, .16], 'IKFrontLeg.R': [.205, .101, -.725, -.12], 'IKBackLeg.L': [-.185, .095, .44, .1], 'IKBackLeg.R': [.165, .095, .25, -.1] };
  stelleUm(d, skin, ['Body', 'Torso', 'Neck1', 'Neck2', 'Neck3', 'Head', 'Ear1.L', 'Ear1.R', ...Object.keys(FUSS), ...['.L', '.R'].flatMap(s => ['FrontUpperLeg' + s, 'FrontLowerLeg' + s, 'BackLeg' + s, 'BackUpperLeg' + s, 'BackLowerLeg' + s])], (K, _, u) => {
    const w = 2 * Math.PI * u, atem = Math.sin(2 * w), wiege = Math.sin(w), kopf0 = welt(K.Head), ohr = ['Ear1.L', 'Ear1.R'].map(n => kopf0.clone().invert().multiply(welt(K[n])));
    for (const [n, [x, y, z, dreh]] of Object.entries(FUSS)) { const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), dreh), m = welt(K[n]); setzeWelt(K[n], new Matrix4().makeRotationFromQuaternion(q).multiply(m).setPosition(x, y, z)); }
    const b = ort(K.Body); stelleOrt(K.Body, [b[0] + .014 * wiege, b[1] - .052 + .004 * atem, b[2] + .008 * Math.cos(w)]); nicke(K.Torso, -.085 + .006 * atem);
    for (const [n, soll] of [['Neck1', .12], ['Neck2', -.04], ['Neck3', -.12]]) { const r = weg(ort(K[n]), ort(K[FOLGE[n]])); nicke(K[n], soll + .02 * Math.sin(w + .8) - Math.atan2(r[1], -r[2])); }
    // Der Kopf behält seine Ausrichtung und nickt nur; die Ohren hängen am Hals und müssen ihm folgen.
    const h = new Matrix4().makeRotationY(.05 * Math.sin(w + 2)).multiply(new Matrix4().makeRotationX(-.27 + .02 * Math.sin(w + 1.4))).multiply(kopf0.setPosition(0, 0, 0)).setPosition(...ort(K.Head)); setzeWelt(K.Head, h); ['Ear1.L', 'Ear1.R'].forEach((n, i) => setzeWelt(K[n], h.clone().multiply(ohr[i])));
    for (const s of ['.L', '.R']) {
      const hu = K['FrontUpperLeg' + s], kn = K['FrontLowerLeg' + s], H = ort(hu), K0 = ort(kn), A = ort(K['IKFrontLeg' + s]), l1 = lang(weg(H, K0)), l2 = lang(schienbein[s]), r = weg(H, A), D = Math.min(lang(r), (l1 + l2) * .998), e = einheit(r), p = weg(H, K0), t = mal(p, e), q0 = einheit(p.map((v, i) => v - e[i] * t)), a = (l1 * l1 + D * D - l2 * l2) / (2 * D), h1 = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      if (lang(r) > (l1 + l2)) throw Error(`Lauern: Vorderlauf ${s} zu kurz, ${lang(r).toFixed(3)} > ${(l1 + l2).toFixed(3)}`);
      richte(hu, p, e.map((v, i) => v * a + q0[i] * h1)); richte(kn, new Vector3(...schienbein[s]).applyQuaternion(new Quaternion().fromArray(kn.getWorldRotation())).toArray(), weg(ort(kn), A));
    }
    hinterlauf(K, 0);
  }, [], undefined, 10, 'Lauern');
}
let lauf = 0; const wuerfel = () => streu(++lauf, 29, 11), zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Gewichte vom geprüften Körper; Ohren folgen nur ihren Gelenken
const alt = []; { const k = wurzel.listNodes().find(n => n.getName() === 'Fell'), p = k.getMesh().listPrimitives()[0], [P, G, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map(s => p.getAttribute(s)); for (let i = 0; i < P.getCount(); i++) { const j = G.getElement(i, []), w = W.getElement(i, []); alt.push({ p: umgestellt(j, w, P.getElement(i, [])), j, w }); } }
// Rute und Rumpf liegen in der Bindelage nah beieinander: getrennte Felder, sonst zieht die Rute die Hinterläufe mit.
const stufen = L => t => { for (let i = 1; i < L.length; i++) if (t <= L[i][0] || i === L.length - 1) return misch(L[i - 1][1], L[i][1], klemme((t - L[i - 1][0]) / (L[i][0] - L[i - 1][0]))); };
// Welcher Punkt zur Rute gehört, entscheidet der Fuchs: Dort stehen Rute und Hinterlauf weit auseinander.
let rutenmarke = () => 0; const istRute = p => rutenmarke(p);
const schwanz = e => e.j.reduce((t, j, k) => t + (/^Tail/.test(gelenke[j].getName()) ? e.w[k] : 0), 0) > .5;
const rumpffeld = gewichtsfeld(alt.filter(e => !schwanz(e)), .055, .55), rutenfeld = gewichtsfeld(alt.filter(schwanz), .055, 0), KOPF = [[NR.Head, 0, 0, 0], [1, 0, 0, 0]];
const feld = (x, y, z) => { const t = istRute([x, y, z]); if (t < .01) return rumpffeld(x, y, z); if (t > .99) return rutenfeld(x, y, z); const [a, b] = [rumpffeld(x, y, z), rutenfeld(x, y, z)]; return normiere([...a[0].map((j, k) => [j, a[1][k] * (1 - t)]), ...b[0].map((j, k) => [j, b[1][k] * t])]); };
const gewicht = (x, y, z) => { const o = glatt(1.03, 1.06, y) * glatt(-.79, -.84, z) * glatt(.03, .05, Math.abs(x)); if (o < .01) return feld(x, y, z); const s = x < 0 ? '.L' : '.R', t = glatt(1.06, 1.11, y); return normiere([[NR.Head, 1 - o], [NR['Ear1' + s], o * (1 - t)], [NR['Ear3' + s], o * t]]); };

// ---- Verformung Rotfuchs → Wolf. Paare: Ort am Fuchs, Ort am Wolf (Meter, Blick nach −Z). Der Fuchskopf ist leicht gedreht.
// Die Wolfsorte sind am Seitenriss des Zielbilds abgenommen (`umriss.mjs`), abzüglich der Haarlänge; Breiten nach dem grossen Bild.
const fuchs = hautbaum([hole(vorbild, 'Rotfuchs · gesunder Stand', p => p)], { zelle: 60, weit: .25, ab: .006 });
const paare = [
  // Kopf: Profil oben, dann Unterkiefer
  [[-.004, .402, -.441], [0, .802, -1.122]], [[-.006, .429, -.42], [0, .848, -1.083]], [[-.007, .452, -.40], [0, .885, -1.045]], [[-.008, .477, -.38], [0, .933, -1.0]], [[-.007, .498, -.36], [0, .992, -.965]], [[-.007, .504, -.33], [0, 1.036, -.915]], [[-.006, .503, -.30], [0, 1.045, -.86]],
  [[-.010, .385, -.43], [0, .772, -1.085]], [[-.006, .376, -.41], [0, .757, -1.05]], [[-.006, .374, -.36], [0, .762, -.965]], [[-.006, .374, -.32], [0, .755, -.89]], [[-.005, .355, -.28], [0, .715, -.845]],
  // Rückenlinie vom Nacken bis zur Rutenwurzel
  [[0, .487, -.26], [0, 1.03, -.79]], [[0, .460, -.24], [0, .998, -.72]], [[0, .438, -.22], [0, .975, -.655]], [[0, .427, -.20], [0, .957, -.60]], [[0, .419, -.16], [0, .95, -.49]], [[0, .410, -.10], [0, .943, -.35]], [[0, .403, -.02], [0, .938, -.16]], [[0, .407, .06], [0, .934, .02]], [[0, .411, .12], [0, .915, .12]], [[0, .413, .16], [0, .895, .185]], [[0, .407, .20], [0, .857, .245]],
  // Kehle, Brust, Bauch, Leiste
  [[0, .329, -.26], [0, .69, -.80]], [[0, .297, -.24], [0, .655, -.75]], [[0, .264, -.22], [0, .605, -.695]], [[0, .229, -.18], [0, .53, -.60]], [[0, .226, -.12], [0, .475, -.43]], [[0, .234, -.06], [0, .492, -.27]], [[0, .248, .02], [0, .52, -.10]], [[0, .259, .08], [0, .56, .01]],
];
// Kopf in Querschnitten: Fang als Kasten mit fast geraden Seiten, klarer Stirnabsatz, breite Backen (Vorderansicht des Zielbilds).
// [z Fuchs, z Wolf, je Höhe: y Fuchs, halbe Breite, y Wolf]
for (const [zf, z, liste] of [
  [-.435, -1.117, [[.40, .029, .796], [.415, .027, .817]]], [-.425, -1.094, [[.385, .035, .768], [.40, .048, .794], [.415, .046, .822]]],
  [-.41, -1.062, [[.385, .041, .760], [.40, .055, .797], [.415, .057, .828], [.43, .041, .852]]], [-.395, -1.032, [[.385, .044, .759], [.40, .058, .799], [.415, .062, .833], [.43, .052, .861], [.445, .028, .879]]],
  [-.38, -1.0, [[.385, .046, .758], [.40, .063, .799], [.415, .069, .835], [.43, .066, .868], [.445, .053, .896], [.46, .041, .922]]],
  [-.365, -.974, [[.385, .047, .757], [.40, .072, .795], [.415, .088, .834], [.43, .093, .868], [.445, .086, .902], [.46, .074, .937], [.475, .057, .968]]],
  [-.35, -.946, [[.40, .096, .796], [.415, .114, .837], [.43, .118, .873], [.445, .111, .910], [.46, .099, .947], [.475, .084, .980], [.49, .060, 1.008]]],
  [-.335, -.918, [[.385, .058, .756], [.40, .112, .796], [.415, .130, .838], [.43, .133, .875], [.445, .125, .912], [.46, .112, .950], [.475, .096, .985]]],
  [-.32, -.89, [[.40, .124, .792], [.415, .141, .835], [.43, .143, .874], [.445, .134, .912], [.46, .121, .950]]], [-.30, -.85, [[.40, .133, .780], [.415, .148, .826], [.43, .147, .870]]],
]) for (const [yf, b, y] of liste) for (const s of [-1, 1]) { const o = [-.004 - .003 * klemme((zf + .441) / .08), yf, zf], t = fuchs.wurf(o, [s, 0, 0]); if (t !== undefined) paare.push([[o[0] + s * t, yf, zf], [s * b, y, z]]); }
const kreis = (o, h) => { const t = fuchs.wurf(o, h); return t === undefined ? null : o.map((v, i) => v + h[i] * t); };
for (const s of [-1, 1]) {
  const L = s < 0 ? '.L' : '.R', je = (von, nach) => paare.push([von, [s * nach[0], nach[1], nach[2]]]), spiegel = (r, l, nach) => je(s > 0 ? r : l, nach), l = (n, z) => je(Q[n + L], z);
  // Auge: Mitte und vier Ränder, damit das Auge kleiner bleibt als bei gleichmässiger Vergrösserung.
  const a = s > 0 ? [.0266, .4509, -.3794] : [-.0473, .4509, -.3739]; for (const [u, v] of [[0, 0], [.013, 0], [-.013, 0], [0, .0085], [0, -.0085]]) paare.push([[a[0] + s * u * .75, a[1] + v, a[2] + u * .65], [s * (.0555 + u * 1.0), .916 + v * 1.0 + u * .28, -.985 + u * .95]]);
  // Ohr: Wurzel innen, aussen, hinten; halbe Höhe; Spitze. Breit und aufrecht wie beim Wolf.
  spiegel([.025, .507, -.314], [-.033, .507, -.306], [.040, 1.032, -.925]); spiegel([.072, .512, -.287], [-.082, .514, -.282], [.126, 1.008, -.882]); spiegel([.058, .508, -.281], [-.067, .51, -.274], [.085, 1.035, -.842]);
  spiegel([.043, .537, -.298], [-.05, .536, -.291], [.052, 1.092, -.932]); spiegel([.075, .542, -.289], [-.083, .537, -.28], [.138, 1.078, -.905]); spiegel([.064, .536, -.283], [-.074, .537, -.274], [.10, 1.08, -.876]); spiegel([.069, .5615, -.29], [-.076, .5615, -.279], [.102, 1.128, -.922]);
  // Breite von Hals, Brust, Lende, Becken
  for (const [x, y, z, X, Y, Z] of [[.072, .398, -.26, .14, .85, -.77], [.061, .359, -.22, .13, .76, -.66], [.072, .318, -.16, .155, .69, -.50], [.069, .328, -.10, .16, .70, -.34], [.066, .339, -.02, .148, .72, -.15], [.058, .346, .08, .128, .745, .03], [.080, .292, .16, .158, .65, .185], [.068, .325, .22, .115, .71, .268]]) je([s * x, y, z], [X, Y, Z]);
  // Hinterbacke und Vorderrand des Schenkels
  for (const [y, X, Y, Z] of [[.30, .10, .65, .297], [.26, .115, .55, .296]]) je(kreis([s * .05, y, .17], [0, 0, 1]), [X, Y, Z]); for (const [y, X, Y, Z] of [[.26, .115, .56, .035], [.24, .125, .51, .07]]) je(kreis([s * .05, y, .15], [0, 0, -1]), [X, Y, Z]);
  l('Oberarm', [.12, .69, -.53]); l('Unterarm', [.14, .495, -.465]); l('Oberschenkel', [.115, .77, .172]); l('Unterschenkel', [.140, .556, .088]); l('Hintermittelfuss', [.153, .327, .362]);
  // Läufe: vier Ränder je Höhe. Vorn [Höhe Fuchs, Höhe Wolf, vorn, hinten, Mitte x, halbe Breite], hinten ebenso.
  const achse = (A, B, y) => { const t = (y - A[1]) / (B[1] - A[1]); return A.map((v, i) => misch(v, B[i], t)); };
  for (const [oben, unten, liste] of [['Unterarm', 'Vordermittelfuss', [[.19, .42, -.552, -.428, .142, .046], [.135, .30, -.558, -.450, .145, .041], [.10, .22, -.562, -.470, .146, .038]]], ['Vordermittelfuss', 'Vorderzehen', [[.06, .135, -.570, -.500, .147, .036]]], ['Hintermittelfuss', 'Hinterzehen', [[.105, .255, .312, .386, .153, .032], [.075, .175, .322, .384, .153, .030], [.05, .115, .312, .384, .153, .034]]]])
    for (const [y, Y, vorn, hinten, X, b] of liste) { const m = achse(Q[oben + L], Q[unten + L], y), aussen = Math.sign(m[0]); for (const [h, ort] of [[[0, 0, -1], [X, Y, vorn]], [[0, 0, 1], [X, Y, hinten]], [[aussen, 0, 0], [X + b, Y, (vorn + hinten) / 2]], [[-aussen, 0, 0], [X - b, Y, (vorn + hinten) / 2]]]) { const p = kreis(m, h); if (p) je(p, ort); } }
  // Unterschenkel schräg zur Laufachse
  for (const [t, v, h, X, b] of [[.33, [.44, .125], [.475, .285], .143, .05], [.68, [.352, .212], [.392, .325], .15, .038]]) { const A = Q['Unterschenkel' + L], B = Q['Hintermittelfuss' + L], m = A.map((q, i) => misch(q, B[i], t)), d2 = einheit([0, B[2] - A[2], A[1] - B[1]]), mitte = [(v[0] + h[0]) / 2, (v[1] + h[1]) / 2]; for (const [r, ort] of [[d2.map(q => -q), [X, ...v]], [d2, [X, ...h]], [[Math.sign(m[0]), 0, 0], [X + b, ...mitte]], [[-Math.sign(m[0]), 0, 0], [X - b, ...mitte]]]) { const p = kreis(m, r); if (p) je(p, ort); } }
  for (const [n, z] of [['Vorderzehen', -.592], ['Hinterzehen', .326]]) { const t = Q[n + L], x = n[0] === 'V' ? .147 : .153; for (const [dx, y, dz] of [[0, 0, 0], [0, .012, -.032], [.016, .008, -.01], [-.016, .008, -.01]]) je([t[0] + dx, y, t[2] + dz], [x + s * dx * 3.8, y * 3.8 + .001, z + dz * 2.5]); }
}
// Rute: Achse und Umfang, hängend wie im Seitenriss.
{ const A = ['Lunte0', 'Lunte1', 'Lunte2', 'Lunte3', 'Lunte4'].map(n => Q[n]), B = [[0, .795, .28], [0, .67, .338], [0, .50, .40], [0, .33, .45], [0, .19, .485]], R = [0, .95, 1.05, 1.1, 1.05]; for (let i = 0; i < 5; i++) { paare.push([A[i], B[i]]); if (!i) continue; const ta = einheit(A[i].map((v, k) => v - A[i - 1][k])), tb = einheit(B[i].map((v, k) => v - B[i - 1][k])), ua = anliegend([1, 0, 0], ta), ub = anliegend([1, 0, 0], tb), va = quer(ua, ta), vb = quer(ub, tb); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) paare.push([A[i].map((q, k) => q + (ua[k] * a + va[k] * b) * .03), B[i].map((q, k) => q + (ub[k] * a + vb[k] * b) * .03 * R[i])]); } paare.push([[0, .016, .46], [0, .125, .495]]); }
const lege = dehnfeld(paare), teil = n => hole(vorbild, n, lege), roh = teil('Rotfuchs · gesunder Stand'), rand = teil('Lidwinkel und Nasenspiegel'), auge = teil('Hornhaut und Iris');
// Mähne, Brust und Hosen tragen auf; Rumpf und Läufe bleiben trocken.
glaette(roh, 9, p => glatt(-.92, -.85, p[2]) * glatt(.1, .16, p[1]) * (1 - glatt(1.0, 1.03, p[1])));
glaette(roh, 3, p => glatt(1.05, 1.09, p[1]) * glatt(-.8, -.84, p[2]));
hebe(roh, ([x, y, z]) => { const hals = glatt(-.90, -.80, z) * glatt(-.36, -.52, z) * glatt(.52, .62, y), brust = glatt(-.36, -.5, z) * glatt(.7, .58, y) * glatt(.44, .52, y), knubbel = .5 + .5 * rau3(x * 15, y * 13, z * 11); return hals * .018 * knubbel + brust * .008 * knubbel + .006 * knubbel * glatt(.5, .65, y) * glatt(-.9, -.8, z); });
const { naechste, ecke, art, ao, wurf } = hautbaum([roh, rand, auge], { zelle: 60, weit: .25, ab: .006 });
// Rutenmarke: Am Fuchs enden Mittelfuss und Hinterbacke vor dieser Linie [Höhe, z], die Rutenhaut liegt dahinter. Der linke Hinterlauf steht weiter hinten, dort trennt die Seite.
{ const grenze = stufen([[0, .33], [.03, .3], [.05, .225], [.2, .224], [.27, .226], [.30, .234], [.345, .243], [.37, .226], [.4, .22]]);
  const kern = hole(vorbild, 'Rotfuchs · gesunder Stand', p => p).pos, marke = new Float32Array(kern.length / 3); for (let i = 0; i < marke.length; i++) { const [x, y, z] = kern.slice(i * 3, i * 3 + 3); marke[i] = glatt(-.006, .006, z - grenze(y)) * (y < .27 && x < -.0365 ? 0 : 1); }
  let zuletzt = [], wert = 0; rutenmarke = p => { if (p[2] < .2 || p[1] > .88) return 0; if (p[0] !== zuletzt[0] || p[1] !== zuletzt[1] || p[2] !== zuletzt[2]) { wert = marke[ecke(p)] ?? 0; zuletzt = [...p]; } return wert; }; }
const haut = kuerze(roh, gewicht, 11200); console.log(`Körper: ${roh.idx.length / 3} → ${haut.idx.length / 3} Dreiecke`);
haengean(haut, kuerze(rand, gewicht, 900, .05)); haengean(haut, kuerze(auge, gewicht, 500, .05));
const IRIS = [-1, 1].map(s => { let m = [0, 0, 0], n = 0; for (let i = 0; i < auge.pos.length; i += 3) if (auge.pos[i] * s > 0) { m = m.map((v, k) => v + auge.pos[i + k]); n++; } return m.map(v => v / n); });

// ---- Strich und Farbe
/** Anteil 1 = Rute (z allein genügt nicht: sie hängt neben den Hinterläufen). */
const rute = p => istRute(p);
/** Lage zwischen Bauch (0) und Rückenlinie (1) am Seitenriss. */
const oben = stufen([[-.93, 1.04], [-.80, 1.04], [-.655, .98], [-.49, .94], [-.16, .915], [.12, .89], [.245, .84], [.3, .79]]), unten = stufen([[-.93, .76], [-.80, .665], [-.70, .56], [-.60, .50], [-.27, .49], [.01, .56], [.3, .56]]);
const lage = (y, z) => (y - unten(z)) / (oben(z) - unten(z));
/** Kopfkoordinaten der Zeichnung: Auge (.072, .985, −1.058), Nase (0, .912, −1.238), Scheitel (0, 1.062, −.945). */
const KM = (() => { const S = [[.916, -.985], [.802, -1.122], [1.036, -.915]], T = [[.985, -1.058], [.912, -1.238], [1.062, -.945]], m = new Matrix4().set(S[0][0], S[0][1], 1, 0, S[1][0], S[1][1], 1, 0, S[2][0], S[2][1], 1, 0, 0, 0, 0, 1).invert(); return [0, 1].map(k => new Vector3(T[0][k], T[1][k], T[2][k]).applyMatrix4(m)); })();
const kopfmass = ([x, y, z]) => [x * 1.29, KM[0].x * y + KM[0].y * z + KM[0].z, KM[1].x * y + KM[1].y * z + KM[1].z];
function strich([x, y, z]) {
  if (y > 1.05 && z < -.8 && Math.abs(x) > .035) return [x * 2, 1, .15];
  const lun = rute([x, y, z]), ko = glatt(-.80, -.90, z), be = glatt(.52, .40, y) * (1 - lun) * (1 - ko), hals = glatt(-.45, -.62, z), a = [x * 1.2, misch(-.5, -1.0, hals), 1], b = [x * 4.5, .75 - (y < .85 ? .75 : 0), 1], c = [0, -1, .12], e = [0, -1, .3]; return [0, 1, 2].map(k => ((a[k] * (1 - ko) + b[k] * ko) * (1 - be) + c[k] * be) * (1 - lun) + e[k] * lun);
}
const TON = { grau: [.100, .072, .049], dunkel: [.020, .016, .013], sand: [.215, .138, .078], creme: [.31, .238, .160], rost: [.19, .096, .044], lauf: [.20, .145, .097] };
function fellton([x, y, z], n, hell = 0) {
  const w = .5 * rau3(x * 11, y * 11, z * 9) + .5 * rau3(x * 30, y * 24, z * 16), kopf = glatt(-.83, -.92, z), lun = rute([x, y, z]), u = lage(y, z), hals = glatt(-.5, -.64, z);
  let c = mischF(TON.grau, TON.sand, klemme(.34 + .3 * w + .5 * glatt(.55, .15, u)));
  c = mischF(c, TON.dunkel, klemme(glatt(.52, .92, u + .13 * w) * misch(.78, .5, hals) * (1 - lun) + lun * (.42 + .3 * w + .5 * glatt(.2, .1, y)) + .3 * glatt(.1, .4, w) * glatt(.5, .8, u) * (1 - lun)));
  c = mischF(c, TON.creme, klemme(.75 * glatt(-.25, -.8, n[1]) * glatt(.42, .52, y) * (1 - kopf) * (1 - lun) + .5 * hals * glatt(.42, .15, u)));
  c = mischF(c, TON.lauf, glatt(.56, .42, y) * (1 - lun) * .85); c = mischF(c, TON.grau, .55 * glatt(.40, .2, y) * glatt(.15, -.6, n[2] + .5 * w) * (1 - lun));   // dunkler Streif vorn am Lauf
  if (kopf > 0) { [x, y, z] = kopfmass([x, y, z]); const ax = Math.abs(x);
    let k = mischF(TON.grau, TON.dunkel, klemme(.5 + .5 * w * (1 - glatt(1.04, 1.07, y)) + .3 * glatt(.96, 1.02, y)));
    k = mischF(k, TON.rost, .75 * glatt(-1.05, -1.10, z) * glatt(.030, .018, ax) * glatt(.90, .93, y) + .55 * glatt(1.05, 1.1, y));                    // Nasenrücken, Ohrrücken
    k = mischF(k, TON.creme, klemme(1.1 * glatt(.972, .928, y + .05 * Math.max(0, -1.06 - z) + .012 * w) * misch(.8, 1, glatt(.012, .03, ax)) + .42 * glatt(.017, .005, Math.hypot((ax - .044) * .7, (y - 1.010) * 1.1, (z + 1.05) * .7)) + .62 * glatt(.055, .02, Math.hypot((ax - .115) * .7, y - .955, (z + 1.0) * .45)) + w * .16));
    { const innen = glatt(1.045, 1.07, y) * glatt(-.05, -.5, n[2]) * glatt(.02, .05, ax); k = mischF(k, TON.dunkel, .8 * innen); k = mischF(k, TON.creme, .5 * innen * glatt(.2, .7, w + .5)); } k = mischF(k, TON.dunkel, .6 * glatt(1.13, 1.16, y));   // Ohrmuschel hell, Spitze dunkel
    k = mischF(k, TON.dunkel, .9 * glatt(.041, .024, Math.hypot(ax - .072, (y - .985) * 1.3, (z + 1.058) * .8)));             // Lidstrich
    k = mischF(k, TON.dunkel, .55 * glatt(.020, .006, Math.abs(y - .992 + (ax - .08) * .55)) * glatt(.085, .105, ax) * glatt(.20, .16, ax));  // Band vom Auge zur Backe
    k = mischF(k, TON.dunkel, .5 * glatt(.016, .004, ax) * glatt(1.0, 1.02, y) * glatt(1.075, 1.05, y));  // Stirnstreif
    c = mischF(c, k, kopf);
  }
  return c;
}
function stoff(p, n) {
  const grund = naechste(p), was = art();
  if (was === 2) { const m = IRIS[p[0] < 0 ? 0 : 1], blick = einheit([Math.sign(p[0]) * .62, .05, -.8]), v = p.map((q, k) => q - m[k]), t = mal(v, blick), r = Math.hypot(...v.map((q, k) => q - blick[k] * t)) / .0152, F = .5 + .5 * rau3(Math.atan2(v[1], v[2]) * 9, r * 3, 2); let c = mischF([.42, .21, .04], [.17, .065, .012], klemme(r * .8 + .4 * F - .3)); c = mischF(c, [.004, .003, .003], Math.max(glatt(.46, .38, r), glatt(.86, 1, r))); const g = Math.hypot(v[1] - .0042, v[2] - .003, v[0]); return { f: mischF(c, [.75, .78, .8], .8 * glatt(.0034, .0016, g)), r: .07, h: 0 }; }
  const hell = grund[0] * .3 + grund[1] * .5 + grund[2] * .2, nase = was === 1, kopf = glatt(-.86, -.94, p[2]), K = kopfmass(p), st = anliegend(strich(p), n), A = ao(p, n);
  const kurz = glatt(.66, .45, p[1]) * (1 - rute(p));
  const l1 = zug(p, st, 270, 460, kopf, .0025, 9), l2 = zug(p, st, 92, 156, kopf, .005, 7, 9) * misch(1, .35, kopf), l3 = faserzug(p, st, 34, .009, 4, 17) * (1 - Math.max(kopf, kurz));
  const buesch = klemme(.5 + .62 * l2 + .25 * l3), haar = klemme(.5 + .75 * l1); let f = nase ? mischF([.013, .010, .009], [.030, .024, .021], .5 + .5 * rau3(p[0] * 260, p[1] * 260, p[2] * 260)) : fellton(p, n, hell), h, r;
  const lippe = kopf * glatt(.05, .018, hell) * glatt(1, .95, K[1]) * (was ? 0 : 1);
  if (nase) { h = .0004 * rau3(p[0] * 420, p[1] * 420, p[2] * 420); r = .3; }
  else { f = f.map(v => v * misch(misch(.62, .88, Math.max(kopf * .8, kurz)), misch(1.14, 1.06, kurz), buesch) * misch(misch(.66, .8, kurz), misch(1.34, 1.18, kurz), haar)); f = mischF(f, TON.creme, .28 * glatt(.72, 1, haar) * glatt(.4, .8, buesch) * glatt(.5, .7, p[1])); h = (.0028 * buesch + .0013 * haar) * misch(1, .4, Math.max(kopf, kurz * .6)) * misch(1, .35, glatt(1.05, 1.07, p[1])); r = misch(.84, .62, buesch); f = mischF(f, [.012, .009, .008], lippe); }
  f = mischF(f, [.045, .03, .02], .45 * glatt(.09, .01, p[1] + .02 * l3));
  // Zehen: drei Furchen je Pfote
  if (p[1] < .075) { const v = p[2] < 0, dx = Math.abs(p[0]) - (v ? .147 : .153), dz = (v ? -.592 : .326) - p[2], fu = Math.max(...[-.034, 0, .034].map(q => glatt(.009, .001, Math.abs(dx - q)))) * glatt(.012, .035, dz) * glatt(.2, .6, n[1] + n[2] * -.6); h -= .008 * fu; f = f.map(x => x * (1 - .85 * fu)); }
  const dunkel = misch(.3, 1, klemme((A - .15) / .75)); return { f: f.map(v => v * dunkel), r: klemme(r, .08, 1), h };
}
const t0 = Date.now();
const atlas = abwickeln(haut, 1024, { teil: p => { naechste(p); if (art()) return [5 + art(), art() === 2 ? 4 : 2]; return p[2] < -.84 ? [1, 2] : rute(p) > .5 ? [4, .75] : p[1] < .47 ? [p[2] < -.2 ? 2 : 3, .95] : [0, 1]; } });
const fellbild = await bilder(backe(atlas, stoff), { farbeQ: 66, normalQ: 44, rauB: 512, rauQ: 50 }); console.log(`Fell gebacken: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Object.values(fellbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

const mitte = stufen([[-.85, .88], [-.72, .80], [-.6, .74], [-.45, .71], [-.1, .72], [.2, .74]]);
/** Hautstelle zu Längslage und Winkel um die Rumpfachse (0 = oben, positiv = rechts). */
function stelle(z, w, hoch = 0) { const cy = mitte(z), r = [Math.sin(w), Math.cos(w)], q = (wurf([0, cy, z], [r[0], r[1], 0]) ?? .12) + hoch; return [r[0] * q, cy + r[1] * q, z]; }

// ---- Glanz: Krallen und Klemmrippen des Rückenmoduls
const glanz = netz();
for (const s of [-1, 1]) for (const [px, pz, g] of [[.147, -.592, 'FF'], [.153, .326, 'FFB']]) for (const v of [-1, 1]) for (const [a, b] of [[.017, .110], [.050, .084]]) { const m = [(px + a * v) * s, .030, pz - b + .012], gw = [[NR[g + (s < 0 ? '.L' : '.R')], 0, 0, 0], [1, 0, 0, 0]]; strang(glanz, [m, [m[0], .027, m[2] - .014], [m[0], .007, m[2] - .029]], t => .0105 * (1 - t * .8), gw, { seiten: 5, farbe: [.02, .017, .015] }); }
/** Bügel aus Flachstahl: gefaster Querschnitt, zwei Gelenklaschen, Schrauben an den Enden, Rost aus den Fugen. */
function klemmrippe(z, von, bis, hoch) {
  const N = 14, B = .015, D = .009, F = .004, ab = glanz.pos.length / 3, punkt = i => { const w = misch(von, bis, i / N), e = Math.sin(Math.PI * klemme(i / N, .0, 1)) ** .5; return new Vector3(...stelle(z + .02 * Math.sin(w * 1.3), w, hoch * e + .006)); };
  const roh = Array.from({ length: N + 1 }, (_, i) => punkt(i)), P = roh.map((p, i) => { const m = new Vector3(); let g = 0; for (let k = -3; k <= 3; k++) { const q = roh[i + k]; if (q) { const w = 4 - Math.abs(k); m.addScaledVector(q, w); g += w; } } return m.divideScalar(g); });
  const RING = [[-B, D - F], [-B + F, D], [B - F, D], [B, D - F], [B, -D], [-B, -D]];
  P.forEach((p, i) => {
    const t = P[Math.min(N, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(), l = new Vector3(0, 0, 1), o = l.clone().cross(t).normalize(); if (o.dot(p.clone().sub(new Vector3(0, mitte(z), z))) < 0) o.negate(); const g = gewicht(p.x, Math.min(p.y, .93), p.z), dick = i % 9 === 4 ? 1.7 : 1;
    RING.forEach(([a, b], k) => { const [a2, b2] = RING[(k + 1) % 6], n = new Vector3().addScaledVector(l, (b2 - b)).addScaledVector(o, -(a2 - a)).normalize(); if (n.dot(l) * (a + a2) + n.dot(o) * (b + b2) < 0) n.negate(); for (const [x, y] of [[a, b], [a2, b2]]) { const q = p.clone().addScaledVector(l, x).addScaledVector(o, y * dick), rn = rau3(q.x * 38, q.y * 38, q.z * 60 + k), rost = klemme(.25 + 1.0 * rn + .6 * glatt(.3, .5, Math.abs(i / N - .5))); setze(glanz, q.toArray(), n.toArray(), mischF([.05, .047, .044].map(v => v * (.8 + .6 * rau3(q.x * 90, q.y * 90, k * 5) + (Math.abs(x) > B - F * 1.5 ? .35 : 0))), [.05, .022, .01], rost), g); } });
    if (i < N) for (let k = 0; k < 6; k++) { const q = ab + i * 12 + k * 2; glanz.idx.push(q, q + 12, q + 1, q + 1, q + 12, q + 13); }
  });
  for (const i of [0, 4, N - 4, N]) { const p = P[i], a = einheit([p.x, p.y - mitte(z), 0]); kugel(glanz, p.clone().addScaledVector(new Vector3(...a), .006).toArray(), [.014, .014, .014], () => [.06, .052, .046], gewicht(...p.toArray()), 8, 5); }
}
// Kurze Bögen über dem Rückgrat, wie sie auch das gesunde Tier trägt. Die langen Stücke über der Wunde gehören zum Befall.
for (const z of [-.56, -.43, -.30, -.16, -.02]) klemmrippe(z, -.42, .42, .062);

// ---- Befall an der linken Schulter: eine löchrige Masse vom Widerrist bis unter die Brust, darin gespanntes Gewebe, darauf wenige dicke Platten
const HERD = [-.16, .72, -.35], herd = p => glatt(.345, .22, Math.hypot((p[2] - HERD[2]) / 1.22, p[1] - HERD[1]) + .045 * rau3(p[0] * 9, p[1] * 9, p[2] * 9) + .02 * rau3(p[0] * 24, p[1] * 24, p[2] * 24)) * glatt(.035, -.03, p[0]) * glatt(.40, .47, p[1]);
/** 1 = offenes, nasses Gewebe vorn; 0 = trockene Kruste hinten und unten. */
const offen = ([x, y, z]) => klemme(glatt(-.14, -.27, z + .05 * rau3(x * 12, y * 12, z * 12)) * glatt(.52, .60, y));
const [masse, platten] = (() => {
  const nr = new Map(), m = { pos: [], col: [], idx: [] }; for (let t = 0; t < roh.idx.length; t += 3) { const e = [0, 1, 2].map(k => roh.idx[t + k]); if (Math.max(...e.map(i => herd(roh.pos.slice(i * 3, i * 3 + 3)))) < .03) continue; for (const i of e) { if (!nr.has(i)) { nr.set(i, m.pos.length / 3); m.pos.push(...roh.pos.slice(i * 3, i * 3 + 3)); m.col.push(1, 1, 1); } m.idx.push(nr.get(i)); } }
  const q = { pos: Float32Array.from(m.pos), col: new Float32Array(m.pos.length), idx: Uint32Array.from(m.idx) }, tief = new Map();
  hebe(q, p => { const w = herd(p), v = offen(p), c = waben(p.map((x, k) => x + .012 * rau3(p[1] * 22 + k * 7, p[2] * 22, p[0] * 22)), misch(.062, .075, v)), loch = glatt(.52, .22, c.mitte) * (c.nr > misch(.22, .38, v) ? 1 : 0), g = c.grat; tief.set(p.map(x => Math.round(x * 1e5)).join(), [loch * glatt(.2, .5, w), g, v]); return -.012 + w * (misch(.052, .034, v) + misch(.030, .014, v) * g + .012 * rau3(p[0] * 40, p[1] * 40, p[2] * 40) - loch * misch(.055, .036, v)); });
  for (let i = 0; i < m.pos.length; i += 3) q.col.set(tief.get([0, 1, 2].map(k => Math.round(m.pos[i + k] * 1e5)).join()) ?? [0, 0, 0], i);
  const b = netzUV(), an = (z, w, h = .02) => { const p = stelle(z, w, h); return [p, gewicht(...stelle(z, w))]; };
  // Ort (Länge, Winkel), Richtung, halbe Breite, Ausladung, Rollwinkel, Steigung. Negative Steigung: Die Oberseite fällt nach aussen ab und zeigt sich.
  for (const [z, w, aus, breit, lang, o] of [
    [-.37, -1.46, [-1, -.05, -.12], .25, .15, { kipp: .30, steil: -.62, haengt: .12, dicke: .024, U: 30, lappig: .2, voll: .42 }],     // die grosse Schrägplatte
    [-.25, -.30, [-.42, 1, .05], .185, .115, { kipp: .04, steil: .08, haengt: .05, dicke: .026, U: 24, lappig: .13, voll: .36 }], [-.10, -.44, [-.62, 1, .2], .15, .10, { kipp: -.15, steil: .05, haengt: .1, dicke: .024, U: 20, lappig: .13, voll: .36 }],   // stehende Lappen am Widerrist
    [-.13, -.62, [-1, .20, .15], .20, .15, { kipp: -.40, steil: -.60, haengt: .15, dicke: .022, U: 26, lappig: .18, voll: .42 }],        // abfallende Platte dahinter
    [-.27, -1.78, [-1, -.12, 0], .12, .095, { kipp: .18, steil: -.55, haengt: .3, U: 18 }], [-.10, -1.50, [-1, -.05, .2], .12, .10, { kipp: -.12, steil: -.5, haengt: .3, U: 18 }],
    [-.18, -2.05, [-1, -.25, .1], .11, .09, { kipp: .1, steil: -.6, haengt: .4, U: 16 }], [-.62, -2.1, [-.8, -.2, -.6], .085, .06, { kipp: .25, steil: -.5, haengt: .3, U: 14 }], [.00, -1.0, [-1, .05, .4], .115, .09, { kipp: -.72, steil: -.55, haengt: .3, U: 16 }],
    [-.02, -1.85, [-1, -.2, .3], .09, .075, { kipp: -.3, steil: -.5, haengt: .4, U: 14 }],
  ]) { const [p, g] = an(z, w, -.005); platte(b, p, aus, breit, lang, g, wuerfel() * 40, o); }
  for (let i = 0; i < 14; i++) { const [p, g] = an(zwischen(-.22, .05), -zwischen(.7, 2.4), .012); platte(b, p, [-1, zwischen(-.3, .2), zwischen(-.3, .5)], zwischen(.03, .065), zwischen(.03, .055), g, wuerfel() * 40, { kipp: zwischen(-.6, .6), steil: zwischen(-.7, -.1), haengt: .3, dicke: .014, U: 9 }); }
  return [q, b];
})();
const befall = netzUV(); let rinde;
{
  const kern = kuerze(masse, gewicht, 5200, .012), teile = [masse, { pos: Float32Array.from(platten.pos), col: Float32Array.from(platten.col), idx: Uint32Array.from(platten.idx) }], N = normalenfeld(teile[1].pos, teile[1].idx); platten.nor = [...N];
  const ganz = netz(); haengean(ganz, kern); haengean(ganz, platten); const baum = hautbaum(teile, { zelle: 90, weit: .14, ab: .003 }), KNOTEN = [-.2, .78, -.24];
  const befallstoff = (p, n) => {
    const [a, b, c] = baum.naechste(p), A = klemme((baum.ao(p, n) - .08) / .8), fein = rau3(p[0] * 150, p[1] * 150, p[2] * 150), fleck = rau3(p[0] * 34, p[1] * 34, p[2] * 34); let f, r, h;
    if (baum.art() === 1) {
      const saum = glatt(.86, .95, a + .04 * rau3(p[0] * 45, p[1] * 45, p[2] * 45)), ring = Math.sin(a * 21 + 2.2 * fleck), l = b > .5 ? faserzug(p, anliegend([-1, -.3, .2], n), 150, .004, 7, 5) : 0;
      f = b > .5 ? mischF([.030, .019, .012], [.13, .085, .048], klemme(.45 + .5 * l + .25 * fleck)) : mischF([.036, .030, .020], [.125, .100, .062], klemme(.40 + .45 * fleck + .14 * ring + .28 * fein));
      f = mischF(f, [.33, .225, .118], saum * klemme(.62 + .5 * fein)); f = mischF(f, [.17, .135, .08], .4 * glatt(.35, .7, fleck + .3 * fein) * (1 - saum)); h = .0016 * fein + .0022 * fleck + .0009 * ring + .0012 * l; r = misch(.86, .72, saum);
    } else {
      const st = anliegend([0, p[1] - KNOTEN[1], p[2] - KNOTEN[2] + .001], n), l = faserzug(p, st, 130, .004, 9, 3), g = faserzug(p, st, 44, .008, 7, 8), v = c;
      const nass = mischF(mischF([.022, .006, .004], [.095, .028, .011], klemme(.38 + .5 * g + .35 * b)), [.25, .115, .038], klemme(.55 * glatt(.4, 1, l * .7 + g * .5 + .4 * b - .12))), trocken = mischF(mischF([.030, .021, .013], [.13, .095, .056], klemme(.36 + .45 * fleck + .4 * b + .28 * fein)), [.24, .175, .10], .55 * glatt(.72, 1, b + .2 * fein));
      // Poren: dunkle Löcher mit hellem, nassem Rand. Nur in der Karte, das Netz trägt die grossen Höhlen.
      const wo = p.map((x, k) => x + .007 * rau3(p[1] * 40 + k * 5, p[2] * 40, p[0] * 40)), po = waben(wo, misch(.040, .034, v)), p2 = waben(wo, .017), tiefe = Math.max(po.nr > .30 ? glatt(.46, .30, po.mitte) : 0, .8 * (p2.nr > .45 ? glatt(.42, .26, p2.mitte) : 0)), wall = (po.nr > .30 ? glatt(.26, .42, po.mitte) * glatt(.62, .46, po.mitte) : 0) + .5 * po.grat;
      f = mischF(trocken, nass, v); f = mischF(f, mischF([.22, .16, .095], [.27, .115, .036], v), .42 * klemme(wall)); f = mischF(f, mischF([.010, .007, .005], [.026, .005, .003], v), klemme(Math.max(a * 1.05, tiefe * .95))); r = misch(.85, misch(.2, .42, klemme(.5 + l)), v); h = misch(.0026 * fein + .002 * fleck, .0016 * l + .002 * g, v) - .006 * tiefe + .0035 * klemme(wall);
    }
    return { f: f.map(v => v * misch(.22, 1, A)), r, h };
  };
  const at = abwickeln(ganz, 896, { teil: p => { baum.naechste(p); return baum.art() ? [1, .95] : [0, 1.15]; } }), F = { tief: [.040, .010, .004], mitte: [.225, .088, .026], hell: [.50, .275, .105] };
  const mitF = mitFasern(backe(at, befallstoff), 144, F), stahl = (u, v) => {   // Flachstahl: blanke Kanten, Kratzer, Rost in Flecken
    const w = rauP(u * 8, v * 4, 8, 4, 3), k = rauP(u * 40 + v * 9, v * 40, 40, 40, 5), rand = Math.max(glatt(.07, .02, Math.abs(v - .16)), glatt(.07, .02, Math.abs(v - .84))), rost = glatt(.1, .55, w + .3 * k); let f = mischF([.040, .037, .034], [.092, .086, .079], klemme(.5 + .6 * k)); f = mischF(f, [.30, .285, .26], .75 * rand * klemme(.7 + k)); f = mischF(f, [.085, .034, .013], .75 * rost * (1 - .6 * rand)); return { f, r: misch(.34, .75, rost), h: .7 * k - 1.5 * rost };
  }, mitS = mitStreifen(mitF.felder, 48, stahl), bild = mitS.felder, v = x => mitS.v(mitF.v(x)), [s0, s1] = mitF.streifen.map(mitS.v), eisen = mitS.streifen;
  Object.assign(befall, at.netz); befall.uv = at.netz.uv.map((x, i) => (i % 2 ? v(x) : x)); befall.col = Array.from({ length: befall.pos.length / 3 }, (_, i) => befallstoff(befall.pos.slice(i * 3, i * 3 + 3), befall.nor.slice(i * 3, i * 3 + 3)).f).flat();
  const nachAussen = p => einheit([p[0], p[1] - mitte(p[2]), 0]), gw = p => gewicht(p[0] * .8, p[1], p[2]), bahn = (i, n) => [misch(s0, s1, i / n), misch(s0, s1, (i + 1) / n)];
  // Gespannte Häute: [z, Winkel, halbe Breite in Winkel und Länge] an beiden Enden, Höhe über der Haut, Taille. Dazu je Haut ein paar lose Fäden.
  for (const [[z0, w0, dw0, dz0], [z1, w1, dw1, dz1], hoch, taille] of [
    [[-.50, -.80, .10, .03], [-.33, -.46, .16, .05], .072, .34], [[-.485, -1.06, .09, .02], [-.255, -1.02, .30, .01], .074, .30], [[-.375, -.42, .05, .06], [-.45, -.92, .05, .05], .066, .42],
    [[-.565, -1.12, .06, .07], [-.69, -1.98, .10, .09], .058, .5], [[-.45, -1.42, .06, .07], [-.62, -2.08, .10, .08], .064, .45], [[-.34, -1.16, .06, .05], [-.40, -1.50, .06, .08], .066, .5],
    [[-.64, -1.22, .16, .03], [-.52, -.98, .10, .03], .058, .45], [[-.60, -.72, .12, .03], [-.50, -.95, .10, .03], .055, .5], [[-.20, -.74, .05, .05], [-.19, -1.42, .05, .06], .072, .4], [[-.09, -.86, .05, .05], [-.12, -1.48, .06, .05], .070, .4], [[-.28, -.50, .05, .05], [-.21, -.98, .05, .04], .075, .4],
  ]) {
    const ort = (t, q) => { const z = misch(z0 + q * dz0, z1 + q * dz1, t), w = misch(w0 + q * dw0, w1 + q * dw1, t), h = misch(.030, hoch, Math.sin(Math.PI * t) ** .7) + .006 * rau3(z * 40, w * 9, 2), p = stelle(z, w, h); return [p, nachAussen(p)]; };
    const hell = zwischen(.72, 1), nr = Math.floor(wuerfel() * 2); gewebe(befall, ort, gw, bahn(nr, 2), { taille, farbe: [hell, hell, hell], versatz: wuerfel(), saat: wuerfel() * 30, L: 7, Q: 5 });
    for (let i = 0; i < 6; i++) { const a = zwischen(-1.25, 1.25), b = zwischen(-1.25, 1.25), B = zwischen(.004, .010), hf = zwischen(.6, 1), punkte = [0, .25, .5, .75, 1].map(t => { const [p, n] = ort(t, misch(a, b, t) * misch(1, .5, Math.sin(Math.PI * t))); return p.map((v, k) => v + n[k] * .006); }); band(befall, punkte, t => B * (.7 + 1.6 * Math.abs(t - .5) ** 2 * 4), (_, p) => nachAussen(p), gw, bahn(Math.floor(wuerfel() * 6), 6), { farbe: [hf, hf, hf], versatz: wuerfel() }); }
  }
  // Sehnen: unter der Schrägplatte breit, laufen sie auf den Oberarm zu und verlieren sich dort.
  for (const [u0, u1, t0, t1, y1, vor] of [[-.56, -.42, -1.0, -.1, .43, .030], [-.45, -.30, -.2, .8, .41, .034], [-.36, -.22, .5, 1.3, .46, .026]]) {
    const ort = (t, q) => { const o = stelle(misch(u0, u1, q * .5 + .5), -1.72, .052), th = misch(t0, t1, q * .5 + .5), un = [-.145 - Math.cos(th) * .056, y1 + .03 * q * q, -.492 + Math.sin(th) * .066], b = Math.sin(Math.PI * t) * vor, p = [misch(o[0], un[0], t) - b, misch(o[1], un[1], t), misch(o[2], un[2], t ** .8)]; return [p, [-1, 0, 0]]; };
    gewebe(befall, ort, p => gewicht(...p), bahn(Math.floor(wuerfel() * 2), 2), { taille: .62, farbe: [.92, .92, .92], versatz: wuerfel(), saat: wuerfel() * 30, L: 7, Q: 5 });
    for (let i = 0; i < 5; i++) { const a = zwischen(-1.2, 1.2), b = zwischen(-1.1, 1.1), B = zwischen(.005, .011); band(befall, [0, .25, .5, .75, 1].map(t => { const [p] = ort(t, misch(a, b, t)); return [p[0] - .007, p[1], p[2]]; }), t => B * (1.2 - .6 * t), () => [-1, 0, 0], p => gewicht(...p), bahn(Math.floor(wuerfel() * 6), 6), { farbe: [.85, .85, .85], versatz: wuerfel() }); }
  }
  // Klammerstücke des Moduls: kurze Schienen über der Wunde, an den Enden verbolzt.
  for (const [[z0, w0], [z1, w1], h, enden] of [[[-.515, -.56], [-.475, -1.24], .080, [1]], [[-.42, -.22], [-.285, -.86], .092, [1]], [[-.285, -.80], [-.245, -1.34], .098, [0, 1]]]) {
    const P = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return stelle(misch(z0, z1, t), misch(w0, w1, t), h * (.62 + .38 * Math.sin(Math.PI * misch(.12, .88, t)))); }), ruhig = A => A.map((q, i) => (i && i < 7 ? [0, 1, 2].map(k => (A[i - 1][k] + A[i][k] + A[i + 1][k]) / 3) : q)), G = ruhig(ruhig(ruhig(ruhig(P))));
    schiene(befall, G, nachAussen, gw, eisen, { breite: .036, dick: .011 }); for (const i of enden) { const q = G[i ? 6 : 1], n = nachAussen(q); bolzen(befall, q.map((v, k) => v + n[k] * .010), n, .0135, gw, eisen); }
  }
  rinde = await bilder(bild, { farbeQ: 60, normalQ: 30, rauB: 448, rauQ: 48 }); console.log(`Befallbild: ${Object.values(rinde).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);
}

// ---- Haarkarten: Grannen lang und kurz, Tasthaare
const haare = netzUV(), FELD = (s, z) => [s, z, 4, 4];
const haarbild = await haarkarten(512, 4, 4, (s, z) => {
  const r = i => streu(i, s * 7 + 3, z * 13 + 5), aus = []; if (z === 3 && s === 3) { for (let i = 0; i < 3; i++) aus.push({ punkte: [[.25 + i * .25, 0], [.25 + i * .25, .5], [.25 + i * .25, .97]], dick: .012, hell: .95, wurzel: .9 }); return aus; }
  // Locken: Haare eines Büschels laufen auf eine gemeinsame Spitze zu, die Grannen sind gebändert (dunkler Grund, helles Band, dunkle Spitze).
  const L = z < 2 ? 4 : 6, je = z < 2 ? 13 : 7; for (let k = 0; k < L; k++) {
    const m = (k + .5) / L + (r(k * 31) - .5) * .10, sp = m + (r(k * 31 + 1) - .5) * .20 + (s - 1.5) * .03, hoch = misch(.62, .98, r(k * 31 + 2)), bug = (r(k * 31 + 3) - .5) * .14, ton = misch(.6, 1, r(k * 31 + 4));
    for (let i = 0; i < je; i++) { const q = 200 + k * 97 + i * 7, x0 = m + (r(q) - .5) * 1.5 / L, l = hoch * misch(.74, 1, r(q + 1)), x1 = sp + (r(q + 2) - .5) * .05, dunkel = r(q + 4) < .5, h = ton * misch(.6, 1, r(q + 5)); aus.push({ punkte: [[x0, 0], [misch(x0, x1, .35) + bug, l * .35], [misch(x0, x1, .75) + bug, l * .7], [x1, l]], dick: misch(.010, .019, r(q + 3)), hell: h, wurzel: z === 2 ? .85 : .35, band: t => (t < .5 ? misch(z === 2 ? 1 : .72, 1.15, t * 2) : dunkel ? misch(1.15, z === 2 ? .6 : .30, klemme((t - .55) * 3)) : 1.1) }); }
  }
  return aus;
});
console.log(`Haaratlas: ${(haarbild.length / 1024).toFixed(0)} KB`);
const maehne = ([x, y, z]) => glatt(-.88, -.80, z) * glatt(-.36, -.5, z) * glatt(.52, .62, y);
// Bis zum Befall reicht das Fell; dort verschwindet es unter der Kruste, die ein gereinigter Wolf nicht trägt.
/** Fellzone: Dichte, Haarlänge von/bis, Hub, Knick. Am Kopf kurz und dicht, zur Backe hin wächst der Kragen. */
function zone(p, lun = rute(p)) {
  const [x, y, z] = p, K = kopfmass(p), ax = Math.abs(x);
  if (z < -.80 && y > .70 && lun < .3) {
    if (y > 1.045 && ax > .03) return { art: 'ohr', dicht: 7, l: [.012, .022], hub: .22 };
    if (K[2] < -1.115) return null; if (Math.hypot(ax - .0555, y - .916, z + .985) < .024) return null;
    const back = glatt(-.985, -.86, z) * glatt(.045, .10, ax) * glatt(1.02, .96, y), fang = K[2] < -1.055 ? 1 : 0;
    return { art: 'kopf', dicht: fang ? 6 : misch(10, 6, back), l: fang ? [.007, .012] : [misch(.013, .040, back), misch(.021, .075, back)], hub: fang ? .12 : misch(.2, .34, back), back };
  }
  if (lun > .3) return { art: 'rute', dicht: 1.7, l: [.07, .125], hub: .26 };
  if (y < .10) return { art: 'pfote', dicht: y < .015 ? 0 : 5, l: [.012, .024], hub: .22 };
  if (y < .47) return { art: 'bein', dicht: 2.6, l: [.018, .036], hub: .2 };
  const m = maehne(p); return { art: 'rumpf', dicht: m > .3 ? 2.1 : 1.15, l: [misch(.048, .085, m), misch(.085, .145, m)], hub: misch(.2, .32, m), m };
}
streue(haut, 5700, p => (zone(p)?.dicht ?? 0) * (1 - .95 * herd(p)), wuerfel, ({ p, n, g }) => {
  const Z = zone(p); if (!Z) return; const st = strich(p), kurz = Z.l[1] < .04, kopf = Z.art === 'kopf'; st[0] += zwischen(-.3, .3) * (kopf ? .6 : 1); st[1] += zwischen(-.25, .2) * (kopf ? .6 : 1);
  if (Z.back) { st[0] += Math.sign(p[0]) * Z.back * .5; st[1] -= Z.back * .55; }   // Backenbart nach aussen und unten
  if (Z.art === 'bein') st[2] += .55 * glatt(-.2, .6, n[2]);                             // Federn an der Rückseite
  // Benachbarte Locken teilen Ton und Länge, sonst wird das Fell zu gleichmässigem Draht.
  const S = anliegend(st, n), buesch = rau3(p[0] * 26, p[1] * 26, p[2] * 22), l = zwischen(...Z.l) * (1 + .22 * buesch), A = misch(.5, 1, ao(p, n)), h = zwischen(.85, 1.2) * A * (1 + .26 * buesch);
  const zutat = buesch > .05 ? TON.creme : TON.dunkel, anteil = kurz ? .16 * wuerfel() : klemme(.10 + .55 * Math.abs(buesch) + zwischen(-.1, .2));
  karte(haare, p, n, S, l, l * zwischen(.55, .85), Z.hub * zwischen(.7, 1.25), mischF(fellton(p, n), zutat, anteil).map(v => v * h * 1.35), g, FELD(Math.floor(wuerfel() * 4), kurz ? 2 : wuerfel() < .8 ? Math.floor(wuerfel() * 2) : 2), { knick: l > .05, spitze: 1.1, unten: .008, fall: p[1] < .6 && !kurz ? .3 : .1, tief: kurz ? .002 : .004 });
});
// Helle Büschel in der Ohrmuschel
for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const u = i / 8, p = [s * misch(.052, .105, u), misch(1.036, 1.024, u) + zwischen(-.012, .012), misch(-.930, -.905, u)], hell = zwischen(.8, 1.15); karte(haare, p, einheit([s * .15, .1, -1]), einheit([s * misch(.35, -.15, u), 1, -.05]), zwischen(.035, .055), .026, .12, TON.creme.map(v => v * hell), gewicht(p[0], 1.075, -.91), FELD(i % 4, i % 2), { knick: false, fall: 0 }); }
for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = [s * .040, .80 + (i % 3) * .008, -1.10 + i * .012]; karte(haare, p, einheit([s, .15, 0]), einheit([s * .75, zwischen(-.35, .1), .6]), zwischen(.06, .1), .022, .02, [.05, .045, .04], KOPF, FELD(3, 3), { fall: .15 }); }

console.log(`${ruhespuren(wurzel)} ruhende Spuren entfernt`);

// ---- Fernstufen
const fernfell = netz(); { const f = kuerze(roh, gewicht, 2600, .06); for (let i = 0; i < f.pos.length / 3; i++) { const p = f.pos.slice(i * 3, i * 3 + 3), n = f.nor.slice(i * 3, i * 3 + 3); f.col.splice(i * 3, 3, ...fellton(p, n).map(v => v * misch(.35, .95, ao(p, n)))); } haengean(fernfell, f); haengean(fernfell, fern(glanz, 500)); }
const fernbefall = fern(befall, 1500);
const elter = wurzel.listNodes().find(k => k.getName() === 'Fell').getParentNode() ?? wurzel.listScenes()[0]; for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); } for (const t of wurzel.listTextures()) t.dispose(); for (const m of wurzel.listMaterials()) m.dispose();
const summe = schreibe(d, elter, skin, [
  { name: 'Fell', netz: atlas.netz, bilder: fellbild, farben: false }, { name: 'Haare', netz: haare, rau: .62, bilder: { farbe: haarbild }, maske: .4, doppelt: true, raster: 4096 }, { name: 'Glanz', netz: glanz, rau: .4, raster: 4096 },
  { name: 'Befall', netz: befall, bilder: rinde, farben: false, doppelt: true, raster: 4096 }, { name: 'Fell_fern', netz: fernfell, rau: .8, raster: 4096 }, { name: 'Befall_fern', netz: fernbefall, rau: .7, doppelt: true, raster: 4096 },
]);
d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(prune({ keepLeaves: true, keepAttributes: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
