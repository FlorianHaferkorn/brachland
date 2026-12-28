import * as THREE from 'three';
import type { Hauslage } from './hauslage.js';

/** D1721. Näherung für fehlende diffuse Rückstrahlung im Freien.
 * Bezugsfläche ist dasselbe matte Material senkrecht zur Sonne. Setzung
 * nach Flo: E_ind / (E_dir + E_ind) = 0,19 in offenem Mittagsschatten.
 * E_dir ist die direkte Normalbestrahlung, kein Wert aus dem Ausgabebild. */
export const SCHATTENANTEIL = .19;
export const STREUFAKTOR = SCHATTENANTEIL/(1-SCHATTENANTEIL);

/** Nach Scan, Haus- und Ortsverdeckung, vor der Tonkurve. Von der
 * Mindestbestrahlung abziehen, was die Fläche bereits erreicht. Damit
 * bleibt der direkte Strahl einschließlich Schattenkarte unangetastet.
 * Unter der Laube und in Fugen weniger Rücklicht. Bei tief stehender
 * Sonne begrenzt der Einfallswinkel auf die Wiese die Rückstrahlung. */
export function mitHauslicht(fragment: string, gewicht: string, sicht = '1.') {
  const stelle = 'vec3 totalDiffuse =';
  return fragment.replace(stelle, /* glsl */ `
    #if NUM_DIR_LIGHTS > 0
      float hausAnteil = ${gewicht};
      if (hausAnteil > 0.) {
        vec3 sonneHaus = directionalLights[0].direction * mat3(viewMatrix);
        float einfall = smoothstep(0., .5, sonneHaus.y);
        vec3 streuHaus = BRDF_Lambert(material.diffuseContribution) * directionalLights[0].color
          * (${STREUFAKTOR.toFixed(8)} * einfall * mix(.60,1.,${sicht}));
        vec3 fehltHaus = streuHaus - reflectedLight.directDiffuse - reflectedLight.indirectDiffuse;
        reflectedLight.indirectDiffuse += hausAnteil * max(vec3(0.), fehltHaus);
      }
    #endif
    ${stelle}`);
}

/** Kies, Wein und Windkarten teilen die radiale Grenze mit dem Boden. */
export function mitSaumlicht(m:THREE.MeshStandardMaterial, l:Hauslage) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-hauslicht';
  m.onBeforeCompile=(sh,gl)=>{
    vorher.call(m,sh,gl);
    sh.uniforms.uHausort={value:new THREE.Vector4(l.mx,l.mz,Math.cos(l.drehung),-Math.sin(l.drehung))};
    sh.uniforms.uHausRand={value:new THREE.Vector3(l.b.laenge/2,l.b.breite/2,l.b.spiel.umfeld.radiusM)};
    sh.fragmentShader='uniform vec4 uHausort; uniform vec3 uHausRand;\n'+
      mitHauslicht(sh.fragmentShader,'1.-smoothstep(uHausRand.z-1.,uHausRand.z,abstandHaus)')
        .replace('#include <lights_physical_fragment>',`
          vec2 punktHaus = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz - uHausort.xy;
          vec2 ortHaus = vec2(dot(punktHaus,uHausort.zw),dot(punktHaus,vec2(-uHausort.w,uHausort.z)));
          float abstandHaus = length(max(vec2(0.),abs(ortHaus)-uHausRand.xy));
          #include <lights_physical_fragment>`);
  };
}
