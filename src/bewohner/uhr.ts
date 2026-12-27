/**
 * BRACHLAND — Spieluhr der Bewohner (D862)
 *
 * Zählt Spieltage seit Beginn des Spielstands; der Bruchteil ist die Tageszeit. `main.tsx` schiebt sie im selben Takt
 * weiter wie das Licht (alle 2 s), `jetzt()` füllt die Zeit dazwischen auf, damit Schritte nicht rucken.
 * Rein: Die Wanduhr kommt als Zahl herein.
 */

import oekonomie from '../../content/oekonomie.json';

export type Warteziel = keyof typeof oekonomie.wartestunde;

/** Nächstes Eintreten der gewählten Stunde in Spieltagen, auch über Mitternacht.
 * Wer genau zur Zielstunde wartet, wartet einen ganzen Tag. */
export function warteBis(tage: number, ziel: Warteziel): number {
  const heute = Math.floor(tage) + oekonomie.wartestunde[ziel] / 24;
  return heute > tage ? heute : heute + 1;
}

/** Länge eines Spieltags in Sekunden (D178): 24 Minuten. */
export const TAG_SEKUNDEN = 24 * 60;
/** So weit läuft die Uhr ohne neuen Takt höchstens weiter. Danach steht sie, etwa im Menü. */
const VORLAUF_S = 2.2;

export class Spieluhr {
  private tage: number;
  private stempel: number | undefined;
  private laeuft = false;
  constructor(tage: number) { this.tage = tage; }

  /** Stand beim letzten Takt, für den Spielstand. */
  get stand(): number { return this.tage; }
  get tageszeit(): number { return ((this.tage % 1) + 1) % 1; }

  stelle(tage: number): void { this.tage = tage; this.stempel = undefined; }
  /** Tageszeit setzen, ohne rückwärts zu gehen: Regler und Messadresse. */
  stelleTageszeit(anteil: number): void {
    let neu = Math.floor(this.tage) + anteil;
    if (neu < this.tage - 1e-6) neu += 1;
    this.stelle(neu);
  }
  schritt(sekunden: number, jetztMs: number): void {
    this.tage += sekunden / TAG_SEKUNDEN;
    this.stempel = jetztMs;
    this.laeuft = true;
  }
  halte(): void { this.laeuft = false; }
  /** Spieltage in diesem Augenblick. */
  jetzt(jetztMs: number): number {
    if (!this.laeuft || this.stempel === undefined) return this.tage;
    return this.tage + Math.min(VORLAUF_S, Math.max(0, (jetztMs - this.stempel) / 1000)) / TAG_SEKUNDEN;
  }
}
