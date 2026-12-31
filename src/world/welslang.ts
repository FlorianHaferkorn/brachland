/**
 * D1781 (`?welslang=1`, nur mit `?flut=1`): Lage des langen Flussvaters im Betonwehr. Er steckt im mittleren Durchlass fest, der Kopf liegt vor der Kiesbank,
 * das Heck auf dem trockenen Kies. Die Körperlinie steht in `tools/tiere/welslang.mjs` (`BAHN`); `tests/welslang.test.ts` prüft beides gegeneinander.
 */
import type { HoehenFeld } from './lod.js';

/** Feld des Wehrs, in dem er steckt (Mitte auf der z-Achse). Dort klemmt kein Treibholz. */
export const WELSFELD = 859;
/** Achse des Leibs über dem Grundriss [nach Osten, nach Süden, halbe Breite] ab Mitte des Durchlasses; wer dagegenläuft, bleibt stehen. Kopf und Vorderleib sperrt der Kampfkörper. */
export const LEIBSPERREN: readonly (readonly [number, number, number])[] = [
  [-7.6, 3.75, 1.5], [-6.3, 2.8, 1.5], [-5, 1.95, 1.5], [-3.7, 1.3, 1.6], [-2.4, .7, 1.8], [-1.2, .3, 2], [0, 0, 2.2], [1.7, -.12, 2], [3.2, -.05, 1.7], [4.7, .25, 1.6], [6.4, .9, 1.35], [7.5, 1.4, 1.15], [8.6, 1.85, .95], [9.4, 2.1, .8], [10.2, 2.35, .65], [11, 2.5, .5], [11.6, 2.54, .4], [12.2, 2.55, .3], [12.7, 2.53, .25], [13.2, 2.5, .25]];

/** Ursprung des Modells: Mitte des Durchlasses auf dem Spiegel. Ohne Wehr und Flut `null`. */
export function welslager(feld: HoehenFeld): [x: number, y: number, z: number] | null {
  const b = feld.staubecken, W = b?.plan.wehr; if (!b || !W?.felder.includes(WELSFELD)) return null;
  return [b.plan.damm.linie[0][0], b.spiegel, WELSFELD];
}
export const leibsperren = ([x, , z]: readonly [number, number, number]): [number, number, number][] => LEIBSPERREN.map(([dx, dz, r]) => [x + dx, z + dz, r]);
