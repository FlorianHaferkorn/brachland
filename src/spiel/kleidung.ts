/**
 * BRACHLAND — Kleidung (D906): ein Platz, jedes Stück mit Preis
 *
 * D1578: Beim Ausrüstungsversuch wirken auch Schnitt, Stoff und Leitbahnen.
 * Die Grundwerte aus D906 bleiben für die alte Kleiderprobe unverändert.
 */
import type { Gegenstand, Stoff } from '../data/schema.js';
import { AUSRUESTUNG_AN, schalterAn } from './region.js';
import type { Spielstand } from './spielstand.js';

export const KLEIDUNG_AN = AUSRUESTUNG_AN || schalterAn('kleidung');

/** Faktoren für den Kampf, 1 = unverändert. `griff` gilt für das Mehr an Schaden, solange die Marke aufliegt. */
export interface Kleidungswerte { schaden: number; erholung: number; griff: number;
  stoff?: Stoff;
  sicht?: number;
  funkeLadezeit?: number;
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
  return w?.art === 'zeug' && ((AUSRUESTUNG_AN && !!w.stoff) || GELESEN.some(k => !!w.werte[k]));
}

/** Was getragen wird. Ein Stück, das nicht mehr im Beutel liegt, trägt niemand. */
export function getragen(s: Kleidungsstand, gegenstaende: Bestand): string | undefined {
  return s.kleidung && (s.beutel[s.kleidung] ?? 0) > 0 && istTragbar(s.kleidung, gegenstaende) ? s.kleidung : undefined;
}

export function kleidungswerte(s: Kleidungsstand, gegenstaende: Bestand): Readonly<Kleidungswerte> {
  const id = getragen(s, gegenstaende), w = id ? gegenstaende.get(id)!.wirkung : undefined;
  if (w?.art !== 'zeug') return OHNE_KLEIDUNG;
  const wert = (k: typeof GELESEN[number]) => w.werte[k] ?? 0;
  const feld = AUSRUESTUNG_AN && w.stoff ? {
    stoff: w.stoff, sicht: 1 + (w.werte.bemerktAbstand ?? 0),
    funkeLadezeit: 1 + (w.werte.funkeLadezeit ?? 0),
  } : undefined;
  return { ...feld, schaden: Math.max(0.1, 1 + wert('schadenErlitten')), erholung: Math.max(0.1, 1 + wert('ausdauerErholung')), griff: wert('verwundbarImGriff') };
}

/** An- oder ausziehen. `null`, wenn es nicht geht. */
export function ziehe(id: string, s: Kleidungsstand, gegenstaende: Bestand): Pick<Spielstand, 'kleidung'> | null {
  if (getragen(s, gegenstaende) === id) return { kleidung: undefined };
  return (s.beutel[id] ?? 0) > 0 && istTragbar(id, gegenstaende) ? { kleidung: id } : null;
}

/** Auch abgelegtes Zeug bleibt im Gepäck. Die Physikprobe wiegt bereits den ganzen Beutel. */
export function kleiderlast(beutel: Kleidungsstand['beutel'], dinge: ReadonlyMap<string, Gegenstand>): number {
  let kg = 0;
  for (const id in beutel) {
    const g = dinge.get(id);
    if (g?.wirkung.art === 'zeug') kg += (g.gewicht ?? 0) * beutel[id];
  }
  return kg;
}

/** Nach dem Schwimmen bleibt Wasser in den Fasern. Stoffe sind die stabilen Objekte aus dem
 * Bestand. Ein Wechsel steckt das nasse Stück ins Gepäck, er macht es nicht schlagartig trocken.
 * Die Zeitkonstanten gelten für Aufnahme und Abtropfen inkl. Trocknung (Setzungen D1578). */
export class Kleidernaesse {
  private readonly wasser = new Map<Stoff, number>();
  kg = 0;

  wasserKg(stoff: Stoff): number { return this.wasser.get(stoff) ?? 0; }

  schritt(stoff: Stoff | undefined, schwimmt: boolean, dt: number) {
    if (dt <= 0) return;
    if (stoff && schwimmt && !this.wasser.has(stoff)) this.wasser.set(stoff, 0);
    if (!this.wasser.size) return;
    this.kg = 0;
    for (const [teil, alt] of this.wasser) {
      const bad = schwimmt && teil === stoff;
      const ziel = bad ? teil.wasserKg : 0;
      const neu = ziel + (alt - ziel) * Math.exp(-dt / (bad ? teil.saugenS : teil.trocknenS));
      if (!bad && neu < Number.EPSILON) this.wasser.delete(teil);
      else { this.wasser.set(teil, neu); this.kg += neu; }
    }
  }
}
