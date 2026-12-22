import type { Eingabe } from './steuerung.js';

/** Positiv hebt die Kamera über den Blickpunkt an der Brust. Winkel in rad. */
export const NEIGUNG_START = 0.32;
/** Grenzen der Neigung: von knapp unten bis schräg von oben. */
export const NEIGUNG_MIN = -0.30;
export const NEIGUNG_MAX = 1.05;
export interface Blickneigung {
  winkel: number;
  laufzeit: number;
  rueckkehr: 'taste' | 'lauf' | null;
}

export function neuerBlick(): Blickneigung {
  return { winkel: NEIGUNG_START, laufzeit: 0, rueckkehr: null };
}

type BlickEingabe = Pick<Eingabe, 'neigDelta' | 'neigRate' | 'drehRate' | 'drehDelta'>;

/** Immer die Originaleingabe verbrauchen, auch wenn der Kampf die Bewegung kopiert. */
export function neigeBlick(blick: Blickneigung, eingabe: BlickEingabe, dt: number, laeuft: boolean) {
  const { neigDelta, neigRate, drehDelta, drehRate } = eingabe;
  eingabe.neigDelta = 0;
  if (neigDelta || neigRate || drehDelta || drehRate) {
    blick.winkel = Math.max(NEIGUNG_MIN, Math.min(NEIGUNG_MAX, blick.winkel + neigRate * dt + neigDelta));
    blick.laufzeit = 0;
    blick.rueckkehr = null;
    return;
  }
  // Im Stand freie Rundumsicht. Beim Laufen nur extreme Blickwinkel abfangen.
  blick.laufzeit = laeuft ? blick.laufzeit + dt : 0;
  if (!laeuft && blick.rueckkehr === 'lauf') blick.rueckkehr = null;
  if (!blick.rueckkehr && blick.laufzeit >= 0.65 && (blick.winkel < 0.08 || blick.winkel > 0.85)) {
    blick.rueckkehr = 'lauf';
  }
  if (!blick.rueckkehr) return;
  const zeit = blick.rueckkehr === 'taste' ? 0.11 : 0.25;
  blick.winkel = NEIGUNG_START + (blick.winkel - NEIGUNG_START) * Math.exp(-dt / zeit);
  if (Math.abs(blick.winkel - NEIGUNG_START) < 0.001) {
    blick.winkel = NEIGUNG_START;
    blick.rueckkehr = null;
  }
}
