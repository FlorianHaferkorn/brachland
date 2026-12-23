/**
 * BRACHLAND — Jemand geht ein Stück mit (D867)
 *
 * Der Begleiter läuft auf einem festen Fußweg knapp vor dem Spieler, bleibt stehen, wenn der stehen bleibt, und redet
 * nach zurückgelegten Metern, nicht nach Zeit. Er drängt nie: Wer rennt, kämpft oder abbiegt, verliert ihn nach einem
 * Zuruf, und er geht heim. Rein, ohne three.js; Orte in Metern.
 */
import type { Geleit } from '../data/schema.js';

type Punkt = readonly [number, number];
export interface Geleitlauf {
  phase: 'wartet' | 'geht' | 'verabschiedet' | 'heim' | 'fertig';
  /** Meter auf dem Weg. */
  s: number;
  /** Nächster ungesagter Satz. */
  satz: number;
  /** Sekunden, bis er wieder etwas sagt. */
  ruhe: number;
  gerufen: boolean;
}
export const GELEIT_ANFANG: Geleitlauf = { phase: 'wartet', s: 0, satz: 0, ruhe: 0, gerufen: false };

/** So nah am Ende des Wegs verabschiedet er sich. Auf den letzten Meter kommt niemand genau. */
const AM_ENDE = 3;

const laengen = (weg: readonly Punkt[]) => {
  const l = [0];
  for (let i = 1; i < weg.length; i++) l.push(l[i - 1] + Math.hypot(weg[i][0] - weg[i - 1][0], weg[i][1] - weg[i - 1][1]));
  return l;
};
export function aufWeg(weg: readonly Punkt[], s: number): { ort: [number, number]; richtung: [number, number] } {
  const l = laengen(weg);
  let i = 1;
  while (i < weg.length - 1 && l[i] < s) i++;
  const a = weg[i - 1], b = weg[i], d = l[i] - l[i - 1] || 1, t = Math.min(1, Math.max(0, (s - l[i - 1]) / d));
  return { ort: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], richtung: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] };
}
/** Wie weit der Spieler auf dem Weg ist. Nur nahe der jetzigen Stelle gesucht, damit eine Schleife nicht springt. */
export function fortschritt(weg: readonly Punkt[], p: Punkt, s: number, umkreis = 30): number {
  const l = laengen(weg);
  let bester = s, nah = Infinity;
  for (let i = 1; i < weg.length; i++) {
    if (l[i] < s - umkreis || l[i - 1] > s + umkreis) continue;
    const a = weg[i - 1], b = weg[i], dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / q));
    const d = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
    if (d < nah) { nah = d; bester = l[i - 1] + t * (l[i] - l[i - 1]); }
  }
  return bester;
}

export interface Umstand { spieler: Punkt; dt: number; imKampf: boolean; /** Darf er losgehen? Etwa: Auftrag angenommen. */ bereit: boolean }

/** Ein Schritt. `sagt` ist gesetzt, wenn in diesem Schritt ein Satz fällt. */
export function geleitschritt(g: Geleit, weg: readonly Punkt[], alt: Geleitlauf, u: Umstand): { lauf: Geleitlauf; sagt?: string } {
  const ende = laengen(weg).at(-1)!, lauf = { ...alt, ruhe: Math.max(0, alt.ruhe - u.dt) };
  const [x, z] = aufWeg(weg, lauf.s).ort, fern = Math.hypot(u.spieler[0] - x, u.spieler[1] - z);
  switch (alt.phase) {
    case 'fertig': return { lauf: alt };
    case 'wartet':
      if (!u.bereit || u.imKampf || fern > g.ab) return { lauf: alt };
      lauf.phase = 'geht'; lauf.ruhe = g.pause;
      return { lauf, sagt: g.anfang };
    case 'heim':
      lauf.s = Math.max(0, lauf.s - g.tempoHeim * u.dt);
      if (lauf.s === 0) lauf.phase = 'fertig';
      return { lauf };
    case 'verabschiedet':
      if (lauf.ruhe === 0) lauf.phase = 'heim';
      return { lauf };
    case 'geht': {
      // Im Kampf sagt er nichts mehr, er läuft.
      if (u.imKampf) { lauf.phase = 'heim'; return { lauf }; }
      if (fern > g.kehrtUm) { lauf.phase = 'verabschiedet'; lauf.ruhe = g.pause; return { lauf, sagt: g.abbruch }; }
      const soll = Math.min(ende, fortschritt(weg, u.spieler, lauf.s) + g.vor);
      lauf.s = Math.min(Math.max(soll, lauf.s), lauf.s + g.tempo * u.dt);
      if (lauf.s >= ende - AM_ENDE && lauf.ruhe === 0) { lauf.phase = 'verabschiedet'; lauf.ruhe = g.pause; return { lauf, sagt: g.abschied }; }
      const satz = g.saetze[lauf.satz];
      if (satz && lauf.s >= satz.beiMeter && lauf.ruhe === 0 && fern <= g.hoerweite) {
        lauf.satz++; lauf.ruhe = g.pause;
        return { lauf, sagt: satz.sagt };
      }
      if (!lauf.gerufen && fern > g.hoerweite) { lauf.gerufen = true; lauf.ruhe = g.pause; return { lauf, sagt: g.ruf }; }
      return { lauf };
    }
  }
}

/**
 * Wo jemand läuft, der neben dem Spieler geht (D870). `seite` wandert von −1 nach 1; gewechselt wird hinter ihm vorbei.
 * Rechts vom Weg ist 1.
 */
export function nebenher(weg: readonly Punkt[], s: number, spieler: Punkt, seite: number, abstand: number): [number, number] {
  const { ort, richtung: [rx, rz] } = aufWeg(weg, s);
  // Wie weit der Spieler selbst neben dem Weg läuft; weit draußen bleibt sie in Wegnähe.
  const quer = Math.max(-2.5, Math.min(2.5, (spieler[0] - ort[0]) * -rz + (spieler[1] - ort[1]) * rx));
  const q = quer + seite * abstand, hinten = (1 - Math.abs(seite)) * 1.3;
  return [ort[0] - rz * q - rx * hinten, ort[1] + rx * q - rz * hinten];
}
/** Auf welcher Seite des Wegs jemand steht: 1 rechts, −1 links. */
export function wegseite(weg: readonly Punkt[], s: number, p: Punkt): 1 | -1 {
  const { ort, richtung: [rx, rz] } = aufWeg(weg, s);
  return (p[0] - ort[0]) * -rz + (p[1] - ort[1]) * rx >= 0 ? 1 : -1;
}
