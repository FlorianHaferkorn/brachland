/**
 * BRACHLAND — Auftragsfortschritt
 *
 * Die Story-Struktur legt fest: kritischer Pfad plus Fundstücke, kein Quest-Hub,
 * keine Dialogbäume. Fundstücke stehen seit G-42; was fehlte, war der Pfad — etwas,
 * dem man folgen kann, statt nur etwas, das man findet.
 *
 * **Der Fortschritt wird abgeleitet, nicht mitgeschrieben.** Ob drei Sporenhähne
 * besiegt sind, steht bereits im Spielstand: `besiegt` enthält die IDs der
 * verbrauchten Vorkommen, und eine Vorkommen-ID beginnt mit dem Kreaturnamen
 * (`sporenhahn:12:47`). Ein eigener Zähler wäre eine zweite Wahrheit über
 * denselben Sachverhalt — und die driftet, sobald irgendwo ein `+1` fehlt.
 *
 * Gespeichert wird deshalb nur das, was NICHT ableitbar ist: welche Aufträge
 * angenommen und welche Belohnungen abgeholt wurden.
 *
 * Reines Modul ohne three.js und React (`tests/auftraege.test.ts`).
 */
import type { Auftrag, Auftragsziel, Kreatur } from '../data/schema.js';
import { ERLOESEN } from './erloesung.js';
import { textfassung } from './saetze.js';

/** Was der Spielstand über einen Auftrag weiß. */
export type Auftragsstand = 'unbekannt' | 'angenommen' | 'abgeholt';

/**
 * Der Teil des Spielstands, den die Auswertung braucht.
 *
 * Bewusst als eigenes, kleines Interface statt als `Spielstand`: Damit hängt das
 * Modul nicht an IndexedDB und lässt sich mit vier Zeilen Testdaten prüfen.
 */
export interface Taten {
  /** IDs besiegter Vorkommen, Format `kreatur:i:j`. */
  besiegt: readonly string[];
  /** IDs gefangener Vorkommen, gleiches Format. */
  gefangen: readonly string[];
  /**
   * IDs über die Marke gereinigter Vorkommen (D417). Die Migration übernimmt frühere Fänge in dieses Feld.
   * Neu gefangene Tiere bleiben in `gefangen`.
   */
  gereinigt: readonly string[];
  /** Verscheuchte Kleintiere (D904). Zählt nur bei `besiege`. */
  vertrieben?: readonly string[];
  /** Erlöste (D1802). Zählt nur bei `besiege`, und nur nach `content/erloesen.json`. */
  erloest?: readonly string[];
  /** Gelesene Fragmente. */
  fragmente: readonly string[];
  /** Besiegte Regenten. */
  regenten: readonly string[];
  /** Geheilte Regionen, nach Regenten-ID (D240). */
  geheilt: readonly string[];
  /** Die Region der ausgewerteten Aufträge ist geheilt: Kein Tier trägt dort noch Befall (D881). */
  alleRein?: true;
}

/** Wie viele Vorkommen einer Kreatur in dieser Liste stehen. */
function zaehle(ids: readonly string[], kreatur: string): number {
  // Auf den Doppelpunkt prüfen, nicht nur auf das Präfix: Sonst zählte
  // `schneehuhn` auch `schneehuhn-alt`, und solche IDs gibt es irgendwann.
  const praefix = `${kreatur}:`;
  return ids.filter(id => id.startsWith(praefix)).length;
}

/** Stand und Soll eines Ziels — beides, weil die Anzeige beides braucht. */
export interface Fortschritt {
  ist: number;
  soll: number;
  erfuellt: boolean;
  direktGereinigt?: true;
  /** Nicht Tier für Tier erreicht, sondern mit der Heilung der Region (D881). */
  durchHeilung?: true;
}

/**
 * Aufträge gegen Tiere meinen befallene Tiere. Nach der Heilung gibt es keine mehr (`wildZustand`): Das Anliegen ist
 * erledigt, und ein offener Auftrag wäre sonst für immer unlösbar.
 */
function gegenTiere(soll: number, gezaehlt: number, t: Taten): Fortschritt {
  if (gezaehlt < soll && t.alleRein) return { ist: soll, soll, erfuellt: true, durchHeilung: true };
  return { ist: Math.min(soll, gezaehlt), soll, erfuellt: gezaehlt >= soll };
}

/** Eine spätere Heilung der Region ändert die Tat am Regenten nicht. */
export function direktGereinigt(id: string, t: Pick<Taten, 'regenten' | 'geheilt'> & Partial<Pick<Taten, 'besiegt'>>): boolean {
  return t.regenten.includes(id) && t.geheilt.includes(id) && !t.besiegt?.includes('regent:' + id);
}

export function werteZiel(ziel: Auftragsziel, t: Taten): Fortschritt {
  switch (ziel.art) {
    // Der Auftrag verlangt verschiedene Vorkommen. Ein wiederholter Bericht zählt einmal.
    case 'besiege':
      // Wer das Tier gereinigt, aufgenommen (D881), verscheucht (D904) oder erlöst hat (D1802), ist es ebenso los. Töten ist nie Bedingung.
      return gegenTiere(ziel.anzahl,
        zaehle([...new Set([...t.besiegt, ...t.gereinigt, ...t.gefangen, ...t.vertrieben ?? [],
          ...ERLOESEN.zaehltFuerBesiege && t.erloest || []])], ziel.kreatur), t);
    case 'reinige':
      return gegenTiere(ziel.anzahl, zaehle([...new Set(t.gereinigt)], ziel.kreatur), t);
    case 'finde': {
      const ist = t.fragmente.includes(ziel.fragment) ? 1 : 0;
      return { ist, soll: 1, erfuellt: ist === 1 };
    }
    case 'regent': {
      const ist = t.regenten.includes(ziel.regent) ? 1 : 0;
      if (direktGereinigt(ziel.regent, t)) {
        return { ist, soll: 1, erfuellt: true, direktGereinigt: true };
      }
      return { ist, soll: 1, erfuellt: ist === 1 };
    }
    case 'heile': {
      const ist = t.geheilt.includes(ziel.regent) ? 1 : 0;
      return { ist, soll: 1, erfuellt: ist === 1 };
    }
  }
}

/** Ein Tierziel gilt für die ganze Linie, unabhängig von der Mutationsstufe. */
export function zielText(
  ziel: Auftragsziel, f: Fortschritt, satz?: Auftrag['zielsatz'],
  kreaturen?: ReadonlyMap<string, Pick<Kreatur, 'linie'>>,
): string {
  if (f.durchHeilung) return 'mit der Heilung erledigt';
  if (satz) return f.erfuellt ? satz.erfuellt : satz.offen;
  switch (ziel.art) {
    case 'besiege':
    case 'reinige': {
      const name = kreaturen?.get(ziel.kreatur)?.linie ?? ziel.kreatur;
      return `${name} ${ziel.art === 'besiege' ? 'besiegen' : 'reinigen'} · ${f.ist}/${f.soll}`;
    }
    case 'finde':   return f.erfuellt ? 'Fundstück gelesen' : 'ein Fundstück lesen';
    case 'regent':
      if (f.direktGereinigt) return textfassung('Regent gereinigt');
      return f.erfuellt ? textfassung('Regent besiegt') : textfassung('den Regenten stellen oder reinigen');
    case 'heile':   return f.erfuellt ? textfassung('Region geheilt') : textfassung('Reinkulturen am Regentenort einsetzen');
  }
}

export type Lage = 'gesperrt' | 'offen' | 'angenommen' | 'erfuellt' | 'abgeholt';

/**
 * Wo steht ein Auftrag gerade?
 *
 * `erfuellt` heißt: Die Bedingung stimmt, die Belohnung liegt aber noch beim
 * Geber. Das ist der Zustand, der den Rückweg begründet — ohne ihn wäre ein
 * Auftrag mit dem letzten Schlag zu Ende, und der Auftraggeber ein Automat.
 */
export function lage(
  a: Auftrag, staende: Readonly<Record<string, Auftragsstand>>, t: Taten,
): Lage {
  const eigen = staende[a.id] ?? 'unbekannt';
  if (eigen === 'abgeholt') return 'abgeholt';
  if (a.vorher && (staende[a.vorher] ?? 'unbekannt') !== 'abgeholt') return 'gesperrt';
  if (eigen === 'unbekannt') return 'offen';
  return werteZiel(a.ziel, t).erfuellt ? 'erfuellt' : 'angenommen';
}

/**
 * Die Aufträge eines Gebers, in der Reihenfolge, in der man sie sehen will:
 * abholbereit zuerst, dann laufend, dann neu. Gesperrte und erledigte fallen raus.
 */
export function beiGeber(
  alle: readonly Auftrag[], geber: string,
  staende: Readonly<Record<string, Auftragsstand>>, t: Taten,
): { auftrag: Auftrag; lage: Lage; fortschritt: Fortschritt }[] {
  const rang: Record<string, number> = { erfuellt: 0, angenommen: 1, offen: 2 };
  return alle
    .filter(a => a.geber === geber)
    .map(a => ({ auftrag: a, lage: lage(a, staende, t), fortschritt: werteZiel(a.ziel, t) }))
    .filter(e => e.lage !== 'gesperrt' && e.lage !== 'abgeholt')
    .sort((x, y) => (rang[x.lage] ?? 9) - (rang[y.lage] ?? 9));
}

type Gespeichert = Exclude<Auftragsstand, 'unbekannt'>;
type Auftragsbuch = { auftraege: Readonly<Record<string, Gespeichert>>; beutel: Readonly<Record<string, number>> };

/** Annehmen. `null`, wenn der Auftrag schon läuft oder vorbei ist: Ein zweiter Klick setzt nichts zurück (D887). */
export const nimmAn = (s: Pick<Auftragsbuch, 'auftraege'>, id: string): { auftraege: Record<string, Gespeichert> } | null =>
  (s.auftraege[id] ? null : { auftraege: { ...s.auftraege, [id]: 'angenommen' } });

/**
 * Belohnung abholen, genau einmal (D887). Auch ohne Annahme: Wer das Wasser bringt, bevor er gebeten wurde, bekommt den
 * Lohn im Gespräch trotzdem (D894). Ob das Ziel erreicht ist, prüft vorher, wer den Knopf oder die Antwort anbietet.
 */
export function holeAb(s: Auftragsbuch, a: Auftrag): { auftraege: Record<string, Gespeichert>; beutel: Record<string, number> } | null {
  if (s.auftraege[a.id] === 'abgeholt') return null;
  const beutel = { ...s.beutel };
  for (const [id, n] of Object.entries(a.belohnung)) beutel[id] = (beutel[id] ?? 0) + n;
  return { auftraege: { ...s.auftraege, [a.id]: 'abgeholt' }, beutel };
}
