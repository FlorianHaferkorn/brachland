/** Waagerechter Wind im Weltmaß. Eine Böenfront wandert mit dem mittleren Wind. */
import { PHYSIK } from './physik.js';

const w = PHYSIK.wind;
const laenge = Math.hypot(w.x, w.z);
export const WINDRICHTUNG = [w.x / laenge, w.z / laenge] as const;
export const WELLENZAHL = 2 * Math.PI / w.wellenlaenge;

/** Lokale Windgeschwindigkeit in m/s, Weltort in m, Zeit in s. */
export function windtempo(x: number, z: number, sekunden: number): number {
  const weg = x * WINDRICHTUNG[0] + z * WINDRICHTUNG[1] - w.tempo * sekunden;
  return w.tempo * (1 + w.boe * Math.sin(WELLENZAHL * weg));
}

/** Staudruck in Pa. Kraft auf eine Fläche A senkrecht zur Strömung ist q·cw·A. */
export function winddruck(x: number, z: number, sekunden: number): number {
  return .5 * PHYSIK.luftdichte * windtempo(x, z, sekunden) ** 2;
}

/** Endtempo in ruhender Luft aus Gewicht abzüglich Auftrieb = Luftwiderstand.
 * Kugelersatz mit Volumen- und Stirnflächendurchmesser d (m), Dichten in kg/m³. */
export function falltempoLuft(d: number, dichte: number, cw: number): number {
  return Math.sqrt(4 * d * PHYSIK.schwerkraft * (dichte - PHYSIK.luftdichte) / (3 * PHYSIK.luftdichte * cw));
}
