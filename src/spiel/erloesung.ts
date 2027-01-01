/**
 * BRACHLAND — Nur noch erlösen (D1774, D1802)
 *
 * Regenten, Nebenbosse, Verhärtete und Tiere mit Befall Stufe 3 lassen sich nicht mehr retten. Die Marke löst das
 * Geflecht, das Tier wird ruhig und stirbt. Griff, Dauer, Ladung und Reinkultur bleiben dieselben wie beim Reinigen.
 * Tiere der Stufen 1 und 2 rettet sie weiter. Nebenbosse sind heute Verhärtete an festen Plätzen (`verhaertete.ts`).
 *
 * Gebucht wird an einer Stelle (`bucheErloesung`). Als was Erlösen zählt, steht in `content/erloesen.json`
 * (`zaehltAls`), an wem die Marke wächst, in `zaehltFuerLaeuterung`, und was die
 * Mönche zählen, in `zaehltFuerMoenche`. `stand.erloest` nennt jeden Erlösten, gleich wie er zählt, denn er steht nicht mehr
 * in der Welt.
 *
 * Vorgabe seit 01.01.2027 (Flo), `?erloesen=0` zeigt die alte Regel. Lesen gilt immer: Wer den Schalter wieder abstellt, dem bleiben die Erlösten fort.
 * Ohne three.js und React.
 */
import ERLOESEN_ROH from '../../content/erloesen.json';
import { Erloesen, type Ursprung } from '../data/schema.js';
import { vorgabeAn } from './schalter.js';

export const ERLOESEN_AN = vorgabeAn('erloesen');
export const ERLOESEN = Erloesen.parse(ERLOESEN_ROH);
export type Zaehlweise = Erloesen['zaehltAls'];

/** `mutation` zählt ab 0 (`mutationBei`), die Befallstufe ab 1. Eine zweistufige Linie erreicht Stufe 3 nie. */
export interface Erloesungsziel { id: string; mutation: number; ursprung?: Ursprung }

export function nurErloesbar(t: Erloesungsziel, befallen: boolean, an = ERLOESEN_AN): boolean {
  if (!an || !befallen) return false;
  if (t.id.startsWith('verhaertet:')) return true;
  return t.mutation + 1 >= ERLOESEN.abBefallstufe && !(t.ursprung && ERLOESEN.ausgenommen.includes(t.ursprung));
}

interface Listen { gereinigt?: readonly string[]; besiegt?: readonly string[]; erloest?: readonly string[] }
const mit = (liste: readonly string[] = [], id: string): string[] => (liste.includes(id) ? [...liste] : [...liste, id]);

/** Die eine Stelle, an der Erlösen in die Listen kommt. Liefert nur, was sich ändert. */
export function bucheErloesung(s: Listen, id: string, als: Zaehlweise = ERLOESEN.zaehltAls): { erloest: string[]; gereinigt?: string[]; besiegt?: string[] } {
  return { erloest: mit(s.erloest, id),
    ...(als === 'gereinigt' && { gereinigt: mit(s.gereinigt, id) }), ...(als === 'getoetet' && { besiegt: mit(s.besiegt, id) }) };
}

/**
 * Was die Begegnung meldet. `eigen` heißt dort `umgangen`: begegnet, weder geheilt noch getötet. Dass die Mönche
 * es trotzdem zählen, lesen `eingriffe` und `istUnberuehrt` aus `stand.erloest`. Ein eigener Wert im Spielstand
 * wäre für ältere Fassungen des Spiels unlesbar.
 */
export const begegnungsart = (als: Zaehlweise = ERLOESEN.zaehltAls): 'umgangen' | 'gereinigt' | 'getoetet' => (als === 'eigen' ? 'umgangen' : als);
