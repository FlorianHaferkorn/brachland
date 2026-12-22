/** Stufen vor Haustüren (D740). Steigung und Auftritt nach der Schrittmaßregel 2 s + a = 63 cm. */
import type { Color } from 'three';
import type { HausQuad } from './hausbauteil.js';

type Lage = readonly [number, number];
export const STEIGUNG = .17, AUFTRITT = .29, PODEST = .9;
const HOECHSTENS = 14;

/** Zahl der Steigungen von `unten` bis `oben`; bis 20 cm genügt die Türschwelle selbst. */
export const stufenzahl = (oben: number, unten: number) =>
  oben - unten <= .20 ? 0 : Math.min(HOECHSTENS, Math.ceil((oben - unten) / STEIGUNG));

/**
 * Podest vor der Tür und Stufen geradeaus ins Gelände. Der Antritt liegt weiter unten als die Wand, also wird die
 * Höhe am tatsächlichen Fuß gemessen, bis Lauf und Gelände zusammenpassen. Garagen bekommen eine Rampe.
 */
export function baueFreitreppe(
  quad: HausQuad, ort: Lage, t: Lage, n: Lage, halb: number, oben: number,
  hoehe: (x: number, z: number) => number, farbe: Color, rampe = false,
): number {
  const P = (u: number, y: number, v: number): [number, number, number] =>
    [ort[0] + t[0] * u + n[0] * v, y, ort[1] + t[1] * u + n[1] * v];
  const grund = (v: number) => Math.min(...[-halb, 0, halb].map(u => { const q = P(u, 0, v); return hoehe(q[0], q[2]); }));
  let zahl = stufenzahl(oben, Math.min(grund(.12), grund(.72)));
  if (!zahl) return 0;
  const vor = rampe ? .1 : PODEST;
  for (let i = 0; i < 4; i++) {
    const neu = stufenzahl(oben, grund(vor + zahl * AUFTRITT));
    if (neu <= zahl) break;
    zahl = neu;
  }
  const hoch = (oben - Math.min(oben - .1, grund(vor + (zahl - 1) * AUFTRITT))) / zahl;
  const auf: [number, number, number] = [0, 1, 0], aussen: [number, number, number] = [n[0], 0, n[1]];
  const seite = (s: number): [number, number, number] => [t[0] * s, 0, t[1] * s];
  if (rampe) {
    // Zufahrt höchstens 1 : 4; steiler setzt ein Fahrzeug auf.
    const ende = Math.max(1.2, (oben - grund(3)) * 4), tief = grund(ende) - .12;
    quad(P(-halb, oben, 0), P(halb, oben, 0), P(halb, tief + .14, ende), P(-halb, tief + .14, ende), farbe, auf);
    for (const s of [-1, 1]) quad(P(s * halb, oben, 0), P(s * halb, tief + .14, ende), P(s * halb, tief - .2, ende), P(s * halb, grund(0) - .2, 0), farbe, seite(s));
    return zahl;
  }
  for (let i = 0; i < zahl; i++) {
    const y = oben - i * hoch, v0 = i ? PODEST + (i - 1) * AUFTRITT : -.04, v1 = PODEST + i * AUFTRITT;
    const unten = Math.min(y - hoch, grund(v1)) - .15;
    quad(P(-halb, y, v0), P(halb, y, v0), P(halb, y, v1), P(-halb, y, v1), farbe, auf);
    quad(P(-halb, unten, v1), P(halb, unten, v1), P(halb, y, v1), P(-halb, y, v1), farbe, aussen);
    // An der Wand folgt die Wange dem Boden dort, sonst reicht sie am Hang tiefer als das Haus.
    const innen = Math.min(y - .02, grund(v0)) - .15;
    for (const s of [-1, 1]) quad(P(s * halb, innen, v0), P(s * halb, unten, v1), P(s * halb, y, v1), P(s * halb, y, v0), farbe, seite(s));
  }
  return zahl;
}
