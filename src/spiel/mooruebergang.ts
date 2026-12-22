import texte from '../../content/orte/torfstadel/uebergang.json';
import rueckweg from '../../content/orte/torfhuette-stecherin/rueckmeldung.json';
import kirche from '../../content/orte/kirche-nordhang.json';
import abgabe from '../../content/auftraege/was-danach-waechst.json';
import bericht from '../../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import flussvater from '../../content/regenten/flussvater.json';
import brutmutter from '../../content/regenten/brutmutter.json';
import { ANKUNFT_ABSTAND } from './region.js';
import type { Spielstand } from './spielstand.js';

/** Anschluss erst nach den örtlichen Aufträgen. Der Grenzübertritt selbst bleibt jederzeit möglich. */
export function mooruebergang(
  region: string | undefined,
  stand: Pick<Spielstand, 'talwandel' | 'auftraege' | 'geheilt' | 'letzteZuflucht' | 'orte'>,
  abstandNordrand: number,
): { titel: string; text: string } | undefined {
  if (region !== kirche.region || !stand.talwandel || !stand.geheilt.includes(flussvater.id)
    || stand.auftraege[abgabe.id] !== 'abgeholt') return;
  if (stand.geheilt.includes(brutmutter.id) && stand.auftraege[bericht.id] === 'abgeholt') {
    // Der Hinweis für die Ankunft soll nach der Rückkehr nicht im ganzen Tal stehen bleiben.
    // Direkt hinter der Grenze kann die Kirchenrast noch vom Hinweg stammen.
    if (abstandNordrand <= 2 * ANKUNFT_ABSTAND || (abstandNordrand <= 300 && stand.letzteZuflucht !== kirche.id)) {
      return { titel: texte.heimkehr, text: rueckweg.heimkehr.oental };
    }
    return;
  }
  if (abstandNordrand <= 2 * ANKUNFT_ABSTAND) return texte.nordrand;
  if (abstandNordrand <= 300 && stand.orte.includes(kirche.id)) return texte.kirche;
  return texte.aufbruch;
}
