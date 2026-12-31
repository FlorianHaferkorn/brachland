/**
 * BRACHLAND — Verhärtete an festen Plätzen (D898)
 *
 * Story-Bibel v2 §2: Verhärtete leben, die Marke reinigt sie nur mit einer Reinkultur. Sie stehen an den verborgenen
 * Orten und am Uferweg (D375, D380) und sind die einzige Quelle für Härtlinge (D393). Plätze und Faktoren sind Daten
 * (`content/verhaertete.json`), die Dauer des Griffs und die Ladung stehen in `content/reinigen.json`.
 *
 * Die ID beginnt mit `verhaertet:`, so zählt `marke.ts` die Läuterung. Für Aufträge zählt ein Verhärteter nicht als
 * gewöhnliches Tier seiner Art. Die Heilung der Region erreicht ihn nicht: Er ist über die Rückführung hinaus.
 *
 * In der Welt steht er nur mit `?verhaertete=1`, Vorgabe aus. Das Grathorn am Quelltopf steht auch mit `?regentenlohn=1` (D1803). Ohne three.js und React.
 */
import VERHAERTETE_ROH from '../../content/verhaertete.json';
import { Verhaertete, type Verhaerteter } from '../data/schema.js';
import { naechtlich, neuerKaempfer, type Kampfwelt } from '../kampf/echtzeit.js';

const PRAEFIX = 'verhaertet:';
export const REINKULTUR = 'reinkultur';

const ALLE = new Map(Verhaertete.parse(VERHAERTETE_ROH).map(v => [PRAEFIX + v.id, v] as const));

export const istVerhaertet = (id: string): boolean => id.startsWith(PRAEFIX);

export const verhaerteterZu = (id: string): Verhaerteter | undefined => ALLE.get(id);

/** Alle Plätze einer Region, `id` schon in der Form, die im Spielstand steht. */
export const verhaerteteIn = (region: string): Verhaerteter[] =>
  [...ALLE].filter(([, v]) => v.region === region).map(([id, v]) => ({ ...v, id }));

/** Macht aus dem ersten Gegner der frischen Aufstellung den Verhärteten: mehr Leben, härtere Treffer, eigener Zustand. */
export function verhaerte(w: Kampfwelt, v: Pick<Verhaerteter, 'leben' | 'schaden'>): Kampfwelt {
  const alt = w.gegner[0];
  if (!alt) return w;
  const neu = neuerKaempfer(alt.id, naechtlich(alt.werte, v), alt.x, alt.z, alt.blick);
  neu.zustand = 'verhaertet';
  w.gegner[0] = neu;
  return w;
}
