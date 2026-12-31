/**
 * D1781 (`?welslang=1`, nur mit `?flut=1`): Lage des langen Flussvaters im Betonwehr. Er steckt im mittleren Durchlass fest, der Kopf liegt vor der Kiesbank,
 * das Heck auf dem trockenen Kies. Die Körperlinie steht in `tools/tiere/welslang.mjs` (`BAHN`); `tests/welslang.test.ts` prüft beides gegeneinander.
 */
import type { HoehenFeld } from './lod.js';

/** Feld des Wehrs, in dem er steckt (Mitte auf der z-Achse). Dort klemmt kein Treibholz. */
export const WELSFELD = 859;
/** Achse des Leibs über dem Grundriss [nach Osten, nach Süden, halbe Breite] ab Mitte des Durchlasses; wer dagegenläuft, bleibt stehen. Kopf und Vorderleib sperrt der Kampfkörper. */
export const LEIBSPERREN: readonly (readonly [number, number, number])[] = [
  [-7.6, 3.75, 1.5], [-6.3, 2.8, 1.5], [-5, 1.95, 1.5], [-3.7, 1.3, 1.4], [-2.4, .7, 1.4], [-1.2, .3, 1.4], [0, 0, 1.4], [1.7, -.15, 1.3], [3.2, -.15, 1.2], [4.5, .1, 1.1], [6.2, .7, .9], [7.4, 1.15, .7], [8.5, 1.55, .55], [9.2, 1.68, .5], [9.8, 1.75, .45], [10.4, 1.85, .4], [11, 1.9, .35], [11.5, 1.86, .3], [12, 1.75, .3], [12.5, 1.65, .25], [13, 1.5, .25]];

/** Ursprung des Modells: Mitte des Durchlasses auf dem Spiegel. Ohne Wehr und Flut `null`. */
export function welslager(feld: HoehenFeld): [x: number, y: number, z: number] | null {
  const b = feld.staubecken, W = b?.plan.wehr; if (!b || !W?.felder.includes(WELSFELD)) return null;
  return [b.plan.damm.linie[0][0], b.spiegel, WELSFELD];
}
export const leibsperren = ([x, , z]: readonly [number, number, number]): [number, number, number][] => LEIBSPERREN.map(([dx, dz, r]) => [x + dx, z + dz, r]);
