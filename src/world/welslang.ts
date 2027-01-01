/**
 * D1781 (`?welslang=1`, nur mit `?flut=1`): Lage des langen Flussvaters im Betonwehr. Er steckt im mittleren Durchlass fest, der Kopf liegt vor der Kiesbank,
 * das Heck auf dem trockenen Kies. Die Körperlinie steht in `tools/tiere/welslang.mjs` (`BAHN`); `tests/welslang.test.ts` prüft beides gegeneinander.
 */
import type { HoehenFeld } from './lod.js';

/** Feld des Wehrs, in dem er steckt (Mitte auf der z-Achse). Dort klemmt kein Treibholz. */
export const WELSFELD = 859;
/** Achse des Leibs über dem Grundriss [nach Osten, nach Süden, halbe Breite] ab Mitte des Durchlasses; wer dagegenläuft, bleibt stehen. Kopf und Vorderleib sperrt der Kampfkörper. */
export const LEIBSPERREN: readonly (readonly [number, number, number])[] = [
  // D1830: Unter den Falten bleibt der Sperrkreis knapp innerhalb des Rumpfs.
  [-7.6, 3.75, 1.92], [-6.3, 2.8, 2.14], [-5, 1.95, 2.34], [-3.7, 1.3, 1.91], [-2.4, .7, 1.95], [-1.2, .3, 2.34], [0, 0, 2.46], [1.7, -.12, 2], [3.1, -.06, 1.7], [4.25, .02, 1.6], [5.45, -.2, 1.5], [6.55, -.75, 1.3], [7.4, -1.45, 1.15], [7.9, -2.3, 1], [8.15, -3.05, .85], [8.2, -3.75, .7], [8.1, -4.35, .6], [7.9, -4.85, .5], [7.7, -5.25, .45], [7.5, -5.6, .4], [7.2, -5.95, .3], [7, -6.25, .25]];

/** Ursprung des Modells: Mitte des Durchlasses auf dem Spiegel. Ohne Wehr und Flut `null`. */
export function welslager(feld: HoehenFeld): [x: number, y: number, z: number] | null {
  const b = feld.staubecken, W = b?.plan.wehr; if (!b || !W?.felder.includes(WELSFELD)) return null;
  return [b.plan.damm.linie[0][0], b.spiegel, WELSFELD];
}
export const leibsperren = ([x, , z]: readonly [number, number, number]): [number, number, number][] => LEIBSPERREN.map(([dx, dz, r]) => [x + dx, z + dz, r]);

/** D1789 (`runde/story/szenen.md`, Szene 1, 5): Ab `ab` Metern sucht ein Bartfaden das Bein, klettert zur Klammer, hält dort still; dann steigt er. Wer ausser Reichweite bleibt, wird nur `geduld` Sekunden gesucht. */
export const AUFTRITT = { ab: 18, weg: 60, sucht: 2.2, klettert: 1.7, haelt: 1.3, geduld: 7.5, /** Höhe der Klammer am hängenden Unterarm. */ klammer: 1.0 } as const;
export interface Auftrittsstand { phase: 'wartet' | 'tastet' | 'steigt' | 'vorbei'; t: number; halt: number }
export const auftrittsstand = (): Auftrittsstand => ({ phase: 'wartet', t: 0, halt: 0 });
/** Zieht den Auftritt um `dt` weiter. Ein beginnender Kampf bricht ihn ab: Dann gelten nur noch Ansagen und Schläge der Kampfdaten. */
export function zieheAuftritt(s: Auftrittsstand, dt: number, lage: { abstand: number; beruehrt: boolean; kaempft: boolean; tot: boolean }, dauer: number): Auftrittsstand {
  const geh = (phase: Auftrittsstand['phase']) => { s.phase = phase; s.t = s.halt = 0; };
  if (lage.tot || lage.kaempft) { if (s.phase !== 'vorbei') geh('vorbei'); return s; }
  s.t += dt;
  if (s.phase === 'wartet') { if (lage.abstand < AUFTRITT.ab) geh('tastet'); }
  else if (s.phase === 'tastet') { if (lage.beruehrt && s.t >= AUFTRITT.sucht + AUFTRITT.klettert) s.halt += dt; if (s.halt >= AUFTRITT.haelt || s.t >= AUFTRITT.geduld) geh('steigt'); else if (lage.abstand > AUFTRITT.ab * 1.5) geh('wartet'); }
  else if (s.phase === 'steigt') { if (s.t >= dauer) geh('vorbei'); }
  else if (lage.abstand > AUFTRITT.weg) geh('wartet');
  return s;
}

/** Sekunden nach dem Fallen: Die Fäden erlöschen vom Kopf zum Schwanz, bis 17 endet die Bewegung, dann ist es still. */
export const FADENTOD = { von: 1.4, bis: 7.8 } as const;
/** D1813: Bei `knackt` verliert der Pilz den Halt, bei `bricht` reisst das Wasser alles ab `stelle` Meter hinter dem Maul durch das Wehr (dieselben Zeiten wie `auslauf.felder` in `content/staubecken.json`); `fort` Sekunden später ist der Durchlass leer. */
export const BRUCH = { knackt: 19, bricht: 27, stelle: 14, fort: 9 } as const;
/** Der Vorderleib bleibt auf dem Ufer und fällt dort in sich zusammen, von der Bruchstelle zum Kopf; `lauf`: Anteil, um den der Kopf später beginnt. */
export const ZERFALL = { ab: 33, dauer: 14, lauf: .5 } as const;
const klemme = (v: number) => Math.min(1, Math.max(0, v));
/** Bis zu welcher Länge ab dem Maul die Fäden schon dunkel sind; lebend liegt die Grenze vor dem Maul. */
export const fadenfront = (t: number, lang: number): number => (t < FADENTOD.von ? -3 : -3 + (lang + 4) * klemme((t - FADENTOD.von) / (FADENTOD.bis - FADENTOD.von)));
/** Wann der Leib an der Länge `s` ab dem Maul zu zerfallen beginnt; was fortgerissen wird, hat je Stück eine eigene Zeit (`welsbruch.ts`). */
export const zerfallsbeginn = (s: number): number => (s < BRUCH.stelle ? ZERFALL.ab + (1 - klemme(s / BRUCH.stelle)) * ZERFALL.lauf * ZERFALL.dauer : BRUCH.bricht + 3);
/** Wie weit er dort zerfallen ist, 0 bis 1; dieselbe Rechnung wie im Stoff (`welspilz.ts`). */
export const zerfallen = (t: number, s: number): number => { const q = klemme((t - zerfallsbeginn(s)) / ((1 - ZERFALL.lauf) * ZERFALL.dauer)); return q * q * (3 - 2 * q); };
/** D1812: Der alte Wels liegt vom Tod des Riesen bis zur ersten Rast danach, auch nach einem Neuladen. Den Übergang führt der Spielstand schon (`talwandel`, G-146). */
export const altwelsLiegt = (tot: boolean, gerastet: boolean): boolean => tot && !gerastet;
/** Wo der alte Wels liegt: auf dem flachen Ufer 5 m neben dem Kopf, das Maul flussauf. Er tritt hervor, während der Kopf des Riesen zerfällt (`ab` Sekunden nach dem Fallen). */
export const ALTWELS = { ort: [-10.5, 12.5], kurs: 1.6, ab: ZERFALL.ab + ZERFALL.lauf * ZERFALL.dauer, dauer: 5 } as const;
