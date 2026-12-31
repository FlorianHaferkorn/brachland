import texteDatei from '../../content/orte/torfstadel/uebergang.json';
import rueckweg from '../../content/orte/torfhuette-stecherin/rueckmeldung.json';
import kircheDatei from '../../content/orte/kirche-nordhang.json';
import abgabe from '../../content/auftraege/was-danach-waechst.json';
import bericht from '../../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import flussvater from '../../content/regenten/flussvater.json';
import brutmutter from '../../content/regenten/brutmutter.json';
import { ANKUNFT_ABSTAND } from './region.js';
import type { Spielstand } from './spielstand.js';
import { satzfassung } from './saetze.js';

const texte = satzfassung('content/orte/torfstadel/uebergang.json', texteDatei);
const kirche = satzfassung('content/orte/kirche-nordhang.json', kircheDatei);

/** Anschluss erst nach den örtlichen Aufträgen. Der Grenzübertritt selbst bleibt jederzeit möglich. */
export function mooruebergang(
  region: string | undefined,
  stand: Pick<Spielstand, 'talwandel' | 'auftraege' | 'geheilt' | 'letzteZuflucht' | 'orte'>,
  abstandNordrand: number,
): { titel: string; text: string } | undefined {
  if (region !== kirche.region || !stand.talwandel || !stand.geheilt.includes(satzfassung('content/regenten/flussvater.json', flussvater).id)
    || stand.auftraege[satzfassung('content/auftraege/was-danach-waechst.json', abgabe).id] !== 'abgeholt') return;
  if (stand.geheilt.includes(satzfassung('content/regenten/brutmutter.json', brutmutter).id) && stand.auftraege[satzfassung('content/auftraege/wenn-die-brutwaerme-nachlaesst.json', bericht).id] === 'abgeholt') {
    // Der Hinweis für die Ankunft soll nach der Rückkehr nicht im ganzen Tal stehen bleiben.
    // Direkt hinter der Grenze kann die Kirchenrast noch vom Hinweg stammen.
    if (abstandNordrand <= 2 * ANKUNFT_ABSTAND || (abstandNordrand <= 300 && stand.letzteZuflucht !== kirche.id)) {
      return { titel: texte.heimkehr, text: satzfassung('content/orte/torfhuette-stecherin/rueckmeldung.json', rueckweg).heimkehr.oental };
    }
    return;
  }
  if (abstandNordrand <= 2 * ANKUNFT_ABSTAND) return texte.nordrand;
  if (abstandNordrand <= 300 && stand.orte.includes(kirche.id)) return texte.kirche;
  return texte.aufbruch;
}
