/**
 * BRACHLAND — Was ein Regent gibt und was nicht (D1778, D1803)
 *
 * Der Gleiter liegt beim verhärteten Grathorn am Quelltopf (D391), nicht mehr beim ersten Regenten. Der Lohn eines
 * Regenten ist eine Freigabe für die Klammer: der Flussvater gibt Wasser. Sie folgt aus dem Sieg und wird nicht
 * gespeichert (D56). Sie öffnet die Stahltür unter der Hütte am Wehr (`schieberhaus.ts`, D1808).
 *
 * Nur mit `?regentenlohn=1`, Vorgabe aus. Dann steht auch das Grathorn dort, ohne `?verhaertete=1`. Wer einen Regenten
 * nach der alten Regel besiegt hat, behält den Gleiter: Nur Siege mit dem Schalter stehen in `stand.ohneGleiter`.
 * Zuordnung in `content/regentenlohn.json`. Ohne three.js und React.
 */
import LOHN_ROH from '../../content/regentenlohn.json';
import { Regentenlohn } from '../data/schema.js';
import { gleiterFrei } from '../spieler/gleiten.js';
import { liegtNoch } from './liegende.js';
import { schalterAn } from './schalter.js';
import type { Spielstand } from './spielstand.js';

export const LOHN_AN = schalterAn('regentenlohn');
export const LOHN = Regentenlohn.parse(LOHN_ROH);

interface Lohnstand {
  beutel?: Readonly<Record<string, number>>;
  besiegt?: readonly string[]; gereinigt?: readonly string[]; erloest?: readonly string[];
  ohneGleiter?: readonly string[];
  liegende?: Spielstand['liegende'];
}

/**
 * Der Träger zählt auch ohne Gegenstand: Alte Stände können ihn schon ohne den Schalter besiegt haben. Liegt er noch mit
 * dem Gleiter im Geweih da, zählt er nicht.
 */
export function gleiterNachLohn(regenten: readonly string[], s: Lohnstand): boolean {
  const { gegenstand, von } = LOHN.gleiter;
  return (s.beutel?.[gegenstand] ?? 0) > 0 || (!liegtNoch(s, gegenstand) && [s.besiegt, s.gereinigt, s.erloest].some(l => l?.includes(von)))
    || gleiterFrei(regenten.filter(r => !s.ohneGleiter?.includes(r)));
}

export type Freigabe = Regentenlohn['freigaben'][number]['id'];
/** Freigaben der Klammer aus den besiegten Regenten. */
export const freigaben = (regenten: readonly string[]): Freigabe[] => LOHN.freigaben.filter(f => regenten.includes(f.regent)).map(f => f.id);
