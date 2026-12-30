/** D1705. Das normale Alphablenden hat nur einen Durchlass für alle
 * Grundfarben. Ein kleiner multiplikativer Vorlauf auf denselben Dreiecken
 * trägt die Differenz zur schwächsten Absorption. Keine Kopie des Bildes. */
import * as THREE from 'three';
import { BACHWERTE } from '../engine/bachfein.js';
import { PHYSIK } from '../engine/physik.js';
import { BACHFEIN, bachstand } from '../spiel/bachfein.js';

const [rot, gruen, blau] = BACHWERTE.fein.absorptionProM;
export const BACHUNIFORMEN = {
  uBachHub: { get value() { return bachstand().hub; } },
  uBachTempo: { get value() { return bachstand().tempoFaktor; } },
  uBachFluss: { get value() { return bachstand().faktor; } },
  uBachTruebe: { get value() { return bachstand().truebung; } },
};

export const BACHPEGEL_GLSL = BACHFEIN.pegel ? /* glsl */ `
  if (wasserlauf.w > 3.5) {
    transformed.y += uBachHub * bachgang.x;
    if (wasserlauf.w >= 6.) {
      float q0 = ${BACHWERTE.abfluss.toFixed(6)};
      float zuwachs = uBachHub * (bachprofil.x + uBachHub*bachprofil.y);
      float volumen = uBachHub * (bachprofil.z + uBachHub*bachprofil.w);
      vWasserlauf.xy *= uBachFluss / (1. + length(wasserlauf.xy)*zuwachs/q0);
      vBand.y = (uv.y + volumen/q0)/uBachFluss;
      vWasserlauf.z = wasserlauf.z + uBachHub * bachgang.x;
    } else {
      // Feste Flugbahn. Der Mehrabfluss verdickt den freien Strahl.
      vWasserlauf.z *= uBachFluss;
    }
  }` : '';

export const BACHWEG_GLSL = /* glsl */ `
  // Geometrische Normale für den Lichtweg, die kleineren Kapillarwellen
  // ändern nur die Richtung des Glanzes. Brechungsindex wie im Wasserband.
  float bachweg(vec3 blick, vec4 lauf, float t) {
    bool flug = lauf.w < 5.5;
    vec3 n = vec3(0.,1.,0.);
    if (flug) {
      float v = max(.001,length(lauf.xy));
      vec2 fall = lauf.xy * (${PHYSIK.schwerkraft.toFixed(4)} * t / v);
      n = normalize(vec3(fall.x,v,fall.y));
    }
    float c = dot(normalize(blick), mat3(viewMatrix)*n);
    return max(0.,lauf.z) * ((flug ? 0. : 1.) + inversesqrt(1.-(1.-c*c)/(1.333*1.333)));
  }`;

export const BACHKONZENTRATION_GLSL = /* glsl */ `
    float lichtweg = bachweg(vViewPosition,vWasserlauf,vBand.y);
    float verlust = ${(blau + BACHWERTE.fein.streuungProM).toFixed(6)} + uBachTruebe*${BACHWERTE.fein.schluffProM.toFixed(6)};
    float durchlass = exp(-verlust*lichtweg)*(1.-luft);`;

/** Das einzige zusammenhängende Nahband aus dem Sammelpuffer herausgreifen.
 * Eigene Attributhüllen auf Teilsichten, damit der Abbau keine fremden
 * GPU-Puffer abmeldet. Die Ferne und alle anderen Gewässer fallen heraus. */
export function bachfilter(g: THREE.BufferGeometry) {
  const lauf = g.getAttribute('wasserlauf');
  if (!lauf || !g.hasAttribute('bachwirbel')) return;
  let a = 0;
  while (a < lauf.count && lauf.getW(a) <= 3.5) a += 3;
  if (a === lauf.count) return;
  let b = a;
  while (b < lauf.count && lauf.getW(b) > 3.5) b += 3;
  const band = new THREE.BufferGeometry();
  for (const name of ['position','wasserlauf','uv', ...(BACHFEIN.pegel ? ['bachgang','bachprofil'] : [])]) {
    const { array, itemSize } = g.getAttribute(name);
    band.setAttribute(name, new THREE.BufferAttribute(array.subarray(a*itemSize,b*itemSize), itemSize));
  }
  band.computeBoundingSphere();
  band.boundingSphere!.radius += BACHWERTE.fein.hubMaxM;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: BACHUNIFORMEN,
    vertexShader: `
      attribute vec4 wasserlauf;
      ${BACHFEIN.pegel ? 'attribute vec4 bachgang, bachprofil;' : ''}
      uniform float uBachHub, uBachTempo, uBachFluss;
      varying vec2 vBand;
      centroid varying vec4 vWasserlauf;
      varying vec3 vBlick;
      void main() {
        vec3 transformed = position;
        vBand = uv;
        vWasserlauf = wasserlauf;
        ${BACHPEGEL_GLSL}
        vec4 ort = modelViewMatrix * vec4(transformed,1.);
        vBlick = -ort.xyz;
        gl_Position = projectionMatrix * ort;
      }`,
    fragmentShader: `
      varying vec2 vBand;
      centroid varying vec4 vWasserlauf;
      varying vec3 vBlick;
      ${BACHWEG_GLSL}
      void main() {
        float weg = bachweg(vBlick,vWasserlauf,vBand.y);
        vec3 differenz = vec3(${(rot-blau).toFixed(6)},${(gruen-blau).toFixed(6)},0.);
        gl_FragColor = vec4(exp(-differenz*weg),1.);
      }`,
  });
  material.userData.istWasser = true;
  const netz = new THREE.Mesh(band, material);
  netz.renderOrder = -1;
  return netz;
}
