/** D1601. Abstände und Ausschnitt in Metern, Drehung in rad. Die Kamera umrundet
 * die stehende Person. Die Sohlen behalten ihren Ort, auch bei einer ganzen Drehung. */
import { falte, federSchritt, neueFeder } from '../figur/feder.js';

export interface Blick { winkel: number; zoom: number }

/** Setzung nach dem Zielbild. Ganzkörper mit je etwa einer Handbreit Luft,
 * Gesicht von der Schulter bis über den Scheitel, Haar leicht von oben. */
export function ausschnitt(gruppe: string, groesse: number, massstab: number, aspekt: number) {
  const haar = gruppe === 'Haar';
  const nah = gruppe === 'Gesicht' || gruppe === 'Haut' || haar;
  const hoch = nah ? (haar ? .54 : .45) * massstab : 1.14 * groesse;
  const breit = (nah ? .32 : .85) * massstab;
  return {
    mitte: nah ? groesse - .13 * massstab : groesse * .5,
    feld: Math.max(hoch, breit / Math.max(.1, aspekt)),
    radius: nah ? 1.35 : 3.25,
    anstieg: haar ? .24 : 0,
    winkel: haar ? 1 : 0,
  };
}

export function kamerafahrt() {
  const mitte = neueFeder(), feld = neueFeder(), radius = neueFeder(), anstieg = neueFeder(), winkel = neueFeder();
  let da = false;
  return (ziel: ReturnType<typeof ausschnitt>, blick: Blick, dt: number) => {
    // Setzungen in s, kritisch gedämpft. Drehung folgt der Hand enger als ein Gruppenwechsel.
    const weich = da ? .12 : 0;
    federSchritt(mitte, ziel.mitte, weich, dt);
    federSchritt(feld, ziel.feld / blick.zoom, weich, dt);
    federSchritt(radius, ziel.radius, weich, dt);
    federSchritt(anstieg, ziel.anstieg, weich, dt);
    federSchritt(winkel, winkel.x + falte(blick.winkel + ziel.winkel - winkel.x), da ? .045 : 0, dt);
    da = true;
    const abstand = Math.hypot(radius.x, anstieg.x);
    return {
      x: Math.sin(winkel.x) * radius.x, z: -Math.cos(winkel.x) * radius.x,
      y: mitte.x + anstieg.x, ziel: mitte.x, abstand,
      fov: 360 / Math.PI * Math.atan(.5 * feld.x / abstand),
    };
  };
}
