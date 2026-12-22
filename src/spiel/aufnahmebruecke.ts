/**
 * BRACHLAND — Brücke für Reinigungsaufträge ohne Echtzeitgegner (A-39 (1), D804)
 *
 * Schneehase und Alpenmurmel stehen in der Welt, haben aber noch keinen Echtzeitkampf. Die Marke kann sie deshalb nicht
 * greifen, und ihre Aufträge blieben offen. Die Brücke zählt das Aufnehmen eines **befallenen** Tiers dieser Arten als
 * Reinigung. Arten mit Echtzeitkampf bleiben bei der Regel aus D417. Vorgabe an (D808), zum Vergleich `?aufnahme=0`.
 *
 * D881: Aufnehmen ging nur in der Regentenvorbereitung und mit freiem Platz im Team, nach dem Regenten also nie. Ein
 * befallenes Auftragstier lässt sich im Rundenkampf jetzt jederzeit reinigen. Es steht danach in `gereinigt`, bleibt in
 * der Welt und belegt keinen Platz. `mitAufnahmen` zählt weiter die Fänge früherer Stände, abgeleitet statt gespeichert.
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

/** Welche Arten der laufenden Aufträge sich im Rundenkampf stellen: zum Besiegen alle, zum Reinigen nur befallene. */
export interface Auftragstiere { jagd: ReadonlySet<string>; pflege: ReadonlySet<string> }

export function auftragstiereAus(auftraege: readonly Auftrag[], staende: Readonly<Record<string, string>>, bruecke = true): Auftragstiere {
  const jagd = new Set<string>(), pflege = new Set<string>();
  for (const { id, ziel } of auftraege) {
    if (staende[id] !== 'angenommen') continue;
    if (ziel.art === 'besiege') jagd.add(ziel.kreatur);
    const tier = bruecke && brueckentier(ziel);
    if (tier) pflege.add(tier);
  }
  return { jagd, pflege };
}

/** Diesem Tier gilt ein laufender Reinigungsauftrag; „Fangen“ reinigt es, statt es ins Team zu nehmen. */
export const wirdGereinigt = (t: Auftragstiere, kreatur: string, befallen: boolean): boolean => befallen && t.pflege.has(kreatur);

export const giltAuftrag = (t: Auftragstiere, kreatur: string, befallen: boolean): boolean =>
  t.jagd.has(kreatur) || wirdGereinigt(t, kreatur, befallen);

export function mitAufnahmen(t: Taten, warBefallen: (id: string) => boolean): Taten {
  const dazu = t.gefangen.filter(id => brauchtBruecke(id.split(':')[0]) && !t.gereinigt.includes(id) && warBefallen(id));
  return dazu.length ? { ...t, gereinigt: [...t.gereinigt, ...dazu] } : t;
}
