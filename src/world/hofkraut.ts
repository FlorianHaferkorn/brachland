/**
 * BRACHLAND — Kraut an verlassenen Höfen (D747), nach Zielbild D373.
 *
 * Ungemähte Hofflächen verbrachen in Herden, nicht gleichmässig: Brennnesseln stehen dort, wo der Boden nährstoffreich
 * ist (Hauswand, Stall, alter Mist), 0,6 bis 1,2 m hoch und dicht. Ampfer und anderes breitblättriges Kraut säumen sie
 * als Rosetten von 0,5 bis 1 m Breite. Dazwischen liegen trockenes Gras und offene Erde.
 * Der Grasteppich liest denselben Bestand und tritt unter dem Kraut zurück. Lage je Meterzelle aus dem Seed.
 */
import type { Biom } from './osm.js';
import { HAUSAUSBAU_AN } from './echt.js';
import { haeufung } from './streukarten.js';

/** Bis hier steht Kraut; ab 80 % davon schrumpft es zum Rand hin. */
export const KRAUT_WEIT = HAUSAUSBAU_AN ? 22 : 18;
/** Bis hier das volle Netz, dahinter die Fernstufe. */
export const KRAUT_NAH = 6;
export const KRAUTARTEN = ['nessel_a', 'nessel_b', 'kraut_a', 'kraut_b'] as const;

export interface Krautpflanze { x: number; z: number; y: number; hoehe: number; drehung: number; art: number }
export interface Krautstandort {
  hoehe: (x: number, z: number) => number;
  biom: (x: number, z: number) => Biom;
  /** 0 gepflegt bis 1 aufgegeben. */
  aufgabe: (x: number, z: number) => number;
  wandabstand: (x: number, z: number) => number;
  /** Weg, Wasser oder gesperrter Bauplatz. */
  belegt: (x: number, z: number) => boolean;
}

/** D1857: Derselbe Standort ohne Fahrbahn, Decke und ausgetretene Mitte. `sperre` 0 frei bis 1 gesperrt. */
export const nebenDerDecke = <T extends Krautstandort>(ort: T, sperre: (x: number, z: number) => number): T =>
  ({ ...ort, belegt: (x: number, z: number) => ort.belegt(x, z) || sperre(x, z) > .5 });

const weich = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Dichte des Krautherds 0 bis 1. Zur Wand hin nimmt sie zu, unter dem Dachüberstand bleibt es trocken. */
export function krautbestand(x: number, z: number, wand: number): number {
  // D759: Der Streifen unter der Traufe wird nie gemäht und bekommt das Dachwasser; dort schließt sich das Kraut.
  const naehrstoff = .16 * (1 - weich(1.5, 7, wand)) + (HAUSAUSBAU_AN ? .13 * (1 - weich(1.0, 1.9, wand)) : 0);
  return weich(.47, .62, .7 * haeufung(x - 84.54, z - 237.18, 6.5) + .3 * haeufung(x - 12.7, z + 48.1, 2.1) + naehrstoff)
    * weich(.5, 1.2, wand);
}

/** Offene, trockene Stellen zwischen den Herden, 0 bis 1. */
export function offeneErde(x: number, z: number): number {
  return weich(.60, .80, .75 * haeufung(x - 205.1, z + 96.4, 8) + .25 * haeufung(x + 9.2, z - 77.7, 1.7));
}

/** D759: Auch am bewohnten Haus mäht niemand bis an die Wand; dort bleibt ein Saum stehen. */
export const krautaufgabe = (aufgabe: number, wand: number): number =>
  HAUSAUSBAU_AN ? Math.max(aufgabe, .72 * (1 - weich(1.7, 3.4, wand))) : aufgabe;

function zellHash(ix: number, iz: number): number {
  let h = (ix * 73856093) ^ (iz * 19349663) ^ (747 * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Steht der Horst im Antritt einer Haustür? Auch die Blätter am Rand des bis 1,2 m breiten Horsts bleiben draußen. */
export function krautVorTuer(p: { x: number; z: number }, raster: number, belegt: (i: number, j: number) => boolean): boolean {
  for (const [dx, dz] of [[0, 0], [.45, 0], [-.45, 0], [0, .45], [0, -.45]])
    if (belegt(Math.floor((p.x + dx) / raster), Math.floor((p.z + dz) / raster))) return true;
  return false;
}

/** Pflanze der Meterzelle oder nichts. Höchstens eine je m²; ein Horst ist bis 1,2 m breit, benachbarte schliessen sich. */
export function krautInZelle(ix: number, iz: number, ort: Krautstandort): Krautpflanze | null {
  let h = zellHash(ix, iz) || 1;
  const wurf = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
  const x = ix + wurf(), z = iz + wurf(), los = wurf(), mass = wurf(), drehung = wurf() * Math.PI * 2, wahl = wurf();
  if (ort.biom(x, z) !== 'siedlung') return null;
  const wand = ort.wandabstand(x, z);
  if (wand < .5) return null;
  const bestand = krautbestand(x, z, wand) * krautaufgabe(ort.aufgabe(x, z), wand);
  if (los > bestand * .75 || ort.belegt(x, z)) return null;
  // Im Kern des Herds stehen Nesseln, am Rand das niedrige Blattkraut.
  const nessel = wahl < bestand * .45;
  return { x, z, y: ort.hoehe(x, z) - .03, drehung,
    hoehe: nessel ? .6 + .6 * mass * (.4 + .6 * bestand) : .18 + .16 * mass,
    art: (nessel ? 0 : 2) + (mass * 97 % 1 < .5 ? 0 : 1) };
}
