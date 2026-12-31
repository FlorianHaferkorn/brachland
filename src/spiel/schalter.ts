/**
 * BRACHLAND — Schalter aus der Adresszeile
 *
 * Bewusst ohne Importe: `start.ts` lädt den Spielstand, bevor die Adresse auf seine Region umgestellt ist.
 * Was dabei mitgeladen wird, darf `region.ts` nicht anfassen, sonst bleibt es beim Œntal (D827).
 *
 * Nicht verwechseln: `figur/schalter.ts` regelt nur die Einstellung `figurfein`, `scenes/abschalter.ts` nur die Messgruppen (`?aus=`).
 */

/** Steht dieser Schalter in der Adresse auf 1? Für Regionen, die noch nicht freigegeben sind (ADR-0023). */
export const schalterAn = (schalter: string, suche: string = typeof location === 'undefined' ? '' : location.search): boolean =>
  new URLSearchParams(suche).get(schalter) === '1';

/** Gegenstück für Vorgaben: an, solange die Adresse den Schalter nicht auf 0 stellt (D1363). */
export const vorgabeAn = (schalter: string, suche: string = typeof location === 'undefined' ? '' : location.search): boolean =>
  new URLSearchParams(suche).get(schalter) !== '0';
