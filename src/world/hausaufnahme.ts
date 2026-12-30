/**
 * Aufmaß eines Hauses (D1410): Der Hausgenerator in `terrain.ts` meldet hier Umriss, Höhen, Dachform, Fenster und Tür,
 * so wie er sie gerade gebaut hat. Der Altbau-Baukasten (`altbau.ts`) stellt daraus dieselbe Hülle in feinerer Ausführung.
 * Kein three.js: Die Prüfungen laufen in Node.
 */
import type { Fluegel, Lage, Winkeldach } from './winkeldach.js';

type Punkt2 = readonly [number, number];
export interface Oeffnung { x: number; z: number; nx: number; nz: number; breite: number; unten: number; oben: number }
export interface Hausmass {
  /** Geschlossener Umriss in Weltmetern; `(dz, −dx)` einer Kante zeigt nach außen. */
  umriss: readonly Punkt2[];
  boden: number;
  /** Unterkante der Wände, unter dem tiefsten Gelände. */
  fuss: number;
  dach: Winkeldach;
  fluegel: readonly Fluegel[];
  /** Umriss im System des Daches und der Rückweg in die Welt. */
  ring: readonly Lage[];
  welt: (u: number, v: number) => [number, number];
  fenster: Oeffnung[];
  tuer?: Oeffnung;
}

export interface Zugang { ab: number; bis: number; art: 'platten' | 'treppe' | 'rampe' | 'podest' }
interface Aufnahme { zugaenge?: Zugang[]; fenster: Oeffnung[]; tuer?: Oeffnung; hausmass?: Hausmass; altbau?: boolean }
/** Gesetzt nur während `nimmHausAuf`; sonst kosten die Meldungen im Hausgenerator einen Vergleich. */
export const AUFNAHME: { laeuft: Aufnahme | null } = { laeuft: null };

/** Baut mit `bau` genau ein Haus und gibt sein Aufmaß zurück; `null`, wenn es kein geneigtes oder flaches Dach auf Wänden ist. */
export function nimmHausAuf(bau: () => { dispose(): void } | null): Hausmass | null {
  const a: Aufnahme = { fenster: [], altbau: true };
  AUFNAHME.laeuft = a;
  try { bau()?.dispose(); } finally { AUFNAHME.laeuft = null; }
  return a.hausmass ? { ...a.hausmass, fenster: a.fenster, tuer: a.tuer } : null;
}

/** Eigene Altbauten übernehmen das historische Aufmaß, Rastmarken die Tür der aktiven Hülle. */
export function nimmOeffnungen(bau: () => { dispose(): void } | null, altbau = true): Pick<Hausmass, 'fenster' | 'tuer'> {
  // Am Stadel können noch mehrere Tennentore nach der Haustür gemeldet
  // werden. Die Rastmarke bleibt bei der schmalen Fußgängertür.
  let tuer: Oeffnung | undefined;
  const a: Aufnahme = { fenster: [], altbau, set tuer(t: Oeffnung | undefined) {
    if (altbau || !tuer || (t && t.breite < tuer.breite)) tuer=t;
  } };
  AUFNAHME.laeuft = a;
  try { bau()?.dispose(); } finally { AUFNAHME.laeuft = null; }
  return { fenster: a.fenster, tuer };
}

export function meldeDach(m: Omit<Hausmass, 'fenster' | 'tuer'>): void {
  if (AUFNAHME.laeuft) AUFNAHME.laeuft.hausmass = { ...m, fenster: [] };
}
