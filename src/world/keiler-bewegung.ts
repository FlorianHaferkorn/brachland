/** D1369: Der Wurzelkeiler mit Skelett, bisher nur im Kampf und nur mit `?tierfein=1`. Weite aus `SCHRITT` in `tools/tiere/keilerclips.mjs` (Muybridge, Tafel 674). */
import type { Gelenkart } from './gelenktier.js';

export const KEILER_FEIN: Gelenkart = {
  name: 'Wurzelkeiler', datei: '/creatures/wurzelkeiler-fein.glb', koerper: ['Fell', 'Haare', 'Glanz'],
  schritt: .94, stand: { lang: .33, breit: .15 }, fernAb: 14,
};
