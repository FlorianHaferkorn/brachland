export interface Reiseangebot { nach: string; text: string }

/** Die Taste darf nur dasselbe Angebot öffnen, das auch als Knopf im Randhinweis erscheint. */
export function sichtbaresReiseangebot(angebot: Reiseangebot | null, hinweis: string | null, vorrang: boolean): Reiseangebot | null {
  return !vorrang && angebot?.text === hinweis ? angebot : null;
}

/** Der Ortsknopf hat Vorrang. Ein aktiver Regler oder ein Eingabefeld behält seine Tasten. */
export function ortsOderReiseknopf<T>(ort: T | null, reise: T | null, fokus: Pick<Element, 'closest'> | null): T | null {
  return ort ?? (fokus?.closest('input, select, textarea, [contenteditable]:not([contenteditable="false"])') ? null : reise);
}

/** Nur der zweite, ausdrücklich bestätigte Schritt übergibt an den Reiseaufrufer. */
export class ReiseEingabe {
  private anfrage: Reiseangebot | null = null;
  private uebergeben = false;

  aktiv(): boolean { return this.anfrage !== null; }

  oeffne(angebot: Reiseangebot, starteDialog: () => boolean): boolean {
    if (this.aktiv() || !starteDialog()) return false;
    this.anfrage = angebot;
    return true;
  }

  abbrechen(): boolean {
    if (!this.aktiv() || this.uebergeben) return false;
    this.anfrage = null;
    return true;
  }

  bestaetige(angebot: Reiseangebot, dialogBereit: boolean, reise: (nach: string) => void): boolean {
    if (!dialogBereit || this.anfrage !== angebot || this.uebergeben) return false;
    this.uebergeben = true;
    reise(angebot.nach);
    return true;
  }

  /** Ein wiederhergestelltes Dokument beginnt ohne geöffneten Dialog. */
  zuruecksetzen(): void {
    this.anfrage = null;
    this.uebergeben = false;
  }
}
