/**
 * BRACHLAND — Ablauf des Kampfs am Flussvater, wie ihn See und Wehr zeigen (D1787, `?flut=1&welslang=1&wehrziel=1&flutkampf=1`)
 *
 * Nur Anzeige: kein Schlag, kein Kampfwert und keine Kraft auf die Figur hängen daran. Phase 2: Er wühlt den Faulschlamm auf, das Wasser wird schwarz.
 * Phase 3: Die alte Anlage läuft an, mit Licht, Sirene und Sog zu seinem Leib. Kein three.js; der Wasserstoff bekommt das Feld als Uniform (`flutkampf`).
 */

import { PUMPSTROM, zugstaerke } from './flutpegel.js';
import type { HoehenFeld } from './lod.js';

/** [0] Radius der schwarzen Wolke in m, [1] ihre Stärke, [2] Netzspannung der Lampen, [3] Sog, je 0 bis 1, [4], [5] Mitte des Leibs, [6], [7] Mitte des Durchlasses, je x und z. */
export const FLUTKAMPF = new Float32Array(8);

/**
 * Förderstrom der Pumpen in m³/s. Setzung: 27 gibt 0,42 m/s in 6 m Abstand vom Durchlass, rund das Dreifache grosser Schöpfpumpen.
 * Benannte Abweichung zugunsten des Spiels: Mit 9 m³/s zöge das Wasser dort 14 cm/s, das sähe man kaum.
 */
export const PUMPMENGE = 27;
/** K in v = K/r bei vollem Lauf, in m²/s. */
export const SOGSTAERKE = zugstaerke(PUMPMENGE);

/** Ausbreitung der Wolke: anfangs `tempo` m/s, bis sie nach `weit` Metern steht. `setzt`: Sekunden, bis sie auf 1/e verblasst, nach dem Tod und nach einem Abbruch. */
export const WOLKE = { tempo: 2.2, weit: 46, kommt: 1.5, setzt: 90, abbruch: 12 } as const;
/** Anlauf der Pumpen und Auslauf nach dem Abschalten, Sekunden (1/e). */
export const PUMPE = { an: 5, aus: 3.5 } as const;

export interface Flutkampfstand {
  /** Sekunden, seit die Anlage Strom hat; −1: kein Strom. */ strom: number;
}
export const flutkampfstand = (): Flutkampfstand => ({ strom: -1 });

/**
 * Netzspannung als Anteil, `t` Sekunden nach dem Einschalten: drei müde Anläufe, dann steht sie und sinkt nur kurz ein, wenn die zweite Pumpe zuschaltet.
 * Höchstens zwei Wechsel je Sekunde, damit das Flackern niemanden gefährdet.
 */
export function netzspannung(t: number): number {
  if (t < 0) return 0;
  const punkte = [[0, 0], [.25, .62], [.8, .18], [1.3, .7], [1.9, .35], [2.6, .86], [5.4, .86], [5.9, .64], [7.4, .88]] as const;
  for (let i = 1; i < punkte.length; i++) { const [b, y] = punkte[i]; if (t < b) { const [a, x] = punkte[i - 1], q = (t - a) / (b - a); return x + (y - x) * q * q * (3 - 2 * q); } }
  return .88 + .02 * Math.sin(t * 1.3) + .015 * Math.sin(t * 2.9);
}
/** Helligkeit einer Glühlampe: Der Lichtstrom fällt etwa mit der 3,4. Potenz der Spannung. */
export const gluehlicht = (spannung: number): number => Math.max(0, spannung) ** 3.4;

/** Ein Bild weiter. `stufe`: Abschnitt des Kampfs 0 bis 2, −1 ohne Kampf; `tot`: Er ist gefallen. */
export function taktFlutkampf(s: Flutkampfstand, dt: number, stufe: number, tot: boolean): void {
  const F = FLUTKAMPF, wuehlt = stufe >= 1 && !tot, laeuft = stufe >= 2 && !tot;
  if (wuehlt) { F[0] += dt * WOLKE.tempo * (1 - F[0] / WOLKE.weit); F[1] += (1 - F[1]) * (1 - Math.exp(-dt / WOLKE.kommt)); }
  else if (F[1] > 0) { F[1] *= Math.exp(-dt / (tot ? WOLKE.setzt : WOLKE.abbruch)); if (F[1] < .01) F[0] = F[1] = 0; }
  s.strom = laeuft ? (s.strom < 0 ? 0 : s.strom + dt) : -1;
  F[2] = laeuft ? netzspannung(s.strom) : F[2] < .01 ? 0 : F[2] * Math.exp(-dt / .12);
  F[3] += ((laeuft ? 1 : 0) - F[3]) * (1 - Math.exp(-dt / (laeuft ? PUMPE.an : PUMPE.aus))); if (!laeuft && F[3] < .01) F[3] = 0;
  PUMPSTROM[0] = tot ? 0 : F[3] * PUMPMENGE;
}

/** Orte der drei Lampen aus den Massen des Wehrs (`content/staubecken.json`): mittlere Pfeilerköpfe zum See, Hüttenwand über der Tür. */
export function lampenorte(feld: Pick<HoehenFeld, 'staubecken'>): { x: number; y: number; z: number; rund: number }[] {
  const becken = feld.staubecken, W = becken?.plan.wehr, H = W?.ziel?.huette; if (!becken || !W || !H) return [];
  const X = becken.plan.damm.linie[0]![0], S = becken.spiegel, r = W.pfeiler / 2, m = [...W.felder].sort((a, b) => b - a)[Math.floor(W.felder.length / 2)]!, seite = W.weite / 2 + r;
  return [...[m + seite, m - seite].map(z => ({ x: X - 2.8, y: S + 1.95, z, rund: r })), { x: X + H.vorn, y: S + H.tuer.unten + H.tuer.hoch + .07, z: H.tuer.z + .62, rund: 0 }];
}
