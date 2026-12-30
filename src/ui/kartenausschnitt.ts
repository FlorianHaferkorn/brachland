/** D1609. x nach Osten, z nach Süden, Kartenrand und Ausschnitt in Metern. */
import type { Kartenmarke } from './karte.js';

type Punkt = { x: number; z: number };
type Masse = { breite: number; tiefe: number };
export type Ausschnitt = Masse & Punkt;
export const KANTE = 1536;
export const HOEHE = 1152;
export const UMKREIS = 150; // Menü §4.1

/** 4:3 mit gleichem Maßstab. Setzung: mindestens 960 m, in Schritten von 120 m.
 * Den 150-m-Saum auch am Gebietsrand erhalten, dort bleibt unbedrucktes Papier. */
export function kartenausschnitt(masse: Masse, punkte: readonly Punkt[]): Ausschnitt {
  let west = Infinity, ost = -Infinity, nord = Infinity, sued = -Infinity;
  for (const { x, z } of punkte) {
    west = Math.min(west, x);
    ost = Math.max(ost, x);
    nord = Math.min(nord, z);
    sued = Math.max(sued, z);
  }
  if (!punkte.length) west = ost = nord = sued = 0;
  const breite = 120 * Math.ceil(Math.max(960, ost - west + 420, (sued - nord + 420) * 4 / 3) / 120);
  const tiefe = breite * 3 / 4;
  function mitte(von: number, bis: number, blatt: number, welt: number) {
    const rand = Math.max(0, (welt - blatt) / 2);
    const ziel = Math.round((von + bis) / 240) * 120;
    const innen = Math.min(rand, Math.max(-rand, ziel));
    return Math.max(bis + UMKREIS - blatt / 2, Math.min(von - UMKREIS + blatt / 2, innen));
  }
  return { x: mitte(west, ost, breite, masse.breite), z: mitte(nord, sued, tiefe, masse.tiefe), breite, tiefe };
}

export function druckpunkt(a: Ausschnitt, p: Punkt): [number, number] {
  return [KANTE / 2 + (p.x - a.x) * KANTE / a.breite, HOEHE / 2 + (p.z - a.z) * HOEHE / a.tiefe];
}

export function aufBlatt(m: Kartenmarke, punkte: readonly Punkt[]) {
  return m.art !== 'ziel' || punkte.some(p => Math.hypot(m.x - p.x, m.z - p.z) <= UMKREIS);
}

/** Kosinus des Einfallswinkels auf die Geländeoberfläche. Kartografische Lichtsetzung
 * Nordwest, 45° über Horizont, ohne Überhöhung. Ableitungen in m/m. */
export function schummerung(dx: number, dz: number) {
  return Math.max(0, (.5 * dx + .5 * dz + Math.SQRT1_2) / Math.hypot(dx, 1, dz));
}

/** Luftlinie in der Kartenebene (m). Ein Auftrag oder Fund belegt keinen Ortsbesuch. */
export function naechsterOrt(marken: readonly Kartenmarke[], spieler: Punkt | undefined) {
  let ort: Kartenmarke | undefined, abstand = Infinity;
  if (!spieler) return;
  for (const m of marken) {
    if (!m.name || (m.art !== 'ort' && m.art !== 'zuflucht')) continue;
    const d = Math.hypot(m.x - spieler.x, m.z - spieler.z);
    if (d < abstand) { ort = m; abstand = d; }
  }
  return ort;
}
