import type { Kampfwelt, WaffenArt } from './echtzeit.js';

export const WAFFENFOLGE: Record<WaffenArt, WaffenArt> = { klinge: 'axt', axt: 'speer', speer: 'klinge' };

/** Die nächste Waffe der Reihe, die man besitzt (D912). Die Klinge hat man immer. */
export function naechsteWaffe(waffe: WaffenArt, fehlt: readonly string[] = []): WaffenArt {
  let neu = WAFFENFOLGE[waffe];
  while (neu !== 'klinge' && fehlt.includes(neu)) neu = WAFFENFOLGE[neu];
  return neu;
}

/**
 * D1543: Am Körper hängt nur die ausgerüstete Waffe, und nur solange sie nicht in der Hand liegt. Die übrigen sieht man
 * nicht; wechseln kann man sie weiterhin. Im Sattel trägt die Figur keine.
 */
export function haengtAmKoerper(art: WaffenArt, ausgeruestet: WaffenArt, hand: WaffenArt | undefined, reitet: boolean, fehlt: readonly string[] = []): boolean {
  return art === ausgeruestet && hand !== art && !reitet && !fehlt.includes(art);
}

/** Eine leere Aufstellung endet nie als Sieg. */
export function kampfEntschieden(w: Kampfwelt): boolean {
  return w.gegner.length > 0 && (w.spielerin.phase === 'gefallen' || w.gegner.every(g => g.phase === 'gefallen'));
}

/** Modalwechsel und fehlender Bodenkontakt verwerfen laufende Aktionen und deren Puffer. */
export function unterbrichFreieAktion(w: Kampfwelt): void {
  const s = w.spielerin;
  s.phase = 'bereit'; s.zeit = 0;
  s.puffer = null; s.folge.length = 0; s.kombo = 0; s.komboOffen = 0;
  w.uebrig = 0;
}

/** Dieselbe Rollrichtung in beiden Betriebsarten. Ohne Eingabe rückwärts. */
export function rollrichtung(blick: number, vor: number, seit: number): [number, number] {
  const v = vor === 0 && seit === 0 ? -1 : vor;
  return [-Math.sin(blick) * v + Math.cos(blick) * seit, -Math.cos(blick) * v - Math.sin(blick) * seit];
}

export function freieWaffenwahl(
  waffe: WaffenArt, gezogen: boolean, eingabe: WaffenArt | 'tausch', fehlt: readonly string[] = [],
): { waffe: WaffenArt; gezogen: boolean } {
  if (eingabe !== 'tausch' && fehlt.includes(eingabe)) return { waffe, gezogen };
  if (eingabe !== 'tausch') return { waffe: eingabe, gezogen: !gezogen || waffe !== eingabe };
  if (!gezogen) return { waffe, gezogen: true };
  const neu = naechsteWaffe(waffe, fehlt);
  return neu === 'klinge' ? { waffe, gezogen: false } : { waffe: neu, gezogen: true };
}

/** Gehaltene Tasten werden nach Wechsel oder Fokusverlust erst mit einem neuen Druck scharf. */
export function neuerKampfdruck(tasten: Set<string>, code: string, wiederholt = false): boolean {
  if (wiederholt || tasten.has(code)) return false;
  tasten.add(code);
  return true;
}
