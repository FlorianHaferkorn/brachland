/**
 * BRACHLAND — Brücke für Reinigungsaufträge ohne Echtzeitgegner (A-39 (1), D804)
 *
 * Schneehase und Alpenmurmel stehen in der Welt, haben aber noch keinen Echtzeitkampf. Die Marke kann sie deshalb nicht
 * greifen, und ihre Aufträge blieben offen. Die Brücke zählt das Aufnehmen eines **befallenen** Tiers dieser Arten als
 * Reinigung. Arten mit Echtzeitkampf bleiben bei der Regel aus D417. Vorgabe an (D808), zum Vergleich `?aufnahme=0`.
 *
 * Abgeleitet, nicht gespeichert: Fällt die Brücke weg, bleibt kein Eintrag im Stand zurück.
 */
import type { Auftrag } from '../data/schema.js';
import { KREATUR_DER_ART } from '../kampf/kampfende.js';
import type { Taten } from './auftraege.js';

const MIT_ECHTZEIT: ReadonlySet<string> = new Set(Object.values(KREATUR_DER_ART));

export const brueckeAktiv = (suche: string): boolean => new URLSearchParams(suche).get('aufnahme') !== '0';

export const brauchtBruecke = (kreatur: string): boolean => !MIT_ECHTZEIT.has(kreatur);

/** Diese Art muss im Rundenkampf begegnen, solange ihr Auftrag läuft. */
export const brueckentier = (ziel: Auftrag['ziel']): string | null =>
  ziel.art === 'reinige' && brauchtBruecke(ziel.kreatur) ? ziel.kreatur : null;

export function mitAufnahmen(t: Taten, warBefallen: (id: string) => boolean): Taten {
  const dazu = t.gefangen.filter(id => brauchtBruecke(id.split(':')[0]) && !t.gereinigt.includes(id) && warBefallen(id));
  return dazu.length ? { ...t, gereinigt: [...t.gereinigt, ...dazu] } : t;
}
