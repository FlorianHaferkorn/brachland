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
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { fern, gewichtsfeld, glatt, klemme, kugel, kurve, misch, mischF, netz, normiere, setze, strang, streu } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, eckeUV, einheit, faserzug, haarkarten, karte, mal, netzUV, pilzhut, quer, rau3, rauP, rindenatlas, schreibe, seil, streue, zug } from './hautbau.mjs';
import { augenbau, augfarbe, augmass, augton, augweg, lidabstand } from './wolfauge.mjs';
import { RUTE_RADIUS, wolfclips } from './wolfclips.mjs';
import { bahnen, band, bolzen, gewebe, platte, schiene, waben, waben2 } from './befallbau.mjs';
import { dateien, dehnfeld, glaette, haengean, hautbaum, hebe, hole, kuerze, nicke, normalenfeld, richte, ruhespuren, schlanke, stelleUm, stillespuren, glattgewicht } from './tierkoerper.mjs';

const ziel = process.argv[2]; if (!ziel) throw Error('Aufruf: node tools/tiere/wolffein.mjs <ausgabe.glb>');
const io = await dateien(12);
const d = await io.read('public/creatures/k7-wolf-gelenk.glb'), wurzel = d.getRoot(), skin = wurzel.listSkins()[0], gelenke = skin.listJoints();
const NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i])), bind = skin.getInverseBindMatrices();
const vorbild = await io.read('assets/referenz/duo02/rotfuchs.glb'), Q = Object.fromEntries(vorbild.getRoot().listSkins()[0].listJoints().map(g => [g.getName(), g.getWorldTranslation()]));

// ---- Haltung und Beine nach dem Zielbild („Gesund“, Seitenriss). Kopf hoch, Rute hängt, Mittelfuss steht senkrecht.
const HALS = { Neck1: 1.05, Neck2: .72, Neck3: -.02 }, RUTE = { Tail1: .84, Tail2: .98, Tail3: 1.06, Tail4: 1.10, Tail5: 1.12, Tail6: 1.14, Tail7: 1.18 }, KETTE = { ...HALS, ...RUTE }, FOLGE = { Neck1: 'Neck2', Neck2: 'Neck3', Neck3: 'Head', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => ['Tail' + i, 'Tail' + (i + 1)])) };
// Anteil der neuen Haltung je Clip: im Gang trägt der Wolf den Kopf tiefer, im Angriff unter dem Rücken, im Galopp weht die Rute.
const ANTEIL = { Idle: [1, 1], Walk: [.55, .9], Attack: [.15, .8], Gallop: [.3, .3], Idle_HitReact_Left: [.7, 1], Idle_HitReact_Right: [.7, 1], Death: [0, 0] };
const BEIN = { schenkel: .292, schiene: .347, mittelfuss: .168 }, drehung = {}, ort = k => k.getWorldTranslation(), weg = (a, b) => b.map((v, i) => v - a[i]), lang = v => Math.hypot(...v);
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
  const m = weg(ort(K['IKBackLeg.L']), ort(K['BackLowerLeg.L'])); steil = Math.atan2(.006, .168) - Math.atan2(m[2], m[1]);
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
// ---- Bewegungen für „Der Eimer“ (D845)
wolfclips(d, skin);
// D974: Im ruhigen Stand trägt er den Kopf 12° tiefer (Zielbild, gereinigt). Die Ohren wandern mit, bleiben aber aufgerichtet, 7° weiter zurück als vorher.
stelleUm(d, skin, ['Head', 'Ear1.L', 'Ear1.R'], K => {
  const welt = k => new Matrix4().fromArray(k.getWorldMatrix()), p = new Vector3(...ort(K.Head)), dreh = new Matrix4().makeTranslation(p).multiply(new Matrix4().makeRotationX(-.21)).multiply(new Matrix4().makeTranslation(p.clone().negate())), ziel = ['Head', 'Ear1.L', 'Ear1.R'].map((n, i) => { const alt = welt(K[n]), neu = dreh.clone().multiply(alt); return [K[n], i ? new Matrix4().makeRotationX(.12).multiply(alt).setPosition(new Vector3().setFromMatrixPosition(neu)) : neu]; });
  for (const [k, m] of ziel) { const o = new Vector3(), q = new Quaternion(), g = new Vector3(); welt(k.getParentNode()).invert().multiply(m).decompose(o, q, g); k.setTranslation(o.toArray()).setRotation(q.toArray()); }
}, [], undefined, 24, 'Idle');
// D971: Der Boden trägt die Rute in jedem Clip. Beim Angriff sank sie sonst mit der Hinterhand 9 cm tief ein.
for (const a of wurzel.listAnimations()) {
  const zeiten = a.listChannels().find(c => c.getTargetNode()?.getName() === 'Tail1' && c.getTargetPath() === 'rotation')?.getSampler().getInput(); if (!zeiten || zeiten.getCount() < 2) continue;
  stelleUm(d, skin, Object.keys(RUTE), K => Object.keys(RUTE).forEach((n, i) => {
    const A = ort(K[n]), w = weg(A, ort(K[FOLGE[n]])), l = lang(w), ruht = RUTE_RADIUS[i] - A[1]; if (w[1] >= ruht) return;
    const y = klemme(ruht, -l * .95, l * .95), k = Math.sqrt(l * l - y * y) / (Math.hypot(w[0], w[2]) || 1e-6); richte(K[n], w, [w[0] * k, y, w[2] * k]);
  }), [], undefined, (zeiten.getCount() - 1) / Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0])), a.getName());
}
if (process.env.NUR_CLIPS) { await io.write(ziel, d); process.exit(0); }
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
const rohgewicht = (x, y, z) => { const o = glatt(1.03, 1.06, y) * glatt(-.79, -.84, z) * glatt(.03, .05, Math.abs(x)); if (o < .01) return feld(x, y, z); const s = x < 0 ? '.L' : '.R', t = glatt(1.06, 1.11, y); return normiere([[NR.Head, 1 - o], [NR['Ear1' + s], o * (1 - t)], [NR['Ear3' + s], o * t]]); };

// ---- Verformung Rotfuchs → Wolf. Paare: Ort am Fuchs, Ort am Wolf (Meter, Blick nach −Z). Der Fuchskopf ist leicht gedreht.
// Die Wolfsorte sind am Seitenriss des Zielbilds abgenommen (`umriss.mjs`), abzüglich der Haarlänge; Breiten nach dem grossen Bild.
const fuchs = hautbaum([hole(vorbild, 'Rotfuchs · gesunder Stand', p => p)], { zelle: 60, weit: .25, ab: .006 });
const paare = [
  // Kopf: Profil oben, dann Unterkiefer
  [[-.006, .429, -.42], [0, .848, -1.083]], [[-.007, .452, -.40], [0, .885, -1.045]], [[-.008, .477, -.38], [0, .933, -1.0]], [[-.007, .498, -.36], [0, .992, -.965]], [[-.007, .504, -.33], [0, 1.036, -.915]], [[-.006, .503, -.30], [0, 1.045, -.86]],
  [[-.010, .385, -.43], [0, .771, -1.070]], [[-.006, .376, -.41], [0, .759, -1.036]], [[-.006, .374, -.36], [0, .762, -.965]], [[-.006, .374, -.32], [0, .755, -.89]], [[-.005, .355, -.28], [0, .715, -.845]],
  // Nasenspiegel: hoher, runder Ballen statt des flachen Dreiecks am Fuchs; der Fuchskopf ist gedreht, seine Nasenmitte liegt bei x = −.012
  [[-.0109, .4023, -.4481], [0, .806, -1.139]], [[-.0114, .4073, -.4474], [0, .819, -1.138]], [[-.0125, .4153, -.4368], [0, .834, -1.117]], [[-.0096, .3947, -.4445], [0, .786, -1.128]],
  [[-.0293, .4087, -.4372], [-.026, .816, -1.119]], [[.0033, .4073, -.4383], [.026, .816, -1.119]], [[-.0253, .4009, -.4384], [-.0215, .798, -1.120]], [[.0010, .4009, -.4384], [.0215, .798, -1.120]],
  // Rückenlinie vom Nacken bis zur Rutenwurzel
  [[0, .487, -.26], [0, 1.03, -.79]], [[0, .460, -.24], [0, .998, -.72]], [[0, .438, -.22], [0, .975, -.655]], [[0, .427, -.20], [0, .957, -.60]], [[0, .419, -.16], [0, .95, -.49]], [[0, .410, -.10], [0, .943, -.35]], [[0, .403, -.02], [0, .938, -.16]], [[0, .407, .06], [0, .934, .02]], [[0, .411, .12], [0, .915, .12]], [[0, .413, .16], [0, .895, .185]], [[0, .407, .20], [0, .857, .245]],
  // Kehle, Brust, Bauch, Leiste
  [[0, .329, -.26], [0, .69, -.80]], [[0, .297, -.24], [0, .655, -.75]], [[0, .264, -.22], [0, .605, -.695]], [[0, .229, -.18], [0, .53, -.60]], [[0, .226, -.12], [0, .475, -.43]], [[0, .234, -.06], [0, .492, -.27]], [[0, .248, .02], [0, .52, -.10]], [[0, .259, .08], [0, .56, .01]],
];
// Kopf in Querschnitten: Fang als Kasten mit fast geraden Seiten, klarer Stirnabsatz, breite Backen (Vorderansicht des Zielbilds).
// Die Lefze (y Fuchs .40) hängt über den schmaleren Unterkiefer (.385), sonst liest sich die Maullinie als Lächeln.
// [z Fuchs, z Wolf, je Höhe: y Fuchs, halbe Breite, y Wolf]
for (const [zf, z, liste] of [
  [-.435, -1.117, [[.40, .029, .790], [.415, .028, .817]]], [-.425, -1.094, [[.385, .022, .772], [.40, .046, .786], [.415, .046, .822]]],
  [-.41, -1.062, [[.385, .027, .765], [.40, .054, .786], [.415, .057, .828], [.43, .041, .852]]], [-.395, -1.032, [[.385, .031, .763], [.40, .058, .786], [.415, .062, .833], [.43, .052, .861], [.445, .028, .879]]],
  [-.38, -1.0, [[.385, .037, .760], [.40, .064, .786], [.415, .069, .835], [.43, .062, .868], [.445, .046, .896], [.46, .034, .922]]],
  [-.365, -.974, [[.385, .044, .757], [.40, .074, .786], [.415, .088, .834], [.43, .094, .868], [.445, .084, .902], [.46, .076, .937], [.475, .061, .968]]],
  [-.35, -.946, [[.40, .096, .789], [.415, .114, .835], [.43, .123, .873], [.445, .120, .910], [.46, .111, .947], [.475, .095, .980], [.49, .066, 1.008]]],
  [-.335, -.918, [[.385, .058, .756], [.40, .112, .796], [.415, .130, .838], [.43, .136, .875], [.445, .131, .912], [.46, .120, .950], [.475, .103, .985]]],
  [-.32, -.89, [[.40, .128, .792], [.415, .148, .835], [.43, .152, .874], [.445, .144, .912], [.46, .128, .950]]], [-.30, -.85, [[.40, .138, .780], [.415, .157, .826], [.43, .158, .870]]],
]) for (const [yf, b, y] of liste) for (const s of [-1, 1]) { const o = [-.004 - .003 * klemme((zf + .441) / .08), yf, zf], t = fuchs.wurf(o, [s, 0, 0]); if (t !== undefined) paare.push([[o[0] + s * t, yf, zf], [s * b, y, z]]); }
const kreis = (o, h) => { const t = fuchs.wurf(o, h); return t === undefined ? null : o.map((v, i) => v + h[i] * t); };
for (const s of [-1, 1]) {
  const L = s < 0 ? '.L' : '.R', je = (von, nach) => paare.push([von, [s * nach[0], nach[1], nach[2]]]), spiegel = (r, l, nach) => je(s > 0 ? r : l, nach), l = (n, z) => je(Q[n + L], z);
  // Auge: Mitte, vier Ränder und das Lid darüber und darunter. Die Öffnung steht höher und flacher geneigt als beim Fuchs, das Lid ist schmal, darüber steht die Braue 8 mm vor. Die Augenfläche schaut 29° zur Seite (Wolf rund 25 bis 30°); rechts ist die Neigung kleiner angesetzt, weil das rechte Auge des Fuchses 11° weiter zur Seite steht.
  const a = s > 0 ? [.0266, .4509, -.3794] : [-.0473, .4509, -.3739]; for (const [u, v, w = v * 1.35, braue = 0] of [[0, 0], [.013, 0], [-.013, 0], [0, .0085, .0076], [0, -.0085, -.0088], [0, .017, .0118, .012], [0, -.017, -.0160]]) paare.push([[a[0] + s * u * .75, a[1] + v, a[2] + u * .65], [s * (.0525 + u * 1.16), .916 + w + u * .40, -.985 + u * (s > 0 ? .34 : .56) - braue]]);
  // Ohr: Wurzel innen, aussen, hinten; halbe Höhe; Spitze. Breit und aufrecht wie beim Wolf.
  spiegel([.025, .507, -.314], [-.033, .507, -.306], [.040, 1.030, -.930]); spiegel([.072, .512, -.287], [-.082, .514, -.282], [.128, 1.006, -.890]); spiegel([.058, .508, -.281], [-.067, .51, -.274], [.088, 1.030, -.815]);
  spiegel([.043, .537, -.298], [-.05, .536, -.291], [.049, 1.094, -.950]); spiegel([.075, .542, -.289], [-.083, .537, -.28], [.139, 1.084, -.912]); spiegel([.064, .536, -.283], [-.074, .537, -.274], [.100, 1.094, -.856]); spiegel([.069, .5615, -.29], [-.076, .5615, -.279], [.098, 1.144, -.937]); spiegel([.060, .5535, -.294], [-.067, .5535, -.284], [.079, 1.132, -.945]); spiegel([.0765, .5535, -.289], [-.0835, .5535, -.278], [.118, 1.128, -.924]);
  // Breite von Hals, Brust, Lende, Becken
  for (const [x, y, z, X, Y, Z] of [[.072, .398, -.26, .14, .85, -.77], [.061, .359, -.22, .13, .76, -.66], [.072, .318, -.16, .155, .69, -.50], [.069, .328, -.10, .16, .70, -.34], [.066, .339, -.02, .148, .72, -.15], [.058, .346, .08, .128, .745, .03], [.080, .292, .16, .158, .65, .185], [.068, .325, .22, .115, .71, .268]]) je([s * x, y, z], [X, Y, Z]);
  // Hinterbacke und Vorderrand des Schenkels
  for (const [y, X, Y, Z] of [[.30, .10, .65, .297], [.26, .115, .55, .296]]) je(kreis([s * .05, y, .17], [0, 0, 1]), [X, Y, Z]); for (const [y, X, Y, Z] of [[.26, .115, .57, .042], [.24, .128, .49, .072]]) je(kreis([s * .05, y, .15], [0, 0, -1]), [X, Y, Z]);
  l('Oberarm', [.12, .69, -.53]); l('Unterarm', [.14, .495, -.465]); l('Oberschenkel', [.115, .77, .172]); l('Unterschenkel', [.140, .500, .112]); l('Hintermittelfuss', [.153, .263, .362]);
  // Läufe: vier Ränder je Höhe. Vorn [Höhe Fuchs, Höhe Wolf, vorn, hinten, Mitte x, halbe Breite], hinten ebenso.
  const achse = (A, B, y) => { const t = (y - A[1]) / (B[1] - A[1]); return A.map((v, i) => misch(v, B[i], t)); };
  for (const [oben, unten, liste] of [['Unterarm', 'Vordermittelfuss', [[.19, .42, -.552, -.428, .142, .046], [.135, .30, -.558, -.450, .145, .041], [.10, .22, -.562, -.470, .146, .038]]], ['Vordermittelfuss', 'Vorderzehen', [[.06, .135, -.570, -.500, .147, .036]]], ['Hintermittelfuss', 'Hinterzehen', [[.105, .205, .314, .386, .153, .031], [.075, .150, .322, .384, .153, .030], [.05, .108, .312, .384, .153, .034]]]])
    for (const [y, Y, vorn, hinten, X, b] of liste) { const m = achse(Q[oben + L], Q[unten + L], y), aussen = Math.sign(m[0]); for (const [h, ort] of [[[0, 0, -1], [X, Y, vorn]], [[0, 0, 1], [X, Y, hinten]], [[aussen, 0, 0], [X + b, Y, (vorn + hinten) / 2]], [[-aussen, 0, 0], [X - b, Y, (vorn + hinten) / 2]]]) { const p = kreis(m, h); if (p) je(p, ort); } }
  // Unterschenkel schräg zur Laufachse
  for (const [t, v, h, X, b] of [[.33, [.368, .158], [.468, .280], .143, .05], [.68, [.297, .250], [.363, .306], .15, .034]]) { const A = Q['Unterschenkel' + L], B = Q['Hintermittelfuss' + L], m = A.map((q, i) => misch(q, B[i], t)), d2 = einheit([0, B[2] - A[2], A[1] - B[1]]), mitte = [(v[0] + h[0]) / 2, (v[1] + h[1]) / 2]; for (const [r, ort] of [[d2.map(q => -q), [X, ...v]], [d2, [X, ...h]], [[Math.sign(m[0]), 0, 0], [X + b, ...mitte]], [[-Math.sign(m[0]), 0, 0], [X - b, ...mitte]]]) { const p = kreis(m, r); if (p) je(p, ort); } }
  for (const [n, z] of [['Vorderzehen', -.592], ['Hinterzehen', .326]]) { const t = Q[n + L], x = n[0] === 'V' ? .147 : .153; for (const [dx, y, dz] of [[0, 0, 0], [0, .012, -.032], [.016, .008, -.01], [-.016, .008, -.01]]) je([t[0] + dx, y, t[2] + dz], [x + s * dx * 3.8, y * 3.8 + .001, z + dz * 2.5]); }
}
// Rute: Achse und Umfang, hängend wie im Seitenriss.
{ const A = ['Lunte0', 'Lunte1', 'Lunte2', 'Lunte3', 'Lunte4'].map(n => Q[n]), B = [[0, .795, .28], [0, .67, .356], [0, .51, .448], [0, .35, .532], [0, .215, .600]], R = [0, .95, 1.05, 1.1, 1.05]; for (let i = 0; i < 5; i++) { paare.push([A[i], B[i]]); if (!i) continue; const ta = einheit(A[i].map((v, k) => v - A[i - 1][k])), tb = einheit(B[i].map((v, k) => v - B[i - 1][k])), ua = anliegend([1, 0, 0], ta), ub = anliegend([1, 0, 0], tb), va = quer(ua, ta), vb = quer(ub, tb); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) paare.push([A[i].map((q, k) => q + (ua[k] * a + va[k] * b) * .03), B[i].map((q, k) => q + (ub[k] * a + vb[k] * b) * .03 * R[i])]); } paare.push([[0, .016, .46], [0, .150, .627]]); }
const lege = dehnfeld(paare), teil = n => hole(vorbild, n, lege), roh = teil('Rotfuchs · gesunder Stand'), rand = teil('Lidwinkel und Nasenspiegel');
// D964: Der Nasenspiegel des Fuchses läuft oben und unten spitz zu, der des Wolfs ist ein breiter Block. Die Ecken gehen nach aussen, Haut und Spiegel gemeinsam.
for (const n of [roh, rand]) for (let i = 0; i < n.pos.length; i += 3) {
  const [x, y, z] = n.pos.slice(i, i + 3); if (z > -1.095 || y < .77) continue; const a = x / .026, b = (y - .809) / .025, q = a * a + b * b, w = glatt(-1.098, -1.116, z) * glatt(2.9, 1.2, q); if (w <= 0 || q < 1e-6) continue;
  const f = 1 + (b > 0 ? .26 : .20) * (2 * a * b / q) ** 2 * w; n.pos[i] = x * f; n.pos[i + 1] = .809 + (y - .809) * f;
}
// Mähne, Brust und Hosen tragen auf; Rumpf und Läufe bleiben trocken.
glaette(roh, 9, p => glatt(-.92, -.85, p[2]) * glatt(.1, .16, p[1]) * (1 - glatt(1.0, 1.03, p[1])));
glaette(roh, 3, p => glatt(1.05, 1.09, p[1]) * glatt(-.8, -.84, p[2]));
hebe(roh, ([x, y, z]) => { const hals = glatt(-.90, -.80, z) * glatt(-.36, -.52, z) * glatt(.52, .62, y), brust = glatt(-.36, -.5, z) * glatt(.7, .58, y) * glatt(.44, .52, y), knubbel = .5 + .5 * rau3(x * 15, y * 13, z * 11); return hals * .018 * knubbel + brust * .008 * knubbel + .006 * knubbel * glatt(.5, .65, y) * glatt(-.9, -.8, z); });
// Vier Zehen je Pfote: gewölbte Ballen mit Knöchel, dazwischen Furchen bis zur Spitze; die äusseren sitzen etwas zurück.
/** Zehenmass einer Stelle: Abstand zur Zehenmitte (0 bis 1 an der Furche), Weg nach vorn (m), aussen (0 oder 1). Vor der Pfote null. */
let KURZ = 1, ENG = 1;   // D976, D1051: Die Pfote wird nach dem Formen gestaucht und verschmälert; ab dann rechnet `zehe` vom neuen Mass zurück.
/** D1051: Breite der Pfote je Höhe und Weg nach vorn, an der Fessel unverändert. */
const enge = (y, dz) => misch(1, ENG, glatt(.120, .060, y) * glatt(.015, .055, dz));
function zehe([x, y, z]) { const v = z < 0, d0 = (v ? -.592 : .326) - z, dz = d0 < .015 ? d0 : .015 + (d0 - .015) / KURZ, dx = (Math.abs(x) - (v ? .147 : .153)) / enge(y, dz); if (y > .10 || Math.abs(dx) > .09 || dz < -.01 || dz > .16) return null; const m = Math.abs(dx); return { d: Math.min(Math.abs(m - .017), Math.abs(m - .051)) / .017, dz, aussen: glatt(.030, .038, m) }; }
hebe(roh, (p, n) => { const q = zehe(p); if (!q) return 0; const d = Math.min(1, q.d), w = glatt(.095, .070, p[1]) * glatt(.005, .035, q.dz) * glatt(-.75, -.35, n[1]), knoechel = Math.exp(-(((q.dz - .058 + .012 * q.aussen) / .022) ** 2)) * glatt(.1, .7, n[1]); return w * (.0070 * (1 - d * d) - .0125 * d ** 4 * misch(1, .60, glatt(.080, .105, q.dz)) + .010 * knoechel * (1 - .7 * d * d) - .012 * q.aussen * glatt(.075, .10, q.dz)); });
// D976: Im Zielbild ist die Pfote kurz und hoch gewölbt. Vorn ein Sechstel kürzer, der Zehenrücken höher.
for (let i = 0; i < roh.pos.length; i += 3) { const [x, y, z] = roh.pos.slice(i, i + 3), v = z < 0, dz = (v ? -.592 : .326) - z; if (y > .12 || dz < .015 || dz > .17 || Math.abs(Math.abs(x) - (v ? .147 : .153)) > .09) continue; { const m = v ? .147 : .153; ENG = .86; roh.pos[i] = Math.sign(x) * (m + (Math.abs(x) - m) * enge(y, dz)); ENG = 1; } roh.pos[i + 2] = (v ? -.592 : .326) - .015 - (dz - .015) * .83; roh.pos[i + 1] = y * (1 + .20 * glatt(.015, .055, dz) * glatt(.115, .06, y) * glatt(.004, .03, y)); }
KURZ = .83; ENG = .86;
// D979: Die Ferse läuft nach hinten spitz zu, darunter fällt der Lauf gerade ab.
hebe(roh, (p, n) => (p[2] > .30 && p[1] > .19 && p[1] < .32 && Math.abs(p[0]) > .09 ? .013 * glatt(.2, .8, n[2]) * Math.exp(-(((p[1] - .250) / .020) ** 2)) : 0));
// D960: Augapfel und Lider sind eigene Netze. Vom Fuchs bleiben Nase und Lefzen; seine Lider und die Haut unter den neuen fallen weg.
const rohganz = roh.idx, [auge, lid] = augenbau(hautbaum([roh]).wurf);
{ const mitte = (n, t) => [0, 1, 2].map(k => (n.pos[n.idx[t] * 3 + k] + n.pos[n.idx[t + 1] * 3 + k] + n.pos[n.idx[t + 2] * 3 + k]) / 3), ohne = (n, weg) => { const aus = []; for (let t = 0; t < n.idx.length; t += 3) if (!weg(mitte(n, t))) aus.push(n.idx[t], n.idx[t + 1], n.idx[t + 2]); n.idx = Uint32Array.from(aus); }, nah = p => { const [a, v, w] = augmass(p); return p[2] < -.9 && Math.abs(w) < .035 && Math.abs(a) < .05 && Math.abs(v) < .05 ? lidabstand(a, v) : 9; };
  ohne(roh, p => nah(p) < .0095); ohne(rand, p => nah(p) < 1); }
const { naechste, ecke, art, ao, wurf } = hautbaum([roh, rand, lid, auge], { zelle: 60, weit: .25, ab: .006 });
// Rutenmarke: Am Fuchs enden Mittelfuss und Hinterbacke vor dieser Linie [Höhe, z], die Rutenhaut liegt dahinter. Der linke Hinterlauf steht weiter hinten, dort trennt die Seite.
{ const grenze = stufen([[0, .33], [.03, .3], [.05, .225], [.2, .224], [.27, .226], [.30, .234], [.345, .243], [.37, .226], [.4, .22]]);
  const kern = hole(vorbild, 'Rotfuchs · gesunder Stand', p => p).pos, marke = new Float32Array(kern.length / 3); for (let i = 0; i < marke.length; i++) { const [x, y, z] = kern.slice(i * 3, i * 3 + 3); marke[i] = glatt(-.006, .006, z - grenze(y)) * (y < .27 && x < -.0365 ? 0 : 1); }
  let zuletzt = [], wert = 0; rutenmarke = p => { if (p[2] < .2 || p[1] > .88) return 0; if (p[0] !== zuletzt[0] || p[1] !== zuletzt[1] || p[2] !== zuletzt[2]) { wert = marke[ecke(p)] ?? 0; zuletzt = [...p]; } return wert; }; }
// Das Feld springt, wo Körperteile im Raum nah und auf der Haut fern liegen (Kehle, Handwurzel, Rute am Lauf). Entlang der Haut geglättet, gilt es für Fell, Haare und Befall gleich.
const hautgewicht = glattgewicht(roh, rohgewicht, wurzel.listSkins()[0].listJoints().length, 26), gewicht = (x, y, z) => hautgewicht[ecke([x, y, z])] ?? KOPF;
const haut = kuerze(roh, gewicht, 11900); console.log(`Körper: ${roh.idx.length / 3} → ${haut.idx.length / 3} Dreiecke`);
haengean(haut, kuerze(rand, gewicht, 660, .05)); for (const n of [lid, auge]) haengean(haut, kuerze(n, gewicht, n.idx.length / 3, 0));

// ---- Strich und Farbe
/** Anteil 1 = Rute (z allein genügt nicht: sie hängt neben den Hinterläufen). */
const rute = p => istRute(p);
/** Lage zwischen Bauch (0) und Rückenlinie (1) am Seitenriss. */
const oben = stufen([[-.93, 1.04], [-.80, 1.04], [-.655, .98], [-.49, .94], [-.16, .915], [.12, .89], [.245, .84], [.3, .79]]), unten = stufen([[-.93, .76], [-.80, .665], [-.70, .56], [-.60, .50], [-.27, .49], [.01, .56], [.3, .56]]);
const lage = (y, z) => (y - unten(z)) / (oben(z) - unten(z));
/** Kopfkoordinaten der Zeichnung: Auge (.072, .985, −1.058), Nase (0, .912, −1.238), Scheitel (0, 1.062, −.945). */
const KM = (() => { const S = [[.916, -.985], [.802, -1.122], [1.036, -.915]], T = [[.985, -1.058], [.912, -1.238], [1.062, -.945]], m = new Matrix4().set(S[0][0], S[0][1], 1, 0, S[1][0], S[1][1], 1, 0, S[2][0], S[2][1], 1, 0, 0, 0, 0, 1).invert(); return [0, 1].map(k => new Vector3(T[0][k], T[1][k], T[2][k]).applyMatrix4(m)); })();
const kopfmass = ([x, y, z]) => [x * 1.29, KM[0].x * y + KM[0].y * z + KM[0].z, KM[1].x * y + KM[1].y * z + KM[1].z];
function strich(p) { const S = strichgrund(p), A = p[2] < -.9 ? augweg(p) : null; return A ? einheit(S).map((x, k) => misch(x, A.d[k], A.g)) : S; }
function strichgrund([x, y, z]) {
  if (y < .12) { const q = zehe([x, Math.min(y, .0999), z]), w = q ? glatt(.12, .075, y) * glatt(.010, .045, q.dz) : 0; if (w > 0) return einheit([0, misch(-1, -.55, w), misch(.12, -1, w)]); }   // D1051: Auf dem Zehenrücken liegt das Haar nach vorn; vorher lief es dort nach hinten und liess Haut frei
  if (y > 1.05 && z < -.8 && Math.abs(x) > .035) return [x * 2, 1, .15];
  const lun = rute([x, y, z]), ko = glatt(-.80, -.90, z), be = glatt(.52, .40, y) * (1 - lun) * (1 - ko), hals = glatt(-.45, -.62, z), a = [x * 1.2, misch(-.5, -1.0, hals), 1], b = [x * 4.5, .75 - (y < .85 ? .75 : 0), 1], c = [0, -1, .12], e = [0, -1, .52]; return [0, 1, 2].map(k => ((a[k] * (1 - ko) + b[k] * ko) * (1 - be) + c[k] * be) * (1 - lun) + e[k] * lun);
}
const TON = { grau: [.100, .072, .056], dunkel: [.020, .016, .013], sand: [.222, .134, .084], creme: [.31, .228, .180], stroh: [.36, .232, .152], rost: [.195, .104, .062], lauf: [.36, .265, .200], blass: [.47, .41, .37], ocker: [.300, .180, .102] };
/** Läufe, Hals und Kragen am Zielbild nachgemessen (22.12.2026): Die Läufe waren dort zwei- bis dreimal so hell. Helligkeit je Körperteil, an denselben Stellen von Zielbild und Vorschau abgemessen: Rumpf und Backe waren zu hell, die Stirn zu stumpf. */
/** D1040: Grundton unter dem Tageslicht des Spiels (`klartag`) gemessen; die Vorschau zeigt nur Verhältnisse. `KARTE` ist der Anteil der Haarfarbe im Material, damit die Eckenfarben ihre 8 Bit ausnutzen. */
const HELL = .53, HELL_KOPF = .62, KUEHL = 1.1, LAUF = .96, KARTE = .78;
/** Wie grau das Fell an dieser Stelle ist (0 bis 1). Im Zielbild sind Rücken, Kragen, Stirn, Wange und Rutenoberseite fast farblos (Rot zu Blau 1,4), Flanke, Bauch und Läufe ocker (2,1 bis 2,4). */
function kuehle([x, y, z]) {
  const lun = rute([x, y, z]), u = lage(y, z), kopf = glatt(-.83, -.92, z) * glatt(.66, .74, y), rumpf = (1 - kopf) * (1 - lun) * glatt(.44, .54, y), K = kopfmass([x, y, z]), ax = Math.abs(K[0]);
  const g = .30 + rumpf * misch(.10 + .52 * glatt(.42, .78, u), .46, glatt(-.5, -.66, z)) + .34 * lun + .52 * kopf + .12 * (1 - glatt(.14, .24, y)) - .50 * kopf * glatt(-1.03, -1.07, K[2]) * glatt(.055, .025, ax) * glatt(.925, .95, K[1])   // Nasenrücken bleibt rostbraun
    - .46 * kopf * glatt(1.020, 1.050, K[1]) * glatt(.030, .050, ax);   // D1055: Ohren bleiben ocker, im Zielbild Rot zu Blau 2,0 bis 2,7
  return klemme(g * KUEHL, 0, .94);
}
/** Vom gemessenen Farbverhältnis zur Farbe im Spiel: entfärbt nach Ort, dunkler nach Tageslicht. */
const grundton = (f, p, mal = HELL) => { const L = .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; return mischF(f, [L * 1.04, L, L * .93], kuehle(p)).map(v => v * mal); };
function tonwert([x, y, z], K = kopfmass([x, y, z])) {
  // D961, zweite Messung am helleren Haaratlas: So viel fehlte je Körperteil noch zum Zielbild.
  const lun = rute([x, y, z]), beine = glatt(.47, .43, y) * (1 - lun), koerper = (1 - lun) * glatt(-.90, -.84, z) * glatt(.43, .47, y), u = lage(y, z), halsig = glatt(-.55, -.64, z), keulig = glatt(-.02, .06, z) * glatt(.88, .80, y);
  const heben = 1 + beine * misch(.22, .34, glatt(.14, .08, y)) + koerper * (.36 * halsig + (1 - halsig) * (.62 * glatt(.32, .12, u) * (1 - keulig) - .40 * glatt(.30, .42, u) * glatt(.90, .74, u) * (1 - keulig) + .42 * glatt(.84, .96, u) - .14 * keulig * glatt(.26, .20, z) + .10 * keulig * glatt(.20, .28, z))) + lun * (.32 * glatt(.24, .32, y) - .28 * glatt(.24, .16, y)) + glatt(-.84, -.90, z) * glatt(.74, .78, y) * (.30 * glatt(.075, .10, Math.abs(x)) * glatt(1.03, 1.0, y) + .10 * glatt(1.045, 1.06, y) * glatt(.03, .04, Math.abs(x)));
  const ax = Math.abs(K[0]), kopf = glatt(-.83, -.92, z) * glatt(.66, .74, y), rumpf = glatt(.46, .58, y) * (1 - kopf), backe = glatt(.045, .10, ax) * glatt(1.02, .95, K[1]) * glatt(-1.09, -1.02, K[2]);
  return misch(1, HELL_KOPF / HELL, glatt(-.86, -1.00, z) * glatt(1.0, .95, y)) * misch(1, misch(.98, misch(1.02, LAUF, glatt(.20, .40, y)), glatt(.07, .15, y)), beine) * misch(1, .44, lun) * misch(1, misch(misch(1.12, .64, halsig), .56, keulig), koerper) * misch(1, .72, koerper * halsig * glatt(.42, .15, u)) * misch(1, .84, koerper * glatt(-.05, .10, z) * glatt(.70, .85, u)) * heben * misch(1, misch(.95, .85, glatt(.02, .24, z)), rumpf) * misch(1, misch(1, .92, backe) * misch(1, 1.22, glatt(.985, 1.01, K[1]) * glatt(.075, .04, ax) * glatt(1.075, 1.055, K[1])) * misch(1, 1.35, glatt(-1.07, -1.11, K[2])), kopf) * misch(1, 1.15, glatt(.15, .06, y))
    * misch(1, .48, glatt(-.72, -.62, z) * glatt(-.34, -.44, z) * glatt(.40, .50, y) * glatt(.76, .64, y) * (1 - lun)) * misch(1, .50, lun * glatt(.36, .26, y));   // D1056: Schulter und Rutenspitze am Zielbild
}
/** D967: Narbe des Befalls, wie im Zielbild am gereinigten Tier: schräg vom Ellbogen zum Rücken, darüber gerötete Haut mit kurzem, dünnem Haar. Abweichung vom Bild: Querfalten statt Fadenstichen, genäht hat ihn niemand. Am befallenen Tier liegt sie unter der Wunde. */
const NAHT = [[-.58, .640], [-.25, .795]];
function narbe([x, y, z]) {
  if (x > -.03 || z < -.75 || z > -.1) return null; const [a, b] = NAHT, dz = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dz, dy), t = ((z - a[0]) * dz + (y - a[1]) * dy) / L / L, d = (-(z - a[0]) * dy + (y - a[1]) * dz) / L + .016 * Math.sin(Math.PI * klemme(t)) + .003 * rau3(z * 40, y * 40, 3), r1 = rau3(z * 22, y * 22, 7);
  const hof = glatt(.125, .035, d + .020 * r1) * glatt(-.030, -.010, d + .006 * r1) * glatt(-.05, .06, t) * glatt(1.06, .92, t); if (hof < .01) return null;
  const drin = glatt(-.01, .02, t) * glatt(1.01, .98, t), k = t * L / .019 + 1.1 * rau3(t * 9, 3, 5), q = Math.floor(k), da = .5 + .5 * rau3(q * 7.3, 1.7, 9.1), falte = Math.abs(k - q - .5 + d * 22 * rau3(q * 3.1, 8, 2));   // Querfalten: jede anders lang, schräg und tief
  return { hof, licht: hof * glatt(-.012, .002, d), naht: drin * misch(.55, 1, glatt(-.35, .25, rau3(t * 14, 6, 1))) * glatt(.0040 + .0030 * da, .0022, Math.abs(d)), wulst: drin * glatt(.013, .006, Math.abs(d)), falte: drin * glatt(.25, .6, da) * glatt(.20, .06, falte) * glatt(.008 + .012 * da, .004, Math.abs(d + .004 * rau3(q * 5, 2, 2))) };
}
/** Haar über der Naht wird so weit gekürzt, dass es davor endet; mitten auf ihr wächst keins (0). */
function bisNaht(p, S, l, n) { const Q = [n[1] * S[2] - n[2] * S[1], n[2] * S[0] - n[0] * S[2], n[0] * S[1] - n[1] * S[0]], frei = t => [0, -.28, .28].every(q => (narbe(p.map((x, k) => x + S[k] * t + Q[k] * q * l))?.wulst ?? 0) < .25); if (!frei(0)) return 0; for (let t = .004; t < l; t += .004) if (!frei(t)) return Math.max(0, t - .003); return l; }
/** D979: Sprunggelenk wie im Zielbild: Rinne zwischen Schienbein und Achillessehne, heller Sehnenkamm, Knöchel. Alle Werte 0 bis 1, sonst null. */
function sprung([x, y, z]) {
  const ax = Math.abs(x); if (z < .20 || z > .41 || y < .17 || y > .43 || ax < .09 || ax > .22) return null;
  const hinten = y > .363 ? misch(.306, .290, (y - .363) / .06) : misch(.386, .306, (y - .250) / .113), lang = glatt(.425, .385, y) * glatt(.246, .268, y), ab = hinten - z;   // Hinterkante des Laufs in dieser Höhe
  return { rinne: lang * glatt(.013, .004, Math.abs(ab - .027) * .82), kamm: lang * glatt(.012, .004, Math.abs(ab - .006) * .82), knoechel: Math.exp(-(((y - .240) / .014) ** 2) - ((z - .340) / .013) ** 2) };
}
function fellton(p, n, hell = 0) {
  const c = fellgrund(p, n, hell), q = sprung(p); if (!q) return c; const L = tonwert(p);
  return mischF(c, TON.creme.map(v => v * L), klemme(.42 * q.kamm + .55 * q.knoechel)).map(v => v * (1 - .58 * q.rinne * (1 - q.knoechel)));
}
function fellgrund([x, y, z], n, hell = 0) {
  const ganz = tonwert([x, y, z]);
  const w = .5 * rau3(x * 11, y * 11, z * 9) + .5 * rau3(x * 30, y * 24, z * 16), kopf = glatt(-.83, -.92, z), lun = rute([x, y, z]), u = lage(y, z), hals = glatt(-.5, -.64, z);
  let c = mischF(TON.grau, TON.sand, klemme(.34 + .3 * w + .5 * glatt(.55, .15, u)));
  c = mischF(c, TON.dunkel, klemme(glatt(.52, .92, u + .13 * w) * misch(.78, .5, hals) * (1 - lun) + lun * (.06 + .24 * w + .70 * glatt(.05, .70, .45 * n[1] + .89 * n[2]) + .95 * glatt(.36, .25, y + .03 * w)) + .3 * glatt(.1, .4, w) * glatt(.5, .8, u) * (1 - lun)));
  { const keule = glatt(-.02, .08, z) * (1 - lun) * glatt(.42, .52, y) * glatt(.86, .74, y); c = mischF(c, TON.rost, .30 * keule * klemme(.7 + .6 * w)); c = mischF(c, TON.stroh, .42 * keule * glatt(.76, .62, y)); c = mischF(c, TON.stroh, .75 * keule * glatt(.235, .285, z + .02 * w) * glatt(.80, .70, y)); }   // D961: Keule rostbraun, ihre Hinterkante hell
  c = mischF(c, TON.stroh, klemme(.75 * misch(1, .35, hals) * glatt(-.25, -.8, n[1]) * glatt(.42, .52, y) * (1 - kopf) * (1 - lun) + .22 * hals * glatt(.42, .15, u)));
  c = mischF(c, TON.stroh, .80 * lun * glatt(.55, 0, .45 * n[1] + .89 * n[2]) * glatt(.27, .40, y + .03 * w) * klemme(.75 + .5 * w));   // Rutenseite sandhell, Oberseite dunkel; D976: das letzte Fünftel schwarz
  c = mischF(c, TON.stroh, .72 * glatt(.52, .24, u + .10 * w) * glatt(.42, .50, y) * (1 - kopf) * (1 - lun) * misch(1, .40, hals));   // D961: untere Flanke und Brust sandhell
  c = mischF(c, TON.dunkel, .50 * glatt(.70, .90, u + .10 * w) * (1 - kopf) * (1 - lun) * misch(1, .45, hals));   // D966: dunkler Sattel
  { const hinten = misch(.45, 1, glatt(-.35, .05, z)) * glatt(-.62, -.45, z) * (1 - lun) * glatt(.56, .68, y), b = rau3(x * 9 + 3, y * 20 + z * 9, z * 15) + .25 * w; c = mischF(c, TON.dunkel, .80 * hinten * glatt(.10, -.10, b)); c = mischF(c, TON.creme.map(v => v * 1.25), .90 * hinten * glatt(.10, .28, b)); }   // D968: dunkle Flecken mit hellen Büscheln
  { const hl = glatt(-.1, .1, z), ocker = mischF(TON.stroh, TON.rost, .30).map(v => v * misch(.80, .62, hl)), oben = glatt(misch(.27, .20, hl), .45, y + .05 * w) * misch(.62, .92, hl);   // D975: Läufe oben ocker, unten hell und kühl
    const lauf = mischF(mischF(TON.lauf, TON.blass, misch(.42, .28, hl) * glatt(.24, .06, y)), ocker, oben); c = mischF(c, lauf, glatt(.56, .42, y) * (1 - lun) * .95); c = mischF(c, TON.dunkel, .30 * glatt(.05, .45, w) * glatt(.56, .46, y) * glatt(.10, .20, y) * (1 - lun)); }
  c = mischF(c, TON.grau, .18 * glatt(.40, .2, y) * glatt(.15, -.6, n[2] + .5 * w) * (1 - lun));   // dunkler Streif vorn am Lauf
  { const t = klemme((.80 - y) / .20), d = Math.abs(z + .725 - .11 * t + .02 * w); c = mischF(c, TON.dunkel, .62 * glatt(.052, .012, d) * glatt(.86, .80, y) * glatt(.55, .62, y) * klemme(.75 + .6 * w) * (1 - kopf)); }   // D975: dunkler Zug vor der Schulter
  { const N = narbe([x, y, z]); if (N) c = mischF(c, [.200, .108, .076], .58 * N.hof); }   // D967
  if (kopf > 0) { const [X, Y, Z] = [x, y, z]; [x, y, z] = kopfmass([x, y, z]); const ax = Math.abs(x);
    let k = mischF(TON.grau, TON.dunkel, klemme(.42 + .5 * w * (1 - glatt(1.04, 1.07, y)) + .30 * glatt(.96, 1.02, y) + .22 * glatt(.075, .12, ax) * glatt(.965, .995, y)));
    k = mischF(k, TON.rost, .80 * glatt(-1.040, -1.09, z) * glatt(.070, .020, ax + .020 * w) * glatt(.90, .94, y) * glatt(1.0, .955, y + .010 * w) + .30 * glatt(1.05, 1.1, y));                    // Nasenrücken
    k = mischF(k, TON.ocker, .88 * glatt(1.015, 1.055, y) * glatt(.030, .050, ax) * klemme(.80 + .5 * w));   // D1049: Ohrrücken und Ohrwurzel ocker
    k = mischF(k, TON.creme, klemme(1.0 * glatt(.956, .916, y + .05 * Math.max(0, -1.06 - z) + .012 * w) * misch(.8, 1, glatt(.012, .03, ax)) + .62 * glatt(.022, .006, Math.hypot((ax - .050) * .8, (y - 1.014) * 1.0, (z + 1.05) * .7)) + .62 * glatt(.055, .02, Math.hypot((ax - .115) * .7, y - .955, (z + 1.0) * .45)) + w * .16));
    k = mischF(k, TON.blass, .62 * glatt(.955, .905, y + .022 * w) * glatt(-1.045, -1.12, z) * glatt(.016, .036, ax)); k = mischF(k, TON.dunkel, .62 * glatt(-1.175, -1.225, z + .012 * w) * glatt(.040, .018, ax) * glatt(.905, .925, y));   // Fangseiten blassgrau, über der Nase dunkel
    { const innen = glatt(1.045, 1.07, y) * glatt(-.05, -.5, n[2]) * glatt(.02, .05, ax); k = mischF(k, TON.dunkel, .62 * innen); k = mischF(k, TON.creme, .5 * innen * glatt(.2, .7, w + .5)); } k = mischF(k, TON.dunkel, .55 * glatt(1.135, 1.158, y + .006 * w));   // Ohrmuschel hell, Spitze dunkel
    const A = augton([X, Y, Z]); if (A) { k = mischF(k, TON.blass, .52 * A.hell * klemme(.70 + .6 * w)); k = mischF(k, [.012, .010, .008], .95 * A.strich); }   // D960: Lidstrich, heller Fleck darüber, heller Bogen darunter
    k = mischF(k, TON.dunkel, .88 * glatt(.034, .010, Math.abs(y - 1.000 + (ax - .08) * .30)) * glatt(.070, .095, ax) * glatt(.25, .16, ax));  // Band vom Auge zur Backe
    { const ruhe = Math.hypot((Y - .853) * 1.0, (Z + .925) * .72); k = mischF(k, TON.creme, .90 * glatt(.046, .020, ruhe + .010 * w) * glatt(.075, .105, Math.abs(X))); }   // D975: helle Wange unter dem Band
    k = mischF(k, TON.rost, .60 * klemme(.42 + .85 * rau3(ax * 60, y * 46, z * 46) + .25 * w) * glatt(1.0, 1.03, y) * glatt(1.10, 1.06, y) * glatt(.012, .035, ax));   // warme Büschel auf der Stirn und vor den Ohren
    k = mischF(k, TON.dunkel, .95 * glatt(.056, .014, ax + .014 * w) * glatt(.955, 1.0, y) * glatt(1.12, 1.07, y));  // Stirnstreif bis zum Scheitel
    c = mischF(c, k, kopf);
  }
  return c.map(v => v * ganz);
}
/** D1301: Winterfell steht in Locken. Zellen von gut 5 cm Breite und 12 cm Länge entlang des Strichs, jede mit eigenem Ton, an der Wurzel dunkel und an der Spitze hell; die Karten einer Locke
 *  laufen auf ihre Achse zu, dazwischen bleibt eine dunkle Furche. In Kampfgrösse war das Fell vorher halb so lebhaft wie im Zielbild. */
const LOCKE = { weite: .056, lang: 2.1 }, lockenspeicher = new Map();
function locke(p, n) {
  const S = anliegend(strich(p), n), W = LOCKE.weite, c = p.map(v => Math.floor(v / W)); let a = 99, b = 99, best = null;
  for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) for (let k = -2; k < 3; k++) {
    const X = c[0] + i, Y = c[1] + j, Z = c[2] + k, s = X * 73 + Y * 179 + Z * 283, d = [(X + streu(s, 3, 1)) * W - p[0], (Y + streu(s, 5, 2)) * W - p[1], (Z + streu(s, 7, 3)) * W - p[2]], l = mal(d, S), q = d.map((v, m) => v - S[m] * l), D = Math.hypot(l / LOCKE.lang, ...q) / W;
    if (D < a) { b = a; a = D; best = { l, q, nr: streu(s, 11, 4) }; } else if (D < b) b = D;
  }
  const t = klemme(.5 - best.l / (W * LOCKE.lang * 1.5)), rand = klemme(1 - (b - a) * 2.2), stark = (1 - rute(p) * .35) * misch(.45, 1, glatt(.36, .52, p[1])) * glatt(-.90, -.80, p[2]);
  return { ton: misch(1, misch(.50, 1.42, t) * misch(1.16, .40, rand) * misch(.62, 1.42, best.nr), stark), quer: best.q, rand, stark, S };
}
const lockenton = (p, n) => { const k = p.map(v => Math.round(v / .004)).join(); let w = lockenspeicher.get(k); if (w === undefined) lockenspeicher.set(k, w = locke(p, n).ton); return w; };
function stoff(p, n) {
  const grund = naechste(p), was = art();
  if (was === 3) return { f: augfarbe(p), r: .07, h: 0 };
  const hell = grund[0] * .3 + grund[1] * .5 + grund[2] * .2, nase = was === 1 && p[2] < -1.05, kopf = glatt(-.86, -.94, p[2]), K = kopfmass(p), st = anliegend(strich(p), n), amAuge = kopf * glatt(.050, .034, Math.hypot(Math.abs(p[0]) - .0525, p[1] - .926, (p[2] + .985) * .6)), A = Math.max(ao(p, n), .80 * amAuge);   // die Lidfalte liegt nicht im Schwarzen, sonst liest sie sich als hochgezogene Braue
  const kurz = glatt(.66, .45, p[1]) * (1 - rute(p));
  const l1 = zug(p, st, 270, 820, kopf, misch(.0025, .0010, kopf), 9), l2 = zug(p, st, 92, 330, kopf, misch(.005, .0016, kopf), 7, 9) * misch(1, .6, kopf), l3 = faserzug(p, st, 34, .009, 4, 17) * (1 - Math.max(kopf, kurz));
  const buesch = klemme(.5 + .62 * l2 + .25 * l3), haar = klemme(.5 + .75 * l1); let f = nase ? mischF([.013, .010, .009], [.030, .024, .021], .5 + .5 * rau3(p[0] * 260, p[1] * 260, p[2] * 260)) : fellton(p, n, hell), h, r;
  const lippe = kopf * glatt(.05, .018, hell) * glatt(1, .95, K[1]) * (was ? 0 : 1);
  const amLid = kopf > 0 && !nase ? augton(p) : null;
  if (nase) {   // D964: genarbtes, mattes Leder, zwei Nasenlöcher mit Schlitz nach aussen, Furche in der Mitte
    const ax = Math.abs(p[0]), narbe = waben(p.map((x, k) => x + .0006 * rau3(p[1] * 300 + k * 5, p[2] * 300, p[0] * 300)), .0042), zu = (A, B, r0) => { const dx = B[0] - A[0], dy = B[1] - A[1], t = klemme(((ax - A[0]) * dx + (p[1] - A[1]) * dy) / (dx * dx + dy * dy)); return glatt(r0 * misch(1, .45, t), r0 * misch(.6, .2, t), Math.hypot(ax - A[0] - dx * t, p[1] - A[1] - dy * t)); };
    const loch = zu([.0125, .8070], [.0230, .7985], .0062), furche = .7 * glatt(.0018, .0006, ax) * glatt(.812, .806, p[1]), licht = klemme(.35 + .65 * glatt(.79, .83, p[1]));
    f = mischF([.021, .0165, .0145], [.064, .051, .044], klemme(.35 + .30 * rau3(p[0] * 160, p[1] * 160, p[2] * 160) + .35 * licht - .35 * narbe.grat)); f = mischF(f, [.002, .0015, .0015], Math.max(loch, furche)); h = -.0006 * narbe.grat - .0045 * loch - .0014 * furche; r = misch(.46, .75, loch); }
  else { f = f.map(v => v * misch(misch(.62, misch(.88, .70, kurz), Math.max(kopf * .8, kurz)), misch(1.14, 1.20, kurz), buesch) * misch(misch(.66, .68, kurz), misch(1.34, 1.32, kurz), haar)); f = mischF(f, TON.creme, .28 * glatt(.72, 1, haar) * glatt(.4, .8, buesch) * glatt(.5, .7, p[1])); h = (.0028 * buesch + .0013 * haar) * misch(.35, 1, Math.max(kopf, kurz)) * misch(1, .4, Math.max(kopf, kurz * .6)) * misch(1, .35, glatt(1.05, 1.07, p[1])); r = misch(.84, .62, buesch); f = mischF(f, [.012, .009, .008], lippe); f = f.map(v => v * misch(misch(.62, 1, kurz * .8), misch(.58, 1, glatt(-1.085, -1.15, K[2])), kopf));   // D961: Unterwolle im Schatten, das Fell darüber tragen die Karten
    f = grundton(f, p); if (p[1] > .12 && p[2] > -.90 && !narbe(p)) { const T = lockenton(p, n) * misch(1, 1.25, glatt(-.52, -.32, p[2])); f = f.map(v => v * T); }
    if (amLid) { f = mischF(f, [.010, .008, .007], .92 * amLid.strich); r = misch(r, .32, was === 2 ? amLid.strich : 0); h *= 1 - amLid.strich; } }
  f = mischF(f, [.045, .03, .02], .45 * glatt(.09, .01, p[1] + .02 * l3));
  { const N = nase ? null : narbe(p); if (N) { const g = .5 + .5 * rau3(p[0] * 90, p[1] * 90, p[2] * 90), m = v => v * misch(1, HELL, .75); f = mischF(f, mischF([.088, .042, .031], [.170, .092, .067], g * .5 + .5 * haar).map(m), .78 * N.hof); f = mischF(f, [.215, .120, .090].map(m), .50 * N.wulst); f = mischF(f, [.022, .007, .005], .95 * N.naht); f = mischF(f, [.060, .022, .016], .92 * N.falte); h += .0022 * N.wulst - .0030 * N.naht - .0012 * N.falte; r = misch(r, .55, .6 * N.hof); } }   // D967
  { const q = sprung(p); if (q) h += .0030 * q.knoechel + .0016 * q.kamm - .0046 * q.rinne; }   // D979
  // Zehen: drei Furchen je Pfote
  if (p[1] < .075) { const v = p[2] < 0, dx = Math.abs(p[0]) - (v ? .147 : .153), dz = (v ? -.592 : .326) - p[2], fu = Math.max(...[-.034, 0, .034].map(q => glatt(.011, .003, Math.abs(dx / enge(p[1], dz) - q)))) * glatt(.006, .030, dz) * glatt(.05, .45, n[1] + n[2] * -.6); h -= .005 * fu; f = f.map(x => x * (1 - .66 * fu) * misch(1, .62, glatt(.030, .010, p[1]))); }   // D1045
  const hals = glatt(-.90, -.84, p[2]) * glatt(-.54, -.62, p[2]) * glatt(.60, .66, p[1]), dunkel = Math.max(misch(.3, 1, klemme((A - .15) / .75)), .82 * hals);
  // D1040: Zwischen den Haaren im Kragen lag fast schwarze Haut und stand als Schlitz im Fell. Sie bleibt dunkler als das Haar, aber lesbar.
  const L = dunkel * (.2126 * f[0] + .7152 * f[1] + .0722 * f[2]), heb = L > 0 && !narbe(p) ? misch(1, Math.max(1, .045 / L), hals) : 1;
  return { f: f.map(v => v * dunkel * heb), r: klemme(r, .08, 1), h };
}
const t0 = Date.now();
const atlas = abwickeln(haut, 1536, { teil: p => { naechste(p); if (art()) return [5 + art(), [0, 2, 3, 4][art()]]; return p[2] < -.84 ? [1, 3] : rute(p) > .5 ? [4, .5] : p[1] < .47 ? [p[2] < -.2 ? 2 : 3, .95] : [0, .62]; } });
const fellbild = await bilder(backe(atlas, stoff), { farbeQ: 63, normalQ: 35, rauB: 512, rauQ: 48 }); console.log(`Fell gebacken: ${((Date.now() - t0) / 1000).toFixed(1)} s, ${Object.values(fellbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

const mitte = stufen([[-.85, .88], [-.72, .80], [-.6, .74], [-.45, .71], [-.1, .72], [.2, .74]]);
/** Hautstelle zu Längslage und Winkel um die Rumpfachse (0 = oben, positiv = rechts). */
function stelle(z, w, hoch = 0) { const cy = mitte(z), r = [Math.sin(w), Math.cos(w)], q = (wurf([0, cy, z], [r[0], r[1], 0]) ?? .12) + hoch; return [r[0] * q, cy + r[1] * q, z]; }

// ---- Glanz: Krallen und Klemmrippen des Rückenmoduls
const glanz = netz();
// Sie wachsen oben aus der Zehenspitze, hoch und schmal, und biegen sich nach vorn unten bis kurz über den Boden.
const HORN = [.013, .011, .009];
for (const s of [-1, 1]) for (const [px, pz, g] of [[.147, -.592, 'FF'], [.153, .326, 'FFB']]) for (const v of [-1, 1]) for (const [a, b] of [[.017, .108], [.051, .086]]) {
  // D1051: Im Zielbild wächst die Kralle auf gut halber Höhe aus der Zehe und liegt im Bogen an, stumpf gelaufen; dunkel an der Wurzel und an der Spitze, dazwischen helles Horn.
  const x = (px + a * v * ENG) * s, z = pz - .015 - (b - .015) * KURZ + .009, gw = [[NR[g + (s < 0 ? '.L' : '.R')], 0, 0, 0], [1, 0, 0, 0]], ab = glanz.pos.length / 3;
  strang(glanz, [[0, .0290, .012], [0, .0330, .001], [.0005, .0295, -.0095], [.001, .0190, -.0175], [.001, .0065, -.0205]].map(([dx, y, dz]) => [x + dx * v * s, y, z + dz]), t => misch(.0094, .0034, t ** 1.7), gw, { seiten: 6, farbe: [1, 1, 1] });
  for (let i = ab; i < glanz.pos.length / 3; i++) { const t = Math.floor((i - ab) / 6) / 4, f = mischF(mischF(HORN, [.026, .0205, .0165], glatt(.15, .55, t)), [.018, .015, .013], glatt(.70, 1, t)); for (let k = 0; k < 3; k++) glanz.col[i * 3 + k] *= f[k]; }
}
/** Bügel aus Flachstahl. D965: Wie im Zielbild ein geschmiedeter Haken, der schräg nach hinten über das Rückgrat greift, gekantet, an den Enden schmaler ins Fell. */
function klemmrippe(z, von, bis, hoch) {
  const N = 14, B = .0155, D = .0080, F = .0042, schraeg = .070, ab = glanz.pos.length / 3, punkt = i => { const u = klemme(i / N), w = misch(von, bis, u), e = Math.sin(Math.PI * u) ** .62; return new Vector3(...stelle(z + schraeg * (u * 2 - 1) - .034 * Math.sin(Math.PI * 2 * u), w, hoch * e - .004)); };
  let P = Array.from({ length: N + 1 }, (_, i) => punkt(i)); for (let k = 0; k < 6; k++) P = P.map((p, i) => (i && i < N ? p.clone().multiplyScalar(2).add(P[i - 1]).add(P[i + 1]).divideScalar(4) : p));
  const RING = [[-B, D - F], [-B + F, D], [B - F, D], [B, D - F], [B, -D], [-B, -D]];
  P.forEach((p, i) => {
    const t = P[Math.min(N, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(), auf = new Vector3(p.x, p.y - mitte(z), 0).normalize(), l = t.clone().cross(auf).normalize(), o = l.clone().cross(t).normalize(); if (o.dot(auf) < 0) o.negate(); const g = gewicht(p.x, Math.min(p.y, .93), p.z), schmal = misch(.62, 1, Math.sin(Math.PI * i / N) ** .6);
    RING.forEach(([a, b], k) => { const [a2, b2] = RING[(k + 1) % 6], n = new Vector3().addScaledVector(l, b2 - b).addScaledVector(o, -(a2 - a)).normalize(); if (n.dot(l) * (a + a2) + n.dot(o) * (b + b2) < 0) n.negate(); for (const [x, y] of [[a, b], [a2, b2]]) { const q = p.clone().addScaledVector(l, x * schmal).addScaledVector(o, y), kerbe = rau3(q.x * 75, q.y * 75, q.z * 75), rost = klemme(.15 + .9 * rau3(q.x * 38, q.y * 38, q.z * 60 + k) + .6 * glatt(.32, .5, Math.abs(i / N - .5))), kante = k === 0 || k === 2 ? klemme(.65 + .8 * kerbe) : 0;
      setze(glanz, q.toArray(), n.toArray(), mischF([.021, .022, .024].map(v => v * (1 + .5 * kerbe + 7 * kante)), [.040, .026, .018], .40 * rost), g); } });
    if (i < N) for (let k = 0; k < 6; k++) { const q = ab + i * 12 + k * 2; glanz.idx.push(q, q + 12, q + 1, q + 1, q + 12, q + 13); }
  });
  { const p = P[2], a = einheit([p.x, p.y - mitte(z), 0]); kugel(glanz, p.clone().addScaledVector(new Vector3(...a), .009).toArray(), [.009, .006, .009], () => [.034, .034, .035], gewicht(...p.toArray()), 8, 5); }
}
// Kurze Bögen über dem Rückgrat, wie sie auch das gesunde Tier trägt. Die langen Stücke über der Wunde gehören zum Befall.
for (const [z, h] of [[-.555, .050], [-.440, .054], [-.325, .054], [-.205, .046]]) klemmrippe(z, -.46, .34, h);

// ---- Befall an der linken Schulter: eine löchrige Masse vom Widerrist bis unter die Brust, darin gespanntes Gewebe, darauf wenige dicke Platten
const HERD = [-.16, .72, -.35], herd = p => glatt(.345, .22, Math.hypot((p[2] - HERD[2]) / 1.22, p[1] - HERD[1]) + .045 * rau3(p[0] * 9, p[1] * 9, p[2] * 9) + .02 * rau3(p[0] * 24, p[1] * 24, p[2] * 24)) * glatt(.035, -.03, p[0]) * glatt(.40, .47, p[1]);
/** 1 = offenes, nasses Gewebe vorn; 0 = trockene Kruste hinten und unten. */
const offen = ([x, y, z]) => klemme(glatt(-.14, -.27, z + .05 * rau3(x * 12, y * 12, z * 12)) * glatt(.52, .60, y));
const [masse, platten] = (() => {
  const nr = new Map(), m = { pos: [], col: [], idx: [] }; for (let t = 0; t < roh.idx.length; t += 3) { const e = [0, 1, 2].map(k => roh.idx[t + k]); if (Math.max(...e.map(i => herd(roh.pos.slice(i * 3, i * 3 + 3)))) < .03) continue; for (const i of e) { if (!nr.has(i)) { nr.set(i, m.pos.length / 3); m.pos.push(...roh.pos.slice(i * 3, i * 3 + 3)); m.col.push(1, 1, 1); } m.idx.push(nr.get(i)); } }
  // Einmal geteilt: Wo die Masse später hängt, zöge sich das Hautnetz sonst zu groben Zacken.
  { const eck = [0, 1, 2].map(() => 0), mitten = new Map(), halb = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; if (!mitten.has(k)) { mitten.set(k, m.pos.length / 3); for (let c = 0; c < 3; c++) { m.pos.push((m.pos[a * 3 + c] + m.pos[b * 3 + c]) / 2); } m.col.push(1, 1, 1); } return mitten.get(k); }, neu = []; for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = eck.map((_, k) => m.idx[t + k]), x = halb(a, b), y = halb(b, c), z = halb(c, a); neu.push(a, x, z, x, b, y, z, y, c, x, y, z); } m.idx = neu; }
  const q = { pos: Float32Array.from(m.pos), col: new Float32Array(m.pos.length), idx: Uint32Array.from(m.idx) }, tief = new Map();
  hebe(q, (p, n) => { const w = herd(p), v = offen(p), c = waben(p.map((x, k) => x + .012 * rau3(p[1] * 22 + k * 7, p[2] * 22, p[0] * 22)), misch(.062, .075, v)), loch = glatt(.52, .22, c.mitte) * (c.nr > misch(.22, .38, v) ? 1 : 0), g = c.grat; tief.set(p.map(x => Math.round(x * 1e5)).join(), [loch * glatt(.2, .5, w), g, v]); return -.012 + w * (misch(.052, .038, v) + misch(.030, .014, v) * g + .012 * rau3(p[0] * 40, p[1] * 40, p[2] * 40) - loch * misch(.055, .024, v)); });
  for (let i = 0; i < m.pos.length; i += 3) q.col.set(tief.get([0, 1, 2].map(k => Math.round(m.pos[i + k] * 1e5)).join()) ?? [0, 0, 0], i);
  // Der Sack zwischen den Vorderläufen: Er hängt der Schwere nach gerade nach unten, vorn schräg ansteigend, unten in Knollen.
  { const S = ([x, y, z]) => klemme(1.12 - ((z + .37) / .30) ** 2 - ((x + .055) / .125) ** 2) ** .62 * glatt(.60, .50, y);
    for (let i = 0; i < q.pos.length; i += 3) { const p = [...q.pos.slice(i, i + 3)], w = S([m.pos[i], m.pos[i + 1], m.pos[i + 2]]); if (w > 0) q.pos[i + 1] -= w * (.112 + .034 * rau3(p[0] * 17, 3, p[2] * 17)); }
    glaette(q, 5, ([x, y, z]) => (y < .47 && z < -.05 && z > -.66 && x > -.17 ? 1 : 0));
    hebe(q, (p, n) => { const w = glatt(.47, .40, p[1]) * glatt(-.165, -.12, p[0]), c = waben(p.map((x, k) => x + .010 * rau3(p[1] * 30 + k * 7, p[2] * 30, p[0] * 30)), .046); return w * (.018 * glatt(.60, .05, c.mitte) - .009 + .0015 * rau3(p[0] * 60, p[1] * 60, p[2] * 60)); }); }
  const b = netzUV(), an = (z, w, h = .02) => { const p = stelle(z, w, h); return [p, gewicht(...stelle(z, w))]; };
  // Ort (Länge, Winkel), Richtung, halbe Breite, Ausladung, Rollwinkel, Steigung. Negative Steigung: Die Oberseite fällt nach aussen ab und zeigt sich.
  for (const [z, w, aus, breit, lang, o] of [
    [-.37, -1.46, [-1, -.05, -.12], .32, .25, { kipp: .38, steil: -.12, haengt: .12, dicke: .036, U: 64, lappig: .34, voll: .40, kraus: .015, riss: .15 }],     // die grosse Schrägplatte
    [-.25, -.30, [-.42, 1, .05], .195, .135, { kipp: .04, steil: .08, haengt: .05, dicke: .032, U: 48, lappig: .28, voll: .36, beid: true, kraus: .016, riss: .25 }], [-.10, -.44, [-.62, 1, .2], .16, .115, { kipp: -.15, steil: .05, haengt: .1, dicke: .030, U: 42, lappig: .28, voll: .36, beid: true, kraus: .015, riss: .25 }],   // stehende Lappen am Widerrist
    [-.13, -.62, [-1, .20, .15], .21, .18, { kipp: -.46, steil: -.24, haengt: .15, dicke: .032, U: 52, lappig: .30, voll: .40, kraus: .018, riss: .30 }],        // abfallende Platte dahinter
    [-.27, -1.78, [-1, -.12, 0], .12, .095, { kipp: .18, steil: -.55, haengt: .3, U: 26 }], [-.10, -1.50, [-1, -.05, .2], .12, .10, { kipp: -.12, steil: -.5, haengt: .3, U: 26 }],
    [-.18, -2.05, [-1, -.25, .1], .11, .09, { kipp: .1, steil: -.6, haengt: .4, U: 24 }], [-.62, -2.1, [-.8, -.2, -.6], .085, .06, { kipp: .25, steil: -.5, haengt: .3, U: 22 }], [.00, -1.0, [-1, .05, .4], .115, .09, { kipp: -.72, steil: -.55, haengt: .3, U: 24 }],
    [-.40, -2.22, [-1, -.35, -.15], .11, .075, { kipp: .12, steil: -.55, haengt: .4, U: 24 }], [-.24, -2.36, [-.9, -.45, .1], .12, .085, { kipp: -.1, steil: -.55, haengt: .4, U: 24 }],
    [-.02, -1.85, [-1, -.2, .3], .09, .075, { kipp: -.3, steil: -.5, haengt: .4, U: 22 }],
  ]) { const [p, g] = an(z, w, -.005); platte(b, p, aus, breit, lang, g, wuerfel() * 40, o); }
  for (let i = 0; i < 10; i++) { const [p, g] = an(zwischen(-.22, .05), -zwischen(.7, 2.4), .012); platte(b, p, [-1, zwischen(-.3, .2), zwischen(-.3, .5)], zwischen(.03, .065), zwischen(.03, .055), g, wuerfel() * 40, { kipp: zwischen(-.6, .6), steil: zwischen(-.7, -.1), haengt: .3, dicke: .014, U: 9 }); }
  return [q, b];
})();
/** Achse des linken Vorderlaufs in der Bindelage. */
const laufmitte = y => [-.145, y, misch(-.535, -.49, klemme((y - .13) / .29))];
/** Rindenhaut um den kranken Lauf: Im Zielbild ist er 1,6-mal so dick wie der gesunde. Sie löst sich beim Reinigen mit den Krusten. */
const laufrinde = (() => {
  const L = netz(), N = 20, M = 13; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const t = j / M, y = misch(.535, .085, t), w = i % N / N * 2 * Math.PI, m = laufmitte(y), h = [Math.sin(w), 0, -Math.cos(w)], r = Math.min(wurf(m, h) ?? .045, .082), k = [m[0] + h[0] * r, y, m[2] + h[2] * r], rau = rau3(k[0] * 26, y * 15, k[2] * 26), knolle = glatt(.15, .55, rau3(k[0] * 44 + 5, y * 34, k[2] * 44));
    const dick = (misch(.030, .006, t ** .8) * (1 + .75 * rau) + .014 * knolle * misch(1, .4, t)) * glatt(1, .80, t) - .006 * glatt(.93, 1, t + .06 * rau); setze(L, [m[0] + h[0] * (r + dick), y + .012 * rau * glatt(.8, 1, t), m[2] + h[2] * (r + dick)], h, [1, 1, 1], gewicht(...k)); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const o = j * (N + 1) + i; L.idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1); } return L;
})();
const befall = netzUV(); let rinde;
{
  // Die hängende Masse liegt näher an den Innenseiten der Läufe als an der Brust, hängt aber am Brustkorb: Gewicht von der Haut darüber.
  const brustgewicht = (x, y, z) => { const t = y < .50 ? Math.max(glatt(-.140, -.095, x), glatt(-.40, -.35, z), glatt(.46, .40, y)) : 0; return gewicht(x * misch(1, .5, t), misch(y, .53, t), z); };
  const kern = kuerze(masse, brustgewicht, 6200, .009), teile = [masse, { pos: Float32Array.from(platten.pos), col: Float32Array.from(platten.col), idx: Uint32Array.from(platten.idx) }], N = normalenfeld(teile[1].pos, teile[1].idx); platten.nor = [...N];
  const ganz = netz(); haengean(ganz, kern); const grund = hautbaum([masse], { zelle: 90, weit: .14, ab: .003 }), baum = hautbaum(teile, { zelle: 90, weit: .14, ab: .003 }), KNOTEN = [-.2, .78, -.24];
  /** D977: Gewebe im Zielbild ist totes Leder, kein rohes Fleisch: Rot zu Blau rund 2,2, vorher 2,8 bis 3,4. Helligkeit bleibt. */
  const matt = (f, s = .5) => { const L = .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; return mischF(f, [L * 1.27, L * .95, L * .74], s); };
  /** D1050: Zugfächer der Wunde, in die Fläche gemalt und als Relief gelegt: [Ansatz], [Mitte des offenen Endes] als Längslage und Winkel, halbe Öffnung, Zahl der Bündel.
   *  Im Zielbild ist die Wunde eine Fläche: Fasern strahlen von den Bolzen und vom Brustansatz aus, dazwischen bleiben dunkle, nasse Mulden. */
  const FAECHER = [[[-.500, -1.22], [-.255, -1.00], .40, 15], [[-.455, -.66], [-.235, -.50], .42, 13], [[-.625, -2.10], [-.455, -1.34], .40, 19], [[-.275, -.80], [-.395, -1.06], .46, 11], [[-.235, -1.36], [-.115, -1.02], .50, 12]], BOGEN = .19;
  const zugfeld = p => {
    const x = p[2], y = Math.atan2(p[0], p[1] - mitte(p[2])) * BOGEN; let best = { m: 0, s: 0, spalt: 0, u: 0 };
    FAECHER.forEach(([[z0, w0], [z1, w1], auf, zahl], i) => {
      const ax = z1 - z0, ay = (w1 - w0) * BOGEN, L = Math.hypot(ax, ay), dx = x - z0, dy = y - w0 * BOGEN, l = (dx * ax + dy * ay) / L, q = (dy * ax - dx * ay) / L, th = Math.atan2(q, l + .05) / auf; if (l < -.045 || Math.abs(th) > 1.4) return;   // Der Scheitel liegt 5 cm hinter dem Ansatz, sonst liefen die Fasern zu einem Punkt zusammen, den kein Bildpunkt trägt.
      const u = l / L, m = glatt(1.05, .72, Math.abs(th) + .22 * rau3(l * 24, th * 3, i * 7 + 1)) * glatt(-.10, .10, u) * glatt(1.25, .80, u + .30 * rau3(th * 5, 3, i * 5 + 2)); if (m <= best.m) return;
      const t = th * zahl + .9 * rau3(l * 16, th * 2.5, i * 9 + 5), grob = rau3(t, l * 7, i * 9 + 1), fein = rau3(t * 2.6, l * 10, i * 9 + 3), zart = rau3(t * 5.5, l * 14, i * 9 + 6);
      best = { m, u, s: klemme(.48 + .52 * grob + .42 * fein + .24 * zart), spalt: glatt(.10, .42, -grob - .25 * fein) * glatt(.12, .55, u) };
    }); return best;
  };
  const befallstoff = (p, n) => {
    const lm = laufmitte(klemme(p[1], .1, .54)), amLauf = glatt(.125, .100, Math.hypot(p[0] - lm[0], p[2] - lm[2])) * glatt(.53, .49, p[1]);
    if (amLauf > .5) {   // Rinde: Längsfurchen, Schuppen, wenige Poren; nach oben laufen Sehnen ein
      const st = anliegend([0, -1, .1], n), l = faserzug(p, st, 120, .006, 9, 3), g = faserzug(p, st, 40, .012, 7, 8), c = waben([p[0], p[1] * .55, p[2]].map((x, k) => x + .006 * rau3(p[1] * 40 + k * 5, p[2] * 40, p[0] * 40)), .021), fl = rau3(p[0] * 30, p[1] * 18, p[2] * 30), pore = c.nr > .72 ? glatt(.42, .24, c.mitte) : 0, oben = glatt(.36, .50, p[1] + .04 * fl);
      let f = mischF([.040, .029, .020], [.200, .150, .108], klemme(.48 + .42 * g + .22 * l + .30 * fl)); f = mischF(f, [.022, .015, .010], .75 * klemme(c.grat * 1.2 - .2)); f = mischF(f, mischF([.10, .038, .018], [.36, .235, .140], klemme(.5 + .7 * l + .3 * g)), .75 * oben); f = mischF(f, [.012, .008, .006], .9 * pore);
      const aus = glatt(.23, .12, p[1] + .05 * fl); f = mischF(f, TON.lauf.map(x => x * misch(.35, .75, klemme(.5 + .5 * l + .3 * g))), .85 * aus);
      return { f, r: misch(.86, .5, oben), h: .003 * g + .0016 * l - .0035 * klemme(c.grat) - .006 * pore };
    }
    const [a, b, v] = grund.naechste(p), A = klemme((baum.ao(p, n) - .08) / .8), fein = rau3(p[0] * 150, p[1] * 150, p[2] * 150), fleck = rau3(p[0] * 34, p[1] * 34, p[2] * 34); let f, r, h;
    {
      const st = anliegend([0, p[1] - KNOTEN[1], p[2] - KNOTEN[2] + .001], n), l = faserzug(p, st, 130, .004, 9, 3), g = faserzug(p, st, 44, .008, 7, 8);
      const nass = mischF(mischF([.018, .008, .004], [.086, .040, .021], klemme(.30 + .5 * g + .35 * b)), [.285, .182, .104], klemme(.74 * glatt(.45, 1, l * .7 + g * .5 + .4 * b - .12))), trocken = mischF(mischF([.044, .029, .019], [.150, .102, .065], klemme(.40 + .22 * fleck + .60 * b + .34 * fein)), [.19, .138, .082], .55 * glatt(.72, 1, b + .2 * fein));
      // Poren: dunkle Löcher mit hellem, nassem Rand. Nur in der Karte, das Netz trägt die grossen Höhlen.
      const wo = p.map((x, k) => x + .007 * rau3(p[1] * 40 + k * 5, p[2] * 40, p[0] * 40)), po = waben(wo, misch(.044, .054, v)), p2 = waben(wo, .017), tiefe = Math.max(po.nr > .30 ? glatt(.46, .30, po.mitte) : 0, (.25 + .55 * v) * (p2.nr > .45 ? glatt(.42, .26, p2.mitte) : 0)), wall = misch(.55, 1, v) * ((po.nr > .30 ? glatt(.26, .42, po.mitte) * glatt(.62, .46, po.mitte) : 0) + .5 * po.grat);
      const zieh = mischF(trocken, [.330, .222, .138], .55 * klemme(.9 * l + .6 * g - .12));   // D969: auch die Kruste ist gewachsenes Gewebe, kein Brocken
      f = mischF(zieh, nass, v); f = mischF(f, mischF([.18, .13, .085], [.19, .082, .034], v), .42 * klemme(wall)); f = mischF(f, mischF([.026, .0175, .012], [.026, .005, .003], v), klemme(Math.max(a * 1.05, tiefe * misch(.72, .95, v)) * misch(1, .32, glatt(.64, .52, p[1])))); r = misch(.88, misch(.36, .54, klemme(.5 + l)), v); h = misch(.0026 * fein + .002 * fleck, .0016 * l + .002 * g, v) - .009 * tiefe + .0045 * klemme(wall);
      const zf = zugfeld(p), zm = zf.m * v; if (zm > 0) {   // Fächer über der Mulde: Bündel hell und trocken, die Spalten dazwischen öffnen sich nach aussen in die nasse Tiefe
        let b2 = mischF([.060, .029, .016], [.36, .222, .128], zf.s ** 1.2); b2 = mischF(b2, mischF([.10, .040, .014], [.36, .190, .075], zf.s), .55 * glatt(.45, .05, zf.u)); b2 = mischF(b2, [.024, .008, .005], .92 * zf.spalt);
        f = mischF(f, b2, zm); r = misch(r, misch(.34, .52, zf.s), zm); h = misch(h, .0052 * zf.s - .0075 * zf.spalt, zm); }
    }
    { const F0 = matt(f, .4); f = mischF(F0, tiefer(F0, .24), v).map((x, k) => x * misch(1, [1.18, 1.02, .84][k], v)); }   // D1302: Im Zielbild ist die Wunde wärmer als das Fell (Rot zu Blau 1,06- bis 1,23-mal), im Spiel war sie kühler (0,9-mal)
    const sack = glatt(.52, .44, p[1]); return { f: f.map(v => v * misch(misch(misch(.44, .30, v), .82, sack), 1, A) * misch(1, 1.30, sack)), r, h };   // D1055: Im Spiel liegt der Brustsack im eigenen Schatten und war siebenmal so dunkel wie im Zielbild (.004 gegen .030)
  };
  // Gemalte Bahnen, in u periodisch: Oberseite und Unterseite der Platten, Netzhaut mit Löchern, einzelner Strang, Flachstahl.
  const hut = (u, v) => {
    // D1303: Die Zonen laufen klar gleichlaufend zum Rand, vorher lagen sie als Flecken auf der Platte.
    // D962: samtige, verwitterte Oberseite: Zuwachszonen gleichlaufend zum Rand, feines Korn, Flecken; Runzeln quer dazu nur schwach und kurz. Saum breit, weich gewellt.
    const grob = rauP(u * 7, v * 3, 7, 99, 1), mittel = rauP(u * 22, v * 21, 22, 99, 9), korn = rauP(u * 90, v * 92, 90, 99, 2), fein = rauP(u * 180, v * 88, 180, 99, 8), vz = v + .022 * grob + .006 * mittel, zone = rauP(u * 3, vz * 19, 3, 99, 4), kante = Math.abs(zone), runzel = rauP(u * 34 + 1.4 * grob, v * 5 + mittel, 34, 99, 3), grube = glatt(.34, .72, -korn - .25 * mittel);
    const vr = v + .030 * rauP(u * 13, .5, 13, 99, 5) + .012 * rauP(u * 41, 1.5, 41, 99, 6), saum = glatt(.900, .985, vr + .012 * korn), unter = glatt(.70, .92, vr) * (1 - saum);
    let f = mischF([.022, .0180, .0140], [.142, .112, .084], klemme(.38 + .16 * grob + .13 * mittel + .15 * korn + .14 * fein + .46 * zone + .20 * runzel)); f = mischF(f, [.022, .017, .012], klemme(.42 * grube + .26 * glatt(.10, .0, kante) * (.5 + .5 * mittel))); f = mischF(f, [.150, .092, .050], .35 * unter * klemme(.6 + mittel)); f = f.map(x => x * misch(.55, 1, glatt(0, .35, v)));
    return { f: mischF(f, mischF([.25, .158, .092], [.42, .306, .198], klemme(.50 + .45 * mittel + .30 * korn + .25 * fein)), saum), r: misch(.92, .80, saum), h: 1.9 * runzel + 1.3 * mittel + 1.2 * korn + .5 * fein + 1.1 * zone - 1.6 * grube + 3.0 * saum };
  }, unten = (u, v) => {
    const c = waben2(u + .014 * rauP(u * 17, v * 7, 17, 99, 1), v + .05 * rauP(u * 17, v * 7, 17, 99, 2), 40, 12, 3), loch = glatt(.48, .26, c.mitte) * (c.nr > .40 ? 1 : .25), fein = rauP(u * 90, v * 30, 90, 99, 4), rand = glatt(.88, .96, v);
    return { f: mischF(mischF(mischF([.040, .028, .018], [.17, .122, .076], klemme(.45 + .6 * fein + .35 * c.grat)), [.013, .009, .006], .85 * loch), [.32, .235, .145], .8 * rand), r: .88, h: 1.2 * fein - 3.5 * loch };
  }, haut2 = (u, v) => {
    // D1302: Sieben statt elf Bündel und eine hellere, bernsteinfarbene Zwischenhaut: Aus 3 m war ein Bündel so breit wie ein Bildpunkt, die Wunde flimmerte schwarz-weiss.
    // D1050: Im Zielbild ist eine Haut kein Tuch aus gleich feinen Strichen: wenige runde Bündel, dazwischen dunkle, dünne Zwischenhaut mit länglichen Öffnungen, darüber einzelne schräge Fäden.
    const N = 7, wv = v + .046 * rauP(u * 3, v * 2.2, 3, 99, 41) + .016 * rauP(u * 8, v * 5, 8, 99, 42), x = wv * N, nr = Math.floor(x), t = x - nr - .5, weit = misch(.13, .47, streu(nr, 5, 3) ** 1.5) * (1 + .60 * rauP(u * 4, nr * 1.7, 4, 99, 43)), d = Math.abs(t + .10 * rauP(u * 5, nr * 2.1, 5, 99, 48)) / weit;
    const rund = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2)), faser = rauP(u * 5, wv * 46, 5, 99, 44), zart = rauP(u * 9, wv * 72, 9, 99, 49), fleck = rauP(u * 14, v * 9, 14, 99, 11);
    // Dünne Nebenstränge laufen schräg von Bündel zu Bündel und spannen die Zwischenhaut auf.
    const ast = (k, zahl, steil) => { const q = u * zahl + steil * v + .55 * rauP(u * 4, v * 3, 4, 99, 60 + k), n = Math.floor(q), a = Math.abs(q - n - .5), z = ((n % zahl) + zahl) % zahl, d2 = misch(.030, .085, streu(z, 9 + k, 3) ** 2) * (1 + .5 * rauP(u * 9, v * 5, 9, 99, 64 + k)); return glatt(d2, d2 * .25, a) * glatt(-.30, .20, rauP(u * 5, v * 4, 5, 99, 55 + k)); }, nebens = Math.max(ast(1, 6, 2.6), ast(2, 5, -2.2), .8 * ast(3, 9, 4.2));
    const dick = glatt(-.55, .15, rauP(u * 3, nr * 2.9, 3, 99, 57)), kern = klemme(rund * misch(.30, .80, dick) * (.80 + .46 * faser + .34 * zart) + .10 * fleck), hell = Math.max(kern, nebens * (.50 + .22 * faser + .20 * zart));
    let f = mischF([.075, .036, .020], [.180, .098, .054], klemme(.45 + .35 * faser + .4 * fleck)); f = mischF(f, mischF([.130, .076, .046], [.36, .245, .160], klemme((hell - .26) * 1.45) ** 1.2), glatt(.12, .60, hell));
    const duenn = glatt(-.10, .45, rauP(u * 5, v * 3, 5, 99, 12) + .15 * fleck) * (1 - glatt(.25, .60, hell)); f = mischF(f, mischF([.170, .074, .026], [.36, .185, .078], klemme(.5 + .6 * faser)), .62 * duenn);   // dünne Ränder scheinen ocker durch
    const luft = rauP(u * 6, (nr + (t > 0 ? 1 : 0)) * 2.3, 6, 99, 45), halb = (.5 - weit * .95) * glatt(-.05, .42, luft) - .022, loch = glatt(.012, -.012, .5 - Math.abs(t) - halb + .035 * faser), saum = glatt(.012, .060, Math.min(v, 1 - v) + .030 * rauP(u * 9, v > .5 ? 7.3 : 2.1, 9, 99, 46) + .010 * faser);
    return { f: tiefer(f, .26, .14), r: misch(.46, .30, hell), h: 5.2 * rund + 1.5 * nebens + .9 * faser + .4 * zart, a: Math.min(1 - loch * (1 - nebens), saum) };
  }, strang = (u, v) => {
    const m = Math.abs(v - .5 - .10 * rauP(u * 6, .5, 6, 99, 2)) * 2, faser = rauP(u * 10, v * 14, 10, 99, 3), dick = .70 + .22 * rauP(u * 11, 2.5, 11, 99, 4);
    return { f: matt(mischF([.055, .020, .010], [.36, .240, .145], klemme(.90 - m / dick + .5 * faser))), r: .42, h: 5 * Math.sqrt(Math.max(0, 1 - (m / dick) ** 2)) + faser, a: glatt(.06, -.06, m - dick) };
  }, stahl = (u, v) => {   // blanke Kanten, Kratzer, Rost in den Mulden
    // D962: geschmiedet statt poliert: Hammerschläge, Fasen mit Lücken. D978: zwei Rillen und Ziehspuren der Länge nach, Fläche hell und kühl wie im Zielbild (vorher ein Viertel so hell).
    // D1050: dunkles Eisen, nur die Kanten blank. D1303: Keine Dellen mehr, auch nicht im Relief: Als Querrippen machten sie aus dem Bügel einen Schlauch.
    const w = rauP(u * 3, v * 2, 3, 99, 3), zug = rauP(u * 7, v * 46, 7, 99, 5), fein = rauP(u * 40, v * 60, 40, 99, 6), kratz = glatt(.42, .70, rauP(u * 9 + v * 14, v * 30, 9, 99, 9)), kante = Math.min(Math.abs(v - .16), Math.abs(v - .84)), rand = glatt(.050, .012, kante), rost = glatt(.05, .50, w + .3 * fein), blank = klemme(rand * glatt(-.55, .10, fein + .4 * w) * .95 + .35 * kratz);
    let f = mischF([.030, .029, .029], [.078, .076, .074], klemme(.44 + .30 * zug + .14 * w + .22 * fein)); f = mischF(f, [.060, .037, .024], .45 * rost * (1 - rand)); f = mischF(f, [.36, .345, .325], .8 * blank); return { f, r: misch(misch(.52, .82, rost), .40, blank), h: .16 * zug + .22 * fein + .3 * rand };
  };
  // Filz des kranken Laufs: u läuft den Lauf entlang, v quer dazu. Kurze, verklebte Haarbüschel, dazwischen dunkler Grund und wenige Poren.
  const borke = (u, v) => {
    const zug = v + .05 * rauP(u * 5, v * 2, 5, 99, 6) + .022 * rauP(u * 13, v * 5, 13, 99, 7), faser = rauP(u * 30, zug * 40, 30, 99, 1), zart = rauP(u * 52, zug * 84, 52, 99, 2), grob = rauP(u * 14, v * 5, 14, 99, 3), lock = rauP(u * 38, zug * 13, 38, 99, 4), grund = glatt(.05, .55, -lock);
    let f = mischF([.075, .054, .040], [.41, .320, .245], klemme(.44 + .30 * faser + .34 * zart + .30 * lock + .34 * grob)); f = mischF(f, [.055, .038, .027], .55 * grund); f = mischF(f, [.20, .125, .075], .45 * glatt(0, .5, grob)); return { f, r: .86, h: 1.7 * faser + 1.0 * zart + 1.2 * lock };
  };
  // Zotteln: acht Büschel nebeneinander, v läuft von der Wurzel zur Spitze, dazwischen ausgestanzt.
  const zottel = (u, v) => {
    const i = Math.floor(u * 8), x = (u * 8 - i) * 2 - 1, bug = .30 * v * v * Math.sin(i * 2.4 + 1), breit = .92 * (1 - v) ** .9 * (.75 + .25 * Math.sin(i * 1.7)), strich = rauP(u * 150 - 6 * bug * v, v * 1.6 + i, 150, 99, 1), hell = rauP(u * 64 - 3 * bug * v, v * 1.2 + i, 64, 99, 2);
    return { f: mischF([.070, .050, .037], [.42, .325, .245], klemme(.36 + .40 * strich + .36 * hell + .30 * v)), r: .88, h: 2 * strich, a: glatt(.10, -.10, Math.abs(x - bug) - breit - .70 * strich * (.15 + v * (1.25 - v))) * glatt(-.05, .05, v - .20 - .34 * strich) };
  };
  /** D1050: Die Mittagssonne verstärkt Rot gegen Blau (Platten im Spielbild 4,5, im Zielbild 1,9): Kruste und Sehne sind deshalb kühler angelegt. D1043: Im Tageslicht des Spiels war der Befall doppelt so hell wie im Zielbild und glänzte wie Lack. Alle Stoffe dunkler, kühler und rauer; das Verhältnis zueinander bleibt. */
  const KRUSTE = [.80, .97, 1.25], SEHNE = [.80, .88, 1.05], imTag = (stoff, t = KRUSTE, rau = 1.5) => (...a) => { const o = stoff(...a); return { ...o, f: o.f.map((v, k) => v * [.54, .61, .70][k] * t[k]), r: Math.min(1, o.r * (o.r < .56 ? rau : 1.5)) }; };
  /** D1055: Im Zielbild liegen die dunklen Stellen der Wunde bei .015, bei uns lagen sie bei .027, die hellen passten. Die Kurve zieht nur das Dunkle herunter und lässt es röter werden wie Gewebe, in das Licht fällt. */
  const tiefer = (f, hell, k = .26) => { const L = Math.max(1e-4, .2126 * f[0] + .7152 * f[1] + .0722 * f[2]), m = Math.min(1.12, (L / hell) ** k); return [f[0] * m ** .82, f[1] * m, f[2] * m ** 1.06]; };
  const at = abwickeln(ganz, 768, { teil: m => (offen(m) > .5 && m[0] < .02 ? [1, 1.65] : [0, .95]) }), ort2 = bahnen(backe(at, imTag(befallstoff, KRUSTE, 1.0)), [[176, imTag(hut, [1.10, 1.34, 1.66])], [88, imTag(unten)], [256, imTag(haut2, SEHNE, .95), true], [40, imTag(strang, SEHNE, 1.0)], [56, imTag(stahl, [.95, 1, 1.05])], [80, imTag(borke)], [64, imTag(zottel)]]), bild = ort2.felder, [vHut, vUnten, [s0, s1], faden, eisen, vBorke, vZottel] = ort2.streifen;
  Object.assign(befall, at.netz); befall.uv = at.netz.uv.map((x, i) => (i % 2 ? ort2.v(x) : x)); befall.col = befall.pos.map(() => 1);
  // Platten: Bahn nach Seite, Verschattung und eigener Ton als Eckenfarbe.
  { const ab = befall.pos.length / 3, n = platten.pos.length / 3; for (let i = 0; i < n; i++) { const p = platten.pos.slice(i * 3, i * 3 + 3), nn = platten.nor.slice(i * 3, i * 3 + 3), seite = platten.col[i * 3 + 1], zu = platten.col[i * 3 + 2], [v0, v1] = seite ? vUnten : vHut, A = Math.max(misch(.26, 1, klemme((baum.ao(p, nn) - .05) / .7)), .8 * glatt(.86, .95, platten.uv[i * 2 + 1])) * misch(.72, 1, zu);
    eckeUV(befall, p, nn, [A, A * misch(.94, 1, zu), A * misch(.86, 1, (zu * 7) % 1)], [platten.jo.slice(i * 4, i * 4 + 4), platten.we.slice(i * 4, i * 4 + 4)], [platten.uv[i * 2], misch(v0, v1, platten.uv[i * 2 + 1])]); } for (const k of platten.idx) befall.idx.push(ab + k); }
  // Die Rinde liegt viermal gespiegelt um den Lauf, so trägt ein schmaler Streifen rund 11 Bildpunkte je Zentimeter.
  { const ab = befall.pos.length / 3, L = laufrinde, NL = normalenfeld(L.pos, L.idx), W = 21; for (let i = 0; i < L.pos.length / 3; i++) { const p = L.pos.slice(i * 3, i * 3 + 3), n = [0, 1, 2].map(k => NL[i * 3 + k]), rau = rau3(p[0] * 26, p[1] * 15, p[2] * 26), oben = glatt(.30, .43, p[1] + .05 * rau), aus = glatt(.20, .10, p[1] + .04 * rau), A = misch(.40, 1, klemme((baum.ao(p, n) - .05) / .7)) * (.74 + .5 * rau), q = i % W / 5 % 2;
    eckeUV(befall, p, n, mischF(mischF([1, .97, .94], [.64, .50, .38], oben), [.92, .90, .88], aus).map(x => klemme(x * A)), [L.jo.slice(i * 4, i * 4 + 4), L.we.slice(i * 4, i * 4 + 4)], [p[1] / .46, misch(vBorke[0], vBorke[1], .02 + .96 * (q > 1 ? 2 - q : q))]); } for (const k of L.idx) befall.idx.push(ab + k);
    // Kurze Zotteln über dem Filz brechen den glatten Umriss.
    for (let i = 0; i < 380; i++) { const f = Math.floor(wuerfel() * (L.idx.length / 3)) * 3, [a, b, c] = [0, 1, 2].map(k => L.idx[f + k]), p = [0, 1, 2].map(k => (L.pos[a * 3 + k] + L.pos[b * 3 + k] + L.pos[c * 3 + k]) / 3); if (p[1] < .11 || p[1] > .43) continue; const lm = laufmitte(p[1]), n = einheit([p[0] - lm[0], 0, p[2] - lm[2]]), q = quer([0, 1, 0], n), l = zwischen(.026, .044), B = zwischen(.009, .015), hub = zwischen(.10, .26), r = einheit([n[0] * hub + q[0] * zwischen(-.25, .25), -1, n[2] * hub + q[2] * zwischen(-.25, .25)]), nr = Math.floor(wuerfel() * 8), g = [L.jo.slice(a * 4, a * 4 + 4), L.we.slice(a * 4, a * 4 + 4)], ton = zwischen(.52, .86) * misch(.5, 1, klemme((baum.ao(p, n) - .05) / .7)), warm = glatt(.30, .42, p[1]), e = [];
      for (const [s, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) e.push(eckeUV(befall, p.map((v, k) => v - n[k] * .003 + q[k] * s * B + r[k] * l * t), n, mischF([1, .97, .94], [.86, .74, .62], warm).map(x => x * ton), g, [(nr + .5 + s * .5) / 8, misch(vZottel[0], vZottel[1], t)])); befall.idx.push(e[0], e[1], e[2], e[1], e[3], e[2]); } }
  // D1050: Der Sack unter der Brust endete in einer harten, eckigen Kante. Im Zielbild hängen dort Fasern und Haar herab.
  { const Z = 220, W = [], NZ = normalenfeld(ganz.pos, ganz.idx); for (let t = 0; t < ganz.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => ganz.idx[t + k]), p = [0, 1, 2].map(k => (ganz.pos[a * 3 + k] + ganz.pos[b * 3 + k] + ganz.pos[c * 3 + k]) / 3), ny = (NZ[a * 3 + 1] + NZ[b * 3 + 1] + NZ[c * 3 + 1]) / 3; if (p[1] < .49 && ny < .10 && p[2] > -.66 && p[2] < .02 && Math.hypot(p[0] + .145, p[2] + .50) > .085) W.push([p, [0, 1, 2].map(k => (NZ[a * 3 + k] + NZ[b * 3 + k] + NZ[c * 3 + k]) / 3)]); }
    for (let i = 0; i < Z && W.length; i++) { const r = k => streu(i, 41 + k, 17 + 3 * k), [p, n] = W[Math.floor(r(1) * W.length)], phi = r(2) * Math.PI, q = [Math.cos(phi), 0, Math.sin(phi)], haar = i % 6 === 0, l = haar ? misch(.045, .095, r(3)) : misch(.014, .044, r(3) ** 1.3), B = haar ? .0030 : misch(.011, .021, r(4)), weit = haar ? .16 : .5, fall = einheit([n[0] * misch(.25, .7, haar ? 0 : r(9)) + weit * (r(5) - .5), -1, n[2] * misch(.25, .7, haar ? 0 : r(9)) + weit * (r(6) - .5)]), nr = Math.floor(r(7) * 8), feld = haar ? .10 : .5, ton = misch(.42, .62, r(8)), g = brustgewicht(...p), e = [];
      for (const [s, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) e.push(eckeUV(befall, p.map((v, k) => v - n[k] * .006 + q[k] * s * B + fall[k] * l * t), einheit([n[0], .35, n[2]]), [ton, ton * .90, ton * .80], g, [(nr + .5 + s * feld) / 8, misch(vZottel[0], vZottel[1], t)])); befall.idx.push(e[0], e[1], e[2], e[1], e[3], e[2]); } }
  let haeute = 0; const nachAussen = p => einheit([p[0], p[1] - mitte(p[2]), 0]), gw = p => gewicht(p[0] * .8, p[1], p[2]), bahn = i => (i % 2 ? [s1, s0] : [s0, s1]);
  // Wo ein Ende ausserhalb der Wunde ankommt, taucht es unter die Haut, sonst schwebt es als Blatt über dem Fell.
  // Gespannte Häute: [z, Winkel, halbe Breite in Winkel und Länge] an beiden Enden, Höhe über der Haut, Taille. Dazu je Haut ein paar lose Fäden.
  for (const [[z0, w0, dw0, dz0], [z1, w1, dw1, dz1], hoch, taille] of [
    [[-.488, -1.20, .035, .008], [-.268, -1.00, .20, .02], .050, .62], [[-.445, -.68, .035, .010], [-.250, -.50, .16, .03], .050, .62], [[-.610, -2.02, .05, .02], [-.470, -1.36, .14, .06], .044, .66],
    [[-.285, -.82, .035, .010], [-.392, -1.08, .12, .03], .056, .60], [[-.20, -.74, .05, .05], [-.19, -1.42, .05, .06], .072, .4],
  ]) {
    const ort = (t, q0) => { const q = q0 * 1.65, z = misch(z0 + q * dz0, z1 + q * dz1, t), w = misch(w0 + q * dw0, w1 + q * dw1, t), fest = misch(-.016, .030, klemme(1.6 * herd(stelle(z, w, 0))) * glatt(-1.95, -1.65, w)), k = klemme(t), A = stelle(z0 + q * dz0, w0 + q * dw0, hoch), B = stelle(z1 + q * dz1, w1 + q * dw1, hoch), sehne = A.map((v, i) => misch(v, B[i], k)), grund = stelle(z, w, .020 + .003 * rau3(z * 40, w * 9, 2)), weit = P => Math.hypot(P[0], P[1] - mitte(P[2])), frei = weit(sehne) > weit(grund) ? sehne : grund, fuss = stelle(z, w, fest - .16 * Math.max(0, -t, t - 1)), auf = glatt(0, .16, k) * glatt(1, .84, k), p = fuss.map((v, i) => misch(v, frei[i], auf)); return [p, nachAussen(p)]; };   // D1050: unter Zug läuft eine Haut gerade von Ansatz zu Ansatz; gewölbt sah sie aus wie ein Hobelspan
    const hell = zwischen(.66, .90) * 1.22, nr = Math.floor(wuerfel() * 2); gewebe(befall, ort, gw, bahn(nr, 2), { taille: taille * 1.05, farbe: [hell, hell, hell], versatz: wuerfel(), saat: wuerfel() * 30, L: 7, Q: 5, faecher: haeute++ < 4 ? -.7 : 0, franse: .05 });
    for (let i = 0; i < 1; i++) { const a = zwischen(-.6, .6), b = zwischen(-.6, .6), B = zwischen(.003, .006), hf = zwischen(.5, .8), punkte = [0, .15, .32, .5, .68, .85, 1].map(t => { const [p, n] = ort(t, misch(a, b, t) * misch(1, .5, Math.sin(Math.PI * t))); return p.map((v, k) => v + n[k] * .006); }); band(befall, punkte, t => B * (.7 + 1.6 * Math.abs(t - .5) ** 2 * 4), (_, p) => nachAussen(p), gw, faden, { farbe: [hf, hf, hf], versatz: wuerfel() }); }
  }
  for (let i = 0; i < 54; i++) wuerfel();   // sechs Häute weniger: Der Würfel steht danach wie zuvor, das Fell bleibt gleich
  // D969: Von den Platten zum Sack unter der Brust hängen Häute, oben und unten breit, dazwischen eingezogen.
  for (const [[z0, w0], B, b0, b1, x1] of [[[-.27, -1.93], [-.150, .425, -.235], .070, .060, .012], [[-.13, -1.88], [-.135, .450, -.145], .055, .050, .010], [[-.38, -1.98], [-.135, .400, -.335], .055, .055, .014], [[-.20, -2.02], [-.095, .400, -.200], .060, .060, .010]]) {
    const A = stelle(z0, w0, .045), ort = (t, q) => { const u = klemme(t), b = misch(b0, b1, u), p = [misch(A[0], B[0], u) - x1 * Math.sin(Math.PI * u) + .050 * glatt(.66, .96, u + .08 * rau3(q * 2, z0 * 30, 1)) + .030 * glatt(.10, 0, u), misch(A[1], B[1], t) + .012 * q * q * (u - .5), misch(A[2], B[2], u) + q * b]; return [p, [-1, -.1, 0]]; }, hell = .70 + .14 * rau3(z0 * 40, w0, 2);   // ohne `wuerfel`, damit sich das Fell dahinter nicht umwürfelt
    gewebe(befall, ort, p => brustgewicht(...p), bahn(z0 < -.25 ? 1 : 0, 2), { taille: .46, farbe: [hell, hell * .95, hell * .88], versatz: z0 * 7 % 1 + 1, saat: 9 - z0 * 30, L: 6, Q: 5, franse: .02 });
  }
  // Unter der Kruste liegen die Sehnen auf dem Lauf: von seiner Achse nach aussen bis zur Haut.
  const anLauf = p => { const g = glatt(.53, .45, p[1]); if (g <= 0) return p; const m = [-.143, p[1], misch(-.504, -.49, klemme((p[1] - .30) / .12))], h = einheit([p[0] - m[0], 0, p[2] - m[2]]), r = wurf(m, h); return r === undefined ? p : p.map((v, k) => misch(v, m[k] + h[k] * (Math.min(r, .082) + misch(.012, .040, glatt(.10, .42, p[1]))), g)); };
  // Sehnen: unter der Schrägplatte breit, laufen sie auf den Oberarm zu und verlieren sich dort.
  for (const [u0, u1, t0, t1, y1, vor] of [[-.60, -.44, -1.2, -.2, .33, .014], [-.47, -.30, -.3, .8, .26, .018], [-.36, -.20, .5, 1.4, .35, .014]]) {
    const ort = (t, q) => { const o = stelle(misch(u0, u1, q * .5 + .5), -1.72, .052), th = misch(t0, t1, q * .5 + .5), un = [-.145 - Math.cos(th) * .050, y1 + .05 * q * q, -.492 + Math.sin(th) * .062], b = Math.sin(Math.PI * t) * vor, p = [misch(o[0], un[0], t) - b, misch(o[1], un[1], t), misch(o[2], un[2], Math.max(0, t) ** .8)], q1 = anLauf(p), tief = .55 * glatt(.66, 1, t + .10 * q * q); return [[misch(q1[0], -.143, tief), q1[1], misch(q1[2], -.495, tief)], [-1, 0, 0]]; };   // Das Ende taucht ins Fell ein, sonst steht es als Lappen ab.
    gewebe(befall, ort, p => gewicht(...p), bahn(Math.floor(wuerfel() * 2), 2), { taille: .85, farbe: [1.12, 1.06, 1.0], versatz: wuerfel(), saat: wuerfel() * 30, L: 7, Q: 5, faecher: -.45, franse: .10 });
    for (let i = 0; i < 2; i++) { const a = zwischen(-1.1, 1.1), b = zwischen(-1.0, 1.0), B = zwischen(.004, .008); band(befall, [0, .15, .32, .5, .68, .85, 1].map(t => { const [p] = ort(t, misch(a, b, t)); return [p[0] - .004, p[1], p[2]]; }), t => B * (1.2 - 1.0 * t), () => [-1, 0, 0], p => gewicht(...p), faden, { farbe: [.85, .85, .85], versatz: wuerfel() }); }
  }
  // Der grosse Fächer vorn: breit unter der Schrägplatte angesetzt, läuft er in einem Zug auf der Vorderseite des Laufs zusammen.
  { const ort = (t, q) => { const e = q * .5 + .5, z0 = misch(-.590, -.350, e), y0 = misch(.470, .585, e), x0 = stelle(z0, -1.75, .050)[0], y = misch(.300, .265, e), m = laufmitte(y), th = misch(1.45, .45, e), un = [m[0] - Math.cos(th) * .074, y, m[2] - Math.sin(th) * .074], b = Math.sin(Math.PI * klemme(t)) * .010, tief = .5 * glatt(.80, 1.02, t + .06 * q * q), anfang = .035 * glatt(.12, -.05, t), p = [misch(x0, un[0], klemme(t) ** .8) - b + anfang, misch(y0, un[1], t), misch(z0, un[2], klemme(t) ** .8)]; return [[misch(p[0], m[0], tief), p[1], misch(p[2], m[2], tief)], [-1, 0, -.3]]; };
    gewebe(befall, ort, p => gewicht(...p), bahn(0, 2), { taille: .85, farbe: [1.04, 1.0, .95], versatz: .3, saat: 4, L: 8, Q: 6, faecher: .9, franse: .05 });
    gewebe(befall, (t, q) => { const [p, n] = ort(t, q * 1.12); return [[p[0] - .010, p[1], p[2]], n]; }, p => gewicht(...p), bahn(1, 2), { taille: .7, farbe: [.94, .89, .83], versatz: .7, saat: 9, L: 8, Q: 6, faecher: .9, franse: .06 }); }
  // Klammerstücke des Moduls: kurze Schienen über der Wunde, an den Enden verbolzt.
  for (const [[z0, w0], [z1, w1], h, enden] of [[[-.515, -.56], [-.475, -1.24], .080, [1]], [[-.42, -.22], [-.285, -.86], .092, [1]], [[-.285, -.80], [-.245, -1.34], .098, [0, 1]]]) {
    // D1303: Im Zielbild sind es flache, scharf geknickte Klammern: Lasche mit Bolzen, Knick, gerades Mittelstück. Vorher 24 mm dick und rund gebogen, das las sich als Rohr.
    const ecke = [[0, .38], [.13, .98], [.52, 1.12], [.84, .96], [1, .52]].map(([t, k]) => stelle(misch(z0, z1, t), misch(w0, w1, t), h * k)), G = ecke.flatMap((q, i) => (i ? [.06, .94, ...(i < 4 ? [] : [1])] : [0]).map(t => (i ? q.map((v, k) => misch(ecke[i - 1][k], v, t)) : q)));
    schiene(befall, G, nachAussen, gw, eisen, { breite: .033, dick: .0062 }); for (const i of enden) { const a = i ? G.at(-1) : G[0], b = i ? G.at(-3) : G[2], q = a.map((v, k) => misch(v, b[k], .42)), l = einheit(b.map((v, k) => v - a[k])), n = anliegend(nachAussen(q), l); bolzen(befall, q.map((v, k) => v + n[k] * .0055), n, .0115, gw, eisen); }
  }
  rinde = await bilder(bild, { farbeQ: 44, normalQ: 18, normalB: Math.round(bild.B * .70), rauB: 256, rauQ: 44 });
  // Die Fernstufe trägt nur Eckenfarben: Karte mal Eckenfarbe, über 7 × 7 Bildpunkte gemittelt.
  befall.fern = befall.col.slice(); for (let i = 0; i < befall.pos.length / 3; i++) { const m = [0, 0, 0], X = Math.round(befall.uv[i * 2] * bild.B), Y = Math.round(befall.uv[i * 2 + 1] * bild.H); for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) { const o = Math.max(0, Math.min(bild.H - 1, Y + a)) * bild.B + ((X + b) % bild.B + bild.B) % bild.B; for (let k = 0; k < 3; k++) m[k] += bild.farbe[o * 3 + k] / 49; } for (let k = 0; k < 3; k++) befall.fern[i * 3 + k] *= m[k]; } console.log(`Befallbild: ${Object.values(rinde).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);
}

// ---- Haarkarten: Grannen lang und kurz, Tasthaare
const wurzeln = [], klassen = [], FELD = (s, z) => [s, z, 4, 4];
const clampe = x => klemme(x, .06, .94);
const haarbild = await haarkarten(512, 4, 4, (s, z) => {
  const r = i => streu(i, s * 7 + 3, z * 13 + 5), aus = []; if (z === 3 && s === 3) { for (let i = 0; i < 3; i++) aus.push({ punkte: [[.25 + i * .25, 0], [.25 + i * .25, .5], [.25 + i * .25, .97]], dick: .012, hell: .95, wurzel: .9 }); return aus; }
  // Fellstück für Gesicht, Ohr und Lauf: vier versetzte Reihen kurzer, spitzer Büschel. Auch hier bleiben Lücken, sonst werden aus den Stücken von weitem runde Plättchen (D966).
  if (z === 3) { for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) {
    const q0 = j * 61 + k * 7, m = clampe((k + .5 + (j % 2 ? .5 : 0)) / 4 + (r(q0) - .5) * .10), rand = Math.abs(m - .5) * 2; if (j % 3 === 0 && rand > .72) continue;
    const u0 = [0, .16, .36, .54][j] + .06 * r(q0 + 1), hoch = Math.min(.975, u0 + misch(.32, .44, r(q0 + 2))), sp = clampe(m + (r(q0 + 3) - .5) * .14), ton = misch(.62 + .08 * j, .82 + .06 * j, r(q0 + 4)), breit = .125;
    for (let i = 0; i < 9; i++) { const q = 300 + j * 97 + k * 31 + i * 5, x0 = clampe(m + (i / 8 - .5) * breit), u = Math.max(.012, u0 + (r(q) - .5) * .05), l = misch(u, hoch, misch(.74, 1, 1 - Math.abs(i / 4 - 1)) * misch(.94, 1, r(q + 1))), x1 = clampe(sp + (i / 8 - .5) * breit * .2), dunkel = r(q + 2) < .25; aus.push({ punkte: [[x0, u], [misch(x0, x1, .4), misch(u, l, .5)], [x1, l]], dick: .011, hell: ton * misch(.74, 1, r(q + 3)), wurzel: .72, band: t => (t < .5 ? misch(.80, 1.12, t * 2) : dunkel ? misch(1.12, .5, klemme((t - .55) * 3)) : 1.12) }); }
  } return aus; }
  // D1301: Wurzel dunkel, Spitze hell: Jede Karte hebt sich von der darunter ab.
  // D966: Strähnen mit offenen Lücken dazwischen. Aus 3,5 m bleibt von 128 Bildpunkten Kartenbreite ein Viertel: Einzelne Haare verschwimmen dort, und eine gleichmässig gefüllte Karte wird zur Schindel.
  const kurz = z === 2, L = kurz ? 6 : 5; for (let j = 0; j < 3; j++) for (let k = 0; k < L; k++) {
    const q0 = j * 37 + k * 5; if (j === 2 && r(q0 + 5) < .45) continue;
    const m = clampe((k + .5 + (j % 2 ? .5 : 0)) / L + (r(q0) - .5) * .10), u0 = [0, .20, .42][j] + .08 * r(q0 + 6), hoch = Math.min(.975, u0 + (kurz ? misch(.34, .52, r(q0 + 1)) : misch(.42, .62, r(q0 + 1)))), sp = clampe(m + (r(q0 + 2) - .5) * .16 + (s - 1.5) * .03), bug = (r(q0 + 3) - .5) * .08, ton = [misch(.42, .62, r(q0 + 4)), misch(.60, .85, r(q0 + 4)), misch(.78, 1, r(q0 + 4))][j], breit = .56 / L;
    for (let i = 0; i < 9; i++) { const q = 200 + j * 211 + k * 41 + i * 7, x0 = clampe(m + (i / 8 - .5) * breit), u = Math.max(.012, u0 + (r(q + 6) - .5) * .06), l = misch(u, hoch, misch(.80, 1, 1 - Math.abs(i / 4 - 1)) * misch(.94, 1, r(q + 1))), x1 = sp + (i / 8 - .5) * breit * .25, dunkel = r(q + 4) < .30, hell = ton * misch(.72, 1, r(q + 5)); aus.push({ punkte: [[x0, u], [misch(x0, x1, .25) + bug, misch(u, l, .35)], [misch(x0, x1, .65) + bug, misch(u, l, .7)], [clampe(x1), l]], dick: kurz ? .013 : .0125, hell: hell * 1.12, wurzel: .40, band: t => (t < .6 ? misch(.52, 1.16, t / .6) : dunkel ? misch(1.16, .42, klemme((t - .62) * 3.2)) : 1.16) }); }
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
    if (y > 1.045 && ax > .03) return { art: 'ohr', dicht: 5, l: [.016, .024], hub: .09 };
    if (K[2] < -1.115) return null; { const [a, v, w] = augmass(p); if (Math.abs(w) < .04 && lidabstand(a, v) < .0045) return null; }
    const back = glatt(-.985, -.86, z) * glatt(.045, .10, ax) * glatt(1.02, .96, y), fang = K[2] < -1.055 ? 1 : 0, stirn = fang ? 0 : glatt(.985, 1.06, K[1]) * (1 - back) * glatt(.085, .055, ax), wirbel = stirn * glatt(-.945, -.89, z) * glatt(.065, .045, ax);
    // Zur Stirn hin wird das Fell länger, am Scheitel zwischen den Ohren stehen 4 bis 6 cm lange Büschel.
    return { art: 'kopf', dicht: fang ? 6 : misch(misch(10, 6.5, stirn), 6, back), l: fang ? [.007, .012] : [misch(misch(.013, .024, stirn), .040, back) + .014 * wirbel, misch(misch(.021, .038, stirn), .075, back) + .022 * wirbel], hub: fang ? .20 : misch(misch(.34, .30, stirn), .34, back), back, stirn };
  }
  if (lun > .3) { const voll = glatt(.66, .52, y) * glatt(.18, .30, y); return { art: 'rute', dicht: 1.9, l: [misch(.070, .100, voll), misch(.115, .152, voll)], hub: misch(.28, .42, voll) }; }   // D968: in der Mitte am vollsten
  if (y < .10) { const q = zehe(p), schopf = q ? Math.exp(-(((q.dz - .040) / .014) ** 2)) * glatt(.8, .3, q.d) : 0; return { art: 'pfote', dicht: y < .015 ? 0 : 4.6 * (q ? misch(.40, 1, glatt(.92, .66, q.d)) : 1), l: [misch(.017, .021, schopf), misch(.024, .031, schopf)], hub: misch(.09, .28, schopf) }; }   // D1045, D1051: In der Furche steht weniger Fell, aber keine nackte Haut
  if (y < .47) return { art: 'bein', dicht: 3.6, l: [misch(.026, .040, glatt(.30, .46, y)), misch(.036, .056, glatt(.30, .46, y))], hub: misch(.10, .22, glatt(.30, .46, y)) };
  const m = maehne(p); return { art: 'rumpf', dicht: m > .3 ? 3.0 : 1.75, l: [misch(.052, .085, m), misch(.092, .150, m)], hub: misch(.24, .46, m), m };
}
/** Am Bauch und an den Innenseiten der Läufe sieht man das Fell kaum, dort genügt ein Drittel. */
const verdeckt = ([x, y, z]) => misch(1, .33, Math.max(glatt(.60, .55, y) * glatt(.10, .07, Math.abs(x)) * glatt(.47, .50, y), glatt(.115, .095, Math.abs(x)) * glatt(.49, .46, y) * glatt(.10, .14, y)) * glatt(-.72, -.66, z));
/** Merkt eine Haarkarte als Wurzel; aufgezogen wird sie im Browser (D859, `src/world/haarzug.ts`). */
/** Eckenfarben über 1 passen nicht in die Datei und werden gestutzt: Dort bewirkt mehr Helligkeit nichts mehr. Der Bau meldet, wie viele Karten das trifft. */
const zuHell = [];
const haar = (p, n, strich, lang, breit, hub, farbe, g, [sp, ze], { fall = .12, unten = -1, spitze = 1, tief = .002, knick = true, mitte } = {}) => {
  const k = { knick, fall, unten, spitze, tief, ...(mitte && { mitte }) }, wie = JSON.stringify(k); let klasse = klassen.findIndex(x => JSON.stringify(x) === wie); if (klasse < 0) klasse = klassen.push(k) - 1; if (klasse > 15) throw Error('Mehr als 16 Haarklassen passen nicht in das Byte der Wurzel');
  farbe = grundton(farbe, p, HELL / KARTE); const hell = Math.max(1, ...farbe); if (hell > 1.02) zuHell.push(hell); wurzeln.push({ p, n, strich, lang, breit, hub, farbe: farbe.map(v => v / hell), g, feld: [sp, ze], klasse });
};
/** Ton einer Karte: über ihre Länge gemittelt. Sonst fällt eine Karte als Ganzes hell oder dunkel aus der Zeichnung (D966). */
const kartenton = (p, n, S, l) => { const m = [0, 0, 0]; for (const [a, b] of [[0, 0], [-.6, 0], [.6, 0], [0, .5], [0, -.5]]) { const Q = quer(S, n), f = fellton(p.map((x, k) => x + S[k] * l * a + Q[k] * l * b), n); for (let k = 0; k < 3; k++) m[k] += f[k] / 5; } return m; };
/** D975: Vor der Schulter hat die Haut eine Falte. Karten, die darin nach innen zeigen, ragten als heller Schopf heraus; sie legen sich jetzt nach aussen an. */
const ausFalte = (p, n) => p[1] > .62 && p[2] > -.87 && p[2] < -.58 && Math.abs(p[0]) > .06 && n[0] * Math.sign(p[0]) < .25 ? einheit([Math.sign(p[0]), -.25, -.1]) : n;
const fellkarte = (knickbar, flach = 1) => ({ p, n: roh, g }) => {
  const n = ausFalte(p, roh);
  const Z = zone(p); if (!Z) return; const st = strich(p), kurz = Z.l[1] < .04, kopf = Z.art === 'kopf'; st[0] += zwischen(-.3, .3) * (kopf ? .6 : 1); st[1] += zwischen(-.25, .2) * (kopf ? .6 : 1);
  if (Z.back) { st[0] += Math.sign(p[0]) * Z.back * .5; st[1] -= Z.back * .55; }   // Backenbart nach aussen und unten
  if (Z.art === 'bein') st[2] += .55 * glatt(-.2, .6, n[2]);                             // Federn an der Rückseite
  // Benachbarte Locken teilen Ton und Länge, sonst wird das Fell zu gleichmässigem Draht.
  const ohrfell = Z.art === 'ohr' ? glatt(-.10, -.50, n[2]) * glatt(1.110, 1.075, p[1]) : 0;   // D1055: Aus der Ohrmuschel wachsen unten lange, helle Büschel, darüber liegt sie dunkel und kurz behaart
  const S = anliegend(st, n), fleck = rau3(p[0] * 26, p[1] * 26, p[2] * 22), buesch = kopf || kurz ? fleck : .30 * fleck + zwischen(-.18, .18), l0 = zwischen(...Z.l) * (1 + .22 * buesch) * (Z.art === 'bein' && sprung(p) ? .62 : 1) * (1 + 1.2 * ohrfell), narb = kopf || kurz ? 0 : Math.max(...[0, .5, 1].map(t => narbe(p.map((x, k) => x + S[k] * l0 * t))?.licht ?? 0)), l = narb > .02 ? bisNaht(p, S, l0 * misch(1, .34, narb), n) : l0, A = misch(kopf ? .60 : .50, 1, ao(p, n)), h = (kopf ? zwischen(.93, 1.07) : kurz ? zwischen(.80, 1.24) : zwischen(.66, 1.36)) * A * (1 + (kurz && !kopf ? .10 : kopf ? .12 : .26) * buesch);
  const zutat = buesch > .05 || ohrfell > .5 ? (kopf || ohrfell ? TON.creme : TON.stroh) : TON.dunkel, anteil = ohrfell > .5 ? .75 : kopf ? klemme(.04 + .24 * Math.abs(buesch) + zwischen(-.04, .08)) : kurz ? klemme(.02 + .16 * Math.abs(buesch) + zwischen(-.03, .05)) : klemme(.05 + .30 * Math.abs(buesch) + zwischen(-.05, .12));
  // Grannenhaar des Wolfs ist gebändert: dunkler Grund, helles Band, schwarze Spitze. Am Rücken häufig, am Bauch selten.
  const oben = Z.art === 'rumpf' ? glatt(.10, .75, lage(p[1], p[2])) : Z.art === 'rute' ? glatt(-.3, .6, .45 * n[1] + .89 * n[2]) : 0, granne = (Z.art === 'rumpf' || Z.art === 'rute') && narb < .02 && .5 + .5 * rau3(p[0] * 43 + 7, p[1] * 43, p[2] * 43) < misch(.30, .66, oben), knick = knickbar && l > .05;
  if (l < .010) return; const L = kopf || narb > .02 || Z.art === 'pfote' || Z.art === 'ohr' ? null : locke(p.map((x, k) => x + S[k] * l * .45), n);
  if (L) { const zu = klemme(1.1 * L.stark); for (let k = 0; k < 3; k++) S[k] += L.quer[k] / l * .80 * zu; const e = einheit(S); for (let k = 0; k < 3; k++) S[k] = e[k]; }
  const ruecken = Z.art === 'rumpf' && lage(p[1], p[2]) > .45;   // D968: am Rücken dunkle Wurzel, helle Spitze
  const kuerzer = flach < 1 ? misch(1, .48, klemme(1.4 * herd(p)) * offen(p)) : 1;   // D1050: Eine gerade Karte von 12 cm steht auf dem Rumpf (Halbmesser 15 cm) an der Spitze 5 cm ab und stach durch das Gewebe
  haar(p, n, S, l * kuerzer, l * (kopf || Z.art === 'rute' ? zwischen(.46, .70) : L && L.stark > .8 ? zwischen(.36, .52) : zwischen(.58, .82)), flach * Z.hub * (L ? misch(1, misch(1.38, .72, L.rand), L.stark) : 1) * zwischen(.7, 1.25) * (flach < 1 ? misch(1, .22, klemme(1.4 * herd(p)) * offen(p)) : 1), mischF(kurz && !kopf ? fellton(p, n) : kartenton(p, n, S, l), zutat.map(v => v * tonwert(p)), anteil).map(v => v * h * (L ? L.ton : 1) * (ruecken ? .80 : 1) * (Z.art === 'ohr' ? misch(.80, 2.0, ohrfell) : kopf ? misch(1.75, 2.0, Z.back) : kurz ? 1.62 : misch(misch(2.95, 2.40, glatt(-.32, -.52, p[2])), 2.45, rute(p)))), g, Z.art === 'ohr' || Z.art === 'pfote' || (Z.art === 'bein' && p[1] < .38) ? FELD(Math.floor(wuerfel() * 3), 3) : FELD(Math.floor(wuerfel() * 4), kurz ? 2 : wuerfel() < .8 ? Math.floor(wuerfel() * 2) : 2), { knick, ...(granne ? { spitze: .34, ...(knick && { mitte: 1.25 }) } : { spitze: kopf ? 1.3 : ruecken ? (knick ? 1.55 : 1.3) : 1.1 }), unten: .008, fall: p[1] < .6 && !kurz && (knick || !granne) ? .3 : .1, tief: kopf && kurz ? .0006 : -.0010 });
};
streue(haut, 6200, p => { const Z = zone(p); return Z ? Z.dicht * (Z.art === 'kopf' ? misch(.25, 1, Math.max(Z.back, Z.stirn * .6)) : 1) * (1 - .95 * herd(p)) * verdeckt(p) : 0; }, wuerfel, fellkarte(true), { abstand: true });
// D961: Fellstücke im Gesicht: 2 bis 3 cm gross, flach auf der Haut, je rund 100 kurze Haare.
streue(haut, 330, p => { const Z = zone(p), K = kopfmass(p); if (p[2] > -.88 || p[1] < .80 || K[2] < -1.195 || Z?.art === 'ohr') return 0; { const [a, v, w] = augmass(p); if (Math.abs(w) < .04 && lidabstand(a, v) < .006) return 0; } return (1 - .9 * (Z?.back ?? 0)) * (1 - .35 * (Z?.stirn ?? 0)) * (Z ? 1 : .8) * glatt(.80, .84, p[1]); }, wuerfel, ({ p, n, g }) => {
  const Z = zone(p), fang = !Z || Z.l[1] <= .012, [a, v] = augmass(p), st = strich(p); st[0] += zwischen(-.2, .2); st[1] += zwischen(-.15, .15); const S = anliegend(st, n), buesch = rau3(p[0] * 40, p[1] * 40, p[2] * 34), l = (fang ? zwischen(.018, .023) : zwischen(.024, .032)) * misch(.55, 1, glatt(.006, .030, lidabstand(a, v))), h = zwischen(.97, 1.04) * misch(.62, 1, ao(p, n)) * (fang ? 2.35 : 1.85);
  haar(p.map((x, k) => x - S[k] * l * .42), n, S, l, l * zwischen(.80, 1), zwischen(.06, .10), mischF(kartenton(p, n, S, l), (buesch > 0 ? TON.creme : TON.dunkel).map(x => x * tonwert(p)), klemme((fang ? .02 : .03) + (fang ? .06 : .12) * Math.abs(buesch))).map(x => x * h), g, FELD(Math.floor(wuerfel() * 3), 3), { knick: true, spitze: 1.05, unten: .008, fall: 0, tief: -.0008 });
}, { abstand: true });
// Rings um die Lider kleine Stücke, sonst steht dort nackte Haut.
streue(haut, 96, p => { if (p[2] > -.90) return 0; const [a, v, w] = augmass(p), d = lidabstand(a, v); return Math.abs(w) < .04 ? glatt(.0045, .0065, d) * glatt(.034, .022, d) : 0; }, wuerfel, ({ p, n, g }) => {
  const S = anliegend(strich(p), n), l = zwischen(.012, .017), h = zwischen(.9, 1.15) * misch(.7, 1, ao(p, n)) * 1.85;
  haar(p, n, S, l, l * zwischen(.8, 1), zwischen(.10, .16), fellton(p, n).map(x => x * h), g, FELD(Math.floor(wuerfel() * 3), 3), { knick: false, spitze: 1.05, unten: .008, fall: 0, tief: -.0008 });
}, { abstand: true });
// D855: Auch unter dem Befall steht Fell, flach angelegt, damit nichts durch die Wunde sticht. Ohne es wäre die Flanke nach der Reinigung kahl.
{ const alt = lauf; streue(haut, 520, p => (zone(p)?.dicht ?? 0) * herd(p) * (1 - .4 * (narbe(p)?.licht ?? 0)), wuerfel, fellkarte(false, .6));
  // D967: Auf der Narbe wächst kurzes, dünnes Haar nach.
  streue(haut, 80, p => (narbe(p)?.licht ?? 0) * (1 - .8 * (narbe(p)?.wulst ?? 0)), wuerfel, ({ p, n, g }) => { const S = anliegend(strich(p), n), l = bisNaht(p, S, zwischen(.022, .034), n); if (l > .010) haar(p, n, S, l, l * zwischen(.8, 1.1), zwischen(.05, .10), kartenton(p, n, S, l).map(x => x * zwischen(1.7, 2.2) * misch(.7, 1, ao(p, n))), g, FELD(Math.floor(wuerfel() * 3), 3), { knick: false, spitze: 1.05, unten: .008, fall: 0, tief: -.0008 }); }, { abstand: true }); lauf = alt; }
// Backenbart: Von vorn reicht das Gesicht im Zielbild 3,5 Augenabstände weit, die Haut allein 2,6. Den Rest trägt stehendes Haar.
streue(haut, 420, p => { const K = kopfmass(p), ax = Math.abs(p[0]); return p[2] > -.80 || p[2] < -.955 || p[1] > 1.02 || p[1] < .79 ? 0 : glatt(-.955, -.90, p[2]) * glatt(.075, .115, ax) * glatt(1.02, .97, p[1]) * glatt(.79, .85, p[1]); }, wuerfel, ({ p, n, g }) => {
  const s = Math.sign(p[0]), oben = glatt(.84, .96, p[1]), S = anliegend([s * .5, misch(-1.0, -.35, oben) + zwischen(-.3, .3), zwischen(.8, 1.1)], n), buesch = rau3(p[0] * 26, p[1] * 26, p[2] * 22), l = zwischen(.046, .082) * (1 + .3 * buesch), h = zwischen(.7, 1.3) * (1 + .4 * buesch), hinab = Math.max(glatt(.82, .90, p[1]), glatt(-.86, -.91, p[2]));   // D975: unten hinten klingt er im Halsfell aus
  const zutat = buesch > -.05 ? TON.creme : TON.dunkel; haar(p, n, S, l, l * zwischen(.5, .75), zwischen(.30, .62), mischF(fellton(p, n), zutat.map(v => v * tonwert(p)), klemme(.22 + .6 * Math.abs(buesch)) * misch(.25, 1, hinab)).map(v => v * h * 1.28 * misch(.58, 1, hinab)), g, FELD(Math.floor(wuerfel() * 4), Math.floor(wuerfel() * 2)), { knick: true, spitze: 1.1, unten: .006, fall: .3, tief: .004 });
});
// Helle Büschel in der Ohrmuschel
for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const u = i / 8, p = [s * misch(.052, .105, u), misch(1.030, 1.018, u) + zwischen(-.022, .018), misch(-.930, -.905, u)], hell = zwischen(.75, 1.35); haar(p, einheit([s * .15, .1, -1]), einheit([s * misch(.35, -.15, u), 1, -.05]), zwischen(.035, .055), .026, .12, TON.creme.map(v => v * hell), gewicht(p[0], 1.075, -.91), FELD(i % 3, i % 2 ? 2 : 3), { knick: false, fall: 0 }); }
for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = [s * .040, .80 + (i % 3) * .008, -1.10 + i * .012]; haar(p, einheit([s, .15, 0]), einheit([s * .75, zwischen(-.35, .1), .6]), zwischen(.06, .1), .022, .02, [.05, .045, .04], KOPF, FELD(3, 3), { fall: .15 }); }

console.log(`${ruhespuren(wurzel)} ruhende Spuren entfernt`);

// ---- Fernstufen
// Ab 14 m ist der Wolf höchstens 90 Bildpunkte hoch: eine kleine gebackene Karte, ein Streifen Haar und wenige grosse Haarkarten, alles in einem Netz.
const fernfell = netzUV(); let fernbild; {
  const kurzhaut = kuerze({ ...roh, idx: rohganz }, gewicht, 1500, .06), at = abwickeln(kurzhaut, 320, { rand: 3, teil: p => (p[2] < -.84 && p[1] > .66 ? [1, 2.2] : [0, 1]) });
  const fellstoff = (p, n) => { const s = stoff(p, n), fleck = .5 + .5 * rau3(p[0] * 34, p[1] * 30, p[2] * 24), k = p[2] < -.9 && p[1] > .72 ? 0 : 1; return { ...s, f: s.f.map(v => v * misch(1, misch(.52, 1.25, fleck), k)) }; };
  // Haarstreifen: 40 Strähnen verschiedener Länge, zur Spitze schmaler.
  const straehnen = (u, v) => { const i = Math.floor(u * 40), d = Math.abs(u * 40 - i - .5) * 2, l = misch(.55, 1, streu(i, 5, 3)), t = v / l; return { f: Array(3).fill(misch(.55, 1.1, streu(i, 9, 1)) * misch(.8, 1.15, klemme(t))), r: .75, h: 0, a: t < 1 && d < 1.05 * (1 - t ** 2.2) + (v < .25 ? .5 : 0) ? 1 : 0 }; };
  const o = bahnen(backe(at, fellstoff), [[72, straehnen], [12, () => ({ f: [1, 1, 1], r: .4, h: 0, a: 1 })]]), [[h0, h1], [w0, w1]] = o.streifen;
  Object.assign(fernfell, at.netz); fernfell.uv = at.netz.uv.map((x, i) => (i % 2 ? o.v(x) : x)); fernfell.col = fernfell.pos.map(() => 1);
  const g = fern(glanz, 260); g.uv = Array.from({ length: g.pos.length / 3 }, () => [.5, (w0 + w1) / 2]).flat(); haengean(fernfell, g);
  streue(haut, 470, p => { const Z = zone(p); return !Z || Z.art === 'ohr' || Z.art === 'pfote' ? 0 : (Z.art === 'kopf' ? .8 * (Z.back ?? 0) : Z.art === 'bein' ? .55 : Z.art === 'rute' ? 1.3 : 1) * (1 - .95 * herd(p)); }, wuerfel, ({ p, n, g: gw }) => {
    const Z = zone(p), st = strich(p); if (Z.art === 'bein') st[2] += .6; if (Z.back) { st[0] += Math.sign(p[0]) * .5; st[1] -= .5; }
    const l = Z.l[1] * zwischen(1.0, 1.35) + .02, buesch = rau3(p[0] * 26, p[1] * 26, p[2] * 22), f = mischF(fellton(p, n), (buesch > 0 ? TON.creme : TON.dunkel).map(v => v * tonwert(p)), klemme(.1 + .6 * Math.abs(buesch))), h = zwischen(.75, 1.3) * misch(.5, 1, ao(p, n)) * 1.35, k = Math.floor(wuerfel() * 5) / 5, ab = fernfell.pos.length / 3;
    karte(fernfell, p, n, anliegend(st, n), l, l * zwischen(.7, 1), Z.hub * 1.1, grundton(f, p).map(v => v * h), gw, [0, 0, 1, 1], { knick: false, fall: .2, unten: .01, tief: .006 });
    for (let i = ab; i < fernfell.pos.length / 3; i++) { fernfell.uv[i * 2] = k + .01 + fernfell.uv[i * 2] * .18; fernfell.uv[i * 2 + 1] = i - ab < 2 ? h0 : h1; }
  });
  fernbild = await bilder(o.felder, { farbeQ: 60, normalQ: 20, rauB: 64, rauQ: 40 });
}
const fernbefall = fern({ ...befall, col: befall.fern }, 1500);
const elter = wurzel.listNodes().find(k => k.getName() === 'Fell').getParentNode() ?? wurzel.listScenes()[0]; for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); } for (const t of wurzel.listTextures()) t.dispose(); for (const m of wurzel.listMaterials()) m.dispose();
const summe = schreibe(d, elter, skin, [
  { name: 'Fell', netz: atlas.netz, bilder: fellbild, farben: false, raster: 4096 }, { name: 'Haare', wurzeln, klassen, rau: .78, bilder: { farbe: haarbild }, maske: .4, doppelt: true, raster: 1024 }, { name: 'Glanz', netz: glanz, rau: .4, raster: 4096 },
  { name: 'Befall', netz: befall, bilder: rinde, maske: .5, doppelt: true, raster: 2048 }, { name: 'Fell_fern', netz: fernfell, rau: .8, bilder: { farbe: fernbild.farbe }, maske: .45, doppelt: true, raster: 4096 }, { name: 'Befall_fern', netz: fernbefall, rau: .7, doppelt: true, raster: 4096 },
]);
d.getRoot().listMaterials().find(m => m.getName() === 'Haare').setBaseColorFactor([KARTE, KARTE, KARTE, 1]);
// D1046: Gewichte für Sonne und Umgebungslicht im Fell, gelesen von `streulicht` in `src/world/haarzug.ts`.
for (const m of d.getRoot().listMaterials()) if (['Fell', 'Haare', 'Fell_fern'].includes(m.getName())) m.setExtras({ streulicht: [.6, 2.4] });
d.createExtension(EXTTextureWebP).setRequired(true);
// Je Clip eine gemeinsame Zeitachse statt einer je Spur: spart mehr als das Ausdünnen, vor allem im Beschreibungstext der Datei.
stillespuren(wurzel); await d.transform(dedup({ propertyTypes: ['Accessor'] }), prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
if (zuHell.length) console.log(`Eckenfarbe gestutzt: ${zuHell.length} von ${wurzeln.length} Karten, im Mittel ${(zuHell.reduce((a, b) => a + b, 0) / zuHell.length).toFixed(2)}-fach zu hell`);
await io.write(ziel, d); await schlanke(ziel); console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
