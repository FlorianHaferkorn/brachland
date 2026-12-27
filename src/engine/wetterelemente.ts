/** D1596–D1600. Alle Faktoren sind Spielsetzungen aus wetter.json. */
import werte from '../../content/wetter.json';
import { PHYSIK } from './physik.js';

const E = werte.elemente;
type Regen = { regenMmH: number };
export type Bodenwetter = { bodennaesse: number };

const benetzung = (w: Regen) => Math.min(1, w.regenMmH / E.regenVollMmH);

/** Exponiertes Brenngut kühlt durch Verdampfen ab. Die Gaszufuhr bleibt gleich.
 * Lineare Näherung am Beginn des kurzen Stoßes, kein Wärmemodell des Fells. */
export function nachbrandAnteil(w: Regen): number {
  return 1 - E.brandVerlust * benetzung(w);
}

/** Nur der ausgepackte Zunder wird beim Einsatz nass. Kein Verlust im Beutel. */
export function zunderFokus(punkte: number, w: Regen): number {
  return Math.max(1, Math.round(punkte * (1 - E.zunderVerlust * benetzung(w))));
}

/** Im Rundenkampf gibt es keinen Abstand. Ein zusätzlicher leitender Pfad am
 * Boden wird als größere Trefferchance der betreffenden Züge abgebildet.
 * Es wächst keine Funkenstrecke in der Luft. */
export function stromBonus(zug: string, w: Bodenwetter): number {
  return E.stromZuege.includes(zug) ? E.stromBonus * w.bodennaesse : 0;
}

/** Nur bei durchgehendem Kontakt zwischen Litze, Boden und Ziel.
 * Die effektive Breite des leitenden Saums in m ist eine Spielsetzung. */
export function bodenleitung(w: Bodenwetter): number {
  return E.stromBodenM * w.bodennaesse;
}

/** Weg in m eines gerade freigesetzten Korns aus Ruhe bei kurzzeitig konstantem
 * Wind in m/s. Lineare Reibung, Endgeschwindigkeit v = g·τ, Auftrieb gegenüber
 * dem Gewicht vernachlässigt. Regen drosselt die Freisetzung der Blüten. */
export function pollenflug(w: Regen & { windX: number; windZ: number }, sekunden: number) {
  const tau = E.pollenSinkenMs / PHYSIK.schwerkraft;
  const wegJeTempo = sekunden + tau * Math.expm1(-sekunden / tau);
  return {
    x: w.windX * wegJeTempo, y: -E.pollenSinkenMs * wegJeTempo, z: w.windZ * wegJeTempo,
    freisetzung: 1 - benetzung(w),
  };
}
