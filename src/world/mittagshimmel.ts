/** D1561–D1563. Nur D758, keine eigene Uhr und keine zweite Sonnenrichtung. */
import { PHYSIK } from '../engine/physik.js';
import {
  baueLuftsaeule, hexLinear, leuchtdichte, linearHex, phaseMie, phaseRayleigh, sonnenHoehe, type Rgb,
} from './atmosphaere.js';
import { stundenBisTagesrand } from './sonnenlauf.js';
import { KLARLUFT, type Stimmung } from './stimmung.js';

// Numerische Auflösung, quadratisch zum Horizont hin verdichtet. Je Stützstelle
// drei RGB-Vektoren für Rayleigh, Mie und Mehrfachstreuung (keine Textur).
export const HOEHENINTERVALLE = 12;
let saeule: ReturnType<typeof baueLuftsaeule> | undefined;

export function mittagsanteil(zeit: number): number {
  const { randStunden, blendeStunden } = PHYSIK.mittagshimmel;
  const abstand = stundenBisTagesrand(zeit) - randStunden;
  if (abstand < 1e-12) return 0; // Rundung am exakten Rand in Stunden
  const t = Math.min(1, abstand / blendeStunden);
  return t * t * (3 - 2 * t);
}

/** Linearer RGB-Wert einer Wolkenlücke. h = Sinus der Blickhöhe, c = Kosinus
 * des Winkels zur Sonne (auch negativ). Dieselbe Interpolation nutzt die Kuppel. */
export function streulicht(profil: Float32Array, h: number, c: number): Rgb {
  const x = Math.sqrt(h) * HOEHENINTERVALLE, i = Math.min(Math.floor(x), HOEHENINTERVALLE - 1);
  const a = i * 9, f = x - i;
  const wert = (k: number) => profil[a + k] * (1 - f) + profil[a + 9 + k] * f;
  const r = phaseRayleigh(c), m = phaseMie(c, KLARLUFT.g);
  const kanal = (k: number) => r * wert(k) + m * wert(k + 3) + wert(k + 6);
  return [kanal(0), kanal(1), kanal(2)];
}

/** E_diffus = ∫ L · sin(Höhe) dΩ, dΩ = dAzimut · d(sin Höhe).
 * Mittelpunktsregel in 24 Höhenbändern und 32 Azimuten je Halbkreis.
 * Zusätzlich das Horizontmittel als Farbton für den richtungsunabhängigen Dunst. */
function integriere(profil: Float32Array, hoehe: number) {
  const diffus: Rgb = [0, 0, 0], horizont: Rgb = [0, 0, 0];
  const sin = Math.sin(hoehe), cos = Math.cos(hoehe);
  const n = 24, m = 32;
  for (let j = 0; j < m; j++) {
    const quer = cos * Math.cos(Math.PI * (j + .5) / m);
    const rand = streulicht(profil, 0, quer);
    for (let k = 0; k < 3; k++) horizont[k] += rand[k] / m;
    for (let i = 0; i < n; i++) {
      const h = (i + .5) / n;
      const l = streulicht(profil, h, h * sin + Math.sqrt(1 - h * h) * quer);
      for (let k = 0; k < 3; k++) diffus[k] += l[k] * h * (2 * Math.PI / (n * m));
    }
  }
  return { diffus, horizont };
}

const mal = (c: Rgb, f: number) => c.map(x => x * f) as Rgb;
const mische = (a: Rgb, b: Rgb, f: number) => a.map((x, i) => x + (b[i] - x) * f) as Rgb;

/** Stärke so wählen, dass das Runden auf die sRGB-Palette die Leuchtdichte erhält. */
function licht(c: Rgb, staerke: number) {
  const farbe = linearHex(mal(c, 1 / Math.max(staerke, ...c)));
  return { farbe, staerke: leuchtdichte(c) / leuchtdichte(hexLinear(farbe)) };
}

/** Nach dem Tallicht anwenden. Die Skala der Szene ist frei, das Verhältnis
 * zwischen direkter Normalbestrahlung und diffusem Licht folgt der Rechnung. */
export function mitMittagshimmel(s: Stimmung, zeit: number): Stimmung {
  const anteil = mittagsanteil(zeit);
  if (!anteil) return s;
  const hoehe = sonnenHoehe(s.sonnenstand);
  const { profil, direkt } = (saeule ??= baueLuftsaeule(KLARLUFT))(hoehe, HOEHENINTERVALLE);
  const { diffus, horizont } = integriere(profil, hoehe);
  const altDirekt = mal(hexLinear(s.sonne), s.sonneStaerke);
  const altDiffus = mal(hexLinear(s.umgebung), s.umgebungStaerke);
  // D204 bleibt das Tiefenwerkzeug. Statt kilometerweiter realer Sicht gilt
  // die vorhandene Nebelkurve. Den Farbton an den Horizont koppeln, dabei
  // keinen Kanal des bisherigen Luftlichts absenken.
  const luft = (hex: string) => {
    const alt = hexLinear(hex);
    const faktor = Math.max(...alt.map((x, i) => x / horizont[i]));
    return mal(horizont, faktor);
  };
  const nebel = luft(s.nebel);
  // Setzung für die Tiefenstaffelung: Die Szene im selben Verhältnis wie
  // den Dunst aufhellen. Sonst nähert sich die Leuchtdichte des Nebels der
  // besonnter Flächen und nimmt ihnen zwischen 50 und 200 m die Staffelung.
  const aufhellung = leuchtdichte(nebel) / leuchtdichte(hexLinear(s.nebel));
  // D1532: Auch im Wald darf das Fülllicht nicht einbrechen. Nur EIN Faktor
  // für die gesamte Rechnung, der beide bisherigen Helligkeiten mindestens hält.
  const mass = aufhellung * Math.max(leuchtdichte(altDirekt) / leuchtdichte(direkt), leuchtdichte(altDiffus) / leuchtdichte(diffus));
  for (let i = 0; i < profil.length; i++) profil[i] *= mass;
  const sonne = licht(mische(altDirekt, mal(direkt, mass), anteil), s.sonneStaerke);
  const oben = licht(mische(altDiffus, mal(diffus, mass), anteil), s.umgebungStaerke);
  return {
    ...s, mittagslicht: { anteil, profil },
    sonne: sonne.farbe, sonneStaerke: sonne.staerke,
    umgebung: oben.farbe, umgebungStaerke: oben.staerke,
    // Die Bodenhälfte teilt sich die Stärke mit der oberen Hemisphäre.
    hemiBoden: s.hemiBoden && linearHex(mal(hexLinear(s.hemiBoden), s.umgebungStaerke / oben.staerke)),
    himmel: linearHex(mische(hexLinear(s.himmel), mal(diffus, mass / Math.PI), anteil)),
    zenit: linearHex(mische(hexLinear(s.zenit), streulicht(profil, 1, Math.sin(hoehe)), anteil)),
    horizont: linearHex(mische(hexLinear(s.horizont), luft(s.horizont), anteil)),
    nebel: linearHex(mische(hexLinear(s.nebel), nebel, anteil)),
  };
}
