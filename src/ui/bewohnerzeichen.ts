import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SpriteMaterial, SRGBColorSpace } from 'three';

/** Die Tafel bleibt am bisherigen Signalanker. Maße sind Spielmeter. */
export const BEWOHNERZEICHEN_ANKER: [number, number, number] = [0, 1.85, 0];
export const BEWOHNERZEICHEN_MASS: [number, number, number] = [0.30, 0.225, 1];

type Punkt = readonly [number, number];
type Farbe = readonly [number, number, number];

const BREITE = 64;
const HOEHE = 48;
const AUSSEN: Punkt[] = [[4, 17], [9, 12], [23, 12], [23, 4], [33, 12], [55, 12],
  [60, 17], [60, 37], [55, 42], [9, 42], [4, 37]];
const FASSUNG: Punkt[] = [[7, 18], [10, 15], [25, 15], [25, 9], [32, 15], [54, 15],
  [57, 18], [57, 36], [54, 39], [10, 39], [7, 36]];
const FLAECHE: Punkt[] = [[10, 19], [12, 17], [26, 17], [26, 13], [32, 17], [52, 17],
  [54, 19], [54, 35], [52, 37], [12, 37], [10, 35]];

const RAND: Farbe = [28, 27, 23];
const FASE: Farbe = [170, 142, 106];
const HOLZ: Farbe = [73, 53, 39];
const EINLAGE: Farbe = [213, 197, 166];
const SPRECHPUNKTE = [21, 32, 43];

function innen(x: number, y: number, polygon: readonly Punkt[]): boolean {
  let drin = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xa, ya] = polygon[i], [xb, yb] = polygon[j];
    if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) drin = !drin;
  }
  return drin;
}

/** Ein Material für alle Bewohner. Kontur, Punkte und Sprechzipfel tragen das Zeichen auch im Grauwert. */
export function baueBewohnerzeichen() {
  const rgba = new Uint8Array(BREITE * HOEHE * 4);
  for (let b = 0; b < HOEHE; b++) {
    const y = b + 0.5;
    for (let a = 0; a < BREITE; a++) {
      const x = a + 0.5;
      const sichtbar = innen(x, y, AUSSEN);
      let farbe = RAND;
      if (sichtbar && innen(x, y, FASSUNG)) {
        farbe = FASE;
        if (innen(x, y, FLAECHE)) {
          farbe = SPRECHPUNKTE.some(px => (x - px) ** 2 + (y - 27) ** 2 <= 3.4 ** 2)
            ? EINLAGE : HOLZ;
        }
      }
      rgba.set([farbe[0], farbe[1], farbe[2], sichtbar ? 255 : 0], (b * BREITE + a) * 4);
    }
  }

  const textur = new DataTexture(rgba, BREITE, HOEHE, RGBAFormat);
  textur.name = 'Bewohner · Sprechtafel';
  textur.colorSpace = SRGBColorSpace;
  textur.magFilter = LinearFilter;
  textur.minFilter = LinearMipmapLinearFilter;
  textur.generateMipmaps = true;
  textur.needsUpdate = true;

  // Tiefentest wie beim bisherigen Signal. Die Form stanzt die Textelecken aus,
  // damit weder ein Rechteck noch eine halbdurchsichtige Ebene die Szene verdeckt.
  const material = new SpriteMaterial({ map: textur, transparent: false, alphaTest: 0.5, toneMapped: false });
  return { material, entsorge: () => { material.dispose(); textur.dispose(); } };
}
