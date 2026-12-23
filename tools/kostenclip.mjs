// BRACHLAND — `Koerper_Kosten`: in die Hocke, mit der hohlen Hand aus dem Eimer schöpfen, kosten, aufstehen (D927).
//
//   node tools/kostenclip.mjs <bach-clips.glb> <aus.glb>     danach `clipnachbau.mjs einfuegen <aus.glb> <fern.glb> --nur=Koerper_Kosten`
//
// `waffenclips.py` führt jede Hand wie am Schwertgriff, eine Handfläche nach oben kann es nicht. Hier gilt die Messung am Ziel:
// Beine und Becken kommen aus `Koerper_Schoepfen` (gleiche Hocke, gleiche Füsse), die Beuge aus `Koerper_Haendewaschen`. Arm, Handfläche
// und Kopf werden je Bild gerechnet, die Hand sitzt am gemessenen Mund. Rechts ist +x, vorn −z, Meter vom Standpunkt.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [ein, aus] = process.argv.slice(2), TAKT = 24, DAUER = 6.7;
/** Lippenspalt im Gelenk `Head` der Magd, aus dem Kopfnetz gemessen (Mittellinie, Mulde zwischen den Lippen). Im Gelenk zeigt das Gesicht nach +z. */
export const MUND = [0, .016, .097];
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const weich = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
/** Kurve durch Stützstellen [Zeit, …Werte]: monoton je Abschnitt, steht an jeder Umkehr still und schwingt nicht über. */
export function kurve(tab, t) {
  if (t <= tab[0][0]) return tab[0].slice(1); const n = tab.length; if (t >= tab[n - 1][0]) return tab[n - 1].slice(1);
  let i = 0; while (t > tab[i + 1][0]) i++;
  const steig = (j, k) => { if (j <= 0 || j >= n - 1) return 0; const a = (tab[j][k] - tab[j - 1][k]) / (tab[j][0] - tab[j - 1][0]), b = (tab[j + 1][k] - tab[j][k]) / (tab[j + 1][0] - tab[j][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = tab[i + 1][0] - tab[i][0], u = (t - tab[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return tab[i].slice(1).map((_, k0) => { const k = k0 + 1; return (2 * u3 - 3 * u2 + 1) * tab[i][k] + (u3 - 2 * u2 + u) * h * steig(i, k) + (3 * u2 - 2 * u3) * tab[i + 1][k] + (u3 - u2) * h * steig(i + 1, k); });
}

// Welcher Augenblick des Schöpfclips trägt Beine und Becken: hinunter, tief gebeugt, aufgerichtet in der Hocke, hinauf.
const HOCKE = [[0, 0], [1.1, 1.15], [1.9, 2.1], [2.35, 2.35], [3.2, 3.7], [4.7, 4.0], [6.5, 5.62], [DAUER, 5.66]];
/** Beuge aus dem Waschclip: tief über den Eimer. */ const BEUGE = [[0, 0], [.7, .1], [1.75, .95], [2.3, 1], [3.1, .05], [DAUER, 0]];
/** Dazu neigt sich der Rumpf über den Eimer: vor, nach rechts, rechte Schulter voran. Grad, auf drei Wirbel verteilt. */ const NEIGUNG = [[0, 0, 0, 0], [.8, 4, 2, 4], [1.85, 31, 21, 22], [2.35, 30, 20, 20], [3.2, 0, 0, 3], [4.7, 0, 0, 0], [DAUER, 0, 0, 0]];
/** Kopf: Nicken (+ = hinunter) und Drehen (+ = nach rechts), Grad. */
const KOPF = [[0, 0, 0], [1, 10, 10], [1.8, 6, 16], [2.4, 6, 14], [3.1, 14, 3], [3.6, 9, 0], [4.3, -9, 0], [4.8, -2, 0], [5.4, 2, -6], [DAUER, 0, 0]];
// Rechte Hand: Handgelenk, Fingerrichtung, Richtung aus der Handfläche heraus. Der rechte Eimer steht bei (.34, −.42), Rand auf .29.
const ORT = [[.9, .33, .62, -.33], [1.35, .335, .52, -.38], [1.9, .345, .375, -.40], [2.35, .39, .37, -.41], [2.8, .33, .56, -.38], [3.3, .2, .85, -.33], [4.9, .22, .80, -.32], [5.5, .27, .72, -.25]];
const FINGER = [[.9, -.05, -.75, -.6], [1.9, -.2, -.95, -.25], [2.35, -.8, -.45, -.2], [2.8, -.9, -.05, -.35], [3.3, -.95, .15, -.1], [4.3, -.93, .3, -.05], [4.9, -.8, 0, -.5], [5.5, -.3, -.6, -.7]];
const FLAECHE = [[.9, -.8, -.1, .3], [1.9, -.85, .25, -.1], [2.35, -.4, .9, .05], [2.8, -.1, 1, .05], [3.3, .1, .85, .45], [4.3, .15, .7, .7], [4.9, -.2, .9, .2], [5.5, -.7, .2, .2]];
const AM_MUND = t => weich(2.75, 3.35, t) * (1 - weich(4.45, 5.0, t)), ARM = t => weich(.25, 1.1, t) * (1 - weich(5.0, 6.2, t)), KNIE = t => weich(.5, 1.35, t) * (1 - weich(4.8, 5.8, t));

await MeshoptDecoder.ready;
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); lader.register(p => { p.loadTextureImage = async () => new THREE.Texture(); return { name: 'ohne Bilder' }; });
const { scene: f, animations } = await lader.parseAsync(Uint8Array.from(readFileSync(ein)).buffer, '');
const knochen = []; f.traverse(o => { if (o.isBone) knochen.push(o); }); const k = Object.fromEntries(knochen.map(b => [b.name, b]));
const lage = (name, t) => { const c = animations.find(a => a.name === name), m = new THREE.AnimationMixer(f); m.clipAction(c).play(); m.setTime(Math.min(t, c.duration - 1e-4)); const l = knochen.map(b => [b.quaternion.clone(), b.position.clone()]); m.stopAllAction(); m.uncacheRoot(f); return l; };
const ort = b => { b.updateWorldMatrix(true, false); return V().setFromMatrixPosition(b.matrixWorld); }, dreh = b => { b.updateWorldMatrix(true, false); return b.getWorldQuaternion(Q()); };
const setzeWelt = (b, q) => { b.quaternion.copy(dreh(b.parent).invert().multiply(q)); }, drehe = (b, q) => setzeWelt(b, q.clone().multiply(dreh(b)));
/** Eigene Achsen der Hand aus der Ruhelage: Finger, Handfläche, Daumenseite. */
const handachsen = s => { const fi = k['middle_01_' + s].position.clone().normalize(), d = k['index_01_' + s].position.clone().sub(k['pinky_01_' + s].position); d.addScaledVector(fi, -d.dot(fi)).normalize(); const n = V().crossVectors(d, fi).multiplyScalar(s === 'r' ? 1 : -1); return new THREE.Matrix4().makeBasis(fi, n, V().crossVectors(fi, n)); };
const ACHSEN = { l: handachsen('l'), r: handachsen('r') }, handlage = (s, fi, n) => { fi = fi.clone().normalize(); n = n.clone().addScaledVector(fi, -n.dot(fi)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fi, n, V().crossVectors(fi, n)).multiply(ACHSEN[s].clone().invert())); };
/** Arm auf das Ziel, Ellbogen zum Pol. Die Hälfte der Handdrehung trägt der Unterarm, sonst würgt es am Handgelenk ab. */
function arm(s, ziel, pol, hand, w) {
  const [o, u, h] = ['upperarm_', 'lowerarm_', 'hand_'].map(n => k[n + s]), vor = [o, u, h].map(b => b.quaternion.clone());
  const a = ort(o), b = ort(u), c = ort(h), l1 = a.distanceTo(b), l2 = b.distanceTo(c), r = ziel.clone().sub(a), d = Math.min(r.length(), (l1 + l2) * .995); r.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pol.clone().addScaledVector(r, -pol.dot(r)).normalize(), e = a.clone().addScaledVector(r, x).addScaledVector(p, y);
  drehe(o, Q().setFromUnitVectors(b.clone().sub(a).normalize(), e.clone().sub(a).normalize())); drehe(u, Q().setFromUnitVectors(ort(h).sub(ort(u)).normalize(), a.clone().addScaledVector(r, d).sub(ort(u)).normalize()));
  const achse = ort(h).sub(ort(u)).normalize(), q = hand.clone().multiply(dreh(h).invert()); let g = 2 * Math.atan2(V(q.x, q.y, q.z).dot(achse), q.w); g = Math.atan2(Math.sin(g), Math.cos(g));
  drehe(u, Q().setFromAxisAngle(achse, g * .55)); setzeWelt(h, hand);
  [o, u, h].forEach((n, i) => { n.quaternion.copy(vor[i].slerp(n.quaternion, w)); });
}
const stand = lage('Koerper_Schoepfen', 0), waschen = lage('Koerper_Haendewaschen', 0), nr = new Map(knochen.map((b, i) => [b.name, i]));
const offen = b => { const q = stand[nr.get(b.name.replace(/_r$/, '_l'))][0]; return b.name.endsWith('_r') ? new THREE.Quaternion(q.x, -q.y, -q.z, q.w) : q; };
const zeiten = Array.from({ length: Math.round(DAUER * TAKT) + 1 }, (_, i) => i / TAKT), spuren = knochen.map(() => []), becken = [], bericht = [];
for (const t of zeiten) {
  const basis = lage('Koerper_Schoepfen', kurve(HOCKE, t)[0]), beuge = kurve(BEUGE, t)[0]; knochen.forEach((b, i) => { b.quaternion.copy(basis[i][0]); b.position.copy(basis[i][1]); });
  for (const n of ['spine_01', 'spine_02', 'spine_03']) k[n].quaternion.slerp(waschen[nr.get(n)][0], beuge);
  const [vor, seit, voran] = kurve(NEIGUNG, t).map(g => g / 3 * Math.PI / 180); for (const n of ['spine_01', 'spine_02', 'spine_03']) drehe(k[n], Q().setFromEuler(new THREE.Euler(-vor, voran, -seit, 'YXZ')));
  // Arme hängen zuerst wie im Stand: Der Eimergriff des Schöpfclips hat hier nichts zu suchen.
  for (const s of 'lr') for (const n of ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_']) k[n + s].quaternion.copy(basis[nr.get(n + s)][0]).slerp(stand[nr.get(n + s)][0], s === 'r' ? 1 : .6);
  const [nick, gier] = kurve(KOPF, t); for (const n of ['neck_01', 'Head']) drehe(k[n], Q().setFromEuler(new THREE.Euler(-nick / 2 * Math.PI / 180, -gier / 2 * Math.PI / 180, 0, 'YXZ')));
  const greif = .1 + .24 * ARM(t) * (1 - .5 * weich(4.8, 5.4, t)); for (const b of knochen) { const m = /^(index|middle|ring|pinky|thumb)_0[123]_([lr])$/.exec(b.name); if (m) b.quaternion.copy(offen(b)).slerp(m[2] === 'r' ? stand[nr.get(b.name)][0] : offen(b), m[2] === 'r' ? greif : 0); }
  const mund = V(...MUND).applyMatrix4((k.Head.updateWorldMatrix(true, false), k.Head.matrixWorld)), fi = V(...kurve(FINGER, t)).normalize(), n = V(...kurve(FLAECHE, t)); n.addScaledVector(fi, -n.dot(fi)).normalize();
  // Am Mund liegt die Mitte der hohlen Hand 1,5 cm unter dem Lippenspalt.
  const ziel = V(...kurve(ORT, t)).lerp(mund.clone().addScaledVector(fi, -.105).addScaledVector(n, -.03).add(V(0, -.008, -.012)), AM_MUND(t));
  arm('r', ziel, V(.75, -.55, .25), handlage('r', fi, n), ARM(t));
  // Links stützt sie sich aufs Knie, über der Schürze.
  const knie = ort(k.calf_l), schenkel = ort(k.thigh_l).sub(knie).normalize(); arm('l', knie.clone().addScaledVector(schenkel, .12).add(V(-.01, .145, .0)), V(-.8, -.3, .5), handlage('l', V(.14, -.14, -.97), V(0, -.97, .15)), KNIE(t));
  knochen.forEach((b, i) => { const q = b.quaternion.clone().normalize(), l = spuren[i].at(-1); if (l && l.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); spuren[i].push(q); }); becken.push(k.pelvis.position.clone());
  const mitte = ort(k.middle_01_r); bericht.push({ schulter: ort(k.upperarm_r), kopf: ort(k.Head), t, mund: mitte.distanceTo(mund), hand: ort(k.hand_r), spitze: ort(k.middle_03_r), reicht: ort(k.hand_r).distanceTo(ziel) });
}
for (const b of bericht) if (Math.abs(b.t * 4 - Math.round(b.t * 4)) < 1e-6) console.log(b.t.toFixed(2), 'Hand zu Mund', b.mund.toFixed(2), 'Handgelenk', b.hand.toArray().map(v => v.toFixed(2)).join(' '), 'Fingerspitze', b.spitze.toArray().map(v => v.toFixed(2)).join(' '), 'verfehlt', b.reicht.toFixed(2), 'Schulter', b.schulter.toArray().map(v => v.toFixed(2)).join(' '), 'Kopf', b.kopf.toArray().map(v => v.toFixed(2)).join(' '));
let sprung = 0, wo = ''; spuren.forEach((s, i) => { for (let j = 1; j < s.length; j++) { const w = s[j].angleTo(s[j - 1]) * 57.3; if (w > sprung) { sprung = w; wo = knochen[i].name + ' bei ' + zeiten[j].toFixed(2); } } }); console.log('grösste Drehung je Bild', sprung.toFixed(1), 'Grad', wo);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(ein), wurzel = doc.getRoot(), puffer = wurzel.listBuffers()[0], knoten = new Map(wurzel.listNodes().map(n => [n.getName(), n]));
for (const a of wurzel.listAnimations()) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); }
const clip = doc.createAnimation('Koerper_Kosten'), acc = (typ, f) => doc.createAccessor().setType(typ).setArray(new Float32Array(f)).setBuffer(puffer), zeit = acc('SCALAR', zeiten);
const spur = (n, pfad, typ, werte) => { const s = doc.createAnimationSampler().setInput(zeit).setOutput(acc(typ, werte)).setInterpolation('LINEAR'); clip.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(knoten.get(n)).setTargetPath(pfad).setSampler(s)); };
knochen.forEach((b, i) => { if (knoten.has(b.name)) spur(b.name, 'rotation', 'VEC4', spuren[i].flatMap(q => q.toArray())); }); spur('pelvis', 'translation', 'VEC3', becken.flatMap(p => p.toArray()));
await io.write(aus, doc); console.log(aus, zeiten.length, 'Bilder,', DAUER, 's');
