/**
 * BRACHLAND — Gedächtnis der Bewohner (D862, gespeichert seit D863)
 *
 * Was ein Bewohner behält: was gesagt wurde (Merker mit Zeitpunkt), welche Sätze er schon gesagt hat (nach Wortlaut),
 * und was seit dem letzten Gespräch geschah. Einen Beliebtheitswert gibt es nicht, auch keinen verborgenen (ADR-0022). Taten stehen weiterhin nur im Spielstand; hier liegt
 * allein die Zählung beim letzten Gespräch. Rein, jede Änderung ergibt ein neues Gedächtnis.
 */
import type { Bewohnergedaechtnis, Bewohnerstand, Fassung } from '../data/schema.js';
import type { Weltstand } from '../spiel/wanderfiguren.js';

/** Ein gehörter Satz kommt frühestens nach so vielen Spieltagen wieder. */
export const RUHE_TAGE = 3;

export const NEUES_GEDAECHTNIS: Bewohnergedaechtnis = {
  gespraeche: 0, merker: {}, gehoert: {}, taten: { getoetet: 0, gereinigt: 0, mensch: 0 },
};
export const vonBewohner = (stand: Bewohnerstand | undefined, id: string): Bewohnergedaechtnis =>
  stand?.je[id] ?? NEUES_GEDAECHTNIS;
export const mitBewohner = (stand: Bewohnerstand | undefined, uhr: number, id: string, g: Bewohnergedaechtnis): Bewohnerstand =>
  ({ ...stand, uhr, je: { ...stand?.je, [id]: g } });

/** Prüfzahl des Wortlauts (FNV-1a). Ein geänderter Satz gilt damit von selbst als ungehört. */
export function wortlaut(f: Fassung): string {
  let h = 2166136261;
  for (const c of f.zeilen.map(z => `${z.tut ?? ''}|${z.sagt ?? ''}`).join('/')) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export const hoere = (g: Bewohnergedaechtnis, f: Fassung, tag: number): Bewohnergedaechtnis =>
  ({ ...g, gehoert: { ...g.gehoert, [wortlaut(f)]: tag } });
/** Nie gehört oder lange genug her. */
export function frisch(g: Bewohnergedaechtnis, f: Fassung, tag: number): boolean {
  const t = g.gehoert[wortlaut(f)];
  return t === undefined || tag - t >= RUHE_TAGE;
}

export interface Tatenzahl { getoetet: number; gereinigt: number; mensch: number }
/** Tiere je einmal nach ID, Regenten nie, Menschen getrennt (D385, D426). */
export function zaehleTaten(w: Pick<Weltstand, 'besiegt' | 'gereinigt' | 'begegnungen'>): Tatenzahl {
  const tot = new Set<string>(), rein = new Set<string>();
  let mensch = 0;
  for (const id of w.besiegt ?? []) if (!id.startsWith('regent:')) tot.add(id);
  for (const id of w.gereinigt ?? []) rein.add(id);
  for (const b of w.begegnungen ?? []) {
    if (b.mensch) { if (b.art === 'getoetet') mensch++; continue; }
    if (b.gegnerId.startsWith('regent:')) continue;
    if (b.art === 'getoetet') tot.add(b.gegnerId);
    else if (b.art === 'gereinigt') rein.add(b.gegnerId);
  }
  for (const id of tot) rein.delete(id);
  return { getoetet: tot.size, gereinigt: rein.size, mensch };
}

/** Merker setzen. Der erste Zeitpunkt gilt. */
export const merke = (g: Bewohnergedaechtnis, merker: string, tag: number): Bewohnergedaechtnis =>
  g.merker[merker] !== undefined ? g : { ...g, merker: { ...g.merker, [merker]: tag } };

export type Ausgang = 'getoetet' | 'gereinigt' | 'gesehen' | 'keiner';
const RANG = { getoetet: 3, gereinigt: 2, verschont: 1, umgangen: 1 } as const;
/** Wie es mit genau diesem Tier ausging; der schwerste Ausgang gilt. */
export function ausgangVon(w: Pick<Weltstand, 'besiegt' | 'gereinigt' | 'begegnungen'>, id: string): Ausgang {
  let rang = w.besiegt?.includes(id) ? 3 : w.gereinigt?.includes(id) ? 2 : 0;
  for (const b of w.begegnungen ?? []) if (b.gegnerId === id) rang = Math.max(rang, RANG[b.art]);
  return (['keiner', 'gesehen', 'gereinigt', 'getoetet'] as const)[rang];
}

/** Am Ende eines Gesprächs: Zeitpunkt, Zahl und Taten festhalten. */
export const schliesseGespraech = (g: Bewohnergedaechtnis, tag: number, taten: Tatenzahl): Bewohnergedaechtnis =>
  ({ ...g, gespraeche: g.gespraeche + 1, zuletzt: tag, taten: { ...taten } });
