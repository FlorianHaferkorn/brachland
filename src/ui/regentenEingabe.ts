import { regentAbgeschlossen, regentenlage, type Heilziel, type Regentenstand } from '../spiel/heilung.js';
import { textfassung } from '../spiel/saetze.js';

export const REGENTENAKTIONEN = {
  stellen: { text: textfassung('Stellen') },
  reinigen: { text: textfassung('Mit Reinkulturen reinigen'), zusatz: textfassung('Verbraucht alle drei Proben') },
  umschreiben: { text: textfassung('Reinkulturen einsetzen') },
  vorbereiten: { text: 'Regentenkampf vorbereiten' },
  'vorbereitung-beenden': { text: 'Regentenvorbereitung beenden' },
} as const;
export type Regentenaktion = keyof typeof REGENTENAKTIONEN;

/** Dieselben Voraussetzungen wie bei D609s sichtbaren Knöpfen. Die Spielregel prüft Verbrauch und Ergebnis. */
export function regentenAktionen(r: Heilziel, stand: Regentenstand, vorbereitung: boolean): Regentenaktion[] {
  const lage = regentenlage(r, stand);
  if (regentAbgeschlossen(r.id, stand)) return lage === 'bereit' ? ['umschreiben'] : [];
  const aktionen: Regentenaktion[] = ['stellen'];
  if (lage === 'wahl') aktionen.push('reinigen');
  aktionen.push(vorbereitung ? 'vorbereitung-beenden' : 'vorbereiten');
  return aktionen;
}

export interface RegentenAuswahl { readonly regent: string }

/** Die Auswahl hat eine eigene Identität. Veraltete Knöpfe gelten auch bei erneuter Annäherung nicht. */
export class RegentenEingabe {
  private auswahl: RegentenAuswahl | null = null;
  private gehandelt = false;

  aktiv(): boolean { return this.auswahl !== null; }

  oeffne(regent: string, starteDialog: () => boolean): RegentenAuswahl | null {
    if (this.aktiv() || this.gehandelt || !starteDialog()) return null;
    this.auswahl = { regent };
    return this.auswahl;
  }

  abbrechen(): boolean {
    if (!this.aktiv()) return false;
    this.auswahl = null;
    return true;
  }

  /** Maus in der sichtbaren Karte benutzt null, die geöffnete Auswahl ihren eigenen Schlüssel. */
  ausloesen(auswahl: RegentenAuswahl | null, bereit: boolean): boolean {
    if (!bereit || this.gehandelt || this.auswahl !== auswahl) return false;
    this.gehandelt = true;
    this.auswahl = null;
    return true;
  }

  /** Erst wenn App den neuen Stand, den Kampf oder die Vorbereitung übernimmt, erneut freigeben. */
  nachCommit(): void { this.gehandelt = false; }
}
