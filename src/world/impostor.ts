/**
 * BRACHLAND — Baum-Impostor für die Fernstufe (D367)
 *
 * Bis D367 war die Fernstufe der Blender-Bäume dieselbe Krone, auf 25 % (Buche) bzw. 60 % (Fichte) dezimiert:
 * 500–1.250 Dreiecke je Baum, und die Dezimierung frass die Kronenmassen zu Ballons. Jetzt backt
 * `tools/baumbau.py` je Baum acht orthografische Ansichten (alle 45° um die Hochachse) vom **Nahbaum** — Farbe +
 * Deckung und Modell-Normale — in einen Atlas, und die Ferne zeichnet zwei Dreiecke je Baum:
 *
 * - **Quad um die Hochachse zur Kamera gedreht** (zylindrisch, der Baum kippt nicht mit dem Blick).
 * - **Ansicht** aus dem Winkel Kamera ↔ Baumdrehung; zwischen den zwei nächsten Ansichten wird überblendet.
 * - **Licht** aus der gebackenen Normale, gedreht wie die Instanz: Sonne und Nebel wirken wie am Netz.
 * - **Übergabe von der Mittelstufe** (`ueberblend`): Bäume der Mittelstufe im Band vor `ATTRAPPE_AB` stehen
 *   zusätzlich als Impostor im Bündel; beide verwerfen komplementär nach demselben Bildschirmraster.
 *
 * Die reine Winkelrechnung steht hier ohne three.js-Abhängigkeit oben (`impostorAnsicht`) und ist getestet
 * (`tests/impostor.test.ts`); der Shader rechnet dieselbe Formel.
 */
import * as THREE from 'three';
import { UEBERBLEND_GLSL } from './windmaterial.js';
import { WILDBIRKE_FERN_GLSL } from './wildfarbe.js';
import { kronenHoehe, type Kronenform } from './baum.js';

/** D367: Breite des Übergabebandes Mittelstufe → Impostor in Metern, vor `ATTRAPPE_AB · weite`. */
export const UEBERBLEND_BAND = 24;
/** Gemeinsames Uniform für Netz (`windmaterial` `ueberblend`) und Impostor: (Ende des Bandes, Breite). Die Szene setzt x. */
export const BAUM_UEBERBLEND = { value: new THREE.Vector2(110, UEBERBLEND_BAND) };

/** Rahmen eines gebackenen Impostors — aus `public/props/baeume.json` (`impostor`). */
export interface ImpostorRahmen {
  /** Breite und Höhe des Bildrahmens in Modellmetern. */
  breite: number;
  hoehe: number;
  /** Unterkante des Rahmens in Modellmetern (unter dem Boden: die Wurzeln tauchen ein). */
  unten: number;
  ansichten: number;
  zelle: [number, number];
}

/**
 * Welche zwei gebackenen Ansichten für eine Kamera gelten, und wie stark die zweite.
 *
 * `dx`, `dz`: Richtung vom Baum zur Kamera in Weltlage (three: y oben). `drehung`: Instanzdrehung um y.
 * Ansicht i ist in Blender von Azimut a_i = i · 360°/n aus gerendert, Kamera auf (cos a, sin a, 0) — in three
 * (glTF, y oben) ist das (cos a, 0, −sin a). Die Modellrichtung der Kamera ist R_y(−drehung) · d.
 */
export function impostorAnsicht(dx: number, dz: number, drehung: number, ansichten: number): { a: number; b: number; misch: number } {
  const c = Math.cos(drehung), s = Math.sin(drehung);
  // R_y(−θ): x' = c·x − s·z, z' = s·x + c·z
  const mx = c * dx - s * dz, mz = s * dx + c * dz;
  let w = Math.atan2(-mz, mx) / (2 * Math.PI) * ansichten;
  w = ((w % ansichten) + ansichten) % ansichten;
  const a = Math.floor(w) % ansichten;
  return { a, b: (a + 1) % ansichten, misch: w - Math.floor(w) };
}

/** Ein Quad, Ursprung unten Mitte, x = rechts (Kamera), y = oben; uv 0…1. */
function rahmenbreite(r: ImpostorRahmen, form: Kronenform) {
  return r.breite * form.breite + 2.6 * form.hoehe * Math.hypot(...form.licht);
}

export function impostorGeometrie(r: ImpostorRahmen, form?: Kronenform): THREE.BufferGeometry {
  const unten = form ? kronenHoehe(r.unten, form) : r.unten;
  const oben = form ? kronenHoehe(r.unten + r.hoehe, form) : r.unten + r.hoehe;
  const g = new THREE.PlaneGeometry(form ? rahmenbreite(r, form) : r.breite, oben - unten);
  g.translate(0, (unten + oben) / 2, 0);
  return g;
}

const IMPOSTOR_PARS_VERTEX = /* glsl */ `
uniform float uAnsichten;
attribute float aUeberblend;
varying vec2 vUvA;
varying vec2 vUvB;
varying float vMisch;
varying mat3 vImpZuSicht;
varying float vImpBand;
varying float vImpD;
#ifdef KRONENFORM
varying vec2 vImpUV;
varying vec2 vImpRechts;
#endif
`;

/** Ersetzt `project_vertex`: Quad um die Hochachse zur Kamera drehen, Ansicht wählen. */
const IMPOSTOR_PROJEKTION = /* glsl */ `
  mat4 impM = modelMatrix * instanceMatrix;
  vec3 impMitte = impM[3].xyz;
  float impSkala = length(instanceMatrix[0].xyz);
  mat3 impR = mat3(instanceMatrix) / impSkala;
  float impHoehe = length(instanceMatrix[1].xyz);
  #ifndef LICHTNEIGUNG
  impR[1] = vec3(0.,1.,0.);
  #endif
  vec3 zuKam = cameraPosition - impMitte;
  vec2 d = normalize(zuKam.xz + vec2(1e-5, 0.0));
  vec3 rechts = vec3(d.y, 0.0, -d.x);
  #ifdef LICHTNEIGUNG
  // Die Wurzel bleibt fest. Auch die Fernkarte dreht um die lokale Stammachse.
  rechts = normalize(cross(impR[1],zuKam));
  vec3 welt = impMitte + rechts * (transformed.x * impSkala) + impM[1].xyz * transformed.y;
  #else
  vec3 welt = impMitte + rechts * (transformed.x * impSkala) + vec3(0.0, transformed.y * impHoehe, 0.0);
  #endif
  vec4 mvPosition = viewMatrix * vec4(welt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // Kamera in Modellrichtung: R^T · d (Instanzdrehung ist reine Drehung um y)
  vec3 dm = transpose(impR) * vec3(d.x, 0.0, d.y);
  float w = atan(-dm.z, dm.x) / 6.28318530718 * uAnsichten;
  w = mod(w, uAnsichten);
  float ia = floor(w);
  vMisch = w - ia;
  float ib = mod(ia + 1.0, uAnsichten);
  vUvA = vec2((ia + uv.x) / uAnsichten, uv.y);
  vUvB = vec2((ib + uv.x) / uAnsichten, uv.y);
  vImpZuSicht = mat3(viewMatrix) * mat3(modelMatrix) * impR;
  vImpZuSicht[1] *= impSkala / impHoehe;
  vImpBand = aUeberblend;
  vImpD = length(zuKam);
  #ifdef KRONENFORM
  vImpUV = uv;
  vImpRechts = (transpose(impR) * rechts).xz;
  #endif
`;

const IMPOSTOR_PARS_FRAGMENT = /* glsl */ `
uniform sampler2D uImpFarbe;
uniform sampler2D uImpNormal;
uniform vec2 uUeberblend;
varying vec2 vUvA;
varying vec2 vUvB;
varying float vMisch;
varying mat3 vImpZuSicht;
varying float vImpBand;
varying float vImpD;
#ifdef KRONENFORM
uniform float uAnsichten;
uniform vec4 uKroneForm;
uniform vec2 uKroneEtage;
uniform vec3 uWuchsetagen;
uniform vec4 uWuchslicht;
uniform float uBreitenfaktor;
uniform vec4 uKroneRahmen;
varying vec2 vImpUV;
varying vec2 vImpRechts;
#endif
` + UEBERBLEND_GLSL;

/** Farbe und Deckung: zwei Ansichten gemischt; Alpha-Test wie das Laubloch; im Übergabeband das Gegenraster. */
const impostorFarbschritt = (wildbirke: boolean) => /* glsl */ `
  vec2 impUvA = vUvA, impUvB = vUvB;
  #ifdef KRONENFORM
  // Inverse der Kronenverformung des Netzes. Derselbe Atlas, weiter zwei Dreiecke pro Baum.
  float impAltY = (vImpUV.y * uKroneRahmen.z + uKroneRahmen.w) / uKroneForm.x;
  float wa = uWuchsetagen.x, wb = uWuchsetagen.y, wc = uWuchsetagen.z;
  float stufenMass = 1.0;
  if (impAltY > .14 && impAltY < 1.) {
    if (impAltY < wa) { stufenMass = (wa-.14)/.21; impAltY = .14 + (impAltY-.14)/stufenMass; }
    else if (impAltY < wb) { stufenMass = (wb-wa)/.21; impAltY = .35 + (impAltY-wa)/stufenMass; }
    else if (impAltY < wc) { stufenMass = (wc-wb)/.22; impAltY = .56 + (impAltY-wb)/stufenMass; }
    else { stufenMass = (1.-wc)/.22; impAltY = .78 + (impAltY-wc)/stufenMass; }
  }
  float impAstMass = 1.0;
  if (impAltY > uKroneForm.z && impAltY < uKroneEtage.x) {
    float phase = fract((impAltY - uKroneForm.z) / uKroneForm.w) - 0.5;
    float abstand = abs(phase);
    float fuelle = uKroneEtage.y;
    bool innen = abstand <= fuelle;
    float ursprung = innen ? abstand * 0.22 / fuelle : 0.22 + (abstand - fuelle) * 0.28 / (0.5 - fuelle);
    impAltY += (sign(phase) * ursprung - phase) * uKroneForm.w;
    impAstMass = innen ? fuelle / 0.22 : (0.5 - fuelle) / 0.28;
  }
  float impKronenbreite = 1.0 + (uKroneForm.y - 1.0)
    * smoothstep(uKroneForm.z - 0.06, uKroneForm.z + 0.13, impAltY)
    * (1.0 - 0.30 * smoothstep(0.67, 1.0, impAltY));
  impAstMass *= stufenMass;
  float lichtung = max(0., 1.-abs(impAltY-(.59+.14*uWuchslicht.z))/.23);
  impKronenbreite = 1. + (impKronenbreite - 1.) * (1.-.48*lichtung);
  float gabel = max(0.,1.-abs(impAltY-.53)/.33);
  float trieb = smoothstep(.52,.75,impAltY) * (smoothstep(.14,.94,impAltY) - gabel*gabel*uWuchslicht.z*.82);
  float drift = dot(vImpRechts, uWuchslicht.xy) * trieb * uWuchslicht.w;
  float kronenU = 0.5 + ((vImpUV.x - 0.5) * uBreitenfaktor - drift) / impKronenbreite;
  float kronenV = (impAltY * uKroneForm.x - uKroneRahmen.y) / uKroneRahmen.x;
  float uvVersatz = (kronenU - vImpUV.x) / uAnsichten;
  impUvA = vec2(vUvA.x + uvVersatz, kronenV);
  impUvB = vec2(vUvB.x + uvVersatz, kronenV);
  // Ableitungen vor dem Verwerfen der freien Ränder bestimmen. So lesen
  // die transparenten Seiten des aufgeweiteten Rahmens keine Atlasdaten.
  vec2 impDx = dFdx(impUvA), impDy = dFdy(impUvA);
  if (kronenU < 0.0 || kronenU > 1.0) discard;
  vec4 impA = textureGrad(uImpFarbe, impUvA, impDx, impDy);
  vec4 impB = textureGrad(uImpFarbe, impUvB, impDx, impDy);
  #else
  vec4 impA = texture2D(uImpFarbe, impUvA), impB = texture2D(uImpFarbe, impUvB);
  #endif
  ${wildbirke ? `impA.rgb = birkenAtlas(impA.rgb);
  impB.rgb = birkenAtlas(impB.rgb);` : ''}
  vec4 impF = mix(impA, impB, vMisch);
  // Mip-Erosion ausgleichen: In der Ferne mittelt das Mip-Level dünne Stämme und Klumpen unter 0,5, der Wald
  // wurde licht (Bildpaar D367, erster Lauf). Deckung je Mip-Stufe um 25 % anheben (Golus, „Anti-aliased Alpha Test").
  vec2 impGroesse = vec2(textureSize(uImpFarbe, 0));
  #ifdef KRONENFORM
  vec2 impTexelDx = impDx * impGroesse, impTexelDy = impDy * impGroesse;
  #else
  vec2 impTexel = impUvA * impGroesse;
  vec2 impTexelDx = dFdx(impTexel), impTexelDy = dFdy(impTexel);
  #endif
  float impLod = max(0.0, 0.5 * log2(max(dot(impTexelDx, impTexelDx), dot(impTexelDy, impTexelDy))));
  impF.a *= 1.0 + impLod * 0.25;
  #ifdef KRONENFORM
  if (impF.a < 0.43) discard;
  #else
  if (impF.a < 0.5) discard;
  #endif
  if (vImpBand > 0.5) {
    float uf = smoothstep(uUeberblend.x - uUeberblend.y, uUeberblend.x, vImpD);
    if (ueberblendRaster() >= uf) discard;
  }
  diffuseColor.rgb *= impF.rgb;
`;

/** Gebackene Blender-Objektnormale (z oben) → three-Modell (y oben) → Sicht. */
const IMPOSTOR_NORMALE = /* glsl */ `
  {
    #ifdef KRONENFORM
    vec3 impA = textureGrad(uImpNormal, impUvA, impDx, impDy).xyz;
    vec3 impB = textureGrad(uImpNormal, impUvB, impDx, impDy).xyz;
    vec3 nb = mix(impA, impB, vMisch) * 2.0 - 1.0;
    nb /= vec3(impKronenbreite, impKronenbreite, impAstMass);
    #else
    vec3 nb = mix(texture2D(uImpNormal, impUvA).xyz, texture2D(uImpNormal, impUvB).xyz, vMisch) * 2.0 - 1.0;
    #endif
    normal = normalize(vImpZuSicht * vec3(nb.x, nb.z, -nb.y));
  }
`;

const TEXTUREN = new Map<string, THREE.Texture>();
function karte(datei: string, farbe: boolean): THREE.Texture {
  let t = TEXTUREN.get(datei);
  if (!t) {
    t = new THREE.TextureLoader().load(`/material/${datei}.webp`);
    t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    TEXTUREN.set(datei, t);
  }
  return t;
}

/** D1721 teilt die Farbkarte samt Deckung mit der Fernstufe. */
export function impostorFarbe(datei: string) {
  return karte(`${datei}-farbe`, true);
}

/**
 * Material eines Impostors. `datei` = Registername (`baum-buche-0-fern`), die Karten heissen `<datei>-farbe/-normal`.
 * Geteilt wird je Datei (Cache), `ueberblend` ist das Uniform der Szene (dasselbe Objekt wie im Netzmaterial).
 */
const MATERIALIEN = new Map<string, THREE.MeshStandardMaterial>();
export function impostorMaterial(
  datei: string, rahmen: ImpostorRahmen, ueberblend: { value: THREE.Vector2 }, form?: Kronenform, wildbirke = false, geneigt = false,
): THREE.MeshStandardMaterial {
  const zusatz = (wildbirke ? '-wildbirke' : '') + (geneigt ? '-geneigt' : '');
  const schluessel = (form ? `${datei}:weltkrone` : datei) + zusatz;
  let m = MATERIALIEN.get(schluessel);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  if (geneigt) m.defines = { ...m.defines, LICHTNEIGUNG: 1 };
  if (form) m.defines = { ...m.defines, KRONENFORM: 1 };
  const farbe = impostorFarbe(datei), normal = karte(`${datei}-normal`, false);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uImpFarbe = { value: farbe };
    shader.uniforms.uImpNormal = { value: normal };
    shader.uniforms.uAnsichten = { value: rahmen.ansichten };
    shader.uniforms.uUeberblend = ueberblend;
    if (form) {
      const unten = kronenHoehe(rahmen.unten, form), oben = kronenHoehe(rahmen.unten + rahmen.hoehe, form);
      shader.uniforms.uKroneRahmen = { value: new THREE.Vector4(rahmen.hoehe, rahmen.unten, oben - unten, unten) };
      shader.uniforms.uKroneForm = { value: new THREE.Vector4(form.hoehe, form.breite, form.astAnsatz, form.astAbstand) };
      shader.uniforms.uWuchsetagen = { value: new THREE.Vector3(...form.etagen) };
      shader.uniforms.uWuchslicht = { value: new THREE.Vector4(...form.licht, form.gegenast, form.hoehe / rahmen.breite) };
      shader.uniforms.uBreitenfaktor = { value: rahmenbreite(rahmen, form) / rahmen.breite };
      shader.uniforms.uKroneEtage = { value: new THREE.Vector2(form.astEnde, form.fuelle) };
    }
    const hoehe = wildbirke ? 'vBirkenHoehe = transformed.y * impHoehe;' : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + IMPOSTOR_PARS_VERTEX + (wildbirke ? 'varying float vBirkenHoehe;' : ''))
      .replace('#include <project_vertex>', '#ifdef USE_INSTANCING\n' + IMPOSTOR_PROJEKTION + hoehe + '\n#else\n#include <project_vertex>\n#endif')
      // Schatten/Nebel/Weltlage lesen danach `mvPosition`; `worldpos_vertex` nimmt sonst die ungedrehte Lage.
      .replace('#include <worldpos_vertex>', '#ifdef USE_INSTANCING\nvec4 worldPosition = vec4(welt, 1.0);\n#else\n#include <worldpos_vertex>\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + IMPOSTOR_PARS_FRAGMENT + (wildbirke ? WILDBIRKE_FERN_GLSL : ''))
      .replace('#include <map_fragment>', '#include <map_fragment>' + impostorFarbschritt(wildbirke))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + IMPOSTOR_NORMALE);
  };
  m.customProgramCacheKey = () => (form ? 'brachland-impostor-weltkrone' : 'brachland-impostor-v1') + zusatz;
  MATERIALIEN.set(schluessel, m);
  return m;
}
