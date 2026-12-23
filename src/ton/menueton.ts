/**
 * BRACHLAND — Töne im Menü (D592, A-62 (3)): Öffnen, Schliessen, Reiter blättern, in der Liste wandern, Bestätigen.
 *
 * Soulframe spielt Töne in der Oberfläche (Patchnotes Preludes 10/11, „new sound effects for … UI“); welche, ist nicht
 * öffentlich belegt. Hier klingt das Menü nach dem, woraus es in der Welt ist (D578): Papier beim Blättern (Heft,
 * Flurkarte), Leder beim Wandern in der Liste, Blech beim Bestätigen. Zuordnung und Pegel in `content/menueton.json`,
 * gespielt über den Effekte-Bus des Kampftons (`kampfton.ts` `spieleDatei`: Gesamt × Effekte, stumm im Hintergrund).
 * Aus: `an: false` in den Daten oder `?menueton=0`.
 */
import ROH from '../../content/menueton.json';
import { MENUE_TON_EREIGNISSE, type Menueton } from '../data/schema.js';
import { ladeDateien, spieleDatei, waehle } from './kampfton.js';

export const MENUETON = ROH as Menueton;
export type MenueTonEreignis = (typeof MENUE_TON_EREIGNISSE)[number];

/** Datei und Abspielrate für ein Ereignis; `zuletzt` merkt je Ereignis die letzte Datei (nie zweimal dieselbe). */
export function planeMenueton(e: MenueTonEreignis, zufall: () => number = Math.random,
  zuletzt: Partial<Record<MenueTonEreignis, number>> = {}, d: Menueton = MENUETON): { datei: string; pegel: number; rate: number } {
  const b = d.baender[e];
  const i = waehle(b.dateien.length, zuletzt[e], zufall);
  zuletzt[e] = i;
  return { datei: b.dateien[i], pegel: b.pegel, rate: Math.pow(2, ((zufall() * 2 - 1) * b.streuHalbton) / 12) };
}

const AN = MENUETON.an && (typeof location === 'undefined' || new URLSearchParams(location.search).get('menueton') !== '0');
const zuletzt: Partial<Record<MenueTonEreignis, number>> = {};

/** Alle Menütöne vorladen (beim Öffnen des Menüs; der erste Ton darf fehlen, dann schweigt er einmal). */
export function ladeMenueton(): void {
  if (!AN) return;
  ladeDateien(MENUETON.ordner, Object.values(MENUETON.baender).flatMap(b => b.dateien));
}

/** Einen Menüton spielen. */
export function spieleMenueton(e: MenueTonEreignis): void {
  if (!AN) return;
  const p = planeMenueton(e, Math.random, zuletzt);
  spieleDatei(MENUETON.ordner, p.datei, p.pegel, p.rate);
}
