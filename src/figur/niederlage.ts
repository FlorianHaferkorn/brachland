import * as THREE from 'three';
import { begrenzeNormale, bodenNormale } from './fussboden.js';

/**
 * D951: Wer fällt, liegt am Boden — die Spielfigur und die menschlichen Gegner, die denselben Clip spielen.
 *
 * Der Clip `Death` hat beim Übertragen auf das neue Skelett die Absenkung des Beckens verloren: Kopf und Beine gehen in
 * die Waagerechte, das Becken bleibt auf 0,90 m stehen, der Körper liegt in der Luft. Hier trägt ihn der Boden: In jedem
 * Bild sinkt der Leib, bis Rumpf und Fersen aufliegen, am Hang neigt er sich mit dem Gelände. Die Arme tragen nicht
 * mit; hingen sie tiefer als der Rücken, legen sie sich an den Boden an.
 * Im Stand ist beides null, es braucht darum weder Uhr noch Blende.
 */

/**
 * Knochen, die den Leib tragen, und wie dick er dort ist (m, Knochen bis Haut). Die Dicke gilt nur, wo keine Haut zu
 * messen ist (Skelett ohne Netz): Eine feste Zahl passt nicht zu jeder Gestalt und Drehung, am Becken sind es bei der
 * Spielfigur 9 bis 14 cm, beim Waldläufer 17 (D955). Der Knöchel steht 0,10 m über der Sohle.
 */
const OBEN: readonly Punkt[] = [['spine_03', 0.15], ['Head', 0.1]];
const MITTE: readonly Punkt[] = [['pelvis', 0.17], ['thigh_l', 0.1], ['thigh_r', 0.1]];
const UNTEN: readonly Punkt[] = [['calf_l', 0.07], ['calf_r', 0.07], ['foot_l', 0.1], ['foot_r', 0.1]];
const ARME = [['upperarm_l', 'lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r', 'hand_r']] as const;
const BEINE = [['thigh_l', 'calf_l', 'foot_l'], ['thigh_r', 'calf_r', 'foot_r']] as const;
const ARM_DICK = 0.06, HAND_DICK = 0.04;
/** Weiter kippt der Leib nicht mit dem Hang. */
const NEIGUNG_MAX = 40 * Math.PI / 180;
/** Grösster Ausgleich zwischen Kopf und Fersen (m): Im Fallen ist der Kopf noch hoch, das ist keine Schieflage. */
const SCHIEF_MAX = 0.12;

type Punkt = readonly [string, number];
/** `haut`: die äussersten Hautpunkte im Raum des Knochens. */
interface Auflage { knochen: THREE.Object3D; dick: number; haut?: readonly THREE.Vector3[] }
/** `clip`/`gesenkt`: Drehung der Hüfte vor und nach dem Senken. Steht der Clip still, schreibt der Mischer sie nicht neu. */
interface Bein { huefte: THREE.Object3D; fuss: THREE.Object3D; auflage: Auflage[]; clip: THREE.Quaternion; gesenkt: THREE.Quaternion }
type Arm = [THREE.Object3D, THREE.Object3D, THREE.Object3D];
type Hoehe = (x: number, z: number) => number;
export interface Liegende { oben: Auflage[]; mitte: Auflage[]; unten: Auflage[]; arme: Arm[]; beine: Bein[]; kopf: THREE.Object3D; fuesse: [THREE.Object3D, THREE.Object3D] }

const _auf = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _qe = new THREE.Quaternion();

/** 26 Richtungen: In jeder sucht `hautpunkte` den äussersten Punkt, die Hülle genügt für jede Lage am Boden. */
const RICHTUNGEN = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => new THREE.Vector3(x, y, z)))).filter(r => r.lengthSq() > 0).map(r => r.normalize());
const TRAGEND = new Set([...OBEN, ...MITTE, ...UNTEN].map(([n]) => n));
/** Geklonte Figuren teilen sich das Netz, gemessen wird es einmal. */
const gemessen = new WeakMap<THREE.BufferGeometry, Map<string, THREE.Vector3[]>>();

/** Je tragendem Knochen die äussersten Punkte der Haut, die er überwiegend führt. */
function hautpunkte(netz: THREE.SkinnedMesh): Map<string, THREE.Vector3[]> {
  const schon = gemessen.get(netz.geometry);
  if (schon) return schon;
  const { position, skinIndex, skinWeight } = netz.geometry.attributes, { bones, boneInverses } = netz.skeleton;
  // D1351: Die Zwischenknochen des Unterarms (`unterarm.ts`) zählen zum Unterarm.
  const haupt = bones.map((b, i) => { const n = b.name.replace(/^unterarm_(?:mitte|ende)_/, 'lowerarm_'); return n === b.name ? i : bones.findIndex(e => e.name === n); });
  const lokal = bones.map((b, i) => (TRAGEND.has(b.name) ? new THREE.Matrix4().multiplyMatrices(boneInverses[i]!, netz.bindMatrix) : null));
  const rand = new Map<number, { weit: number; punkt: THREE.Vector3 }[]>(), p = new THREE.Vector3();
  if (position && skinIndex && skinWeight) for (let i = 0; i < position.count; i++) for (let k = 0; k < 4; k++) {
    const b = haupt[skinIndex.getComponent(i, k)]!, m = lokal[b];
    if (!m) continue;
    let last = 0; for (let e = 0; e < 4; e++) if (haupt[skinIndex.getComponent(i, e)] === b) last += skinWeight.getComponent(i, e);
    if (last <= 0.5) continue;
    p.fromBufferAttribute(position, i).applyMatrix4(m);
    let r = rand.get(b);
    if (!r) rand.set(b, r = RICHTUNGEN.map(() => ({ weit: -Infinity, punkt: new THREE.Vector3() })));
    RICHTUNGEN.forEach((richtung, j) => { const weit = richtung.dot(p); if (weit > r![j]!.weit) { r![j]!.weit = weit; r![j]!.punkt.copy(p); } });
  }
  const aus = new Map([...rand].map(([b, r]) => [bones[b]!.name, r.map(e => e.punkt).filter((q, i, alle) => alle.findIndex(a => a.equals(q)) === i)]));
  gemessen.set(netz.geometry, aus);
  return aus;
}

/** `null`, wenn das Skelett ein anderes ist (alte Gestalt). */
export function findeLiegende(figur: THREE.Object3D): Liegende | null {
  const o = (n: string) => figur.getObjectByName(n);
  const netze: Map<string, THREE.Vector3[]>[] = [];
  // Haar und die Fernstufe tragen nicht, ausgeblendete Netze sieht niemand.
  figur.traverse(n => { if ((n as THREE.SkinnedMesh).isSkinnedMesh && n.visible && !/^Haar_|_fern$/.test(n.name)) netze.push(hautpunkte(n as THREE.SkinnedMesh)); });
  const punkte = (liste: readonly Punkt[]) => liste.flatMap(([name, dick]): Auflage[] => {
    const knochen = o(name), haut = netze.flatMap(n => n.get(name) ?? []);
    return knochen ? [haut.length ? { knochen, dick, haut } : { knochen, dick }] : [];
  });
  const kopf = o('Head'), l = o('foot_l'), r = o('foot_r');
  if (!kopf || !l || !r) return null;
  const arme = ARME.flatMap(([a, b, c]): Arm[] => { const x = o(a), y = o(b), z = o(c); return x && y && z ? [[x, y, z]] : []; });
  const unten = punkte(UNTEN);
  const beine = BEINE.flatMap(([a, b, c]): Bein[] => { const huefte = o(a), fuss = o(c); return huefte && fuss ? [{ huefte, fuss, auflage: unten.filter(u => u.knochen.name === b || u.knochen === fuss), clip: new THREE.Quaternion(), gesenkt: new THREE.Quaternion(2, 0, 0, 0) }] : []; });
  return { oben: punkte(OBEN), mitte: punkte(MITTE), unten, arme, beine, kopf, fuesse: [l, r] };
}

/** Kleinster Abstand der Punkte zum Boden (m). */
function abstand(punkte: readonly Auflage[], hoeheAn: Hoehe): number {
  let luft = Infinity;
  for (const { knochen, dick, haut } of punkte) {
    if (haut) for (const h of haut) { _a.copy(h).applyMatrix4(knochen.matrixWorld); luft = Math.min(luft, _a.y - hoeheAn(_a.x, _a.z)); }
    else { knochen.getWorldPosition(_a); luft = Math.min(luft, _a.y - dick - hoeheAn(_a.x, _a.z)); }
  }
  return luft;
}

/** Dreht den Halter in der Welt um `drehung`. */
function kippe(halter: THREE.Object3D, drehung: THREE.Quaternion): void {
  halter.parent!.getWorldQuaternion(_qe);
  halter.quaternion.premultiply(_qe).premultiply(drehung).premultiply(_qe.invert());
  halter.updateWorldMatrix(false, true);
}

/** Dreht `knochen` so weit, dass sein Ende `ende` nicht im Boden steckt. */
function hebe(knochen: THREE.Object3D, ende: THREE.Object3D, dick: number, hoeheAn: Hoehe): void {
  ende.getWorldPosition(_a);
  const tief = hoeheAn(_a.x, _a.z) + dick - _a.y;
  if (tief > 1e-3) drehe(knochen, ende, tief);
}

/** Dreht `knochen` so, dass sein Ende `ende` um rund `hoch` Meter steigt (negativ: sinkt). */
function drehe(knochen: THREE.Object3D, ende: THREE.Object3D, hoch: number): void {
  ende.getWorldPosition(_a);
  knochen.getWorldPosition(_b);
  _c.subVectors(_a, _b); _d.copy(_c); _d.y += hoch;
  _q.setFromUnitVectors(_c.normalize(), _d.normalize());
  knochen.parent!.getWorldQuaternion(_qe);
  // lokal = Eltern⁻¹ · Drehung · Eltern · lokal
  knochen.quaternion.premultiply(_qe).premultiply(_q).premultiply(_qe.invert());
  knochen.updateWorldMatrix(false, true);
}

/**
 * Nach der Pose des Bildes, `halter` ist ein Knoten über dem Skelett, dessen Lage jedes Bild neu gesetzt wird.
 * Gibt zurück, um wie viel der Leib gesunken ist (m).
 */
export function legeAufBoden(l: Liegende, halter: THREE.Object3D, hoeheAn: Hoehe): number {
  for (const b of l.beine) if (b.huefte.quaternion.equals(b.gesenkt)) b.huefte.quaternion.copy(b.clip);
  halter.updateWorldMatrix(true, true);
  l.kopf.getWorldPosition(_a);
  l.fuesse[0].getWorldPosition(_b).add(l.fuesse[1].getWorldPosition(_c)).multiplyScalar(0.5);
  const dx = _a.x - _b.x, dy = _a.y - _b.y, dz = _a.z - _b.z, weit = Math.hypot(dx, dz);
  // So weit der Leib liegt, folgt er dem Hang; stehend bleibt er lotrecht.
  const liegt = Math.max(0, 1 - Math.abs(dy) / Math.max(1e-3, weit));
  if (liegt > 0) {
    // Mitte zwischen Kopf und Füssen, Steigung über einen halben Meter: Der Leib liegt auf dem Hang, nicht auf einem Grasbüschel.
    const n = begrenzeNormale(bodenNormale(hoeheAn, (_a.x + _b.x) / 2, (_a.z + _b.z) / 2, 0.5), NEIGUNG_MAX);
    if (n[1] < 0.9999) kippe(halter, _q.setFromUnitVectors(_auf, _c.set(n[0], n[1], n[2])).slerp(_qe.identity(), 1 - liegt));
    // Schultern und Becken gleich hoch: Der Rumpf trägt, die Beine sinken unten nach. Der Kopf ist rund dreimal so weit
    // von den Füssen weg wie die Schultern vom Becken, darum der Faktor.
    const schief = THREE.MathUtils.clamp((abstand(l.oben, hoeheAn) - abstand(l.mitte, hoeheAn)) * 3, -SCHIEF_MAX, SCHIEF_MAX) * liegt;
    l.kopf.getWorldPosition(_a);
    l.fuesse[0].getWorldPosition(_b).add(l.fuesse[1].getWorldPosition(_c)).multiplyScalar(0.5);
    _c.subVectors(_a, _b); _d.copy(_c); _d.y -= schief;
    kippe(halter, _q.setFromUnitVectors(_c.normalize(), _d.normalize()));
  }
  // Liegt sie, trägt allein der Rumpf; im Fallen tragen auch die Füsse.
  const rumpf = Math.min(abstand(l.oben, hoeheAn), abstand(l.mitte, hoeheAn)), traegt = THREE.MathUtils.smoothstep(liegt, 0.8, 0.98);
  let luft = THREE.MathUtils.lerp(Math.min(rumpf, abstand(l.unten, hoeheAn)), rumpf, traegt);
  if (!Number.isFinite(luft)) return 0;
  // Ragt ein Punkt in die Erde (im Stand der bergseitige Fuss), hebt das den Leib nur, so weit er schon liegt: kein Sprung beim ersten Bild.
  if (luft < 0) luft *= liegt;
  halter.position.y -= luft;
  halter.updateWorldMatrix(false, true);
  // Die Beine folgen aus der Hüfte: Sie sinken, bis Wade oder Ferse aufliegt, oder heben sich, wo sie im Boden steckten.
  if (liegt > 0) for (const b of l.beine) {
    b.clip.copy(b.huefte.quaternion);
    const frei = abstand(b.auflage, hoeheAn) * liegt;
    if (Math.abs(frei) > 1e-3 && Number.isFinite(frei)) drehe(b.huefte, b.fuss, -frei);
    b.gesenkt.copy(b.huefte.quaternion);
  }
  for (const [ober, unter, hand] of l.arme) { hebe(ober, unter, ARM_DICK, hoeheAn); hebe(unter, hand, HAND_DICK, hoeheAn); }
  return luft;
}

/**
 * D1802: Ein Tier liegt nach seinem Sturz waagerecht. Am Hang steckte es bis zur Hälfte in der Erde oder hing in der Luft.
 * Hier neigt es sich mit dem Gelände, der Rumpf bleibt so hoch über dem Boden, wie ihn der Sturz auf ebenem Grund legt.
 * Ein starrer Körper kippt ohne eigenen Sturz und steckte schon auf ebenem Grund bis 0,4 m tief: Er liegt mit der tiefsten
 * Ecke auf. `leib` sind die Knochen oder der starre Körper, `anteil` (0…1), wie weit der Sturz ist.
 */
export function legeTierAnHang(leib: readonly THREE.Object3D[] | THREE.Mesh, halter: THREE.Object3D, hoeheAn: Hoehe, anteil: number): void {
  if (anteil <= 0) return;
  const starr = leib instanceof THREE.Mesh ? leib : null, teile = leib instanceof THREE.Mesh ? [leib] : leib;
  if (!teile.length) return;
  const mitte = (aus: THREE.Vector3) => {
    aus.set(0, 0, 0);
    for (const o of teile) aus.add(o.getWorldPosition(_b));
    return aus.multiplyScalar(1 / teile.length);
  };
  halter.updateWorldMatrix(true, true);
  halter.parent!.getWorldPosition(_a);
  const grund = _a.y, hoch = mitte(_a).y - grund, n = begrenzeNormale(bodenNormale(hoeheAn, _a.x, _a.z, 0.8), NEIGUNG_MAX);
  if (n[1] < 0.9999) kippe(halter, _q.setFromUnitVectors(_auf, _c.set(n[0], n[1], n[2])).slerp(_qe.identity(), 1 - anteil));
  // Über alle Knochen gemittelt: An einer Uferkante zählt nicht nur die Stelle unter der Mitte.
  let luftig = 0;
  for (const o of teile) { o.getWorldPosition(_b); luftig += (_b.y - hoeheAn(_b.x, _b.z)) / teile.length; }
  halter.position.y += (hoch / Math.max(0.5, n[1]) - luftig) * anteil;
  halter.updateWorldMatrix(false, true);
  if (!starr) return;
  const ecken = starr.geometry.getAttribute('position');
  let luft = Infinity;
  for (let i = 0; i < ecken.count; i++) { _a.fromBufferAttribute(ecken, i).applyMatrix4(starr.matrixWorld); luft = Math.min(luft, _a.y - hoeheAn(_a.x, _a.z)); }
  halter.position.y -= luft * anteil;
  halter.updateWorldMatrix(false, true);
}
