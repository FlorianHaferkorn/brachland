/** D1339: Freier Lauf in der Weltebene. Kollision und Kampf bleiben beim Aufrufer. */
import { BEWEGUNG, lenkeSprint, SCHWERKRAFT } from './tempo.js';

const k = BEWEGUNG.laufen.kimodo;

interface Kiesbett {
  profil(x: number, z: number): { gewicht: number } | undefined;
}
interface Untergrund {
  biom(x: number, z: number): string;
  bachbett?: Kiesbett;
  wehrbett?: Kiesbett;
}

/** Näherung aus dem Biom und den Kiesprofilen des Höhenfelds. Auf Stegen gilt deren Belag. */
export function kimodoLose(feld: Untergrund, x: number, z: number): boolean {
  return k.loseBiome.includes(feld.biom(x, z))
    || (feld.bachbett?.profil(x, z)?.gewicht ?? 0) > 0
    || (feld.wehrbett?.profil(x, z)?.gewicht ?? 0) > 0;
}

/** F = m·a ≤ μ·m·g. Die Masse kürzt sich heraus. Bei nassem Kies gilt die kleinere Grenze. */
export function kimodoGrenze(bremsen: boolean, nass: boolean, lose: boolean): number {
  const mu = Math.min(nass ? k.muNass : k.muTrocken, lose ? k.muLose : k.muTrocken);
  return Math.min(bremsen ? k.bremsen : k.antritt, mu * SCHWERKRAFT);
}

/** Schwerpunkt über dem Stützpunkt, rad aus m/s². Positiv nach vorn. */
export function kimodoNeigung(a: number): number {
  return Math.atan(a / SCHWERKRAFT);
}

/** Ist- und Zielgeschwindigkeit in m/s, dt in s. Bei einer Gegenrichtung geht der
 * bisherige Impuls erst auf null. In leichten Kurven teilen sich Längs- und
 * Querbeschleunigung die Haftung, auch bei diagonaler Eingabe. */
export function kimodoKraft(lauf: { x: number; z: number }, vx: number, vz: number,
  dt: number, nass: boolean, lose: boolean): void {
  if (dt <= 0) return;
  const v2 = lauf.x * lauf.x + lauf.z * lauf.z;
  const projektion = lauf.x * vx + lauf.z * vz;
  // Rundung der Wegdifferenz in Weltkoordinaten soll 90° nicht zur sanften Kurve machen.
  if (v2 > 0 && projektion <= 1e-8 * v2) vx = vz = 0;
  const bremsen = projektion < v2;
  lenkeSprint(lauf, vx, vz, dt, bremsen, kimodoGrenze(bremsen, nass, lose));
}
