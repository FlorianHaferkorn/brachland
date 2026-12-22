/** D764: Der K7-Wolf als Gelenktier. Weiten aus `tools/tiere/wolfbau.mjs` (`SCHRITT`) und dem Galopp des Skeletts. */
import { TIERFEIN, type Gelenkart } from './gelenktier.js';

export const WOLF_K7: Gelenkart = {
  name: 'K7-Wolf', datei: '/creatures/k7-wolf-gelenk.glb', koerper: ['Fell', 'Glanz'],
  schritt: .8, lauf: { clip: 'Gallop', ab: 2.4, weite: 2 }, stand: { lang: .45, breit: .15 }, fernAb: 14,
};
/** D841: gleiches Skelett und gleiche Clips, neuer Körper aus `tools/tiere/wolffein.mjs`. */
export const WOLF_K7_FEIN: Gelenkart = { ...WOLF_K7, datei: '/creatures/k7-wolf-fein.glb', koerper: ['Fell', 'Haare', 'Glanz'], lauer: 'Lauern',
  // D845: Weiten aus `GANG` in `tools/tiere/wolfclips.mjs`. Krank geht er in einer Linie, gesund im Schritt und im Trab.
  gaenge: {
    krank: [{ clip: 'Wachgang', ab: 0, weite: .9 }, { clip: 'Gallop', ab: 2.4, weite: 2 }],
    gesund: [{ clip: 'Walk', ab: 0, weite: 1.04 }, { clip: 'Trab', ab: 1.9, weite: 1.6 }, { clip: 'Gallop', ab: 4.8, weite: 2 }],
    rueck: { clip: 'Rueckwaerts', ab: 0, weite: .3 },
  },
  scheu: 'Scheu', erwacht: 'Schuetteln', spur: { geht: 'Spur', steht: 'AmWasser', mitte: 5 }, hals: ['Neck1', 'Neck2', 'Neck3'],
  laeufe: ['L', 'R'].flatMap(s => [
    { gelenke: ['FrontUpperLeg' + s, 'FrontLowerLeg' + s], fuss: 'IKFrontLeg' + s, pfote: 'FF' + s },
    { gelenke: ['BackLeg' + s, 'BackUpperLeg' + s, 'BackLowerLeg' + s], fuss: 'IKBackLeg' + s, pfote: 'FFB' + s },
  ]) };
/** Die Fassung, die Welt und Kampf zeigen. */
export const WOLF_IM_SPIEL = TIERFEIN ? WOLF_K7_FEIN : WOLF_K7;
