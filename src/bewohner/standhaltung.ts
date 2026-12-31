/** D1709 · Stetige, periodische Sollbewegung. Die Muskeln bremsen vor
 * dem Umkehrpunkt ab. Winkel in Grad, Wege in m, Zeit in s. */
import { FIGUR } from '../figur/werte.js';
import type { Standhaltung } from '../data/schema.js';

export const standGewaehlt = (suche: string) => new URLSearchParams(suche).get('standhaltung') === '1';
export const STAND_AN = typeof location !== 'undefined' && standGewaehlt(location.search);

export function standbewegung(haltung: Standhaltung, zeit: number, gestuetzt: boolean) {
  const s = FIGUR.standbewegung;
  const phase = ['tresen', 'strickjacke', 'guertel', 'schuerze', 'werkbank', 'locker'].indexOf(haltung) * 2.4;
  const t = 2 * Math.PI * zeit / s.wechsel + phase;
  const last = Math.sin(t) * (gestuetzt ? .5 : 1);
  return {
    schub: s.weg * last + (haltung === 'werkbank' && gestuetzt ? s.standbein : 0), becken: s.kippen * last, schulter: -s.kippen * last,
    atem: s.atem * Math.sin(3 * t + phase),
    blick: s.blick * (.7 * Math.sin(2 * t) + .3 * Math.sin(5 * t + phase)),
    wischen: gestuetzt && haltung === 'tresen' ? s.wischen * Math.sin(5 * t) : 0,
  };
}
