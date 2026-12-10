import type { Biom } from './osm.js';
import type { PropInstanz } from './props.js';
import type { Strassenwuchsfeld } from './strassenwuchs.js';

type Ort = PropInstanz['position'];
const suchschritte = [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [14, 0], [-14, 0], [0, 14], [0, -14]];
const raster = (x: number, z: number) => Math.floor(x / 4) * 65536 + Math.floor(z / 4);

/** Vorhandene Sämlinge und Sträucher aus dem benachbarten Bestand rücken in offene Bankette.
 * Die Pflanzenzahl, die Arten und ihre Altersformen bleiben je Karte gleich. */
export function strassenGehoelzorte(props: readonly PropInstanz[], feld: Pick<Strassenwuchsfeld, 'probe'>,
  frei: (x: number, z: number) => boolean, hoehe: (x: number, z: number) => number,
  biom: (x: number, z: number) => Biom, mitFeldrain = false): Map<PropInstanz, Ort> {
  const ziele = new Map<PropInstanz, Ort>();
  const bestand = new Map<number, PropInstanz[]>();
  function merke(p: PropInstanz, x: number, z: number) {
    const k = raster(x, z), liste = bestand.get(k);
    if (liste) liste.push(p); else bestand.set(k, [p]);
  }
  for (const p of props) {
    if (['laubbaum', 'nadelbaum', 'busch', 'findling'].includes(p.art)) merke(p, p.position[0], p.position[2]);
  }
  function stehtFrei(x: number, z: number, trieb: PropInstanz) {
    for (let dx = -4; dx <= 4; dx += 4) for (let dz = -4; dz <= 4; dz += 4) {
      for (const p of bestand.get(raster(x + dx, z + dz)) ?? []) {
        if (p === trieb) continue;
        const [px, , pz] = ziele.get(p) ?? p.position;
        const radius = p.art === 'busch' && trieb.art === 'busch' ? 1.05 : 2.4;
        if ((px - x) ** 2 + (pz - z) ** 2 < radius ** 2) return false;
      }
    }
    return true;
  }
  for (const p of props) {
    const strauch = p.art === 'busch';
    if (!strauch && !((p.art === 'laubbaum' || p.art === 'nadelbaum') && (p.variante === 4 || p.variante === 6))) continue;
    const [x, , z] = p.position, streuung = .5 + .5 * Math.sin(p.drehung);
    // Beide Straßenseiten einzeln vom umliegenden Bestand aus absuchen. Die Teilung folgt
    // der ursprünglichen Pflanzenrotation und erzeugt keine entlang der Straße gesetzten Reihen.
    for (const [dx, dz] of suchschritte) {
      const sx = x + dx, sz = z + dz, nah = feld.probe(sx, sz, mitFeldrain);
      if (!nah || nah.aufgabe <= .05) continue;
      const { nx, nz } = nah;
      const ursprungsrand = nah.rand - dx * nx - dz * nz;
      if (ursprungsrand <= 1.5 || ursprungsrand > 20) continue;
      // Strauchkronen greifen über die Schulter eines alten Feldwegs. Die Wurzel
      // bleibt außerhalb der 60 cm breiten Freihaltung für Weg und Querungen.
      const rand = nah.feldrain && strauch ? .64 + .86 * streuung
        : (strauch ? .95 : 1.5) + streuung * (strauch ? 1.15 : 1.65);
      const versatz = 2.7 * Math.cos(p.drehung);
      const px = sx + nx * (rand - nah.rand) - nz * versatz;
      const pz = sz + nz * (rand - nah.rand) + nx * versatz;
      const ziel = feld.probe(px, pz, mitFeldrain);
      if (!ziel || ziel.wegIndex !== nah.wegIndex || ziel.rand < .6
        || (strauch ? ziel.strauch : ziel.jungbaum) <= .16 + .26 * streuung) continue;
      if (!frei(x, z) || !frei(px, pz) || !stehtFrei(px, pz, p)) continue;
      const zielbiom = biom(px, pz);
      if (zielbiom === 'wasser' || zielbiom === 'fels' || (biom(x, z) === 'moor') !== (zielbiom === 'moor')) continue;
      const y = hoehe(px, pz);
      if (Math.max(Math.abs(hoehe(px + .6, pz) - y), Math.abs(hoehe(px - .6, pz) - y),
        Math.abs(hoehe(px, pz + .6) - y), Math.abs(hoehe(px, pz - .6) - y)) > .42) continue;
      ziele.set(p, [px, y, pz]);
      merke(p, px, pz);
      break;
    }
  }
  return ziele;
}
