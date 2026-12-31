import fuchsDatei from '../../content/spuerfuchs-endzustand.json';
import { regionaleVorkommenId } from '../world/vorkommen-id.js';
import type { Spielstand } from './spielstand.js';
import { satzfassung } from './saetze.js';

const fuchs = satzfassung('content/spuerfuchs-endzustand.json', fuchsDatei);

/** Nur für das tatsächlich abgestorbene Tier. Weder Mutationsgrad noch Lebenspunkte entscheiden darüber. */
export const MARIONETTE = { id: regionaleVorkommenId(fuchs.id, 'oental'), text: fuchs.text };

export function marionettenLage(stand: Pick<Spielstand, 'marionette' | 'geheilt'> | null, region: string) {
  if (region !== 'oental' || !stand?.marionette) return 'bestand';
  // Nach Talheilung zerfällt der Antrieb. Ein abgestorbener Wirt kann nicht als gesunder Fuchs zurückkehren.
  return stand.marionette === 'erloschen' || stand.geheilt?.includes('flussvater') ? 'erloschen' : 'aktiv';
}
