/**
 * BRACHLAND — zeitliche Hochskalierung (D721)
 *
 * Auf dem Zielgerät hat der Bildschirm die Pixeldichte 2: 1440 × 900 sind 2880 × 1800 Bildpunkte. Die Szene wird
 * mit `SKALA` dieser Kantenlänge gezeichnet, jedes Bild um einen Teilbildpunkt versetzt. Der Auflösungspass
 * sammelt die Proben in einem Verlauf mit voller Auflösung. Anders als die TAA aus D268 kennt er den Versatz:
 * Jede Probe zählt an dem Ort, an dem sie wirklich liegt, dadurch entsteht im Verlauf mehr Schärfe als im Einzelbild.
 *
 * `?skala=1` schaltet ab, `?skala=0.5` … `0.9` stellt den Anteil ein.
 */
import { ShaderChunk, type PerspectiveCamera } from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';
import { KANTEN } from './kantenglaettung.js';

export function liesSkala(roh: string | null, vorgabe: number): number {
  const n = roh === null ? NaN : Number(roh);
  return Number.isFinite(n) && n >= 0.4 && n <= 1 ? n : vorgabe;
}

/** Anteil der Kantenlänge, mit dem die Szene gezeichnet wird; 1 = aus. */
export const SKALA = liesSkala(ORTSPARAMETER.get('skala'), 1);
/** `?kanten=taa` (D739) nutzt denselben Verlauf in voller Auflösung zur Kantenglättung. */
export const HOCHSKALIERUNG_AN = SKALA < 1 || KANTEN.taa;

/** Zahl der Teilbildstellungen: acht je Ausgabepixel, damit jedes in einem Umlauf gleich viele Proben sieht. */
export function versatzfolge(skala: number): number {
  return Math.max(8, Math.ceil(8 / (skala * skala)));
}

/** Halton-Folge (Basis 2 und 3), Teilbildpunkt-Versatz in −0,5…0,5. */
function halton(i: number, basis: number): number {
  let f = 1, r = 0;
  while (i > 0) { f /= basis; r += f * (i % basis); i = Math.floor(i / basis); }
  return r - 0.5;
}

/** Versetzt die Projektion um einen Teilbildpunkt. Rückgabe in Pixeln mit y nach oben: Was ohne Versatz
 * am Ort `o` liegt, steht im versetzten Bild bei `o − Rückgabe`. */
export function versetzeKamera(k: PerspectiveCamera, breite: number, hoehe: number, nr: number): [number, number] {
  const x = halton(nr + 1, 2), y = halton(nr + 1, 3);
  k.setViewOffset(breite, hoehe, x, y, breite, hoehe);
  return [x, -y];
}

const messwert = (name: string, von: number, bis: number, vorgabe: number): number => {
  const n = Number(ORTSPARAMETER.get(name) ?? NaN);
  return n >= von && n <= bis ? n : vorgabe;
};

/** Auflösung der Schärfe verkleinerter Texturen: Die Szene rechnet mit weniger Pixeln, soll aber die
 * Mipstufe der Ausgabe lesen. Der Verlauf mittelt das zusätzliche Korn weg. */
export function mipVersatz(skala: number): number {
  return skala < 1 ? Math.log2(skala) : 0;
}

/**
 * Hängt den Versatz an jeden `texture2D`-Zugriff der Flächenprogramme, eigene Materialien eingeschlossen.
 * `textureGrad` (Boden, Fassaden, Impostoren) bekommt stattdessen entsprechend kürzere Ableitungen.
 * `gl_FragColor` ist nur dort als Makro gesetzt (three r187, WebGLProgram), `DEPTH_PACKING` nur in der
 * Schattenkarte; deren Auflösung hängt nicht an der Skala. Texturen ohne Mipstufen ändern sich nicht.
 * Vor dem ersten Material aufrufen. `?mipversatz=0…1` ist der Anteil am vollen Versatz, 0 schaltet zum Vergleich ab.
 */
export function haengeMipVersatzEin(versatz = mipVersatz(SKALA) * messwert('mipversatz', 0, 1, 1)): void {
  if (!versatz) return;
  ShaderChunk.common = `#if defined( gl_FragColor ) && ! defined( DEPTH_PACKING )
#undef texture2D
#define texture2D( karte, ort ) texture( karte, ort, ${versatz.toFixed(3)} )
#define textureGrad( karte, ort, dx, dy ) textureGrad( karte, ort, ( dx ) * ${(2 ** versatz).toFixed(4)}, ( dy ) * ${(2 ** versatz).toFixed(4)} )
#endif
` + ShaderChunk.common;
}

/** `?hoch=alt` stellt zum Vergleich den Stand vor D1066 her: breiter Kern über neun Proben, der dünne Stiele und Halme verwischt. */
const ALT = ORTSPARAMETER.get('hoch') === 'alt';
/** Wie viel stärker das neue Bild in Bewegung zählt. Jedes Umrechnen des Verlaufs zeichnet weich, dünne Stiele verblassen
 * im Schwenk. Mehr neues Bild heisst weniger Umrechnungen, aber auch mehr Flimmern. Messparameter `?neuanteil=1…8`. */
const NEUANTEIL = messwert('neuanteil', 1, 8, ALT ? 1.6 : 3);
/** Gewicht einer Probe genau auf dem Ausgabepixel. Messparameter `?gewicht=0.05…0.5`. */
const GEWICHT = messwert('gewicht', .05, .5, ALT ? .12 : .2);
/** Wie schnell dieses Gewicht mit dem Abstand fällt (Exponent je Ausgabepixel²). Messparameter `?enge=0.5…6`. */
const ENGE = messwert('enge', .5, 6, ALT ? 1.2 : 3);
/** Gewicht einer fernen Probe. 0: Ein Ausgabepixel wartet auf seine eigenen Proben, statt sich mit denen der Nachbarn zu mischen. */
const GRUNDGEWICHT = ALT ? .02 : 0;
/** Dasselbe im Schwenk: Ohne Beimischung laufen getroffene und wartende Bildpunkte auseinander, ein feines Punktraster entsteht. Messparameter `?schwenk=0…0.1`. */
const SCHWENKGEWICHT = messwert('schwenk', 0, .1, ALT ? .02 : .04);

/**
 * `tAktuell`: Einzelbild (klein, linear). `tVerlauf`: voller Verlauf, Alpha trägt die Sichttiefe in Metern.
 * `uVersatz`: Versatz dieses Bilds in kleinen Pixeln (x nach rechts, y nach oben).
 * Die Spielfigur bewegt sich mit der Kamera. Innerhalb ihrer Kapsel folgt der Verlauf deshalb
 * zusätzlich `uFigurBewegung` (jetzige Weltlage → Weltlage im Vorbild), sonst zöge sie eine Spur.
 */
export const HOCH_FRAGMENT = (hdr: string, tiefe: string) => /* glsl */`
  ${hdr}
  #include <common>
  ${tiefe}
  uniform sampler2D tAktuell;
  uniform sampler2D tVerlauf;
  uniform vec2 uKlein;
  uniform vec2 uGross;
  uniform vec2 uVersatz;
  uniform vec2 uTanHalb;
  uniform mat4 uKameraWelt;
  uniform mat4 uVorherVP;
  uniform mat4 uFigurBewegung;
  uniform vec3 uFigur;
  uniform float uErste;
  varying vec2 vUv;

  vec3 stauche(vec3 c) { return c / (1.0 + max(max(c.r, c.g), c.b)); }
  vec3 entstauche(vec3 c) { return c / max(1.0 - max(max(c.r, c.g), c.b), 1e-3); }

  /* Verlauf mit Catmull-Rom in fünf bilinearen Abgriffen. Bilinear allein verwischt bei jeder Bewegung. */
  vec3 liesVerlauf(vec2 uv) {
    vec2 ort = uv * uGross, mitte = floor(ort - 0.5) + 0.5, f = ort - mitte;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 p0 = (mitte - 1.0) / uGross, p3 = (mitte + 2.0) / uGross, p12 = (mitte + w2 / w12) / uGross;
    float gm = w12.x * w12.y, gl = w0.x * w12.y, gr = w3.x * w12.y, gu = w12.x * w0.y, go = w12.x * w3.y;
    vec3 s = texture2D(tVerlauf, p12).rgb * gm
      + texture2D(tVerlauf, vec2(p0.x, p12.y)).rgb * gl + texture2D(tVerlauf, vec2(p3.x, p12.y)).rgb * gr
      + texture2D(tVerlauf, vec2(p12.x, p0.y)).rgb * gu + texture2D(tVerlauf, vec2(p12.x, p3.y)).rgb * go;
    return max(s / (gm + gl + gr + gu + go), vec3(0.0));
  }

  void main() {
    // Ausgabeort im versetzten Einzelbild; die nächste Probe liegt höchstens einen halben kleinen Pixel entfernt.
    vec2 ort = vUv * uKlein - uVersatz;
    ivec2 kern = ivec2(floor(ort)), grenze = ivec2(uKlein) - 1;
    vec2 rest = vec2(kern) + 0.5 - ort;
    vec3 summe = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9), m1 = vec3(0.0), m2 = vec3(0.0);
    float gewicht = 0.0, zahl = 0.0, nah = 1.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      ivec2 p = clamp(kern + ivec2(i, j), ivec2(0), grenze);
      vec3 roh = texelFetch(tAktuell, p, 0).rgb;
      nah = min(nah, texelFetch(tTiefe, p, 0).x);
      if (!hdrEndlich(roh)) continue;
      vec3 c = stauche(roh);
      ${ALT ? 'vec2 d = rest + vec2(float(i), float(j)); float g = exp(-2.4 * dot(d, d)); summe += c * g; gewicht += g;'
    : 'if (i == 0 && j == 0) { summe = c; gewicht = 1.0; }'}
      lo = min(lo, c); hi = max(hi, c); m1 += c; m2 += c * c; zahl += 1.0;
    }
    // Vorderste Tiefe der Nachbarschaft: Kanten wandern mit dem Objekt, nicht mit dem Hintergrund.
    float z = (2.0 * uNah * uFern) / (uFern + uNah - (nah * 2.0 - 1.0) * (uFern - uNah));
    if (zahl < 1.0) { gl_FragColor = vec4(texture2D(tVerlauf, vUv).rgb, z); return; }
    vec3 neu = gewicht > 0.0 ? summe / gewicht : m1 / zahl;

    vec4 welt = uKameraWelt * vec4((vUv * 2.0 - 1.0) * uTanHalb * z, -z, 1.0);
    vec3 ab = welt.xyz - uFigur;
    if (dot(ab.xz, ab.xz) < 1.1 && ab.y > 0.04 && ab.y < 2.4) welt = uFigurBewegung * welt;
    vec4 vor = uVorherVP * welt;
    vec2 vorUv = vor.xy / max(vor.w, 1e-4) * 0.5 + 0.5;
    if (uErste > 0.5 || vor.w <= 0.0 || any(lessThan(vorUv, vec2(0.0))) || any(greaterThan(vorUv, vec2(1.0)))) {
      gl_FragColor = vec4(entstauche(neu), z); return;
    }
    vec3 alt = liesVerlauf(vorUv);
    float altTiefe = texture2D(tVerlauf, vorUv).a;
    if (!hdrEndlich(alt) || !(altTiefe > 0.0 && altTiefe <= 65504.0)) { gl_FragColor = vec4(entstauche(neu), z); return; }
    float bewegung = length((vorUv - vUv) * uGross);
    float still = 1.0 - clamp(bewegung / 4.0, 0.0, 1.0);

    // Im Stand reicht die Spanne der Nachbarn, in Bewegung zählt zusätzlich ihre Streuung.
    m1 /= zahl; m2 /= zahl;
    vec3 streuung = sqrt(max(m2 - m1 * m1, vec3(0.0))) * mix(1.25, 2.5, still);
    vec3 unten = max(lo, m1 - streuung), oben = min(hi, m1 + streuung);
    vec3 verlauf = clamp(stauche(alt), min(unten, neu), max(oben, neu));

    // Nur eine nahe Probe kennt dieses Ausgabepixel. Die übrigen Bilder tragen wenig bei.
    vec2 fern = rest * (uGross / uKlein);
    float treffer = exp(-${ENGE.toFixed(2)} * dot(fern, fern));
    float a = mix(mix(${SCHWENKGEWICHT.toFixed(3)}, ${GRUNDGEWICHT.toFixed(3)}, still), ${GEWICHT.toFixed(3)}, treffer) * mix(${NEUANTEIL.toFixed(2)}, 1.0, still);
    // Frisch aufgedeckter Hintergrund: Die Tiefe des Vorbilds passt nicht zur erwarteten.
    float aufgedeckt = smoothstep(0.05, 0.2, (vor.w - altTiefe) / max(vor.w, 0.001)) * smoothstep(0.25, 1.0, bewegung);
    a = mix(a, 0.6, aufgedeckt);
    gl_FragColor = vec4(entstauche(mix(verlauf, neu, a)), z);
  }
`;

/** Stärke der Nachschärfung nach der Hochskalierung, 0 = aus. Messparameter `?schaerfe=0…1`. */
export const SCHAERFE = (() => {
  const roh = ORTSPARAMETER.get('schaerfe'), n = roh === null ? NaN : Number(roh);
  return !HOCHSKALIERUNG_AN ? 0 : Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0.6;
})();

/**
 * Der Verlauf mittelt viele Proben und wird dadurch weicher als ein Einzelbild. Die Schärfung hebt den Kontrast
 * zu den vier Nachbarn an, je Pixel höchstens so weit, dass kein Kanal 0…1 verlässt: An starken Kanten bleibt sie
 * dadurch klein (Verfahren wie RCAS aus FSR 1, AMD, MIT-Lizenz). Gerechnet wird gestaucht, damit Lichter nicht überwiegen.
 */
const SCHAERFE_GLSL = (staerke: number) => /* glsl */`
  vec3 schaerfStauche(vec3 c) { return c / (1.0 + max(max(c.r, c.g), c.b)); }
  vec3 schaerfe(sampler2D bild, vec2 uv, vec3 mitte) {
    ivec2 p = ivec2(uv * vec2(textureSize(bild, 0))), ende = textureSize(bild, 0) - 1;
    vec3 o = schaerfStauche(texelFetch(bild, min(p + ivec2(0, 1), ende), 0).rgb), u = schaerfStauche(texelFetch(bild, max(p - ivec2(0, 1), ivec2(0)), 0).rgb);
    vec3 r = schaerfStauche(texelFetch(bild, min(p + ivec2(1, 0), ende), 0).rgb), l = schaerfStauche(texelFetch(bild, max(p - ivec2(1, 0), ivec2(0)), 0).rgb);
    vec3 e = schaerfStauche(mitte), tief = min(min(o, u), min(l, r)), hoch = max(max(o, u), max(l, r));
    vec3 unten = min(tief, e) / max(4.0 * hoch, vec3(1e-4)), oben = (1.0 - max(hoch, e)) / min(4.0 * tief - 4.0, vec3(-1e-4));
    vec3 grenze = max(-unten, oben);
    float k = max(-0.1875, min(max(max(grenze.r, grenze.g), grenze.b), 0.0)) * ${staerke.toFixed(3)};
    vec3 c = clamp((k * (o + u + l + r) + e) / (4.0 * k + 1.0), vec3(0.0), vec3(0.999));
    return c / (1.0 - max(max(c.r, c.g), c.b));
  }
`;

/** Letzter Pass der Hochskalierung: Verlauf nachgeschärft auf den Bildschirm, mit Tone Mapping und Ausgabefarbraum. */
export const HOCH_AUSGABE = (staerke: number, ausgabeton: string) => /* glsl */`
  #include <common>
  uniform sampler2D tQuelle;
  varying vec2 vUv;
  ${staerke > 0 ? SCHAERFE_GLSL(staerke) : ''}
  void main() {
    vec3 mitte = texture2D(tQuelle, vUv).rgb;
    gl_FragColor = vec4(${staerke > 0 ? 'schaerfe(tQuelle, vUv, mitte)' : 'mitte'}, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    ${ausgabeton}
  }
`;
