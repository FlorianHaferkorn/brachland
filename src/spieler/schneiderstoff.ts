/** D1690 · Gemeinsames Material für Hemd, Weste, Hose und Besatz. Stiefel behalten den Lagenstoff. */
import * as THREE from 'three';
import { STOFFLICHT } from './lagenstoff.js';

export const schneiderGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('schneider') === '1';
export const SCHNEIDER_AN = typeof location !== 'undefined' && schneiderGewaehlt(location.search);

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
    vec2 g = 2. * r.gb - 1.;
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
export function schneiderShader(mat: THREE.MeshStandardMaterial, lade = ladeScans): void {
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
  mat.customProgramCacheKey = () => karten ? 'schneider-v6-scan' : 'schneider-v6';
  mat.onBeforeCompile = sh => {
    sh.uniforms.uLeinen = { value: new THREE.Vector3(...LEINEN_ABGLEICH) };
    sh.uniforms.uLoden = { value: new THREE.Vector2(loden, himmel) };
    sh.uniforms.uLodenMitte = { value: new THREE.Vector3(...LODEN) };
    sh.uniforms.uLodenTon = { value: new THREE.Vector3(...LODEN_ABGLEICH) };
    sh.uniforms.uKoeper = { value: new THREE.Vector3(...KOEPER_ABGLEICH) };
    if (karten) {
      sh.uniforms.uScan = { value: karten.stoff };
      sh.uniforms.uJeMeterX = { value: karten.jeMeterX };
      sh.uniforms.uJeMeterY = { value: karten.jeMeterY };
      sh.uniforms.uLichtmass = { value: karten.lichtmass };
      sh.uniforms.uFaserausgleich = { value: new THREE.Vector4(...FASERAUSGLEICH) };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec2 vFaden;
          #ifndef USE_UV1
            attribute vec2 uv1;
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFaden = vec2(uv1.x, 1. - uv1.y);`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uLeinen;
        uniform vec2 uLoden;
        uniform vec3 uLodenMitte, uLodenTon, uKoeper;
        ${karten ? 'varying vec2 vFaden; uniform sampler2DArray uScan; uniform vec4 uJeMeterX, uJeMeterY, uLichtmass, uFaserausgleich;' : ''}`)
      .replace('#include <emissivemap_fragment>', '')
      .replace('#include <color_fragment>', `
        int stoff = int(floor(texture2D(emissiveMap, vEmissiveMapUv).r * (255. / 40.) + .5));
        bool innen = false;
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
        #endif
        if (stoff == 0) diffuseColor.rgb *= uLeinen;
        if (stoff == 2) diffuseColor.rgb *= uKoeper;
        if (stoff == 1) {
          // Nur die 5–50-mm-Melierung halbieren, vor den Scanfasern.
          diffuseColor.rgb = mix(uLodenMitte, diffuseColor.rgb, .5) * uLodenTon * uLoden.x;
        }
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (innen) {
          normal = nonPerturbedNormal;
          roughnessFactor = stoff == 0 ? .90 : (stoff == 1 ? .93 : .91);
        }
        ${karten ? SCAN : ''}
        if (stoff == 0) roughnessFactor = clamp(roughnessFactor, .85, .95);
        metalnessFactor = stoff == 6 ? 1. : 0.;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (stoff == 1) reflectedLight.indirectDiffuse *= uLoden.y;
        if (stoff == 1 || stoff == 2) {
          // Flaum nach D1406 als Näherung. Das kosinusgewichtete Mittel von (1−cos θ)³
          // über die Halbkugel ist 1/10. Die Umverteilung erhält den diffusen Lichtstrom.
          float saum = 1. - saturate(dot(normal, geometryViewDir));
          float flaum = (1. + 1.1 * saum * saum * saum) / 1.11;
          reflectedLight.directDiffuse *= flaum;
          reflectedLight.indirectDiffuse *= flaum;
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
