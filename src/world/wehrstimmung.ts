/**
 * BRACHLAND — Regenstimmung am Betonwehr (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Himmel mit Zeichnung, nasses dunkles Grün und hellere Schatten gelten nur bei Regen und nur um das Wehr. Die allgemeine Stimmung bleibt, wie sie ist.
 */
/** Wie stark sie gerade gilt, 0 bis 1: Regendecke mal Nähe der Kamera. Dieselbe Liste liegt als Uniform im Himmel und im Nebelbaustein. */
export const WEHRSTIMMUNG = new Float32Array(1);
/** Mitte des Wehrs; bis `voll` Meter gilt sie ganz, bei `ende` nicht mehr. */
export const STIMMUNGSORT = { x: 1087, z: 860, voll: 55, ende: 95 } as const;
export function setzeWehrstimmung(x: number, z: number, decke: number): void {
  const t = Math.max(0, Math.min(1, (Math.hypot(x - STIMMUNGSORT.x, z - STIMMUNGSORT.z) - STIMMUNGSORT.voll) / (STIMMUNGSORT.ende - STIMMUNGSORT.voll)));
  WEHRSTIMMUNG[0] = decke * (1 - t * t * (3 - 2 * t));
}
