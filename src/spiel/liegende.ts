/**
 * BRACHLAND — Erlöste, die etwas tragen, bleiben liegen (D1802, D1803)
 *
 * Wer erlöst wird, ist tot und verschwindet aus der Welt. Trägt das Tier etwas (den Gleiter am Quelltopf, das Bündel der
 * Spielfigur), bleibt es liegen, bis alles genommen ist. Der Eintrag steht im Spielstand: Weggehen, Rasten und Laden
 * ändern nichts daran. Getötete und Gereinigte geben ihren Lohn wie bisher sofort.
 *
 * Erlöst wird, solange nicht `?erloesen=0` gilt. Lesen gilt immer: Wer den Schalter abstellt, findet das Tier noch dort.
 * Gezeichnet wird es in `kampf/Liegende.tsx`. Ohne three.js und React.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import { anzahl, packe, traegtBuendel, type Bestand } from './buendel.js';
import type { Spielstand } from './spielstand.js';

export interface Liegender {
  id: string; region: string; kreatur: string;
  x: number; z: number; blick: number;
  /** Was es noch trägt, nie leer. */
  inhalt: Record<string, number>;
}
type Stand = Partial<Pick<Spielstand, 'liegende'>>;
type Ort = { region: string; x: number; z: number };

/** Legt den Erlösten hin, wenn er etwas trägt. `lohn` ist, was er ohnehin gibt; ein Bündel nimmt er vom Rücken dazu. */
export function legeHin<S extends Pick<Spielstand, 'buendel' | 'reviere' | 'liegende'>>(
  s: S, tier: Omit<Liegender, 'inhalt'>, zeit: number, lohn: Record<string, number> = {}): S {
  const n = traegtBuendel(s, tier, zeit), inhalt = { ...lohn };
  for (const [g, m] of Object.entries(s.buendel?.[n]?.inhalt ?? {})) inhalt[g] = (inhalt[g] ?? 0) + m;
  if (!anzahl(inhalt)) return s;
  const { id, region, kreatur, x, z, blick } = tier;
  return { ...s, ...(n >= 0 && { buendel: s.buendel!.filter((_, i) => i !== n) }),
    liegende: [...s.liegende ?? [], { id, region, kreatur, x, z, blick, inhalt }] };
}

/** Der nächste Erlöste, bei dem noch etwas zu nehmen ist. */
export function naechsterLiegender(s: Stand, ort: Ort, bis: number = OEKONOMIE_ROH.tod.aufhebenM): Liegender | null {
  let beste: Liegender | null = null;
  for (const l of s.liegende ?? []) {
    const d = Math.hypot(l.x - ort.x, l.z - ort.z);
    if (l.region === ort.region && d <= bis) { bis = d; beste = l; }
  }
  return beste;
}

/** Nimmt, was in den Beutel passt. Der Rest bleibt am Tier. `null`, wenn nichts da ist oder nichts passt. */
export function nimmVomLiegenden(s: Pick<Spielstand, 'beutel' | 'liegende'>, ort: Ort, gegenstaende: Bestand):
  { stand: Pick<Spielstand, 'beutel' | 'liegende'>; genommen: Record<string, number> } | null {
  const l = naechsterLiegender(s, ort);
  if (!l) return null;
  const { beutel, rest, genommen } = packe(l.inhalt, s.beutel, gegenstaende);
  if (!anzahl(genommen)) return null;
  return { genommen, stand: { beutel, liegende: s.liegende!.flatMap(x => x !== l ? [x] : anzahl(rest) ? [{ ...x, inhalt: rest }] : []) } };
}

/** Trägt noch ein Erlöster diesen Gegenstand? Dann hat ihn die Spielfigur nicht. */
export const liegtNoch = (s: Stand, gegenstand: string): boolean => !!s.liegende?.some(l => (l.inhalt[gegenstand] ?? 0) > 0);
