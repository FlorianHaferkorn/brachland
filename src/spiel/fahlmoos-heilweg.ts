import { z } from 'zod';
import wegRoh from '../../content/orte/torfhuette-stecherin/heilweg.json';
import brutmutterRoh from '../../content/regenten/brutmutter.json';
import { Ort, Regent } from '../data/schema.js';
import type { Taten } from './auftraege.js';
import { regentAbgeschlossen, regentenlage, type Regentenstand } from './heilung.js';
import { satzfassung } from './saetze.js';

const BRUTMUTTER = Regent.parse(satzfassung('content/regenten/brutmutter.json', brutmutterRoh));
const HEILWEG = z.object({
  geber: Ort.shape.id,
  mitProben: Ort.shape.text,
  ohneProben: Ort.shape.text,
}).strict().parse(satzfassung('content/orte/torfhuette-stecherin/heilweg.json', wegRoh));

/** Im Altstand kann der Sieg am Gelege bereits gelten, obwohl die Regentenliste fehlt. */
export function fahlmoosAuftragstaten(region: string, taten: Taten): Taten {
  const id = BRUTMUTTER.id;
  if (region === BRUTMUTTER.region && !taten.regenten.includes(id)
      && regentAbgeschlossen(id, { besiegt: taten.besiegt })) {
    return { ...taten, regenten: [...taten.regenten, id] };
  }
  return taten;
}

/** Weg zwischen den beiden vorhandenen Orten, solange die Region noch Heilung braucht. */
export function fahlmoosHeilhinweis(ort: string, stand: Regentenstand): string | undefined {
  if (ort !== HEILWEG.geber && ort !== BRUTMUTTER.id) return undefined;
  const lage = regentenlage(BRUTMUTTER, stand);
  if (ort === HEILWEG.geber && lage === 'bereit') return HEILWEG.mitProben;
  if (ort === BRUTMUTTER.id && lage === 'unvollstaendig') return HEILWEG.ohneProben;
  return undefined;
}
