/** BRACHLAND — Bemerkungen im Vorbeigehen (D862). Rein. */
import type { Bewohner, Fassung } from '../data/schema.js';
import type { Augenblick } from './bedingungen.js';
import { waehleFassung } from './gespraech.js';

/** Spieltage zwischen zwei Bemerkungen und nach einem Gespräch: gut eine Minute. */
export const BEMERKUNG_PAUSE = 0.05;

/** Was sie im Vorbeigehen sagt, oder nichts. Nichts ist der Normalfall, sobald alles gesagt ist. */
export function bemerkung(b: Bewohner, a: Augenblick, letzte: number | undefined): Fassung | undefined {
  if (a.tut === 'drinnen') return undefined;
  if (letzte !== undefined && a.tag - letzte < BEMERKUNG_PAUSE) return undefined;
  const { zuletzt } = a.gedaechtnis;
  if (zuletzt !== undefined && a.tag - zuletzt < BEMERKUNG_PAUSE) return undefined;
  return waehleFassung(b.bemerkungen, a);
}
