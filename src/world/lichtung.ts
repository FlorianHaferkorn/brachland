/**
 * D756: Lichtung um den Wolfsposten hinter der Felsmulde, nur im Stück „Der Eimer“ (`?stueck=1`).
 * Zwei Altbäume sind gefallen: Wo sie standen, liegen Wurzelstock und Bruchstamm. Im Licht wächst Jungwuchs nach.
 */
import * as THREE from 'three';
import { stueckAktiv } from '../spiel/stueck.js';
import { VARIANTEN, type PropInstanz } from './props.js';

/** Welt-x, Welt-z und Halbmesser des freien Bodens in Metern; der Posten steht in `content/stueck/der-eimer.json`. */
export const LICHTUNG = { x: -790, z: 594, r: 7.6 } as const;
export const LICHTUNG_AN = stueckAktiv(typeof location === 'undefined' ? '' : location.search);
/** Bis zu dieser Höhe in Metern gilt ein Baum als jung genug, um als Nachwuchs stehen zu bleiben. */
const JUNG = 8, NACHWUCHS = .26;

const holzart = (textur: string) => VARIANTEN.totholz.findIndex(v => v.textur === textur);

/** Was von den beiden Altbäumen blieb, auf dem Boden der Lichtung. */
export function lichtungsholz(hoehe: (x: number, z: number) => number): PropInstanz[] {
  const lage = [['wurzelstock', -791.4, 588.9, 2.2, 1], ['bruchstamm', -787.2, 588.2, .5, 1.15], ['stumpf-1', -785.5, 594.7, 1.1, .9]] as const;
  return lage.map(([textur, x, z, drehung, skalierung]) => ({ art: 'totholz' as const, variante: holzart(textur), position: [x, hoehe(x, z), z], drehung, skalierung }));
}

/** Fußpunkt des Stamms in Netzkoordinaten: Mitte der untersten Punkte. */
export function stammfuss(holz: THREE.BufferGeometry): THREE.Vector3 {
  const p = holz.getAttribute('position'), fuss = new THREE.Vector3(), ecke = new THREE.Vector3();
  let tief = Infinity, n = 0;
  for (let i = 0; i < p.count; i++) tief = Math.min(tief, p.getY(i));
  for (let i = 0; i < p.count; i++) if (p.getY(i) < tief + .03) { fuss.add(ecke.fromBufferAttribute(p, i)); n++; }
  return fuss.divideScalar(n);
}

/** Nimmt Altbäume aus der Lichtung und lässt junge als Nachwuchs am alten Fußpunkt stehen. */
export function lichteBaeume(netz: THREE.InstancedMesh, fuss: THREE.Vector3, ursprung: { x: number; z: number }): void {
  const m = new THREE.Matrix4(), klein = new THREE.Matrix4(), ort = new THREE.Vector3();
  const hoehe = -2 * fuss.y;
  let n = 0;
  for (let i = 0; i < netz.count; i++) {
    netz.getMatrixAt(i, m);
    ort.copy(fuss).applyMatrix4(m);
    if (Math.hypot(ort.x + ursprung.x - LICHTUNG.x, ort.z + ursprung.z - LICHTUNG.z) < LICHTUNG.r) {
      if (hoehe * m.getMaxScaleOnAxis() > JUNG) continue;
      klein.makeScale(NACHWUCHS, NACHWUCHS, NACHWUCHS).setPosition(ort.clone().multiplyScalar(1 - NACHWUCHS));
      m.premultiply(klein);
    }
    netz.setMatrixAt(n++, m);
  }
  netz.count = n;
  netz.instanceMatrix.needsUpdate = true;
}
