import { z } from 'zod';
import berichtDatei from '../../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import torfstadelRoh from '../../content/orte/torfstadel.json';
import texteRoh from '../../content/orte/torfstadel/wandel.json';
import brutmutter from '../../content/regenten/brutmutter.json';
import { Ort } from '../data/schema.js';
import { istLeergetoetet, revierZustaende, type Revierregeln, type Revierwelt } from './reviere.js';
import type { Spielstand } from './spielstand.js';
import { satzfassung } from './saetze.js';

const bericht = satzfassung('content/auftraege/wenn-die-brutwaerme-nachlaesst.json', berichtDatei);

const TORFSTADEL = Ort.parse(satzfassung('content/orte/torfstadel.json', torfstadelRoh));
const TEXTE = z.object({
  ort: Ort.shape.text,
  leben: Ort.shape.text,
  leer: Ort.shape.text,
  bericht: Ort.shape.text,
  rast: Ort.shape.text,
  rastLeer: Ort.shape.text,
}).strict().parse(satzfassung('content/orte/torfstadel/wandel.json', texteRoh));

type Wandelstand = Pick<Spielstand,
  'region' | 'geheilt' | 'auftraege' | 'besiegt' | 'gefangen' | 'gereinigt' | 'begegnungen' | 'reviere'>;

/** Beobachtung im Ortsfenster und Quittung für eine bestätigte Rast am Torfstadel. */
export function torfstadelWandel(
  ort: string | undefined, stand: Wandelstand, welt: Revierwelt, regeln: Revierregeln,
): { ortstext: string; rasttext: string } | undefined {
  if (ort !== TORFSTADEL.id || stand.region !== TORFSTADEL.region || !stand.geheilt.includes(satzfassung('content/regenten/brutmutter.json', brutmutter).id)) {
    return undefined;
  }

  const revier = welt.revierAnGeo(...TORFSTADEL.ort);
  const zustand = revier && revierZustaende(welt, stand).get(revier.id);
  const leer = !!zustand && istLeergetoetet(zustand, regeln);
  const ortstext = `${TEXTE.ort} ${leer ? TEXTE.leer : TEXTE.leben}`;
  return {
    ortstext: stand.auftraege[bericht.id] === 'abgeholt' ? `${ortstext} ${TEXTE.bericht}` : ortstext,
    rasttext: leer ? TEXTE.rastLeer : TEXTE.rast,
  };
}
