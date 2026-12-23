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
  | { art: 'getrunken'; leben: number; stand: Partial<Pick<Spielstand, 'beutel' | 'flasche'>>;
      /** D907: Kraut in diesem Schluck. Der lose Sud hat keines. */ kraut?: string }
  | { art: 'heil' | 'leer' };

/** Einen Schluck nehmen. `leben` ist der Lebensvorrat als Anteil 0…1 (`kampf/lebensvorrat.ts`). */
export function trinke(s: Flaschenstand, leben: number): Schluck {
  if (leben >= 1) return { art: 'heil' };
  const i = flascheninhalt(s), voller = Math.min(1, leben + i.staerke);
  if (i.schlucke > 0) {
    const f = s.flasche ?? LEER, rast = s.reviere.rasten;
    return { art: 'getrunken', leben: voller, kraut: beigabeIn(s), stand: { flasche: { ...f, rast, getrunken: (f.rast === rast ? f.getrunken : 0) + 1 } } };
  }
  if (i.lose > 0) return { art: 'getrunken', leben: voller, stand: { beutel: { ...s.beutel, [LOSER_SUD]: i.lose - 1 } } };
  return { art: 'leer' };
}

// ------------------------------------------------------------------ Beigabe (D907)

type Beigabe = typeof OEKONOMIE_ROH.brauen.beigaben[number];
/** Was ein Kraut nach dem Schluck bewirkt. `erholung` ist ein Faktor, `griff` kommt zum Mehrschaden im Griff dazu. */
export interface Krautwirkung { gegenstand: string; /** Für den Beutel. */ text: string; dauerS: number; erholung: number; griff: number; /** Anteil am vollen Leben. */ nachheilung: number; nachheilungS: number }

/** `null`, wenn es kein Kraut für die Flasche ist oder noch nichts davon im Echtzeitspiel ankommt (Birkenporling). */
export function krautwirkung(gegenstand: string | undefined): Krautwirkung | null {
  const b: Beigabe | undefined = OEKONOMIE_ROH.brauen.beigaben.find(x => x.gegenstand === gegenstand);
  const w = b?.werte as Partial<Record<string, number>> | undefined;
  if (!b || !w || !(w.ausdauerErholung || w.verwundbarImGriff || w.nachheilung)) return null;
  return { gegenstand: b.gegenstand, text: `${b.wirkung[0].toUpperCase()}${b.wirkung.slice(1)}. ${w.nachheilung ? '' : `Hält ${Math.round(b.dauerSek / 60)} Minuten nach dem Schluck.`}`.trim(), dauerS: b.dauerSek, erholung: 1 + (w.ausdauerErholung ?? 0), griff: w.verwundbarImGriff ?? 0,
    nachheilung: w.nachheilung ?? 0, nachheilungS: OEKONOMIE_ROH.brauen.nachheilungSek };
}

/** Das Kraut, das gerade in der Flasche ist. */
export const beigabeIn = (s: Flaschenstand): string | undefined =>
  s.flasche?.beigabe?.rast === s.reviere.rasten ? s.flasche.beigabe.gegenstand : undefined;

/** `geht`: Kraut da, Flasche noch voll und ohne Beigabe. Angesetzt wird in die volle Flasche, also zwischen Rast und erstem Schluck. */
export function beigabelage(id: string, s: Flaschenstand): 'geht' | 'drin' | 'belegt' | 'angetrunken' | 'fehlt' {
  const drin = beigabeIn(s), i = flascheninhalt(s);
  if (drin) return drin === id ? 'drin' : 'belegt';
  if (!krautwirkung(id) || (s.beutel[id] ?? 0) < 1) return 'fehlt';
  return i.schlucke < i.hoechstens ? 'angetrunken' : 'geht';
}

export function gibBei(id: string, s: Flaschenstand): Pick<Spielstand, 'beutel' | 'flasche'> | null {
  if (beigabelage(id, s) !== 'geht') return null;
  return { beutel: ziehe({ [id]: 1 }, s.beutel), flasche: { ...s.flasche ?? LEER, beigabe: { gegenstand: id, rast: s.reviere.rasten } } };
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
