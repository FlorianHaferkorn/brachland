/**
 * BRACHLAND — Legt die Biegung aus `tierbogen.ts` auf ein Skelett (D1815)
 *
 * Alle Drehungen laufen um die Senkrechte des Tiers, nach dem Clip und nach dem Blick, vor dem Pfotenhalt. Das Becken dreht samt Hinterfüßen um die Mitte des Rumpfs, die Brust samt Vorderfüßen ebenso;
 * dazwischen teilen sich die Wirbel den Rest. So bleibt die Mitte auf dem Weg, und die Füße stehen unter dem Leib, zu dem sie gehören.
 */
import { Quaternion, Vector3, type Object3D } from 'three';
import type { Biegung } from './tierbogen.js';

export interface Biegeknochen { becken: string; /** Gelenk, an dem das Becken wirklich sitzt, falls `becken` nur die Wurzel trägt. */ sitz?: string; ruecken: readonly string[]; hals: readonly string[]; schwanz: readonly string[]; vorn: readonly string[]; hinten: readonly string[] }
const OBEN = new Vector3(0, 1, 0), qd = new Quaternion(), qe = new Quaternion(), p = new Vector3();

export function legeBiegung(modell: Object3D, k: Biegeknochen) {
  const hole = (n: string) => { const o = modell.getObjectByName(n); if (!o) throw new Error('Gelenk fehlt: ' + n); return o; }, becken = hole(k.becken), teile = [k.ruecken, k.hals, k.schwanz].map(l => l.map(hole)), [ruecken, hals, schwanz] = teile, vorn = k.vorn.map(hole), hinten = k.hinten.map(hole);
  const alle = [...new Set([becken, ...teile.flat(), ...vorn, ...hinten])].map(o => ({ o, q: o.quaternion.clone(), p: o.position.clone() })); let gebogen = false;
  const elternlage = (o: Object3D) => { qe.identity(); for (let e = o.parent; e && e !== modell; e = e.parent) qe.premultiply(e.quaternion); return qe; };
  /** Dreht ein Gelenk um die Senkrechte des Tiers, alles daran dreht mit. */
  const dreh = (o: Object3D, w: number) => { elternlage(o); o.quaternion.premultiply(qe).premultiply(qd.setFromAxisAngle(OBEN, w)).premultiply(qe.invert()); };
  /** Wie `dreh`, aber samt Ort um die Mitte des Rumpfs. */
  const schwenk = (o: Object3D, w: number, mitte: Vector3) => { o.parent!.updateWorldMatrix(true, false); o.getWorldPosition(p); modell.worldToLocal(p).sub(mitte).applyAxisAngle(OBEN, w).add(mitte); o.parent!.worldToLocal(modell.localToWorld(p)); dreh(o, w); o.position.copy(p); };
  const mitte = new Vector3(), sitz = k.sitz ? hole(k.sitz) : becken;
  return {
    /** Vor dem Mischer: Er schreibt nur, was sich geändert hat. */
    zuruck() { if (!gebogen) return; for (const a of alle) { a.o.quaternion.copy(a.q); a.o.position.copy(a.p); } gebogen = false; },
    /** `g` 0…1: im Angriff 0, dort führt der Clip. */
    biege(b: Readonly<Biegung>, g: number) {
      if (g * (Math.abs(b.becken) + Math.abs(b.brust) + Math.abs(b.hals) + Math.abs(b.schwanz)) < .002) return;
      for (const a of alle) { a.q.copy(a.o.quaternion); a.p.copy(a.o.position); } gebogen = true;
      // Mitte zwischen Becken und letztem Rückenwirbel, auf der Längsachse.
      becken.updateWorldMatrix(true, true); sitz.getWorldPosition(mitte); ruecken.at(-1)!.getWorldPosition(p); mitte.add(p).multiplyScalar(.5); modell.worldToLocal(mitte);
      schwenk(becken, b.becken * g, mitte); for (const o of hinten) schwenk(o, b.becken * g, mitte); for (const o of vorn) schwenk(o, b.brust * g, mitte);
      for (const o of ruecken) dreh(o, (b.brust - b.becken) * g / ruecken.length); for (const o of hals) dreh(o, b.hals * g / hals.length); for (const o of schwanz) dreh(o, b.schwanz * g / schwanz.length);
    },
  };
}
