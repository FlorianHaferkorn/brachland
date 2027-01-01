/**
 * Hof des Dorfwirtshauses (D1410, Vorgabe seit D1834, `?wirtshof=0` schaltet ab) nach dem von Flo freigegebenen Zielbild (26.12.2026).
 *
 * Lagen im Hofsystem: Ursprung in der Innenecke, `a` läuft an der niedrigen Traufwand entlang, `b` an der hohen Giebelwand.
 * Beide sind Meter; die Traufwand liegt bei b = 0, die Giebelwand bei a = 0. Kein three.js: Grasteppich, Kollision und
 * Prüfungen lesen dieselben Lagen wie die Szene.
 */
import { WIRTSHOF_AN } from './echt.js';
import { AKTIVE_REGION } from '../spiel/region.js';
import { mulberry, wertrauschen, type Schadstelle } from './wandschaden.js';

/** Ein Punkt sicher im Haus; daran erkennt die Szene das Gebäude. */
export const WIRTSHAUS = { x: 705, z: -640 };
export const ECKE = { x: 698.90, z: -648.59, ax: -.6203, az: -.7844, bx: .7844, bz: -.6203 };
export const HOFLAENGE = 17.5, HOFBREITE = 14.5;
/** Umriss des Hauses entlang der beiden Hofwände: Länge der Traufwand und der Giebelwand. */
export const TRAUFWAND = 16.81, GIEBELWAND = 14.84;

export const inHof = (x: number, z: number): [number, number] => [(x - ECKE.x) * ECKE.ax + (z - ECKE.z) * ECKE.az, (x - ECKE.x) * ECKE.bx + (z - ECKE.z) * ECKE.bz];
export const ausHof = (a: number, b: number): [number, number] => [ECKE.x + ECKE.ax * a + ECKE.bx * b, ECKE.z + ECKE.az * a + ECKE.bz * b];

const stufe = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const PFUETZE = { a: 9.7, b: 2.35, ra: 1.55, rb: .64 };
/** Abstand zum Ufer der Pfütze in Metern, innen positiv. */
export function pfuetze(a: number, b: number): number {
  const x = (a - PFUETZE.a + .12 * (b - PFUETZE.b)) / PFUETZE.ra, y = (b - PFUETZE.b) / PFUETZE.rb;
  return (1 - Math.hypot(x, y)) * PFUETZE.rb + .34 * (wertrauschen(a * 1.7, b * 1.7, 71) - .5) + .10 * (wertrauschen(a * 5, b * 5, 72) - .5);
}

/** Wie weit der Boden festgetreten ist, 0 bis 1: vor der Traufwand, wo man geht und sitzt, und auf dem Weg hinaus. */
export function hoferde(a: number, b: number): number {
  if (a < -.3 || b < -.3 || a > HOFLAENGE || b > HOFBREITE) return 0;
  const gang = 1 - stufe(1.5, 3.9, Math.abs(b - 1.9)), vorHolz = 1 - stufe(1.2, 3.4, Math.hypot(a - 1.9, (b - 1.9) * .8));
  // Der Trampelpfad zieht schräg von der Bank über den Hof.
  const pfad = 1 - stufe(.5, 1.9, Math.abs((a - 4.2) * .55 + (b - 3.2) * -.32 + 1.0 * Math.sin(b * .45)));
  const flecken = wertrauschen(a * .62, b * .62, 81) * .6 + wertrauschen(a * 1.6, b * 1.6, 82) * .28 + wertrauschen(a * 4.1, b * 4.1, 83) * .12;
  const rand = stufe(HOFLAENGE, HOFLAENGE - 3.5, a) * stufe(HOFBREITE, HOFBREITE - 4, b);
  const wand = stufe(.15, .75, Math.min(a, b) + .5 * (flecken - .5));
  const tritt = Math.max(gang, vorHolz, .82 * pfad, .30);
  return Math.max(stufe(.44, .72, tritt * .62 + (flecken - .5) * .95 + .10) * rand * wand, pfuetze(a, b) > -.25 ? .9 : 0);
}

/** Gras im Hof: auf der Erde fast keins, dazwischen dichte kurze Inseln. `null` außerhalb. */
export function hofwuchs(x: number, z: number): { dichte: number; hoehe: number } | null {
  if (!WIRTSHOF_AN || AKTIVE_REGION !== 'oental') return null;
  const [a, b] = inHof(x, z);
  if (a < -.2 || b < -.2 || a > HOFLAENGE || b > HOFBREITE) return null;
  if (pfuetze(a, b) > -.12) return { dichte: 0, hoehe: 0 };
  const erde = hoferde(a, b), horst = wertrauschen(a * 1.3, b * 1.3, 91);
  // In der Mauerecke kommt niemand hin, dort steht es höher.
  const saum = 1 - stufe(.3, .9, Math.min(a, b));
  return { dichte: .97 * (1 - .93 * erde), hoehe: (.24 + .20 * horst + .16 * saum) * (1 - .55 * erde) };
}

/** Abbrüche der beiden Hofwände wie im Zielbild. `s` zählt vom Hauseck: Traufwand 0 bis 16,81, danach die Giebelwand. */
export const HOFSCHAEDEN: readonly Schadstelle[] = [
  { s: TRAUFWAND + 4.0, h: 3.40, breit: 1.9, hoch: .62 }, { s: TRAUFWAND + 3.15, h: 2.85, breit: 1.35, hoch: .78 },
  { s: TRAUFWAND + 5.6, h: 2.42, breit: 1.5, hoch: .32 }, { s: TRAUFWAND + 3.4, h: .85, breit: 1.35, hoch: .62 },
  { s: TRAUFWAND + 5.2, h: 5.3, breit: 1.7, hoch: .8 }, { s: TRAUFWAND + 9.4, h: 1.0, breit: 1.6, hoch: .7 },
  { s: TRAUFWAND - 9.75, h: 1.12, breit: 1.55, hoch: .58 }, { s: TRAUFWAND - .55, h: .95, breit: .75, hoch: .6 },
  { s: TRAUFWAND - 13.6, h: .8, breit: 1.4, hoch: .5 },
];
/** Drittes Fenster vom Eck: Dort sitzt noch jemand bei einer Kerze. */
export const KERZENFENSTER = ausHof(8.4, 0), FALLROHR = ausHof(10.95, 0);

export const HOLZSTAPEL = { a0: .45, a1: 2.70, b0: .10, tief: .62, hoch: .92 };
export const BIERBANK = { a: 7.15, b: .62, lang: 2.2, breit: .25, hoch: .48, dreh: .03 };
export const FASS = { a: 9.55, b: .52, hoch: .88, bauch: .335, kopf: .275 };
export const EIMER = { a: 10.22, b: .90 };

/** Hindernisse als Kreise `[x, z, r]` in Weltmetern für Figur und Tiere. */
export const HOFKREISE: readonly (readonly [number, number, number])[] = WIRTSHOF_AN && AKTIVE_REGION === 'oental' ? [
  ...[.82, 1.58, 2.33].map(a => [...ausHof(a, HOLZSTAPEL.b0 + HOLZSTAPEL.tief / 2), .39] as const),
  ...[-.85, -.28, .28, .85].map(d => [...ausHof(BIERBANK.a + d, BIERBANK.b), .16] as const),
  [...ausHof(FASS.a, FASS.b), FASS.bauch] as const, [...ausHof(EIMER.a, EIMER.b), .15] as const,
] : [];

export interface Staude { x: number; z: number; art: number; hoehe: number; dreh: number }
/** Nesseln und Blattkraut (Blattkraut wird gut fünfmal so breit wie hoch) am Mauerfuß, dichter in der Ecke, an Fass und Fallrohr. */
export function mauerkraut(saat = 1410): Staude[] {
  const wurf = mulberry(saat), aus: Staude[] = [];
  const setze = (a: number, b: number, art: number, hoehe: number) => { const [x, z] = ausHof(a, b); aus.push({ x, z, art, hoehe, dreh: wurf() * 6.283 }); };
  for (const [laenge, an] of [[TRAUFWAND, 0], [GIEBELWAND, 1]] as const) for (let s = .3; s < laenge - .2; s += .16 + .3 * wurf()) {
    const bestand = wertrauschen(s * .7, an * 9, 101);
    if (wurf() > stufe(.28, .72, bestand) * .85 + .06) continue;
    const ab = .10 + .34 * wurf() ** 1.6, [a, b] = an ? [ab, s] : [s, ab];
    if (!an && (a > HOLZSTAPEL.a0 - .1 && a < HOLZSTAPEL.a1 + .05 || Math.abs(a - FASS.a) < .42)) continue;
    if (wurf() < .7) setze(a, b, wurf() < .5 ? 0 : 1, .24 + .36 * wurf() * (.5 + bestand)); else setze(a, b, wurf() < .5 ? 2 : 3, .06 + .05 * wurf());
  }
  for (const [a, b] of [[2.95, .30], [3.10, .62], [10.02, .20], [10.62, .24], [11.2, .24], [11.4, .42], [9.05, .30], [8.3, .22], [5.2, .30], [4.6, .22]] as const) setze(a, b, wurf() < .5 ? 0 : 1, .28 + .22 * wurf());
  // Einzelne Blattstauden auf der Hoffläche, wo nicht getreten wird.
  for (let i = 0; i < 46; i++) { const a = 1 + 14 * wurf(), b = 1.2 + 11 * wurf(); if (hoferde(a, b) < .12 && pfuetze(a, b) < -.4) setze(a, b, 2 + (wurf() < .5 ? 0 : 1), .045 + .05 * wurf()); }
  return aus;
}
