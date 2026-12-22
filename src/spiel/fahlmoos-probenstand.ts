import karteRoh from '../../content/auftraege/die-karte-hinter-glas.json';
import eiRoh from '../../content/auftraege/ein-gelege-ohne-fahl.json';
import kernRoh from '../../content/auftraege/was-unter-dem-torf-bruetet.json';
import brutmutterRoh from '../../content/regenten/brutmutter.json';
import { Auftrag, Regent } from '../data/schema.js';
import { werteZiel } from './auftraege.js';
import { fahlmoosAuftragstaten } from './fahlmoos-heilweg.js';
import { fehlende } from './heilung.js';
import type { Spielstand } from './spielstand.js';

const BRUTMUTTER = Regent.parse(brutmutterRoh);
const PROBENAUFTRAEGE = [karteRoh, eiRoh, kernRoh].map(roh => Auftrag.parse(roh));

/** Fehlende Reinkulturen aus belegten Abholungen bis zur bestätigten Heilung wiederherstellen. */
export function ergaenzeFahlmoosProben(stand: Spielstand): Spielstand {
  if (stand.geheilt.includes(BRUTMUTTER.id)) return stand;
  const fehlt = fehlende(BRUTMUTTER, stand);
  if (!fehlt.length) return stand;

  const taten = fahlmoosAuftragstaten(BRUTMUTTER.region, stand);
  const nachtrag: Record<string, number> = {};
  for (const auftrag of PROBENAUFTRAEGE) {
    if (stand.auftraege[auftrag.id] !== 'abgeholt' || !werteZiel(auftrag.ziel, taten).erfuellt) break;
    for (const probe of fehlt) {
      if ((auftrag.belohnung[probe] ?? 0) > 0) nachtrag[probe] = 1;
    }
  }
  return Object.keys(nachtrag).length ? { ...stand, beutel: { ...stand.beutel, ...nachtrag } } : stand;
}
