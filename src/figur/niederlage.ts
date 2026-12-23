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

/** Knochen und wie dick der Leib dort ist (m, Knochen bis Haut). Der Knöchel steht 0,10 m über der Sohle. */
const OBEN: readonly Punkt[] = [['spine_03', 0.15], ['Head', 0.1]];
const MITTE: readonly Punkt[] = [['pelvis', 0.17]];
const UNTEN: readonly Punkt[] = [['calf_l', 0.07], ['calf_r', 0.07], ['foot_l', 0.1], ['foot_r', 0.1]];
const ARME = [['upperarm_l', 'lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r', 'hand_r']] as const;
const ARM_DICK = 0.06, HAND_DICK = 0.04;
/** Weiter kippt der Leib nicht mit dem Hang. */
const NEIGUNG_MAX = 40 * Math.PI / 180;
/** Grösster Ausgleich zwischen Schultern und Fersen (m): Im Fallen ist der Kopf noch hoch, das ist keine Schieflage. */
const SCHIEF_MAX = 0.12;

type Punkt = readonly [string, number];
interface Auflage { knochen: THREE.Object3D; dick: number }
type Arm = [THREE.Object3D, THREE.Object3D, THREE.Object3D];
type Hoehe = (x: number, z: number) => number;
export interface Liegende { oben: Auflage[]; mitte: Auflage[]; unten: Auflage[]; arme: Arm[]; kopf: THREE.Object3D; fuesse: [THREE.Object3D, THREE.Object3D] }

const _auf = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _qe = new THREE.Quaternion();

/** `null`, wenn das Skelett ein anderes ist (alte Gestalt). */
export function findeLiegende(figur: THREE.Object3D): Liegende | null {
  const o = (n: string) => figur.getObjectByName(n);
  const punkte = (liste: readonly Punkt[]) => liste.flatMap(([name, dick]) => { const knochen = o(name); return knochen ? [{ knochen, dick }] : []; });
  const kopf = o('Head'), l = o('foot_l'), r = o('foot_r');
  if (!kopf || !l || !r) return null;
  const arme = ARME.flatMap(([a, b, c]): Arm[] => { const x = o(a), y = o(b), z = o(c); return x && y && z ? [[x, y, z]] : []; });
  return { oben: punkte(OBEN), mitte: punkte(MITTE), unten: punkte(UNTEN), arme, kopf, fuesse: [l, r] };
}

/** Kleinster Abstand der Punkte zum Boden (m). */
function abstand(punkte: readonly Auflage[], hoeheAn: Hoehe): number {
  let luft = Infinity;
  for (const { knochen, dick } of punkte) { knochen.getWorldPosition(_a); luft = Math.min(luft, _a.y - dick - hoeheAn(_a.x, _a.z)); }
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
  if (tief <= 1e-3) return;
  knochen.getWorldPosition(_b);
  _c.subVectors(_a, _b); _d.copy(_c); _d.y += tief;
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
    // Schultern und Fersen gleich hoch: Sonst trüge das eine Ende, und das andere hinge in der Luft.
    const schief = THREE.MathUtils.clamp(abstand(l.oben, hoeheAn) - abstand(l.unten, hoeheAn), -SCHIEF_MAX, SCHIEF_MAX) * liegt;
    l.kopf.getWorldPosition(_a);
    l.fuesse[0].getWorldPosition(_b).add(l.fuesse[1].getWorldPosition(_c)).multiplyScalar(0.5);
    _c.subVectors(_a, _b); _d.copy(_c); _d.y -= schief;
    kippe(halter, _q.setFromUnitVectors(_c.normalize(), _d.normalize()));
  }
  let luft = Math.min(abstand(l.oben, hoeheAn), abstand(l.mitte, hoeheAn), abstand(l.unten, hoeheAn));
  if (!Number.isFinite(luft)) return 0;
  // Ragt ein Punkt in die Erde (im Stand der bergseitige Fuss), hebt das den Leib nur, so weit er schon liegt: kein Sprung beim ersten Bild.
  if (luft < 0) luft *= liegt;
  halter.position.y -= luft;
  halter.updateWorldMatrix(false, true);
  for (const [ober, unter, hand] of l.arme) { hebe(ober, unter, ARM_DICK, hoeheAn); hebe(unter, hand, HAND_DICK, hoeheAn); }
  return luft;
}
