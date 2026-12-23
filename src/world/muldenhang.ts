/**
 * BRACHLAND — Verbuschter Hang über der Felsmulde (D755)
 *
 * Der Weideabhang im Westen der Mulde stand als glatte grüne Fläche hinter Mauer und Becken. Seit Jahren mäht dort
 * niemand: Sträucher kommen zuerst und in Gruppen, dazwischen junge Buchen. Die Freihaltung des Bauwerks sperrt den
 * Hang für den gestreuten Bestand, deshalb steht er hier als eigene Liste mit eigenem Zufallsstrom.
 * Die Sonne kommt am Ort von Süden (Azimut 194°), die Schatten fallen am Hang nach Norden und nicht in die Mulde.
 */
import { MULDENSTOFF_AN } from './echt.js';
import { blenderBaum, mulberry, variantenZahl, type PropInstanz } from './props.js';

export const MULDENHANG_AN = MULDENSTOFF_AN;
/** Mitte der Mulde und der Kreis, der begehbar und frei bleibt, in Metern. */
export const MULDE = { x: -800, z: 600, frei: 25 };
const GRUPPEN = 46;

export function muldenhang(hoeheAn: (x: number, z: number) => number, frei: (x: number, z: number) => boolean = () => true): PropInstanz[] {
  const wurf = mulberry(755), liste: PropInstanz[] = [];
  for (let gruppe = 0; gruppe < GRUPPEN; gruppe++) {
    // Zum Muldenrand hin dichter: Dort ist der Hang am steilsten und wurde zuerst aufgegeben.
    const gx = -823 - 82 * wurf() ** 1.3, gz = 540 + 112 * wurf();
    const mitBuche = wurf() < .5 && gx < -836;
    for (let k = 0, zahl = 3 + Math.floor(wurf() * 4); k < zahl; k++) {
      const winkel = wurf() * 2 * Math.PI, weit = .5 + 3.6 * wurf();
      const x = gx + Math.cos(winkel) * weit, z = gz + Math.sin(winkel) * weit;
      const art = mitBuche && k < 2 ? 'laubbaum' as const : 'busch' as const;
      const variante = Math.floor(wurf() * variantenZahl(art)), drehung = wurf() * 2 * Math.PI, wuchs = wurf();
      if (Math.hypot(x - MULDE.x, z - MULDE.z) < MULDE.frei || !frei(x, z)) continue;
      const skalierung = art === 'busch' ? .4 + .85 * wuchs : (5 + 5 * wuchs) / (blenderBaum('buche', variante, 'nah')?.hoehe ?? 12);
      liste.push({ art, variante, drehung, skalierung, position: [x, hoeheAn(x, z) - .05, z] });
    }
  }
  return liste;
}
