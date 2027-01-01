/**
 * BRACHLAND — Wer hält sich im Durchlass auf den Beinen? (D1821, nur mit `?flut=1&welslang=1`)
 *
 * Vorlage: Gefahrenzonen für Menschen im Hochwasser werden nach Wassertiefe mal Tempo eingeteilt (Arrighi u. a. 2017, HESS 21, 515, Abschnitt 1 und 5). Übernommen ist dieses Mass.
 * Der Grenzwert 1 m²/s ist eine Setzung der Leitung (01.01.2027), kein Messwert; Körpergrösse und Gewicht bleiben aussen vor. Darüber trägt die Strömung die Figur mit, ohne Schaden.
 * Menge und Pegel kommen aus `flutpegel.ts`, Breite und Tempo aus `durchfluss.ts`: keine feste Zeit, keine unsichtbare Wand.
 * Kein eigener Zustand: Nach dem Laden eines Siegs läuft nur der Bach, dann ist der Weg sofort frei.
 */
import { LAUF, laufbreite, laufspiegel } from './durchfluss.js';
import { FELDSTROM, FLUTPEGEL } from './flutpegel.js';
import { bettmitte } from './welsbruch.js';

/** Tiefe mal Tempo in m²/s, ab der niemand mehr steht, und die Tiefe, ab der die Figur schwimmt und keinen Halt mehr hat (wie `SCHWIMMEN_AB`). */
export const HALT = { grenze: 1, schwimmt: 1.35, spuerbar: .1 } as const;
/** Hier beginnt das Feld; davor läuft das Wasser aus dem See von allen Seiten zusammen. */
const MUND = -1.4;

/** Abfluss je Meter Breite im mittleren Feld, das ist Tiefe mal Tempo. */
export const durchlasslast = (): number => FELDSTROM[1] / (2 * LAUF.halb);
/** Kommt ein Mensch zu Fuss durch das mittlere Feld? */
export const durchlassBegehbar = (): boolean => durchlasslast() < HALT.grenze;

/**
 * Trägt die Strömung die Figur? `x`, `y`, `z` im Raum des Modells (Mitte des Durchlasses auf dem vollen Spiegel, x nach Osten ins Tal), `tief`: Wasser am Ort laut Gelände.
 * Schreibt das Tempo des Wassers nach `aus` [Osten, Süden] in m/s.
 */
export function durchlassstrom(x: number, y: number, z: number, tief: number, aus: [number, number]): boolean {
  aus[0] = aus[1] = 0;
  const menge = FELDSTROM[1], pegel = -FLUTPEGEL[1]; if (durchlassBegehbar() || x > LAUF.bis || x < -30 || Math.abs(z) > 30) return false;
  if (x < MUND) {
    // Im See: Halbkreis um den Mund, über die Höhe des Wassers an der Schwelle. Am flachen Ufer zählt die eigene Tiefe.
    const H = Math.max(.3, pegel - LAUF.schwelle), r = Math.hypot(x - MUND, z), v = menge / (Math.PI * Math.max(r, LAUF.halb * 2 / Math.PI) * H);
    if (tief < .05 || (tief >= HALT.schwimmt ? v < HALT.spuerbar : v * tief < HALT.grenze)) return false;
    aus[0] = (MUND - x) / r * v; aus[1] = -z / r * v; return true;
  }
  const mitte = x > 0 ? bettmitte(x) : 0, halb = laufbreite(x), quer = (z - mitte) / halb, { y: spiegel, v } = laufspiegel(x, pegel, menge);
  if (Math.abs(quer) > 1 || y > spiegel - .1) return false;
  const neigung = x > .7 ? quer * .24 + (bettmitte(x + .5) - bettmitte(x - .5)) : 0, l = Math.hypot(1, neigung); aus[0] = v / l; aus[1] = v * neigung / l; return true;
}
