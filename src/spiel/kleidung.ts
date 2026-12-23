/**
 * BRACHLAND — Kleidung (D906): ein Platz, jedes Stück mit Preis
 *
 * Die Stücke und ihre Werte stehen seit D393 in `content/gegenstaende/` (Art `zeug`), nur tragen konnte sie niemand.
 * Hier steht, was getragen wird und was davon der Kampf versteht. Werte, die noch nichts lesen (`funkeLadezeit`,
 * `bemerktAbstand`), zählen nicht als Wirkung: Ein Stück, das nur daraus besteht, bietet niemand an.
 *
 * Alle Werte sind Anteile: −0,15 heißt 15 % weniger. Reines Modul ohne three.js und React.
 */
import type { Gegenstand } from '../data/schema.js';
import { schalterAn } from './region.js';
import type { Spielstand } from './spielstand.js';

export const KLEIDUNG_AN = schalterAn('kleidung');

/** Faktoren für den Kampf, 1 = unverändert. `griff` gilt für das Mehr an Schaden, solange die Marke aufliegt. */
export interface Kleidungswerte { schaden: number; erholung: number; griff: number;
  /** D908: Zuschlag aus Dauersuden auf das volle Leben. */ leben?: number;
  /** D910: Was gelernte Techniken am Griff der Marke ändern. */ marke?: { behaltBeiTreffer?: number; verfallJeSekunde?: number };
  /** D914: Was gelernte Techniken im Kampf ändern. */ technik?: { haltungNachParade?: number; nachParadeS?: number; wechselInErholung?: boolean } }
export const OHNE_KLEIDUNG: Readonly<Kleidungswerte> = { schaden: 1, erholung: 1, griff: 0 };
const GELESEN = ['schadenErlitten', 'ausdauerErholung', 'verwundbarImGriff'] as const;

type Bestand = ReadonlyMap<string, Pick<Gegenstand, 'wirkung'>>;
type Kleidungsstand = Pick<Spielstand, 'beutel' | 'kleidung'>;

/** Kann man es anziehen, und tut es dann etwas? */
export function istTragbar(id: string, gegenstaende: Bestand): boolean {
  const w = gegenstaende.get(id)?.wirkung;
  return w?.art === 'zeug' && GELESEN.some(k => !!w.werte[k]);
}

/** Was getragen wird. Ein Stück, das nicht mehr im Beutel liegt, trägt niemand. */
export function getragen(s: Kleidungsstand, gegenstaende: Bestand): string | undefined {
  return s.kleidung && (s.beutel[s.kleidung] ?? 0) > 0 && istTragbar(s.kleidung, gegenstaende) ? s.kleidung : undefined;
}

export function kleidungswerte(s: Kleidungsstand, gegenstaende: Bestand): Readonly<Kleidungswerte> {
  const id = getragen(s, gegenstaende), w = id ? gegenstaende.get(id)!.wirkung : undefined;
  if (w?.art !== 'zeug') return OHNE_KLEIDUNG;
  const wert = (k: typeof GELESEN[number]) => w.werte[k] ?? 0;
  return { schaden: Math.max(0.1, 1 + wert('schadenErlitten')), erholung: Math.max(0.1, 1 + wert('ausdauerErholung')), griff: wert('verwundbarImGriff') };
}

/** An- oder ausziehen. `null`, wenn es nicht geht. */
export function ziehe(id: string, s: Kleidungsstand, gegenstaende: Bestand): Pick<Spielstand, 'kleidung'> | null {
  if (getragen(s, gegenstaende) === id) return { kleidung: undefined };
  return (s.beutel[id] ?? 0) > 0 && istTragbar(id, gegenstaende) ? { kleidung: id } : null;
}
