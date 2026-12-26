/**
 * Festgetretene Erde mit Kies und einer Pfütze (D1410). Die Pfütze spiegelt die beiden Hofwände rechnerisch: Der gespiegelte
 * Blickstrahl trifft Traufwand, Giebelwand, Dach oder Himmel; ein zweites Bild der Szene entsteht dafür nicht.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { ECKE, GIEBELWAND, TRAUFWAND } from './wirtshof.js';

/** Benannte Abweichung (D398): hebt die Spiegelung über Fresnel an, wie am Torfstadel. Ein Bildschirm zeigt den Unterschied zwischen Himmel und Lehm sonst nicht. */
const ZUGABE = 2.6;
export function hofbodenmaterial(boden: number, traufe: number): THREE.MeshStandardMaterial {
  const bild = (name: string, farbig: boolean) => { const t = ladeBild(`/material/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (farbig) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const m = new THREE.MeshStandardMaterial({ map: bild('dorf-erde', true), normalMap: bild('dorf-erde-relief', false), roughness: .96, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uEcke: { value: new THREE.Vector4(ECKE.x, ECKE.z, boden, traufe) }, uAchsen: { value: new THREE.Vector4(ECKE.ax, ECKE.az, ECKE.bx, ECKE.bz) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 erde;\nvarying vec2 vErde;\nvarying vec3 vHofPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vErde = erde; vHofPos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec2 vErde;
varying vec3 vHofPos;
uniform vec4 uEcke, uAchsen;
float hofWasser = 0., hofNass = 0.;`)
      .replace('#include <map_fragment>', /* glsl */`
  {
    float hoehe = texture2D(normalMap, vMapUv).b, breit = texture2D(normalMap, vMapUv * .37 + .2).b;
    // Der Rand franst an der Höhe des Bodens aus; darunter liegt die Grasnarbe.
    if (vErde.x + (hoehe - .5) * .42 + (breit - .5) * .34 < .40) discard;
    vec3 f = mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv, 3.5).rgb, .62), f2 = texture2D(map, vMapUv * .37 + .2).rgb;
    diffuseColor.rgb = f * (.55 + 3.6 * dot(f2, vec3(.33))) * vec3(.86, .82, .78);
    // Tritt verdichtet und dunkelt, am Rand bleibt loser Staub.
    diffuseColor.rgb *= mix(1.45, 1.12, smoothstep(.4, 1., vErde.x));
    float ufer = vErde.y + (.5 - hoehe) * .11 + (.5 - breit) * .08;
    // Lehm saugt nur einen schmalen Saum voll; der Rand des Wassers bleibt scharf.
    hofNass = smoothstep(-.17, -.01, ufer);
    hofWasser = smoothstep(-.005, .005, ufer);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.52, .48, .44), hofNass);
    // Aufgewühlter Lehm trübt das Wasser: Nach wenigen Zentimetern sieht man statt des Grunds eine blasse Brühe.
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.088, .070, .050), diffuseColor.rgb * vec3(.80, .76, .70), exp(-9. * max(ufer, 0.))), hofWasser);
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .55, hofNass * (1. - hofWasser));')
      .replace('#include <normal_fragment_maps>', /* glsl */`
  {
    vec2 n = (texture2D(normalMap, vNormalMapUv).xy * 2. - 1.) * .8 * (1. - hofWasser);
    normal = normalize(tbn * vec3(n, 1.));
  }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  if (hofWasser > 0.) {
    vec3 d = normalize(vHofPos - cameraPosition);
    // Leichter Wind: Das Bild im Wasser steht nie ganz still und bricht zum Ufer hin.
    vec2 kraeusel = (texture2D(normalMap, vMapUv * .9).xy + texture2D(normalMap, vMapUv * .31 + .4).xy - 1.) * .03;
    vec3 r = normalize(vec3(d.x + kraeusel.x, -d.y, d.z + kraeusel.y));
    float spiegel = min(1., ${ZUGABE.toFixed(2)} * (.02 + .98 * pow(1. - clamp(-d.y, 0., 1.), 5.)));
    vec2 a = uAchsen.xy, b = uAchsen.zw, p = vHofPos.xz - uEcke.xy;
    float pa = dot(p, a), pb = dot(p, b), ra = dot(r.xz, a), rb = dot(r.xz, b);
    float tTraufe = rb < -1e-4 ? -pb / rb : 1e6, tGiebel = ra < -1e-4 ? -pa / ra : 1e6;
    bool anTraufe = tTraufe < tGiebel;
    float t = min(tTraufe, tGiebel), y = vHofPos.y + r.y * t - uEcke.z, lauf = anTraufe ? pa + ra * t : pb + rb * t;
    vec3 himmel = vec3(0.), strahl = normalize((viewMatrix * vec4(r, 0.)).xyz);
    #ifdef USE_ENVMAP
      himmel = getIBLRadiance(strahl, strahl, .1);
    #endif
    #if NUM_HEMI_LIGHTS > 0
      himmel = max(himmel, .6 * RECIPROCAL_PI * mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-.1, .5, r.y)));
    #endif
    vec3 bild = himmel;
    float wand = anTraufe ? step(lauf, ${TRAUFWAND.toFixed(2)}) * step(y, uEcke.w + 5.) : step(lauf, ${GIEBELWAND.toFixed(2)}) * step(y, 8.);
    if (t < 1e5 && wand > .5) {
      vec3 n = anTraufe ? vec3(b.x, 0., b.y) : vec3(a.x, 0., a.y), nv = normalize((viewMatrix * vec4(n, 0.)).xyz);
      vec3 licht = getAmbientLightIrradiance(ambientLightColor);
      #if NUM_HEMI_LIGHTS > 0
        licht += getHemisphereLightIrradiance(hemisphereLights[0], nv);
      #endif
      #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
        licht += getIBLIrradiance(nv);
      #endif
      #if NUM_DIR_LIGHTS > 0
        licht += directionalLights[0].color * max(0., dot(nv, directionalLights[0].direction)) * .45;
      #endif
      float dach = anTraufe ? smoothstep(-.05, .05, y - uEcke.w) : 0.;
      float raster = anTraufe ? (lauf - 1.68) / 3.362 : (lauf - 1.86) / 3.71, mitte = abs(raster - floor(raster + .5)) * (anTraufe ? 3.362 : 3.71);
      float fenster = (1. - smoothstep(.42, .50, mitte)) * smoothstep(1.0, 1.08, y) * (1. - smoothstep(2.16, 2.24, y));
      vec3 stoff = mix(vec3(.46, .39, .29) * mix(.5, 1., smoothstep(.35, .65, y)), vec3(.16, .085, .055), dach);
      // Unruhe des alten Putzes, sonst wirkt das Spiegelbild wie eine Platte.
      stoff *= 1. + 3.2 * (texture2D(normalMap, vec2(lauf, y) / 4.1, 3.).b - .5);
      bild = licht * RECIPROCAL_PI * mix(stoff, vec3(.05), fenster);
      if (anTraufe) bild += vec3(.20, .10, .032) * fenster * exp(-9. * ((lauf - 8.4) * (lauf - 8.4) + (y - 1.55) * (y - 1.55)));
    }
    reflectedLight.directSpecular *= 1. - hofWasser;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, bild * spiegel, hofWasser);
  }`);
  };
  m.customProgramCacheKey = () => 'hofboden-1414';
  return m;
}
