/** D1535–D1542. Darstellungssetzungen in m und linearer Reflexion. */
import type { Material } from 'three';
import erloesen from '../../content/erloesen.json';
import { Liegegras, LIEGEPLATZ, LIEGEGRAS_AN } from '../spiel/liegende.js';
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
  // 30 m Übergabe. Fern 6 m zusätzliche Reichweite, die
  // Halme behalten länger ihre Höhe (am Talweg bis gut 79 m).
  const ende = Number((.7 * halb).toFixed(1)) + .57 * halb + 6;
  const aus: Graszone = fern ? [ende - 30, 30, 4] : [13.5, 30, 1.5];
  const nachziehen = fern ? 8 : 4;
  const abstand = fern ? 1.08 : .38;
  return { ein, aus, nachziehen, reserve: nachziehen + (fern ? 4 : 2), abstand,
    faktor: fern ? (abstand / .81) ** 2 : 1, spitze: fern ? 18 : aus[1] };
}

/** Rasterdeckung vor gegenseitiger Verdeckung. Nur die Hülle aus
 * unaufgelösten Halmen läuft aus, keine Pflanze ändert ihren Wuchs. */
export function grasprofil(ring: ReturnType<typeof grasring>, meter: number, los: number) {
  const rest = ([ab, laenge, streuung]: Graszone) => ab + los * streuung + laenge - meter;
  const ein = ring.ein ? meter - (ring.ein[0] + los * ring.ein[2]) : Infinity;
  const aus = rest(ring.aus);
  const hoehe = weich(ein / 6) * weich(aus / ring.spitze);
  const anteil = weich(aus / ring.aus[1]);
  // Im Mittelring laufen beide Achsen zusammen aus. So bleiben die
  // Rispen über der Decke und keine nadeldünnen, hohen Streifen übrig.
  const breite = ring.ein ? ring.faktor * weich(ein / ring.ein[1]) * anteil : anteil;
  return { hoehe, breite, deckung: hoehe * breite / ring.abstand ** 2 };
}

export function grasprofilGlsl(ring: ReturnType<typeof grasring>): string {
  const beginn = ([ab, , streuung]: Graszone) => `(${ab.toFixed(4)} + los * ${streuung.toFixed(4)})`;
  const aus = ring.aus[1].toFixed(4);
  return `float los = fract(h1 * 13.17 + h2 * 7.31);
  float rest = ${beginn(ring.aus)} + ${aus} - abst;
  ${ring.ein ? `float einlauf = abst - ${beginn(ring.ein)};` : ''}
  float rand = ${ring.ein ? 'smoothstep(0., 6., einlauf) * ' : ''}smoothstep(0., ${ring.spitze.toFixed(4)}, rest);
  float kartenbreite = ${ring.ein ? `${ring.faktor.toFixed(8)} * smoothstep(0., ${ring.ein[1].toFixed(4)}, einlauf) * smoothstep(0., ${aus}, rest)` : 'rand'};`;
}

/** Eine nasse Mitte im 3-m-Fernraster sperrte auch das trockene Ufer.
 * 5 × 5 Proben im Abstand von 60 cm, ohne die sicher nasse Mitte.
 * Die 24 übrigen Bits sind samt Kennung in Float32 exakt (−2 bis −2²⁴).
 * Nur gemischte Wasserzellen benötigen die Maske. */
export function ufermaske(x: number, z: number, frei: (x: number, z: number) => boolean): number {
  let bits = 0;
  for (let i = 0; i < 25; i++) {
    if (i === 12) continue;
    if (frei(x + (i % 5 - 2) * .6, z + (Math.floor(i / 5) - 2) * .6))
      bits |= 1 << (i < 12 ? i : i - 1);
  }
  return bits ? -1 - bits : -.85;
}

export const UFER_GLSL = /* glsl */ `
  // Wie im 1-m-Feld: Nachbarn am Wasser tragen kurze Triebe (.7).
  // Im nassen Texel entscheidet zusätzlich die Teilzelle der Wurzel.
  if (ufer && min(min(a.w,b.w), min(c.w,d.w)) < -1.) {
    float maske = f.y < .5 ? (f.x < .5 ? a.w : b.w) : (f.x < .5 ? c.w : d.w);
    if (maske < -1.) {
      ivec2 teil = ivec2(fract(f + .5) * 5.);
      int k = teil.y * 5 + teil.x;
      int bitNr = k < 12 ? k : k - 1;
      if (k == 12 || ((int(-maske - 1.) >> bitNr) & 1) == 0) return vec4(0.);
    }
    if (a.w < -1.) a.w = .7;
    if (b.w < -1.) b.w = .7;
    if (c.w < -1.) c.w = .7;
    if (d.w < -1.) d.w = .7;
  }`;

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

// Acht horizontale Schichten, 15° Blick zur Wiese, D1461 bei 12 m.
// Verhältnis erstes sichtbares Blatt zu allen Atlastexeln über der
// Alphagrenze, gerundet über sieben Mips (Rechnung in grasfluss.test.mjs).
// Der dunkle Wurzelton tritt im Blau etwas stärker zurück. Die Tonkarte
// bleibt das Integral aller Blätter, erst die Ansicht gewichtet nach Sicht.
export const BLATTSICHT = [1.24, 1.24, 1.28] as const;
export const BLATTSICHT_GLSL = /* glsl */ `
vec3 sichtbaresBlatt(vec3 mittel) {
  // D1461-Grünland im gemittelten Farbraum, r/g trocken bis .875,
  // Siedlung ab .92 (BIOM_FARBE und halmmittel).
  float wiese = 1. - smoothstep(.875, .92, mittel.r / max(.001, mittel.g));
  return mittel * mix(vec3(1.), vec3(${BLATTSICHT.join(',')}), wiese);
}
`;

// Mittlere begrenzte Helligkeitsabweichung des Atlas (gerundet).
// Ohne Abzug hellen die Adern das bereits gemittelte Blatt erneut auf.
export const ADERMITTEL = .22;
export const WUCHSZONE = [42, 28] as const, FLECK = [8, 5] as const;
/** Ortsfeste, entlang der Falllinie geglättete Zeichnung. Das Abtasten
 * beider Nachbarn verschiebt bei wechselnder Neigung keinen Musterursprung.
 * Zwei Proben im Abstand von je 1,5 m verbreitern den 5-m-Fleck auf 8 m.
 * Die kurzen Flecken haben im Übergang halben Kontrast (D1540). */
export const WIESENBILD_GLSL = /* glsl */ `
${BLATTSICHT_GLSL}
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
  return 1. + kontrast * (.14 * zug + .02 * quer * filterung * insel) + .035 * welle;
}`;

/** D1848. Alle Wiesenschichten lesen dieselben Weltmeter. Keine Änderung
 * der Instanzdaten, auch wenn die Spielfigur die acht nächsten Plätze wechselt. */
export const LIEGEGRAS = new Liegegras();
const [innenM, aussenM] = erloesen.liegegras.randM;
const [untenM, obenM] = erloesen.liegegras.auflageM;
const liegeUniforms = { uLiegezahl: LIEGEGRAS.zahl, uLiegeort: LIEGEGRAS.ort,
  uLiegemass: LIEGEGRAS.mass, uLiegehang: LIEGEGRAS.hang };
const liegeKopf = /* glsl */`
uniform int uLiegezahl;
uniform vec4 uLiegeort[${LIEGEPLATZ}];
uniform vec4 uLiegemass[${LIEGEPLATZ}];
`;

/** Verdeckung des Himmels im vorhandenen Bodenpass. Stärkste Stelle wie
 * der Sockelkontakt in bodenmaterial.ts, weich über eine Randbreite. */
export function mitLiegeschatten(m: Material) {
  if (!LIEGEGRAS_AN) return;
  const vorher = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + '-liegeschatten';
  m.onBeforeCompile = (sh, renderer) => {
    vorher.call(m, sh, renderer);
    Object.assign(sh.uniforms, liegeUniforms);
    sh.fragmentShader = liegeKopf + sh.fragmentShader.replace('#include <aomap_fragment>', /* glsl */`
      #include <aomap_fragment>
      if (uLiegezahl > 0) {
        float kontaktL = 0.;
        for (int i = 0; i < uLiegezahl; ++i) {
          vec4 o = uLiegeort[i], m = uLiegemass[i];
          vec2 d = vWeltPos.xz - o.xy;
          if (max(abs(d.x),abs(d.y)) > m.x + m.y + ${innenM}) continue;
          vec2 q = d * mat2(o.zw, vec2(o.w,-o.z));
          float rand = length(q / m.xy) - 1.;
          kontaktL = max(kontaktL, m.w * (1. - smoothstep(-${innenM}, ${innenM}, rand * min(m.x,m.y))));
        }
        reflectedLight.indirectDiffuse *= 1. - .16 * kontaktL;
      }`);
  };
}

const liegeGlsl = liegeKopf + /* glsl */`
uniform vec2 uLiegehang[${LIEGEPLATZ}];

// Abstand zur orientierten Körperhülle. Die Wurzel bestimmt die Seite
// für die ganze Pflanze, auch wenn der Wind die Spitze darüber weht.
vec3 legeHalm(vec2 wurzel, vec3 trieb, float saat, float einsatz, vec2 flanke) {
  float druck = 0.;
  vec2 weg = vec2(0.), hang = vec2(0.);
  for (int i = 0; i < uLiegezahl; ++i) {
    vec4 ort = uLiegeort[i];
    vec3 mass = uLiegemass[i].xyz;
    vec2 d = wurzel - ort.xy;
    if (max(abs(d.x), abs(d.y)) > mass.x + mass.y + ${aussenM} + max(abs(trieb.x), abs(trieb.z))) continue;
    mat2 achsen = mat2(ort.zw, vec2(ort.w, -ort.z));
    vec2 lokal = d * achsen;
    vec2 rand = abs(lokal) - mass.xy;
    float luft = length(max(rand, vec2(0.)));
    // Auch eine von außen hereingewehte Spitze darf das Fell nicht durchstoßen.
    vec2 spitze = abs(lokal + trieb.xz * achsen) - mass.xy;
    float abstand = min(luft, length(max(spitze, vec2(0.))));
    float last = mass.z * (1. - smoothstep(0., mix(${innenM}, ${aussenM}, saat), abstand));
    if (last <= druck) continue;
    druck = last;
    hang = uLiegehang[i];
    vec2 seite = mix(vec2(-1.), vec2(1.), step(vec2(0.), lokal));
    vec2 aussen = luft > 0. ? max(rand, vec2(0.)) / luft
      : (rand.x > rand.y ? vec2(1.,0.) : vec2(0.,1.));
    weg = achsen * (seite * aussen);
  }
  if (druck <= 0.) return trieb;
  // Die Breite der gekreuzten Horstkarten ist keine Halmlänge. Beide
  // Flanken desselben Blattes knicken um denselben Winkel.
  vec2 mitte = trieb.xz - flanke;
  float hoch = trieb.y + einsatz - dot(hang, flanke);
  if (hoch <= 0.) return trieb;
  float vor = dot(mitte, weg);
  float radius = length(vec2(vor, hoch));
  float steigung = dot(hang, weg);
  // Der Hub darf am Fuß nie länger als das Halmstück sein.
  float polster = mix(${untenM}, ${obenM}, saat) * min(1., hoch / ${obenM + untenM});
  float hub = polster + dot(hang, mitte - weg * vor);
  // Kreis um den Fuß mit der um den Polsterhub versetzten Hanggeraden
  // schneiden. So bleibt die Länge auch bergauf erhalten.
  float winkel = atan(vor, hoch);
  float ziel = atan(1., steigung) - asin(clamp(hub / (radius * sqrt(1. + steigung * steigung)), -1., 1.));
  float knick = druck * (ziel - winkel);
  float c = cos(knick), s = sin(knick);
  trieb.xz += weg * (hoch * s + vor * (c - 1.));
  trieb.y += hoch * (c - 1.) - vor * s;
  return trieb;
}
`;

/** Erst nach Wind und Regen biegen. Bei null Stellen bleibt selbst die
 * Umrechnung in Weltmeter aus. Die Saat der Instanzen steckt im Fußpunkt. */
export function mitLiegegras<T extends Material>(m: T, art: 'teppich' | 'rasen' | 'staude' = 'staude', einsatz = 0): T {
  if (!LIEGEGRAS_AN) return m;
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => schluessel() + '-liegegras-' + art;
  m.onBeforeCompile = (sh, renderer) => {
    vorher.call(m, sh, renderer);
    Object.assign(sh.uniforms, liegeUniforms);
    const knick = art === 'teppich' ? `
      vec3 wurzelL = vec3(ort.x,boden.r,ort.y);
      vec3 triebL = transformed - wurzelL;
      transformed += legeHalm(ort, triebL, h4, ${einsatz.toFixed(3)}, ach * position.x * breite) - triebL;` : art === 'rasen' ? `
      vec3 triebL = transformed - fuss.xyz;
      transformed += legeHalm(wurzel.xz, triebL, fract(dot(wurzel.xz, vec2(127.1,311.7))), ${einsatz.toFixed(3)}, vec2(0.)) - triebL;` : `
      #ifdef USE_INSTANCING
        mat4 weltL = modelMatrix * instanceMatrix;
        mat3 basisL = mat3(weltL);
        vec2 ortL = weltL[3].xz;
        vec3 triebL = basisL * transformed;
        vec3 deltaL = legeHalm(ortL, triebL, fract(dot(ortL, vec2(127.1,311.7))), ${einsatz.toFixed(3)}, vec2(0.)) - triebL;
        if (any(notEqual(deltaL,vec3(0.)))) transformed += inverse(basisL) * deltaL;
      #endif`;
    sh.vertexShader = liegeGlsl + sh.vertexShader.replace('#include <project_vertex>', `
    if (uLiegezahl > 0) {${knick}
    }
    #include <project_vertex>`);
  };
  return m;
}
