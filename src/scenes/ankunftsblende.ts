/**
 * BRACHLAND — Blende beim Aufwachen in der Zuflucht (D1084)
 *
 * Der Sprung versetzt die Figur in einem Bild, das Kachelnetz zieht in kleinen Scheiben nach. Dazwischen stand sie im
 * groben Fernboden, bis zur Hüfte und ohne Haus. Die Blende schließt im Bild des Sprungs und geht erst auf, wenn Boden
 * und Aufsätze (Wege, Wasser, Häuser) für den neuen Standort freigegeben sind. Solange sie zu ist, sieht niemand ein
 * langes Bild: Der Nachbau darf dann `BLENDE_FRIST_MS` je Bild rechnen statt der sonst üblichen Scheibe.
 *
 * Reine Regel ohne three.js; die Anzeige liegt in `ui/Ankunftsblende.tsx`.
 */
import { ORTSPARAMETER } from '../spiel/zielort.js';

/** `?ankunftsblende=0` zeigt das alte Verhalten für den Vergleich. */
export const ANKUNFTSBLENDE_AN = ORTSPARAMETER.get('ankunftsblende') !== '0';

/** Rechenzeit je Bild für den Nachbau hinter geschlossener Blende. */
export const BLENDE_FRIST_MS = 40;
/** So lange bleibt es mindestens dunkel, sonst wirkt der Ortswechsel wie ein Flackern. */
export const BLENDE_MINDESTENS_MS = 700;
/** Danach geht sie in jedem Fall auf: Ein grobes Bild ist besser als ein schwarzes. */
export const BLENDE_HOECHSTENS_MS = 8000;
/** Bilder zwischen Freigabe und Öffnen: Upload, Nahpflanzen und Schatten des neuen Orts. */
export const BLENDE_RUHEBILDER = 4;

/** `programme` (D1067) meldet nur, wer Programme vorbereitet. Ohne Meldung gilt der Teil als fertig. */
export type Blendenteil = 'boden' | 'baender' | 'programme';

export class Ankunftsblende {
  private seit: number | null = null;
  private ruhe = 0;
  private readonly steht: Record<Blendenteil, boolean> = { boden: false, baender: false, programme: true };
  private readonly hoerer = new Set<() => void>();

  get zu(): boolean { return this.seit !== null; }

  schliesse(jetzt: number): void {
    this.seit = jetzt;
    this.ruhe = 0;
    this.steht.boden = this.steht.baender = false;
    this.steht.programme = true;
    this.melde();
  }

  /** Je Bild vom Kachelbau: Gilt das freigegebene Netz für den Standort der Figur? */
  meldeTeil(teil: Blendenteil, steht: boolean): void { this.steht[teil] = steht; }

  /** Einmal je Bild; öffnet, sobald beide Teile lange genug stehen oder die Höchstzeit um ist. */
  schritt(jetzt: number): void {
    if (this.seit === null) return;
    this.ruhe = this.steht.boden && this.steht.baender && this.steht.programme ? this.ruhe + 1 : 0;
    const dauer = jetzt - this.seit;
    if ((this.ruhe >= BLENDE_RUHEBILDER && dauer >= BLENDE_MINDESTENS_MS) || dauer >= BLENDE_HOECHSTENS_MS) {
      this.seit = null;
      this.melde();
    }
  }

  abonniere = (h: () => void): (() => void) => { this.hoerer.add(h); return () => { this.hoerer.delete(h); }; };

  private melde(): void { for (const h of this.hoerer) h(); }
}

export const ANKUNFTSBLENDE = new Ankunftsblende();
