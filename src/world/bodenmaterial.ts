/**
 * BRACHLAND — Bodenmaterial mit prozeduraler Oberflächenvariation
 *
 * Das Problem: Der Boden ist Vertex-Farbe je Dreieck. Bei LOD0 sind das 2-m-Quads,
 * darüber 4, 8, 16 m — Flächen, die als Flächen lesen. Ohne Textur fehlt genau die
 * Ebene zwischen „Geometrie" und „Farbe", auf der ein Auge Oberfläche erkennt.
 *
 * Die Lösung greift ADR-0002 nicht an. „Keine Texturen" heißt dort: keine
 * Textur-*Assets* — wegen des 60-MB-Offline-Budgets und weil Texturen einen
 * Art-Stil erzwingen, den ein Solo-Projekt nicht durchhält. Rauschen im Shader
 * kostet **null Bytes** und wird aus der Weltposition berechnet, ist also über
 * Kachelgrenzen und LOD-Stufen hinweg stabil.
 *
 * Zwei Oktaven mit Absicht:
 * - fein (~1,4 m): bricht die einzelne Fläche auf, wirkt nur im Nahbereich
 * - grob (~9 m): Flecken, die auch auf Entfernung Struktur geben und die
 *   Kachelgrenzen optisch übertönen
 */
import { mitSpurrelief, type Spuruniformen } from './spurnetz.js';
import { FELDWEG_FERNE_GLSL } from './feldwegrelief.js';
import { ORTSPARAMETER } from '../spiel/zielort.js';
import { BACHFEIN, bachstand } from '../spiel/bachfein.js';
import { WILDBACH_AN, BERGWIESE_AN, GRASFERN_AN, BACHPLATZ_AN, BODENLICHT_AN, STAUBECKEN_AN, WEHRBETT_AN, BODENSCAN_AN, BODENVERBUND_AN, BOESCHUNG_AN, GELAENDEBILD_AN } from './echt.js';
import { WIESE_UNVERAENDERT } from './bergwiese.js';
import { WEHRZIEL_AN } from './echt.js';
import { schlammwegGlsl, WEHRGRUND } from './wehrstimmung.js';
import { mitLiegeschatten, BLATT_GLSL, BLATTFREI, WIESENBILD_GLSL } from './grasfluss.js';
import * as THREE from 'three';
import { BAUWERKE } from './bauwerke.js';
import { ladeBild } from './bildspeicher.js';
import { DORFBODEN_AN, DORFBODEN_NORMALE, DORFBODEN_PARS, DORFBODEN_SCAN, dorfboden } from './dorfboden.js';
import { auswaschungGlsl, abflussUhr } from './hausabfluss.js';
import { HIMMEL_UNIFORM } from './windmaterial.js';
import { hofTextur, kiesSchichten, hofUniforms, HOF_BODEN_PARS, HOF_BODEN_FARBE, HOF_BODEN_NORMAL } from './hofmaterial.js';
import { HOF_UNIFORM } from './hofplatz.js';
import HOF_KIES from '../../public/material/hof-kies.json';
import { PALETTE } from './palette.js';
import { WIESENBEREICH_GLSL, wiesenKontaktGlsl, WIESENWUCHS_GLSL, type Wiesenbereich } from './wiesenbereich.js';
import { MILBINGERDETAIL_AN, MILBINGERSUBSTANZ_AN, WEHRUFER_AN, WELTLOOK_AN } from './echt.js';
import { OBERFLAECHEN_GLSL } from './oberflaechen.js';
import { BODEN_POM_AN, BODEN_POM_GLSL, BODEN_POM_LICHT_GLSL, BODEN_POM_PARS, FELS_POM_GLSL, FELS_POM_PARS } from './bodenpom.js';
import { BODENFEIN_AN, BODEN_POM_SCHATTEN_AN, FELS_POM_AN } from './echt.js';
import { GEWAESSER_ECHT, GRAS_ECHT, GRAS_VIEL, HOF_AN, HOFFERNE_AN, HOFKRAUT_AN, HAUSAUSBAU_AN, HOF_BODEN_AN, HOF_GRAS_AN, HOF_ORTSALTERUNG_AN, HOF_ZIELTREUE_AN, HOF_VERFALLVERLAUF_AN } from './echt.js';

/**
 * Himmelsanteil des Geländes um ein Set-Piece (D171, `tools/himmelboden.ts`): ein Raster von
 * 0,5 m, als Datentextur. Ein Slot — die Set-Pieces liegen über 1,5 km auseinander, sichtbar ist
 * immer höchstens eins. Ausserhalb des Rahmens (und ohne Raster) ist der Faktor 1.
 */
const LEER = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
LEER.needsUpdate = true;
export const BODEN_HIMMEL = {
  karte: { value: LEER as THREE.Texture },
  /** x0, z0, 1/Breite, 1/Tiefe in Weltmetern; Breite 0 heisst: aus. */
  rahmen: { value: new THREE.Vector4(0, 0, 0, 0) },
};
let bodenHimmelName: string | null = null;

/** Raster des Set-Pieces `name` laden (oder mit `null` abschalten). Mehrfachaufruf ist billig. */
export function setzeBodenHimmel(name: string | null): void {
  if (name === bodenHimmelName) return;
  bodenHimmelName = name;
  if (!name) { BODEN_HIMMEL.rahmen.value.set(0, 0, 0, 0); return; }
  Promise.all([
    fetch(`/bauten/${name}-himmel.json`).then(r => (r.ok ? r.json() : Promise.reject(r.status))),
    fetch(`/bauten/${name}-himmel.bin`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
  ]).then(([m, bin]: [{ x0: number; z0: number; schritt: number; breite: number; tiefe: number }, ArrayBuffer]) => {
    if (bodenHimmelName !== name) return;
    const t = new THREE.DataTexture(new Uint8Array(bin), m.breite, m.tiefe, THREE.RedFormat, THREE.UnsignedByteType);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    const alt = BODEN_HIMMEL.karte.value;
    BODEN_HIMMEL.karte.value = t;
    if (alt !== LEER) alt.dispose();
    BODEN_HIMMEL.rahmen.value.set(m.x0, m.z0, 1 / (m.breite * m.schritt), 1 / (m.tiefe * m.schritt));
  }).catch(() => { /* kein Raster: Faktor 1 */ });
}

const HIMMEL_GLSL = /* glsl */ `
  // D171: Fülllicht dämpfen, wo Mauern und Kronen den Himmel verdecken. Zum Rand hin auf 1,
  // damit der Rahmen im Bild keine Kante zeichnet.
  if (uBodenRahmen.z > 0.0) {
    vec2 uvH = (vWeltPos.xz - uBodenRahmen.xy) * uBodenRahmen.zw;
    if (uvH.x > 0.0 && uvH.x < 1.0 && uvH.y > 0.0 && uvH.y < 1.0) {
      float kante = smoothstep(0.0, 0.03, min(min(uvH.x, 1.0 - uvH.x), min(uvH.y, 1.0 - uvH.y)));
      float sicht = mix(1.0, texture2D(uBodenHimmel, uvH).r, kante);
      reflectedLight.indirectDiffuse *= mix(1.0, sicht, uHimmel);
    }
  }
`;

export const BODENRAUSCHEN_GLSL = /* glsl */ `
float bodenHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float bodenRauschen(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = bodenHash(i);
  float b = bodenHash(i + vec2(1.0, 0.0));
  float c = bodenHash(i + vec2(0.0, 1.0));
  float d = bodenHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

/**
 * D216: Moos am Waldboden. Der Wald trug dieselbe Bodenvariation wie die Wiese; im Bild las er sich
 * als grüner Teppich ohne Unterschied. Moos sitzt in Polstern (Rauschen ~4 m und ~1,3 m), satter und
 * dunkler als der Boden, nur dort, wo die Bodenfarbe Wald ist (Abstand zur Biomfarbe — die Kachel
 * mischt Biome weich, D162, also läuft das Moos am Waldrand mit aus) und nicht am Steilhang.
 */
const WUCHS_GLSL = /* glsl */ `
  float imWald = 1.0 - smoothstep(0.015, 0.06, distance(diffuseColor.rgb, uWaldTon));
  ${BODENVERBUND_AN ? `
  // Das feine Feld läuft schräg durch das gröbere. Beide laufen zum
  // feuchten Hangfuß aus und bleiben über Kachelgrenzen hinweg ortsfest.
  vec2 bodenOrt = vWeltPos.xz;
  float grob = bodenRauschen(mat2(.071, -.13, .045, .12) * bodenOrt);
  float fein = bodenRauschen(mat2(.48, .23, -.28, .75) * bodenOrt + grob * 1.4);
  ` : ''}
  {
    float flach = smoothstep(0.75, 0.9, vWeltNormal.y);
    ${BODENVERBUND_AN ? `
    float polster = .54 * grob + .46 * fein + .26 * vNass;
    float moos = smoothstep(.34, .76, polster) * imWald * flach;
    vec3 moosTon = uMoos * (.86 + fein * .26);
    ` : `
    float polster = bodenRauschen(vWeltPos.xz * 0.25) * 0.65 + bodenRauschen(vWeltPos.xz * 0.77 + 9.1) * 0.35;
    float moos = smoothstep(0.45, 0.62, polster) * imWald * flach;
    vec3 moosTon = uMoos * (0.85 + bodenRauschen(vWeltPos.xz * 2.3) * 0.3);
    `}
    diffuseColor.rgb = mix(diffuseColor.rgb, moosTon, moos * 0.75);
    // Nadelstreu zwischen den Polstern: etwas brauner als der Biomton.
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 0.95, 0.8), imWald * (1.0 - moos) * 0.5);
  }
`;

const VARIATION_GLSL = /* glsl */ `
  ${BODENVERBUND_AN ? '' : `
  float fein = bodenRauschen(vWeltPos.xz * 0.72);
  float grob = bodenRauschen(vWeltPos.xz * 0.115);`}

  // Helligkeit: fein bricht die Fläche, grob macht Flecken über größere Strecken.
  float helligkeit = 1.0 + (fein - 0.5) * 0.26 + (grob - 0.5) * 0.20;
  diffuseColor.rgb *= helligkeit;

  // Trockene Kuppen leicht ins Ockerfarbene, feuchte Senken ins Grüne.
  // Sehr zurückhaltend — der Biom-Farbton soll führen, nicht das Rauschen.
  vec3 trocken = vec3(1.06, 1.01, 0.88);
  vec3 feucht  = vec3(0.94, 1.03, 0.95);
  diffuseColor.rgb *= mix(feucht, trocken, grob);
`;

/**
 * D201: Fels an steilen Hängen, Schutt am Übergang. Bisher trug nur die Biomfarbe des Höhenrasters
 * den Hang — ein 35°-Hang im Wald war so grün wie der Talboden. Gesteuert über die **Weltnormale**
 * (seit D201 glatt aus dem Höhenfeld) mit verrauschter Schwelle, damit die Grenze keine Höhenlinie
 * zeichnet. Farben aus der Palette (`fels.b`, `fels.schutt`), nicht im Shader erfunden.
 */
/**
 * D223: Gescannte Bodenschichten (Poly Haven, CC0, Rob Tuytel; Herkunft in `assets/HERKUNFT.md`,
 * gepackt von 2K auf 1K). Ersetzt die Detailnormalen aus D206. Vier Schichten: Wiese
 * (`forrest_ground_01`), Waldboden (`forest_leaves_02`), Schutt (`rocks_ground_01`), Fels
 * (`mossy_rock`, triplanar). Je Schicht zwei Bilder:
 *
 * - `*-farbe.webp`: RGB ist **Modulation**, nicht Farbe — linear durch den Mittelwert des Scans
 *   geteilt, Mittel 0,5, linear gespeichert (als Wurzel
 *   gespeichert mitteln die Mipmaps die Wurzel, und die Ferne wird dunkler). Der Farbton kommt weiter aus Palette und Biom
 *   (Art Direction, ADR-0012), der Scan liefert Hell/Dunkel und Farbwechsel innerhalb davon.
 *   A ist die Höhe des Scans: Die Schichten mischen über sie (Steine ragen aus dem Schutt,
 *   Moos aus dem Laub), nicht über eine weiche Rampe.
 * - `*-normal.webp`: Normalen im OpenGL-Format.
 *
 * Gegen das Kachelmuster wird jede ebene Schicht zweimal gelesen (zweite Lage gedreht und
 * versetzt) und über Rauschen gewechselt. Bis die Bilder geladen sind, liegen neutrale Pixel
 * in den Slots — dann ändert sich nichts.
 */
const FLACH = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
FLACH.needsUpdate = true;
/** Modulation 1,0 (gespeichert 0,5) und mittlere Höhe. */
const NEUTRAL = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
NEUTRAL.needsUpdate = true;

const SCHICHTEN = ['wiese', 'grasnarbe', 'waldboden', 'schutt', 'fels'] as const;
type Schicht = typeof SCHICHTEN[number];
const SCAN = Object.fromEntries(SCHICHTEN.map(n => [n, {
  farbe: { value: NEUTRAL as THREE.Texture },
  normal: { value: FLACH as THREE.Texture },
}])) as Record<Schicht, { farbe: { value: THREE.Texture }; normal: { value: THREE.Texture } }>;
/** Auch die eingesunkenen Nutzbeete verwenden den gemeinsamen Lauberde-Scan. */
export const LAUBERDE_SCAN = SCAN.waldboden.farbe;
const geladeneSchichten = new Set<Schicht>();
// Im Albedo-Slot liegt lineare Reflexion, im alten Wiesenslot eine normierte Modulation.
const narbenGrund = new THREE.DataTexture(new Uint8Array([21, 13, 2, 128]), 1, 1);
narbenGrund.needsUpdate = true;
SCAN.grasnarbe.farbe.value = narbenGrund;

/** `?detail=0` schaltet die Scans ab — Vergleichsschalter (D206, seit D223 für alle Schichten). */
const DETAIL_AUS: boolean = (() => {
  if (typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('detail') === '0';
})();

function ladeScans(wiese: 'wiese' | 'grasnarbe'): void {
  if (DETAIL_AUS || typeof document === 'undefined') return;
  for (const n of [wiese, 'waldboden', 'schutt', 'fels'] as const) {
    if (geladeneSchichten.has(n)) continue;
    geladeneSchichten.add(n);
    for (const art of ['farbe', 'normal'] as const)
      ladeBild(`/material/${n}-${art}.webp`, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = n === 'grasnarbe' && art === 'farbe' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = 8;
        SCAN[n][art].value = t;
      });
  }
}

/**
 * D742: Feinzeichnung für gebackene Ortsböden. Ein Texel deckt dort 3 cm; auf Kniehöhe wurde der Boden zur Wolke.
 * Dieselben Bodenscans wie im Gelände legen Laub, Krume und Moos darüber. Ihre Karten sind Modulationen mit Mittel 0,5,
 * deshalb bleibt der gebackene Farbton, und in der Ferne läuft die Zeichnung über die Mip-Stufen aus.
 */
export function zielbodenfein(m: THREE.MeshStandardMaterial) {
  if (DETAIL_AUS || !BODENFEIN_AN) return;
  ladeScans(GRASNARBE_AN ? 'grasnarbe' : 'wiese');
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-fein';
  m.onBeforeCompile = (shader, renderer) => {
    vorher.call(m, shader, renderer);
    shader.uniforms.uFeinLaub = SCAN.waldboden.farbe; shader.uniforms.uFeinLaubN = SCAN.waldboden.normal;
    shader.uniforms.uFeinKrume = SCAN.schutt.farbe; shader.uniforms.uFeinKrumeN = SCAN.schutt.normal;
    shader.fragmentShader = 'uniform sampler2D uFeinLaub, uFeinLaubN, uFeinKrume, uFeinKrumeN;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 feinOrt = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz;
        float feinNah = 1. - smoothstep(9., 24., length(vViewPosition));
        // Grüne und dunkle Stellen tragen Laub und Moos, helle trockene Krume.
        float feinTon = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        float feinKrume = smoothstep(.05, .11, feinTon) * (1. - smoothstep(-.01, .02, diffuseColor.g - diffuseColor.r));
        feinKrume = smoothstep(.2, .8, feinKrume);
        vec2 feinA = feinOrt / 1.9, feinB = mat2(.80, .60, -.60, .80) * feinOrt / 1.35;
        // Feste Mip-Stufe aus dem mittleren Fussabdruck: Die geteilten Scans filtern achtfach anisotrop, das kostete am
        // flach gesehenen Boden über 3 ms je Bild. Die Zeichnung läuft in der Ferne ohnehin aus.
        vec2 feinX = dFdx(feinOrt), feinY = dFdy(feinOrt);
        float feinLod = .25 * log2(max(dot(feinX, feinX) * dot(feinY, feinY), 1e-20)) + log2(float(textureSize(uFeinLaub, 0).x)) + .3;
        float feinLodA = feinLod - .93, feinLodB = feinLod - .43;
        vec3 feinMod = vec3(1.); vec2 feinN = vec2(0.);
        // Gelesen wird nur, was sichtbar beiträgt: nah und in der jeweils herrschenden Schicht.
        if (feinNah > .01) {
          vec3 modA = vec3(0.), modB = vec3(0.); vec2 nA = vec2(0.), nB = vec2(0.);
          if (feinKrume < .95) { modA = textureLod(uFeinLaub, feinA, feinLodA).rgb; nA = textureLod(uFeinLaubN, feinA, feinLodA).xy * 2. - 1.; }
          if (feinKrume > .05) { modB = textureLod(uFeinKrume, feinB, feinLodB).rgb; nB = transpose(mat2(.80, .60, -.60, .80)) * (textureLod(uFeinKrumeN, feinB, feinLodB).xy * 2. - 1.); }
          feinMod = mix(modA, modB, feinKrume) * 2.; feinN = mix(nA, nB, feinKrume);
        }
        diffuseColor.rgb *= mix(vec3(1.), feinMod, .85 * feinNah);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * vec3(feinN.x, 0., feinN.y) * .9 * feinNah);`);
  };
}

/** D566. Weltmaß statt der winzigen UV-Inseln im gebackenen Uferatlas.
 * Derselbe Felsscan wie am Hang, hier in kleineren Aufschlüssen. */
export function uferstein(m: THREE.MeshStandardMaterial) {
  if (DETAIL_AUS) return;
  ladeScans(GRASNARBE_AN ? 'grasnarbe' : 'wiese');
  m.normalMap = null;
  m.map = null;
  m.roughnessMap = null;
  m.metalnessMap = null;
  m.roughness = .89;
  m.color.set('#807568');
  m.customProgramCacheKey = () => 'uferstein-1';
  m.onBeforeCompile = shader => {
    shader.uniforms.uFelsFarbe = SCAN.fels.farbe;
    shader.uniforms.uFelsNormal = SCAN.fels.normal;
    shader.fragmentShader = 'uniform sampler2D uFelsFarbe, uFelsNormal;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 steinP = (cameraPosition - vViewPosition * mat3(viewMatrix)) / 1.65;
        vec3 steinN = inverseTransformDirection(normalize(vNormal), viewMatrix);
        vec3 achsen = pow(abs(steinN), vec3(4.));
        achsen /= dot(achsen, vec3(1.));
        vec4 fels = texture2D(uFelsFarbe, steinP.zy) * achsen.x
          + texture2D(uFelsFarbe, steinP.xz) * achsen.y
          + texture2D(uFelsFarbe, steinP.xy) * achsen.z;
        diffuseColor.rgb *= mix(vec3(1.), fels.rgb * 2., .77);
        diffuseColor.rgb *= .79 + .21 * max(steinN.y, 0.);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec2 nx = texture2D(uFelsNormal, steinP.zy).xy * 2. - 1.;
        vec2 ny = texture2D(uFelsNormal, steinP.xz).xy * 2. - 1.;
        vec2 nz = texture2D(uFelsNormal, steinP.xy).xy * 2. - 1.;
        vec3 relief = vec3(0., nx.yx) * achsen.x + vec3(ny.x, 0., ny.y) * achsen.y + vec3(nz, 0.) * achsen.z;
        normal = normalize(normal + mat3(viewMatrix) * (relief - steinN * dot(steinN, relief)) * .82);
      `);
  };
}

const FLECK_GLSL = /* glsl */ `
      float tonwurf(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float tonfeld(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(tonwurf(i), tonwurf(i + vec3(1,0,0)), f.x), mix(tonwurf(i + vec3(0,1,0)), tonwurf(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(tonwurf(i + vec3(0,0,1)), tonwurf(i + vec3(1,0,1)), f.x), mix(tonwurf(i + vec3(0,1,1)), tonwurf(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

/** D755: Gebackene Felsen der Felsmulde tragen 1024 Bildpunkte auf mehreren Metern und verwaschen aus der Nähe.
 * Der Fels-Scan legt Korn und Risse darüber, die gebackene Farbe mit Flechten und Moos bleibt. */
export function felskorn(m: THREE.MeshStandardMaterial, rot = false) {
  if (DETAIL_AUS) return;
  ladeScans(GRASNARBE_AN ? 'grasnarbe' : 'wiese');
  m.customProgramCacheKey = () => 'felskorn-755h' + (rot ? '-rot' : '');
  m.onBeforeCompile = shader => {
    shader.uniforms.uFelsFarbe = SCAN.fels.farbe;
    shader.uniforms.uFelsNormal = SCAN.fels.normal;
    shader.fragmentShader = 'uniform sampler2D uFelsFarbe, uFelsNormal;\n' + FLECK_GLSL + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        // Ganze Kacheln abziehen: Bei 800 m Abstand zum Nullpunkt fehlen der Texturlage sonst Nachkommastellen.
        vec3 steinP = ((cameraPosition - 1.1 * floor(cameraPosition / 1.1)) - vViewPosition * mat3(viewMatrix)) / 1.1;
        vec3 steinN = inverseTransformDirection(normalize(vNormal), viewMatrix);
        vec3 achsen = pow(abs(steinN), vec3(4.));
        achsen /= dot(achsen, vec3(1.));
        // Meist trägt eine Achse fast alles. Schwache Achsen zu überspringen spart rund die Hälfte der Texturzugriffe.
        achsen = max(achsen - .08, 0.); achsen /= dot(achsen, vec3(1.));
        vec3 steinDx = dFdx(steinP), steinDy = dFdy(steinP), korn = vec3(0.);
        if (achsen.x > 0.) korn += textureGrad(uFelsFarbe, steinP.zy, steinDx.zy, steinDy.zy).rgb * achsen.x;
        if (achsen.y > 0.) korn += textureGrad(uFelsFarbe, steinP.xz, steinDx.xz, steinDy.xz).rgb * achsen.y;
        if (achsen.z > 0.) korn += textureGrad(uFelsFarbe, steinP.xy, steinDx.xy, steinDy.xy).rgb * achsen.z;
        // Die gebackene Farbe trägt Schatten in sich, das Ortslicht gibt sie ein zweites Mal dazu. Halbe Spreizung um den Mittelton.
        float felston = max(dot(diffuseColor.rgb, vec3(.3, .59, .11)), .004);
        diffuseColor.rgb = mix(vec3(felston) * ${rot ? 'vec3(1.58, .87, .81)' : 'vec3(1.22, .97, .78)'}, diffuseColor.rgb, ${rot ? '.45' : '.7'}) * pow(felston / .13, -.5);
        diffuseColor.rgb *= mix(vec3(1.), korn * 3.2, .5);
        // Schichtung: Das Rauschen ist quer zur Lagerung gestaucht. Vorn liegt die Bank schräg und trägt helle Kalkadern,
        // die übrigen Blöcke zeigen feine, fast waagrechte Lagen.
        vec3 felsort = (cameraPosition - vec3(-800., 455., 600.)) - vViewPosition * mat3(viewMatrix);
        const vec3 bank = ${rot ? 'vec3(.46, .82, -.34)' : 'vec3(.05, .995, .08)'};
        float quer = dot(felsort, bank);
        float duenn = tonfeld(felsort * 4.3 + bank * quer * ${rot ? '34.' : '46.'});
        ${rot ? `// Adern sind die schmalen Grate des Rauschens, dazu Krustenflechten in kleinen hellen Flecken.
        vec3 zug = felsort * 2.1 + bank * quer * 8. + 1.4 * tonfeld(felsort * 1.2);
        float grat = 1. - abs(2. * tonfeld(zug) - 1.), feingrat = 1. - abs(2. * tonfeld(zug * 2.6 + 3.) - 1.);
        float hellung = max(smoothstep(.88, .98, grat), .75 * smoothstep(.86, .97, feingrat)) * smoothstep(.30, .62, tonfeld(felsort * 2.3 + 11.));
        hellung = max(hellung, .8 * smoothstep(.58, .70, tonfeld(felsort * 24.)) * smoothstep(.46, .64, tonfeld(felsort * 1.6 + 19.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.29, .27, .25) * (.5 + 1.8 * korn.g), .48 * hellung);`
          : `float lagen = tonfeld(felsort * 1.7 + bank * quer * 15.);
        diffuseColor.rgb *= vec3(1.30, 1.27, 1.25) * mix(.66, 1.42, .5 * lagen + .5 * duenn);`}
        // Moos sitzt oben, wo Regen und Laub liegen bleiben, mit ausgefranstem Rand.
        float moos = smoothstep(${rot ? '.625, .70' : '.70, .80'}, .55 * steinN.y + .34 * tonfeld(felsort * 1.4 + 7.) + .16 * duenn);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.066, .078, .021) * (.40 + 2.4 * korn.g), .88 * moos);
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 kx = vec2(0.), ky = vec2(0.), kz = vec2(0.);
        if (achsen.x > 0.) kx = textureGrad(uFelsNormal, steinP.zy, steinDx.zy, steinDy.zy).xy * 2. - 1.;
        if (achsen.y > 0.) ky = textureGrad(uFelsNormal, steinP.xz, steinDx.xz, steinDy.xz).xy * 2. - 1.;
        if (achsen.z > 0.) kz = textureGrad(uFelsNormal, steinP.xy, steinDx.xy, steinDy.xy).xy * 2. - 1.;
        vec3 kornrelief = vec3(0., kx.yx) * achsen.x + vec3(ky.x, 0., ky.y) * achsen.y + vec3(kz, 0.) * achsen.z;
        normal = normalize(normal + mat3(viewMatrix) * (kornrelief - steinN * dot(steinN, kornrelief)) * .7);
      `);
  };
}

/**
 * D755: three.js dreht die fünf Schattenproben je Bildpunkt gegeneinander. Unter dichtem Laub liegt ein ganzer Fels im
 * Halbschatten, und die Drehung stand dort als Gitter mit zwei Bildpunkten Weite auf dem Stein. Hier dreht sich nichts.
 */
export function ruhigerSchatten(m: THREE.MeshStandardMaterial) {
  const rauschen = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;';
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (!chunk.includes(rauschen)) throw Error('Schattenfilter: three.js hat die Drehung der Proben umbenannt');
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-ruhig';
  m.onBeforeCompile = (shader, renderer) => {
    vorher.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', () => chunk.replaceAll(rauschen, 'float phi = 1.1;'));
  };
}

/** D755: Bruchsteine einer Mauer stammen aus mehreren Lagen: Jeder Fleck von etwa Steingröße bekommt einen eigenen warmen oder kühlen Ton. */
export function mauerton(m: THREE.MeshStandardMaterial, achse: THREE.Vector3) {
  m.customProgramCacheKey = () => 'mauerton-755c';
  m.onBeforeCompile = shader => {
    shader.uniforms.uMauerachse = { value: achse };
    shader.fragmentShader = `
      uniform vec3 uMauerachse;
      ${FLECK_GLSL}
    ` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 mauerP = cameraPosition - vViewPosition * mat3(viewMatrix);
      float einzel = tonfeld(mauerP * vec3(3.1, 5.6, 3.1)), lage = tonfeld(mauerP * .8);
      diffuseColor.rgb *= mix(vec3(.80, .82, .86), vec3(1.24, 1.13, .98), smoothstep(.22, .78, .62 * einzel + .38 * lage));
      // Mörtelfugen sind im Bild dunkel gebacken; ein Teil davon ist Schatten, den das Ortslicht noch einmal gibt.
      float mauerhell = max(dot(diffuseColor.rgb, vec3(.3, .59, .11)), .004);
      // Wo der Mörtel noch steht, sind die Fugen flach und hell; wo er fehlt, bleiben sie tief.
      float moertel = smoothstep(.35, .68, .55 * lage + .45 * tonfeld(mauerP * vec3(1.9, 2.7, 1.9) + 5.));
      diffuseColor.rgb *= pow(mauerhell / .16, mix(-.02, -.42, moertel));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // Die gebackene Normale gleicht die Facetten des ausgedünnten Netzes aus und braucht dafür ihre volle Stärke. Zu tief
      // stehen die Fugen trotzdem; deshalb rückt das fertige Relief ein Stück zur Wandebene.
      float zurWand = dot(inverseTransformDirection(normal, viewMatrix), uMauerachse);
      normal = normalize(mix(normal, sign(zurWand) * (viewMatrix * vec4(uMauerachse, 0.)).xyz, mix(.22, .66, moertel) * smoothstep(.15, .6, abs(zurWand))));
      `);
  };
}

/** Waagrechte Richtung, in die eine Mauer schaut: Hauptachse ihrer Normalen (Vorder- und Rückseite zählen gleich). */
export function wandachse(g: THREE.BufferGeometry, lage: THREE.Matrix4): THREE.Vector3 {
  const n = g.getAttribute('normal'), v = new THREE.Vector3();
  let xx = 0, zz = 0, xz = 0;
  for (let i = 0; i < n.count; i += 3) { v.fromBufferAttribute(n, i).transformDirection(lage); xx += v.x * v.x; zz += v.z * v.z; xz += v.x * v.z; }
  const w = .5 * Math.atan2(2 * xz, xx - zz);
  return new THREE.Vector3(Math.cos(w), 0, Math.sin(w));
}

export const GRASNARBE_AN = (WELTLOOK_AN || WEHRUFER_AN) && !DETAIL_AUS;
export const GRASNARBEN_ALBEDO = SCAN.grasnarbe.farbe;

/** Das Gelände und die Grashälse lesen dieselbe 2-m-Aufnahme in Weltkoordinaten. */
export const BODENSCAN_LAGE_GLSL = /* glsl */ `
const mat2 SCAN_DREH = mat2(0.6, -0.8, 0.8, 0.6);
vec2 scanZweit(vec2 uv) { return SCAN_DREH * uv + vec2(0.37, 0.71); }
float scanMischung(vec2 ort) { return smoothstep(.38, .62, bodenRauschen(ort * .07 + 3.3)); }
vec3 narbenWurzelton(vec3 albedo) { return albedo * vec3(1.09, 1.23, 1.16); }
`;

/** D732: `?normalgrad=1` liest die Bodennormalen wie früher mit eigenen Ableitungen (Vergleich). */
const NORMALE_GRAD = ORTSPARAMETER.get('normalgrad') === '1';
const NORMALE_A = NORMALE_GRAD ? 'textureGrad(t, uv, ax, ay)' : 'texture2D(t, uv)';
const NORMALE_B = NORMALE_GRAD ? 'textureGrad(t, zweit, bx, by)' : 'texture2D(t, zweit)';

const SCAN_PARS_GLSL = /* glsl */ `
uniform sampler2D uWieseFarbe;
uniform sampler2D uWieseNormal;
uniform sampler2D uWaldbodenFarbe;
uniform sampler2D uWaldbodenNormal;
uniform sampler2D uSchuttFarbe;
uniform sampler2D uSchuttNormal;
uniform sampler2D uFelsFarbe;
${DORFBODEN_PARS}

${BODENSCAN_LAGE_GLSL}

vec4 scanLesen(sampler2D t, vec2 uv, float wechsel, bool lesen) {
  vec2 zweit = scanZweit(uv);
  vec2 ax = dFdx(uv), ay = dFdy(uv), bx = dFdx(zweit), by = dFdy(zweit);
  if (!lesen) return vec4(0.0);
  if (wechsel == 1.0) return textureGrad(t, zweit, bx, by);
  vec4 a = textureGrad(t, uv, ax, ay);
  if (wechsel == 0.0) return a;
  return mix(a, textureGrad(t, zweit, bx, by), wechsel);
}

// Die Scan-Höhe ist im Intervall [0,1]. Eine Lage unter dem sicheren
// Maximum kann weder oben liegen noch mehr als 0,25 darunter mischen.
bool scanKannDecken(float gewicht, float maximum) {
  float obergrenze = gewicht + .601;
  return obergrenze >= maximum - (gewicht < .001 ? 0.0 : .25);
}

// Planare Draufsicht: Tangentennormale (u = x, v = z) auf die Weltnormale (Whiteout).
vec3 scanAufWelt(vec3 t, vec3 basisW) {
  return normalize(vec3(t.x + basisW.x, abs(t.z) * basisW.y, t.y + basisW.z));
}

// D732: Die Grafikkarte bildet dieselben Ableitungen selbst, das ist am M1 rund 3 ms billiger als textureGrad.
// Am Rand einer übersprungenen Lage kann der Filter danebenliegen; dort geht ihr Gewicht gegen null.
vec3 scanNormalenbeitrag(sampler2D t, vec2 uv, float wechsel, vec3 basis, float gewicht, float nah) {
  vec2 zweit = scanZweit(uv);
  ${NORMALE_GRAD ? 'vec2 ax = dFdx(uv), ay = dFdy(uv), bx = dFdx(zweit), by = dFdy(zweit);' : ''}
  if (gewicht == 0.0 || nah == 0.0) return vec3(0.0);
#ifdef BODENSCAN
  if (wechsel == 0.0) {
    vec3 a = ${NORMALE_A}.xyz * 2.0 - 1.0;
    return scanAufWelt(normalize(a), basis) * gewicht;
  }
  if (wechsel == 1.0) {
    vec3 b = ${NORMALE_B}.xyz * 2.0 - 1.0;
    b.xy = transpose(SCAN_DREH) * b.xy;
    return scanAufWelt(normalize(b), basis) * gewicht;
  }
#endif
  vec3 a = ${NORMALE_A}.xyz * 2.0 - 1.0;
  vec3 b = ${NORMALE_B}.xyz * 2.0 - 1.0;
  b.xy = transpose(SCAN_DREH) * b.xy;
  return scanAufWelt(normalize(mix(a, b, wechsel)), basis) * gewicht;
}
${BODEN_POM_PARS}
${FELS_POM_PARS}
`;

/** Dieselbe Uhr in Sekunden wie die Halmringe. */
export const grasZeit = { value: 0 };
export const grasMitte = { value: new THREE.Vector2() };

// D1538. Wiesenmaske vor dem Licht, nach den Bodenscans. Nur bewachsener
// Grund geht in die Spitzenfarbe über. Wege, Kies und Nässe behalten ihr Material.
const fernwiese = (trittweg: boolean) => /* glsl */ `
  float grasLicht = 0.;
  {
    float weit = distance(vWeltPos.xz, uGrasMitte);
    // Offene Wiese über 30 m, am Hof bleibt die Freigabe aus Runde 3.
    float uebergang = smoothstep(${WIESE_UNVERAENDERT}., 34., weit);
    #ifdef USE_COLOR
      uebergang = mix(smoothstep(${WIESE_UNVERAENDERT}., 42., weit), uebergang,
        smoothstep(.80, .92, vColor.r / max(.001, vColor.g)));
    #endif
    float anteil = smoothstep(.35, .91, vWiesenstand.x) * scanGewicht.x
      * (1. - smoothstep(.55, .91, vNass)) * uebergang;
    ${HOF_AN ? 'anteil *= 1. - smoothstep(0., .05, hofBodenAnteil);' : ''}
    ${trittweg ? 'anteil *= 1. - smoothstep(-1., 0., spur);' : ''}
    // Nur die Ableitung muss vor der Verzweigung stehen. Keine feinen
    // Striche unter dichten Karten oder unterhalb der Pixelauflösung.
    vec3 pixel = fwidth(vWeltPos);
    vec2 fuss = pixel.xz;
    if (anteil > 0.) {
      // D1461: 0,34 rad/m, 1,4 rad/s, Phasengeschwindigkeit 4,12 m/s.
      vec2 wind = vec2(.8,.6);
      float boe = sin(dot(vWeltPos.xz,wind) * .34 - uGrasZeit * 1.4) * wiesenFilter(dot(fuss,wind) / 18.48);
      // Gesperrte Ecken tragen Gewicht null und dunkeln keine Nachbarn ab.
      vec3 ton = sichtbaresBlatt(vWiesenton / vWiesenstand.x) * wiesenBild(vWeltPos.xz, scanBasis.xz, fuss, weit, boe);
      // Zwei ortsfeste Strichrichtungen, mit dem Gefälle gewichtet.
      // 24 cm quer zum Büschel, 1,20 m längs, höchstens 45 cm Höhenhub
      // (Setzungen). Tiefenverkürzung nur in der jeweiligen Achse filtern.
      vec2 hang2 = scanBasis.xz * scanBasis.xz + .002;
      vec2 zug = hang2 / (hang2.x + hang2.y);
      vec2 fein = max(fuss.yx / .24, fuss / 1.20 + pixel.y / .45);
      vec2 sichtbar = zug * (1. - smoothstep(vec2(.25), vec2(.50), fein));
      float strich = 0.;
      if (sichtbar.x > 0.) strich += sichtbar.x * (bodenRauschen(vec2(vWeltPos.z / .24, vWeltPos.x / 1.20 + vWeltPos.y / .45)) - .5);
      if (sichtbar.y > 0.) strich += sichtbar.y * (bodenRauschen(vec2(vWeltPos.x / .24, vWeltPos.z / 1.20 + vWeltPos.y / .45)) - .5);
      ton *= 1. + .28 * strich * (.6 + .4 * vWiesenstand.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, ton, anteil);
      grasLicht = anteil;
    }
  }
`;

/** D1705. Wellen benetzen Stein und Böschung gemeinsam. Der mittlere Kamm
 * erreicht H/2, bei Spritzern und in Poren reicht der Film bis etwa 2 H.
 * Setzung für die Auslaufzone, keine Simulation einzelner Tropfen. */
export function mitBachrand(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uBachHub = { get value() { return bachstand().hub; } };
  shader.uniforms.uBachWelle = { get value() { return bachstand().welle; } };
  shader.fragmentShader = `
    uniform float uBachHub, uBachWelle;
    float bachTrocken(float hoehe, float anteil, float korn) {
      float ueberWasser = hoehe - anteil * uBachHub;
      return smoothstep(.5, 2., ueberWasser / uBachWelle + .65 * (korn - .5));
    }
  ` + shader.fragmentShader;
}

/** Weltmasse der Scans in Metern (Poly Haven `dimensions`), Fels zweifach gestreckt: Hänge sind gross. */
const scanGlsl = (alleLagen: string) => /* glsl */ `
  vec2 uvWiese = vWeltPos.xz / 2.0;
  vec2 uvWald = vWeltPos.xz / 3.0;
  vec2 uvSchutt = vWeltPos.xz / 2.0;
  float felsSkala = 1.0 / 6.0;
  float scanWechsel = scanMischung(vWeltPos.xz);

  vec3 scanBasis = normalize(vWeltNormal);
  vec3 felsAchse = pow(abs(scanBasis), vec3(4.0));
  felsAchse /= felsAchse.x + felsAchse.y + felsAchse.z;

  // Grundgewichte aus Biom und Hang (HANG_GLSL), dann Höhenmischung: Wer höher steht, deckt.
  vec4 scanGewicht;
  scanGewicht.w = steil;
  scanGewicht.z = schutt * (1.0 - steil);
  scanGewicht.y = imWald * (1.0 - scanGewicht.z - scanGewicht.w);
  scanGewicht.x = max(0.0, 1.0 - scanGewicht.y - scanGewicht.z - scanGewicht.w);
  // D569. Die Maske kommt aus dem jeweiligen Bodenprofil. Außerhalb
  // bleibt auch nasses Gelände wie Torf und Grabenschlamm unverändert.
  float kiesbett = ${WEHRBETT_AN && BAUWERKE.some(b=>b.name==='stauwehr')
    ? '1.-smoothstep(54.,62.,max(abs(vWeltPos.x-1116.),abs(vWeltPos.z-851.)*2.))' : '0.'};
#ifdef BACHKIES
  kiesbett = max(kiesbett,${WILDBACH_AN ? 'abs(vBachkies)' : 'vBachkies'});
#endif
  float geschiebe = smoothstep(.08,.75,vNass+.55*(fein-.5)+.28*(grob-.5)) * kiesbett;
${BACHPLATZ_AN ? `#ifdef BACHKIES
  // D1081: Die Böschung am Bach ist angeschnittene Erde, kein Fels.
  float erdufer = step(abs(vWeltPos.x + 85.), 36.) * step(abs(vWeltPos.z - 22.), 9.);
  float anschnitt = scanGewicht.w * erdufer;
  scanGewicht.yz += anschnitt * vec2(.35, .65); scanGewicht.w -= anschnitt;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.205, .150, .094) * (.72 + .56 * fein), anschnitt);
#endif` : ''}
  ${STAUBECKEN_AN ? '// D1314: Kies hält nur bis zum Schüttwinkel. An der steilen Kante der Rinne zog der von oben gelegte Scan lange Streifen; dort liest die Wand von der Seite.\n  float kieslage = geschiebe * (1. - steil); scanGewicht = mix(scanGewicht,vec4(.0,.11,.89,.0),kieslage);' : 'scanGewicht = mix(scanGewicht,vec4(.0,.11,.89,.0),geschiebe);'}
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.27,.238,.20)*(.72+fein*.68),geschiebe);${WILDBACH_AN ? `
#ifdef BACHKIES
  // D1636. Am Wechsel vom Kies zur Grasnarbe liegt feuchte Erde frei.
  // Unter dem Wasser dämpft der nasse Kies den Rückweg des Grundlichts.
  float wildbett = max(.0,-vBachkies);${BACHFEIN.ufer ? `
  // Am mittleren Wasserrand sortiert der Bach das Geschiebe. In flachen
  // Buchten bleibt Feinsand liegen, höher wurzelt die Moos- und Grasnarbe.
  float bachSand = 0.;
  if (wildbett > 0.) {
    float lage = vNass + .38 * (fein-.5) + .21 * (grob-.5);
    float sand = smoothstep(.12,.67,lage) * (1.-smoothstep(.71,1.,lage)) * (1.-steil);
    float moos = (1.-smoothstep(.28,.78,lage)) * smoothstep(.23,.66,.62*grob+.38*fein);
    float ufergras = (1.-smoothstep(.04,.40,lage)) * (1.-steil);
    bachSand = wildbett * sand * (1.-moos) * (1.-ufergras);
    vec4 bank = mix(scanGewicht, vec4(.04,.66,.30,0.), sand);
    bank = mix(bank, vec4(.36,.64,0.,0.), moos);
    bank = mix(bank, vec4(.84,.16,0.,0.), ufergras);
    scanGewicht = mix(scanGewicht, bank, wildbett);
    vec3 schwemmsand = mix(uSchutt, vec3(.13,.096,.066), .74) * (1.05+.72*fein);
    vec3 bankton = mix(diffuseColor.rgb, schwemmsand, sand);
    bankton = mix(bankton, uMoos*(.67+.55*fein), moos);
    diffuseColor.rgb = mix(diffuseColor.rgb, bankton, wildbett);
  }` : `
  float erdbank = wildbett * (1.-smoothstep(.59,.98,vNass+.19*(fein-.5)));
  scanGewicht = mix(scanGewicht,vec4(.06,.68,.26,.0),erdbank);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.13,.096,.066)*(.71+.58*fein),erdbank);`}
  ${BACHFEIN.rand ? `
  float bachfilm = wildbett > 0. ? 1. - bachTrocken(vBachsaum.x, vBachsaum.y, fein) : 0.;
  diffuseColor.rgb *= 1.-.33*wildbett*bachfilm;`
    : 'diffuseColor.rgb *= 1.-.33*wildbett*smoothstep(.72,.99,vNass);'}
  // Auf steilen, überspülten Stirnen hält kein loser Kies. An den
  // Lücken zwischen Strähnen liegt der nasse, seitlich gelesene Fels frei.
  float fallfels = wildbett * steil * smoothstep(.65,.94,vNass);
  scanGewicht = mix(scanGewicht,vec4(.0,.0,.0,1.),fallfels);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.082,.079,.070)*(.71+.58*fein),fallfels);
#endif` : ''}
${BACHPLATZ_AN ? `#ifdef BACHKIES
  // Nasser Kies schluckt gut ein Drittel mehr Licht als trockener.
  diffuseColor.rgb *= 1. - .40 * erdufer * geschiebe * smoothstep(.45, .9, vNass);
#endif` : ''}
#ifdef MOORBODEN
  // Der bestehende Lauberde-Scan liefert Fasern zwischen den Moospolstern.
  float torfAnteil = scanGewicht.x * moorAnteil * mix(.82, .22, moorBult);
  scanGewicht.xy += vec2(-torfAnteil, torfAnteil);
#endif${DORFBODEN_AN ? `
  dorfMaske = dorfBodenmaske(vWeltPos.xz);
#ifdef USE_COLOR
  dorfMaske *= 1.-smoothstep(.80,.98,vColor.r/max(.001,vColor.g));
#endif
  // Bei voller Deckung ersetzt der Hofscan Farbe und Höhe vollständig.
  // Nur im Mischbereich ist die ursprüngliche Wiesenkarte nötig.
  bool dorfGrund = dorfMaske < 1. || scanGewicht.x < 1.;` : ''}
${BODEN_POM_GLSL}
#ifdef BODENSCAN_FARBE
  float gesicherteHoehe = max(max(scanGewicht.x, scanGewicht.y), max(scanGewicht.z, scanGewicht.w));
  // Zusatzschichten (Wiesenbereich, Mauerfuß, Trittweg) lesen Lagen auch ohne Gewicht, aber nur an ihrem Ort.
  bool alleLagen = ${alleLagen};
  vec4 sWiese = scanLesen(uWieseFarbe, uvWiese, scanWechsel, ${DORFBODEN_AN ? 'dorfGrund && (alleLagen || scanKannDecken(scanGewicht.x, gesicherteHoehe))' : 'alleLagen || scanKannDecken(scanGewicht.x, gesicherteHoehe)'});
  vec4 sWald = scanLesen(uWaldbodenFarbe, uvWald, scanWechsel, alleLagen || scanKannDecken(scanGewicht.y, gesicherteHoehe));
  vec4 sSchutt = scanLesen(uSchuttFarbe, uvSchutt, scanWechsel, alleLagen || scanKannDecken(scanGewicht.z, gesicherteHoehe));
#else
  vec4 sWiese = scanLesen(uWieseFarbe, uvWiese, scanWechsel, ${DORFBODEN_AN ? 'dorfGrund' : 'true'});
  vec4 sWald = scanLesen(uWaldbodenFarbe, uvWald, scanWechsel, true);
  vec4 sSchutt = scanLesen(uSchuttFarbe, uvSchutt, scanWechsel, true);
#endif
${BODENLICHT_AN ? `  // D1083: Die Scans wiederholen sich alle paar Meter. Am flachen Blick reihten sich die Kacheln zu Rippen quer über den Hang;
  // ab 18 m laufen sie deshalb in ihren Mittelton aus (Fels ab 35 m), die Flecken kommen dort aus dem ortsfesten Rauschen.
  float kachelferne = smoothstep(18.0, 60.0, length(vViewPosition)), felsferne = smoothstep(35.0, 120.0, length(vViewPosition));
  if (kachelferne > 0.0) {
    sWiese = mix(sWiese, textureLod(uWieseFarbe, vec2(.5), 16.0), .9 * kachelferne);
    sWald = mix(sWald, textureLod(uWaldbodenFarbe, vec2(.5), 16.0), .9 * kachelferne);
    sSchutt = mix(sSchutt, textureLod(uSchuttFarbe, vec2(.5), 16.0), .9 * kachelferne);
  }
` : ''}${DORFBODEN_SCAN}  // Auch eine ungewichtete Felshöhe kann das Maximum der Höhenmischung
  // anheben. Nur überspringen, wenn eine andere Höhe sicher über 0,6 liegt
  // (maximale Scan-Höhe bei Gewicht null, mit Reserve für die Achsenmischung).
  vec3 hoehen = scanGewicht.xyz + vec3(sWiese.a, sWald.a, sSchutt.a) * 0.6;
  vec3 felsUv = vWeltPos * felsSkala, felsDx = dFdx(felsUv), felsDy = dFdy(felsUv);
${FELS_POM_GLSL}
  vec4 sFels = vec4(0.0);
  if (scanGewicht.w > 0.0 || max(max(hoehen.x, hoehen.y), hoehen.z) <= 0.61) {
    sFels = textureGrad(uFelsFarbe, felsUv.zy, felsDx.zy, felsDy.zy) * felsAchse.x
          + textureGrad(uFelsFarbe, felsUv.xz, felsDx.xz, felsDy.xz) * felsAchse.y
          + textureGrad(uFelsFarbe, felsUv.xy, felsDx.xy, felsDy.xy) * felsAchse.z;
${BODENLICHT_AN ? `    sFels = mix(sFels, textureLod(uFelsFarbe, vec2(.5), 16.0), .8 * felsferne);
` : ''}  }
  vec4 scanHoehe = scanGewicht + vec4(sWiese.a, sWald.a, sSchutt.a, sFels.a) * 0.6;
  float scanOben = max(max(scanHoehe.x, scanHoehe.y), max(scanHoehe.z, scanHoehe.w)) - 0.25;
  scanGewicht = max(scanHoehe - scanOben, 0.0) * step(0.001, scanGewicht);
  scanGewicht /= max(scanGewicht.x + scanGewicht.y + scanGewicht.z + scanGewicht.w, 1e-4);

#ifdef GRASNARBE
  vec3 narbenAlbedo = sWiese.rgb;
  // Die übrigen Bodenschichten, Ufer und Hofmaterialien erwarten eine um 0,5
  // zentrierte Modulation. Den tatsächlichen Erd- und Blattfarbton separat erhalten.
  sWiese.rgb = clamp(narbenAlbedo / vec3(.165, .100, .018), .08, 1.28);
#endif
  vec3 scanMod = sWiese.rgb * scanGewicht.x + sWald.rgb * scanGewicht.y
               + sSchutt.rgb * scanGewicht.z + sFels.rgb * scanGewicht.w;
  scanMod *= 2.0;${BACHFEIN.ufer ? `
#ifdef BACHKIES
  // Schwemmsand füllt die Zwischenräume im Kies. In diesen Taschen
  // verlieren die groben Körner Kontrast und Relief.
  scanMod = mix(scanMod, vec3(.83+.34*fein), .62*bachSand);
#endif` : ''}
  diffuseColor.rgb *= mix(vec3(1.0), scanMod, 0.85);
#ifdef GRAS_ECHT
  // D266: Unter einer Wiese liegt kein heller Boden, sondern die untere Halmschicht und Streu —
  // dunkler und grüner. Ohne das leuchtete der Boden zwischen den Halmen in der Sonne grau-weiss,
  // und der Rasen las als einzelne Sprossen (Stauwehr, 12.11.2026).
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.64, 0.36), scanGewicht.x * 0.85);
#endif
#ifdef GRASNARBE
  // Abgeknickte Halme, niedrige Triebe und Erde stammen aus derselben 2-m-Aufnahme.
  // Auf teilbewachsenen Flanken läuft der Scan mit dem Wiesenanteil aus.
  vec3 wurzelboden = narbenWurzelton(narbenAlbedo);
  float gruenerTrieb = smoothstep(.71, 1.10, narbenAlbedo.g / max(.002, narbenAlbedo.r));
  // Mit dem Ende der räumlichen Halme übernimmt der Boden deren grünen
  // Flächenanteil. Sonst sähe die Wiese hinter dem Nahbereich wie Brachacker aus.
  float fernnarbe = smoothstep(9.0, 29.0, length(vViewPosition));
  float erdanteil = mix(.78 - .24 * gruenerTrieb, .19, fernnarbe);
  diffuseColor.rgb = mix(diffuseColor.rgb, wurzelboden, erdanteil * scanGewicht.x);
#if defined(BERGWIESE) && defined(USE_COLOR)
  {
    // D1461: Unter einer ungemähten Wiese liegt Streu und Moos im Schatten der Halme, keine offene Erde. Wo die Halme aufhören, übernimmt
    // der Boden ihren Flächenton; die Züge aus langem und kurzem Gras laufen als ruhige Flecken weiter. Wiese erkennt man am Verhältnis der Grundfarben.
    float gruenland = (1.0 - smoothstep(.80, .92, vColor.r / max(.001, vColor.g))) * scanGewicht.x;
    float zuege = bodenRauschen(vWeltPos.xz * vec2(.13, .19) + 61.0) * .6 + bodenRauschen(vWeltPos.xz * .41 + 7.0) * .4;
    vec3 streu = mix(vec3(.052, .064, .022), vec3(.150, .158, .060), smoothstep(.12, .8, dot(narbenAlbedo, vec3(4.0))));
    diffuseColor.rgb = mix(diffuseColor.rgb, streu, gruenland * .78 * (1.0 - fernnarbe));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.92, .95, .68) * mix(.80, 1.16, zuege), gruenland * fernnarbe);
  }
#endif
#endif
${HOFKRAUT_AN ? `#ifdef USE_COLOR
  {
    // D747: Hofboden ist verdichtet und trägt dürres Gras, keine grüne Narbe. Den Siedlungston erkennt man am
    // Verhältnis der Grundfarben; Wiese (r/g .72) und Acker (b/g .39) bleiben, wie sie sind.
    float brache = smoothstep(.88, 1.06, vColor.r / max(.001, vColor.g)) * smoothstep(.55, .75, vColor.b / max(.001, vColor.g));
    if (brache * scanGewicht.x > 0.0) {
    float duerre = .22 + .34 * smoothstep(.34, .66, bodenRauschen(vWeltPos.xz * .23 + 5.0));
    float helle = clamp(2.0 * dot(sWiese.rgb, vec3(.3, .59, .11)), .55, 1.45);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.158, .116, .066) * helle, brache * duerre * scanGewicht.x);
    ${HAUSAUSBAU_AN ? `// D759: Zwischen den Halmen der Vorplätze schließen Moos und kurzer Rasen den Boden; dürre Flecken bleiben braun.
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.70, .86, .52), brache * (1.15 - 1.5 * duerre) * scanGewicht.x);` : ''}
    ${HOFFERNE_AN ? `// D750: Hinter dem Halmring fehlen die Halme, nicht das Gras. Der Boden übernimmt ihren Ton, auf dürren Flecken schwächer.
    float altgras = smoothstep(9.0, 29.0, length(vViewPosition)) * (1.24 - 1.12 * duerre);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.60, .63, .40), brache * altgras * scanGewicht.x);` : ''}
    }
  }
#endif` : ''}
#ifdef WIESENBEREICH
  float wiesenanteil = wiesenbereichGewicht(vWeltPos.xz) * scanGewicht.x;
  // In der Siedlung mischt der Wiesenscan die trockene Grundfarbe in kürzere grüne Weide.
  diffuseColor.rgb *= mix(vec3(1.0), vec3(.94, 1.11, .83), wiesenanteil * .82);
#endif
#if defined(GRAS_VIEL) || defined(WIESENBEREICH)
  // D272 (?gras=3): Zwischen den Büscheln liegt nasser Boden. Dasselbe Rauschen wie die Lücken im
  // Grasteppich (halmRauschen(ort * 0.8 + 71)), damit freier Boden und fehlende Büschel zusammenfallen.
  {
    vec2 lp = mod(vWeltPos.xz * 0.8 + 71.0, 4096.0);
    vec2 li = floor(lp), lf = fract(lp); lf = lf * lf * (3.0 - 2.0 * lf);
    float l00 = fract(sin(dot(mod(li, 4096.0), vec2(12.9898, 78.233))) * 43758.5453);
    float l10 = fract(sin(dot(mod(li + vec2(1.0, 0.0), 4096.0), vec2(12.9898, 78.233))) * 43758.5453);
    float l01 = fract(sin(dot(mod(li + vec2(0.0, 1.0), 4096.0), vec2(12.9898, 78.233))) * 43758.5453);
    float l11 = fract(sin(dot(mod(li + vec2(1.0, 1.0), 4096.0), vec2(12.9898, 78.233))) * 43758.5453);
    float luecke = 1.0 - smoothstep(${BODENVERBUND_AN ? '.18, .66' : '0.3, 0.55'}, mix(mix(l00, l10, lf.x), mix(l01, l11, lf.x), lf.y));
    // D282: Flo 14.11.2026 „komische bräunliche Flächen“ — als Flatfarbe lagen die Lücken als runde, gleichmässig
    // braune Ovale auf der Wiese. Jetzt: Rand von feinerem Rauschen zerfranst, und der Scan-Boden bleibt sichtbar,
    // nur dunkler und erdiger (Erde zwischen Gras ist kein Farbfleck, sondern abgedunkelter Boden mit Streu).
    float fransen = smoothstep(0.35, 0.65, bodenRauschen(vWeltPos.xz * 2.7 + 13.0));
    float erde = luecke * mix(0.35, 1.0, fransen) * scanGewicht.x * ${BODENVERBUND_AN ? '(.34 + .26 * sWiese.a)' : '0.7'};
#if defined(WIESENBEREICH) && !defined(GRAS_VIEL)
    erde *= wiesenbereichGewicht(vWeltPos.xz);
#endif
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.52, 0.4) + vec3(0.02, 0.015, 0.008), erde);
  }
#endif${DORFBODEN_AN ? `
  dorfAnteil *= scanGewicht.x;
  diffuseColor.rgb = mix(diffuseColor.rgb, dorfTon.rgb, dorfAnteil);` : ''}
`;

const GESTEIN_GLSL = /* glsl */ `
  // Schräg stehende Bänke und gebrochene Zwischenlagen. Die Farbspanne folgt
  // dem bereits gelesenen Scanrelief, damit die Klüfte am Stein verankert sind.
  float gesteinLage = dot(vWeltPos, vec3(-.052, .29, .071)) + grob * .72 + hangRausch * .18;
  float gesteinPixel = fwidth(gesteinLage);
  float gesteinPhase = abs(fract(gesteinLage) - .5);
  float gesteinKluft = (1.0 - smoothstep(.06, .17 + min(gesteinPixel, .20), gesteinPhase))
    * (1.0 - smoothstep(.12, .48, gesteinPixel));
  float felsAnteil = smoothstep(.04, .72, scanGewicht.w);
  float gerollAnteil = smoothstep(.08, .68, scanGewicht.z) * (1.0 - felsAnteil);
  float verwittert = smoothstep(.24, .69, sFels.a * .72 + fein * .28);
  vec3 bank = mix(vec3(.82,.79,.74), vec3(1.20,1.14,1.02), verwittert);
  bank *= 1.0 - gesteinKluft * (.12 + (1.0 - verwittert) * .22);
  // Verschiedenfarbige Brocken und kleinere dunkle Zwischenräume im Hangschutt.
  float rinnung = .52 * fein + .48 * grob;
  float brocken = smoothstep(.30,.72,sSchutt.a * .75 + rinnung * .25);
  vec3 geroll = mix(vec3(.71,.66,.58),vec3(1.31,1.24,1.12),brocken);
  diffuseColor.rgb *= mix(vec3(1.0), bank, felsAnteil * .83);
  diffuseColor.rgb *= mix(vec3(1.0), geroll, gerollAnteil * .74);
`;

const MILBINGER_BODEN = /* glsl */ `
  float milbingerStreu = 0.0;
  vec2 milbingerWuchs = vec2(0.0);
  if (wiesenanteil > 0.0) {
    milbingerWuchs = wiesenWuchs(vWeltPos.xz);
    milbingerStreu = wiesenanteil * (1.0 - smoothstep(.13,.49,milbingerWuchs.x - .19*milbingerWuchs.y))
      * smoothstep(.23,.75,sWald.a*.56 + sSchutt.a*.44 + fein*.36);
    vec3 streu = vec3(.102,.072,.043) * (sWald.rgb*1.14 + sSchutt.rgb*.73 + .12);
    vec3 gruen = diffuseColor.rgb * mix(vec3(.66,.83,.61),vec3(1.0,.86,.64),milbingerWuchs.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(gruen,streu,milbingerStreu), wiesenanteil*.94);
  }
`;

const SOCKELBODEN = /* glsl */ `
  float mauerfuss = wiesenHauskontakt(vWeltPos.xz).r;
  if (mauerfuss > 0.0) {
    // Zwischen Fundament, ausgewaschenem Kies und Gras bleibt ein löchriger Streusaum.
    float fleck = .58*fein + .42*bodenRauschen(vWeltPos.xz * 2.96);
    float saum = smoothstep(.17,.87,mauerfuss * (.63 + .74*fleck));
    float lager = smoothstep(.42,.73,sSchutt.a*.72 + fleck*.39);
    vec3 humus = vec3(.122,.086,.054) * (sWald.rgb * 1.59 + .24);
    vec3 riesel = vec3(.154,.139,.113) * (sSchutt.rgb * 1.72 + .22);
    vec3 auflage = mix(humus,riesel,lager*(.48 + .39*fleck));
    diffuseColor.rgb = mix(diffuseColor.rgb,auflage,saum*.78);
    diffuseColor.rgb *= 1.0 - smoothstep(.88,.999,mauerfuss) * (.16 + .08*fleck);
  }
`;

const SUBSTRAT_BODEN = /* glsl */ `
  float substratAnteil = wiesenbereichGewicht(vWeltPos.xz) * (1.0 - .96 * scanGewicht.w);
  vec2 substratOrt = vWeltPos.xz;
  float substratPixel = max(length(dFdx(substratOrt)), length(dFdy(substratOrt)));
  float substratHoehe = 0.0;
  float substratRauheit = .95;
  if (substratAnteil > 0.0) {
    float offeneErde = max(milbingerStreu, (1.0 - smoothstep(.08,.52,milbingerWuchs.x - .21*milbingerWuchs.y))*.82);
    float senke = substratRauschen(substratOrt*1.48);
    float feuchteErde = smoothstep(.34,.71,senke*.67 + vNass*.45);
    float klumpen = .64*substratKorn(substratOrt,substratPixel,5.9)
      + .36*mix(.5,sWald.a,substratDetail(substratPixel,12.0));
    float wurzelfilz = .55*substratKorn(substratOrt,substratPixel,2.8)
      + .45*mix(.5,sWiese.a,substratDetail(substratPixel,10.0));
    float feinkorn = substratKorn(substratOrt,substratPixel,24.0);
    float erdRelief = .043*(klumpen-.5) + .009*(feinkorn-.5);
    float wiesenRelief = .046*(wurzelfilz-.5) + .024*(senke-.5);
    substratHoehe = mix(wiesenRelief,erdRelief*(1.0-.28*feuchteErde),offeneErde)*substratAnteil;
    vec3 erdFarbe = mix(vec3(.132,.098,.065),vec3(.060,.045,.031),feuchteErde);
    erdFarbe *= .45 + 1.16*klumpen + .28*feinkorn;
    vec3 wiesenFarbe = diffuseColor.rgb * mix(vec3(.72,.73,.53),vec3(1.19,1.21,.96),wurzelfilz);
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(wiesenFarbe,erdFarbe,offeneErde*.82),substratAnteil);
    substratRauheit = mix(.97,mix(.94,.76,feuchteErde),offeneErde);
  }
`;

const DETAIL_GLSL = /* glsl */ `
  float detailNah = 1.0 - smoothstep(80.0, 180.0, length(vViewPosition));${BACHFEIN.ufer ? `
#ifdef BACHKIES
  detailNah *= 1.-.62*bachSand;
#endif` : ''}
${BODENLICHT_AN ? `  float lagenNah = detailNah * step(kachelferne, .999);
  vec3 lagenN = scanNormalenbeitrag(uWieseNormal, uvWiese, scanWechsel, scanBasis, ${DORFBODEN_AN ? 'dorfAnteil == 1. ? 0. : scanGewicht.x' : 'scanGewicht.x'}, lagenNah)
              + scanNormalenbeitrag(uWaldbodenNormal, uvWald, scanWechsel, scanBasis, scanGewicht.y, lagenNah)
              + scanNormalenbeitrag(uSchuttNormal, uvSchutt, scanWechsel, scanBasis, scanGewicht.z, lagenNah);
  vec3 detailW = mix(lagenN, scanBasis * (scanGewicht.x + scanGewicht.y + scanGewicht.z), kachelferne);
` : `  vec3 detailW = scanNormalenbeitrag(uWieseNormal, uvWiese, scanWechsel, scanBasis, ${DORFBODEN_AN ? 'dorfAnteil == 1. ? 0. : scanGewicht.x' : 'scanGewicht.x'}, detailNah)
               + scanNormalenbeitrag(uWaldbodenNormal, uvWald, scanWechsel, scanBasis, scanGewicht.y, detailNah)
               + scanNormalenbeitrag(uSchuttNormal, uvSchutt, scanWechsel, scanBasis, scanGewicht.z, detailNah);
`}  if (detailNah > 0.0 && scanGewicht.w > 0.0) {
    vec3 tX = textureGrad(uFelsNormal, ${DORFBODEN_AN ? 'vec3(felsUv.zy,0.)' : 'felsUv.zy'}, felsDx.zy, felsDy.zy).xyz * 2.0 - 1.0;
    vec3 tY = textureGrad(uFelsNormal, ${DORFBODEN_AN ? 'vec3(felsUv.xz,0.)' : 'felsUv.xz'}, felsDx.xz, felsDy.xz).xyz * 2.0 - 1.0;
    vec3 tZ = textureGrad(uFelsNormal, ${DORFBODEN_AN ? 'vec3(felsUv.xy,0.)' : 'felsUv.xy'}, felsDx.xy, felsDy.xy).xyz * 2.0 - 1.0;
    tX = vec3(tX.xy + scanBasis.zy, abs(tX.z) * scanBasis.x);
    tY = vec3(tY.xy + scanBasis.xz, abs(tY.z) * scanBasis.y);
    tZ = vec3(tZ.xy + scanBasis.xy, abs(tZ.z) * scanBasis.z);
    detailW += ${BODENLICHT_AN ? 'mix(' : ''}normalize(tX.zyx * felsAchse.x + tY.xzy * felsAchse.y + tZ.xyz * felsAchse.z)${BODENLICHT_AN ? ', scanBasis, .8 * felsferne)' : ''} * scanGewicht.w;
  }
${DORFBODEN_NORMALE}  if (detailNah > 0.0) normal += mat3(viewMatrix) * (normalize(detailW) - scanBasis) * detailNah;
  normal = normalize(normal);
`;

/**
 * Nasser Uferstreifen (D239, H-156c): dunkler und glatter, wie im Blender-Render des
 * Stauwehrs. Nasser Boden verliert etwa die Hälfte seiner Helligkeit (Wasserfilm
 * statt Streuung an der Oberfläche) und wird glänzend. Ein Rauschen zerfranst die
 * Kante, sonst läge ein gleichmässiges Band neben jedem Bach.
 */
const NASS_GLSL = /* glsl */ `
  float nassFlecken = ${BODENVERBUND_AN ? 'fein' : 'bodenRauschen(vWeltPos.xz * 0.7)'};
  float nassAnteil = smoothstep(0.0, 1.0, vNass * (0.7 + nassFlecken * 0.6));${BACHFEIN.rand ? `
#ifdef BACHKIES
  nassAnteil = mix(nassAnteil, bachfilm, wildbett);
#endif` : ''}
  diffuseColor.rgb *= mix(1.0, 0.5, nassAnteil);
`;

const MOOR_MASKE = /* glsl */ `
  // Biomfarbe aus der Kachel vor der Beleuchtung. Ihre Interpolation
  // hält die Ränder zwischen Feuchtwiese, Moos und Wald zusammen.
  float moorAnteil = (1.0 - smoothstep(.013, .073, distance(diffuseColor.rgb, uMoor)))
                   * smoothstep(.66, .90, vWeltNormal.y);
`;

const MOOR_BULT = /* glsl */ `
  float moorBult = smoothstep(.25, .75, .53 * grob + .47 * fein - .25 * vNass);
`;

const MOOR_FARBE = /* glsl */ `
  // Auf den Bulten bleibt eine faserige Decke stehen. Zum Graben hin ragt sie
  // stellenweise aus dem nassen Torf. Für Farbe und Relief gilt dieselbe Scanhöhe.
  float organisch = scanGewicht.x + scanGewicht.y;
  float filzHoehe = dot(vec2(sWiese.a, sWald.a), scanGewicht.xy) / max(.001, organisch);
  float decke = smoothstep(.26, .76, .72 * moorBult + .28 * filzHoehe);
  float torfufer = smoothstep(.16, .86, vNass + (fein - .5) * .32 - (decke - .5) * .28);
  float moorBoden = max(moorAnteil, torfufer) * organisch;
  vec3 torf = uTorf * mix(vec3(1.0), scanMod, .87);
  vec3 filz = mix(diffuseColor.rgb, uTorfmoos * scanMod, .61);
  float moosdecke = decke * (1.0 - .78 * torfufer);
  // Unter lichten Kronen tritt zwischen den Streublättern humose Erde zutage.
  float polster = smoothstep(.47, .76, .53 * grob + .31 * fein + .16 * filzHoehe);
  vec3 walderde = mix(uTorfmoos * vec3(.90,.72,.68), uMoos, polster) * scanMod;
  diffuseColor.rgb = mix(diffuseColor.rgb, walderde, imWald * organisch * .86);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(torf, filz, decke), moorAnteil * organisch);
  // Nässe an der Wasserlinie bleibt unabhängig von der Wahl des Materialscans:
  // stark geneigte Ufer wählen im nächsten Dreieck bereits Schutt statt Wiesenfilz.
  float uferfilm = smoothstep(.18,.92,vNass + (fein-.5)*.24);
  vec3 nasstorf = uTorf * (.58 + .53*fein + .25*grob) * mix(vec3(1.0), scanMod, .62);
  diffuseColor.rgb = mix(diffuseColor.rgb, nasstorf, uferfilm * .86);
`;

const HANG_GLSL = /* glsl */ `
  float hangRausch = ${BODENVERBUND_AN ? 'mix(grob, fein, .37)' : 'bodenRauschen(vWeltPos.xz * 0.31)'} - 0.5;
  float steil = 1.0 - smoothstep(0.66, 0.86, vWeltNormal.y + hangRausch * 0.16);
  float schutt = 1.0 - smoothstep(0.78, 0.93, vWeltNormal.y + hangRausch * 0.12);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSchutt, schutt * 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb, uFels * (0.85 + hangRausch * 0.4), steil);
`;

const RELIEF_GLSL = /* glsl */ `
  // Blender mat_boden: Rauschen bei 6/m. Unser zweidimensionales Wertrauschen
  // hat steilere Einzelhaenge: 8 mm statt .15 m * .3 verhindern ein Kornraster.
  // Weltkoordinaten halten die Koernung beim Kachel-/LOD-Wechsel ortsfest.
  vec2 kornOrt = vWeltPos.xz * 6.0;
  float pixelBreite = max(length(dFdx(kornOrt)), length(dFdy(kornOrt)));
  float feinSichtbar = 1.0 - smoothstep(0.25, 0.75, pixelBreite);
  float korn = bodenRauschen(kornOrt);
  vec2 detailOrt = mat2(0.8, -0.6, 0.6, 0.8) * kornOrt * 2.0;
  float detail = bodenRauschen(detailOrt);
  float detailSichtbar = 1.0 - smoothstep(0.125, 0.375, pixelBreite);
  float hoehe = ((korn - 0.5) * 0.7 + (detail - 0.5) * 0.3 * detailSichtbar) * 0.008;
#ifdef MOORBODEN
  // Zentimeterrelief der organischen Auflage. Scan-Mips und Nahfilter nehmen
  // das feine Relief im flachen Blick zurück. Die Gehfläche bleibt das DGM.
  hoehe += moorBoden * (.042 * (decke - .5) + .018 * (filzHoehe - .5)) * (1.0 - .57 * torfufer);
#endif

  // Oberflaechengradient nach Mikkelsen (wie three.js bumpmap_pars_fragment).
  // Unnormierte Ableitungen passen zur Hoehe in Metern; dadurch ist das Relief
  // unabhaengig von Aufloesung und Blickabstand. Die Geometrienormale bleibt Basis.
  vec3 dx = dFdx(-vViewPosition);
  vec3 dy = dFdy(-vViewPosition);
  vec3 querY = cross(dy, normal);
  vec3 querX = cross(normal, dx);
  float determinante = dot(dx, querY) * faceDirection;
  vec3 gradient = sign(determinante) * (dFdx(hoehe) * querY + dFdy(hoehe) * querX);
  vec3 reliefNormal = normalize(max(abs(determinante), 1e-8) * normal - gradient);
  normal = normalize(mix(normal, reliefNormal, feinSichtbar));
`;

/**
 * Bodenmaterial für die LOD-Kacheln.
 *
 * Flat Shading traegt die Gelaendeform. Das kleinere Normalenrelief folgt
 * ADR-0006 und der Blender-Quelle; es veraendert weder Silhouette noch Kollision.
 */
/**
 * `?bodenkantig=1` stellt das alte Flat Shading wieder her — **Vergleichsschalter** (D201).
 *
 * Bis D200 war Flat Shading die Vorgabe und `?bodenglatt=1` der Schalter dagegen. D160 maß mit ihm
 * „kein Unterschied“ — zu Recht, aber aus dem falschen Grund: Die Kachelgeometrie war nicht
 * indiziert, und `computeVertexNormals()` gab ohnehin nur Flächennormalen. Seit D201 kommen die
 * Normalen aus dem Höhenfeld, und glatt ist die Vorgabe (ADR-0012: Soulframe als Messlatte —
 * Gelände liest sich dort als Form, nicht als Facette).
 */
const BODEN_KANTIG: boolean = (() => {
  if (typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('bodenkantig') === '1';
})();

/** `?ufer=0` zeigt den Boden ohne Nässe — Vergleichsschalter wie `?detail=0` (D239). */
const MIT_UFER: boolean = typeof location === 'undefined'
  || new URLSearchParams(location.search).get('ufer') !== '0';

/**
 * Loch im Spielboden (D448, `?lookfels=1`): (x, z, Radius) in Weltmetern — dort liegt der aus dem Zielbild gebackene
 * Boden (`BauwerkBoden` in `RegionsSzene.tsx`); dessen Rand blendet über dem Spielboden aus. z ≤ 0: kein Loch.
 * Nur das Bild: Höhe, Kollision und Figuren lesen weiter das Spielgelände.
 */
export const BODEN_LOCH = { value: new THREE.Vector4(0, 0, 0, 0) };
export const BODENLOCH_MOEGLICH = BAUWERKE.some(bauwerk => bauwerk.boden);
const LOCH_ORTE = BAUWERKE.flatMap(b => b.boden ? [{ x: b.ursprung.x + b.boden.mitte.x, z: b.ursprung.z - b.boden.mitte.y, radius: b.boden.radius }] : []);
/**
 * D722: Berührt der Block ein mögliches Bodenloch? Nur dort trägt das Programm ein `discard`. Es nimmt der GPU die
 * frühe Tiefenprüfung, auch verdeckte Bodenpixel rechnen dann den vollen Scan; vorher galt das für die ganze Region.
 * `?bodenloch=alle` zeigt den alten Weg.
 */
export function beruehrtBodenloch(g: THREE.BufferGeometry): boolean {
  if (!BODENLOCH_MOEGLICH) return false;
  if (LOCH_UEBERALL) return true;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const { center, radius } = g.boundingSphere!;
  return LOCH_ORTE.some(l => Math.hypot(center.x - l.x, center.z - l.z) < radius + l.radius);
}
/** D722: Bodenscans auch in Regionen mit Wiesenbereich oder Trittweg nur dort lesen, wo sie sichtbar sind; `?scanlagen=0` zum Vergleich. */
const SCANLAGEN_AN = ORTSPARAMETER.get('scanlagen') !== '0';
const LOCH_UEBERALL = ORTSPARAMETER.get('bodenloch') === 'alle';

export function baueBodenMaterial(wiesenbereich?: Wiesenbereich, trittweg?: import('./hoftrittweg.js').Hoftrittweg, abfluss = false, moor = false, feldweghub = false, bachkies = false, loch = false, spuren?: Spuruniformen): THREE.MeshStandardMaterial {
  const grasfern = GRASFERN_AN && !moor;
  // D1461 dämpft den Bodenglanz bereits. Nur einmal gewichten.
  const bodenglanz = 'mix(.15, 1.0, smoothstep(.80, .92, vColor.r / max(.001, vColor.g)))';
  const glanz = grasfern ? `mix(${bodenglanz}, .18, grasLicht)` : bodenglanz;
  const wiesenScan = GRASNARBE_AN ? 'grasnarbe' : 'wiese';
  const milbinger = MILBINGERDETAIL_AN && wiesenbereich;
  const substrat = MILBINGERSUBSTANZ_AN && !!milbinger;
  const kontakt = wiesenbereich?.kontakt;
  const hofTeil = HOF_AN && HOF_BODEN_AN ? kontakt?.hofTeil : undefined;
  const hofFarben = hofTeil ? HOF_BODEN_FARBE.replace('texture2D(uHofKontakt, kontaktUv).r',
    'kontaktAtlas(uHofKontakt, kontaktUv, uHofKontaktTeil).r') : HOF_BODEN_FARBE;
  const alleLagen = [wiesenbereich && 'wiesenbereichGewicht(vWeltPos.xz) > 0.0', kontakt && 'wiesenHauskontakt(vWeltPos.xz).r > 0.0',
    trittweg && 'hofTrittProfil(vWeltPos.xz) > -1.0'].filter(Boolean).join(' || ') || 'false';
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: BODEN_KANTIG, roughness: 0.95, metalness: 0,
  });

  if (bachkies) material.defines = { ...material.defines, BACHKIES: 1 };
  material.onBeforeCompile = (shader) => {
    if (bachkies) {
      shader.vertexShader = 'attribute float bachkies; varying float vBachkies;\n'+
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBachkies = bachkies;');
      shader.fragmentShader = 'varying float vBachkies;\n'+shader.fragmentShader;
      if (BACHFEIN.rand) {
        mitBachrand(shader);
        shader.vertexShader = 'attribute vec2 bachsaum; varying vec2 vBachsaum;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBachsaum = vec2(.5-bachsaum.x,bachsaum.y);');
        shader.fragmentShader = 'varying vec2 vBachsaum;\n' + shader.fragmentShader;
      }
    }
    if (trittweg) Object.assign(shader.uniforms, trittweg.uniforms);
    if (wiesenbereich) shader.uniforms.uWiesenbereich = { value: wiesenbereich.rahmen };
    if (HOF_AN) Object.assign(shader.uniforms, hofUniforms(), {
      uHofBodenFarbe: { value: hofTextur('kies-farbe', true) },
      uHofKies: kiesSchichten(),
      uHofBodenMeter: { value: HOF_KIES.meter },
    });
    if (HOF_ZIELTREUE_AN) Object.assign(shader.uniforms, {
      uHofZielVorfeld: HOF_UNIFORM.zielVorfeld,
      uHofZielHalb: HOF_UNIFORM.zielHalb,
    });
    if (kontakt) {
      shader.uniforms.uWiesenKontaktRahmen = { value: kontakt.rahmen };
      shader.uniforms.uWiesenKontaktTeil = { value: kontakt.wiesenTeil };
      if (hofTeil) {
        // Desktop-WebGL stellt hier 16 Fragment-Sampler bereit. Beide R8-Raster
        // teilen den bestehenden Hof-Slot, ihre Weltkoordinaten bleiben getrennt.
        shader.uniforms.uHofKontakt = { value: kontakt.textur };
        shader.uniforms.uHofKontaktTeil = { value: hofTeil };
      } else shader.uniforms.uWiesenKontakt = { value: kontakt.textur };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWeltPos;\nvarying vec3 vWeltNormal;\nattribute float nass;\nvarying float vNass;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vWeltPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vWeltNormal = normalize(mat3(modelMatrix) * objectNormal);\n  vNass = nass;',
      );

    if (feldweghub) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFeldwegHub;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+FELDWEG_FERNE_GLSL);

    if (BOESCHUNG_AN) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aBoeschung; varying vec4 vBoeschung;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBoeschung = aBoeschung;');
    if (loch) shader.uniforms.uBodenLoch = BODEN_LOCH;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + (loch ? 'uniform vec4 uBodenLoch;\n' : '') + 'varying vec3 vWeltPos;\n' + BODENRAUSCHEN_GLSL + '\nvarying vec3 vWeltNormal;\nvarying float vNass;\nuniform vec3 uFels;\nuniform vec3 uSchutt;\nuniform vec3 uWaldTon;\nuniform vec3 uMoos;\n' + (BOESCHUNG_AN ? 'varying vec4 vBoeschung;\n' : '') + SCAN_PARS_GLSL + (trittweg?.glsl ?? '') + (wiesenbereich ? WIESENBEREICH_GLSL : '') + (milbinger ? WIESENWUCHS_GLSL : '') + (HOF_AN ? HOF_BODEN_PARS : '') + (kontakt ? wiesenKontaktGlsl(!!hofTeil) : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (moor ? MOOR_MASKE : '') + WUCHS_GLSL + VARIATION_GLSL + HANG_GLSL + (moor ? MOOR_BULT : '') + (BOESCHUNG_AN ? `
        // Vordefinierte Lagegewichte steuern die vorhandenen Farb- und Normalenscans.
        steil = max(steil, vBoeschung.x * .92);
        schutt = max(schutt, vBoeschung.y * .89);
        diffuseColor.rgb = mix(diffuseColor.rgb, uFels, vBoeschung.x * .82);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSchutt * .77, vBoeschung.y * .62);
      ` : '') + scanGlsl(alleLagen) + (moor ? MOOR_FARBE : '') + (BOESCHUNG_AN ? `
        vec3 mooston = uMoos * (.62 + .75 * sWald.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, mooston, vBoeschung.z * .65);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105,.083,.052) * (.75+.52*sSchutt.a), vBoeschung.w * .6);
      ` : '') + (GELAENDEBILD_AN ? GESTEIN_GLSL : '') + (milbinger ? MILBINGER_BODEN : '') + (kontakt ? SOCKELBODEN : '') + (MIT_UFER ? NASS_GLSL : '') + (HOF_AN ? hofFarben : '') + (trittweg ? `
        float spur = hofTrittProfil(vWeltPos.xz);
        if (spur > -1.0) {
          // Am Rand wächst Gras durch die Streu. Scan-Relief bestimmt die einzelnen Inseln.
          float streu = smoothstep(-1.0,.25,spur) * smoothstep(.22,.66,.6*sWald.a + .4*sWiese.a);
          float erde = smoothstep(.06,.78,spur + (sWald.a-.5)*.5);
          vec3 streuton = 2.0 * sWald.rgb * vec3(.153,.138,.090);
          vec3 erdton = 2.0 * mix(sWald.rgb,sSchutt.rgb,.22) * vec3(.165,.138,.102);
          diffuseColor.rgb = mix(mix(diffuseColor.rgb,streuton,streu),erdton,erde);
          scanGewicht = mix(mix(scanGewicht,vec4(0.,1.,0.,0.),streu),vec4(0.,.78,.22,0.),erde);
        }` : ''))
      // D1461: Halme streuen; ohne diese Dämpfung glänzt die ferne Wiese bei tiefer Sonne blass.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if defined(BERGWIESE) && defined(USE_COLOR)\n  reflectedLight.directSpecular *= ' + glanz + ';\n#endif')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'
        // D281 (`?gewaesser=1`): 0,55 spiegelte den hellen Himmel als weissen Reif-Streifen am Ufer; nasse Erde ist
        // dunkel und matter, glänzend nur der dünne Wasserfilm direkt an der Linie.
        + (DORFBODEN_AN ? 'roughnessFactor = mix(roughnessFactor, dorfRelief.w, dorfAnteil);\n' : '')
        + (milbinger ? 'roughnessFactor = mix(roughnessFactor, .78, milbingerStreu * .68);\n' : '')
        + (substrat ? 'roughnessFactor = mix(roughnessFactor, substratRauheit, substratAnteil);\n' : '')
        + (HOF_AN ? 'roughnessFactor = mix(roughnessFactor, clamp(hofBodenArm.g, 0.6, 1.0), hofBodenAnteil);\n' : '')
        + (GELAENDEBILD_AN ? 'roughnessFactor = mix(roughnessFactor, mix(.67, .93, verwittert), felsAnteil * .63);\n' : '')
        + (MIT_UFER ? `  roughnessFactor = mix(roughnessFactor, ${GEWAESSER_ECHT ? 'mix(0.85, 0.5, smoothstep(0.85, 1.0, vNass))' : '0.55'}, nassAnteil);\n` : '')
        + 'roughnessFactor = mix(roughnessFactor, .84, geschiebe);\n'
        + (bachkies && BACHFEIN.rand ? 'roughnessFactor = mix(roughnessFactor, mix(.92,.44,bachfilm), wildbett);\n' : '')
        + (moor ? 'roughnessFactor = mix(roughnessFactor, mix(.94 - .19 * torfufer, .98, moosdecke), moorBoden);\n' : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + RELIEF_GLSL + DETAIL_GLSL + (HOF_AN ? HOF_BODEN_NORMAL : ''))
      .replace('#include <common>', '#include <common>\nuniform sampler2D uBodenHimmel;\nuniform vec4 uBodenRahmen;\nuniform float uHimmel;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + HIMMEL_GLSL
        + (DORFBODEN_AN ? 'reflectedLight.indirectDiffuse *= mix(1., dorfRelief.z, dorfAnteil);\n' : '')
        + (HOF_AN ? 'reflectedLight.indirectDiffuse *= mix(1.0, hofBodenArm.r, hofBodenAnteil * 0.5);' : ''))
      // D563: Eigenschatten im Relief greift nur ins direkte Sonnenlicht, nicht ins Himmelslicht.
      .replace('#include <lights_fragment_begin>', !BODEN_POM_SCHATTEN_AN ? '#include <lights_fragment_begin>' : THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n' + BODEN_POM_LICHT_GLSL));
    if (grasfern) {
      shader.uniforms.uGrasZeit = grasZeit;
      shader.uniforms.uGrasMitte = grasMitte;
      shader.vertexShader = 'attribute vec3 wiesenstand, wiesenton; varying vec3 vWiesenstand, vWiesenton;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWiesenstand = wiesenstand; vWiesenton = wiesenton;');
      shader.fragmentShader = 'varying vec3 vWiesenstand, vWiesenton; uniform float uGrasZeit; uniform vec2 uGrasMitte;\n' +
        shader.fragmentShader
          .replace(BODENRAUSCHEN_GLSL, BODENRAUSCHEN_GLSL + WIESENBILD_GLSL + BLATT_GLSL)
          .replace('#include <roughnessmap_fragment>', fernwiese(!!trittweg) + '#include <roughnessmap_fragment>')
          .replace('#include <lights_physical_fragment>', /* glsl */ `
        // Wo die Blattdecke sichtbar ist, beleuchtet die Sonne die Halme.
        // Die Normalkarte der Erde darunter bleibt an Lücken und Wegen.
        if (grasLicht > 0.) {
          vec2 hang = blattHang(scanBasis.xz / max(.001, scanBasis.y));
          vec3 blatt = normalize(mat3(viewMatrix) * vec3(hang.x, 1., hang.y));
          normal = normalize(mix(normal, blatt, grasLicht));
        }
        #include <lights_physical_fragment>`)
          .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        // Gleiche diffuse Streuung wie bei den letzten Karten.
        reflectedLight.indirectDiffuse *= mix(1., .92, grasLicht);
        reflectedLight.indirectSpecular *= mix(1., .19, grasLicht);
        #if NUM_DIR_LIGHTS > 0
        {
          float gegen = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
          reflectedLight.directDiffuse *= mix(1., .90 + .75 * gegen * gegen * ${BLATTFREI}, grasLicht);
        }
        #endif`);
    }
    if (moor) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
        '#include <common>\nuniform vec3 uMoor;\nuniform vec3 uTorf;\nuniform vec3 uTorfmoos;');
      shader.uniforms.uMoor = { value: new THREE.Color(PALETTE.biom.moor) };
      shader.uniforms.uTorf = { value: new THREE.Color('#49372e') };
      shader.uniforms.uTorfmoos = { value: new THREE.Color('#797641') };
    }
    if (substrat) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + OBERFLAECHEN_GLSL)
      .replace('#include <roughnessmap_fragment>', SUBSTRAT_BODEN + '\n#include <roughnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        normal = substratNormale(normal, vViewPosition,
          substratHoehe * (1.0 - smoothstep(11.0,38.0,length(vViewPosition))), faceDirection);`);
    if (loch) shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (uBodenLoch.z > 0.0 && distance(vWeltPos.xz, uBodenLoch.xy) < uBodenLoch.z) discard;');
    if (abfluss) shader.uniforms.uRohrZeit = abflussUhr;
    if (abfluss) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRohrZeit;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      ${auswaschungGlsl('vWeltPos.xz', 'bodenRauschen(vWeltPos.xz*3.8)')}
      if (auswaschungRohr + sedimentRohr > .001) {
        float kies = bodenRauschen(vWeltPos.xz*11.0);
        vec3 lehm = mix(vec3(.065,.043,.029),vec3(.23,.19,.13),kies);
        diffuseColor.rgb = mix(diffuseColor.rgb,lehm,auswaschungRohr*.88);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.18,.115)*(.62+kies*.72),sedimentRohr);
        float tiefenfilm = wasserfilmRohr*(.74+.21*kies);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.034,.041,.035)+lehm*.21,tiefenfilm);
        roughnessFactor = mix(roughnessFactor,.20,tiefenfilm);
      }`).replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (wasserfilmRohr > .02) {
          // Flacher Nachlauf aus der nassen Traufe. Wellen unter einem Bildpixel gehen in ruhigen Glanz über.
          float welle = sin(lauf*170.0-uRohrZeit*4.5+querLauf*2.4)*smoothstep(.105,.16,lauf)*(1.0-smoothstep(.80,.85,lauf))*.56;
          float ruhe = 1.0-smoothstep(7.0,20.0,length(vViewPosition));
          vec3 richtung = mat3(viewMatrix)*vec3(laufRichtungRohr.x,0.0,laufRichtungRohr.y);
          normal = normalize(normal + richtung*welle*wasserfilmRohr*.115*ruhe);
        }`);
    shader.uniforms.uBodenHimmel = BODEN_HIMMEL.karte;
    shader.uniforms.uBodenRahmen = BODEN_HIMMEL.rahmen;
    shader.uniforms.uHimmel = HIMMEL_UNIFORM;
    shader.uniforms.uFels = { value: new THREE.Color(PALETTE.fels.b) };
    shader.uniforms.uSchutt = { value: new THREE.Color(PALETTE.fels.schutt) };
    shader.uniforms.uWaldTon = { value: new THREE.Color(PALETTE.biom.wald) };
    shader.uniforms.uMoos = { value: new THREE.Color(PALETTE.boden.moos) };
    shader.uniforms.uWieseFarbe = SCAN[wiesenScan].farbe;
    shader.uniforms.uWieseNormal = SCAN[wiesenScan].normal;
    shader.uniforms.uWaldbodenFarbe = SCAN.waldboden.farbe;
    shader.uniforms.uWaldbodenNormal = SCAN.waldboden.normal;
    shader.uniforms.uSchuttFarbe = SCAN.schutt.farbe;
    shader.uniforms.uSchuttNormal = SCAN.schutt.normal;
    shader.uniforms.uFelsFarbe = SCAN.fels.farbe;
    shader.uniforms.uFelsNormal = DORFBODEN_AN ? dorfboden() : SCAN.fels.normal;
  };
  if (DORFBODEN_AN) material.defines = { ...material.defines, DORFBODEN: '' };
  ladeScans(wiesenScan);
  if (wiesenScan === 'grasnarbe') material.defines = { ...material.defines, GRASNARBE: '' };

  // Ohne eigenen Cache-Schlüssel teilt three das kompilierte Programm mit anderen
  // MeshStandardMaterials gleicher Konfiguration — und die hätten das Rauschen nicht.
  if (GRAS_ECHT) material.defines = { ...material.defines, GRAS_ECHT: '' };
  if (BERGWIESE_AN && !moor) material.defines = { ...material.defines, BERGWIESE: '' };
  if (GRAS_VIEL) material.defines = { ...material.defines, GRAS_VIEL: '' };
  if (wiesenbereich) material.defines = { ...material.defines, WIESENBEREICH: '' };
  if (BODENSCAN_AN || HOF_AN) {
    material.defines = { ...material.defines, BODENSCAN: '' };
    // Diese Spezialpfade lesen Scanwerte auch außerhalb der Höhenmischung.
    if (BODENSCAN_AN && !BOESCHUNG_AN && !HOF_AN && (SCANLAGEN_AN || (!trittweg && !wiesenbereich)))
      material.defines.BODENSCAN_FARBE = '';
  }
  // D559: Parallax am Boden braucht die Scan-Höhen im Alpha; ohne Scans (DETAIL_AUS) bleibt der Boden flach.
  if (BODEN_POM_AN && !DETAIL_AUS) material.defines = { ...material.defines, BODENPOM: '' };
  if (FELS_POM_AN && !DETAIL_AUS) material.defines = { ...material.defines, FELSPOM: '' };
  material.customProgramCacheKey = () => 'brachland-boden-v8' + (WILDBACH_AN ? '-wildbett' : '') + (feldweghub ? '-radrelief' : '') + (BOESCHUNG_AN ? '-boeschung' : '') + (abfluss ? '-rohr' : '') + (trittweg ? '-trittweg' + trittweg.anzahl : '') + (GRAS_ECHT ? '-gras' : '') + (GRAS_VIEL ? '-viel' : '') + (GEWAESSER_ECHT ? '-gewaesser' : '') + (BODEN_KANTIG ? '-kantig' : '') + (MIT_UFER ? '' : '-trocken') + (HOF_AN ? '-scanhof' : '') + (HOF_BODEN_AN ? '-hofboden' : '') + (HOF_ZIELTREUE_AN ? '-zieltreue' : '') + (HOF_VERFALLVERLAUF_AN ? '-verfallverlauf' : '') + (HOF_ORTSALTERUNG_AN ? (HOF_GRAS_AN ? '-ortsalterung-pfad' : '-ortsalterung') : '') + (wiesenbereich ? '-wiesenbereich' : '');

  if (bachkies && (BACHFEIN.rand || BACHFEIN.ufer)) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + (BACHFEIN.rand ? '-bachrand' : '') + (BACHFEIN.ufer ? '-bachufer' : '');
  }
  if (grasfern) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + '-grasfern';
  }
  if (loch) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + '-loch';
  }
  if (moor) material.defines = { ...material.defines, MOORBODEN: '' };
  if (GELAENDEBILD_AN || BODENSCAN_AN || moor) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + (GELAENDEBILD_AN ? '-gestein' : '')
      + (BODENSCAN_AN ? '-scanbudget' : '') + (moor ? '-moor' : '') + (BODEN_POM_AN && !DETAIL_AUS ? '-bodenpom' + (BODEN_POM_SCHATTEN_AN ? '2' : '') : '') + (FELS_POM_AN && !DETAIL_AUS ? '-felspom' : '');
  }
  if (milbinger) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + (hofTeil ? '-kontaktatlas' : kontakt ? '-milbingerkontakt' : '-milbingerdetail')
      + (substrat ? '-substrat' : '');
  }
  // D1788: Der getretene Weg am Südufer des Wehrs liegt im Boden, nicht als Band darüber.
  if (WEHRZIEL_AN && !moor) {
    const vorher = material.onBeforeCompile, basis = material.customProgramCacheKey;
    const schlamm = typeof document === 'undefined' ? null : ladeBild('/material/wehrschlamm.webp');
    if (schlamm) {
      schlamm.wrapS = schlamm.wrapT = THREE.RepeatWrapping;
      schlamm.colorSpace = THREE.SRGBColorSpace;
      material.addEventListener('dispose',()=>schlamm.dispose());
    }
    material.onBeforeCompile = (shader, r) => {
      vorher(shader, r);
      shader.uniforms.uWehrGrund = WEHRGRUND;
      shader.uniforms.uWehrSchlamm = {value:schlamm};
      shader.fragmentShader = schlammwegGlsl(shader.fragmentShader, grasfern);
    };
    material.customProgramCacheKey = () => basis() + '-schlammweg';
  }
  // D1551: Nach dem Scan, vor der Beleuchtung. Ohne Karte bleibt der Shadertext unverändert.
  if (spuren) mitSpurrelief(material, spuren, true);
  mitLiegeschatten(material);
  return material;
}
