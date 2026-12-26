/** D1535–D1542. Darstellungssetzungen in m und linearer Reflexion. */
import { WIESE_UNVERAENDERT } from './bergwiese.js';

export type Graszone = readonly [number, number, number];
export const zonenende = ([ab, laenge, streuung]: Graszone) => ab + laenge + streuung;
const weich = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** Der niedrige Bestand bleibt ganz bei D1461. Nur Mittel- und Fernring
 * wechseln sich ab. Die größere Zelle kostet pro m² entsprechend weniger
 * Karten. Ihre Breite gleicht das Verhältnis der Zellflächen aus. */
export function grasring(halb: number, innen: number) {
  const fern = innen > 0;
  const ein: Graszone | null = fern ? [WIESE_UNVERAENDERT, 15.9, 1.5] : null;
  const aus: Graszone = fern ? [Number((.7 * halb).toFixed(1)), .57 * halb, 4] : [13.5, 15.9, 1.5];
  const nachziehen = fern ? 8 : 4;
  const abstand = fern ? 1.08 : .38;
  return { ein, aus, nachziehen, reserve: nachziehen + (fern ? 4 : 2), abstand,
    faktor: fern ? (abstand / .81) ** 2 : 1, spitze: fern ? aus[1] / 2 : 6 };
}

/** Rasterdeckung vor gegenseitiger Verdeckung. Nur die Hülle aus
 * unaufgelösten Halmen läuft aus, keine Pflanze ändert ihren Wuchs. */
export function grasprofil(ring: ReturnType<typeof grasring>, meter: number, los: number) {
  const rest = ([ab, laenge, streuung]: Graszone) => ab + los * streuung + laenge - meter;
  const ein = ring.ein ? meter - (ring.ein[0] + los * ring.ein[2]) : Infinity;
  const aus = rest(ring.aus);
  const hoehe = weich(ein / 6) * weich(aus / ring.spitze);
  const breite = ring.faktor * weich(ein / (ring.ein?.[1] ?? 1)) * weich(aus / ring.aus[1]);
  return { hoehe, breite, deckung: hoehe * breite / ring.abstand ** 2 };
}

export function grasprofilGlsl(ring: ReturnType<typeof grasring>): string {
  const beginn = ([ab, , streuung]: Graszone) => `(${ab.toFixed(4)} + los * ${streuung.toFixed(4)})`;
  const aus = ring.aus[1].toFixed(4);
  return `float los = fract(h1 * 13.17 + h2 * 7.31);
  float rest = ${beginn(ring.aus)} + ${aus} - abst;
  ${ring.ein ? `float einlauf = abst - ${beginn(ring.ein)};` : ''}
  float rand = ${ring.ein ? 'smoothstep(0., 6., einlauf) * ' : ''}smoothstep(0., ${ring.spitze.toFixed(4)}, rest);
  float kartenbreite = ${ring.ein ? `${ring.faktor.toFixed(8)} * smoothstep(0., ${ring.ein[1].toFixed(4)}, einlauf) * ` : ''}smoothstep(0., ${aus}, rest);`;
}

export const grasflaeche = (biom: string) => biom === 'wiese' || biom === 'siedlung';
// D1461. Dieselben Anteile für Feldtexel und Geländeecken.
export const grundduerre = (wuchs: number, hof: number, nass: number) =>
  Math.max(hof, weich((1 - wuchs - .32) / (.82 - .32))) * (1 - .85 * nass);
export const talduerre = (trocken: number, sonnhang: number, nass: number) =>
  Math.max(0, Math.min(1, (.62 * trocken + .44 * sonnhang) * (1 - nass)));
export const reliefduerre = (trocken: number, senke: number, ruecken: number, nass: number) =>
  trocken * (1 - .86 * senke) + (1 - trocken) * .28 * ruecken * (1 - nass);
export const NAHANTEIL = weich((8 - 2) / (15 - 2)); // D1461, vQ bei 8 m
// Die Wiese übernimmt den letzten unveränderten Halm. Am Hof bleibt der
// 8-m-Bezug erhalten. Erkennung wie D1461 in bodenmaterial.ts.
export const MITTELANTEIL = weich((WIESE_UNVERAENDERT - 2) / 13);
export const WURZELANTEIL = 1 - weich((WIESE_UNVERAENDERT - 8) / 6);
const gruenland = (r: number, g: number) => 1 - weich((r / Math.max(.001, g) - .80) / .12);
export const BLATTHANG = .64;
// D1461, RISPE aus bergwiesenbau.ts (#c2ab76 in linearem RGB).
export const RISPE_GLSL = 'vec3(.53948, .40724, .18116)';
export const BLATT_GLSL = /* glsl */ `
vec2 blattHang(vec2 hang) {
  return clamp(hang, vec2(-.8), vec2(.8)) * ${BLATTHANG};
}
`;
// Integrale der vier großen Horste aus wiesengras.webp (Mittel Mip 3 und 5, Alpha ≥ .30).
// Deckung, RGB mal Fußdunkel, Streulicht, Gewicht am Fuß, zusätzliches
// RGB der hellen oberen Blattteile. D1461 interpoliert von .90 am Fuß
// auf 1.10 ab der Mitte. Am Hof bleibt die 8-m-Näherung aus Runde 3.
const HORSTE = [
  [.229735, .11977, .13505, .045205, .84490, .56441, .006851, .007695, .002583],
  [.26746, .13454, .147335, .054585, .977985, .38119, .010055, .011003, .004148],
  [.135495, .10489, .120215, .03890, .71233, .682755, .004298, .004701, .001492],
  [.162355, .13411, .11945, .05040, .778805, .623525, .006508, .005902, .002490],
];
// Freier Anteil im geschlossenen Horst, aus D1461 und dem Gewicht am Fuß.
export const BLATTFREI = 1 - .10 * HORSTE[0][5];
// Mittel grasnarbe-farbe.webp (linear), vor narbenWurzelton.
export const NARBENMITTEL = [.08219, .04987, .00894] as const;
const WURZEL = [1.09, 1.23, 1.16], GRUEN = [.1075, .1785, .041], DUERR = [.134, .155, .044];
const FRISCH = [1.02, 1.10, 1.01], TROCKEN = [1.20, 1.12, .91];
const NAH = [1.08, 1.04, .92], WEIT = [1.30, 1.27, 1.02];

/** D1539. Erwartungswert von D1461 bei mittlerer Böe und mittlerem
 * Helligkeitslos h5=.5. Das Biom kommt über die ursprüngliche Bodenfarbe,
 * die Siedlung zusätzlich über die Dürre am Haus. Schreibt direkt in
 * die Tonkarte oder das Gelände. Die vierte Komponente bleibt unberührt. */
export function halmmittel(ziel: Float32Array, k: number, boden: { r: number; g: number; b: number },
  zustand: number, dichte: number, steigung: number, tal: boolean, wiese = gruenland(boden.r, boden.g)): void {
  const nass = Math.max(0, -zustand), trocken = Math.max(0, zustand);
  const feucht = .86 * nass, bluete = Math.min(1 - feucht, .09 * Math.min(1, 3 * steigung + .28));
  const stroh = Math.min(1 - feucht - bluete, tal ? .01 + .30 * trocken : .06 + .84 * trocken);
  const a = (1 - feucht - bluete - stroh) * HORSTE[0][0], b = feucht * HORSTE[1][0];
  const c = bluete * HORSTE[2][0], d = stroh * HORSTE[3][0];
  const mittel = (i: number) => (a * HORSTE[0][i] + b * HORSTE[1][i] + c * HORSTE[2][i] + d * HORSTE[3][i]) / (a + b + c + d);
  const fuss = mittel(5), licht = mittel(4);
  const luecke = 1 - weich((dichte - .18) / .70);
  const q = NAHANTEIL + (MITTELANTEIL - NAHANTEIL) * wiese;
  const auflage = 1 + (WURZELANTEIL - 1) * wiese;
  const streu = .62 * q + (1 - .62 * q) * (.10 + .45 * luecke) * fuss;
  for (let i = 0; i < 3; i++) {
    const grund = i === 0 ? boden.r : i === 1 ? boden.g : boden.b;
    const gruen = GRUEN[i] + (DUERR[i] - GRUEN[i]) * trocken * .36;
    const blatt = (mittel(i + 1) + wiese * mittel(i + 6)) * 1.01 * (FRISCH[i] + (TROCKEN[i] - FRISCH[i]) * trocken);
    const unten = .69 * grund + .31 * gruen;
    const kontakt = .76 * auflage * (1 - nass) * fuss * (NARBENMITTEL[i] * WURZEL[i] - .66 * unten);
    ziel[k + i] = (blatt * (1 - streu) + (unten * licht + kontakt) * streu)
      * (NAH[i] + (WEIT[i] - NAH[i]) * q);
  }
}

// Mittlere begrenzte Helligkeitsabweichung des Atlas (gerundet).
// Ohne Abzug hellen die Adern das bereits gemittelte Blatt erneut auf.
export const ADERMITTEL = .22;
export const WUCHSZONE = [42, 28] as const, FLECK = [8, 5] as const;
/** Ortsfeste, entlang der Falllinie geglättete Zeichnung. Das Abtasten
 * beider Nachbarn verschiebt bei wechselnder Neigung keinen Musterursprung.
 * Zwei Proben im Abstand von je 1,5 m verbreitern den 5-m-Fleck auf 8 m.
 * Die kurzen Flecken haben im Übergang halben Kontrast (D1540). */
export const WIESENBILD_GLSL = /* glsl */ `
float wiesenFilter(float fuss) {
  return 1. - smoothstep(.25, .5, fuss);
}
float wiesenBild(vec2 ort, vec2 hang, vec2 fuss, float weit, float welle) {
  vec2 zone = vec2(${WUCHSZONE.join(',')});
  vec2 z = fuss / zone;
  float zug = (bodenRauschen(ort / zone) - .5) * wiesenFilter(max(z.x,z.y));
  float filterung = wiesenFilter(max(fuss.x, fuss.y) / ${FLECK[1]}.);
  float quer = 0.;
  if (filterung > 0.) {
    vec2 p = ort / ${FLECK[1]}.;
    vec2 r = hang / max(.08, length(hang)) * ${(FLECK[0] - FLECK[1]) / (2 * FLECK[1])};
    quer = .5 * bodenRauschen(p) + .25 * (bodenRauschen(p-r) + bodenRauschen(p+r)) - .5;
  }
  float kontrast = mix(.5, 1., smoothstep(40., 90., weit));
  // Kurze Flecken nur in Teilen der großen Wuchszüge.
  float insel = 1. - smoothstep(-.25, .25, zug);
  return 1. + kontrast * (.28 * zug + .08 * quer * filterung * insel) + .055 * welle;
}`;
