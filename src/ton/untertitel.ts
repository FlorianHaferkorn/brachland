/**
 * D821 — Untertitel für Geräusche. Die Sprache des Spiels steht ohnehin als Text da; was nur zu hören ist
 * (Wasser, Vögel, Lagerfeuer, Parade), bekommt eine kurze Zeile. Reiner Melder, die Anzeige liegt in
 * `ui/Untertitel.tsx`. Dieselbe Zeile kommt erst nach `pauseS` wieder.
 */
export interface Untertitel { text: string; nr: number }

const hoerer = new Set<(u: Untertitel) => void>();
const zuletzt = new Map<string, number>();
let nr = 0;

export function meldeUntertitel(text: string, pauseS = 20, jetztS = Date.now() / 1000): void {
  if (!hoerer.size) return;
  if (jetztS - (zuletzt.get(text) ?? -Infinity) < pauseS) return;
  zuletzt.set(text, jetztS);
  const u = { text, nr: ++nr };
  for (const fn of hoerer) fn(u);
}

export function hoereUntertitel(fn: (u: Untertitel) => void): () => void {
  hoerer.add(fn);
  return () => { hoerer.delete(fn); };
}
