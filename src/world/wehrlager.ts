/**
 * D843: Wo ein grosser Fisch im Bach liegen kann. Der Regentenort nennt nur einen Punkt; der Bach ist dort rund vier Meter
 * breit, der Wels knapp neun Meter lang. Gesucht ist die Lage, in der sein Bauch am wenigsten in die Ufer ragt.
 * Der Kopf zeigt zum höheren Ende des Betts, also gegen die Strömung.
 */
export interface Wehrlager { x: number; z: number; /** Drehung um y; der Blick geht nach −Z. */ drehung: number }

/** Halbe Länge, halbe Breite mit Luft für die Arme (der Rumpf misst ±0,65 m), dahinter die Proben längs der Achse. */
const LANG = 4.4, BREIT = 1.1, PROBEN = [-1, -.72, -.45, -.2, 0, .2, .45, .72, 1];

/** Mittlere Höhe des Grunds unter dem Rumpf. Das Quadrat über der tiefsten Stelle straft einzelne Uferstösse. */
function last(hoeheAn: (x: number, z: number) => number, x: number, z: number, w: number) {
  const s = Math.sin(w), c = Math.cos(w), h: number[] = [];
  for (const p of PROBEN) for (const q of [-1, 0, 1]) h.push(hoeheAn(x + s * p * LANG + c * q * BREIT, z + c * p * LANG - s * q * BREIT));
  const tief = Math.min(...h);
  return tief + h.reduce((a, b) => a + (b - tief) + (b - tief) ** 2, 0) / h.length;
}

/** Sucht im Umkreis von `weit` Metern erst grob, dann um den besten Fund herum fein. */
export function wehrlager(hoeheAn: (x: number, z: number) => number, x0: number, z0: number, weit = 3): Wehrlager {
  let bester = { x: x0, z: z0, w: 0, l: last(hoeheAn, x0, z0, 0) };
  const suche = (mx: number, mz: number, mw: number, r: number, dr: number, a: number, da: number) => {
    for (let i = -r; i <= r + 1e-6; i += dr) for (let j = -r; j <= r + 1e-6; j += dr) for (let k = -a; k < a - 1e-6; k += da) {
      const l = last(hoeheAn, mx + i, mz + j, mw + k);
      if (l < bester.l) bester = { x: mx + i, z: mz + j, w: mw + k, l };
    }
  };
  suche(x0, z0, 0, weit, 1, Math.PI / 2, Math.PI / 18);
  suche(bester.x, bester.z, bester.w, .5, .25, Math.PI / 18, Math.PI / 90);
  // +Z ist der Schwanz: Liegt dort der höhere Grund, wendet er.
  const s = Math.sin(bester.w) * LANG, c = Math.cos(bester.w) * LANG;
  const wende = hoeheAn(bester.x + s, bester.z + c) > hoeheAn(bester.x - s, bester.z - c);
  return { x: bester.x, z: bester.z, drehung: bester.w + (wende ? Math.PI : 0) };
}
