/**
 * BRACHLAND — Den vollen Eimer tragen (D797)
 *
 * Übersetzt je Bild, was die Spielfigur gerade tut, in die Regeln aus `spiel/eimer.ts` (D867): Wer rennt, verschüttet;
 * wer kämpft, klettert oder rollt, stellt ab. Rein, ohne three.js und React; Bild und Taste in `scenes/Eimertraeger.tsx`.
 */
import type { Eimerstand } from '../data/schema.js';
import { nimmAuf, ruck, schoepfe, trage, vorHandtat, type Eimerregeln, type Handtat, type Punkt } from '../spiel/eimer.js';

/** Was die Szene über die Figur weiß. Zähler steigen je Ereignis, damit kein Bild eines verschluckt oder doppelt zählt. */
export interface Tragelage {
  ort: Punkt;
  /** m/s in der Ebene. */
  tempo: number;
  /** Was gerade eine freie Hand braucht, sonst `null`. */
  tat: Handtat | null;
  spruenge: number; treffer: number; stuerze: number;
}
export interface Tragezaehler { spruenge: number; treffer: number; stuerze: number }

/** Meter vor der Figur, an denen der Eimer abgestellt wird: neben dem Fuß, nicht im Körper. */
export const ABSTELLWEITE = 0.45;

/** Seitlich links neben der Figur; `blick` 0 schaut nach -Z. */
export const abstellort = (x: number, z: number, blick: number): Punkt =>
  [x - Math.cos(blick) * ABSTELLWEITE, z + Math.sin(blick) * ABSTELLWEITE];

/**
 * Ein Bild. Reihenfolge: erst die Rucke, dann abstellen, dann der Weg — wer getroffen wird, verschüttet, bevor er den Eimer
 * aus der Hand gibt. `alt` sind die Zähler des vorigen Bilds; ein neu geladener Stand übernimmt sie, ohne etwas zu verlieren.
 */
export function trageschritt(r: Eimerregeln, e: Eimerstand | undefined, l: Tragelage, alt: Tragezaehler, dt: number, ab: Punkt = l.ort):
{ stand: Eimerstand | undefined; verschuettet: number } {
  if (!e || e.wo !== 'hand') return { stand: e, verschuettet: 0 };
  let stand: Eimerstand = e, verschuettet = 0;
  const nimm = (x: { stand: Eimerstand; verschuettet: number }) => { stand = x.stand; verschuettet += x.verschuettet; };
  if (l.stuerze > alt.stuerze) nimm(ruck(r, stand, 'sturz'));
  if (l.treffer > alt.treffer) nimm(ruck(r, stand, 'treffer'));
  if (l.spruenge > alt.spruenge) nimm(ruck(r, stand, 'sprung'));
  if (l.tat) {
    const vor = stand.fuellung;
    stand = vorHandtat(stand, l.tat, ab)!;
    return { stand, verschuettet: verschuettet + (vor - stand.fuellung) * r.liter };
  }
  nimm(trage(r, stand, l.tempo, dt));
  return { stand, verschuettet };
}

export type Eimerangebot = 'aufnehmen' | 'fuellen' | 'abstellen';

/**
 * Was die Aktionstaste mit dem Eimer täte. Füllen geht erst, wenn der Eimer im Spiel ist (`e`), sonst liegt keiner da.
 * Abstellen geht immer, solange er in der Hand ist.
 */
export function eimerangebot(r: Eimerregeln, e: Eimerstand | undefined, wer: Punkt, becken: Punkt): Eimerangebot | null {
  if (!e || (e.wo !== 'hand' && e.wo !== 'steht')) return null;
  const nah = (p: Punkt) => Math.hypot(wer[0] - p[0], wer[1] - p[1]) <= r.reichweite;
  const inReichweite = e.wo === 'hand' || nah(e.ort!);
  if (inReichweite && nah(becken) && e.fuellung < r.fuellung - 0.02) return 'fuellen';
  return e.wo === 'hand' ? 'abstellen' : inReichweite ? 'aufnehmen' : null;
}

export function tuEimer(r: Eimerregeln, e: Eimerstand, was: Eimerangebot, wer: Punkt, becken: Punkt, ab: Punkt): Eimerstand {
  if (was === 'fuellen') return schoepfe(r, e, wer, becken) ?? e;
  if (was === 'aufnehmen') return nimmAuf(r, e, wer);
  return vorHandtat(e, 'waffe', ab)!;
}

/** Muss der Stand jetzt gesichert werden? Beim Wechsel der Hand sofort, beim Verschütten in Schritten von 5 %. */
export const sichernNoetig = (gesichert: Eimerstand | undefined, jetzt: Eimerstand | undefined): boolean =>
  gesichert !== jetzt && (gesichert?.wo !== jetzt?.wo || gesichert?.ort !== jetzt?.ort
    || Math.abs((gesichert?.fuellung ?? 0) - (jetzt?.fuellung ?? 0)) >= 0.05
    || (jetzt?.fuellung === 0 && gesichert?.fuellung !== 0));
