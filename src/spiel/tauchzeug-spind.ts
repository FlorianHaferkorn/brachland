import { z } from 'zod';
import schuppenRoh from '../../content/orte/schuppen-nordufer.json';
import tafelRoh from '../../content/fragmente/absetzbecken.json';
import tauchzeugRoh from '../../content/gegenstaende/tauchzeug.json';
import texteRoh from '../../content/orte/schuppen-nordufer/tauchzeug-spind.json';
import { Fragment, Gegenstand, Ort } from '../data/schema.js';
import type { Spielstand } from './spielstand.js';
import { satzfassung } from './saetze.js';

const SCHUPPEN = Ort.pick({ id: true, region: true }).parse(satzfassung('content/orte/schuppen-nordufer.json', schuppenRoh));
const TAFEL = Fragment.pick({ id: true }).parse(satzfassung('content/fragmente/absetzbecken.json', tafelRoh));
const TAUCHZEUG = Gegenstand.parse(satzfassung('content/gegenstaende/tauchzeug.json', tauchzeugRoh));
const TEXTE = z.object({
  verschlossen: Ort.shape.text,
  bereit: Ort.shape.text,
  leer: Ort.shape.text,
  aktion: z.string().min(1),
  entnommen: Ort.shape.text,
}).strict().parse(satzfassung('content/orte/schuppen-nordufer/tauchzeug-spind.json', texteRoh));

export const TAUCHZEUG_ENTNOMMEN = TEXTE.entnommen;

type Spindstand = Pick<Spielstand, 'region' | 'fragmente' | 'beutel'>;
type Spindlage = 'verschlossen' | 'bereit' | 'leer';
export type Spindansicht = { text: string; offen: boolean; aktion?: string };

function spindlage(ort: string | undefined, stand: Spindstand): Spindlage | undefined {
  if (ort !== SCHUPPEN.id || stand.region !== SCHUPPEN.region) return undefined;
  if ((stand.beutel[TAUCHZEUG.id] ?? 0) > 0) return 'leer';
  return stand.fragmente.includes(TAFEL.id) ? 'bereit' : 'verschlossen';
}

export function tauchzeugSpind(ort: string | undefined, stand: Spindstand): Spindansicht | undefined {
  const lage = spindlage(ort, stand);
  if (!lage) return undefined;
  return { text: TEXTE[lage], offen: lage === 'leer', ...(lage === 'bereit' ? { aktion: TEXTE.aktion } : {}) };
}

/** Nach ausdrücklich bestätigter Ortsaktion. Die Tafel bleibt als Lesebeleg im Heft. */
export function entnimmTauchzeug<T extends Spindstand>(ort: string | undefined, stand: T): T {
  if (spindlage(ort, stand) !== 'bereit') return stand;
  return { ...stand, beutel: { ...stand.beutel, [TAUCHZEUG.id]: 1 } };
}
