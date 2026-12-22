/** D764: Der K7-Wolf als Gelenktier. Weiten aus `tools/tiere/wolfbau.mjs` (`SCHRITT`) und dem Galopp des Skeletts. */
import { TIERFEIN, type Gelenkart } from './gelenktier.js';

export const WOLF_K7: Gelenkart = {
  name: 'K7-Wolf', datei: '/creatures/k7-wolf-gelenk.glb', koerper: ['Fell', 'Glanz'],
  schritt: .8, lauf: { clip: 'Gallop', ab: 2.4, weite: 2 }, stand: { lang: .45, breit: .15 }, fernAb: 14,
};
/** D841: gleiches Skelett und gleiche Clips, neuer Körper aus `tools/tiere/wolffein.mjs`. */
export const WOLF_K7_FEIN: Gelenkart = { ...WOLF_K7, datei: '/creatures/k7-wolf-fein.glb', koerper: ['Fell', 'Haare', 'Glanz'], lauer: 'Lauern' };
/** Die Fassung, die Welt und Kampf zeigen. */
export const WOLF_IM_SPIEL = TIERFEIN ? WOLF_K7_FEIN : WOLF_K7;
