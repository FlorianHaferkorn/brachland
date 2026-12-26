/**
 * BRACHLAND — Aufholen auf dem eigenen Weg (D1204)
 *
 * Bleibt jemand vor dem Spieler stehen, geht sein Fahrplan weiter. Danach ging er in der Luftlinie hinterher und
 * konnte dabei Hausecken schneiden. Jetzt merkt er sich, wo der Plan inzwischen war, und geht das ab. Rein, ohne three.js.
 */
import type { Bewohner } from '../data/schema.js';
import { wegZwischen, type Punkt } from './tageslauf.js';

export interface Ort { x: number; z: number }

/** Für einen Platzwechsel ohne Uhrzeit, etwa wenn der Wolf am anderen Ufer ankommt. */
export interface Platzwechsel { von: string; nach: string; weg: readonly Ort[] }

/** Auch wer vom Herantreten zurückkommt, beginnt am festen Platz. */
export function platzwechsel(b: Bewohner, von: string, nach: string, meter: (ll: Punkt) => Punkt): Platzwechsel {
  return { von, nach, weg: wegZwischen(b, von, nach, meter).map(([x, z]) => ({ x, z })) };
}

/** So dicht liegen die gemerkten Punkte. */
const RASTER = .4;
/** Näher am Plan als so geht er direkt hin, wie immer. */
const DICHT = .6;
/** Springt der Plan weiter als so in einem Bild (Rast, Regler, neuer Tag), führt die Spur nirgends hin. */
const SPRUNG = 3;

export class Nachlauf {
  private spur: Ort[] = [];
  private letzter: Ort & { platz?: string } | null = null;

  /** Je Bild einmal, auch solange er steht. */
  merke(plan: Ort & { platz?: string }, hier: Ort, wechsel?: Platzwechsel): void {
    const weit = (a: Ort, b: Ort) => Math.hypot(a.x - b.x, a.z - b.z), vor = this.letzter;
    this.letzter = { x: plan.x, z: plan.z, platz: plan.platz };
    // Anders als bei einer Rast springt hier nur das Ziel. Der Hin- und Rückweg ist eingetragen.
    if (wechsel && vor && weit(plan, hier) >= DICHT) {
      if (vor.platz === wechsel.von && plan.platz === wechsel.nach) { this.spur = [...wechsel.weg]; return; }
      if (vor.platz === wechsel.nach && plan.platz === wechsel.von) { this.spur = [...wechsel.weg].reverse(); return; }
    }
    if (weit(plan, hier) < DICHT || (vor && weit(plan, vor) > SPRUNG)) { this.spur = []; return; }
    if (this.spur.length && weit(this.spur.at(-1)!, plan) < RASTER) return;
    // Kommt der Plan zurück, spart er sich den Umweg dazwischen.
    const schon = this.spur.findIndex(p => weit(p, plan) < RASTER);
    if (schon >= 0) this.spur.length = schon + 1; else this.spur.push(this.letzter);
  }
  vergiss(): void { this.spur = []; }

  /** Geht `meter` weit auf der Spur, zuletzt zum Plan selbst. Ändert `hier` und sagt, wie weit und wohin es ging. */
  gehe(plan: Ort, hier: Ort, meter: number): { schritt: number; x: number; z: number } {
    const von = { ...hier };
    let rest = meter;
    while (rest > 1e-9) {
      const ziel = this.spur[0] ?? plan, dx = ziel.x - hier.x, dz = ziel.z - hier.z, fern = Math.hypot(dx, dz), s = Math.min(fern, rest);
      if (fern > 0) { hier.x += dx / fern * s; hier.z += dz / fern * s; }
      rest -= s;
      if (fern > s) break;
      if (!this.spur.shift()) break;
    }
    return { schritt: meter - rest, x: hier.x - von.x, z: hier.z - von.z };
  }
}
