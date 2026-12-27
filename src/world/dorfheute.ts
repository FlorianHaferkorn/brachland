/** D1621–D1635. Einmal beim Laden lesen, auch für die Werkzeuge ohne Browser. */
import dorf from '../../content/dorfheute.json';
const parameter = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const DORFHEUTE_AN = parameter.get('dorfheute') === '1';

type Messgruppe = 'gras' | 'putzpom' | 'ranken' | 'dach' | 'block' | 'halle' | 'kleinteile';
/** Nur die benannte Gruppe für den Gegenlauf weglassen. Ohne Dorf bleibt jede Angabe wirkungslos. */
export function dorfmessAus(gruppe: Messgruppe, suche = parameter): boolean {
  return suche.get('dorfheute') === '1' && suche.get('dorfmess') === gruppe;
}
export const DORFSTRASSE = dorf.strasse;
export type Bauzeit = keyof typeof dorf.epochen;

interface Bestand {
  art: string;
  flaeche: number;
  breite: number;
  tiefe: number;
  traufe: number;
  first?: number;
  dach?: number;
  holzlaube?: boolean;
}

/** Schätzung, kein Baujahr. Bauwelt §Typzuweisung, Dachneigungen und Gewichte als Annahme. */
export function bauzeit(g: Bestand, saat: number): Bauzeit {
  const t = dorf.typwahl;
  const neigung = g.first === undefined ? undefined : Math.atan2(g.first - g.traufe, g.tiefe / 2) * 180 / Math.PI;
  const sattel = g.dach === undefined || g.dach === 3100;
  if (g.holzlaube || g.art === 'farm' || g.art === 'farm_auxiliary') return 'hof';
  if (g.art === 'yes' && sattel && g.flaeche >= 380 && g.flaeche < 1500 && g.traufe < t.blockAbM &&
      g.breite >= 1.4 * g.tiefe && g.breite <= 2.6 * g.tiefe && (neigung === undefined || neigung < t.hofNeigungGrad) && saat < t.hof) return 'hof';
  const flach = g.dach === 1000 || g.dach === 2100;
  const block = g.art === 'apartments' || g.traufe >= t.blockAbM;
  if (flach || block || g.art === 'garage' || g.art === 'garages') return saat < (flach ? t.flachSiebziger : t.blockSiebziger) ? 'siebziger' : 'neu';
  if (sattel && neigung !== undefined && neigung > t.steilAbGrad && g.flaeche < t.steilUnterM2 && saat < t.steilNachkrieg) return 'nachkrieg';
  return saat < t.nachkriegBis ? 'nachkrieg' : saat < t.siebzigerBis ? 'siebziger' : 'neu';
}

/** Stufe 3 entscheidet der Hausbau erst bei nachgewiesenem Mauerrest.
 *  Der Randwürfel ist vom Schadenswurf unabhängig. Ein bewohnter Grundriss
 *  hat Abstand null, auch wenn sein Mittelpunkt jenseits der Pflegezone liegt. */
export function dorfstufe(abstand: number, rand: number, schaden: number, vorgabe?: number): number {
  if (vorgabe !== undefined) return vorgabe;
  if (abstand <= dorf.strasse.radiusM && (abstand < dorf.randAbM || rand >= dorf.aufgabeAmRand)) return 0;
  return schaden < dorf.verlassen ? 1 : 2;
}

/** Annahme: Der große, unbesetzte Mehrgeschosser ist für die kleine Enklave
 * zu aufwendig. Ausgenommen bleiben die unmittelbar genutzten Nachbarhäuser. */
export function aufgegebenerBlock(art:string, flaeche:number, ebenen:number, abstand:number) {
  return (art==='yes' || art==='apartments' || art==='residential') && ebenen>=2
    && flaeche>=dorf.wohnblock.flaecheAbM2 && abstand>=dorf.wohnblock.abstandAbM;
}
