import magdRoh from '../../content/auftraege/nach-vorher-schmecken.json';
import wartRoh from '../../content/auftraege/was-am-stollen-steht.json';
import wirtRoh from '../../content/auftraege/was-der-tresen-weiss.json';
import flussvaterRoh from '../../content/regenten/flussvater.json';
import { Auftrag, Regent } from '../data/schema.js';
import { fehlende } from './heilung.js';
import type { Spielstand } from './spielstand.js';
import { satzfassung } from './saetze.js';

const FLUSSVATER = Regent.parse(satzfassung('content/regenten/flussvater.json', flussvaterRoh));
const PROBENAUFTRAEGE = [satzfassung('content/auftraege/nach-vorher-schmecken.json', magdRoh), satzfassung('content/auftraege/was-am-stollen-steht.json', wartRoh), satzfassung('content/auftraege/was-der-tresen-weiss.json', wirtRoh)].map(roh =>
  Auftrag.pick({ id: true, belohnung: true }).parse(roh));

/** D240 ergänzte die Proben bei bestehenden Aufträgen. Alte Abholungen bleiben gültig. */
export function ergaenzeOentalProben(stand: Spielstand): Spielstand {
  if (stand.geheilt.includes(FLUSSVATER.id)) return stand;

  const nachtrag = fehlende(FLUSSVATER, stand).filter(probe =>
    PROBENAUFTRAEGE.some(auftrag =>
      stand.auftraege[auftrag.id] === 'abgeholt' && Object.hasOwn(auftrag.belohnung, probe)));
  if (nachtrag.length === 0) return stand;

  const beutel = { ...stand.beutel };
  for (const probe of nachtrag) beutel[probe] = 1;
  return { ...stand, beutel };
}
