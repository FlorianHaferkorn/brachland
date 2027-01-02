/** Stammstück Rohrgeländer für Wehr (D1786) und Hauspodest (D1859). Eigene Datei, damit Häuser nicht das ganze Wehr laden. */
import { mulberry } from './wandschaden.js';
import type { P } from './wehrbau.js';

const misch = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Stammstück Rohrgeländer: Pfosten und zwei Holme als Rohr, einzelne verbogen, abgerissen oder fehlend. `boden(z)`: Höhe des Stegs, `null` heisst weggebrochen. */
export function rohrgelaender(n: { rohr(punkte: readonly P[], r: number, seiten?: number): void }, ab: number, von: number, bis: number, boden: (z: number) => number | null, saat: number) {
  const w = mulberry(saat), zahl = Math.max(1, Math.round(Math.abs(bis - von) / 1.45)); let holm: P[][] = [[], []];
  const lege = () => { for (const h of holm) if (h.length > 1) n.rohr(h, .027, 4); holm = [[], []]; };
  for (let i = 0; i <= zahl; i++) {
    const z = von + (bis - von) * i / zahl, y = boden(z), krumm = w(), schief = (krumm < .22 ? (w() - .5) * .7 : (w() - .5) * .07), hoch = 1.05 - Math.abs(schief) * .35;
    const oben: P = [ab + schief * .6 * Math.sign(ab), (y ?? boden(von)!) + hoch - (y === null ? .5 : 0), z + schief * .5], fuss: P = [ab, (y ?? oben[1]) - .04, z];
    if (y !== null && w() > .08) n.rohr([fuss, oben], .03, 4);
    const fehlt = w() < .1 && i > 1 && i < zahl; if (fehlt) lege();
    for (const [k, t] of [[0, 1], [1, .52]] as const) { const p = misch(fuss, oben, t), vor = holm[k]!.at(-1); if (vor) { const d = misch(vor, p, .5); holm[k]!.push([d[0], d[1] - .05 * w() - (krumm < .22 ? .1 : 0), d[2]]); } if (!(k === 1 && w() < .12)) holm[k]!.push(p); }
  }
  lege();
}
