/**
 * D1245 — Lebensbalken über den Gegnern (Vorgabe seit Flos Ja vom 24.12.2026, `?lebensbalken=0` zeigt das alte Bild): schmal über dem Kopf des Ziels und jedes eben
 * Getroffenen, breit mit Namen am unteren Rand beim Regenten. Der Verlust eines Treffers bleibt kurz hell stehen und läuft dann nach.
 * Nur Rechnung, ohne DOM; gezeichnet in `Lebensbalken.tsx`.
 */
import type { Regent } from '../data/schema.js';
import type { Kaempfer } from '../kampf/echtzeit.js';
import type { Regentenlauf } from '../spiel/regentenkampf.js';

export const REGENTENHINWEIS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('regentenhinweis') === '1';

/** D905: Nur der aktuelle Vorlauf zählt. Auch ein Folgeglied holt selbst aus, ohne neues Ansageereignis. */
export function regentenzeile(r: Regent, lauf: Regentenlauf, g: Kaempfer): string {
  if (g.phase !== 'vorlauf' || !lauf.laufend || !g.schlag.name) return r.name;
  const folge = lauf.laufend.kette.indexOf(g.schlag);
  const hieb = folge < 0 ? g.schlag.name : `${g.schlag.name} (${folge + 2})`;
  return `${hieb} · Phase ${lauf.phase + 1} · ${r.name} ${r.phasen[lauf.phase].verhalten}`;
}

export const LEBENSBALKEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lebensbalken') !== '0';

/** Ein Gegner für die Anzeige. `x`, `y` in Anteilen des Bildes, von links oben; `null` hinter der Kamera. */
export interface Balkengegner {
  id: string; ort: { x: number; y: number } | null; leben: number; haltung: number;
  ziel: boolean; gefallen: boolean; betaeubt: boolean; /** Tier, das eine Marke reinigen kann: Der Wundstrich darf erscheinen. */ wund: boolean; name?: string;
}
export interface Balkenlauf { leben: number; nach: number; seit: number }

/** So lange (s) steht der Verlust hell da, so schnell (Anteil je s) läuft er nach, so lange bleibt der Balken ohne Ziel und nach dem Fall sichtbar. */
export const BALKEN = { halten: 0.5, zug: 0.9, sichtbar: 5, nachFall: 1.2 } as const;

/** Der Lauf eines Balkens um `dt` weiter. `seit` zählt seit dem letzten Verlust; ein neuer Verlust hält den hellen Teil wieder an. */
export function laufeBalken(l: Balkenlauf | undefined, leben: number, dt: number): Balkenlauf {
  if (!l) return { leben, nach: leben, seit: Infinity };
  const seit = leben < l.leben - 1e-6 ? 0 : l.seit + dt;
  return { leben, nach: Math.max(leben, seit > BALKEN.halten ? l.nach - BALKEN.zug * dt : l.nach), seit };
}

/** Sichtbarkeit 0…1: Ziel und Regent immer, sonst nach einem Treffer; ein Gefallener noch kurz. */
export function balkenSicht(g: Pick<Balkengegner, 'ziel' | 'gefallen' | 'name'>, l: Balkenlauf): number {
  if (g.gefallen) return Math.max(0, Math.min(1, (BALKEN.nachFall - l.seit) / 0.3));
  return g.ziel || g.name ? 1 : Math.max(0, Math.min(1, (BALKEN.sichtbar - l.seit) / 0.4));
}
