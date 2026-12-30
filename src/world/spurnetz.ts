/** D1551: Die vorhandenen Bodenmaterialien teilen eine Tiefenkarte je Region. */
import * as THREE from 'three';
import type { Fussspuren } from '../data/schema.js';
import { KANTE_M, NEIGUNG, SEITE, spurkarte, TIEFE_M } from '../spiel/spurkarte.js';

export function baueSpurkarte(w: Fussspuren) {
  const feld = spurkarte(w);
  const karte = new THREE.DataTexture(feld.daten, SEITE, SEITE, THREE.RGBAFormat);
  karte.wrapS = karte.wrapT = THREE.RepeatWrapping;
  karte.magFilter = karte.minFilter = THREE.LinearFilter;
  karte.generateMipmaps = false;
  karte.needsUpdate = true;
  const mitte = new THREE.Vector2();
  const r = w.relief;
  return {
    uniformen: {
      uSpurkarte: { value: karte }, uSpurmitte: { value: mitte },
      uSpurradius: { value: w.umkreisM },
      uSpurstoff: { value: new THREE.Vector4(w.boden.torfM, r.verdeckung, r.feuchteanteil, r.rauheitNass) },
    },
    setze: feld.setze,
    weiter(x: number, z: number, dt: number) {
      mitte.set(x, z);
      if (feld.weiter(x, z, dt)) karte.needsUpdate = true;
    },
    entsorge() { karte.dispose(); },
  };
}

export type Spuruniformen = ReturnType<typeof baueSpurkarte>['uniformen'];

// Die Ableitungen stammen aus demselben Stempel wie die Tiefe. Explizite
// Stufe 0 braucht im ortsabhängigen Zweig keine Bildschirmableitungen.
export const SPUR_GLSL = /* glsl */ `
uniform sampler2D uSpurkarte;
uniform vec2 uSpurmitte;
uniform float uSpurradius;
uniform vec4 uSpurstoff;
vec4 frischerTritt(vec2 ort) {
  float weg = distance(ort, uSpurmitte);
  if (weg >= uSpurradius) return vec4(0.);
  vec4 probe = textureLod(uSpurkarte, ort / ${KANTE_M.toFixed(1)}, 0.);
  vec3 relief = (probe.rgb * 255. - 128.) * vec3(${NEIGUNG}, ${NEIGUNG}, ${TIEFE_M});
  float nah = 1. - smoothstep(.8 * uSpurradius, uSpurradius, weg);
  return vec4(relief * nah, probe.a);
}
float spurMulde(vec4 tritt) { return clamp(tritt.b / uSpurstoff.x, 0., 1.); }
`;

export const SPUR_AO = /* glsl */ `
  reflectedLight.indirectDiffuse *= 1. - uSpurstoff.y * spurMulde(fussspur);
`;

/** Normales Erdmaterial und Schlammfleck. Torf nutzt seine eigene Mischung
 * mit dem Wasserfilm und addiert die Tiefe schon vor der Wasserlinie. */
export function mitSpurrelief(m: THREE.MeshStandardMaterial, werte: Spuruniformen, gelaende: boolean) {
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-fussspuren';
  m.onBeforeCompile = (s, renderer) => {
    vorher.call(m, s, renderer);
    Object.assign(s.uniforms, werte);
    const ort = gelaende ? 'vWeltPos.xz' : '(cameraPosition - vViewPosition * mat3(viewMatrix)).xz';
    s.fragmentShader = SPUR_GLSL + s.fragmentShader
      .replace('#include <normal_fragment_begin>', /* glsl */ `
        vec4 fussspur = frischerTritt(${ort});
        float spurNass = spurMulde(fussspur) * fussspur.a;
        diffuseColor.rgb *= 1. - uSpurstoff.z * spurNass;
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, uSpurstoff.w), spurNass);
        #include <normal_fragment_begin>`)
      .replace('#include <lights_physical_fragment>', /* glsl */ `
        normal = normalize(normal + mat3(viewMatrix) * vec3(fussspur.r, 0., fussspur.g));
        #include <lights_physical_fragment>`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + SPUR_AO);
  };
  return m;
}
