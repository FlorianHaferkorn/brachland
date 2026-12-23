import type { HoehenFeld } from './lod.js';

const glatt = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const gebaut = (biom: ReturnType<HoehenFeld['biom']>) =>
  biom === 'siedlung' || biom === 'industrie' || biom === 'acker';

function zeichnung(x: number, z: number): number {
  const a = .43 * x + .31 * z, b = -.29 * x + .51 * z;
  return .62 * Math.sin(a + .8 * Math.sin(b)) + .38 * Math.sin(b * 1.7 + .6 * Math.sin(a * 1.2));
}

/** Fels, Hangschutt, Moos und Ufersaum. Alle Abstände in Weltmetern. */
export function boeschungsmaske(feld: Pick<HoehenFeld, 'hoehe' | 'nass' | 'biom' | 'wasserTiefe'>,
  x: number, z: number, y = feld.hoehe(x, z)): [number, number, number, number] {
  const biom = feld.biom(x, z);
  const wasser = feld.wasserTiefe(x, z);
  if (gebaut(biom) || wasser > .14) return [0, 0, 0, 0];
  const a = feld.hoehe(x - 2, z), b = feld.hoehe(x + 2, z);
  const c = feld.hoehe(x, z - 2), d = feld.hoehe(x, z + 2);
  const gefaelle = Math.hypot(b - a, d - c) / 4;
  const senke = Math.max(0, (a + b + c + d) * .25 - y);
  const nass = feld.nass(x, z), muster = zeichnung(x, z);
  // Von der natürlichen Seite aus weich an grobe Biomgrenzen heranlaufen.
  // Die gebaute Seite bleibt vollständig für Wege und Grundstücke reserviert.
  const rand = 1 - .19 * (
    Number(gebaut(feld.biom(x - 2, z))) + Number(gebaut(feld.biom(x + 2, z))) +
    Number(gebaut(feld.biom(x, z - 2))) + Number(gebaut(feld.biom(x, z + 2))));

  const fels = glatt(.47, 1.23, gefaelle + muster * .14) * (1 - glatt(.14, .68, nass) * .35);
  const schutt = glatt(.18, .55, gefaelle + senke * 1.6 + muster * .13) * (1 - fels) * (1 - glatt(.55, .93, nass));
  const moos = glatt(.18, .66, nass * .85 + senke * 1.45 + muster * .075) * (1 - .72 * fels);
  const ufer = glatt(.28, .83, nass) * (1 - glatt(.26, .70, gefaelle)) * (1 - glatt(.02, .14, wasser));
  return [fels * rand, schutt * rand, moos * rand, ufer * rand];
}
