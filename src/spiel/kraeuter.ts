/**
 * BRACHLAND — Kräuter pflücken (D907)
 *
 * Die Beigaben der Sudflasche stehen seit D393 im Bestand, wuchsen aber nirgends. Die Stellen liegen in
 * `content/sammelstellen.json` und kommen aus dem Gelände (`tools/sammelstellen.ts`): Fichten am Weg, nasser Boden am
 * Bach, trockene Wiese. Gepflückt steht dort einige Rasten lang nichts. Meisterwurz und
 * Enzian für die Dauersude (D908) stehen weit oben, je Stelle ein Stück, und kommen nicht wieder.
 *
 * Abweichung von der Wirklichkeit (D398): Fichtenspitzen gibt es nur im Mai und Juni, und keine Pflanze ist nach zwei
 * Rasten wieder da. Beides zugunsten des Spiels.
 *
 * Vorgabe seit D1363, `?flasche=0` schaltet ab. Ohne three.js und React.
 */
import SAMMELSTELLEN_ROH from '../../content/sammelstellen.json';
import { Sammelstellen, type Gegenstand } from '../data/schema.js';
import type { Spielstand } from './spielstand.js';

export const SAMMELSTELLEN = Sammelstellen.parse(SAMMELSTELLEN_ROH);
export interface Stelle { id: string; gegenstand: string; x: number; z: number; /** D908: wächst nicht nach. */ einmalig?: true }
type Pflueckstand = Pick<Spielstand, 'beutel' | 'reviere' | 'gepflueckt'>;
type Bestand = ReadonlyMap<string, Pick<Gegenstand, 'traglast'>>;

/** Alle Stellen einer Region in Metern. `nachWelt` rechnet Breite und Länge um (`nachMetern`). */
export const stellenIn = (region: string, nachWelt: (ort: [number, number]) => [number, number]): Stelle[] =>
  SAMMELSTELLEN.stellen.filter(s => s.region === region).map(s => { const [x, z] = nachWelt(s.ort); return { id: s.id, gegenstand: s.gegenstand, x, z, ...(s.einmalig ? { einmalig: true as const } : {}) }; });

export function istNachgewachsen(o: Pick<Stelle, 'id' | 'einmalig'>, s: Pflueckstand): boolean {
  const bei = s.gepflueckt?.[o.id];
  return bei === undefined || !o.einmalig && s.reviere.rasten - bei >= SAMMELSTELLEN.nachRasten;
}

/** Die nächste Stelle in Griffweite, an der gerade etwas wächst. */
export function naechsteStelle(stellen: readonly Stelle[], x: number, z: number, s: Pflueckstand): Stelle | null {
  let beste: Stelle | null = null, nah = SAMMELSTELLEN.reichweiteM;
  for (const o of stellen) {
    const d = Math.hypot(o.x - x, o.z - z);
    if (d <= nah && istNachgewachsen(o, s)) { nah = d; beste = o; }
  }
  return beste;
}

/** Wie viele noch in den Beutel passen, höchstens eine Ernte. */
export const passtNoch = (gegenstand: string, s: Pick<Spielstand, 'beutel'>, gegenstaende: Bestand): number =>
  Math.max(0, Math.min(SAMMELSTELLEN.menge, (gegenstaende.get(gegenstand)?.traglast ?? Infinity) - (s.beutel[gegenstand] ?? 0)));

/** Pflücken. `null`, wenn nichts da ist oder nichts mehr passt; dann bleibt die Stelle stehen. */
export function pfluecke(o: Pick<Stelle, 'id' | 'gegenstand' | 'einmalig'>, s: Pflueckstand, gegenstaende: Bestand):
  { stand: Pick<Spielstand, 'beutel' | 'gepflueckt'>; menge: number } | null {
  const menge = istNachgewachsen(o, s) ? Math.min(o.einmalig ? 1 : Infinity, passtNoch(o.gegenstand, s, gegenstaende)) : 0;
  if (!menge) return null;
  return { menge, stand: { beutel: { ...s.beutel, [o.gegenstand]: (s.beutel[o.gegenstand] ?? 0) + menge }, gepflueckt: { ...s.gepflueckt, [o.id]: s.reviere.rasten } } };
}
