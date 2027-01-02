import { ORTSPARAMETER } from '../spiel/zielort.js';
import { FLAMMENLICHT, FLAMMENLICHT_GLSL, GERAETE_AN } from '../kampf/flammenlicht.js';
import { PROGRAMMVORLAUF_AN, WEHR_PROGRAMMVORLAUF_AN, gelaendeGeladen, ladezeit, meldeFertig } from './ladezeit.js';
/**
 * BRACHLAND — Nachbearbeitung: Kontur (dunkle Linie an jeder Tiefenkante) und AO (Stufe 2)
 *
 * **Kontur.** Der eine Baustein, den kein Asset mitbringt und der den handgemalten
 * Eindruck der Stilreferenz traegt (G-126, Phase 1): Jedes Objekt bekommt an
 * seiner Silhouette eine dunkle Linie, gleich breit, egal woher es kommt —
 * Fels, Haus, Grasbueschel, Kreatur. Das ist der staerkste Vereinheitlicher
 * ueber Quellen hinweg, weil er *nach* allen Materialien kommt.
 *
 * **AO (ADR-0006, Stufe 2, D155).** Der Vergleich Spielbild gegen Blender-Render an derselben
 * Kamera (D154) ergab: Himmel, Licht und Dunst decken sich, aber der Hof ist im Spiel 6× heller,
 * weil die Engine keine Verdeckung kennt — im Render nimmt die Mauer dem Hof den Himmel. Deshalb
 * ein Verdeckungspass aus der Tiefe: Sichtraumposition aus Tiefe und Sichtfeld rekonstruiert,
 * Normale aus den Ableitungen, 12 Proben in der Halbkugel (Radius 8 m, je Pixel gedreht),
 * Abstandspruefung gegen Halos, danach ein 4-Punkte-Weichzeichner im Kompositpass. Das ist
 * Nahfeld-Verdeckung (Fugen, Mauerfuss, Blockschatten); die grosse Himmelsverdeckung des Hofs
 * kommt weiterhin aus dem **gebackenen** AO der Bauwerke (`tools/szenenexport.py`).
 *
 * ## Warum ein Vollbildpass und keine Rueckseitenhuelle
 *
 * Die Huelle (das Objekt ein zweites Mal, leicht aufgeblasen, nur Rueckseiten)
 * braucht Normalen zum Aufblasen — die Kreaturen kommen seit D107 ohne —, und
 * sie ist ein zweiter Draw Call je Objekt, also auf dem Zielgeraet die teure
 * Groesse (G-111). Ein Tiefenpass ist genau **ein** Aufruf fuer das ganze
 * Bild und trifft auch Instanzen, Kacheln und den Himmel.
 *
 * ## Wie gemessen wird
 *
 * `?kontur=0` schaltet die Linie ab, `?kontur=1` an; `?ao=0` schaltet die Verdeckung ab,
 * `?ao=1.5` setzt ihre Staerke, `?aoRadius=4` die Reichweite in Metern — unabhängig von der Vorgabe, damit Bildtor und Vergleich
 * beide Zustaende an demselben Ort sehen. Der Pass selbst laeuft, sobald eines von beiden an
 * ist: Szene in ein Ziel mit Tiefe, AO in ein halb so grosses Ziel, ein Vollbild-Quad.
 *
 * ## Tone Mapping
 *
 * three.js wendet Tone Mapping und die sRGB-Wandlung nur beim Zeichnen auf
 * den Bildschirm an, nicht in ein Renderziel. Die Szene liegt im Ziel also
 * **linear und ungemappt** (deshalb HalfFloat), und das Quad holt beides mit
 * denselben Chunks nach, die auch jedes Material benutzt — dieselbe Falle,
 * in die G-105 beim Himmel gelaufen ist, nur hier bewusst behandelt. AO wird
 * im Linearen multipliziert, vor dem Mapping.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { zeichneNachSpiegel } from '../world/spiegelbild.js';
import { useFrame, useThree } from '@react-three/fiber';
import { MSAA, ABGLEICH_AN, AO_RUHIG, TAA_AN, KUWAHARA_AN, BLATTVERLAUF_AN, AFRAME_AN, AO_EBENE_AN } from '../world/echt.js';
import { AO_LICHT_AN, KRONENLICHT_AN, SCHATTENBLICK_AN } from '../world/echt.js';
import { SCHATTENBLICK, Schattenblick } from './schattenblick.js';
import { ANKUNFTSBLENDE } from './ankunftsblende.js';
import { ortsnaehe } from '../world/ortlicht.js';
import { wehrkantenlicht } from '../world/wehrstimmung.js';
import { LOOK_MILDE } from './tonwert.js';
import { AO_NORMAL_GLSL } from '../world/aonormale.js';
import { TAA_MASKE_GLSL } from '../world/taamaske.js';
import { VOLUMENNEBEL_FRAGMENT } from '../world/volumennebel.js';
import { MOORNEBEL_FRAGMENT, type Moornebel } from '../world/moornebel.js';
import { HOCH_AUSGABE, SCHAERFE, HOCHSKALIERUNG_AN, HOCH_FRAGMENT, SKALA, versatzfolge, versetzeKamera } from '../world/hochskalierung.js';

import { deckeKarten, KANTEN, ladeSmaa } from '../world/kantenglaettung.js';

/** D721: Beide Verfahren lösen einen Verlauf auf; mit Hochskalierung ersetzt deren Pass die TAA aus D268. */
const VERLAUF_AN = TAA_AN || HOCHSKALIERUNG_AN;
const VERSATZFOLGE = HOCHSKALIERUNG_AN ? versatzfolge(SKALA) : 8;

/** D560: Kasten des Volumennebels in Weltmetern (Mitte x/z, halbe Kante, Unter- und Oberkante y). */
export interface NebelKasten { x: number; z: number; halb: number; unten: number; oben: number; farbe: readonly [number, number, number]; /** D1430: Bodennebel mit eigenem Strahlgang statt des Hofdunsts. */ moor?: Moornebel }

const KONTUR_ADRESSE: boolean | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = ORTSPARAMETER.get('kontur');
  return roh === null ? null : roh !== '0';
})();

/** `?ao=0` aus, `?ao=1.5` Staerke; ohne Angabe die Vorgabe. */
const AO_ADRESSE: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = new URLSearchParams(location.search).get('ao');
  if (roh === null) return null;
  const n = Number(roh);
  return Number.isFinite(n) && n >= 0 ? n : null;
})();

/** `?aoRadius=8` Reichweite in Metern; ohne Angabe die Vorgabe. */
const AO_RADIUS_ADRESSE: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = new URLSearchParams(location.search).get('aoRadius');
  if (roh === null) return null;
  const n = Number(roh);
  return Number.isFinite(n) && n > 0 && n <= 32 ? n : null;
})();

/** D1064: Die zwölf Proben der Verdeckung streuen über acht Meter; aus der vollen Tiefenkarte gelesen, trifft fast jede am Zwischenspeicher
 * vorbei. Sie lesen deshalb aus einer Karte, die nur jeden vierten Tiefenwert enthält. Belegt ist das bei 2880 Bildpunkten Breite; in kleinen
 * Bildern bringt es nichts, dort bleibt die volle Karte. `?aotiefe=1` erzwingt die volle Karte, 2 oder 4 den Abstand. */
const AO_TIEFE_ADRESSE = [1, 2, 4].find(n => n === Number(ORTSPARAMETER.get('aotiefe'))) ?? null;

/** `?bloom=0` aus, `?bloom=0.2` Staerke (D210). */
const BLOOM_ADRESSE: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = new URLSearchParams(location.search).get('bloom');
  if (roh === null) return null;
  const n = Number(roh);
  return Number.isFinite(n) && n >= 0 ? n : null;
})();

/** `?schacht=0` aus, `?schacht=0.5` Staerke der Lichtschaechte (D210). */
const SCHACHT_ADRESSE: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = new URLSearchParams(location.search).get('schacht');
  if (roh === null) return null;
  const n = Number(roh);
  return Number.isFinite(n) && n >= 0 ? n : null;
})();

/** Ist die Kontur an? Adresse schlaegt Vorgabe. */
export function konturAn(vorgabe: boolean): boolean {
  return KONTUR_ADRESSE ?? vorgabe;
}

/** Staerke der Verdeckung; 0 = aus. Adresse schlaegt Vorgabe. */
export function aoStaerke(vorgabe: number): number {
  return AO_ADRESSE ?? vorgabe;
}

/** Reichweite der Verdeckung in Metern; Adresse schlaegt Vorgabe. */
export function aoReichweite(vorgabe: number): number {
  return AO_RADIUS_ADRESSE ?? vorgabe;
}

const SCHEITEL = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const TIEFE_GLSL = /* glsl */`
  uniform sampler2D tTiefe;
  uniform float uNah, uFern;
  // Perspektivische Tiefe zurueck in Meter, damit Schwellen in Metern und Prozent
  // gelten und nicht in Puffereinheiten.
  float meter(vec2 uv) {
    float d = texture2D(tTiefe, uv).x;
    float z = d * 2.0 - 1.0;
    return (2.0 * uNah * uFern) / (uFern + uNah - z * (uFern - uNah));
  }
`;

// Gültige HDR-Werte einschließlich sehr heller Quellen passieren unverändert.
// Die Bitprüfung bleibt bei NaN auch unter Metal-Compileroptimierungen eindeutig.
const HDR_GLSL = /* glsl */`
  bool hdrEndlich(vec3 c) {
    return all(lessThan(floatBitsToUint(abs(c)), uvec3(0x7f800000u)));
  }
  vec3 hdrNachbarn(sampler2D bild, vec2 uv) {
    ivec2 groesse = textureSize(bild, 0), grenze = groesse - 1;
    ivec2 ort = clamp(ivec2(floor(uv * vec2(groesse))), ivec2(0), grenze);
    // Ungefiltert lesen: Eine lineare Probe neben einem NaN kann selbst NaN sein.
    for (int radius = 1; radius <= 8; radius *= 2) {
      vec3 summe = vec3(0.0);
      float anzahl = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) continue;
        ivec2 p = ort + ivec2(x,y) * radius;
        if (any(lessThan(p, ivec2(0))) || any(greaterThan(p, grenze))) continue;
        vec3 c = texelFetch(bild, p, 0).rgb;
        if (hdrEndlich(c)) { summe += c; anzahl += 1.0; }
      }
      if (anzahl > 0.0) return summe / anzahl;
    }
    return vec3(0.0);
  }
`;

/** Jeder n-te Tiefenwert in Metern. Ein echter Wert statt eines Mittels: Ein Mittel läge an Kanten zwischen Vorder- und Hintergrund. */
const GROBTIEFE_FRAGMENT = (abstand: number) => /* glsl */`
  __TIEFE__
  void main() {
    ivec2 ort = min(ivec2(gl_FragCoord.xy) * ${abstand} + ${abstand / 2}, textureSize(tTiefe, 0) - 1);
    float z = texelFetch(tTiefe, ort, 0).x * 2.0 - 1.0;
    gl_FragColor = vec4((2.0 * uNah * uFern) / (uFern + uNah - z * (uFern - uNah)));
  }
`;

/** Verdeckung aus der Tiefe, in ein halb so grosses Ziel. */
const AO_FRAGMENT = /* glsl */`
  #include <common>
  __TIEFE__
  uniform vec2 uTanHalb;
  uniform float uRadius;
  uniform float uRuhig;
  uniform float uFrame;   // D275: 0…15, mit TAA je Bild weitergedreht (sonst 0)
  uniform vec2 uAOTexel;
  uniform highp sampler2D tGrob;
  varying vec2 vUv;

  // Sichtraumposition: uv → Sichtstrahl mal Tiefe. z zeigt nach hinten (negativ).
  vec3 strahl(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uTanHalb * z, -z); }
  vec3 sicht(vec2 uv) {
    __AO_RASTER__
    return strahl(uv, meter(uv));
  }

  __AO_FLAECHE__

  void main() {
    vec3 P = sicht(vUv);
    if (-P.z > uFern * 0.95) { gl_FragColor = vec4(1.0); return; }   // Himmel
    __AO_NORMALE__
    // Ab dieser Tiefe läuft die unten verwendete Ausblendung vollständig auf Weiß.
    // Die Normale bleibt vor dem Abbruch, damit Ableitungen an Silhouetten gültig sind.
    if (-P.z >= 350.0) { gl_FragColor = vec4(1.0); return; }
    // Halbkugel um N: Basis aus einem je Pixel gedrehten Zufallsvektor
    float w = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    __AO_STREUUNG__
    // D263 (\`?echt=1\`): statt weissem Rauschen ein 4×4-Bayer-Muster. Jede Drehung kommt in jedem
    // 4×4-Block genau einmal vor, und die 16-Proben-Weichzeichnung im Zielbild hebt es restlos auf.
    // Mit weissem Rauschen blieb nach den vier Proben ein Korn, das in Bewegung flimmerte.
    if (uRuhig > 0.0) {
      vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
      vec2 fein = mod(q, 2.0), grob = floor(q / 2.0);
      // 2×2-Bayer (0 2 / 3 1) zweimal geschachtelt: 16 verschiedene Werte je 4×4-Block.
      float b = 4.0 * mod(2.0 * fein.x + 3.0 * fein.y, 4.0) + mod(2.0 * grob.x + 3.0 * grob.y, 4.0);
      // D275: Das Muster rotiert je Bild durch alle 16 Werte. Ohne das blieb im Zielbild ein regelmässiges
      // Punktraster (Periode 8 px) auf Laub und Gras stehen: Dort springt die Tiefe so stark, dass die
      // tiefengewichtete Weichzeichnung kaum Nachbarn zählt, und die TAA mittelte ein festes Muster nie weg.
      b = mod(b + uFrame, 16.0);
      w = (b + 0.5) / 16.0;
    }
    vec3 zufall = vec3(cos(w * 6.2832), sin(w * 6.2832), 0.37);
    vec3 T = normalize(zufall - N * dot(zufall, N));
    vec3 B = cross(N, T);
    float verdeckt = 0.0;
    for (int i = 0; i < 12; i++) {
      float t = (float(i) + 0.5) / 12.0;
      float a = t * 6.2832 * 2.4 + w * 6.2832;
      float r = uRadius * (0.15 + 0.85 * t * t);
      // Proben in der Halbkugel, zur Normale hin gewichtet
      vec3 h = (T * cos(a) + B * sin(a)) * r * (1.0 - t * 0.5) + N * r * (0.3 + 0.7 * t);
      vec3 S = P + h;
      vec2 suv = (S.xy / -S.z) / uTanHalb * 0.5 + 0.5;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
      float zs = __AO_PROBE__;
      float dz = (-S.z) - zs;                       // > 0: Szene liegt vor der Probe → verdeckt
      float reichweite = smoothstep(0.0, 1.0, uRadius / max(1e-3, abs(-P.z - zs)));
      __AO_EBENE__
      verdeckt += (dz > 0.03 ? 1.0 : 0.0) * reichweite;
    }
    float ao = 1.0 - verdeckt / 12.0;
    __AO_GUELTIGKEIT__
    // In der Ferne ausblenden: Dort ist die Tiefe zu grob, und die Verdeckung wird zu Streifen
    // (gesehen an der Kulisse, D155). Verdeckung ist ohnehin ein Nahfeld-Mass.
    ao = mix(ao, 1.0, smoothstep(120.0, 350.0, -P.z));
    gl_FragColor = vec4(vec3(ao), 1.0);
  }
`;

/**
 * D210 (ADR-0012, Hebel 6): Helles fuer Bloom und Quelle der Lichtschaechte, auf Viertelaufloesung.
 * rgb: was ueber der Schwelle liegt (linear, vor dem Tone Mapping); a: Himmel nahe der Sonne —
 * nur dort, wo die Tiefe leer ist. Was davor steht (Stamm, Krone, Mauer), schneidet den Schacht.
 */
const HELL_FRAGMENT = /* glsl */`
  ${HDR_GLSL}
  #include <common>
  __TIEFE__
  uniform sampler2D tFarbe;
  uniform vec2 uTexel;
  uniform float uSchwelleHell;
  uniform vec2 uSonneUv;
  uniform float uSeiten;
  varying vec2 vUv;
  void main() {
    vec3 c = 0.25 * (texture2D(tFarbe, vUv + uTexel * vec2(1.0, 1.0)).rgb
                   + texture2D(tFarbe, vUv + uTexel * vec2(-1.0, 1.0)).rgb
                   + texture2D(tFarbe, vUv + uTexel * vec2(1.0, -1.0)).rgb
                   + texture2D(tFarbe, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
    if (!hdrEndlich(c)) c = hdrNachbarn(tFarbe, vUv);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 hell = c * max(l - uSchwelleHell, 0.0) / max(l, 1e-4);
    float himmel = step(uFern * 0.95, meter(vUv));
    vec2 ab = (vUv - uSonneUv) * vec2(uSeiten, 1.0);
    float nahSonne = pow(max(0.0, 1.0 - length(ab) / 0.7), 2.0);
    gl_FragColor = vec4(hell, himmel * min(l, 4.0) * nahSonne);
  }
`;

/** Lichtschaechte: radiales Verwischen der Himmelsmaske zur Sonne hin. */
const SCHACHT_FRAGMENT = /* glsl */`
  uniform sampler2D tHell;
  uniform vec2 uSonneUv;
  varying vec2 vUv;
  void main() {
    vec2 schritt = (vUv - uSonneUv) * (0.95 / 40.0);
    vec2 uv = vUv;
    float summe = 0.0, gewicht = 1.0;
    for (int i = 0; i < 40; i++) {
      uv -= schritt;
      summe += texture2D(tHell, uv).a * gewicht;
      gewicht *= 0.965;
    }
    gl_FragColor = vec4(vec3(summe / 40.0), 1.0);
  }
`;

/** Gauss mit neun Abgriffen, einmal waagrecht, einmal senkrecht. */
const WEICH_FRAGMENT = /* glsl */`
  uniform sampler2D tQuelle;
  uniform vec2 uRichtung;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tQuelle, vUv).rgb * 0.227027;
    c += (texture2D(tQuelle, vUv + uRichtung * 1.5).rgb + texture2D(tQuelle, vUv - uRichtung * 1.5).rgb) * 0.1945946;
    c += (texture2D(tQuelle, vUv + uRichtung * 3.0).rgb + texture2D(tQuelle, vUv - uRichtung * 3.0).rgb) * 0.1216216;
    c += (texture2D(tQuelle, vUv + uRichtung * 4.5).rgb + texture2D(tQuelle, vUv - uRichtung * 4.5).rgb) * 0.054054;
    c += (texture2D(tQuelle, vUv + uRichtung * 6.0).rgb + texture2D(tQuelle, vUv - uRichtung * 6.0).rgb) * 0.016216;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const FRAGMENT = /* glsl */`
  ${HDR_GLSL}
  #include <common>
  __TIEFE__
  uniform sampler2D tFarbe;
  uniform sampler2D tAO;
  uniform vec2 uTexel;
  uniform vec2 uTexelAO;
  uniform float uStaerke;
  uniform float uFernWeich;
  uniform float uSchwelle;
  uniform float uAO;
  uniform float uAOLicht;
  ${SCHATTENBLICK_AN ? 'uniform sampler2D tSchattenblick; uniform float uSchattenblick;' : ''}
  uniform sampler2D tBloom;
  uniform sampler2D tSchacht;
  uniform sampler2D tNebel;
  uniform vec3 uNebel;
  uniform float uBloom;
  uniform vec3 uSchacht;
  uniform float uAbgleich;
  uniform float uRuhig;
  uniform float uKuwahara;
  ${GERAETE_AN ? FLAMMENLICHT_GLSL.kopf : ''}
  uniform float uAFrame;   // D433: 0 = aus, sonst Bildbreite / 1280 (Strichgrösse folgt der Auflösung)
  varying vec2 vUv;

  /* Malfilter (D269): Kuwahara mit vier Sektoren. Gemittelt wird in Karis-Stauchung (c / (1 + c)),
   * damit helle Pixel die Varianz nicht dominieren; Schrittweite = Pixelverhältnis, sonst wäre der
   * Strich auf einem 2×-Schirm halb so gross. 4 × 16 Proben je Pixel. */
  vec3 kuwahara(vec2 uv, vec2 schritt) {
    vec3 mittel[4]; float var[4];
    for (int q = 0; q < 4; q++) { mittel[q] = vec3(0.0); var[q] = 0.0; }
    for (int q = 0; q < 4; q++) {
      vec2 richtung = vec2((q == 1 || q == 2) ? -1.0 : 1.0, (q >= 2) ? -1.0 : 1.0);
      vec3 summe = vec3(0.0); float lSumme = 0.0, l2 = 0.0;
      for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
        vec3 c = texture2D(tFarbe, uv + vec2(float(i), float(j)) * richtung * schritt).rgb;
        c = c / (1.0 + c);
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        summe += c; lSumme += l; l2 += l * l;
      }
      mittel[q] = summe / 16.0;
      float lm = lSumme / 16.0;
      var[q] = l2 / 16.0 - lm * lm;
    }
    vec3 best = mittel[0]; float vMin = var[0];
    for (int q = 1; q < 4; q++) if (var[q] < vMin) { vMin = var[q]; best = mittel[q]; }
    return best / max(1.0 - best, vec3(1e-3));
  }

  /* Farbabgleich (D262, \`?abgleich=1\` / \`?echt=1\`): linear, vor dem Tonemapping.
   * 1. Weissabgleich: ein Teil des Sepiastichs raus, Helligkeit bleibt (Luminanz wieder hergestellt).
   * 2. Kontrast um 0,12 (Mitte des dämmrigen Bildes) in Potenz 1,1 — Schatten tiefer, Licht heller, Mitte bleibt.
   * 3. Etwas Sättigung zurück, die der Stich vorher als Gelbbraun gebunden hatte. */
  vec3 abgleich(vec3 c) {
    float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= vec3(0.8, 1.0, 1.35);
    float l1 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= l0 / max(l1, 1e-5);
    c = 0.12 * pow(max(c, vec3(0.0)) / 0.12, vec3(1.1));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return max(mix(vec3(l), c, 1.12), vec3(0.0));
  }

  void main() {
    float z = meter(vUv);
    vec4 farbe = texture2D(tFarbe, vUv);
    #if defined(MALFILTER)
    if (uAFrame > 0.0) {
      // D433 (ADR-0018, Zielbild D371): Pinselflächen nur im Grossen. „Nebel“ wie im Blender-Pass linear
      // 0 bei 3 m, 1 bei 150 m; Strichradius 0 bis 9 px (bei 1280 Breite) zwischen 0,10 und 0,65, darunter
      // exakt das Original — die Substanz im Nahbereich bleibt lesbar, Kronen, Ferne und Himmel laufen zu.
      float nebel = clamp((z - 3.0) / 147.0, 0.0, 1.0);
      float gewicht = smoothstep(0.06, 0.16, nebel);
      if (gewicht > 0.0) {
        float radius = 9.0 * uAFrame * clamp((nebel - 0.10) / 0.55, 0.0, 1.0);
        farbe.rgb = mix(farbe.rgb, kuwahara(vUv, uTexel * max(radius / 3.0, 0.5)), gewicht);
      }
    } else if (uKuwahara > 0.0) farbe = vec4(kuwahara(vUv, uTexel * uKuwahara), 1.0);
    #endif
    if (!hdrEndlich(farbe.rgb)) farbe.rgb = hdrNachbarn(tFarbe, vUv);
    float zl = meter(vUv - vec2(uTexel.x, 0.0));
    float zr = meter(vUv + vec2(uTexel.x, 0.0));
    float zu = meter(vUv - vec2(0.0, uTexel.y));
    float zo = meter(vUv + vec2(0.0, uTexel.y));
    // Nur Kanten, an denen der Nachbar **weiter weg** ist: die Linie liegt am
    // vorderen Objekt, nicht am Hintergrund, und ein Hang vor dem Himmel
    // bekommt sie an der Hangkante.
    float sprung = max(max(zl - z, zr - z), max(zu - z, zo - z)) / z;
    float kante = smoothstep(uSchwelle, uSchwelle * 3.0, sprung);
    // Luftperspektive des Blender-Zielbilds: die Fernkämme tragen keine schwarze Konturlinie.
    kante *= 1.0 - uFernWeich * smoothstep(120.0, 550.0, z);
    // AO: vier Proben um den Pixel weichgezeichnet — das Rauschen des Passes verschwindet,
    // die Verdeckung bleibt. Potenz statt Faktor, damit 0,5 sichtbar dunkler ist als 0,8.
    float ao = 1.0;
    // D215: Feinstruktur (Halme, Laub) springt in der Tiefe in **beide** Richtungen; eine echte
    // Kante (Mauerfuss, Stamm vor Boden) nur in eine. Wo beide Achsen springen, verdeckt jeder Halm
    // seinen Nachbarn, und die Verdeckung wurde zu schwarzen Stoppeln (Wiese, 08.10.2026).
    float rauh = min(abs(zl - z) + abs(zr - z), abs(zu - z) + abs(zo - z)) / z;
    // Bei gemischten Tiefen gibt es keine belastbare Fläche für Bildschirm-Verdeckung.
    // Der Scan behält seine gebackene Verdeckung; nur der falsche Bildschirmanteil entfällt.
    float fein = smoothstep(0.004, 0.03, rauh) * __AO_FEINANTEIL__;
    if (uAO > 0.0 && fein < 1.0) {
      if (uRuhig > 0.0) {
        // D263: 4×4 AO-Texel (= 8×8 Bildpixel), tiefengewichtet — das Bayer-Muster verschwindet,
        // Kanten bleiben, weil Proben auf anderer Tiefe (Stamm vor Wiese) kaum zählen.
        float summe = 0.0, gewicht = 0.0;
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
          vec2 suv = vUv + (vec2(float(i), float(j)) - 1.5) * uTexelAO;
          float g = 1.0 / (1.0 + pow(abs(meter(suv) - z) / (0.03 * z), 2.0));
          summe += texture2D(tAO, suv).r * g; gewicht += g;
        }
        ao = summe / max(gewicht, 1e-4);
      } else
      ao = 0.25 * (texture2D(tAO, vUv + vec2(uTexelAO.x, uTexelAO.y) * 0.5).r
                 + texture2D(tAO, vUv + vec2(-uTexelAO.x, uTexelAO.y) * 0.5).r
                 + texture2D(tAO, vUv + vec2(uTexelAO.x, -uTexelAO.y) * 0.5).r
                 + texture2D(tAO, vUv + vec2(-uTexelAO.x, -uTexelAO.y) * 0.5).r);
      ao = pow(clamp(ao, 0.0, 1.0), uAO);
      ao = mix(ao, 1.0, fein);
    }
    ${AO_LICHT_AN ? `// D741: Verdeckung nimmt nur Streulicht weg. Das Schlussbild kennt den Sonnenanteil nicht, aber besonnte
    // Flächen liegen klar über dem Schattenlicht; dort läuft die Verdeckung aus. Nur im Raum eines Ortslichts: In Milbing traf die Schwelle auch blasse Wände im Schatten.
    ao = mix(ao, 1.0, uAOLicht * smoothstep(0.05, 0.24, dot(farbe.rgb, vec3(0.2126, 0.7152, 0.0722))));` : ''}
    vec3 rgb = farbe.rgb * ao * (1.0 - uStaerke * kante);
    ${GERAETE_AN ? FLAMMENLICHT_GLSL.rumpf : ''}
    if (uBloom > 0.0) rgb += texture2D(tBloom, vUv).rgb * uBloom;
    rgb += texture2D(tSchacht, vUv).r * uSchacht;
    // D560: Sonnenlicht, das der Dunst zur Kamera streut (halbe Auflösung, linear hochgezogen)
    vec4 dunst = texture2D(tNebel, vUv);
    // D561: Zusatzdichte dämpft auch; ohne Nebel ist tNebel ungebunden (liest Alpha 1), daher an uNebel gekoppelt
    float dunstAn = step(1e-6, uNebel.r + uNebel.g + uNebel.b);
    rgb = rgb * (1.0 - dunst.a * dunstAn) + dunst.rgb * uNebel;
    ${SCHATTENBLICK_AN ? 'if (uSchattenblick > 0.0) rgb *= 1.0 + uSchattenblick * texelFetch(tSchattenblick, ivec2(0), 0).r;' : ''}
    if (uAbgleich > 0.0) rgb = abgleich(rgb);
    // Überschreitet die Farbentwicklung das Half-Float-Format, bleibt das Licht weiß/hell.
    gl_FragColor = vec4(min(rgb, vec3(65504.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    __AUSGABETON__
  }
`;

/**
 * Auflösung des Zeitverlaufs (D268). Alles in Karis-Stauchung (c / (1 + max(c))), damit helle Pixel
 * (Sonne, Gischt) den Verlauf nicht aufreissen und die Begrenzung auf die 3×3-Nachbarschaft in
 * einem Raum liegt, in dem Min/Max etwas bedeuten.
 * Reprojektion nur aus der Kamerabewegung: Tiefe → Weltpunkt → Position im Vorbild. Bewegte Objekte
 * (Tiere, Figuren) bekommen den Verlauf an der falschen Stelle; die Begrenzung hält den Geist klein.
 */
const TAA_FRAGMENT = /* glsl */`
  ${HDR_GLSL}
  #include <common>
  __TIEFE__
  uniform sampler2D tAktuell;
  uniform sampler2D tVerlauf;
  uniform vec2 uTexel;
  uniform vec2 uTanHalb;
  uniform mat4 uKameraWelt;
  uniform mat4 uVorherVP;
  uniform float uErste;
  uniform float uMischung;
  varying vec2 vUv;

  __TAA_MASKE__

  vec3 stauche(vec3 c) { return c / (1.0 + max(max(c.r, c.g), c.b)); }
  vec3 entstauche(vec3 c) { return c / max(1.0 - max(max(c.r, c.g), c.b), 1e-3); }

  void main() {
    vec3 mitte = stauche(texture2D(tAktuell, vUv).rgb);
    vec3 lo = mitte, hi = mitte;
    vec3 integriert = mitte * 4.0;
    const vec3 luma = vec3(0.2126, 0.7152, 0.0722);
    vec2 kantenrichtung = vec2(0.0);
    float kontrastsumme = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      vec3 c = stauche(texture2D(tAktuell, vUv + vec2(float(i), float(j)) * uTexel).rgb);
      lo = min(lo, c); hi = max(hi, c);
      float unterschied = dot(c - mitte, luma);
      kantenrichtung += vec2(float(i), float(j)) * unterschied;
      kontrastsumme += abs(unterschied);
      integriert += c * ((i == 0 || j == 0) ? 2.0 : 1.0);
    }
    float z = meter(vUv);
    // Falls eine Kompositionsprobe ungültig war, keine Nachbarminima oder
    // Verlaufsmischung aus dieser Rechnung übernehmen.
    if (!hdrEndlich(integriert)) {
      vec3 aktuell = texture2D(tAktuell, vUv).rgb;
      if (!hdrEndlich(aktuell)) aktuell = hdrNachbarn(tAktuell, vUv);
      gl_FragColor = vec4(aktuell, z); return;
    }
    float kantenzone = 0.0;
    float langeKante = 0.0;
    __TAA_FEIN__
    vec4 welt = uKameraWelt * vec4((vUv * 2.0 - 1.0) * uTanHalb * z, -z, 1.0);
    vec4 vor = uVorherVP * welt;
    vec2 vorUv = vor.xy / max(vor.w, 1e-4) * 0.5 + 0.5;
    bool innen = vor.w > 0.0 && vorUv.x > 0.0 && vorUv.y > 0.0 && vorUv.x < 1.0 && vorUv.y < 1.0;
    vec4 alt = texture2D(tVerlauf, vorUv);
    if (!hdrEndlich(alt.rgb) || !(alt.a > 0.0 && alt.a <= 65504.0)) {
      gl_FragColor = vec4(entstauche(mitte), z); return;
    }
    vec3 verlauf = clamp(stauche(alt.rgb), lo, hi);
    // Die W-Komponente ist die erwartete Tiefe im vorherigen Kameraraum.
    float tiefenfehler = abs(alt.a - vor.w) / max(vor.w, 0.001);
    float bewegung = length((vorUv - vUv) / uTexel);
    // An gemischten Silhouetten kann schon die nächste Subpixelprobe auf den
    // Hintergrund fallen. Dort stabilisiert der begrenzte Verlauf die Deckung.
    float feinzone = kantenzone * (1.0 - langeKante);
    float a = mix(mix(uMischung, 0.085, feinzone), mix(0.5, 0.18, feinzone), clamp(bewegung / 8.0, 0.0, 1.0));
    float frei = (1.0 - feinzone) * smoothstep(0.015, 0.06, tiefenfehler) * smoothstep(0.25, 1.0, bewegung);
    a = mix(a, 1.0, frei);
    // Ein dunkler Ausreißer braucht zwei unabhängige Belege: hellere Nachbarn
    // und einen helleren, zur Fläche passenden Verlauf. Dauerhafte dunkle Details bleiben.
    vec3 gestuetzt = min(integriert / 16.0, verlauf);
    float beleg = dot(gestuetzt - mitte, luma) / max(dot(gestuetzt, luma), 0.0001);
    if (uErste < 0.5 && innen) {
      mitte = mix(mitte, max(mitte, gestuetzt), (1.0 - langeKante) * (1.0 - frei) * smoothstep(0.15, 0.50, beleg));
    }
    if (uErste > 0.5 || !innen) a = 1.0;
    gl_FragColor = vec4(entstauche(mix(verlauf, mitte, a)), z);
  }
`;


/** D433: Temperaturtrennung des A-Frames im Anzeigeraum (Blender-Farbbalance Lift/Gain, dann Sättigung 1,08):
 * Schatten kühl-violett, Licht warm. Nur im letzten Pass, der auf den Bildschirm schreibt. */
const AFRAME_TON = /* glsl */`
    {
      vec3 t = (gl_FragColor.rgb - 1.0) * vec3(1.03, 1.025, 0.95) + 1.0;
      t *= vec3(1.04, 1.0, 0.94);
      float tl = dot(t, vec3(0.2126, 0.7152, 0.0722));
      gl_FragColor.rgb = clamp(mix(vec3(tl), t, 1.08), 0.0, 1.0);
    }
`;

/** Farbentwicklung der Zielbild-Felsmulde im Anzeigeraum. Der Helligkeitswert bleibt
 * beim Entsättigen erhalten. Nur die Lichter erhalten den warmen Ton des Blender-Renders. */
const FELS_TON = /* glsl */`
    {
      float helligkeit = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      // Die beschatteten Uferpflanzen erhöhen die Sättigung im Vergleich zu D386.
      vec3 farbe = mix(vec3(helligkeit), gl_FragColor.rgb, 0.72);
      farbe += vec3(0.034, -0.005, -0.042) * smoothstep(0.34, 0.68, helligkeit);
      gl_FragColor.rgb = clamp(farbe, 0.0, 1.0);
    }
`;

/** Letzter Pass mit TAA: Verlauf auf den Bildschirm, mit Tone Mapping und Ausgabefarbraum. */
const TAA_AUSGABE = /* glsl */`
  #include <common>
  uniform sampler2D tQuelle;
  varying vec2 vUv;
  void main() {
    vec3 mitte = texture2D(tQuelle, vUv).rgb;
    // Leichter Mikrokontrast im fertigen Verlaufsbild. Die Begrenzung auf
    // vorhandene Nachbarwerte verhindert neue helle oder dunkle Säume.
    vec2 px = 1.0 / vec2(textureSize(tQuelle, 0));
    vec3 links = texture2D(tQuelle, vUv - vec2(px.x, 0.0)).rgb;
    vec3 rechts = texture2D(tQuelle, vUv + vec2(px.x, 0.0)).rgb;
    vec3 unten = texture2D(tQuelle, vUv - vec2(0.0, px.y)).rgb;
    vec3 oben = texture2D(tQuelle, vUv + vec2(0.0, px.y)).rgb;
    vec3 minimum = min(min(links, rechts), min(unten, oben));
    vec3 maximum = max(max(links, rechts), max(unten, oben));
    vec3 korrektur = 0.18 * (mitte - 0.25 * (links + rechts + unten + oben));
    // Eine durchgehende Kante hat ein gerichtetes Helligkeitsgefälle.
    // Verstreute dunkle Grashalme und Laubzwischenräume erhalten wenig Zusatzkontrast.
    const vec3 luma = vec3(0.2126, 0.7152, 0.0722);
    float l = dot(mitte, luma), ll = dot(links, luma), lr = dot(rechts, luma);
    float lu = dot(unten, luma), lo = dot(oben, luma);
    float summe = abs(l - ll) + abs(l - lr) + abs(l - lu) + abs(l - lo);
    float gerichtet = length(vec2(lr - ll, lo - lu)) / max(summe, 0.00001);
    korrektur *= smoothstep(0.68, 0.94, gerichtet) * smoothstep(0.045, 0.16, l);
    gl_FragColor = vec4(clamp(mitte + korrektur, min(mitte, minimum), max(mitte, maximum)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    __AUSGABETON__
  }
`;

/** Produktionspässe für die kleine WebGL-Regression mit künstlichen HDR-Fehlwerten. */
export const HDR_PRUEFPFADE = { scheitel: SCHEITEL, tiefe: TIEFE_GLSL, hell: HELL_FRAGMENT,
  schacht: SCHACHT_FRAGMENT, weich: WEICH_FRAGMENT, komposition: FRAGMENT, verlauf: TAA_FRAGMENT };

// Nur Grünteile aus dem ersten Ladeumkreis nehmen am Materialvorlauf teil.
const startGruen = new WeakMap<THREE.Scene, Map<string, THREE.Object3D | null>>();

export function erwarteStartgruen(szene: THREE.Scene, namen: readonly string[]): void {
  if (!startGruen.has(szene)) startGruen.set(szene, new Map(namen.map(name => [name, null])));
}

export function meldeGruenVorlauf(szene: THREE.Scene, name: string, teil: THREE.Object3D): void {
  const offen = startGruen.get(szene);
  if (offen?.has(name)) offen.set(name, teil);
}

const flammenort = new THREE.Vector3();
export function Kontur({ an, felsAtmosphaere = false, staerke = 0.6, schwelle = 0.03, ao = 1.4, aoRadius = 8,
  bloom = 0, schacht = 0, sonne, sonnenFarbe = '#ffffff', nebel, figur, gier, klarheit = 0, hoeheAn }: {
  an: boolean; felsAtmosphaere?: boolean; staerke?: number; schwelle?: number;
  /** Verdeckungsstaerke als Exponent; 0 = aus. */
  ao?: number; aoRadius?: number;
  /** D210: Bloom-Staerke (0 = aus) und Lichtschaechte (0 = aus); `sonne` ist die Richtung zur Sonne. */
  bloom?: number; schacht?: number;
  sonne?: readonly [number, number, number]; sonnenFarbe?: THREE.ColorRepresentation;
  /** D560: Volumennebel mit Lichtbahnen; ohne Kasten aus. */
  nebel?: NebelKasten | null;
  /** D721: Spielfigur und ihre Blickrichtung für die Hochskalierung. */
  figur?: React.RefObject<THREE.Object3D | null>; gier?: React.RefObject<number>;
  /** D1072: Anteil des klaren Mittags (0…1) und Bodenhöhe für die Belichtung im Schatten. */
  klarheit?: number; hoeheAn?: (x: number, z: number) => number;
}) {
  const { gl, scene, camera, size } = useThree();
  const dpr = gl.getPixelRatio();
  const aoAn = ao > 0;
  bloom = BLOOM_ADRESSE ?? bloom;
  schacht = sonne ? (SCHACHT_ADRESSE ?? schacht) : 0;
  const hellAn = bloom > 0 || schacht > 0;
  const nebelAn = !!nebel;
  const passAn = an || aoAn || hellAn || nebelAn || HOCHSKALIERUNG_AN;

  // HUD-Aktualisierungen können ein neues Größenobjekt mit denselben Maßen liefern.
  // Nur eine Änderung der Pixelmaße macht die Verlaufsbilder ungültig.
  const vollB = Math.max(1, Math.round(size.width * dpr)), vollH = Math.max(1, Math.round(size.height * dpr));
  // D721: Szene, Verdeckung, Lichtschächte und Nebel rechnen klein; Verlauf und Ausgabe behalten die volle Auflösung.
  const b = Math.max(1, Math.round(vollB * SKALA)), h = Math.max(1, Math.round(vollH * SKALA));
  const aoTiefe = AO_TIEFE_ADRESSE ?? (b >= 2400 ? 4 : 1);
  const ziel = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(b, h, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(b, h, THREE.UnsignedIntType),
      samples: MSAA,
    });
    const aoZiel = new THREE.WebGLRenderTarget(Math.max(1, Math.round(b / 2)), Math.max(1, Math.round(h / 2)), { format: THREE.RedFormat, depthBuffer: false });
    const viertel = () => new THREE.WebGLRenderTarget(Math.max(1, Math.round(b / 4)), Math.max(1, Math.round(h / 4)),
      { depthBuffer: false, type: THREE.HalfFloatType });
    const klein = () => new THREE.WebGLRenderTarget(b, h, { type: THREE.HalfFloatType, depthBuffer: false });
    const voll = () => new THREE.WebGLRenderTarget(vollB, vollH, { type: THREE.HalfFloatType, depthBuffer: false });
    return {
      rt, aoZiel, grob: aoTiefe > 1 ? new THREE.WebGLRenderTarget(Math.ceil(b / aoTiefe), Math.ceil(h / aoTiefe), { format: THREE.RedFormat, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) : null, hell: viertel(), weich: viertel(), schacht: viertel(),
      nebel: new THREE.WebGLRenderTarget(Math.max(1, Math.round(b / 2)), Math.max(1, Math.round(h / 2)), { depthBuffer: false, type: THREE.HalfFloatType }),
      // D268: TAA — Komposition und zwei Verlaufsbilder (Ping-Pong); sonst gar nicht angelegt.
      komp: VERLAUF_AN ? klein() : null, verlauf: VERLAUF_AN ? [voll(), voll()] as const : null,
    };
  }, [b, h, vollB, vollH, aoTiefe]);
  useEffect(() => () => {
    ziel.rt.depthTexture?.dispose(); ziel.rt.dispose(); ziel.aoZiel.dispose(); ziel.grob?.dispose();
    ziel.hell.dispose(); ziel.weich.dispose(); ziel.schacht.dispose(); ziel.nebel.dispose();
    ziel.komp?.dispose(); ziel.verlauf?.forEach(v => v.dispose());
  }, [ziel]);
  // Zustand der Zeitauflösung; neues Ziel (Grössenwechsel) = neuer Zustand = erstes Bild ohne Verlauf.
  const taa = useMemo(() => ({
    index: 0, bild: 0, erste: true,
    vorherVP: new THREE.Matrix4(), jetztVP: new THREE.Matrix4(),
    figur: new THREE.Matrix4(), figurVorher: new THREE.Matrix4(),
  }), [ziel]);

  const quad = useMemo(() => {
    const ausgabeton = felsAtmosphaere ? FELS_TON : AFRAME_AN ? AFRAME_TON : '';
    const material = new THREE.ShaderMaterial({
      defines: AFRAME_AN || KUWAHARA_AN ? { MALFILTER: 1 } : {},
      vertexShader: SCHEITEL, fragmentShader: FRAGMENT.replace('__TIEFE__', TIEFE_GLSL)
        .replace('__AO_FEINANTEIL__', BLATTVERLAUF_AN ? '1.0' : '0.85')
        .replace('__AUSGABETON__', VERLAUF_AN ? '' : ausgabeton),
      uniforms: {
        uLookMilde: LOOK_MILDE,
        tFarbe: { value: null }, tTiefe: { value: null }, tAO: { value: null },
        uTexel: { value: new THREE.Vector2() }, uTexelAO: { value: new THREE.Vector2() },
        uNah: { value: 0.2 }, uFern: { value: 1000 },
        uStaerke: { value: an ? staerke : 0 }, uFernWeich: { value: felsAtmosphaere ? 1 : 0 }, uSchwelle: { value: schwelle }, uAO: { value: ao }, uAOLicht: { value: 0 }, tSchattenblick: { value: null }, uSchattenblick: { value: 0 },
        tBloom: { value: null }, tSchacht: { value: null }, tNebel: { value: null }, uNebel: { value: new THREE.Color(0, 0, 0) },
        uBloom: { value: 0 }, uSchacht: { value: new THREE.Color(0, 0, 0) },
        uAbgleich: { value: ABGLEICH_AN ? 1 : 0 }, uRuhig: { value: AO_RUHIG ? 1 : 0 },
        uKuwahara: { value: KUWAHARA_AN ? Math.max(1, dpr) : 0 }, uAFrame: { value: 0 },
        ...(GERAETE_AN ? { uFlamme: { value: new THREE.Vector4() }, uFlammeFarbe: { value: FLAMMENLICHT.farbe }, uTanHalb: { value: new THREE.Vector2() } } : {}),
      },
      depthTest: false, depthWrite: false,
    });
    const aoMaterial = new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: AO_FRAGMENT.replace('__TIEFE__', TIEFE_GLSL)
        .replace('__AO_FLAECHE__', BLATTVERLAUF_AN ? AO_NORMAL_GLSL : '')
        .replace('__AO_NORMALE__', BLATTVERLAUF_AN
          ? 'vec4 flaeche = aoFlaeche(vUv, P, uAOTexel); if (flaeche.a == 0.0) { gl_FragColor = vec4(1.0); return; } vec3 N = flaeche.xyz;'
          : 'vec3 N = normalize(cross(dFdx(P), dFdy(P)));')
        // D1414: Die Karte ist halb so groß wie die Tiefe, ihre Bildpunkte liegen genau zwischen zwei Tiefenwerten. Mal kam der linke, mal der
        // rechte zurück, der Ort dazu blieb derselbe: Auf schräg gesehenen Wänden kippte die Normale spaltenweise und die Wand verdeckte sich selbst.
        .replace('__AO_RASTER__', AO_EBENE_AN ? 'vec2 g = vec2(textureSize(tTiefe, 0)); uv = (floor(uv * g + 0.01) + 0.5) / g;' : '')
        // Je 2×2 Bildpunkte bekommt jedes Viertel des Kreises genau eine Drehung; die vier Proben im Schlussbild mitteln das aus. Reines Rauschen blieb als Flecken auf glattem Putz stehen.
        .replace('__AO_STREUUNG__', AO_EBENE_AN ? 'vec2 viertel = mod(floor(gl_FragCoord.xy), 2.0); w = (mod(2.0 * viertel.x + 3.0 * viertel.y, 4.0) + w) * 0.25;' : '')
        // Was nicht über der eigenen Fläche liegt, kann ihr keinen Himmel nehmen. Der Zuschlag wächst mit dem Abstand der Probe (rund 1°).
        .replace('__AO_EBENE__', AO_EBENE_AN ? /* glsl */`{
        vec2 g = vec2(textureSize(${aoTiefe > 1 ? 'tGrob' : 'tTiefe'}, 0));
        vec3 q = strahl((floor(suv * g) + 0.5) / g, zs) - P;
        if (dot(q, N) < 0.03 + 0.02 * length(q)) continue;
      }` : '')
        .replace('__AO_PROBE__', aoTiefe > 1 ? 'texture2D(tGrob, suv).x' : 'meter(suv)')
        .replace('__AO_GUELTIGKEIT__', BLATTVERLAUF_AN ? 'ao = mix(1.0, ao, flaeche.a);' : ''),
      uniforms: {
        tTiefe: { value: null }, uNah: { value: 0.2 }, uFern: { value: 1000 },
        uTanHalb: { value: new THREE.Vector2(1, 1) }, uRadius: { value: aoRadius },
        uRuhig: { value: AO_RUHIG ? 1 : 0 }, uFrame: { value: 0 }, uAOTexel: { value: new THREE.Vector2(1, 1) }, tGrob: { value: null },
      },
      depthTest: false, depthWrite: false,
    });
    const hellMaterial = new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: HELL_FRAGMENT.replace('__TIEFE__', TIEFE_GLSL),
      uniforms: {
        tFarbe: { value: null }, tTiefe: { value: null }, uNah: { value: 0.2 }, uFern: { value: 1000 },
        uTexel: { value: new THREE.Vector2() }, uSchwelleHell: { value: 1.2 },
        uSonneUv: { value: new THREE.Vector2(0.5, 0.5) }, uSeiten: { value: 1 },
      },
      depthTest: false, depthWrite: false,
    });
    const schachtMaterial = new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: SCHACHT_FRAGMENT,
      uniforms: { tHell: { value: null }, uSonneUv: { value: new THREE.Vector2(0.5, 0.5) } },
      depthTest: false, depthWrite: false,
    });
    const nebelMaterial = new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: (nebel?.moor ? MOORNEBEL_FRAGMENT : VOLUMENNEBEL_FRAGMENT).replace('__TIEFE__', TIEFE_GLSL),
      uniforms: {
        tTiefe: { value: null }, uNah: { value: 0.2 }, uFern: { value: 1000 },
        uTanHalb: { value: new THREE.Vector2(1, 1) }, uKameraWelt: { value: new THREE.Matrix4() },
        tSchatten: { value: null }, uSchattenMatrix: { value: new THREE.Matrix4() }, uSchattenAn: { value: 0 },
        uZurSonne: { value: new THREE.Vector3(0, 1, 0) }, uKasten: { value: new THREE.Vector3() },
        uHoehe: { value: new THREE.Vector2() }, uFrame: { value: 0 }, ...nebel?.moor?.uniforms,
      },
      depthTest: false, depthWrite: false,
    });
    const weichMaterial = new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: WEICH_FRAGMENT,
      uniforms: { tQuelle: { value: null }, uRichtung: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    // Ein Dreieck überdeckt den gesamten Bildausschnitt ohne innere Diagonale.
    const dreieck = new THREE.BufferGeometry();
    dreieck.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    dreieck.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const vollbild = (material: THREE.Material) => {
      const szene = new THREE.Scene();
      const netz = new THREE.Mesh(dreieck, material);
      netz.frustumCulled = false;
      szene.add(netz);
      return szene;
    };
    const grobMaterial = aoTiefe > 1 ? new THREE.ShaderMaterial({ vertexShader: SCHEITEL, fragmentShader: GROBTIEFE_FRAGMENT(aoTiefe).replace('__TIEFE__', TIEFE_GLSL),
      uniforms: { tTiefe: { value: null }, uNah: { value: 0.2 }, uFern: { value: 1000 } }, depthTest: false, depthWrite: false }) : null;
    const bild = vollbild(material), aoBild = vollbild(aoMaterial);
    const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const taaMaterial = HOCHSKALIERUNG_AN ? new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: HOCH_FRAGMENT(HDR_GLSL, TIEFE_GLSL),
      uniforms: {
        tAktuell: { value: null }, tVerlauf: { value: null }, tTiefe: { value: null },
        uNah: { value: 0.2 }, uFern: { value: 1000 }, uTexel: { value: new THREE.Vector2() },
        uTanHalb: { value: new THREE.Vector2(1, 1) }, uKameraWelt: { value: new THREE.Matrix4() },
        uVorherVP: { value: new THREE.Matrix4() }, uErste: { value: 1 },
        uKlein: { value: new THREE.Vector2(1, 1) }, uGross: { value: new THREE.Vector2(1, 1) }, uVersatz: { value: new THREE.Vector2() },
        uFigur: { value: new THREE.Vector3(0, -1e5, 0) }, uFigurBewegung: { value: new THREE.Matrix4() },
      },
      depthTest: false, depthWrite: false,
    }) : TAA_AN ? new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: TAA_FRAGMENT.replace('__TIEFE__', TIEFE_GLSL)
        .replace('__TAA_MASKE__', BLATTVERLAUF_AN ? TAA_MASKE_GLSL : '')
        .replace('__TAA_FEIN__', BLATTVERLAUF_AN ? /* glsl */ `
          float zl = meter(vUv - vec2(uTexel.x, 0.0)), zr = meter(vUv + vec2(uTexel.x, 0.0));
          float zu = meter(vUv - vec2(0.0, uTexel.y)), zo = meter(vUv + vec2(0.0, uTexel.y));
          float zlu = meter(vUv + uTexel * vec2(-1.0, -1.0)), zru = meter(vUv + uTexel * vec2(1.0, -1.0));
          float zlo = meter(vUv + uTexel * vec2(-1.0, 1.0)), zro = meter(vUv + uTexel * vec2(1.0, 1.0));
          // Das Umfeld hält die Kante auch bei wechselnder MSAA-Tiefenprobe fest.
          // Gleichmässige Tiefenneigungen lösen keine zusätzliche Filterung aus.
          kantenzone = taaKantenUmfeld(z, zl, zr, zu, zo, zlu, zru, zlo, zro);
          // Beidseitiger Sprung: dünne Blatt-/Aststruktur. Eine breite Dachkante bleibt scharf.
          float fein = max(max(taaGrat(z, zl, zr), taaGrat(z, zu, zo)),
                           max(taaGrat(z, zlu, zro), taaGrat(z, zru, zlo)));
          // Eine durchgehende Materialgrenze zeigt auf derselben Seite höheren
          // Kontrast. Bei verstreuten Halmen, Zweigen und Punkten heben sich die Richtungen auf.
          float richtung = length(kantenrichtung);
          float gerichtet = richtung / max(kontrastsumme, 0.00001);
          float duenn = smoothstep(0.004, 0.03, fein / max(z, 0.001));
          // Nur an gerichteten Tiefenkanten: bestätigen, dass auf BEIDEN Seiten
          // noch sechs Pixel auseinander dieselbe Vorder-/Hinterfläche liegt.
          if (kantenzone > 0.75 && duenn < 0.1 && gerichtet > 0.55 && richtung > 0.008) {
            vec2 normale = kantenrichtung / richtung;
            vec2 entlang = vec2(-normale.y, normale.x) * 3.0 * uTexel;
            vec2 quer = normale * 2.0 * uTexel;
            float a1 = meter(vUv + entlang + quer), b1 = meter(vUv + entlang - quer);
            float a2 = meter(vUv - entlang + quer), b2 = meter(vUv - entlang - quer);
            float trennung = min(abs(a1-b1), abs(a2-b2)) / max(min(min(a1,b1), min(a2,b2)), 0.001);
            float ebenenfehler = max(abs(a1-a2) / max(min(a1,a2), 0.001), abs(b1-b2) / max(min(b1,b2), 0.001));
            langeKante = smoothstep(0.12, 0.30, trennung) * (1.0 - smoothstep(0.012, 0.04, ebenenfehler));
          }
          float anteil = 1.0 - 0.95 * langeKante;
          mitte = mix(mitte, integriert / 16.0, kantenzone * anteil);
        ` : ''),
      uniforms: {
        tAktuell: { value: null }, tVerlauf: { value: null }, tTiefe: { value: null },
        uNah: { value: 0.2 }, uFern: { value: 1000 }, uTexel: { value: new THREE.Vector2() },
        uTanHalb: { value: new THREE.Vector2(1, 1) }, uKameraWelt: { value: new THREE.Matrix4() },
        uVorherVP: { value: new THREE.Matrix4() }, uErste: { value: 1 }, uMischung: { value: 0.12 },
      },
      depthTest: false, depthWrite: false,
    }) : null;
    const ausgabeMaterial = VERLAUF_AN ? new THREE.ShaderMaterial({
      vertexShader: SCHEITEL, fragmentShader: HOCHSKALIERUNG_AN ? HOCH_AUSGABE(SCHAERFE, ausgabeton) : TAA_AUSGABE.replace('__AUSGABETON__', ausgabeton), uniforms: { uLookMilde: LOOK_MILDE, tQuelle: { value: null } },
      depthTest: false, depthWrite: false,
    }) : null;
    return { dreieck, blick: SCHATTENBLICK_AN ? new Schattenblick(dreieck) : null, material, aoMaterial, hellMaterial, schachtMaterial, weichMaterial, nebelMaterial, bild, aoBild, grobMaterial, grobBild: grobMaterial ? vollbild(grobMaterial) : null,
      hellBild: vollbild(hellMaterial), nebelBild: vollbild(nebelMaterial), schachtBild: vollbild(schachtMaterial), weichBild: vollbild(weichMaterial), kam,
      taaMaterial, ausgabeMaterial,
      taaBild: taaMaterial ? vollbild(taaMaterial) : null, ausgabeBild: ausgabeMaterial ? vollbild(ausgabeMaterial) : null };
  }, [an, felsAtmosphaere, staerke, schwelle, ao, aoRadius, dpr, aoTiefe]);
  useEffect(() => () => {
    quad.dreieck.dispose(); quad.blick?.dispose();
    quad.material.dispose(); quad.aoMaterial.dispose(); quad.grobMaterial?.dispose();
    quad.hellMaterial.dispose(); quad.schachtMaterial.dispose(); quad.weichMaterial.dispose(); quad.nebelMaterial.dispose();
    quad.taaMaterial?.dispose(); quad.ausgabeMaterial?.dispose();
  }, [quad]);
  const sonnenFarbeLinear = useMemo(() => new THREE.Color(sonnenFarbe), [sonnenFarbe]);
  const hilf = useMemo(() => ({ v: new THREE.Vector3(), vor: new THREE.Vector3(), licht: null as THREE.DirectionalLight | null, nebelBild: 0, schachtWarm: false, farbe: new THREE.Color() }), []);

  // Nach dem Geländeaufbau auch die seitlichen Startansichten einmal mit dem echten
  // Licht und dem Farbraum des Hauptpasses zeichnen. Ein Pixel genügt für Programme,
  // Materialtexturen und Vertexpuffer. Je Ansicht ein Ladebild.
  const vorlauf = useMemo(() => PROGRAMMVORLAUF_AN ? {
    kamera: new THREE.PerspectiveCamera(), ausschnitt: new THREE.Vector4(), mitte: new THREE.Vector3(), start: new THREE.Vector3(),
    richtung: 0, frist: 0, bereitGemeldet: false, fertig: false,
    marke: `ortsvorlauf-${ORTSPARAMETER.get('ziel') ?? 'start'}`,
  } : null, [gl, scene]);
  // D739: Kantenglättung zum Vergleich; ohne `?kanten=` bleibt alles davon ungenutzt.
  const glatt = useMemo(() => ({ gesehen: new WeakSet<THREE.Material>(), bild: 0, smaa: null as Awaited<ReturnType<typeof ladeSmaa>> | null }), []);
  useEffect(() => {
    if (!KANTEN.smaa) return;
    let weg = false;
    void ladeSmaa().then(s => { if (weg) s.weg(); else glatt.smaa = s; });
    return () => { weg = true; glatt.smaa?.weg(); glatt.smaa = null; };
  }, [glatt]);
  // Prioritaet 1 uebernimmt das Zeichnen von fiber — auch wenn der Pass aus ist,
  // damit der Vergleich A/B denselben Weg nimmt und nur der Pass fehlt.
  // fiber setzt `gl.info` je `render()` zurueck — nach dem Quad staende im HUD
  // „2 Dreiecke, 1 Aufruf". Deshalb von Hand: einmal je Bild, vor der Szene.
  useEffect(() => { gl.info.autoReset = false; return () => { gl.info.autoReset = true; }; }, [gl]);
  useFrame((_, dt) => {
    if (vorlauf && !vorlauf.fertig && camera instanceof THREE.PerspectiveCamera && gelaendeGeladen()) {
      const offen = startGruen.get(scene);
      if (vorlauf.richtung === 0) {
        performance.mark(vorlauf.marke + '-beginn');
        vorlauf.start.copy(camera.position);
        vorlauf.frist = performance.now() + 5000;
      }
      // Das HUD hat ein eigenes Zeitlimit. Solange die Kamera am Start steht,
      // können danach eintreffende Grünteile ihre Puffer noch in Ruhe laden.
      if (vorlauf.richtung >= 3 && camera.position.distanceToSquared(vorlauf.start) > 0.25) offen?.clear();
      let gruppe: [string, THREE.Object3D | null] | undefined;
      if (vorlauf.richtung >= 3 && offen) {
        for (const eintrag of offen) if (eintrag[1]) { gruppe = eintrag; break; }
      }
      if (vorlauf.richtung < 3 || gruppe) {
        gl.setRenderTarget(passAn ? ziel.rt : null);
        const scissorTest = gl.getScissorTest(), schatten = gl.shadowMap.autoUpdate;
        gl.getScissor(vorlauf.ausschnitt);
        try {
          gl.shadowMap.autoUpdate = false;
          gl.setScissor(0, 0, 1, 1);
          gl.setScissorTest(true);
          const k = vorlauf.kamera;
          k.copy(camera, false);
          k.fov = 115;
          k.aspect = 1.5;
          k.zoom = 1;
          if (gruppe?.[1]) k.lookAt(gruppe[1].getWorldPosition(vorlauf.mitte));
          else if (WEHR_PROGRAMMVORLAUF_AN) k.rotateY(vorlauf.richtung === 0 ? Math.PI : (vorlauf.richtung === 1 ? -1 : 1) * Math.PI / 2);
          else k.rotation.set(0, vorlauf.richtung * 2 * Math.PI / 3, 0);
          k.updateProjectionMatrix();
          gl.render(scene, k);
        } finally {
          gl.setScissor(vorlauf.ausschnitt);
          gl.setScissorTest(scissorTest);
          gl.shadowMap.autoUpdate = schatten;
        }
        if (gruppe) {
          offen?.delete(gruppe[0]);
          performance.mark(vorlauf.marke + '-gruen-' + gruppe[0]);
        }
        else vorlauf.richtung++;
      }
      if (vorlauf.richtung === 3 && !vorlauf.bereitGemeldet && (!offen?.size || performance.now() >= vorlauf.frist)) {
        vorlauf.bereitGemeldet = true;
        performance.mark(vorlauf.marke + '-bereit');
        performance.measure(vorlauf.marke, vorlauf.marke + '-beginn', vorlauf.marke + '-bereit');
        meldeFertig('ortsvorlauf');
      }
      vorlauf.fertig = vorlauf.bereitGemeldet && !offen?.size;
    }
    gl.info.reset();
    if (KANTEN.msaa && glatt.bild++ % 30 === 0) deckeKarten(scene, glatt.gesehen);
    if (!passAn) { gl.setRenderTarget(null); zeichneNachSpiegel(gl, scene, camera); return; }
    const k = camera as THREE.PerspectiveCamera;
    const taaAn = !!(VERLAUF_AN && ziel.komp && ziel.verlauf && quad.taaBild && quad.ausgabeBild);
    gl.setRenderTarget(ziel.rt);
    if (taaAn) {
      // Teilbildpunkt-Versatz der Projektion für dieses Bild; danach zurück, damit nichts ausserhalb
      // (Zielsuche, Culling in anderen Systemen) die verschobene Matrix sieht.
      const versatz = versetzeKamera(k, ziel.rt.width, ziel.rt.height, taa.bild % VERSATZFOLGE);
      if (HOCHSKALIERUNG_AN) quad.taaMaterial?.uniforms.uVersatz.value.set(...versatz);
    }
    zeichneNachSpiegel(gl, scene, camera);
    if (taaAn) { k.clearViewOffset(); taa.jetztVP.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse); }
    if (aoAn) {
      const ua = quad.aoMaterial.uniforms;
      ua.tTiefe.value = ziel.rt.depthTexture;
      ua.uNah.value = k.near; ua.uFern.value = k.far;
      ua.uFrame.value = taaAn ? taa.bild % 16 : 0;
      ua.uAOTexel.value.set(1 / ziel.aoZiel.width, 1 / ziel.aoZiel.height);
      const th = Math.tan(k.fov * Math.PI / 360);
      ua.uTanHalb.value.set(th * k.aspect, th);
      if (ziel.grob && quad.grobMaterial && quad.grobBild) {
        const ug = quad.grobMaterial.uniforms;
        ug.tTiefe.value = ziel.rt.depthTexture; ug.uNah.value = k.near; ug.uFern.value = k.far;
        gl.setRenderTarget(ziel.grob);
        gl.render(quad.grobBild, quad.kam);
        ua.tGrob.value = ziel.grob.texture;
      }
      gl.setRenderTarget(ziel.aoZiel);
      gl.render(quad.aoBild, quad.kam);
    }
    // D210: Sonne auf dem Bildschirm; hinter der Kamera oder weit ausserhalb kein Schacht.
    let schachtSichtbar = 0;
    if (hellAn) {
      const uh = quad.hellMaterial.uniforms;
      if (sonne) {
        hilf.v.set(sonne[0], sonne[1], sonne[2]).normalize();
        k.getWorldDirection(hilf.vor);
        schachtSichtbar = THREE.MathUtils.smoothstep(hilf.vor.dot(hilf.v), 0.15, 0.55);
        hilf.v.multiplyScalar(k.far * 0.5).add(k.position).project(k);
        uh.uSonneUv.value.set(hilf.v.x * 0.5 + 0.5, hilf.v.y * 0.5 + 0.5);
        quad.schachtMaterial.uniforms.uSonneUv.value.copy(uh.uSonneUv.value);
      }
      uh.tFarbe.value = ziel.rt.texture; uh.tTiefe.value = ziel.rt.depthTexture;
      uh.uNah.value = k.near; uh.uFern.value = k.far;
      uh.uTexel.value.set(1 / ziel.rt.width, 1 / ziel.rt.height);
      uh.uSeiten.value = k.aspect;
      gl.setRenderTarget(ziel.hell);
      gl.render(quad.hellBild, quad.kam);
      // D724: Der erste Durchgang übersetzt das Programm. Ohne ihn stand das Bild still, sobald die Sonne ins Blickfeld kam.
      if (schacht > 0 && (schachtSichtbar > 0 || !hilf.schachtWarm)) {
        hilf.schachtWarm = true;
        quad.schachtMaterial.uniforms.tHell.value = ziel.hell.texture;
        gl.setRenderTarget(ziel.schacht);
        gl.render(quad.schachtBild, quad.kam);
      }
      if (bloom > 0) {
        const uw = quad.weichMaterial.uniforms;
        uw.tQuelle.value = ziel.hell.texture; uw.uRichtung.value.set(1 / ziel.hell.width, 0);
        gl.setRenderTarget(ziel.weich); gl.render(quad.weichBild, quad.kam);
        uw.tQuelle.value = ziel.weich.texture; uw.uRichtung.value.set(0, 1 / ziel.hell.height);
        gl.setRenderTarget(ziel.hell); gl.render(quad.weichBild, quad.kam);
      }
    }
    // D560: Volumennebel — Strahl je Pixel (halbe Auflösung) mit der Schattenkarte der Sonne
    let nebelFarbe: THREE.Color | null = null;
    if (nebel && (!nebel.moor || nebel.moor.stelle(scene))) {
      if (!hilf.licht || !hilf.licht.parent) {
        hilf.licht = null;
        scene.traverse(o => { if (!hilf.licht && o instanceof THREE.DirectionalLight && o.castShadow) hilf.licht = o; });
      }
      const licht = hilf.licht, un = quad.nebelMaterial.uniforms;
      if (licht) {
        const karte = licht.shadow.map?.depthTexture ?? null;
        un.tSchatten.value = karte; un.uSchattenAn.value = karte && karte.compareFunction ? 1 : 0;
        un.uSchattenMatrix.value.copy(licht.shadow.matrix);
        un.uZurSonne.value.copy(licht.position).sub(licht.target.position).normalize();
        nebelFarbe = quad.material.uniforms.uNebel.value.copy(licht.color).multiplyScalar(licht.intensity)
          .multiply(hilf.farbe.setRGB(nebel.farbe[0], nebel.farbe[1], nebel.farbe[2]));
        if (nebel.moor) nebelFarbe?.setRGB(1, 1, 1); // Der Bodennebel liefert fertige Strahldichten.
        un.tTiefe.value = ziel.rt.depthTexture; un.uNah.value = k.near; un.uFern.value = k.far;
        const th = Math.tan(k.fov * Math.PI / 360);
        un.uTanHalb.value.set(th * k.aspect, th);
        un.uKameraWelt.value.copy(k.matrixWorld);
        un.uKasten.value.set(nebel.x, nebel.z, nebel.halb);
        un.uHoehe.value.set(nebel.unten, nebel.oben);
        un.uFrame.value = taaAn ? taa.bild % 64 : (hilf.nebelBild++ % 64);
        gl.setRenderTarget(ziel.nebel);
        gl.render(quad.nebelBild, quad.kam);
      }
    }
    // D1072: Belichtung im Schatten. Im Ortslicht (D744) ist sie schon freigegeben und bleibt, wie sie ist.
    if (quad.blick) {
      const kraft = klarheit * (1 - ortsnaehe(k.position)), stand = figur?.current?.position;
      if (!hilf.licht?.parent) {
        hilf.licht = null;
        scene.traverse(o => { if (!hilf.licht && o instanceof THREE.DirectionalLight && o.castShadow) hilf.licht = o; });
      }
      const mass = kraft > .001 && stand && hoeheAn && hilf.licht
        ? quad.blick.miss(gl, hilf.licht, stand, hoeheAn, dt, ANKUNFTSBLENDE.zu || ladezeit() === null) : null;
      if (!mass) quad.blick.ruhe();
      quad.material.uniforms.tSchattenblick.value = mass;
      quad.material.uniforms.uSchattenblick.value = mass ? (SCHATTENBLICK.hoechst - 1) * kraft : 0;
    }
    gl.setRenderTarget(taaAn ? ziel.komp : null);
    const u = quad.material.uniforms;
    u.tNebel.value = nebelFarbe ? ziel.nebel.texture : null;
    if (!nebelFarbe) u.uNebel.value.setRGB(0, 0, 0);
    u.tBloom.value = bloom > 0 ? ziel.hell.texture : null;
    u.uBloom.value = bloom;
    const schachtWert = schacht * schachtSichtbar;
    u.tSchacht.value = schachtWert > 0 ? ziel.schacht.texture : null;
    u.uSchacht.value.copy(sonnenFarbeLinear).multiplyScalar(schachtWert);
    u.tFarbe.value = ziel.rt.texture;
    u.tTiefe.value = ziel.rt.depthTexture;
    u.tAO.value = aoAn ? ziel.aoZiel.texture : null;
    // D744: Im gebackenen Ortslicht steckt die Verdeckung schon; hier bleiben nur Fugen und Kontakte.
    const amOrt = ortsnaehe(k.position);
    u.uAO.value = aoAn ? ao * (KRONENLICHT_AN ? 1 - .6 * amOrt : 1) : 0;
    u.uAOLicht.value = Math.max(amOrt, wehrkantenlicht(k.position.x, k.position.z));
    u.uTexel.value.set(1 / ziel.rt.width, 1 / ziel.rt.height);
    u.uAFrame.value = AFRAME_AN ? ziel.rt.width / 1280 : 0;
    u.uTexelAO.value.set(1 / ziel.aoZiel.width, 1 / ziel.aoZiel.height);
    u.uNah.value = k.near; u.uFern.value = k.far;
    if (GERAETE_AN) {   // D1381: Licht der Gasflamme, im Raum der Kamera
      const p = flammenort.copy(FLAMMENLICHT.ort).applyMatrix4(k.matrixWorldInverse), th = Math.tan(k.fov * Math.PI / 360);
      u.uFlamme.value.set(p.x, p.y, p.z, FLAMMENLICHT.staerke); u.uTanHalb.value.set(th * k.aspect, th);
    }
    gl.render(quad.bild, quad.kam);
    if (taaAn && quad.taaMaterial && quad.ausgabeMaterial) {
      // Zeitauflösung: Komposition + Vorbild → neues Verlaufsbild; das geht mit Tone Mapping auf den Schirm.
      const v = ziel.verlauf!, jetzt = v[taa.index], vorher = v[1 - taa.index];
      const ut = quad.taaMaterial.uniforms;
      ut.tAktuell.value = ziel.komp!.texture; ut.tVerlauf.value = vorher.texture;
      ut.tTiefe.value = ziel.rt.depthTexture;
      ut.uNah.value = k.near; ut.uFern.value = k.far;
      ut.uTexel.value.set(1 / ziel.rt.width, 1 / ziel.rt.height);
      const th = Math.tan(k.fov * Math.PI / 360);
      ut.uTanHalb.value.set(th * k.aspect, th);
      ut.uKameraWelt.value.copy(k.matrixWorld);
      ut.uVorherVP.value.copy(taa.vorherVP);
      ut.uErste.value = taa.erste ? 1 : 0;
      if (HOCHSKALIERUNG_AN) {
        ut.uKlein.value.set(ziel.rt.width, ziel.rt.height);
        ut.uGross.value.set(jetzt.width, jetzt.height);
        const f = figur?.current;
        if (f) {
          // Lage der Figur nur aus Ort und Gier: Gangbild und Umhang bleiben eine Sache der Begrenzung im Shader.
          taa.figur.makeRotationY(gier?.current ?? 0).setPosition(f.position);
          ut.uFigur.value.copy(f.position);
          ut.uFigurBewegung.value.copy(taa.figur).invert().premultiply(taa.erste ? taa.figur : taa.figurVorher);
          taa.figurVorher.copy(taa.figur);
        }
      }
      gl.setRenderTarget(jetzt);
      gl.render(quad.taaBild!, quad.kam);
      quad.ausgabeMaterial.uniforms.tQuelle.value = jetzt.texture;
      gl.setRenderTarget(null);
      gl.render(quad.ausgabeBild!, quad.kam);
      taa.vorherVP.copy(taa.jetztVP);
      taa.index = 1 - taa.index; taa.bild++; taa.erste = false;
    }
    glatt.smaa?.zeichne(gl, vollB, vollH);
  }, 1);

  return null;
}
