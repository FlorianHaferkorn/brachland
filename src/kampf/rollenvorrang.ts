/** Eine bereits verwendete Landeeingabe hat Vorrang vor Rolle und Schritt am Boden. */
import { BEWEGUNG } from '../spieler/tempo.js';

export type Rollenzustand = {
  landung: boolean;
  druck: () => number;
  verbrauche: (zeit: number) => void;
  /** Bis zur Auswertung durch den Kampf, auch im Bild des Loslassens. */
  warteblick?: () => number | undefined;
  wartetImStand?: boolean;
};

/** Eine neuere Eingabe in der Luft bleibt für die nächste Landung verfügbar. */
export function restlicherRollendruck(aktuell: number, verwendet: number): number {
  return aktuell === verwendet ? -Infinity : aktuell;
}

/** Derselbe Adressschalter wie in aufnahmen.ts, ohne die Clip-Lader in der Eingabe. */
export const KIMODO_EINGABE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kimodo') === '1';

export type Ausweichen = 'schritt' | 'rolle';
export type Ausweichdruck = { code: string; seit: number; blick?: number } | null;
export type Ausweichwechsel = { art: 'druck' | 'los'; code: string } | { art: 'bild' | 'abbruch' };

/** Bis `haltBis` (m/s) gilt auch der eben begonnene Antritt als Stand: Richtung und K kommen fast
 * gleichzeitig, sonst dreht der Gang die Figur vor dem Schritt weg. Einen laufenden Gang nicht abbremsen. */
export function ausweichhalt(tempo: number, blick?: number): boolean {
  return blick !== undefined && tempo < BEWEGUNG.schritt.haltBis;
}

/** Druck und Bildzeit in ms, Halteschwelle aus den Bewegungsdaten in s.
 * Das Loslassen kann vor dem ersten Bild nach Überschreiten der Schwelle eintreffen. */
export function ausweichtaste(druck: Ausweichdruck, wechsel: Ausweichwechsel, jetzt: number, schwelle?: number, blick?: number):
    { druck: Ausweichdruck; aktion?: Ausweichen; blick?: number } {
  if (wechsel.art === 'abbruch') return { druck: null };
  if (wechsel.art === 'druck') {
    if (druck) return { druck };
    if (schwelle === undefined) return { druck: null, aktion: 'rolle' };
    return { druck: { code: wechsel.code, seit: jetzt, blick } };
  }
  if (!druck || (wechsel.art === 'los' && wechsel.code !== druck.code)) return { druck };
  if (jetzt >= druck.seit + 1000 * (schwelle ?? 0)) return { druck: null, aktion: 'rolle' };
  return wechsel.art === 'los' ? { druck: null, aktion: 'schritt', blick: druck.blick } : { druck };
}
