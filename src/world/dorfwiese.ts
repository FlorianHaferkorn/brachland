/** D1635. Ungemähte Teilfläche am Werkstatthof. Alle Maße in m,
 * Abstände und Bewuchsstärken sind Setzungen für die Darstellung. */
import dorf from '../../content/dorfheute.json';
import { AKTIVE_REGION } from '../spiel/region.js';
import { DORFHEUTE_AN } from './dorfheute.js';
import { BERGWIESE_AN } from './echt.js';
import { wertrauschen } from './wandschaden.js';
import { WIESENARTEN, type Wiesenart } from './bergwiese.js';

export const DORFWIESE_AN = DORFHEUTE_AN && BERGWIESE_AN && AKTIVE_REGION === 'oental';
const { mitte, radienM, halmM, torweg } = dorf.muster.wiese;
const klemme = (t: number) => Math.min(1, Math.max(0, t));
function weich(t: number) {
  const u = klemme(t);
  return u * u * (3 - 2 * u);
}

/** Dieselbe Nutzungsgrenze für Erdboden, niedrige Horste und Blüten.
 * Der viel betretene Torvorplatz verjüngt sich zum Fußpfad. */
export function dorfwiesenAnteil(x: number, z: number): number {
  const r2 = ((x - mitte[0]) / radienM[0]) ** 2 + ((z - mitte[1]) / radienM[1]) ** 2;
  if (r2 >= 1) return 0;
  let rand = Infinity;
  for (let i = 1; i < torweg.length; i++) {
    const [a, b] = torweg[i - 1], dx = torweg[i][0] - a, dz = torweg[i][1] - b;
    const t = klemme(((x - a) * dx + (z - b) * dz) / Math.max(.001, dx * dx + dz * dz));
    const breite = .63 + (i === 1 ? .85 * (1 - t) : 0);
    rand = Math.min(rand, Math.hypot(x - a - t * dx, z - b - t * dz) - breite);
  }
  return weich((1 - r2) / .56) * weich(rand / 1.25);
}

export const dorfhalm = (zug: number) => halmM[0] + (halmM[1] - halmM[0]) * zug;

/** Kleine Horste unterbrechen den breiten Wuchszug der Bergwiese. */
export function dorfwiesenzug(x: number, z: number, zug: number) {
  const horst = wertrauschen(.82 * x, .82 * z, dorf.muster.saat);
  return weich((.46 * zug + .54 * horst - .24) / .52);
}

/** Unmittelbar am Haus bleibt die Traufe trocken. An der Tropflinie
 * stehen zwischen trockenen Büscheln schon hohe Halme. Setzung in m. */
export function dorfsaum(wand: number, zug: number) {
  return weich((wand - .15) / (1.55 - .58 * zug));
}

/** Gleiche Außengrenze für die Karten der Bergwiese. Der Standort im
 * 1-m-Feld entscheidet weiterhin, ob überhaupt ein Halm wachsen darf. */
export const DORFWIESEN_RAND_GLSL = DORFWIESE_AN ? `
  vec2 hofOrt = (ort - vec2(${mitte.join(',')})) / vec2(${radienM.join(',')});
  vDorfwiese = 1. - smoothstep(.44, 1., dot(hofOrt, hofOrt));` : '';

/** Die Dolde ist auf den Werkstatthof beschränkt. Die Artenwahl im übrigen Tal bleibt gleich. */
export const WIESENNETZE: readonly Wiesenart[] = DORFWIESE_AN ? [...WIESENARTEN, 'wildeMoehre'] : WIESENARTEN;
export const DORFWIESE = DORFWIESE_AN ? { anteil: dorfwiesenAnteil, zug: dorfwiesenzug, radius: Math.max(...radienM) } : undefined;
