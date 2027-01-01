/** D764: Der K7-Wolf als Gelenktier. Weiten aus `tools/tiere/wolfbau.mjs` (`SCHRITT`) und dem Galopp des Skeletts. */
import { VIDEOCLIPS, VIDEO_WOLF } from '../spieler/videoclips.js';
import { TIERFEIN, type Gangart, type Gelenkart } from './gelenktier.js';
import { TIERGANG } from './tierkurs.js';
import { baueWolfkontakt } from './wolfkontakt.js';

/** D845: Läufe, deren Pfoten am Boden ihren Ort halten; seit D1057 auch am ausgelieferten Wolf, sonst gleitet er beim Drehen auf der Stelle. */
const LAEUFE = ['L', 'R'].flatMap(s => [
  { gelenke: ['FrontUpperLeg' + s, 'FrontLowerLeg' + s], fuss: 'IKFrontLeg' + s, pfote: 'FF' + s },
  { gelenke: ['BackLeg' + s, 'BackUpperLeg' + s, 'BackLowerLeg' + s], fuss: 'IKBackLeg' + s, pfote: 'FFB' + s },
]);
export const WOLF_K7: Gelenkart = {
  name: 'K7-Wolf', datei: '/creatures/k7-wolf-gelenk.glb', koerper: ['Fell', 'Glanz'],
  schrittKontakt: TIERGANG.wolfSchritt,
  sohlen: baueWolfkontakt,
  schritt: .8, lauf: { clip: 'Gallop', ab: 2.4, weite: 2 }, stand: { lang: .45, breit: .15 }, fernAb: 14, laeufe: LAEUFE,
};
const GALOPP: Gangart = { clip: 'Gallop', ab: 4.8, weite: 2, streck: { clip: 'Jagd', weite: 3.6, von: 5.5, bis: 11 } };
/** D841: gleiches Skelett und gleiche Clips, neuer Körper aus `tools/tiere/wolffein.mjs`. */
export const WOLF_K7_FEIN: Gelenkart = { ...WOLF_K7, datei: '/creatures/k7-wolf-fein.glb', ...(VIDEOCLIPS && { clips: VIDEO_WOLF }), koerper: ['Fell', 'Haare', 'Glanz'], lauer: 'Lauern',
  schrittKontakt: undefined,
  sohlen: undefined,
  // D1052: am Zielbild gemessen, krank gegen gesund: Pfote .075 gegen .290, Schnauze .173 gegen .312, Lauf .189 gegen .241; Kragen gleich.
  schmutz: { netze: ['Fell', 'Haare', 'Fell_fern'], hoch: .22, tief: .07, fang: [-1.07, -1.17, .97, .90, .6], ton: [.28, .25, .22],
    // D1056: im Zielbild ist das Halsfell vor der Wunde halb so hell und doppelt so kontrastreich wie im Spielbild ohne diese Zeile (.079 gegen .149, .65 gegen .38).
    nass: { mitte: [.72, -.35], streck: 1.22, radius: .27, gegen: [-.02, .12], aus: .20, bauch: [.44, .60], ton: [.52, .49, .47], kontrast: .55, mittel: .10 } },
  // D845: Weiten aus `GANG` in `tools/tiere/wolfclips.mjs`. Krank geht er in einer Linie, gesund im Schritt.
  // D852: Beide traben ab 1,9 m/s und galoppieren ab 4,8. Darüber streckt sich der Sprung von 2 auf 3,6 m, der Takt bleibt nahe drei Sprüngen je Sekunde.
  gaenge: {
    krank: [{ clip: 'Wachgang', ab: 0, weite: .9 }, { clip: 'Trab', ab: 1.9, weite: 1.6 }, GALOPP],
    gesund: [{ clip: 'Walk', ab: 0, weite: 1.04 }, { clip: 'Trab', ab: 1.9, weite: 1.6 }, GALOPP],
    rueck: { clip: 'Rueckwaerts', ab: 0, weite: .3 },
  },
  scheu: 'Scheu', erwacht: 'Schuetteln', spur: { geht: 'Spur', steht: 'AmWasser', mitte: 5 }, sitz: { clip: 'Sitzen', ab: 1.4 }, hals: ['Neck1', 'Neck2', 'Neck3'],
  biegt: { becken: 'Body', sitz: 'Back', ruecken: ['Torso', 'Torso2', 'Torso3'], hals: ['Neck1', 'Neck2', 'Neck3'], schwanz: [1, 2, 3, 4, 5, 6, 7, 8].map(i => 'Tail' + i), vorn: ['IKFrontLegL', 'IKFrontLegR'], hinten: ['IKBackLegL', 'IKBackLegR'] } };
/** Vergleich am feinen K7. Der Befall bleibt sichtbar, aber auch im Schritt arbeiten Brust, Hals und Rute mit. */
export const WOLFWILD = TIERFEIN && VIDEOCLIPS && new URLSearchParams(location.search).get('wolfwild') === '1';
export function wolfImSpiel(fein: boolean, wild: boolean): Gelenkart {
  if (!fein) return WOLF_K7;
  if (!wild) return WOLF_K7_FEIN;
  const g = WOLF_K7_FEIN.gaenge!;
  return { ...WOLF_K7_FEIN, gaenge: { ...g, krank: g.gesund } };
}
export const WOLF_IM_SPIEL = wolfImSpiel(TIERFEIN, WOLFWILD);
