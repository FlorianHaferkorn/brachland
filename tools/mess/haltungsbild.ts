/** D1844 · Haltung des Wirts am Tresen aus haltung-wirt.jpg: Kamera, Becken, Rumpf, Kopf, Arme und Finger so lösen, dass die Messpunkte aus
 * koerperbild.json (`wirt.haltung`) aufliegen und Unterarm, Hand und Kuppen auf der Platte liegen. Kleinste Quadrate mit Vorgaben für natürliche Gelenkwinkel.
 * Das Kopfmaß stammt jetzt aus diesem Bild. `kopf` ist der verbleibende Maßstabsfehler gegenüber den Zielpunkten.
 * node --import tsx tools/mess/haltungsbild.ts <modell.glb> <ziel.json> [plattenhöhe] [frühere-lösung.json] [kopf|bild] [--aufnahme]
 * Schreibt Drehungen gegen die Bindung (Werte für `handanlage.vorbild` in content/lebendig.json) und daneben ein Bild: links der Umriss über dem Zielbild, rechts das Modell. */
import * as T from 'three'; import { readFileSync, writeFileSync } from 'node:fs';
import { MeshBVH } from 'three-mesh-bvh';
import { liesClips } from '../../src/spieler/lebendigclips.js';
import { baueAufnahme, tresenform } from '../../src/spieler/bewohneraufnahme.js';
import { leseBindung } from '../../src/spieler/koerpermass.js';
import { ladeStand } from './standmasse.js';
import { VORLAGEN } from './koerperbild.js';
import { TRESENBLICK } from '../../src/world/stubenbild.js';
const ZB = structuredClone(VORLAGEN.wirt!.haltung!);
// D1844: Zielbild auf die hintere Brettkante der unveränderten Kamera beziehen.
const VERSATZ = 14;
for (const q of [...Object.values(ZB.gelenke), ...Object.values(ZB.gesicht)]) (q as [number, number])[1] -= VERSATZ;
ZB.scheitel -= VERSATZ;
ZB.platte = { hinten: 841 - VERSATZ, vorn: ZB.platte.vorn - VERSATZ };
const [auge, cy, cz] = TRESENBLICK.auge, nick = Math.atan2(TRESENBLICK.mitte-cy, cz);
const optik = { cx: -auge, cy, cz, nick, gier: 0, f: 1024 * cz / Math.cos(nick) / TRESENBLICK.hoch };
/** Wie stark ein Bildpunkt zählt: Hände am sichersten abzulesen, Ellbogen und Daumen liegen unter Stoff und Hand. */
const GEWICHT = (n: string) => /^upperarm/.test(n) ? 1.65 : n === 'lowerarm_r' ? .6 : /_04_leaf_r/.test(n) ? 1.5 : /^(hand)/.test(n) ? 1 : /^lowerarm/.test(n) ? .7 : /thumb/.test(n) ? .5 : /_02_r/.test(n) ? 1.3 : .8;
const Y0 = Number(process.argv[4] ?? .94), KANTE = .555 - .245; const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const { scene, clips } = await ladeStand('dorf-wirt', true, false, process.argv[2]); const netze: T.SkinnedMesh[] = []; scene.traverse(o => { const m = o as T.SkinnedMesh; if (m.isSkinnedMesh && !/Schatten/.test(m.name)) netze.push(m); });
const b = leseBindung(netze[0].skeleton) as Map<string, { ort: T.Vector3; dreh: T.Quaternion; eltern: string | null }>, ort = (n: string) => b.get(n)!.ort; const helfer = new Set<string>();
type Ecke = { p: T.Vector3; g: [string, number][] };
const ecken = (m: T.SkinnedMesh, nur: (p: T.Vector3, n: string) => boolean, schritt = 1) => { const a: Ecke[] = [], g = m.geometry; for (let i = 0; i < g.attributes.position.count; i += schritt) { const p = V().fromBufferAttribute(g.attributes.position as T.BufferAttribute, i).applyMatrix4(m.bindMatrix), w: [string, number][] = []; for (let k = 0; k < 4; k++) { const x = g.attributes.skinWeight.getComponent(i, k); if (x > .01) { let q = m.skeleton.bones[g.attributes.skinIndex.getComponent(i, k)] as T.Object3D; const roh = q.name; while (!b.has(q.name)) q = q.parent!; if (q.name !== roh) helfer.add(roh + '>' + q.name); w.push([q.name, x]); } } w.sort((a, c) => c[1] - a[1]); if (w.length && nur(p, w[0][0])) a.push({ p, g: w }); } return a; };
const kopf = netze.find(n => /^Kopf/.test(n.name))!, haar = netze.find(n => /Haar/.test(n.name))!, kleid = netze.find(n => /Kleid/.test(n.name))!;
const gesicht = ecken(kopf, (_, n) => n === 'Head'), best = (l: Ecke[], f: (p: T.Vector3) => number) => l.reduce((a, c) => f(c.p) > f(a.p) ? c : a);
const nase = best(gesicht, p => Math.abs(p.x) < .02 ? -p.z : -9), kinn = best(gesicht, p => Math.abs(p.x) < .008 && p.z < nase.p.z + .055 ? -p.y : -9), ohrR = best(gesicht, p => p.x), ohrL = best(gesicht, p => -p.x), mund = best(gesicht, p => Math.abs(p.x) < .01 && Math.abs(p.y - (kinn.p.y + .36 * (nase.p.y - kinn.p.y) + .018)) < .006 ? -p.z : -9);
const schopf = [...ecken(haar, () => true, 40), ...ecken(kopf, (_, n) => n === 'Head', 12)];
const vorn = ecken(kleid, (p, n) => /spine|pelvis/.test(n) && Math.abs(p.x) < .02), mitte = [1.27, 1.12, 1.02].map(y => best(vorn, p => Math.abs(p.y - y) < .012 ? -p.z : -9));
/** Vorderseite des Rumpfs rund um die Plattenhöhe: Sie lehnt höchstens an der Kante. */
const bauch = ecken(kleid, (q, n) => /spine|pelvis|clavicle/.test(n) && q.y > .84 && q.y < 1.1 && q.z < -.04, 9);
console.log('Becken Ruhe', ort('pelvis').toArray(), ort('thigh_r').toArray(), ort('calf_r').toArray(), ort('foot_r').toArray()); console.log('nase', nase.p.toArray().map(x => x.toFixed(3)), 'kinn', kinn.p.toArray().map(x => x.toFixed(3)), 'mund', mund.p.toArray().map(x => x.toFixed(3)), 'ohr', ohrR.p.toArray().map(x => x.toFixed(3)), 'Mitte', mitte.map(e => e.p.toArray().map(x => x.toFixed(2)).join()));
const FI = ['index', 'middle', 'ring', 'pinky'], FP = ['r', 'l'].flatMap(x => FI.flatMap(f => ['m', 'q', 's'].map(k => `${k}_${f}_${x}`))).concat(['r', 'l'].flatMap(x => ['da', 'db', 'dq'].map(k => `${k}_${x}`)));
const N: string[] = ['bx', 'by', 'bz', 'b1', 'b2', 'b3', 's1', 's2', 's3', 'k1', 'k2', 'k3', 'cr1', 'cr2', 'cl1', 'cl2', 'or1', 'or2', 'ur1', 'ur2', 'ol1', 'ol2', 'ul1', 'ul2', 'hr1', 'hr2', 'hr3', 'hl1', 'hl2', 'hl3', 'f', 'cx', 'cy', 'cz', 'gier', 'nick', 'kopf', ...FP]; type P = Record<string, number>;
const E = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ')), eltern = [...b.keys()];
/** Richtung aus zwei Winkeln: Vorneigung gegen das Lot und Abspreizung nach außen. */
const richt = (vor: number, aus: number, s: number) => V(s * Math.sin(aus), -Math.cos(aus) * Math.cos(vor), -Math.cos(aus) * Math.sin(vor));
const weg = (a: string, e: string) => ort(e).clone().sub(ort(a));
const hin = (a: T.Vector3, c: T.Vector3) => new T.Quaternion().setFromUnitVectors(a.clone().normalize(), c.clone().normalize());
// Handknöchel liegen rund 11 mm über dem Gelenk, auf dem Handrücken.
const ruecken = (x: 'r' | 'l') => { const f = weg('hand_' + x, 'middle_01_' + x), q = weg('pinky_01_' + x, 'index_01_' + x); return f.clone().cross(q).multiplyScalar(x === 'r' ? 1 : -1).normalize(); };
function stelle(p: P) {
  const d: Record<string, T.Quaternion> = {}, o: Record<string, T.Vector3> = {};
  d.pelvis = E(p.b1, p.b2, p.b3); const s = (k: number) => E(p.s1 * k, p.s2 * k, p.s3 * k);
  d.spine_01 = d.pelvis.clone().multiply(s(1 / 3)); d.spine_02 = d.spine_01.clone().multiply(s(1 / 3)); d.spine_03 = d.spine_02.clone().multiply(s(1 / 3));
  const k = (a: number) => E(p.k1 * a, p.k2 * a, p.k3 * a); d.neck_01 = d.spine_03.clone().multiply(k(.45)); d.Head = d.neck_01.clone().multiply(k(.55));
  d.clavicle_r = d.spine_03.clone().multiply(E(0, p.cr1, p.cr2)); d.clavicle_l = d.spine_03.clone().multiply(E(0, -p.cl1, -p.cl2));
  for (const [x, a] of [['r', 1], ['l', -1]] as const) {
    const ob = richt(p[`o${x}1`], p[`o${x}2`], a), un = richt(p[`u${x}1`], p[`u${x}2`], a), vo = weg('upperarm_' + x, 'lowerarm_' + x), vu = weg('lowerarm_' + x, 'hand_' + x);
    d['upperarm_' + x] = hin(vo, ob); d['lowerarm_' + x] = hin(vu.clone().applyQuaternion(d['upperarm_' + x]), un).multiply(d['upperarm_' + x]);
    d['hand_' + x] = E(p[`h${x}1`], p[`h${x}2`], p[`h${x}3`]);
    { const h = ruecken(x), t = (i: number) => i > 3 ? `thumb_04_leaf_${x}` : `thumb_0${i}_${x}`, a = h.clone().cross(weg(t(1), t(2))).normalize(), q = new T.Quaternion().setFromAxisAngle(h, p['da_' + x]).multiply(new T.Quaternion().setFromAxisAngle(a, p['db_' + x])); d[t(1)] = d['hand_' + x].clone().multiply(q); const e = h.clone().addScaledVector(weg(t(2), t(3)).normalize(), -h.dot(weg(t(2), t(3)).normalize())).normalize(); d[t(2)] = d[t(1)].clone().multiply(new T.Quaternion().setFromAxisAngle(e, p['dq_' + x] * .5)); d[t(3)] = d[t(2)].clone().multiply(new T.Quaternion().setFromAxisAngle(e, p['dq_' + x] * .5)); }
    const h = ruecken(x); for (const f of FI) { const n = (i: number) => i > 3 ? `${f}_04_leaf_${x}` : `${f}_0${i}_${x}`; let vor = d['hand_' + x].clone().multiply(new T.Quaternion().setFromAxisAngle(h, p[`s_${f}_${x}`])); for (const [i, w] of [[1, p[`m_${f}_${x}`]], [2, p[`q_${f}_${x}`]], [3, .6 * p[`q_${f}_${x}`]]] as const) { const a = h.clone().cross(weg(n(i), n(i + 1))).normalize(); vor = vor.clone().multiply(new T.Quaternion().setFromAxisAngle(a, w)); d[n(i)] = vor; } }
  }
  for (const n of eltern) { const l = b.get(n)!; if (!l.eltern) { o[n] = l.ort.clone(); d[n] ??= new T.Quaternion(); continue; } d[n] ??= d[l.eltern]; o[n] = n === 'pelvis' ? V(p.bx, p.by, p.bz) : o[l.eltern].clone().add(weg(l.eltern, n).applyQuaternion(d[l.eltern])); }
  return { d, o };
}
type Lage = ReturnType<typeof stelle>;
const punkt = (e: Ecke, l: Lage) => { const a = V(); let s = 0; for (const [n, w] of e.g) { a.addScaledVector(e.p.clone().sub(ort(n)).applyQuaternion(l.d[n]).add(l.o[n]), w); s += w; } return a.divideScalar(s); };
/** Bild: links ist x > 0 der Figur. Kamera vor der Figur bei z = −cz, blickt nach +z. */
const bild = (q: T.Vector3, p: P): [number, number] => { const v = V(-(q.x - p.cx), q.y - p.cy, q.z + p.cz).applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(p.nick, p.gier, 0, 'XYZ'))); return [768 + p.f * v.x / v.z, 512 - p.f * v.y / v.z]; };
{ const h = ruecken('r'); const dm = weg('index_01_r', 'thumb_02_r'); if (h.dot(dm) > 0) console.log('Handrücken falsch herum', h.toArray()); }
const knoechel = (l: Lage, x: 'r' | 'l', f: string) => l.o[`${f}_01_${x}`].clone().add(ruecken(x).multiplyScalar(.012).applyQuaternion(l.d['hand_' + x]));
const ZIEL: [string, number, number, number, (l: Lage) => T.Vector3][] = [
  ['nase', ...ZB.gesicht.nase, 1, l => punkt(nase, l)], ['kinn', ...ZB.gesicht.kinn, 1, l => punkt(kinn, l)], ['mund', ...ZB.gesicht.mund, .8, l => punkt(mund, l)], ['ohr r', ...ZB.gesicht.ohr_r, .5, l => punkt(ohrR, l)], ['ohr l', ...ZB.gesicht.ohr_l, .4, l => punkt(ohrL, l)],
  ...Object.entries(ZB.gelenke).map(([n, [u, w]]) => [n, u, w, GEWICHT(n), /_01_/.test(n) ? (l: Lage) => knoechel(l, n.slice(-1) as 'r' | 'l', n.split('_')[0]!) : (l: Lage) => l.o[n]!] as [string, number, number, number, (l: Lage) => T.Vector3]),
];
// D1844: Becken und Drehungen der zweiten Bildlösung. YXZ aus den
// Bindungsdifferenzen, Armrichtungen aus den gedrehten Strecken zum Folgegelenk.
const vorgabe: P = { bx: -.014, by: .7194, bz: -.0053, b1: -.19972, b2: .72958, b3: -.05864, s1: .18592, s2: .20203, s3: .04278,
  k1: .01935, k2: -.53916, k3: -.12966, cr1: .14089, cr2: .04978, cl1: .14979, cl2: .01875,
  or1: .32284, or2: .03097, ur1: 1.54204, ur2: -.78417, ol1: .55789, ol2: .44071, ul1: 1.36811, ul2: .23365,
  hr1: -.10034, hr2: 2.48185, hr3: .01703, hl1: .50975, hl2: -1.20836, hl3: .05786, ...optik, kopf: 1 };
for (const n of FP) vorgabe[n] = n[0] === 's' || n[0] === 'd' ? 0 : n[0] === 'm' ? .35 : .95;
Object.assign(vorgabe, { da_r: -.45, dq_r: -.32, db_r: -.1 });
// Harte Grenzen laut Leitung in Grad. Die Weiten des Rumpfs gewichten
// die Abweichung von der alten Lösung in rad, ohne die Schulter zu erzwingen.
const grenzen: P = { cr1: Math.PI/18, cl1: Math.PI/18, cr2: Math.PI/36, cl2: Math.PI/36 };
function begrenze(p: P) {
  for (const [k, g] of Object.entries(grenzen)) p[k] = T.MathUtils.clamp(p[k], -g, g);
  return p;
}
const weite: P = { bx: .06, by: .004, bz: .023, b1: .012, b2: .025, b3: .018, s1: .014, s2: .025, s3: .018, k1: .12, k2: .35, k3: .24, cr1: .05, cr2: .04, cl1: .05, cl2: .04, kopf: .004 };
for (const n of FP) weite[n] = n[0] === 's' ? .12 : n[0] === 'd' ? .4 : n[0] === 'q' ? .09 : .25;
const GEW = Number(process.env.GEW ?? 12), AUF_R = Number(process.env.AUFR ?? .052), AUF_H = .05, TUCH = .06;
function reste(p: P): [string, number][] {
  const l = stelle(p), a: [string, number][] = []; for (let [n, x, y, w, f] of ZIEL) { if (/^(nase|mund|ohr)/.test(n)) { x = ZB.gesicht.kinn[0] + p.kopf! * (x - ZB.gesicht.kinn[0]); y = ZB.gesicht.kinn[1] + p.kopf! * (y - ZB.gesicht.kinn[1]); w *= 1.6; } const q = bild(f(l), p); a.push([n + ' x', w * (q[0] - x)], [n + ' y', w * (q[1] - y)]); }
  // Die Knöchel sind an der Oberfläche abgelesen. Auch die Gelenke selbst müssen
  // hinter der Hand liegen, mit höchstens zwei Fingerbreiten Abstand (ca. 36 px).
  for (const f of FI) {
    const n = f + '_01_r', [x, y] = ZB.gelenke[n]!, [u, v] = bild(l.o[n], p);
    a.push([n + ' Gelenk', 4 * Math.max(0, Math.hypot(u-x,v-y) - 36)]);
  }
  // Bildbreite des aufliegenden Ärmels mitführen. Die Gelenkachse liegt
  // eine halbe Stoffbreite innerhalb der abgelesenen Außenkante.
  const [ell] = bild(l.o.lowerarm_r, p);
  a.push(['Bogen am Ellbogen', 1.25 * (ell - (108 + 247) / 2)]);
  for (const f of FI) {
    const n = f + '_02_l', [x, y] = ZB.gelenke[n]!, [u, v] = bild(l.o[n], p);
    a.push([n + ' Gelenk', 4 * Math.max(0, Math.hypot(u-x,v-y) - 17)]);
  }
  // Die Richtung des Gesichts zählt für sich: Nase und Mund gegen das Kinn, Ohr gegen Ohr. Sonst gleicht der Kopf eine zu weite Neigung des Rumpfs nicht aus.
  for (const [n, A, C, e, f, w] of [['Nase zum Kinn', ZB.gesicht.nase, ZB.gesicht.kinn, nase, kinn, 3], ['Mund zum Kinn', ZB.gesicht.mund, ZB.gesicht.kinn, mund, kinn, 2], ['Ohr zu Ohr', ZB.gesicht.ohr_l, ZB.gesicht.ohr_r, ohrL, ohrR, 1.5]] as const) { const u = bild(punkt(e, l), p), v = bild(punkt(f, l), p); for (const i of [0, 1] as const) a.push([n + ' xy'[i + 1], w * (u[i] - v[i] - p.kopf! * (A[i] - C[i]))]); }
  const s = schopf.map(e => bild(punkt(e, l), p)); a.push(['scheitel', 2 * (Math.min(...s.map(q => q[1])) - ZB.gesicht.kinn[1] - p.kopf! * (ZB.scheitel - ZB.gesicht.kinn[1]))], ['kopf links', .8 * (Math.min(...s.map(q => q[0])) - ZB.gesicht.kinn[0] - p.kopf! * (ZB.links - ZB.gesicht.kinn[0]))]);
  // Der Maßstabsparameter allein sichert den Umriss nicht. Die Größe von
  // Scheitel bis Kinn und über die Ohren direkt in der Zielkamera verlangen.
  const hoehe = bild(punkt(kinn, l), p)[1] - Math.min(...s.map(q => q[1]));
  const breite = bild(punkt(ohrL, l), p)[0] - bild(punkt(ohrR, l), p)[0];
  const [nx,ny] = bild(punkt(nase,l),p), [rx,ry] = bild(punkt(ohrR,l),p), [lx,ly] = bild(punkt(ohrL,l),p);
  a.push(['Nase quer', 6 * (nx - (rx+lx)/2 - 36)], ['Nase unter Ohrlinie', 6 * (ny - (ry+ly)/2 - 6)]);
  a.push(['Kopfhöhe', 2 * (hoehe - (ZB.gesicht.kinn[1] - ZB.scheitel))],
    ['Ohrenbreite', 2 * (breite - ZB.ohrbreite)]);
  for (const [i, e] of mitte.entries()) { const q = bild(punkt(e, l), p); a.push(['Mitte ' + i, .5 * (q[0] - (515 + (q[1] - 517) * .30))]); }
  a.push(['Kante hinten', 3 * (bild(V(-.1, Y0, -KANTE), p)[1] - ZB.platte.hinten)], ['Kante vorn', .06 * (bild(V(-.1, Y0, -KANTE - .49), p)[1] - ZB.platte.vorn)]);
  // Auflage in Metern, 1 mm wie 1 Bildpunkt: Ellbogen und Handgelenk rechts auf der Platte, links auf dem Tuch.
  const mm = (n: string, x: number, w = 1) => a.push([n, 1000 * w * x]); mm('Ellbogen auf', l.o.lowerarm_r.y - Y0 - AUF_R, GEW); mm('Handgelenk auf', l.o.hand_r.y - Y0 - AUF_H, 3); mm('Ellbogen vor der Kante', Math.max(0, l.o.lowerarm_r.z + KANTE + .03), 3); mm('Hand l', l.o.hand_l.y - Y0 - TUCH - .05, .5); mm('Hand l tief', Math.max(0, l.o.middle_01_l.z + KANTE + .05));
  for (const [n, d] of [['thumb_02_r', .017], ['thumb_03_r', .016], ['thumb_04_leaf_r', .015]] as const) mm('Daumen ' + n, Math.min(0, l.o[n].y - Y0 - d), 2); for (const [n, d] of [['thumb_03_l', .05], ['thumb_04_leaf_l', .032]] as const) mm('Daumen ' + n, Math.min(0, l.o[n].y - Y0 - d), 2); a.push(['Kante waagrecht', bild(V(.5, Y0, -KANTE), p)[1] - bild(V(-.7, Y0, -KANTE), p)[1]]);
  // Die Kamera blickt fast waagrecht über die Platte: Ein flacher und ein gebeugter Finger liegen im Bild fast gleich. Die Beugung kommt deshalb aus der Vorgabe (Mittelgelenk um 55°, wie sichtbar).
  // Der rechte Daumen ist im Bild verdeckt. Seine Kuppe muss hinter der projizierten
  // Zeigefingerkante liegen, ohne in Finger oder Platte einzudringen.
  for (const n of ['thumb_03_r', 'thumb_04_leaf_r']) {
    const [u, v] = bild(l.o[n], p), [x, y] = bild(l.o.index_01_r, p), [z, w] = bild(l.o.index_02_r, p);
    const rand = T.MathUtils.lerp(x, z, T.MathUtils.clamp((v - y) / (w - y), 0, 1));
    a.push(['Daumen verdeckt', 3 * Math.max(0, u - rand + 12)],
      ['Daumen hinter Hand', 2 * Math.max(0, v - w + 6)]);
    mm('Daumen in der Tiefe', Math.min(0, l.o[n].z - l.o.index_02_r.z - .016), 2);
  }
  // Gliedstärke Abstand auch zur Seite prüfen.
  for (const x of ['r', 'l']) for (const d of [`thumb_03_${x}`, `thumb_04_leaf_${x}`]) for (const f of ['index', 'middle']) for (const [i, k] of [[1, '02'], [2, '03']] as const) { const g = new T.Line3(l.o[`${f}_0${i}_${x}`], l.o[`${f}_${k}_${x}`]), q = g.closestPointToPoint(l.o[d], true, V()); mm('Daumen frei', Math.min(0, q.distanceTo(l.o[d]) - .024), 3); }
  for (const f of FI) { mm('Kuppe auf ' + f, l.o[`${f}_04_leaf_r`].y - Y0 - .014, 5); mm('PIP über ' + f, Math.min(0, l.o[`${f}_02_r`].y - Y0 - .015), 2); mm('MCP', Math.min(0, l.o[`${f}_01_r`].y - Y0 - (f === 'pinky' ? .036 : .05)), 1.5); const k = l.o[`${f}_04_leaf_l`]; mm('Kuppe Tuch ' + f, k.y - Y0 - .044, 5); for (const i of [1, 2]) mm('Strecken', 300 / 1000 * Math.min(0, p[`${i === 1 ? 'm' : 'q'}_${f}_r`])); for (const i of [1, 2]) mm('Strecken', .3 * Math.min(0, p[`${i === 1 ? 'm' : 'q'}_${f}_l`] + (i === 1 ? .2 : 0))); }
  for (const e of bauch) { const q = punkt(e, l); mm('Bauch', Math.max(0, Math.min(-q.z - KANTE + .004, q.y - (Y0 - .06), Y0 + .002 - q.y)), 2); }
  // Becken und Rumpf dürfen den Schulterhub nicht durch gegenläufiges Kippen
  // ersetzen. Jeweils eine Weite um die bisherige Bildlösung zulassen.
  for (const n of ['b3', 's3']) a.push([n, 900 * Math.max(0, Math.abs(p[n] - vorgabe[n]) - weite[n]!)]);
  for (const n of N) if (weite[n]) a.push(['~' + n, 6 * (p[n] - vorgabe[n]) / weite[n]!]);
  return a;
}
// Mit einer früheren Lösung als fünftem Wert startet die Suche dort; mit `kopf` als sechstem bleiben Kamera, Rumpf, Arme und Hände stehen und nur der Kopf wird gelöst.
const alt = process.argv[5] ? (JSON.parse(readFileSync(process.argv[5], 'utf8')) as { p: P }).p : undefined, FREI = process.argv[6] === 'kopf' ? ['k1', 'k2', 'k3'] : N.filter(n => !(n in optik));
let p = begrenze({ ...vorgabe, ...alt, ...optik }), lam = 1; const kost = (r: [string, number][]) => r.reduce((s, [n, x]) => { const h = n.startsWith('~') ? 1e9 : 80; const a = Math.abs(x); return s + (a < h ? x * x : h * (2 * a - h)); }, 0);
const robust = (x: number, n: string) => n.startsWith('~') || Math.abs(x) < 80 ? 1 : Math.sqrt(80 / Math.abs(x));
let r = reste(p), k = kost(r);
for (let it = 0; process.argv[6] !== 'bild' && it < 220; it++) {
  const J = FREI.map(n => { const h = ['f'].includes(n) ? 1 : 1e-4, q = reste({ ...p, [n]: p[n] + h }); return q.map(([m, x], i) => robust(r[i][1], m) * (x - r[i][1]) / h); }), e = r.map(([m, x]) => robust(x, m) * x), n = FREI.length;
  const A = J.map(a => J.map(c => a.reduce((s, x, i) => s + x * c[i], 0))), g = J.map(a => a.reduce((s, x, i) => s + x * e[i], 0)); let besser = false;
  for (let v = 0; v < 8 && !besser; v++) { const M = A.map((z, i) => [...z.map((x, j) => i === j ? x * (1 + lam) + 1e-9 : x), -g[i]]); for (let i = 0; i < n; i++) { let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[m][i])) m = j; [M[i], M[m]] = [M[m], M[i]]; for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let c = i; c <= n; c++) M[j][c] -= f * M[i][c]; } } const x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) x[i] = (M[i][n] - x.reduce((s, q, j) => s + (j > i ? M[i][j] * q : 0), 0)) / M[i][i];
    const q = { ...p } as P; FREI.forEach((m, i) => { q[m] += x[i]; }); const rq = reste(begrenze(q)), kq = kost(rq); if (kq < k) { besser = true; const d = k - kq; p = q; r = rq; k = kq; lam = Math.max(1e-6, lam / 4); if (d < 1e-4) it = 999; } else lam *= 5; }
  if (!besser) break;
}
const l = stelle(p), gr = 180 / Math.PI; console.log('Kosten', k.toFixed(1)); console.log(JSON.stringify(Object.fromEntries(N.map(n => [n, +(/^(kopf|f|c[xyz]|b[xyz])$/.test(n) ? p[n] : p[n] * gr).toFixed(1)]))));
console.log(r.filter(([n, x]) => !n.startsWith('~') && Math.abs(x) > 1).map(([n, x]) => `${n} ${x.toFixed(0)}`).join(', ')); for (const n of ['pelvis', 'neck_01', 'Head', 'upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l']) console.log(n, l.o[n].toArray().map(x => x.toFixed(3)).join(' '));
for (const [n, x, y, , f] of ZIEL) {
  const [u, v] = bild(f(l), p);
  console.log(n, 'Bild', u.toFixed(1), v.toFixed(1), 'Abstand', Math.hypot(u-x,v-y).toFixed(1), 'mm', f(l).toArray().map(a => Math.round(a*1000)).join(' '));
}
console.log('Kante hinten', bild(V(0,Y0,-KANTE),p)[1], 'vorn', bild(V(0,Y0,-KANTE-.49),p)[1]);
console.log('Kopfhöhe in Bildpunkten', bild(punkt(kinn, l), p)[1] - Math.min(...schopf.map(e => bild(punkt(e,l),p)[1])),
  'Breite über Ohren', bild(punkt(ohrL,l),p)[0] - bild(punkt(ohrR,l),p)[0]);
console.log('Kopfmaß', p.kopf, 'Kamera', -p.cx, p.cy, p.cz, 'Mitte', p.cy + p.cz * Math.tan(p.nick), 'Höhe', 1024 * p.cz / Math.cos(p.nick) / p.f);
writeFileSync(process.argv[3], JSON.stringify({ p, d: Object.fromEntries(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_r', 'clavicle_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l', ...['r', 'l'].flatMap(x => [...FI, 'thumb'].flatMap(f => [1, 2, 3].map(i => `${f}_0${i}_${x}`)))].map(n => [n, l.d[n].toArray()])), becken: l.o.pelvis.toArray() }));

// Links Zielbild mit Umriss, rechts das Netz in derselben Kamera. Einfache Flächenschattierung
// und Farbkarten zur Formkontrolle, keine Spielaufnahme und keine Lichtmessung.
{
  const sharp = (await import('sharp')).default, B = 1536, H = 1024, tiefe = new Float32Array(B * H).fill(1e9), farbe = new Uint8Array(3 * B * H).fill(40), teil = new Uint8Array(B * H);
  // UV der gepackten Netze, Bilddaten aus dem GLB. Die Standprobe lädt sonst nur leere Texturen.
  const glb = readFileSync(process.argv[2]);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as {
    images: { name: string; bufferView: number }[]; bufferViews: { byteOffset?: number; byteLength: number }[];
  };
  async function karte(name: string) {
    const bild = json.images.find(i => i.name === name);
    if (!bild) return;
    const v = json.bufferViews[bild.bufferView], start = 28 + glb.readUInt32LE(12) + (v.byteOffset ?? 0);
    return sharp(glb.subarray(start, start + v.byteLength)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  }
  const haut = await karte('Kopf Farbe'), stoff = await karte('Schneider Farbe');
  type Muster = (u: number, v: number) => number[];
  const muster = (g: T.BufferGeometry, e: number[], karte: typeof haut, art: string): Muster => {
    const uv = g.attributes.uv, a = e.map(i => uv.getX(i)), b = e.map(i => uv.getY(i));
    const wert = (x: number[], u: number, v: number) => x[0] + (x[1] - x[0]) * u + (x[2] - x[0]) * v;
    return (u, v) => {
      if (!karte) {
        const ab = Math.abs(wert(b, u, v) - .23);
        return ab < .010 || Math.abs(ab - .036) < .007 ? [88, 104, 127] : [190, 174, 151];
      }
      const { width, height } = karte.info;
      const i = 3 * (T.MathUtils.clamp(Math.floor(wert(b, u, v) * height), 0, height - 1) * width +
        T.MathUtils.clamp(Math.floor(wert(a, u, v) * width), 0, width - 1));
      const mal = art.startsWith('hemd-') ? [.49, .53, .59] : [1, 1, 1];
      return mal.map((m, j) => m * karte.data[i + j]);
    };
  };
  const dreieck = (A: T.Vector3[], c: number[], t: number, probe?: Muster, licht?: number[]) => { const n = A[1].clone().sub(A[0]).cross(A[2].clone().sub(A[0])).normalize(), hell = .25 + .75 * Math.abs(n.dot(V(.45, .5, -.74))); const q = A.map(a => [...bild(a, p), a.z + p.cz]); const f = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (Math.abs(f) < 1e-6 || q.some(x => x[2] < .1)) return;
    for (let y = Math.max(0, Math.ceil(Math.min(...q.map(x => x[1])))); y <= Math.min(H - 1, Math.max(...q.map(x => x[1]))); y++) for (let x = Math.max(0, Math.ceil(Math.min(...q.map(x => x[0])))); x <= Math.min(B - 1, Math.max(...q.map(x => x[0]))); x++) { const u = ((x - q[0][0]) * (q[2][1] - q[0][1]) - (y - q[0][1]) * (q[2][0] - q[0][0])) / f, w = ((q[1][0] - q[0][0]) * (y - q[0][1]) - (q[1][1] - q[0][1]) * (x - q[0][0])) / f; if (u < 0 || w < 0 || u + w > 1) continue; const z = q[0][2] + u * (q[1][2] - q[0][2]) + w * (q[2][2] - q[0][2]), i = y * B + x; if (z < tiefe[i]) { tiefe[i] = z; teil[i] = t; (probe?.(u, w) ?? c).forEach((v, k) => { farbe[3 * i + k] = Math.min(255, v * (licht ? licht[0]*(1-u-w)+licht[1]*u+licht[2]*w : hell)); }); } } };
  for (const [n, q] of Object.entries(l.d)) { const e = b.get(n)!.eltern; if (!e || !/^(pelvis|spine|neck|Head|clavicle|upperarm|lowerarm|hand|(index|middle|ring|pinky|thumb)_0[123])/.test(n)) continue; scene.getObjectByName(n)!.quaternion.copy(l.d[e].clone().multiply(b.get(e)!.dreh).invert().multiply(q).multiply(b.get(n)!.dreh)); }
  { const k = scene.getObjectByName('pelvis')!, w = k.parent!; scene.updateMatrixWorld(true); k.position.copy(w.worldToLocal(l.o.pelvis.clone())); scene.updateMatrixWorld(true); }
  // Für die Prüfung der gepackten Form dieselbe Einblendung und dieselbe
  // Atemphase wie beim Backen benutzen. Eine freie Lösung bleibt separat prüfbar.
  if (process.argv.includes('--aufnahme')) {
    const daten = liesClips(Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin')).buffer);
    const aufnahme = baueAufnahme(daten,scene,clips,'dorf-wirt',true,Y0)!;
    const mixer = new T.AnimationMixer(scene);
    mixer.clipAction(clips.find(c => c.name === 'Idle_Ruhig')!).play();
    mixer.update(1/30); aufnahme.schritt(1/30,true,V()); scene.updateMatrixWorld(true);
  }
  const zug = tresenform(scene), g = kleid.geometry, index = g.index!.array;
  const punkte = () => Array.from({length: g.attributes.position.count}, (_,i) => kleid.getVertexPosition(i,V()).applyMatrix4(kleid.matrixWorld));
  const grund = punkte();
  zug?.(1);
  const neu = punkte(), x = V(), y = V();
  const flaeche = (P: T.Vector3[], i: number) => x.subVectors(P[index[i+1]], P[index[i]]).cross(y.subVectors(P[index[i+2]], P[index[i]])).length();
  let max = 0, gross = 0, drueber = 0;
  for (let i=0; i<index.length; i+=3) {
    const a = flaeche(grund,i), b = flaeche(neu,i);
    if (!a) continue;
    max = Math.max(max,b/a);
    if (b/a>1.08) { if(drueber<8) console.log('Mehrfläche',i/3, a*500000,b/a); drueber++; gross = Math.max(gross, a*500000); }
  }
  console.log('Flächenverhältnis', max, 'über 8 %',drueber,'größte betroffene Fläche mm²',gross);
  // Am gepackten Netz prüfen. Flächenzuwachs gegenüber der gebeugten
  // Bindung und Zug gegenüber dem ebenen Zuschnitt sind verschiedene Maße.
  const bahnliste = Object.entries(kleid.userData.bahnen as Record<string, [number, number]>);
  function schicht(art: string, muster: RegExp) {
    const I: number[] = [], zug: number[] = [];
    const uv = g.attributes.uv1;
    for (const [name,[ab,l]] of bahnliste) {
      if (!muster.test(name)) continue;
      const mass = art === 'Weste' ? 1 : name.includes('aermel') ? .28 : .38;
      for (let i=ab; i<ab+l; i+=3) for (let k=0; k<3; k++) {
        const a=index[i+k], b=index[i+(k+1)%3];
        I.push(a);
        const ruhe = Math.hypot(uv.getX(a)-uv.getX(b), uv.getY(a)-uv.getY(b))/mass;
        if (ruhe>0) zug.push(100*(neu[a].distanceTo(neu[b])/ruhe-1));
      }
    }
    zug.sort((a,b)=>a-b);
    console.log(art,'Schnittkanten Median/Max %',zug[Math.floor(zug.length/2)],zug.at(-1));
    const netz = new T.BufferGeometry().setFromPoints(neu);
    netz.setIndex(I);
    return new MeshBVH(netz);
  }
  const leinen = schicht('Hemd', /^hemd-(aermel|manschette|vorderteil|passe|ruecken)/);
  const loden = schicht('Weste', /^weste-(vorderteil|ruecken|seite)/);
  const schnitte: T.Line3[] = [], linie = new T.Line3();
  leinen.bvhcast(loden, new T.Matrix4(), {
    intersectsTriangles(a,b) { if (a.intersectsTriangle(b,linie)) schnitte.push(linie.clone()); return false; }
  });
  console.log('Schneidende Dreieckspaare Hemd/Weste ohne Besatz',schnitte.length);
  // Außenkante bei festem Bildmaß, auf der Höhe der Vorlage messen.
  for (const [y,ziel] of [[480,176],[620,140],[480,680],[580,710],[670,755]]) {
    const werte: number[] = [];
    const q = neu.map(v=>bild(v,p));
    for (let i=0; i<index.length; i+=3) for (let j=0;j<3;j++) {
      const [u,v] = q[index[i+j]], [a,b] = q[index[i+(j+1)%3]], h = y-VERSATZ;
      if ((v>h)!==(b>h)) werte.push(u+(a-u)*(h-v)/(b-v));
    }
    const ist = (ziel<400 ? Math.min : Math.max)(...werte);
    console.log('Außenkante', y, ziel, ist.toFixed(1), 'Abweichung', (ist-ziel).toFixed(1));
  }
  const [bund,laenge] = kleid.userData.bahnen['hemd-manschette-m'];
  const hoehen = Array.from(index.slice(bund,bund+laenge),i=>bild(neu[i],p)[1]);
  console.log('Manschette in px', Math.max(...hoehen)-Math.min(...hoehen));
  const licht = V(.75,.42,-.57).normalize();
  const helligkeit = (q: T.Vector3) => .32+.68*Math.abs(q.dot(licht));
  const seiten: [T.Vector3[],number[],number,Muster|undefined, T.Vector3[]][] = [];
  for (const m of netze) {
    const g = m.geometry, Q = Array.from({ length: g.attributes.position.count }, (_, i) => m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld)), I = g.index!.array;
    // Gleiche neutrale Seitenbeleuchtung für beide Aufnahmen. An der
    // Stoffnaht die Normalen über UV-Inseln hinweg bis 40° mitteln.
    const n = Q.map(()=>V()), falte = new Map<string,T.Vector3[]>();
    const gruppe = Q.map(v=>{
      const id=v.toArray().map(x=>Math.round(x*1e4)).join('/');
      if (!falte.has(id)) falte.set(id,[]);
      return falte.get(id)!;
    });
    for (let i=0;i<I.length;i+=3) {
      const [a,b,c]=I.subarray(i,i+3);
      const f=V().subVectors(Q[b],Q[a]).cross(V().subVectors(Q[c],Q[a]));
      for (const j of [a,b,c]) { n[j].add(f); gruppe[j].push(f); }
    }
    const normal = n.map((q,j)=>{
      const sum=V();
      for (const f of gruppe[j]) if(q.angleTo(f)<40*Math.PI/180) sum.add(f);
      return (sum.lengthSq()?sum:q).normalize();
    });
    const bahnen = Object.entries((m.userData.bahnen ?? {}) as Record<string, [number, number]>);
    for (let i = 0; i < I.length; i += 3) {
      const e = [I[i], I[i+1], I[i+2]], name = bahnen.find(([, [a, l]]) => i >= a && i < a+l)?.[0] ?? '';
      const karte = m === kopf ? haut : m === kleid ? stoff : undefined;
      const knopf = name.includes('knopf-manschette');
      const A = e.map(k => Q[k]), probe = karte && !knopf ? muster(g,e,karte,name) : undefined;
      const ton = knopf ? [68,56,44] : [90,81,76];
      const kennung = m === kopf ? 4 : name.startsWith('weste-') ? 5 : name.startsWith('hemd-kragen') ? 6 : 1;
      const N = e.map(i=>normal[i]);
      dreieck(A,ton,kennung,probe,N.map(helligkeit));
      if (A.some(v=>v.y>.91)) seiten.push([A,ton,kennung,probe,N]);
    }
  }
  // Durchblick durch die Figur im Bereich von Achseln, Hals und Schultern.
  // Nur eingeschlossene Hintergrundflächen. Eine überstehende Naht oder ein
  // Spalt vor einer zweiten Stofflage bleibt in der seitlichen Tafel zu prüfen.
  function raender(grad: number) {
    // Die Schnittlinie im Abstand von höchstens 1 mm abtasten.
    // Vergleich mit dem Tiefenbild vor der Platte, 1,5 mm Toleranz
    // für das Runden auf ganze Pixel. Unter der Platte nicht zählen.
    const mitte = l.o.spine_03, alpha=grad*Math.PI/180;
    const sichtbar = schnitte.filter(linie=>{
      const n = Math.max(1,Math.ceil(linie.distance()*1000));
      for(let j=0;j<=n;j++) {
        const ort = linie.at(j/n,V()).sub(mitte).applyAxisAngle(V(0,1,0),alpha).add(mitte);
        if(ort.y < Y0) continue;
        const [x,y] = bild(ort,p).map(Math.round);
        if(x<0 || x>=B || y<0 || y>=H) continue;
        const abstand = tiefe[y*B+x];
        if(abstand<1e8 && ort.z+p.cz<=abstand+.0015) return true;
      }
      return false;
    });
    console.log('Sichtbare Schnittlinien über der Platte',grad,'Grad',sichtbar.length);
    const maske = teil.slice(), stapel = new Int32Array(B*H);
    let anzahl = 0, gesamt = 0, brust = 0;
    for (let i=0; i<B*H; i++) {
      if (teil[i] === 4 && i%B>350 && i%B<560 && i/B<620) brust = Math.floor(i/B);
      if (maske[i]) continue;
      let rand=false, n=0, ende=1;
      stapel[0]=i; maske[i]=1;
      for (let k=0; k<ende; k++) {
        const j=stapel[k], x=j%B, y=Math.floor(j/B);
        if (!x || x===B-1 || !y || y===H-1) rand=true;
        if (y>=265 && y<=680) n++;
        for (const a of [j-B,j+B,j-1,j+1]) if (maske[a]===0) {
          maske[a]=1; stapel[ende++]=a;
        }
      }
      if (!rand && n) {
        anzahl++; gesamt+=n;
        if (n>1) console.log('Durchblick ab',i%B,Math.floor(i/B),'Fläche px',n);
      }
    }
    console.log('Durchblicke',grad,'Grad',anzahl,'Fläche px',gesamt);
    if (!grad) {
      console.log('Haut am Ausschnitt bis Spielzeile',brust);
      for (const zeile of [340,400,480,550,610,640]) {
        const reihe = teil.subarray((zeile-VERSATZ)*B,(zeile-VERSATZ+1)*B);
        const westenrand: number[] = [];
        for (let x=1; x<reihe.length; x++) if ((reihe[x]===5)!==(reihe[x-1]===5)) westenrand.push(x);
        console.log('Weste',zeile,westenrand.join(' '),'Kragen',reihe.indexOf(6),reihe.lastIndexOf(6));
      }
    }
  }
  raender(0);
  for (let i=0; i<teil.length; i++) if (teil[i]) teil[i]=1;
  { const a = l.o.lowerarm_r, h = l.o.hand_r, t = h.clone().sub(a), L = t.length(), tief = Array(8).fill(9), le = t.clone().normalize(), rein: Record<string, number[]> = {};
    for (const m of netze) { const g = m.geometry, q = V(); for (let i = 0; i < g.attributes.position.count; i++) { m.getVertexPosition(i, q).applyMatrix4(m.matrixWorld); const w = q.clone().sub(a), u = w.dot(le), ab = w.addScaledVector(le, -u).length(), b = m.skeleton.bones[g.attributes.skinIndex.getX(i)].name; if (ab < .09 && u > -.08 && u < L + .02 && /lowerarm_r|upperarm_r|hand_r|aermel_.*_r|unterarm_.*_r/.test(b)) { const k = Math.min(7, Math.max(0, Math.floor(8 * (u + .08) / (L + .1)))); tief[k] = Math.min(tief[k], q.y - Y0); } if (q.z < -KANTE && q.z > -KANTE - .49 && q.y < Y0 - .001 && q.y > Y0 - .05) (rein[b] ??= []).push(Y0 - q.y, -KANTE - q.z); } }
    console.log('Unterarm über Platte mm', tief.map(x => (1000 * x).toFixed(0)).join(' ')); for (const [n, v] of Object.entries(rein)) console.log('in der Platte', n, v.length / 2, 'tief', (1000 * Math.max(...v.filter((_, i) => i % 2 === 0))).toFixed(0), 'hinter Kante', (1000 * Math.max(...v.filter((_, i) => i % 2))).toFixed(0)); }
  for (const [a, c, d] of [[V(1.2, Y0, -KANTE), V(-1.2, Y0, -KANTE), V(1.2, Y0, -KANTE - .49)], [V(-1.2, Y0, -KANTE), V(-1.2, Y0, -KANTE - .49), V(1.2, Y0, -KANTE - .49)], [V(1.2, Y0, -KANTE - .49), V(-1.2, Y0, -KANTE - .49), V(1.2, 0, -KANTE - .49)], [V(-1.2, Y0, -KANTE - .49), V(-1.2, 0, -KANTE - .49), V(1.2, 0, -KANTE - .49)]]) dreieck([a, c, d], [150, 110, 70], 2);
  console.log('Helfer', [...helfer].join(' ')); const foto = await sharp(ZB.datei).extract({ left: 0, top: VERSATZ, width: B, height: H-VERSATZ }).extend({bottom: VERSATZ}).removeAlpha().raw().toBuffer(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < B - 1; x++) { const i = y * B + x; if (teil[i] === 1 && [1, -1, B, -B].some(k => teil[i + k] !== 1)) for (const k of [0, 1, B]) foto.set([255, 220, 0], 3 * (i + k)); }
  const zu = ZIEL.map(([, x, y, , f]) => { const q = bild(f(l), p); return `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="red" stroke-width="2"/><circle cx="${q[0]}" cy="${q[1]}" r="4" fill="none" stroke="#3af" stroke-width="2"/>`; }).join('');
  const lange = process.argv[3].replace(/\.json$/, '');
  const modell = await sharp(farbe,{raw:{width:B,height:H,channels:3}}).png().toBuffer();
  await sharp(modell).toFile(lange+'-modell.png');
  const vorher = process.argv.includes('--vergleich') ? readFileSync(process.argv[process.argv.indexOf('--vergleich')+1]) : undefined;
  const vorlage = await sharp(ZB.datei).extract({left:0,top:VERSATZ,width:B,height:H-VERSATZ}).extend({bottom:VERSATZ}).png().toBuffer();
  const reihe = vorher ? [vorlage,vorher,modell] : [vorlage,modell];
  const namen = vorher ? ['Zielbild','Runde 5','Runde 6 · Stofffall'] : ['Zielbild','Gepacktes Modell'];
  const umriss = await sharp(foto,{raw:{width:B,height:H,channels:3}}).composite([{input:Buffer.from(`<svg width="${B}" height="${H}">${zu}</svg>`)}]).png().toBuffer();
  await sharp(umriss).toFile(lange+'-umriss.png');
  for (const [name,left,top,width,height] of [['',0,0,B,H],['gesicht',216,12,380,420],['haende',238,680,610,314],
    ['schulter',140,267,557,304],['kragen',305,255,325,342],['aermel',52,329,353,577],['aermel-links',559,315,292,541],
    ['hemd',55,300,737,590],['tuch',530,658,344,280]] as const) {
    const mal = !name || name==='hemd' ? 1 : 2;
    const bilder = await Promise.all(reihe.map(async(input,i)=>({
      input:await sharp(input).extract({left,top,width,height}).resize(width*mal).png().toBuffer(),left:i*width*mal,top:34
    })));
    const breit = width*mal*reihe.length;
    const titel = Buffer.from(`<svg width="${breit}" height="34"><g font-size="18" fill="white">${namen.map((t,i)=>`<text x="${i*width*mal+10}" y="23">${t}</text>`).join('')}</g></svg>`);
    const tafel = sharp({create:{width:breit,height:height*mal+34,channels:3,background:'#202020'}})
      .composite([{input:titel,left:0,top:0},...bilder]);
    if (name) await tafel.png().toFile(lange+'-'+name+'.png');
    else await tafel.jpeg({quality:95}).toFile(lange+'.jpg');
  }
  // Kamera um den Schultergürtel schwenken. Die Form bleibt unverändert.
  for (const grad of [-40,40]) {
    const mitte = l.o.spine_03, alpha = grad*Math.PI/180;
    tiefe.fill(1e9); farbe.fill(40); teil.fill(0);
    for (const [punkte,ton,t,muster,N] of seiten) {
      dreieck(punkte.map(q=>q.clone().sub(mitte).applyAxisAngle(V(0,1,0),alpha).add(mitte)),ton,t,muster,N.map(q=>helligkeit(q.clone().applyAxisAngle(V(0,1,0),alpha))));
    }
    raender(grad);
    await sharp(farbe,{raw:{width:B,height:H,channels:3}}).extract({left:0,top:25,width:965,height:821})
      .composite([{input:Buffer.from(`<svg width="960" height="28"><text x="8" y="20" fill="white">Tresen · ${grad}° · Formprobe</text></svg>`),left:0,top:0}])
      .jpeg({quality:93}).toFile(lange + (grad<0 ? '-links.jpg' : '-rechts.jpg'));
  }
}
