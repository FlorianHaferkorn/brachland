/**
 * D1859 · Kleine Karte um die Kamera: Wo liegt Spritzschutz, Stufe oder Podest? Der Grasteppich liest sie je Halmwurzel.
 * Die 1-m-Felder des Geländes sind für einen 42 cm breiten Streifen zu grob. 64 × 64 m bei 12,5 cm, ein Byte je Bildpunkt.
 */
import * as THREE from 'three';
import type { Achse, Dorfgruppe } from './dorfteil.js';

export const MASKE = 512, MASCHE = .125;
type Lage = readonly [number, number];
const daten = new Uint8Array(MASKE * MASKE), textur = new THREE.DataTexture(daten, MASKE, MASKE, THREE.RedFormat);
textur.unpackAlignment = 1;
export const FUSSMASKE = { uFussmaske: { value: textur }, uFussrahmen: { value: new THREE.Vector2(1e7, 1e7) } };
export const FUSSMASKE_GLSL = /* glsl */ `
uniform sampler2D uFussmaske;
uniform vec2 uFussrahmen;
float fussmaske(vec2 ort) {
  ivec2 zelle = ivec2(floor((ort - uFussrahmen) / ${MASCHE}));
  if (any(lessThan(zelle, ivec2(0))) || any(greaterThanEqual(zelle, ivec2(${MASKE})))) return 0.0;
  return texelFetch(uFussmaske, zelle, 0).r;
}
`;

/** Füllt ein Viereck samt `rand` Metern Zugabe. Die Ecken laufen in beliebigem Umlauf. */
export function fuelleViereck(ziel: Uint8Array, x0: number, z0: number, ecken: readonly Lage[], rand: number, wert: number): void {
  const xs = ecken.map(e => e[0]), zs = ecken.map(e => e[1]);
  let flaeche = 0;
  for (let k = 0; k < 4; k++) { const a = ecken[k], b = ecken[(k + 1) % 4]; flaeche += a[0] * b[1] - b[0] * a[1]; }
  const s = Math.sign(flaeche) || 1, seiten = ecken.map((a, k) => {
    const b = ecken[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * s, nz = (b[0] - a[0]) / l * s;
    return [nx, nz, nx * a[0] + nz * a[1] - rand];
  });
  const i0 = Math.max(0, Math.floor((Math.min(...xs) - rand - x0) / MASCHE)), i1 = Math.min(MASKE - 1, Math.ceil((Math.max(...xs) + rand - x0) / MASCHE));
  const j0 = Math.max(0, Math.floor((Math.min(...zs) - rand - z0) / MASCHE)), j1 = Math.min(MASKE - 1, Math.ceil((Math.max(...zs) + rand - z0) / MASCHE));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = x0 + (i + .5) * MASCHE, z = z0 + (j + .5) * MASCHE;
    if (ziel[j * MASKE + i] < wert && seiten.every(([nx, nz, d]) => nx * x + nz * z >= d)) ziel[j * MASKE + i] = wert;
  }
}

/** Das 1-m-Feld sät auch knapp hinter der Wand. Hohe Halme neigen sich von dort durch den Putz, deshalb reicht die Sperre ins Haus. */
const HINTER = .6;
const hinein = (wand: Achse, aussen: Achse): Lage => {
  const dx = aussen[0] - wand[0], dz = aussen[2] - wand[2], l = Math.hypot(dx, dz) || 1;
  return [wand[0] - dx / l * HINTER, wand[2] - dz / l * HINTER];
};

/** Neu belegen. In alten, erdigen Betten bleibt ein kleiner Teil der Halme stehen, auf der Stufe keiner. */
export function fuelleFussmaske(gruppen: Iterable<Pick<Dorfgruppe, 'hausfuss' | 'grasfrei'>>, x: number, z: number): void {
  const x0 = Math.round(x - MASKE * MASCHE / 2), z0 = Math.round(z - MASKE * MASCHE / 2);
  daten.fill(0);
  for (const g of gruppen) {
    for (const f of g.hausfuss?.felder ?? []) {
      const [a, , d] = f.von, [b, , c] = f.bis;
      fuelleViereck(daten, x0, z0, [hinein(a, d), hinein(b, c), [c[0], c[2]], [d[0], d[2]]], .09, Math.round(255 * (1 - .22 * Math.min(1, (f.erde[0] + f.erde[1]) / 2))));
    }
    for (const e of g.grasfrei ?? []) fuelleViereck(daten, x0, z0, e, .1, 255);
  }
  FUSSMASKE.uFussrahmen.value.set(x0, z0);
  textur.needsUpdate = true;
}
