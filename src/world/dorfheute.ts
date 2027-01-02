/** D1621–D1635. Einmal beim Laden lesen, auch für die Werkzeuge ohne Browser. */
import type { Weltdaten } from './osm.js';
import dorf from '../../content/dorfheute.json';
const parameter = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** Vorgabe an seit 27.12.2026 (Flos Ja). `dorfheute=0` zeigt den früheren Ort. */
export const dorfheuteAn = (suche: URLSearchParams) => suche.get('dorfheute') !== '0';
export const DORFHEUTE_AN = dorfheuteAn(parameter);
export const dachfeinAn = (suche: URLSearchParams) => dorfheuteAn(suche) && suche.get('dachfein') === '1';
export const DACHFEIN_AN = dachfeinAn(parameter);

type Tempogruppe = 'sicht' | 'stufen' | 'tiefe' | 'schatten' | 'graslast' | 'laub' | 'pfannen' | 'puffer' | 'nachlauf';
type Messgruppe = 'gras' | 'putzpom' | 'ranken' | 'dach' | 'block' | 'halle' | 'kleinteile'
  | Tempogruppe | 'efeu' | 'putzmuster';
/** Nur die benannte Gruppe für den Gegenlauf weglassen. Ohne Dorf bleibt jede Angabe wirkungslos. */
export function dorfmessAus(gruppe: Messgruppe, suche = parameter): boolean {
  return dorfheuteAn(suche) && suche.get('dorfmess') === gruppe;
}
/** D1700–D1702. Gegenlauf immer mit demselben Dorf und genau einer Änderung weniger. */
export function dorfversuch(gruppe: Tempogruppe | 'efeu' | 'putzmuster', suche = parameter) {
  const name = gruppe === 'efeu' ? 'dorfefeu' : gruppe === 'putzmuster' ? 'dorfputz' : 'dorftempo';
  return dorfheuteAn(suche) && suche.get(name) === '1' && !dorfmessAus(gruppe, suche);
}
export const DORF_SICHT = dorfversuch('sicht');
export const DORF_STUFEN = dorfversuch('stufen');
export const DORF_TIEFE = dorfversuch('tiefe');
export const DORF_SCHATTEN = dorfversuch('schatten');
export const DORF_GRAS = dorfversuch('graslast');
export const DORF_LAUB = dorfversuch('laub');
export const DORF_PFANNEN = dorfversuch('pfannen');
export const DORF_PUFFER = dorfversuch('puffer');
export const DORF_NACHLAUF = dorfversuch('nachlauf');
export const DORFEFEU_AN = dorfversuch('efeu');
export const DORFPUTZ_AN = dorfversuch('putzmuster');
export const DORFSTRASSE = dorf.strasse;
export type Bauzeit = keyof typeof dorf.epochen;

/** D1635. Der Spielgrundriss muss die tatsächlich gebauten Teilkörper
 * kennen. Die OSM-Polygone bleiben für Ortszuordnung und Hausnummern stehen. */
type Haus=Weltdaten['gebaeude'][number];
export function mitDorfumrissen(welt:Weltdaten, daecher:readonly Haus['lod2'][]|undefined,
  eigenbau?:(g:Haus)=>boolean):Weltdaten {
  if(!DORFHEUTE_AN || daecher?.length!==welt.gebaeude.length) return welt;
  return {...welt,gebaeude:welt.gebaeude.map((g,i)=>{
    const lod2=daecher[i];
    return lod2?.koerper?.length && !eigenbau?.(g) ? {...g,lod2} : g;
  })};
}

/** Anschlüsse der Balkonwangen nur im Mauerwerk zwischen den Fenstern.
 * 9 cm Wange, 5 cm Plattenfuge, 7,2 cm Banküberstand, 2,8 cm Spiel.
 * Die Fensterachsen sind Bruchteile der Wandlänge, der Rest in Metern.
 * Bei mindestens 3,20 m Achsabstand passen die Wangen in die Zwischenräume. */
export function balkonfugen(von: number, bis: number, felder: number, achsen: readonly number[], laenge: number) {
  const frei = dorf.wohnhaus.fensterBreiteM / 2 + .24;
  return Array.from({ length: felder + 1 }, (_,i) => {
    const u = von + (bis-von)*i/felder;
    for (const t of achsen) {
      const mitte = t*laenge;
      if (Math.abs(mitte-u) < frei) return mitte + (u < mitte ? -frei : frei);
    }
    return u;
  });
}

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
