/** D1450: Ein Aufsetzen ergibt höchstens einen Abdruck. Weltmeter, +Y oben, bei Kurs 0 vorwärts nach −Z. */
import type { Fussspuren, Trittart } from '../data/schema.js';
import { PHYSIK } from '../engine/physik.js';
import type { Biom } from '../world/osm.js';
import { vorgabeAn } from './schalter.js';

export type Spurmass = Fussspuren['arten'][string];
export interface Sohle { lang: number; breit: number; aufsetztempo?: number }
export type Auftritt = (x: number, z: number, kurs: number, seite: number, skala: number, sohle?: Sohle) => void;

export interface Spurgrund {
  biom: Biom;
  nass: number;
  wasser: number;
  befestigt: boolean;
  schlamm: boolean;
  steigung: number;
  belag?: Trittart;
}

/** Vorgabe seit 01.01.2027 (D1831), `?untergrund=0` schaltet zurück. */
export const untergrundAn = (suche: string) => vorgabeAn('untergrund', suche);
export const UNTERGRUND_AN = typeof location !== 'undefined' && untergrundAn(location.search);

/** D1831. Wasser ist die Tiefe ÜBER der tragenden Fläche. Unbekannte
 * Oberflächen behalten das allgemeine Schrittband. Feuchte verschiebt die
 * Auswahl auf weichem Boden, ohne zwei Aufnahmen übereinander abzuspielen. */
export function trittart(g: Spurgrund, los: number): Trittart | undefined {
  if (g.wasser > 0) return 'wasser';
  if (g.belag === 'holz' || g.belag === 'stein') return g.belag;
  if (g.schlamm || g.belag === 'schlamm') return 'schlamm';
  if (g.belag === 'kies') return 'kies';
  if (!g.belag && (g.befestigt || g.biom === 'fels')) return 'stein';
  if (!g.belag && g.biom === 'moor') return 'schlamm';
  const trocken = g.belag ?? (g.biom === 'wald' ? 'wald' : g.biom === 'wiese' ? 'wiese' : undefined);
  return trocken && los < g.nass ? 'schlamm' : trocken;
}

/** Die Hubschwelle der Kontaktmessung als Bezug für Pegel und Spritzmenge.
 * v² = 2 g h. Kein zusätzlicher Impuls für die Figur. */
export function aufsetzanteil(w: Fussspuren, tempo: number) {
  return Math.min(1, tempo / Math.sqrt(2 * PHYSIK.schwerkraft * w.schritt.hubM));
}

/** Das Feuchtefeld misst den Abstand zum Wasser. Moor bleibt auch abseits des Ufers weich. */
export function spurfeuchte(w: Fussspuren, g: Spurgrund): number {
  if (g.befestigt || g.biom === 'fels' || g.steigung > w.hangMax || g.wasser > w.wattiefeM) return 0;
  // Eine eigene Torf- oder Schlammdecke ersetzt den Bewuchs des groben Biomrasters.
  if (!g.schlamm && (g.biom === 'wiese' || g.biom === 'wald' || g.biom === 'gebuesch')) return 0;
  if (g.wasser > 0) return 1;
  if (g.schlamm || g.biom === 'moor') return Math.max(w.moorfeuchte, g.nass);
  return g.nass >= w.uferAb ? g.nass : 0;
}

/** D1550: Quasistatische Einzelstütze beim Gehen, beim Vierbeiner diagonales Beinpaar.
 * Normalanteil der Gewichtskraft in N, bei ähnlichen Tieren Masse proportional zur Länge³.
 * Wirksame Fläche = Integral des relativen Druckprofils über die Sohle (m²).
 * Damit trägt das Profil zusammen die ganze Last. Quadratischer Bodenwiderstand
 * p = p₀ (d/d₀)² als Setzung für zunehmende Verdichtung, keine Bodenmessung. */
export function eindruck(w: Fussspuren, art: Spurmass, skala: number, flaeche: number,
  nass: number, grund: Pick<Spurgrund, 'biom' | 'schlamm' | 'steigung'>) {
  const b = w.boden;
  const kraft = art.kg * skala ** 3 * PHYSIK.schwerkraft / (art.beine / 2 * Math.hypot(1, grund.steigung));
  const druck = kraft / flaeche;
  const weich = grund.schlamm ? b.schlammM : grund.biom === 'moor' ? b.torfM : b.erdeM;
  const bezug = weich * (b.trockenAnteil + (1 - b.trockenAnteil) * nass);
  return {
    kraft, druck, tiefe: Math.min(b.grenzeM, bezug * Math.sqrt(druck / b.bezugPa)),
    dauer: w.trockenS + (w.nassS - w.trockenS) * nass,
  };
}

/** Bei flachem Schwung kann das Lastminimum zwischen zwei Bildern liegen. Erst
 * bei voller Last und nach der Sohlenkorrektur den nächsten Tritt verbrauchen. */
export function schuhwechsel(w: Fussspuren) {
  const wechsel = fusswechsel(), s = w.schritt;
  let zuletzt = -1, letzterTritt: number | undefined;
  let rollt = false, rueckkehr = false, gerollt = false;
  function loese() {
    zuletzt = -1; wechsel.loese();
    rollt = rueckkehr = gerollt = false;
  }
  return {
    loese,
    abgehoben() { loese(); wechsel.abgehoben(); },
    // Rolle ohne Stand-IK: Erst müssen beide Sohlen frei sein. Beim
    // Zurückrollen trägt die erste Sohle, auch im Übergang zum Stand.
    rolle(links: number, rechts: number) {
      if (!rollt) { loese(); rollt = true; }
      if (gerollt) return -1;
      const spalt = Math.min(links, rechts);
      if (spalt > s.hubM) { rueckkehr = true; wechsel.abgehoben(); }
      if (!rueckkehr || spalt > s.spaltM) return -1;
      gerollt = true; rueckkehr = false; wechsel.loese();
      return links <= rechts ? 0 : 1;
    },
    auflage(i: number, hub: number, last: number, auslauf = false) {
      rollt = false;
      // Im Stand nur den noch schwebenden Schuh absetzen. Eine bloße
      // Verlagerung der Last beim Atmen öffnet keinen weiteren Schritt.
      if (auslauf) {
        zuletzt = -1;
        return last >= s.traegt && wechsel.aufgesetzt(i, true);
      }
      // Bei gemischtem Gang kann ein Stiefel sehr flach schwingen und Restlast
      // behalten. Trug zuletzt der andere, genügt die Entlastung als Nachweis.
      if (last <= .01 || ((hub > s.hubM || zuletzt === 1 - i) && last < s.entlastet)) return wechsel.aufgesetzt(i, false);
      return last >= s.traegt && wechsel.aufgesetzt(i, true);
    },
    // Beim Abrollen kann der gleiche Stiefel vorn nochmals Last aufnehmen.
    // Auf dem Weg zählt erst der andere Fuß, bei der Landung zählen beide.
    aufgesetzt(i: number, spalt: number, gang: boolean, zyklus?: number) {
      if (spalt > s.spaltM) return wechsel.aufgesetzt(i, false);
      if (gang && i === zuletzt) return false;
      // Beim Mischen der Clips kann das hintere Bein vor seinem Schwung kurz
      // Last zurückbekommen. Bis zur halben Schrittdauer den Kontakt offen halten.
      if (gang && zuletzt >= 0 && zyklus !== undefined && letzterTritt !== undefined
        && Math.abs(zyklus - letzterTritt) < s.abstandZyklen) return wechsel.aufgesetzt(i, false);
      if (rueckkehr) { wechsel.loese(); rueckkehr = false; }
      zuletzt = gang ? i : -1;
      letzterTritt = zyklus;
      return true;
    },
  };
}

/** Nur der Übergang vom Schwung zum Stand zählt, auch nach Pause oder Ortswechsel kein erster Stempel. */
export function fusswechsel() {
  let oben = 0;
  return {
    loese() { oben = 0; },
    abgehoben() { oben = 3; }, // nach dem Sprung können beide Schuhe gleichzeitig aufsetzen
    aufgesetzt(i: number, steht: boolean) {
      const bit = 1 << i, warOben = (oben & bit) !== 0;
      if (steht) oben &= ~bit;
      else oben |= bit;
      return steht && warOben;
    },
  };
}

/** D138: Die tiefen Modellpunkte bewegen sich im Windmaterial diagonal gepaart.
 * Einmal die Mitte jeder Auflage lesen. Beim Vogel gehören alle Zehen einer Seite zusammen. */
export function fusslagen(p: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }, beine: number) {
  const teile = Array.from({ length: beine }, () => ({ links: Infinity, rechts: -Infinity, vorn: Infinity, hinten: -Infinity }));
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > .03) continue;
    const x = p.getX(i), z = p.getZ(i);
    const t = teile[+(x > 0) + (beine === 4 && z < -.15 ? 2 : 0)];
    t.links = Math.min(t.links, x); t.rechts = Math.max(t.rechts, x);
    t.vorn = Math.min(t.vorn, z); t.hinten = Math.max(t.hinten, z);
  }
  return teile.filter(t => Number.isFinite(t.links)).map(t => {
    const x = (t.links + t.rechts) / 2, z = (t.vorn + t.hinten) / 2;
    return { x, z, paar: (x < 0 ? -1 : 1) * (z < -.15 ? -1 : 1) };
  });
}

export function modelltritte(fuesse: ReturnType<typeof fusslagen>, tritt: Auftritt) {
  const wechsel = fusswechsel();
  return (lauf: { x: number; z: number; kurs: number; gang: number; tempo: number }, takt: number, skala: number) => {
    if (!lauf.tempo) { wechsel.loese(); return; }
    const hub = Math.cos(takt);
    for (let i = 0; i < fuesse.length; i++) {
      const f = fuesse[i];
      if (!wechsel.aufgesetzt(i, hub * f.paar <= 0)) continue;
      const dx = skala * f.x, dz = skala * (f.z + Math.sin(takt) * f.paar * .11 * lauf.gang);
      const s = Math.sin(lauf.kurs), c = Math.cos(lauf.kurs);
      tritt(lauf.x + dx * c + dz * s, lauf.z - dx * s + dz * c, lauf.kurs, Math.sign(dx), skala);
    }
  };
}

export type Spurauflage = (x: number, z: number) => { y: number; nass: number; wasser: number; art: 'torf' | 'schlamm' } | undefined;
