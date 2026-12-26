/** Bestand der Bergwiese (D1461, `?bergwiese=0` schaltet sie ab): welche Pflanze in welcher Zelle steht. Renderfrei, aus fester Saat; derselbe Fleck trägt bei jedem Besuch dieselben Pflanzen. */
import type { Krautstandort } from './hofkraut.js';
import { wertrauschen } from './wandschaden.js';

export const WIESENARTEN = ['rispe', 'altgras', 'schafgarbe', 'salbei', 'klee', 'margerite', 'hahnenfuss'] as const;
export type Wiesenart = (typeof WIESENARTEN)[number];
/** Kantenlänge der Pflanzzelle in Metern; je Zelle steht höchstens eine Pflanze. */
export const WIESENZELLE = .62;
/** Bis hier stehen die Pflanzen; ab `WIESE_NAH` das leichte Netz. */
export const WIESE_WEIT = 34, WIESE_NAH = 11;
/** Der Westwind legt die Wiese, wie im Halmteppich. */
export { WINDRICHTUNG } from '../engine/windphysik.js';

/** Welcher Anteil der Pflanzen in dieser Entfernung noch steht: Zum Rand hin lichtet sich der Bestand, statt als Kante zu enden. */
export const bestandsanteil = (weit: number) => 1 - .82 * weich(9, WIESE_WEIT, weit);

export interface Wiesenpflanze { /** Los für das Ausdünnen, 0 bis 1. */ los: number; art: number; x: number; y: number; z: number; dreh: number; mass: number }

const zufall = (x: number, z: number, k: number) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const weich = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const BLUETEN = WIESENARTEN.slice(2);

/** Höhe der Halme in Zügen quer zum Hang, 0 (kurz) bis 1 (hoch). Hohe Züge tragen Rispen und Altgras. */
export const wuchszug = (x: number, z: number) => weich(.30, .72, .62 * wertrauschen(x * .13 + z * .05, z * .19 - x * .04, 61) + .38 * wertrauschen(x * .47, z * .47, 62));

export function wieseInZelle(ix: number, iz: number, ort: Krautstandort): Wiesenpflanze | null {
  const x = (ix + zufall(ix, iz, 1)) * WIESENZELLE, z = (iz + zufall(ix, iz, 2)) * WIESENZELLE, los = zufall(ix, iz, 3), zug = wuchszug(x, z);
  // Blüten wachsen in Gruppen: Je Art ein eigenes Fleckmuster von zwei bis fünf Metern, dazwischen stehen nur einzelne.
  let art = -1, best = 0;
  BLUETEN.forEach((_, k) => { const f = weich(.68, .82, wertrauschen(x * .31 + k * 37.3, z * .31 - k * 19.1, 70 + k)); if (f > best) { best = f; art = k + 2; } });
  // Im kurzen Gras kommen sie zum Licht, im hohen Zug werden sie überwachsen.
  best *= 1 - .7 * zug;
  if (los > .78 * best) {
    const rest = (los - .78 * best) / Math.max(.01, 1 - .78 * best);
    if (rest < .035 + .15 * zug * zug) art = 1; else if (rest < .10 + .52 * zug) art = 0; else return null;
  }
  if (ort.biom(x, z) !== 'wiese' || ort.wandabstand(x, z) < .5) return null;
  // Am Pfad knickt der Tritt alles Hohe.
  const r = WIESENARTEN[art] === 'klee' ? .15 : .55;
  if (ort.belegt(x, z) || ort.belegt(x + r, z) || ort.belegt(x - r, z) || ort.belegt(x, z + r) || ort.belegt(x, z - r)) return null;
  // Gemähte Wiesen tragen kaum Überständer.
  const aufgabe = ort.aufgabe(x, z);
  if (zufall(ix, iz, 4) > .35 + .65 * aufgabe) return null;
  return { los: zufall(ix, iz, 7), art, x, y: ort.hoehe(x, z), z, dreh: (zufall(ix, iz, 5) - .5) * (art < 2 ? 1.5 : 6.283), mass: (.72 + .5 * zufall(ix, iz, 6)) * (art < 2 ? .82 + .3 * zug : 1) };
}
