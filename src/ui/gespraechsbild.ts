/**
 * BRACHLAND — Das Gesprächsfenster verdeckt niemanden (D825)
 *
 * Das Fenster bleibt, wo es ist. Stattdessen rückt das Bild zur Seite, bis Gegenüber und Begleiter daneben liegen
 * (Objektivverschiebung, keine Drehung); reicht das nicht, zieht es leicht auf. Hier nur die Rechnung, in Bildpunkten und ohne three.js.
 */

/** Waagerechte Ausdehnung einer Figur im unverschobenen Bild. */
export interface Spanne { von: number; bis: number }

/** Luft zwischen Figur und Fenster oder Bildrand. */
const RAND = 12;
/** Weiter als so (Anteil der Bildbreite) rückt das Bild nie. */
const HOECHSTENS = 0.3;
/** So weit zieht das Bild höchstens auf, wenn Rücken allein nicht reicht. */
export const WEITE_HOECHSTENS = 1.25;

/**
 * Wie weit das Bild aufgezogen wird (1 = gar nicht), damit alle nebeneinander in den freien Streifen passen.
 * Reicht auch das Weiteste nicht, bleibt das Bild, wie es ist, und `bildversatz` lässt die Unwichtigsten weg.
 */
export function bildweite(breite: number, fenster: { links: number; rechts: number }, figuren: readonly Spanne[]): number {
  if (!figuren.length) return 1;
  const frei = (fenster.links + fenster.rechts > breite ? fenster.links : breite - fenster.rechts) - 2 * RAND;
  const gesamt = Math.max(...figuren.map(f => f.bis)) - Math.min(...figuren.map(f => f.von));
  // Eine Spur mehr als nötig, damit der Vergleich in `bildversatz` nicht an der Rundung scheitert.
  const noetig = gesamt / Math.max(1, frei) * 1.001;
  return noetig <= WEITE_HOECHSTENS ? Math.max(1, noetig) : 1;
}

/** Wo eine Figur liegt, nachdem das Bild um seine Mitte aufgezogen wurde. */
export function aufgezogen(breite: number, f: Spanne, weite: number): Spanne {
  return { von: breite / 2 + (f.von - breite / 2) / weite, bis: breite / 2 + (f.bis - breite / 2) / weite };
}

/**
 * Versatz in Bildpunkten: Positiv rückt das Bild nach links. `figuren` in der Reihenfolge ihrer Wichtigkeit, die
 * erste ist das Gegenüber. Passen nicht alle neben das Fenster, fallen die letzten weg.
 */
export function bildversatz(breite: number, fenster: { links: number; rechts: number }, figuren: readonly Spanne[]): number {
  if (!figuren.length) return 0;
  const fensterRechts = fenster.links + fenster.rechts > breite;
  const [a, b] = fensterRechts ? [RAND, fenster.links - RAND] : [fenster.rechts + RAND, breite - RAND];
  const grenze = breite * HOECHSTENS, klemme = (x: number) => Math.max(-grenze, Math.min(grenze, x));
  for (let n = figuren.length; n > 0; n--) {
    const dabei = figuren.slice(0, n);
    const von = Math.min(...dabei.map(f => f.von)), bis = Math.max(...dabei.map(f => f.bis));
    // Erlaubt ist jeder Versatz, bei dem alles im freien Streifen liegt; der kleinste davon.
    const min = bis - b, max = von - a;
    if (min <= max && min <= grenze && max >= -grenze) return klemme(Math.max(min, Math.min(max, 0)));
  }
  // Selbst das Gegenüber passt nicht: wenigstens vom Fenster weg.
  const f = figuren[0];
  return klemme(fensterRechts ? Math.max(0, f.bis - b) : Math.min(0, f.von - a));
}
