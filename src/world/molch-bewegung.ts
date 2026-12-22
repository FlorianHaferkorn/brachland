/** D763: Der Myzelmolch als Gelenktier und seine Zuordnung von Kampfphase zu Clip. */
import type { Kaempfer } from '../kampf/echtzeit.js';
import { TIERFEIN, baueGelenktier, type Gelenkart } from './gelenktier.js';

export const MOLCH_ALT: Gelenkart = {
  name: 'Myzelmolch', datei: '/creatures/myzelmolch-gelenk.glb', koerper: ['Koerper', 'Augen'],
  // `SCHRITT` aus `tools/tiere/molchbau.mjs`. Ab 14 m misst eine Kante der Nahstufe rund anderthalb Bildpunkte.
  schritt: .36, stand: { lang: .4, breit: .36 }, fernAb: 14,
};
/** D842: Körper und Fächer am Zielbild vermessen, gebackene Karten. Gleiche Gelenke und Clips, nur hinter `?tierfein=1`. */
export const MOLCH_FEIN: Gelenkart = { ...MOLCH_ALT, datei: '/creatures/myzelmolch-fein.glb' };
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
