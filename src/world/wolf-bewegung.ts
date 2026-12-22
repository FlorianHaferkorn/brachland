/** D764: Der K7-Wolf als Gelenktier. Weiten aus `tools/tiere/wolfbau.mjs` (`SCHRITT`) und dem Galopp des Skeletts. */
import type { Gelenkart } from './gelenktier.js';

export const WOLF_K7: Gelenkart = {
  name: 'K7-Wolf', datei: '/creatures/k7-wolf-gelenk.glb', koerper: ['Fell', 'Glanz'],
  schritt: .8, lauf: { clip: 'Gallop', ab: 2.4, weite: 2 }, stand: { lang: .45, breit: .15 }, fernAb: 14,
};
