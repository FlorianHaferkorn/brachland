/** D763: Der Myzelmolch als Gelenktier und seine Zuordnung von Kampfphase zu Clip. */
import type { Kaempfer } from '../kampf/echtzeit.js';
import { TIERFEIN, baueGelenktier, type Gelenkart } from './gelenktier.js';

export const MOLCH_ALT: Gelenkart = {
  name: 'Myzelmolch', datei: '/creatures/myzelmolch-gelenk.glb', koerper: ['Koerper', 'Augen'],
  // `SCHRITT` aus `tools/tiere/molchbau.mjs`. Ab 14 m misst eine Kante der Nahstufe rund anderthalb Bildpunkte.
  schritt: .36, stand: { lang: .4, breit: .36 }, fernAb: 14,
};
/**
 * D842: Körper und Fächer am Zielbild vermessen, gebackene Karten, nur hinter `?tierfein=1`. D1001: eigene Gänge aus `GANG` in
 * `tools/tiere/molchclips.mjs`. Krank schleppt er sich mit schleifendem Bauch und steht lauernd, gereinigt schüttelt er die Reste ab
 * und schreitet frei. Der zweite Eintrag je Gang hebt die Kürzung langsamer Schritte aus `gelenktier.ts` auf: Bei 80 kg wären kurze, hastige Schritte falsch.
 */
const SCHREITEN = { clip: 'Schreiten', weite: .62 }, SCHLEPPEN = { clip: 'Schleppen', weite: .50 };
export const MOLCH_FEIN: Gelenkart = { ...MOLCH_ALT, datei: '/creatures/myzelmolch-fein.glb',
  gaenge: { krank: [{ ...SCHLEPPEN, ab: 0 }], gesund: [{ ...SCHREITEN, ab: 0 }, { ...SCHREITEN, ab: .2 }], rueck: { clip: 'Rueckwaerts', ab: 0, weite: .30 } },
  // Ein Salamander hat einen kurzen, steifen Hals: Zum Umsehen biegt sich die Brust mit.
  lauer: 'Lauern', erwacht: 'Schuetteln', hals: ['Brust', 'Hals', 'Kopf'],
  laeufe: ['vl', 'vr', 'hl', 'hr'].map(b => ({ gelenke: ['Ober_' + b, 'Unter_' + b], fuss: 'Fuss_' + b, pfote: 'Fuss_' + b })) };
/**
 * D1001: Schwimmen. Unter der Last taucht der Molch bis zum Rücken ein, die Beine liegen an, der Schwanz treibt. Der Clip läuft als `tat`
 * von `zeichne`, seine Zeit folgt dem Weg; `hoehe` ersetzt die Bodenhöhe. Angeschlossen wird er in der Region, sobald Tiere ins Wasser gehen.
 */
export const MOLCH_SCHWIMMT = { clip: 'Schwimmen', weite: .85, /** Ab dieser Wassertiefe (m) trägt ihn das Wasser. */ ab: .34, /** So tief liegt sein Bauch unter dem Spiegel. */ tiefgang: .33 } as const;
export const molchImWasser = (spiegel: number, grund: number, skala = 1): { schwimmt: boolean; hoehe: number } => {
  const schwimmt = spiegel - grund > MOLCH_SCHWIMMT.ab * skala; return { schwimmt, hoehe: schwimmt ? spiegel - MOLCH_SCHWIMMT.tiefgang * skala : grund };
};
export const MOLCH = TIERFEIN ? MOLCH_FEIN : MOLCH_ALT;
export type Molchtat = 'Attack' | 'Idle_HitReact_Left' | 'Idle_HitReact_Right' | 'Death';
/** Bilder des Angriffs in Anteilen: bis hier holt er aus, bis hier schnappt er zu (`CLIPS.Attack`). */
const SCHNAPPEN = { scheitel: .36 / .92, durchzug: .5 / .92 };

/** Clip und Zeitanteil nach der Phase des Kampfes. Die Regel führt, der Clip folgt ihr. */
export function molchTat(g: Pick<Kaempfer, 'phase' | 'zeit' | 'schlag' | 'ausgang'>, seite: 'Left' | 'Right'): [Molchtat | undefined, number] {
  const s = g.schlag, { scheitel, durchzug } = SCHNAPPEN, anteil = (d: number) => Math.min(1, g.zeit / Math.max(.001, d));
  if (g.phase === 'vorlauf') return ['Attack', scheitel * anteil(s.vorlauf)];
  if (g.phase === 'aktiv') return ['Attack', scheitel + (durchzug - scheitel) * anteil(s.aktiv)];
  if (g.phase === 'erholung') return ['Attack', durchzug + (1 - durchzug) * anteil(s.erholung)];
  if (g.phase === 'zucken') return [`Idle_HitReact_${seite}`, anteil(.55)];
  // Betäubt hält er die Trefferpose und schwankt darin.
  if (g.phase === 'betaeubt') return [`Idle_HitReact_${seite}`, .3 + .08 * Math.sin(g.zeit * 7)];
  if (g.phase === 'gefallen' && !g.ausgang) return ['Death', anteil(1.6)];
  return [undefined, 0];
}

export const baueMolch = (vorlage: Parameters<typeof baueGelenktier>[1], hoeheAn: Parameters<typeof baueGelenktier>[2], befallen = true, art = MOLCH) =>
  baueGelenktier(art, vorlage, hoeheAn, befallen);
