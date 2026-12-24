/**
 * BRACHLAND — Gehgrenze und Klettern: ab wann eine Wand eine Wand ist. Rein, ohne three.js, damit die Regel einen Test hat.
 *
 * **D954:** Die Gehgrenze lag bei 40°, Felsplatten stehen erst ab 41° (`KLIPPE_AB_GRAD` in `world/klippen.ts`). In der Lücke
 * griff die Figur an blankem Wiesenhang nach einer Wand, die es nicht gibt: Vor der Felsmulde (Œntal, x −788,3 / z 585, 40,6°)
 * fiel sie bei gehaltenem W für 0,75 s von Laufschritt auf 0,55 m/s. Jetzt sind beide Grenzen gleich.
 */
/** Steiler geht es zu Fuss nicht mehr. Gleich `KLIPPE_AB_GRAD`: Wo eine Felsplatte steht, wird geklettert, und nur da. */
export const GEHEN_MAX_GRAD = 41;
export const STEIGUNG_MAX = Math.tan(GEHEN_MAX_GRAD * Math.PI / 180);
/** Erst ab dieser Stufe voraus wird gegriffen, darunter steigt man einfach hoch. */
export const KLETTER_STUFE = 0.9;
/** Einmal am Fels, bleibt sie dran, bis sie so weit über der Kante ist. Sonst bricht der Aufstieg an jedem Absatz ab. */
const LOSLASSEN = -0.25;

/** Liegt voraus eine Wand zum Klettern? `steigung` und `stufe` über die Tastweite gemessen. */
export const wandVoraus = (klettert: boolean, steigung: number, stufe: number): boolean =>
  steigung > STEIGUNG_MAX && stufe > (klettert ? LOSLASSEN : KLETTER_STUFE);
