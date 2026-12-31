/**
 * BRACHLAND: Der Blick in den Raum, bevor das Gespräch beginnt (D1782), nur mit `?wirtsstube=1`.
 *
 * Einmal je Spieltag zeigt die Kamera die ganze Wirtsstube, fährt an den Tresen und erst dann öffnet das Gesprächsfeld. Jede Taste und jeder
 * Klick springt ans Ende. Reine Ablaufregel ohne Uhr, Bild und three.js; die Zeit kommt aus dem gezeichneten Bild.
 * Der Merker lebt mit der Seite, nicht im Spielstand: Nach dem Neuladen sieht man den Raum noch einmal.
 */
export type Einblickphase = 'wartet' | 'weit' | 'faehrt' | 'nah';
/** Setzungen in s: stehen, heranfahren. Ein stockendes Bild zählt höchstens `BILD_S`, sonst übersprünge der erste Aufbau die Fahrt. */
export const STEHT_S = 1.4, FAEHRT_S = 1.5, BILD_S = .1;

export class Einblick {
  private lage: Einblickphase = 'nah';
  private t = 0;
  private zuletzt: number | undefined;

  get phase(): Einblickphase { return this.lage; }
  laeuft(): boolean { return this.lage !== 'nah'; }

  /** Beim Öffnen. `uhr` in Spieltagen; ein älterer Spielstand kann zurückspringen, darum zählt nur der andere Tag. */
  beginne(uhr: number, ruhig: boolean): boolean {
    const tag = Math.floor(uhr);
    // React ruft den Anfangswert im Entwicklungsserver zweimal; der zweite Ruf darf die Fahrt nicht verbrauchen.
    if (this.lage === 'wartet' && tag === this.zuletzt && !ruhig) return true;
    if (ruhig || tag === this.zuletzt) { this.lage = 'nah'; return false; }
    this.zuletzt = tag; this.t = 0; this.lage = 'wartet';
    return true;
  }

  /** Raum und Person sind zu sehen. Vorher läuft keine Zeit. */
  bereit(): void { if (this.lage === 'wartet') this.lage = 'weit'; }

  /** Je gezeichnetem Bild. `true` genau einmal, wenn die Kamera angekommen ist. */
  schritt(dt: number): boolean {
    if (this.lage !== 'weit' && this.lage !== 'faehrt') return false;
    this.t += Math.min(Math.max(dt, 0), BILD_S);
    if (this.t >= STEHT_S + FAEHRT_S) { this.lage = 'nah'; return true; }
    if (this.t >= STEHT_S) this.lage = 'faehrt';
    return false;
  }

  /** Taste, Klick oder Schließen. `true`, wenn wirklich etwas übersprungen wurde. */
  beende(): boolean {
    if (!this.laeuft()) return false;
    this.lage = 'nah';
    return true;
  }

  /** 0 im weiten Blick, 1 am Tresen; fährt weich an und bremst weich. */
  naehe(): number {
    if (this.lage === 'nah') return 1;
    const s = Math.min(Math.max((this.t - STEHT_S) / FAEHRT_S, 0), 1);
    return s * s * (3 - 2 * s);
  }
}
