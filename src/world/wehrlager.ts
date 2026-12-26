/**
 * D843: Wo ein grosser Fisch im Bach liegen kann. Der Regentenort nennt nur einen Punkt; der Bach ist dort rund vier Meter
 * breit, der Wels knapp neun Meter lang. Gesucht ist die Lage, in der sein Bauch am wenigsten in die Ufer ragt.
 * Der Kopf zeigt zum höheren Ende des Betts, also gegen die Strömung.
 * D1028: Im Staubecken steht das Wasser. Dort sucht er weiter, findet die ausgewühlte Rinne, und `kopf` nennt den Zulauf.
 */
export interface Wehrlager { x: number; z: number; /** Drehung um y; der Blick geht nach −Z. */ drehung: number }

/** Halbe Länge, halbe Breite mit Luft für die Arme (der Rumpf misst ±0,65 m), dahinter die Proben längs der Achse. */
const L0 = 4.4, B0 = 1.1, PROBEN = [-1, -.72, -.45, -.2, 0, .2, .45, .72, 1];

/** Mittlere Höhe des Grunds unter dem Rumpf. Das Quadrat über der tiefsten Stelle straft einzelne Uferstösse. */
function auflast(hoeheAn: (x: number, z: number) => number, x: number, z: number, w: number, LANG: number, BREIT: number) {
  const s = Math.sin(w), c = Math.cos(w), h: number[] = [];
  for (const p of PROBEN) for (const q of [-1, 0, 1]) h.push(hoeheAn(x + s * p * LANG + c * q * BREIT, z + c * p * LANG - s * q * BREIT));
  const tief = Math.min(...h);
  return tief + h.reduce((a, b) => a + (b - tief) + (b - tief) ** 2, 0) / h.length;
}

/** Sucht im Umkreis von `weit` Metern erst grob, dann um den besten Fund herum fein. `groesse`: Massstab des Tiers. */
export function wehrlager(hoeheAn: (x: number, z: number) => number, x0: number, z0: number, weit = 3, kopf?: readonly [x: number, z: number], groesse = 1): Wehrlager {
  const LANG = L0 * groesse, /* Der Rumpf wächst mit, die Luft daneben kaum: Sonst rückte er von der Kiesbank ab. */ BREIT = B0 + .65 * (groesse - 1) * .9, last = (h: typeof hoeheAn, x: number, z: number, w: number) => auflast(h, x, z, w, LANG, BREIT);
  let bester = { x: x0, z: z0, w: 0, l: last(hoeheAn, x0, z0, 0) };
  const suche = (mx: number, mz: number, mw: number, r: number, dr: number, a: number, da: number) => {
    for (let i = -r; i <= r + 1e-6; i += dr) for (let j = -r; j <= r + 1e-6; j += dr) for (let k = -a; k < a - 1e-6; k += da) {
      const l = last(hoeheAn, mx + i, mz + j, mw + k);
      if (l < bester.l) bester = { x: mx + i, z: mz + j, w: mw + k, l };
    }
  };
  // Weiter draussen in grösseren Schritten: Eine Rinne, in die er passt, ist breiter als ein Bach.
  const schritt = weit > 3 ? 1.5 : 1;
  suche(x0, z0, 0, weit, schritt, Math.PI / 2, Math.PI / 18);
  suche(bester.x, bester.z, bester.w, schritt / 2, .25, Math.PI / 18, Math.PI / 90);
  // +Z ist der Schwanz: Liegt dort der höhere Grund (oder der Zulauf), wendet er.
  const s = Math.sin(bester.w) * LANG, c = Math.cos(bester.w) * LANG;
  const wende = kopf ? (kopf[0] - bester.x) * s + (kopf[1] - bester.z) * c > 0 : hoeheAn(bester.x + s, bester.z + c) > hoeheAn(bester.x - s, bester.z - c);
  return { x: bester.x, z: bester.z, drehung: bester.w + (wende ? Math.PI : 0) };
}

/**
 * D1025, D1028: Höhe seines Ursprungs. Ein Wels hängt im Wasser, er steht nicht auf dem Bett: Im tiefen Becken bestimmt der
 * Spiegel die Höhe, im flachen Bach begrenzt sie das Bett. `auflage` ist der Ursprung über dem Bett, wenn der Bauch aufliegt,
 * `schwimmt` der Ursprung über dem Spiegel, wenn er frei liegt; `taucht` senkt ihn, soweit das Bett es zulässt.
 */
export interface Tiefgang { auflage: number; schwimmt: number }
/**
 * D1313: Massstab der feinen Fassung im Staubecken, 15 statt 8,8 m lang. In Studie 02 liegt der Fisch rund 1,5-mal so weit hinten wie der Mann; an der
 * Augenhöhe über dem Wasser gerechnet ist sein Maul 3,3 m breit. Ganz so gross passt er nicht ins Becken: hier sind es 2,8 m. Im Bach bleibt er, wie er war.
 */
export const WELSGROESSE = 1.7;
export const TIEFGANG: Record<'fein' | 'alt' | 'gross', Tiefgang> = { fein: { auflage: 1.1, schwimmt: .1 }, alt: { auflage: -.2, schwimmt: -1.2 }, /* D1318: Die Unterkante des Mauls liegt im Wasser, die Kinnbarteln hängen hinein. So tief drückt ihn das Gewicht der Arme über Wasser; vorher lag er 30 cm höher. */ gross: { auflage: 1.1 * WELSGROESSE, schwimmt: .02 } };
export const wehrhoehe = (bett: number, spiegel: number, t: Tiefgang, taucht = 0): number => Math.max(bett + t.auflage, spiegel + t.schwimmt - taucht);
/**
 * D1028: Höhe seines Bauchs, die Fusshöhe für den Kampf. Die Trefferprüfung vergleicht Höhen: Auf dem Grund des Beckens läge er
 * mehr als eine Körperhöhe unter der Figur auf der Kiesbank, und keiner träfe den anderen. Im flachen Bach bleibt es das Bett.
 */
export const bauchhoehe = (bett: number, wassertiefe: number, t: Tiefgang = TIEFGANG.fein): number => wehrhoehe(bett, bett + wassertiefe, t) - t.auflage;
