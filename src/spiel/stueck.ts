/**
 * BRACHLAND — Das Stück „Der Eimer“ (D809)
 *
 * Der Wolf der Felsmulde greift an, was nicht zum neuen Land gehört. Die Magd hat er vorbeigelassen. Der Ausgang wird
 * aus dem Spielstand abgeleitet, gespeichert wird nichts Eigenes. Hinter `?stueck=1`. Rein, ohne three.js und React.
 */
import type { Stueck } from '../data/schema.js';

export type Stueckausgang = 'getoetet' | 'gereinigt' | 'umgangen';
export interface Stueckstand {
  besiegt: readonly string[];
  gereinigt?: readonly string[];
  fragmente: readonly string[];
  auftraege?: Readonly<Record<string, string>>;
  /** Gedächtnis der Bewohner (D863); hier zählt nur, an welchem Tag etwas geschah. */
  bewohner?: { je: Readonly<Record<string, { merker: Readonly<Record<string, number>> }>> };
}

export const stueckAktiv = (suche: string): boolean => new URLSearchParams(suche).get('stueck') === '1';

/** `null`, solange weder über den Wolf entschieden noch der Eimer gefunden ist. */
export function stueckausgang(s: Stueck, stand: Stueckstand): Stueckausgang | null {
  if (stand.gereinigt?.includes(s.wolf.id)) return 'gereinigt';
  if (stand.besiegt.includes(s.wolf.id)) return 'getoetet';
  return s.auftrag.ziel.art === 'finde' && stand.fragmente.includes(s.auftrag.ziel.fragment) ? 'umgangen' : null;
}

/** Was ein Bewohner nach der Rückkehr sagt. Wer zum Ausgang nichts zu sagen hat, behält seinen Ortstext. */
export function stueckstimme(s: Stueck, stand: Stueckstand, ort: string, tag: number): string | undefined {
  const ausgang = stueckausgang(s, stand), stimme = s.rueckkehr[ort];
  if (!ausgang || !stimme) return undefined;
  const erst = ausgang === 'getoetet' ? stimme.getoetetErstNach : undefined;
  if (erst) {
    const t = stand.bewohner?.je[erst.bei]?.merker[erst.merker];
    if (t === undefined || Math.floor(t) >= Math.floor(tag)) return undefined;
  }
  return stimme[ausgang];
}

/** Hat der Spieler die Mulde nach der Entscheidung verlassen? Vor seinen Augen wechselt oder erscheint kein Tier. */
export function muldeVerlassen(s: Stueck, stand: Stueckstand, abstandZurMulde: number): boolean {
  const ausgang = stueckausgang(s, stand);
  return (ausgang === 'gereinigt' || ausgang === 'getoetet')
    && (stand.auftraege?.[s.auftrag.id] === 'abgeholt' || abstandZurMulde >= s.wolf.folgtAb);
}

export interface Stuecktier { id: string; kreatur: string; stufe: number; ort: [number, number]; blick: number }

/**
 * Wer wo steht. Der Gereinigte folgt dem Träger der Klammer an den Bach. Ist der Wolf tot, hält niemand mehr auf, was von
 * oben kommt. Den Toten selbst nimmt die Szene über `besiegt` heraus.
 */
export function stuecktiere(s: Stueck, stand: Stueckstand, verlassen: boolean): Stuecktier[] {
  const { id, kreatur, stufe, mulde, bach } = s.wolf, ausgang = stueckausgang(s, stand);
  const wolf = { id, kreatur, stufe, ...(verlassen && ausgang === 'gereinigt' ? bach : mulde) };
  return verlassen && ausgang === 'getoetet' ? [wolf, ...s.nachTod] : [wolf];
}
