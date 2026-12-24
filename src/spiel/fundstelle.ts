/**
 * BRACHLAND — Wann sich ein Fundtext öffnet (D1095)
 *
 * Ein offener Fundtext hält das Spiel an, und mit ihm den Aufbau der Landschaft. Wer neben einem ungelesenen Fund lädt,
 * las ihn deshalb vor leerem Boden, und der Bau begann erst nach dem Wegtippen. Der Fund wartet jetzt, bis das Gelände steht.
 */

/** Leseabstand im Freien, in Metern. */
export const FUND_AB = 9;

export type Fundstelle = { id: string; position: readonly [number, number, number]; leseabstandAmBauwerk?: number };

/** Die Fundstelle, die sich in diesem Bild öffnet. Solange die Landschaft baut, keine; der Fund geht nicht verloren. */
export function offenerFund<T extends Fundstelle>(orte: readonly T[], gelesen: ReadonlySet<string>, x: number, z: number, landschaftSteht: boolean): T | undefined {
  if (!landschaftSteht) return undefined;
  return orte.find(o => !gelesen.has(o.id) && Math.hypot(o.position[0] - x, o.position[2] - z) <= (o.leseabstandAmBauwerk ?? FUND_AB));
}
