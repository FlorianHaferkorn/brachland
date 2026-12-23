/**
 * BRACHLAND — Sudflasche: Heilung zwischen den Kämpfen (D900)
 *
 * Seit D780 behält die Figur ihre Wunden, bis sie an einer Zuflucht rastet. Unterwegs half nichts: Der Kräutersud
 * wirkt nur im Rundenkampf. Die Flasche steht seit D393 in `content/oekonomie.json`, hier wird sie benutzt.
 *
 * Voll ist sie nach jeder Rast. Das wird nicht geschrieben, sondern folgt aus `reviere.rasten`; so kann die Rast es
 * nicht vergessen. Ist sie leer, füllt ein loser Kräutersud aus dem Beutel einen Schluck nach. Die Magd vergrößert und
 * verstärkt sie. Im Kampf trinkt noch niemand: Dafür braucht es Haltung, Dauer und Messung in `src/kampf/`.
 *
 * Abweichung von der Wirklichkeit (D398): Ein Sud schließt keine Wunde in einer Sekunde. Er tut es dem Spiel zuliebe.
 *
 * Im Spiel erst mit `?flasche=1`. Ohne three.js und React.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import { reicht, ziehe } from './oekonomie.js';
import { schalterAn } from './region.js';
import type { Spielstand } from './spielstand.js';
import type { Tauschzeile } from './tausch.js';

export const FLASCHE_AN = schalterAn('flasche');
/** Lose Schlucke im Beutel: Belohnung vieler Aufträge. */
export const LOSER_SUD = 'kraeutersud';

const F = OEKONOMIE_ROH.flasche;
type Flaschenstand = Pick<Spielstand, 'beutel' | 'reviere' | 'flasche'>;
export interface Flascheninhalt { schlucke: number; hoechstens: number; /** Heilung je Schluck, Anteil am vollen Leben. */ staerke: number; lose: number }

const LEER: NonNullable<Spielstand['flasche']> = { rast: 0, getrunken: 0, schlucke: 0, staerke: 0 };
const begrenzt = (n: number, max: number) => Math.max(0, Math.min(max, n));

export function flascheninhalt(s: Flaschenstand): Flascheninhalt {
  const f = s.flasche ?? LEER;
  const hoechstens = F.schlucke.start + begrenzt(f.schlucke, F.schlucke.max - F.schlucke.start);
  const getrunken = f.rast === s.reviere.rasten ? f.getrunken : 0;
  return {
    schlucke: begrenzt(hoechstens - getrunken, hoechstens), hoechstens,
    staerke: Math.round((F.staerke.start + begrenzt(f.staerke, F.staerke.stufen) * F.staerke.jeStufe) * 100) / 100,
    lose: Math.max(0, s.beutel[LOSER_SUD] ?? 0),
  };
}

export type Schluck =
  | { art: 'getrunken'; leben: number; stand: Partial<Pick<Spielstand, 'beutel' | 'flasche'>> }
  | { art: 'heil' | 'leer' };

/** Einen Schluck nehmen. `leben` ist der Lebensvorrat als Anteil 0…1 (`kampf/lebensvorrat.ts`). */
export function trinke(s: Flaschenstand, leben: number): Schluck {
  if (leben >= 1) return { art: 'heil' };
  const i = flascheninhalt(s), voller = Math.min(1, leben + i.staerke);
  if (i.schlucke > 0) {
    const f = s.flasche ?? LEER, rast = s.reviere.rasten;
    return { art: 'getrunken', leben: voller, stand: { flasche: { ...f, rast, getrunken: (f.rast === rast ? f.getrunken : 0) + 1 } } };
  }
  if (i.lose > 0) return { art: 'getrunken', leben: voller, stand: { beutel: { ...s.beutel, [LOSER_SUD]: i.lose - 1 } } };
  return { art: 'leer' };
}

/** D902: ein Heilmittel aus dem Beutel nehmen (Harzverband, Quellwasser, loser Sud). `anteil` steht am Gegenstand. */
export function nimm(id: string, anteil: number, s: Pick<Spielstand, 'beutel'>, leben: number): Schluck {
  const n = s.beutel[id] ?? 0;
  if (n < 1) return { art: 'leer' };
  if (leben >= 1) return { art: 'heil' };
  return { art: 'getrunken', leben: Math.min(1, leben + anteil), stand: { beutel: { ...s.beutel, [id]: n - 1 } } };
}

const prozent = (anteil: number) => `${Math.round(anteil * 100)} %`;

/** Was die Magd an der Flasche noch machen kann. Fertig Ausgebautes steht nicht mehr da. */
export function ausbauBei(ort: string, s: Flaschenstand): Tauschzeile[] {
  if (ort !== F.bei) return [];
  const i = flascheninhalt(s), stufe = begrenzt(s.flasche?.staerke ?? 0, F.staerke.stufen);
  const zeile = (was: 'schlucke' | 'staerke', name: string): Tauschzeile => ({
    id: `${F.bei}:flasche-${was}`, bei: F.bei, gibt: {}, nimmt: { ...F[was].preis }, jeRast: false, ruht: false,
    kann: reicht(F[was].preis, s.beutel), name,
  });
  return [
    ...(i.hoechstens < F.schlucke.max ? [zeile('schlucke', `Sudflasche: ${i.hoechstens + 1} statt ${i.hoechstens} Schlucke`)] : []),
    ...(stufe < F.staerke.stufen ? [zeile('staerke', `Sudflasche: heilt ${prozent(i.staerke + F.staerke.jeStufe)} statt ${prozent(i.staerke)}`)] : []),
  ];
}

/** Einmal ausbauen. `null`, wenn es gerade nicht geht oder die ID keinen Ausbau meint. */
export function baueAus(id: string, s: Flaschenstand): Pick<Spielstand, 'beutel' | 'flasche'> | null {
  const z = ausbauBei(id.split(':')[0], s).find(x => x.id === id);
  if (!z?.kann) return null;
  const was = id.endsWith('schlucke') ? 'schlucke' : 'staerke', f = s.flasche ?? LEER;
  return { beutel: ziehe(z.nimmt, s.beutel), flasche: { ...f, [was]: f[was] + 1 } };
}
