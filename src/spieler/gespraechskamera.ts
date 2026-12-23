/**
 * BRACHLAND — Nahe Kamera im Gespräch (D933), hinter `?gespraechsnah=1`
 *
 * Die Spielkamera steht im Gespräch 4 bis 5 m hinter der Spielfigur, das Gesicht des Gegenübers ist dann rund 20 Punkte hoch.
 * Hier steht die Kamera neben der eigenen Schulter auf Augenhöhe des Gegenübers, schräg von vorn. Nur die Rechnung, ohne three.js.
 */
import { sichtFrei, type Punkt, type Versperrt } from '../kampf/sichtlinie.js';

/** `ab` = Meter von der Kamera zum Kopf, `winkel` = seitlich neben der Linie zur Spielfigur, `fov` = senkrechter Bildwinkel. */
export const GESPRAECHSNAH = {
  fov: 32, hoch: 0.06, dauer: 0.9,
  /** So viel Luft bleibt zur Achse der eigenen Figur (Schulter, Axt und Speer) und zu allen anderen neben der Sichtlinie. */
  frei: 0.5,
  /** Weiter auseinander steht niemand im Gespräch: Wer weggeht oder geführt wird, zeigt das ganze Bild. */
  weit: 3.4, gehtAb: 0.35,
  lagen: [[0.55, 1.5], [0.75, 1.5], [0.4, 1.35], [0.95, 1.4], [0.6, 1.2]],
} as const;

export interface Gespraechslage {
  kopf: Punkt; spieler: { x: number; z: number };
  /** Übrige Leute und Begleiter in der Nähe: Sie sollen nicht zwischen Kamera und Gesicht stehen. */
  andere: readonly { x: number; z: number }[];
  versperrt: Versperrt;
  /** Winkel der bisherigen Kamera um den Kopf: Die Seite, auf der sie schon steht, geht vor. */
  bisher: number;
}
/** Abstand eines Punkts zur Strecke a–b in der Ebene. */
const zurStrecke = (p: { x: number; z: number }, a: Punkt, b: Punkt): number => {
  const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a[0] - t * dx, p.z - a[2] - t * dz);
};
/** Kürzester Weg von einem Winkel zum anderen. */
export const drehung = (von: number, nach: number): number => Math.atan2(Math.sin(nach - von), Math.cos(nach - von));

/** Platz der Kamera als Winkel um den Kopf und Abstand; `null`, wenn keiner frei ist, dann bleibt die Spielkamera. */
export function gespraechsplatz(l: Gespraechslage): { winkel: number; ab: number } | null {
  const [kx, ky, kz] = l.kopf, zu = Math.atan2(l.spieler.x - kx, l.spieler.z - kz), seite = drehung(zu, l.bisher) < 0 ? -1 : 1;
  for (const [w, ab] of GESPRAECHSNAH.lagen) for (const s of [seite, -seite]) {
    const winkel = zu + s * w, k: Punkt = [kx + Math.sin(winkel) * ab, ky + GESPRAECHSNAH.hoch, kz + Math.cos(winkel) * ab];
    if (zurStrecke(l.spieler, k, l.kopf) < GESPRAECHSNAH.frei || l.andere.some(a => zurStrecke(a, k, l.kopf) < GESPRAECHSNAH.frei)) continue;
    if (!l.versperrt(k[0], k[1], k[2]) && sichtFrei(k, l.kopf, l.versperrt, 0.35)) return { winkel, ab };
  }
  return null;
}

/** Weicher Verlauf 0–1 ohne Ruck am Anfang und Ende. */
export const weich = (t: number): number => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** Zwischen Spielkamera und Nahkamera auf einem Bogen um den Kopf: Geradeaus führe sie durch die eigene Figur. Die Drehung eilt voraus. */
export function bogen(von: Punkt, kopf: Punkt, nach: { winkel: number; ab: number }, t: number): Punkt {
  const w0 = Math.atan2(von[0] - kopf[0], von[2] - kopf[2]), r0 = Math.hypot(von[0] - kopf[0], von[2] - kopf[2]), s = weich(t), vor = weich(Math.min(1, t * 1.6));
  const w = w0 + drehung(w0, nach.winkel) * vor, r = r0 + (nach.ab - r0) * s;
  return [kopf[0] + Math.sin(w) * r, von[1] + (kopf[1] + GESPRAECHSNAH.hoch - von[1]) * s, kopf[2] + Math.cos(w) * r];
}
