/**
 * BRACHLAND — welche Region gerade geladen ist (ADR-0014)
 *
 * Jede Region ist eine eigene Karte. Welche, sagt `?region=<id>`; ohne Angabe, und überall,
 * wo es keine Adresszeile gibt (Tests, Werkzeuge), ist es das Œntal. Alles, was vor dem
 * Fahlmoos gebaut wurde, sieht dadurch genau die Welt wie bisher.
 *
 * Renderfrei und ohne `content/`-Import: `bauwerke.ts` liest die Region beim Laden des
 * Moduls, und das läuft auch unter `tsx` in den Tests, wo `import.meta.glob` fehlt.
 * Ob es die Region gibt, prüft deshalb erst `main.tsx` gegen `REGIONEN`.
 */
import { ORTSPARAMETER } from './zielort.js';
import type { Region } from '../data/schema.js';

export const START_REGION = 'oental';

export type Seite = Region['nachbarn'][number]['seite'];

/** Region aus der Adresszeile. Leer oder nicht gesetzt heißt Œntal. */
export function regionAusSuche(suche: string): string {
  return new URLSearchParams(suche).get('region')?.trim().toLowerCase() || START_REGION;
}

export const AKTIVE_REGION: string =
  ORTSPARAMETER.get('region')?.trim().toLowerCase() || START_REGION;

/** Nur, was in dieser Region liegt. Aufträge, Orte und Fundstücke tragen ihre Region selbst. */
export const inRegion = <T extends { region: string }>(liste: Iterable<T>, region: string): T[] =>
  [...liste].filter(x => x.region === region);

/**
 * An welcher Kante die Spielfigur steht. `x` wächst nach Osten, `z` nach Süden
 * (`nachMetern`); `halbB`/`halbT` sind die halbe Breite und Tiefe der begehbaren Fläche.
 * Auf einer Ecke gewinnt die Seite, über die man weiter hinausgedrückt hat.
 */
export function randSeite(x: number, z: number, halbB: number, halbT: number): Seite | null {
  const ueberX = Math.abs(x) - halbB, ueberZ = Math.abs(z) - halbT;
  if (ueberX <= 0 && ueberZ <= 0) return null;
  if (ueberZ >= ueberX) return z < 0 ? 'nord' : 'sued';
  return x > 0 ? 'ost' : 'west';
}

/** Steht dieser Schalter in der Adresse auf 1? Für Regionen, die noch nicht freigegeben sind (ADR-0023). */
export const schalterAn = (schalter: string, suche: string = typeof location === 'undefined' ? '' : location.search): boolean =>
  new URLSearchParams(suche).get(schalter) === '1';

/** D1784: Das Försterhaus aus der Blender-Vorlage ist im Œntal Vorgabe (Freigabe Flo, 31.12.2026). `?foerstervorlage=0` oder `?musterhaus=0`
 * zeigt das Haus davor. Mit `?musterhaus=2` stehen wie bisher nur die Häuser, deren Schalter in der Adresse stehen. */
export function foerstervorlageAn(suche = ORTSPARAMETER.toString()): boolean {
  const parameter = new URLSearchParams(suche), wert = parameter.get('foerstervorlage');
  return parameter.has('musterhaus') ? parameter.get('musterhaus') === '2' && wert === '1'
    : wert !== '0' && regionAusSuche(suche) === START_REGION;
}

export function musterhausRunde(suche = ORTSPARAMETER.toString()) {
  return new URLSearchParams(suche).get('musterhaus') === '2' || foerstervorlageAn(suche) ? 2 : 0;
}

export const GERAETEPROBE = schalterAn('geraete');
export const WAFFENBAU_AN = schalterAn('waffenbau');
export const AUSRUESTUNG_AN = schalterAn('ausruestung');
export const GEGNERSINN = schalterAn('gegnersinn');
export const KAMPFFLUSS = schalterAn('kampffluss');
export const KAMPFPROBE = schalterAn('kampfprobe');

/** Gegenstück für Vorgaben: an, solange die Adresse den Schalter nicht auf 0 stellt (D1363). */
export const vorgabeAn = (schalter: string, suche: string = typeof location === 'undefined' ? '' : location.search): boolean =>
  new URLSearchParams(suche).get(schalter) !== '0';

/** D1596–D1600, D1646–D1666. Wetter und sichtbarer Regen, Vorgabe seit der Freigabe vom 27.12.2026. `?wetter=0` schaltet beides ab, `?regenbild=0` nur das Bild. */
export const WETTER_AN = vorgabeAn('wetter');
export const regenbildAn = (suche?: string) => vorgabeAn('wetter', suche) && vorgabeAn('regenbild', suche);
export const REGENBILD_AN = regenbildAn();

/** Die Nachbarregion hinter dieser Kante, sonst `null`. Ein Übergang mit Schalter gilt ohne ihn als Rand der Welt. */
export function nachbarAn(region: Pick<Region, 'nachbarn'>, seite: Seite | null, suche?: string): string | null {
  const n = seite ? region.nachbarn.find(x => x.seite === seite) : undefined;
  return n && (!n.schalter || schalterAn(n.schalter, suche)) ? n.region : null;
}

/** Dieselbe Adresse, andere Region. Alle übrigen Schalter (`?weite=`, `?kampf=` …) bleiben. */
export function adresseFuer(region: string, suche: string): string {
  const p = new URLSearchParams(suche);
  if (region === START_REGION) p.delete('region'); else p.set('region', region);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** So weit innerhalb der Kante kommt man an — weit genug, dass der Randhinweis nicht sofort wieder anschlägt. */
export const ANKUNFT_ABSTAND = 25;

/**
 * Wo man nach dem Übergang steht: an der Kante zur Herkunftsregion, in ihrer Mitte. Kennt die Region
 * die Herkunft nicht (alter Stand, Messadresse), ist es die Regionsmitte wie vor ADR-0014.
 */
export function ankunft(
  region: Pick<Region, 'nachbarn'>, herkunft: string, breite: number, tiefe: number,
): [number, number] {
  const seite = region.nachbarn.find(n => n.region === herkunft)?.seite;
  const b = breite / 2 - ANKUNFT_ABSTAND, t = tiefe / 2 - ANKUNFT_ABSTAND;
  switch (seite) {
    case 'nord': return [0, -t];
    case 'sued': return [0, t];
    case 'ost': return [b, 0];
    case 'west': return [-b, 0];
    default: return [0, 0];
  }
}
