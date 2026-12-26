/** D1515–D1519 · Kontrollweg am Wehr mit ?kampfprobe=1. */
import type { Auftrag } from '../data/schema.js';
import type { Kampfmeldung } from '../kampf/kampfabschluss.js';
import { lage, type Taten } from './auftraege.js';
import { bossteile } from './dauersude.js';
import { regentenfortschritt, type Heilziel, type Regentenstand } from './heilung.js';
import { markenFassung } from './marke.js';
import type { Spielstand } from './spielstand.js';

/** Das Modell liegt in der Rinne. Am Rand des 18-m-Kreises kann der Kartenpunkt schon außerhalb liegen. */
export function inReichweite(p: { x: number; z: number }, ort: readonly [number, number],
  lager: readonly [number, number, number] | null, radius: number) {
  return Math.hypot(p.x - (lager?.[0] ?? ort[0]), p.z - (lager?.[2] ?? ort[1])) <= radius;
}

/** Der Platzhalter „kapsel“ beschreibt nur die Aufstellung. Maßgeblich ist die ID im Kampfbericht. */
export function wehrsieg(regent: Heilziel, stand: Regentenstand, meldung: Kampfmeldung) {
  if (meldung.art !== 'regulaer' || !meldung.sieg || !meldung.bericht.sieg) return null;
  const [gegner] = meldung.bericht.gegner;
  if (meldung.bericht.gegner.length !== 1 || gegner.id !== regent.id || gegner.ausgang !== 'getoetet') return null;
  return regentenfortschritt(regent, stand, 'sieg');
}

/** Der Gegenstand für den Sud folgt aus dem Stand. Die Auftragslöhne bleiben bis zur Abholung bei den Gebern. */
export function wehrhinweis(stand: Spielstand, auftraege: readonly Auftrag[], taten: Taten, flut: boolean) {
  const teil = bossteile(stand).find(t => t.von === 'flussvater');
  const punkte = [
    flut ? 'Flut' : 'Staubecken',
    teil ? (stand.gebraut?.some(g => g.von === teil.von) ? 'Teil verbraut' : teil.teil === 'mark' ? 'Mark' : 'Abwurf') : 'kein Teil',
    'Markenfassung ' + markenFassung(stand),
  ];
  for (const a of auftraege) {
    if (a.ziel.art === 'regent' && a.ziel.regent === 'flussvater') {
      const status = lage(a, stand.auftraege, taten);
      punkte.push(a.titel + ' (' + (status === 'erfuellt' ? 'Lohn abholbereit' : status) + ')');
    }
  }
  return punkte.join(' · ');
}
