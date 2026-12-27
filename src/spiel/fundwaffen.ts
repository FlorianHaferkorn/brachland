/**
 * BRACHLAND — Fundwaffen (D912, `?fundwaffen=1`)
 *
 * Entschieden mit D399 (A-28 (6)): Man beginnt mit der Klinge, Axt und Speer findet man. Der Spalthammer liegt am Bruch,
 * die Fanggabel gibt der Förster nach seinem ersten Auftrag her (`content/oekonomie.json` `fundwaffen`). Was man besitzt, liegt im
 * Beutel, ein eigenes Feld im Spielstand gibt es nicht. Eine Waffe, die man schon geschärft hat, bleibt einem.
 *
 * Reine Regeln, ohne three.js und React. Kampf und Figur lesen `fehlt` aus den Waffenstufen.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import { AUSRUESTUNG_AN, WAFFENBAU_AN, schalterAn } from './region.js';
import type { Schmiedewaffe } from './schmiede.js';
import type { Spielstand } from './spielstand.js';

export const FUNDWAFFEN_AN = AUSRUESTUNG_AN || WAFFENBAU_AN || schalterAn('fundwaffen');
export interface Fundwaffe { waffe: Schmiedewaffe; gegenstand: string; region?: string; ort?: [number, number]; auftrag?: string }
const REGELN = OEKONOMIE_ROH.fundwaffen as { aufhebenM: number; waffen: Fundwaffe[] };
type Besitz = Pick<Spielstand, 'beutel' | 'auftraege' | 'waffenStufen'>;

const imBeutel = (f: Fundwaffe, s: Pick<Spielstand, 'beutel'>): boolean => (s.beutel[f.gegenstand] ?? 0) > 0;
/** Steht einem ohne Fund zu: geschärft in einem alten Stand oder als Lohn eines abgeholten Auftrags. */
const stehtZu = (f: Fundwaffe, s: Besitz): boolean => (s.waffenStufen?.[f.waffe] ?? 0) > 0 || !!f.auftrag && s.auftraege[f.auftrag] === 'abgeholt';

/** Waffen, die noch niemand gefunden hat. */
export const fehlendeWaffen = (s: Besitz): Schmiedewaffe[] => REGELN.waffen.filter(f => !imBeutel(f, s) && !stehtZu(f, s)).map(f => f.waffe);

/** Was einem zusteht, aber noch nicht im Beutel liegt. */
export const uebergabe = (s: Besitz): Fundwaffe[] => REGELN.waffen.filter(f => !imBeutel(f, s) && stehtZu(f, s));

/** Die Waffe, die in der Nähe liegt. */
export function waffeInDerNaehe(s: Besitz, region: string, o: { x: number; z: number }, nachWelt: (ort: [number, number]) => [number, number], bis: number = REGELN.aufhebenM):
  (Fundwaffe & { x: number; z: number }) | null {
  for (const f of REGELN.waffen) {
    if (!f.ort || f.region !== region || imBeutel(f, s) || stehtZu(f, s)) continue;
    const [x, z] = nachWelt(f.ort);
    if (Math.hypot(x - o.x, z - o.z) <= bis) return { ...f, x, z };
  }
  return null;
}

export const nimmWaffen = (s: Pick<Spielstand, 'beutel'>, welche: readonly Pick<Fundwaffe, 'gegenstand'>[]): Record<string, number> =>
  ({ ...s.beutel, ...Object.fromEntries(welche.map(f => [f.gegenstand, 1])) });
