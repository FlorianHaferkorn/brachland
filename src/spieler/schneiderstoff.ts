/** D1690 · Gemeinsames Material für Hemd, Weste, Hose und Besatz. Stiefel behalten den Lagenstoff. */
import * as THREE from 'three';
import { STOFFLICHT } from './lagenstoff.js';

export const schneiderGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('schneider') === '1';
export const SCHNEIDER_AN = typeof location !== 'undefined' && schneiderGewaehlt(location.search);

/** D1690 Förster, D1735 Wirt: Figuren mit eigenem Schnitt aus `tools/schneiderei`. */
export const SCHNEIDER_FIGUREN: ReadonlySet<string> = new Set(['m-foerster', 'm-wirt']);

type Ton = readonly [number, number, number];
/** Linearer Faktor je Stoff gegenüber dem Förster. */
export interface Toene { leinen: Ton; loden: Ton; koeper: Ton; knopf: Ton; flicken: Ton; leder: Ton; messing: Ton; /** Kragen gegen das übrige Hemd: Er liest das Leinen ohne Verdeckung und Falten und stand heller (D1767). */ kragen: number; /** Anteil der Zeichnung im Atlas beim Westenstoff. */ melierung: number; /** Stärke der Scanfasern im Westenstoff, 1 = Loden, wenig = glattes gewachstes Tuch (D1739). */ faser: number; /** Deckkraft des hellen Steppfadens an den Westenkanten. */ faden: number }
/**
 * D1735: Gleicher Stofffall, andere Färbung. Verhältnis der linearen Mittel in g150-wirt-ganz-01 zu g150-foerster-ganz-01,
 * geteilt durch das Verhältnis der Bildhintergründe (0,70), Mittel aus linker und rechter Seite.
 */
export const SCHNEIDER_TOENE: Readonly<Record<string, Toene>> = {
  'm-wirt': { leinen: [.145, .161, .207], loden: [1.17, 1.03, 1.14], koeper: [.74, .84, .92], knopf: [.15, .16, .17], flicken: [.46, .58, .72], leder: [.30, .38, .37], messing: [1.05, 1.9, 3.5], kragen: .84, melierung: 1, faser: .12, faden: .3 },
};
const OHNE_TON: Toene = { leinen: [1, 1, 1], loden: [1, 1, 1], koeper: [1, 1, 1], knopf: [1, 1, 1], flicken: [1, 1, 1], leder: [1, 1, 1], messing: [1, 1, 1], kragen: 1, melierung: .5, faser: 1, faden: 1 };
const mal = (a: Ton, b: Ton): THREE.Vector3 => new THREE.Vector3(a[0] * b[0], a[1] * b[1], a[2] * b[2]);

// Die Quellenmaße gelten auch nach dem Umrechnen auf quadratische Karten.
// Leder 40 cm als Setzung. Die übrigen Maße stammen aus dem Scan-Auftrag.
// Danach Y' der Vorlage und σ der Originalscans in sRGB-Bytes
// (stoffkarten.mjs, beim Loden 13 laut Auftrag für die Filzwolken).
const STOFFE = [
  ['leinen', 27.1, 27.1, 176, 14.23], ['loden', 27.4, 27.4, 36, 13],
  ['wollkoeper', 27, 27.6, 55, 14.31], ['leder', 40, 40, 55, 10.33],
] as const;
// Setzung aus der frontalen Lambertprobe im Fotolicht von heldbild.mjs
// mit der AgX-Kurve des Spiels. Nur den linearen Rückwurf angleichen.
export const LEINEN_ABGLEICH = [.60, .62, .64] as const;
// Lineare Mittel des Lodens (tragbar-r4/log.txt). D1342 kompensiert in
// der Spielkurve dunkle Stoffe. R5 setzt die Färbung etwas dunkler und
// kühler an, Ziel im Fotolicht laut Auftrag etwa sRGB 45/52/42.
const LODEN = [.01641, .01967, .01253] as const;
const LODEN_Y = .2126 * LODEN[0] + .7152 * LODEN[1] + .0722 * LODEN[2];
const LODEN_ABGLEICH = [.96, .84, 1.02] as const;
// Wollköper zwischen heller Scheuerstelle und dunklem Rand von g150-foerster-ganz-01,
// im Fotolicht. Scheuerstelle dort sRGB 73/62/53, ohne Abgleich 51/40/30.
const KOEPER_ABGLEICH = [1.32, 1.36, 1.42] as const;
// Setzungen aus der Nahbilddifferenz R3, vgl. tragbar.py. Der Filter
// schwächt die hohen Fadenfrequenzen stärker als die gröbere Melierung.
const FASERAUSGLEICH = [1.85, 1, 1, 1.50] as const;
type Scans = Partial<Record<typeof STOFFE[number][0], string>>;
export const SCHNEIDER_SCANS: Scans = Object.fromEntries(
  STOFFE.map(([name]) => [name, '/figuren/held/schneider/' + name + '.webp']),
);
interface Karten {
  stoff: THREE.DataArrayTexture; jeMeterX: THREE.Vector4; jeMeterY: THREE.Vector4; lichtmass: THREE.Vector4;
}

function streuungR(bild: Uint8ClampedArray): number {
  let summe = 0, quadrate = 0;
  for (let i = 0; i < bild.length; i += 4) {
    summe += bild[i];
    quadrate += bild[i] * bild[i];
  }
  const n = bild.length / 4;
  return Math.sqrt(Math.max(0, quadrate / n - (summe / n) ** 2));
}

// Nur den Helligkeitskanal des Filzes vor den Mipmaps filtern. Der
// zweimalige gleitende Mittelwert je Achse hat bei 10 mm Wellenlänge
// etwa halbe Amplitude (sinc² bei 0,443). Längere Wellen stecken schon
// im Atlas. Periodische Ränder, damit die Probe weiter nahtlos kachelt.
function lodenfasern(rgba: Uint8Array, breite: number, cm: number): void {
  const radius = Math.floor(.443 * breite / cm / 2);
  if (!radius) return;
  const wolken = new Float32Array(breite ** 2);
  const zeile = new Float32Array(breite + 2 * radius);
  for (let i = 0; i < wolken.length; i++) wolken[i] = rgba[4 * i] - 128;
  for (const schritt of [1, breite]) {
    for (let j = 0; j < breite; j++) {
      const start = schritt === 1 ? j * breite : j;
      for (let lauf = 0; lauf < 2; lauf++) {
        for (let i = 0; i < zeile.length; i++) {
          zeile[i] = wolken[start + ((i + breite - radius) % breite) * schritt];
        }
        let summe = 0;
        for (let i = 0; i < 2 * radius; i++) summe += zeile[i];
        for (let i = 0; i < breite; i++) {
          summe += zeile[i + 2 * radius];
          wolken[start + i * schritt] = summe / (2 * radius + 1);
          summe -= zeile[i];
        }
      }
    }
  }
  for (let i = 0; i < wolken.length; i++) {
    rgba[4 * i] = Math.min(255, Math.max(0, Math.round(rgba[4 * i] - wolken[i])));
  }
}

async function leseKachel(pfad: string, breite: number): Promise<Uint8ClampedArray> {
  const bild = new Image();
  bild.src = pfad;
  await bild.decode();
  if (bild.naturalHeight !== breite || bild.naturalWidth !== breite) throw new Error('Falsche Stoffkartengröße');
  const feld = document.createElement('canvas');
  feld.width = feld.height = breite;
  const stift = feld.getContext('2d')!;
  stift.drawImage(bild, 0, 0);
  return stift.getImageData(0, 0, breite, breite).data;
}

/** Ein zusätzlicher Sampler. Getrennte Schichten verhindern Überläufe bis zur letzten Mip-Stufe. */
export async function baueStoffkarten(scans: Scans, lies = leseKachel, breite = 1024): Promise<Karten | null> {
  const jeMeterX = new THREE.Vector4(0, 0, 0, 0), jeMeterY = jeMeterX.clone();
  const lichtmass = jeMeterX.clone();
  const laenge = breite * breite * 4;
  let daten: Uint8Array | undefined;
  for (const [i, [name, x, y, grund, streuung]] of STOFFE.entries()) {
    const pfad = scans[name];
    if (!pfad) continue;
    try {
      const bild = await lies(pfad, breite);
      if (bild.length !== laenge) continue;
      daten ??= new Uint8Array(laenge * STOFFE.length);
      daten.set(bild, i * laenge);
      // Auf die ungefilterte Quelle kalibrieren, damit die Fasern beim
      // Entfernen der Wolken weder verstärkt noch abgeschwächt werden.
      if (name === 'loden') lodenfasern(daten.subarray(i * laenge, (i + 1) * laenge), breite, x);
      jeMeterX.setComponent(i, 100 / x);
      jeMeterY.setComponent(i, 100 / y);
      // sRGB-Offset 255 × .055, identisch mit tragbar.py. Bei einer
      // konstanten Karte nur Relief, keine Verstärkung von Rundungsfehlern.
      const sigma = streuungR(bild);
      if (sigma >= 1) lichtmass.setComponent(i, 255 * streuung / ((grund + 14.025) * sigma));
    } catch { /* Fehlt eine Datei, bleibt nur dieser Stoff beim Atlas. */ }
  }
  if (!daten) return null;
  const stoff = new THREE.DataArrayTexture(daten, breite, breite, STOFFE.length);
  stoff.colorSpace = THREE.NoColorSpace;
  stoff.wrapS = stoff.wrapT = THREE.RepeatWrapping;
  stoff.minFilter = THREE.LinearMipmapLinearFilter; stoff.magFilter = THREE.LinearFilter;
  stoff.generateMipmaps = true; stoff.anisotropy = 4; stoff.needsUpdate = true;
  return { stoff, jeMeterX, jeMeterY, lichtmass };
}

// Ein gemeinsamer Satz für Stube und Welt.
const vorrat = new Map<string, Promise<Karten | null>>();
function ladeScans(scans: Scans): Promise<Karten | null> {
  const key = JSON.stringify(scans);
  if (!vorrat.has(key)) vorrat.set(key, baueStoffkarten(scans));
  return vorrat.get(key)!;
}

const SCAN = /* glsl */ `
  // 0 Leinen, 1 Loden, 2 Wollköper, 3 Stopftuch, 4 Leder, 5 Horn/Zwirn, 6 Messing.
  int lage = stoff == 4 ? 3 : clamp(stoff, 0, 2);
  // UV1 in Metern im Blender-Schnitt. Nur die Bildzeilen laufen nach unten.
  vec2 schritt = vec2(uJeMeterX[lage], -uJeMeterY[lage]);
  // Ableitungen vor der Verzweigung und unabhängig von Maskengrenzen.
  vec2 du = dFdx(vFaden), dv = dFdy(vFaden);
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  if ((stoff <= 2 || stoff == 4) && schritt.x > 0.) {
    vec3 ort = vec3(vFaden * schritt, float(lage));
    vec4 r = textureGrad(uScan, ort, du * schritt, dv * schritt);
    if (stoff == 1) {
      // Zwei versetzte Proben brechen den Rapport am Rücken, ohne die Fäden
      // gegeneinander zu drehen. Versatz und Wellenzahlen in rad/m sind Setzungen.
      vec4 b = textureGrad(uScan, ort + vec3(.413, -.637, 0.), du * schritt, dv * schritt);
      float anteil = .5 + .5 * sin(dot(vFaden, vec2(12., 17.)));
      r = mix(r, b, anteil);
      // Varianz der unabhängigen Phasen für Helligkeit und XY erhalten.
      r.rgb = .5 + (r.rgb - .5) * inversesqrt(1. + 2. * anteil * (anteil - 1.));
    }
    float relativ = 1. + (r.r - 128. / 255.) * uLichtmass[lage] * uFaserausgleich[lage];
    diffuseColor.rgb = min(vec3(1.), diffuseColor.rgb * pow(max(.2, relativ), 2.4));
    roughnessFactor = mix(roughnessFactor, r.a, .5);
    // Fadenlauf statt Atlasinsel für die Tangenten. Die OpenGL-XY ergänzen
    // die gebackene Faltennormale, Z folgt aus der Länge des Einheitsvektors.
    vec3 a = cross(dy, normal), b = cross(normal, dx);
    vec3 t = a * du.x + b * dv.x, s = a * du.y + b * dv.y;
    float mass = inversesqrt(max(1.e-24, max(dot(t,t), dot(s,s))));
    vec2 g = (2. * r.gb - 1.) * (stoff == 1 ? uMelierung.y : 1.);
    normal = normalize(normal * sqrt(max(.0001, 1. - dot(g,g))) + faceDirection * mass * (t * g.x + s * g.y));
  }`;

const eingerichtet = new WeakSet<THREE.Material>();
const vorbereitet = new WeakMap<THREE.Material, Promise<THREE.DataArrayTexture | null>>();

/** Die Nahfigur lädt die gemeinsame Bildreihe vor dem Übersetzen des Programms hoch. */
export function schneiderBild(mat: THREE.Material): Promise<THREE.DataArrayTexture | null> | null {
  return vorbereitet.get(mat) ?? null;
}

/** Emissionskarte als lineare Bytekennungen lesen. Kein Mischen oder Mitteln der Nummern:
 * zwischen Leinen und Messing darf keine dritte Stoffart entstehen. */
export function schneiderShader(mat: THREE.MeshStandardMaterial, lade = ladeScans, ton: Toene = OHNE_TON): void {
  if (eingerichtet.has(mat) || !mat.emissiveMap) return;
  eingerichtet.add(mat);
  const maske = mat.emissiveMap;
  maske.colorSpace = THREE.NoColorSpace;
  maske.magFilter = maske.minFilter = THREE.NearestFilter;
  maske.generateMipmaps = false; maske.needsUpdate = true;
  mat.emissive.set(0);
  const loden = Math.hypot(1, STOFFLICHT.boden / LODEN_Y);
  // Wie im alten Lagenstoff eine Näherung für die Schattenzeichnung.
  // Das indirekte Licht ist dafür bewusst höher als physikalisch berechnet.
  const himmel = 1 + STOFFLICHT.himmel *
    (1 - THREE.MathUtils.smoothstep(LODEN_Y * loden, STOFFLICHT.dunkel, STOFFLICHT.hell));
  let karten: Karten | null = null;
  const achsel = ton === SCHNEIDER_TOENE['m-wirt'];
  mat.customProgramCacheKey = () => (karten ? 'schneider-v14-scan' : 'schneider-v14') + (achsel ? '-achsel' : '');
  mat.onBeforeCompile = sh => {
    sh.uniforms.uLeinen = { value: mal(LEINEN_ABGLEICH, ton.leinen) };
    sh.uniforms.uLoden = { value: new THREE.Vector2(loden, himmel) };
    sh.uniforms.uLodenMitte = { value: new THREE.Vector3(...LODEN) };
    sh.uniforms.uLodenTon = { value: mal(LODEN_ABGLEICH, ton.loden) };
    sh.uniforms.uKoeper = { value: mal(KOEPER_ABGLEICH, ton.koeper) };
    sh.uniforms.uMelierung = { value: new THREE.Vector3(ton.melierung, ton.faser, ton.faden) };
    sh.uniforms.uKragen = { value: ton.kragen };
    sh.uniforms.uKnopf = { value: new THREE.Vector3(...ton.knopf) };
    // Flicken, Gürtel und Schnalle des Wirts nach g150-wirt-ganz-01: vorher 3-, 2- und 0,5-mal so hell wie im Bild (D1767).
    sh.uniforms.uFlicken = { value: new THREE.Vector3(...ton.flicken) };
    sh.uniforms.uLeder = { value: new THREE.Vector3(...ton.leder) };
    sh.uniforms.uMessing = { value: new THREE.Vector3(...ton.messing) };
    if (karten) {
      sh.uniforms.uScan = { value: karten.stoff };
      sh.uniforms.uJeMeterX = { value: karten.jeMeterX };
      sh.uniforms.uJeMeterY = { value: karten.jeMeterY };
      sh.uniforms.uLichtmass = { value: karten.lichtmass };
      sh.uniforms.uFaserausgleich = { value: new THREE.Vector4(FASERAUSGLEICH[0], FASERAUSGLEICH[1] * ton.faser, FASERAUSGLEICH[2], FASERAUSGLEICH[3]) };
    }
    // Ausputz R9. Die gebogene Ärmelfläche hat eine eigene Normale
    // im Binderaum. Der letzte, bereits vorhandene Formanteil gehört
    // der Kreuzhaltung. Keine weitere Textur oder Uniform je Bild.
    sh.vertexShader = sh.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          #if defined(USE_COLOR) && defined(USE_MORPHTARGETS)
          #if MORPHTARGETS_COUNT == 25
            if (abs(color.r - .52) < .001) {
              vec2 xy = (color.gb - .5) / .499;
              vec3 kreuz = vec3(xy, 1. - abs(xy.x) - abs(xy.y));
              kreuz.xy -= sign(xy) * max(0., -kreuz.z);
              objectNormal = mix(objectNormal, normalize(kreuz), morphTargetInfluences[24]);
            }
          #endif
          #endif`)
        .replace('#include <common>', `#include <common>
          varying vec2 vFaden;
          #ifndef USE_UV1
            attribute vec2 uv1;
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFaden = vec2(uv1.x, 1. - uv1.y);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uLeinen;
        uniform vec2 uLoden;
        uniform vec3 uLodenMitte, uLodenTon, uKoeper, uKnopf, uFlicken, uLeder, uMessing;
        uniform vec3 uMelierung;
        uniform float uKragen;
        varying vec2 vFaden;
        ${karten ? 'uniform sampler2DArray uScan; uniform vec4 uJeMeterX, uJeMeterY, uLichtmass, uFaserausgleich;' : ''}`)
      .replace('#include <emissivemap_fragment>', '')
      .replace('#include <color_fragment>', `
        int stoff = int(floor(texture2D(emissiveMap, vEmissiveMapUv).r * (255. / 40.) + .5));
        bool innen = false;
        bool kante = false, tasche = false, blatt = false;
        float stepp = 0., relief = 1., kragenstich = 0.;
        vec2 pixel = fwidth(vFaden);
        // COLOR_0 ist der Stoff der Innenseite. Die konstant weißen Ecken
        // des Besatzes behalten auf beiden Seiten ihren eigenen Werkstoff.
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
          innen = !gl_FrontFacing && vColor.r < .99;
          // Doppelt gelegter Wollsaum. In den schmalen Atlasinseln
          // kann das Mip bereits die Nachbarfarbe enthalten. Der eigene
          // Fadenlauf und die geometrische Normale gelten beidseitig.
          innen = innen || abs(vColor.r - .060) < .001;
          if (innen) {
            diffuseColor.rgb = vColor.rgb;
            // Linearer Rotanteil der drei GLB-Farben: .506, .016, .055.
            stoff = vColor.r > .25 ? 0 : (vColor.r < .03 ? 1 : 2);
          }
          // Die schmalen Atlasinseln treffen an einzelnen Ecken
          // Nachbarstoffe. Die Bahn bestimmt hier die Materialklasse.
          vec3 leinen = vec3(.50591,.43287,.34157);
          bool aermel = abs(vColor.r - .52) < .001;
          bool kragen = abs(vColor.r - .51) < .001;
          // D1710. Die neue Bahn ist kein Teil des alten Atlas. Das
          // Leinen im Fadenlauf lesen. G/B tragen die Abstände zu den
          // freien Kanten in m plus 10 mm (Kennung des Innenstoffes).
          vec2 naht = vColor.gb - .01;
          vec2 filterMass = max(vec2(.0001), .5 * fwidth(naht));
          if (aermel || kragen || abs(vColor.r - .50591) < .001) {
            if (innen || stoff != 0) {
              diffuseColor.rgb = leinen;
              innen = true;
            }
            stoff = 0;
            if (kragen) {
              blatt = true;
              diffuseColor.rgb = clamp(diffuseColor.rgb, .76 * leinen, 1.28 * leinen);
              relief = .32;
              if (vColor.b < .2) {
                innen = true;
                diffuseColor.rgb = leinen;
                if (vColor.b < .15) {
                  bool quer = naht.x < naht.y;
                  float breite = quer ? filterMass.x : filterMass.y;
                  float ab = abs(min(naht.x, naht.y) - .005);
                  float entlang = quer ? vFaden.y : vFaden.x;
                  float schritt = quer ? pixel.y : pixel.x;
                  // Setzung für Garn und Stichweite, 0,6 und 3,5 mm.
                  float lauf = abs(fract(entlang / .0035) - .5);
                  kragenstich = (1. - smoothstep(.0003 - breite, .0003 + breite, ab))
                    * min(1., .0006 / breite)
                    * mix(1. - smoothstep(.31, .46, lauf), .77, smoothstep(.0008, .0035, schritt));
                }
              }
            }
            if (aermel) relief = .68;
          }
          if (abs(vColor.r - .01641) < .001 && stoff != 1) {
            stoff = 1;
            innen = true;
            diffuseColor.rgb = uLodenMitte;
          }
          // D1739: Taschenleiste, wie der Besatz abgesteppt, G trägt die Abnutzung / 4.
          tasche = abs(vColor.r - .13) < .001;
          // D1767: Westenkante mit Abnutzung, ebenfalls G / 4.
          bool getragen = tasche || abs(vColor.r - .15) < .001;
          kante = getragen || abs(vColor.r - .12) < .001;
          if (kante) {
            innen = true;
            stoff = 1;
            diffuseColor.rgb = uLodenMitte * (getragen ? 4. * vColor.g * mix(vec3(1.), vec3(1.10, 1., .88), clamp(4. * vColor.g - 1., 0., 1.)) : vec3(1.));
            // Absteppung 7,5 mm vom Bruch, 4,8 mm Stichweite.
            // Über die Pixelbreite mitteln, damit der Faden in
            // größerer Entfernung in die Naht übergeht.
            float quer = abs(vFaden.y - .0075);
            float lauf = abs(fract(vFaden.x / .0048) - .5);
            float breite = max(.0001, .5 * pixel.y);
            float linie = 1. - smoothstep(.00046 - breite, .00046 + breite, quer);
            stepp = linie * min(1., .00065 / breite)
              * mix(1. - smoothstep(.27, .38, lauf), .65, smoothstep(.001, .004, pixel.x));
          }
          if (abs(vColor.r - .14) < .001) {
            innen = true;
            stoff = 3;
            vec2 uv = abs(vFaden);
            vec2 rand = min(uv, vColor.gb - uv);
            float ab = min(rand.x, rand.y);
            float laenge = rand.x < rand.y ? uv.y : uv.x;
            float faser = .5 + .32 * sin(laenge * 4800.) + .18 * sin(laenge * 7900.);
            // Auslaufende Kett- und Schussfäden auf dem letzten
            // Millimeter der Stopftuchkante. Farbe der Vorlage erhalten.
            float nah = 1. - smoothstep(.0004, .0018, max(pixel.x, pixel.y));
            float frei = 1. - smoothstep(.0003, .0017, ab);
            float deckung = smoothstep(-.0001, .00035, ab - .00125 * mix(.5, faser, nah));
            vec3 tuch = vec3(.10609,.07283,.04702);
            vec3 grund = vColor.g < .040 && vColor.b > .04
              ? uLodenMitte * uLodenTon * uLoden.x : vec3(.05525,.03968,.02763) * uKoeper;
            vec3 decklage = gl_FrontFacing ? clamp(diffuseColor.rgb, .60*tuch, 1.5*tuch) : tuch;
            decklage *= uFlicken;
            diffuseColor.rgb = mix(grund, decklage * (1. + frei * nah * (faser * 1.45 - .72)), deckung);
          }
          if (abs(vColor.r - .16) < .001) {
            innen = true;
            stoff = 5;
            diffuseColor.rgb = vec3(.48,.345,.216) * (1. - .32 * smoothstep(.00025,.001,abs(vFaden.y)));
          }
        #endif
        if (stoff == 0) diffuseColor.rgb *= uLeinen * (blatt ? uKragen : 1.);
        if (stoff == 2) diffuseColor.rgb *= uKoeper;
        if (stoff == 4) diffuseColor.rgb *= uLeder;
        if (stoff == 5) diffuseColor.rgb *= uKnopf;
        if (stoff == 6) diffuseColor.rgb *= uMessing;
        if (stoff == 1) {
          // Nur die 5–50-mm-Melierung halbieren, vor den Scanfasern.
          diffuseColor.rgb = mix(uLodenMitte, diffuseColor.rgb, uMelierung.x) * uLodenTon * uLoden.x;
        }
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (innen) {
          normal = nonPerturbedNormal;
          roughnessFactor = stoff == 0 ? .90 : (stoff == 1 ? .93 : .91);
        }
        normal = normalize(mix(nonPerturbedNormal, normal, relief));
        ${karten ? SCAN : ''}
        if (kante) {
          float schatten = tasche ? 0. : smoothstep(.008,.0105,vFaden.y);
          float wulst = 1. - smoothstep(.001,.006,abs(vFaden.y-.003));
          diffuseColor.rgb *= .82 + .40 * wulst - .31 * schatten;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.108,.094,.064), .78 * (tasche ? .8 : uMelierung.z) * stepp);
        }
        if (stoff == 0) {
          diffuseColor.rgb *= 1. - .31 * kragenstich;
          roughnessFactor = clamp(roughnessFactor, .85, .95);
        }
        metalnessFactor = stoff == 6 ? 1. : 0.;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (stoff == 1) reflectedLight.indirectDiffuse *= uLoden.y;
        if (stoff == 1 || stoff == 2) {
          // Flaum nach D1406 als Näherung. Das kosinusgewichtete Mittel von (1−cos θ)³
          // über die Halbkugel ist 1/10. Die Umverteilung erhält den diffusen Lichtstrom.
          float saum = 1. - saturate(dot(normal, geometryViewDir));
          float flaum = (1. + 1.1 * saum * saum * saum) / 1.11;
          reflectedLight.directDiffuse *= flaum;
          reflectedLight.indirectDiffuse *= flaum;${achsel ? `
          // D1844: Der Arm verdeckt auch den Glanz der Westenseite. G ist der verbleibende Anteil am Grundgrün.
          if (stoff == 1 && abs(vColor.r - .01641) < .001) {
            float licht = min(1., vColor.g / uLodenMitte.g);
            reflectedLight.directDiffuse *= licht; reflectedLight.indirectDiffuse *= licht;
            reflectedLight.directSpecular *= licht; reflectedLight.indirectSpecular *= licht;
          }` : ''}
        }`)
      // Die Verdeckung des Atlas gilt nur für die beim Backen sichtbare
      // Außenfläche. Auf beweglichem Leinen bis 30 % (Setzung), weil sich
      // der Abstand zum Steg und zur Weste beim Anziehen geändert hat.
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace(
        'aoMapIntensity', '(aoMapIntensity * (innen ? 0. : gl_FrontFacing ? (stoff == 0 ? .30 : 1.) : 0.))'));
  };
  mat.needsUpdate = true;
  const scans: Scans | undefined = mat.userData.scans ?? (SCHNEIDER_AN ? SCHNEIDER_SCANS : undefined);
  if (scans) vorbereitet.set(mat, lade(scans).then(satz => {
    if (!satz) return null;
    karten = satz;
    mat.needsUpdate = true;
    return satz.stoff;
  }));
}
