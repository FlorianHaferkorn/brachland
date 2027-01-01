import { z } from 'zod';
import roh from '../../content/fragmente/gespraeche/flussvater-protokoll.json';
import { Fragment } from '../data/schema.js';
import { satzfassung } from './saetze.js';

// Der Text kommt aus der Ansprache. Seine Position ergibt sich aus dem Regentenort.
const Protokollfragment = Fragment.pick({ id: true, region: true, titel: true, text: true })
  .extend({ regent: z.string().regex(/^[a-z0-9-]+$/) }).strict();
export const FLUSSVATER_PROTOKOLL = Protokollfragment.parse(satzfassung('content/fragmente/gespraeche/flussvater-protokoll.json', roh));

interface Protokollstand {
  readonly geheilt?: readonly string[];
  readonly fragmente: readonly string[];
}

interface Regentenort {
  readonly id: string;
  readonly region: string;
}

export type Protokolllage = 'verschlossen' | 'ansprechbar' | 'gelesen';

/** Für die Anzeige am Regentenort, ohne etwas zu vergeben. */
export function protokollAmRegenten(stand: Protokollstand, ort: Regentenort): Protokolllage {
  const { id, region, regent } = FLUSSVATER_PROTOKOLL;
  if (ort.id !== regent || ort.region !== region || !stand.geheilt?.includes(regent)) {
    return 'verschlossen';
  }
  return stand.fragmente.includes(id) ? 'gelesen' : 'ansprechbar';
}

/** Beim Ansprechen prüfen. Der vorhandene Fundpfad öffnet und speichert das Fragment. */
export function protokollNachAnsprache(stand: Protokollstand, ort: Regentenort, regentNah: boolean): string | undefined {
  if (!regentNah || protokollAmRegenten(stand, ort) === 'verschlossen') return undefined;
  return FLUSSVATER_PROTOKOLL.id;
}
