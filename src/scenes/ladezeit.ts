/**
 * BRACHLAND — Ladezeit (D146, nach G-134)
 *
 * Wann standen Gelände und Bänder (Wege, Wasser, Häuser) zum ersten Mal
 * **vollständig**? Das ist der Moment, in dem ein Durchlauf von `LodTerrain`
 * bzw. `LodBaender` sein Kachelbudget nicht ausgeschöpft hat — vorher fehlt
 * am Rand noch etwas, und ein Bildschirmfoto misst einen halben Bau.
 *
 * G-134 hat gezeigt, dass diese Zahl fehlte: Der Dorf-Fall stand nach 16 s mal
 * bei 275.000, mal bei 930.000 Dreiecken, und nichts im HUD sagte, dass die
 * Szene noch lud. Jetzt steht die Ladezeit neben Bildrate und Aufrufen — auch
 * am Gerät, wo sie die eine Zahl ist, die nur das Gerät liefert.
 *
 * Gemessen ab `performance.timeOrigin` (Beginn der Navigation), in Sekunden.
 */
import { OBERFLAECHE } from '../ui/oberflaeche.js';
import { ORTSPARAMETER, ZIELORT } from '../spiel/zielort.js';
import { BODEN_AN, STREU_AN, WELTLOOK_AN, WELTMOBILIAR_AN, WELTPROGRAMME_AN } from '../world/echt.js';

export const WELTMATERIAL_VORLAUF_AN = WELTLOOK_AN && ORTSPARAMETER.get('ortsvorlauf') !== '0';
export const ORTSVORLAUF_AN = ORTSPARAMETER.get('ortstakt') === '1' && ORTSPARAMETER.get('ortsvorlauf') !== '0';
export const HOF_FICHTENVORLAUF_AN = ORTSVORLAUF_AN && ZIELORT?.id === 'milbinger';
/** D526: Erstaufnahme der Materialprogramme in der Rückansicht. */
export const WEHR_PROGRAMMVORLAUF_AN = ZIELORT?.id === 'stauwehr' && ORTSPARAMETER.get('shaderwarm') !== '0';
export const PROGRAMMVORLAUF_AN = ORTSVORLAUF_AN || WEHR_PROGRAMMVORLAUF_AN;
export const WEHR_RINDENVORLAUF_AN = ZIELORT?.id === 'stauwehr' && ORTSPARAMETER.get('rindenvorlauf') !== '0';
const fertig: Record<'terrain' | 'baender' | 'ortsvorlauf' | 'hoffichte' | 'wehrrinde' | 'weltholz' | 'weltstreu' | 'bodenflach' | 'bodenbusch' | 'weltmobiliar' | 'weltprogramme', number | null> = { terrain: null, baender: null, ortsvorlauf: null, hoffichte: null, wehrrinde: null, weltholz: null, weltstreu: null, bodenflach: null, bodenbusch: null, weltmobiliar: null, weltprogramme: null };

/** Ein Teil der Szene ist zum ersten Mal vollständig gebaut. Spätere Meldungen ändern nichts. */
export function meldeFertig(teil: keyof typeof fertig): void {
  if (fertig[teil] === null) fertig[teil] = performance.now();
}

/** Gelände und Aufsätze sind für alle Blickrichtungen gebaut. */
export function gelaendeGeladen(): boolean {
  return fertig.terrain !== null && fertig.baender !== null;
}

/** So lange wartet ein Fundtext nach Gelände und Wegen höchstens auf Mauern, Bäume und Felsen. */
export const LANDSCHAFT_FRIST_MS = 20000;
/** Steht die Landschaft, wie man sie sehen soll, samt Bauwerken? Bleibt eine Datei aus, gilt sie nach der Frist als fertig (D1095). */
export function landschaftSteht(jetzt = performance.now()): boolean {
  return ladezeit() !== null || (gelaendeGeladen() && jetzt - Math.max(fertig.terrain!, fertig.baender!) > LANDSCHAFT_FRIST_MS);
}

/** Sekunden bis zum vollständigen Aufbau einschließlich des örtlichen Materialvorlaufs. */
export function ladezeit(): number | null {
  const { terrain, baender, ortsvorlauf, hoffichte, wehrrinde, weltholz, weltstreu, bodenflach, bodenbusch, weltmobiliar, weltprogramme } = fertig;
  if (terrain === null || baender === null) return null;
  if (HOF_FICHTENVORLAUF_AN && hoffichte === null) return null;
  if (WELTMATERIAL_VORLAUF_AN && (weltholz === null || (WELTPROGRAMME_AN && weltprogramme === null) || (STREU_AN && weltstreu === null)
    || (BODEN_AN && (bodenflach === null || bodenbusch === null))
    || (WELTMOBILIAR_AN && weltmobiliar === null))) return null;
  if ((PROGRAMMVORLAUF_AN && ortsvorlauf === null) || (WEHR_RINDENVORLAUF_AN && wehrrinde === null)) return null;
  return Math.max(terrain, baender, ortsvorlauf ?? 0, hoffichte ?? 0, wehrrinde ?? 0, weltholz ?? 0, weltstreu ?? 0,
    bodenflach ?? 0, bodenbusch ?? 0, weltmobiliar ?? 0, weltprogramme ?? 0) / 1000;
}

/** D733: Dateien der Bauwerke im Umkreis des Starts. `Infinity`, bis der Umkreis feststeht. */
export const bauteile = { erwartet: 0, da: 0 };

const imAufbau = new Set<string>();
/** Ein Teil der Szene meldet je Bild, ob er noch baut, auch nach dem ersten Laden (neues Gebiet, neue Programme). */
export function meldeAufbau(teil: string, baut: boolean): void { if (baut) imAufbau.add(teil); else imAufbau.delete(teil); }
/** Solange das gilt, braucht die Szene Bilder, auch hinter einem Fenster. */
export function aufbauLaeuft(): boolean { return ladezeit() === null || imAufbau.size > 0; }

/** D1067: `?ladebild=1` deckt die Welt zu, bis sie steht, und zeigt, worauf gewartet wird. Vorgabe aus, bis Flo es gesehen hat. */
export const LADEBILD_AN = ORTSPARAMETER.get('ladebild') === '1'
  || (OBERFLAECHE && !ORTSPARAMETER.has('ladebild'));
/** Ab hier lohnt der Hinweis, dass es beim nächsten Mal schneller geht. */
export const LADEHINWEIS_AB_MS = 8000;

export interface Ladestand { text: string; da: number; von: number }
/** Was gerade fehlt, in gezählten Teilen. Keine geschätzten Prozente: Die Zahl der Programme wächst, solange Dateien ankommen. */
export function ladestand(boden: boolean, teile: { erwartet: number; da: number }, programme: { angemeldet: number; erledigt: number }): Ladestand {
  if (!boden) return { text: 'Gelände wird gebaut', da: 0, von: 0 };
  if (teile.da < teile.erwartet) return { text: 'Häuser und Pflanzen werden geladen', da: teile.da, von: Number.isFinite(teile.erwartet) ? teile.erwartet : 0 };
  if (programme.erledigt < programme.angemeldet) return { text: 'Oberflächen werden vorbereitet', da: programme.erledigt, von: programme.angemeldet };
  return { text: 'Gleich geht es los', da: 0, von: 0 };
}
