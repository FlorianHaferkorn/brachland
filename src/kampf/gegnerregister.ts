/** Gegnerprofile, Auswahl einer Wildbegegnung und Aufstellung im Echtzeitkampf. */
import {
  AXTMANN, FUCHS, GAMS, GRATHORN, KEILER, MYZELMOLCH, SPEERMANN, SPIELERIN, UEBUNGSGEGNER, WACHWOLF, WEGELAGERER, WOLF,
  blickAuf, naechtlich, neuerKaempfer, type Kampfwelt, type KampfWerte,
} from './echtzeit.js';
import { KREATUR_DER_ART } from './kampfende.js';

export const GEGNER_ARTEN = ['keiler', 'grathorn', 'wolf', 'fuchs', 'gams', 'wegelagerer', 'speermann', 'axtmann',
  'kapsel', 'myzelmolch', 'wachwolf'] as const;
export type GegnerArt = typeof GEGNER_ARTEN[number];

export const GEGNER_WERTE: Readonly<Record<GegnerArt, KampfWerte>> = {
  keiler: KEILER, grathorn: GRATHORN, wolf: WOLF, fuchs: FUCHS, gams: GAMS, wegelagerer: WEGELAGERER,
  speermann: SPEERMANN, axtmann: AXTMANN, kapsel: UEBUNGSGEGNER, myzelmolch: MYZELMOLCH,
  wachwolf: WACHWOLF,
};

/** Fahlmooser Molche können mit der Marke gereinigt werden, auch vor der Auftragsannahme. */
export function wildbegegnungsArt(
  kreatur: string, region: string, befallen: boolean, regentenvorbereitung: boolean, jagdauftrag: boolean,
): GegnerArt | 'runde' | null {
  if (kreatur === KREATUR_DER_ART.myzelmolch && region === 'fahlmoos') {
    return befallen ? 'myzelmolch' : null;
  }

  const art = GEGNER_ARTEN.find(a => a !== 'myzelmolch' && KREATUR_DER_ART[a] === kreatur);
  if (regentenvorbereitung || (!art && jagdauftrag)) return 'runde';
  return befallen ? art ?? null : null;
}

/** Aufstellung relativ zur Spielfigur, für das erste Wildtier an seiner tatsächlichen Position. */
export function baueKampfwelt(
  x: number, z: number, blick: number, aufstellung: readonly GegnerArt[], nacht = false,
  wildtierOrt?: readonly [number, number], marionette = false,
  wildplaetze?: readonly { x: number; z: number }[],
): Kampfwelt {
  const spielerin = neuerKaempfer('spielerin', SPIELERIN, x, z, blick);
  const vor = (weite: number, seite: number): [number, number] => [
    x - Math.sin(blick) * weite + Math.cos(blick) * seite,
    z - Math.cos(blick) * weite - Math.sin(blick) * seite,
  ];
  // Bis zu drei Plätze (D172), alle unter der Wachdistanz. Beim Rudel kommt der zweite Gegner später an.
  const plaetze: [number, number][] = [[9, -2.5], [10.5, 3], [10, 0.5]];
  return {
    spielerin,
    gegner: aufstellung.slice(0, 3).map((art, i) => {
      const platz = wildplaetze?.[i];
      const [gx, gz] = platz ? [platz.x, platz.z] : i === 0 && wildtierOrt ? wildtierOrt : vor(...plaetze[i]);
      const werte = GEGNER_WERTE[art];
      const gegner = neuerKaempfer(`${art}-${i + 1}`, nacht ? naechtlich(werte) : werte, gx, gz, blickAuf(gx, gz, x, z));
      if (marionette && wildtierOrt && i === 0 && art === 'fuchs') gegner.zustand = 'wirtTot';
      return gegner;
    }),
    ziel: null,
  };
}
