/** Regionale Kennungen für die nachgewiesenen Überschneidungen des ausgelieferten Bestands. */
import KOLLISIONEN from '../../content/vorkommen-kollisionen.json';
import type { Spielstand } from '../spiel/spielstand.js';
import type { Vorkommen } from './vorkommen.js';

const kollisionen = new Map<string, readonly string[]>(Object.entries(KOLLISIONEN));
const regionalJeId = new Map<string, { id: string; region: string }>();
for (const [id, regionen] of kollisionen) {
  for (const region of regionen) regionalJeId.set(`${id}:region:${region}`, { id, region });
}

/** Der Kreaturpräfix bleibt für die vorhandene Auftragswertung erhalten. */
export function regionaleVorkommenId(id: string, region: string): string {
  return kollisionen.get(id)?.includes(region) ? `${id}:region:${region}` : id;
}

/** Historische Saat für Befall, Lauf, Beute und Rundenkampf. */
export function vorkommenSaatId(id: string): string {
  return regionalJeId.get(id)?.id ?? id;
}

/** Herkunft einer getrennten ID, auch beim Auswerten aus einer anderen geladenen Region. */
export function vorkommenRegion(id: string): string | undefined {
  return regionalJeId.get(id)?.region;
}

export function regionaleVorkommen(vorkommen: readonly Vorkommen[], region: string): Vorkommen[] {
  return vorkommen.map(v => {
    const id = regionaleVorkommenId(v.id, region);
    return id === v.id ? v : { ...v, id };
  });
}

/** Ungeklärte Altkennungen behalten ihre bisherige Wirkung vor Ort. */
export function lokaleVorkommenVermerke(ids: readonly string[], region: string): Set<string> {
  return new Set(ids.map(id => regionaleVorkommenId(id, region)));
}

type Vorkommensspuren = Pick<Spielstand, 'gefangen' | 'besiegt' | 'gereinigt' | 'begegnungen'>;

/**
 * Eindeutige Altspuren auf die Region der berichteten Tat beziehen. Ein Fang
 * hat keinen eigenen regionalen Bericht. Mehrdeutige Spuren bleiben als
 * einzelner alter Eintrag erhalten. Die Spielerposition spielt keine Rolle.
 */
export function trenneHistorischeVorkommen(stand: Vorkommensspuren): Vorkommensspuren {
  const ordneZu = (liste: string[], art?: 'getoetet' | 'gereinigt'): string[] => {
    const vorhanden = new Set(liste);
    const gezaehlt = new Set<string>();
    const neu: string[] = [];
    for (const id of liste) {
      const regionen = kollisionen.get(id);
      let schluessel = id;
      if (regionen) {
        const belege = new Set(stand.begegnungen.filter(b => !b.mensch && b.art === art
          && b.gegnerId === id && regionen.includes(b.region)).map(b => b.region));
        if (belege.size === 1) schluessel = regionaleVorkommenId(id, [...belege][0]);
        else if (regionen.some(region => vorhanden.has(regionaleVorkommenId(id, region)))) continue;
      }
      if ((regionen || regionalJeId.has(schluessel)) && gezaehlt.has(schluessel)) continue;
      gezaehlt.add(schluessel);
      neu.push(schluessel);
    }
    return neu;
  };
  return {
    gefangen: ordneZu(stand.gefangen),
    besiegt: ordneZu(stand.besiegt, 'getoetet'),
    gereinigt: ordneZu(stand.gereinigt, 'gereinigt'),
    begegnungen: stand.begegnungen.map(b => {
      const gegnerId = b.mensch ? b.gegnerId : regionaleVorkommenId(b.gegnerId, b.region);
      return gegnerId === b.gegnerId ? b : { ...b, gegnerId };
    }),
  };
}
