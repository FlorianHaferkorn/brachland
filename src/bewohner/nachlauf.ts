/**
 * BRACHLAND — Aufholen auf dem eigenen Weg (D1204)
 *
 * Bleibt jemand vor dem Spieler stehen, geht sein Fahrplan weiter. Danach ging er in der Luftlinie hinterher und
 * konnte dabei Hausecken schneiden. Jetzt merkt er sich, wo der Plan inzwischen war, und geht das ab. Rein, ohne three.js.
 */
export interface Ort { x: number; z: number }

/** So dicht liegen die gemerkten Punkte. */
const RASTER = .4;
/** Näher am Plan als so geht er direkt hin, wie immer. */
const DICHT = .6;
/** Springt der Plan weiter als so in einem Bild (Rast, Regler, neuer Tag), führt die Spur nirgends hin. */
const SPRUNG = 3;

export class Nachlauf {
  private spur: Ort[] = [];
  private letzter: Ort | null = null;

  /** Je Bild einmal, auch solange er steht. */
  merke(plan: Ort, hier: Ort): void {
    const weit = (a: Ort, b: Ort) => Math.hypot(a.x - b.x, a.z - b.z), vor = this.letzter;
    this.letzter = { x: plan.x, z: plan.z };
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
