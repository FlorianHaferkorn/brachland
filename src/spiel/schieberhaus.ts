/**
 * BRACHLAND: Zwei Türen am Wehr (D1786, D1808)
 *
 * Schlüssel Nummer 3 öffnet die Hütte, die Freigabe Wasser der Klammer die Stahltür unten. Keine Tür fragt nach beidem.
 * Beides folgt aus dem gespeicherten Sieg über den Flussvater und wird nicht eigens gemerkt (D56). So kommt auch hinein,
 * wer den Schlüssel liegen ließ oder schon vor dieser Regel gesiegt hat.
 *
 * Der Schlüssel liegt nach dem Sieg beim Fund am Stauwehr und kommt mit ihm in den Beutel. Er hat eine eigene Quittung,
 * denn den Text am Wehr hat man meist schon vor dem Kampf gelesen (Muster `kleiderfunde`).
 *
 * Nur mit `?regentenlohn=1` und `?wehrziel=1` zugleich, Vorgabe aus. Fehlt einer, gibt es weder Tür noch Schlüssel.
 * Ohne three.js und React.
 */
import { z } from 'zod';
import ROH from '../../content/orte/schieberhaus/tuer.json';
import type { Gegenstand } from '../data/schema.js';
import { WEHRZIEL_AN } from '../world/echt.js';
import { nimmFunde } from './funde.js';
import { freigaben, LOHN, LOHN_AN } from './regentenlohn.js';
import { satzfassung } from './saetze.js';
import type { Spielstand } from './spielstand.js';

const Schritt = z.object({ knopf: z.string().min(1).max(24), zurueck: z.string().min(1).max(24) }).strict();
export const SCHIEBERHAUS = z.object({
  id: z.string(), region: z.string(), name: z.string().max(40), fund: z.string(), schluessel: z.string(), freigabe: z.enum(['wasser']),
  zu: z.object({ text: z.string().max(240), knopf: z.string().min(1).max(24) }).strict(),
  huette: Schritt, vorraum: Schritt, kammer: Schritt,
}).strict().parse(satzfassung('content/orte/schieberhaus/tuer.json', ROH));

export const schieberhausAn = (lohn: boolean, wehr: boolean): boolean => lohn && wehr;
export const SCHIEBERHAUS_AN = schieberhausAn(LOHN_AN, WEHRZIEL_AN);

/** Der Regent, dessen Sieg den Schlüssel freigibt: derselbe, der die Freigabe Wasser gibt. */
const WAECHTER = LOHN.freigaben.find(f => f.id === SCHIEBERHAUS.freigabe)!.regent;
type Siegstand = Pick<Spielstand, 'regenten'>;

/** Aussentür. Fragt nach dem Sieg, nicht nach dem Beutel. */
export const huetteOffen = (s: Siegstand, an = SCHIEBERHAUS_AN): boolean => an && s.regenten.includes(WAECHTER);
/** Stahltür mit der blauen Welle. */
export const kammerOffen = (s: Siegstand, an = SCHIEBERHAUS_AN): boolean => an && freigaben(s.regenten).includes(SCHIEBERHAUS.freigabe);

const QUITTUNG = SCHIEBERHAUS.schluessel;
type Schluesselstand = Siegstand & Pick<Spielstand, 'beutel' | 'fragmente' | 'funde'>;
export const schluesselLiegt = (s: Schluesselstand, an = SCHIEBERHAUS_AN): boolean =>
  huetteOffen(s, an) && !s.funde?.includes(QUITTUNG) && !((s.beutel[SCHIEBERHAUS.schluessel] ?? 0) > 0);

/** Nimmt den Schlüssel mit. `null`, solange er nicht daliegt oder der Fund daneben noch nicht gelesen ist. */
export function nimmSchluessel(s: Schluesselstand, waren: ReadonlyMap<string, Pick<Gegenstand, 'traglast' | 'einmalig'>>, an = SCHIEBERHAUS_AN) {
  if (!schluesselLiegt(s, an)) return null;
  return nimmFunde(s, [{ id: SCHIEBERHAUS.fund, quittung: QUITTUNG, fund: { gegenstand: SCHIEBERHAUS.schluessel, menge: 1 } }], waren);
}
