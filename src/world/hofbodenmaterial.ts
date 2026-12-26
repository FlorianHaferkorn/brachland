/**
 * Festgetretene Erde mit Kies und einer Pfütze (D1410). Die Pfütze spiegelt die beiden Hofwände rechnerisch: Der gespiegelte
 * Blickstrahl trifft Traufwand, Giebelwand, Dach oder Himmel; ein zweites Bild der Szene entsteht dafür nicht.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { trittbild } from './torfstadelmaterial.js';
import { KACHEL, SPANNE } from './trittboden.js';
import { ECKE, GIEBELWAND, TRAUFWAND } from './wirtshof.js';

/** Benannte Abweichung (D398): hebt die Spiegelung über Fresnel an, wie am Torfstadel. Ein Bildschirm zeigt den Unterschied zwischen Himmel und Lehm sonst nicht. */
const ZUGABE = 2.2, GRUNDGLANZ = .055;
export function hofbodenmaterial(boden: number, traufe: number): THREE.MeshStandardMaterial {
  const bild = (name: string, farbig: boolean) => { const t = ladeBild(`/material/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (farbig) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const m = new THREE.MeshStandardMaterial({ map: bild('dorf-erde', true), normalMap: bild('dorf-erde-relief', false), roughness: .96, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTritt: { value: trittbild() }, uEcke: { value: new THREE.Vector4(ECKE.x, ECKE.z, boden, traufe) }, uAchsen: { value: new THREE.Vector4(ECKE.ax, ECKE.az, ECKE.bx, ECKE.bz) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 erde;\nvarying vec2 vErde;\nvarying vec3 vHofPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vErde = erde; vHofPos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec2 vErde;
varying vec3 vHofPos;
uniform vec4 uEcke, uAchsen;
uniform sampler2D uTritt;
float hofWasser = 0., hofNass = 0., hofFilm = 0.;
vec2 hofNeigung = vec2(0.);`)
      .replace('#include <map_fragment>', /* glsl */`
  {
    float hoehe = texture2D(normalMap, vMapUv).b, breit = texture2D(normalMap, vMapUv * .37 + .2).b;
    // Der Rand franst an der Höhe des Bodens aus; darunter liegt die Grasnarbe.
    if (vErde.x + (hoehe - .5) * .42 + (breit - .5) * .34 < .40) discard;
    vec3 f = mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv, 3.5).rgb, .62), f2 = texture2D(map, vMapUv * .37 + .2).rgb;
    diffuseColor.rgb = f * (.55 + 3.6 * dot(f2, vec3(.33))) * vec3(.86, .82, .78);
    // Tritt verdichtet und dunkelt, am Rand bleibt loser Staub.
    diffuseColor.rgb *= mix(1.45, 1.12, smoothstep(.4, 1., vErde.x));
    // D1437, wie am Torfstadel: Tritte im weichen Rand laufen zuerst voll, davor glänzt ein Film auf dem Lehm. Der Wert ufer zählt Meter vom Wasserrand.
    vec4 tritt = texture2D(uTritt, vHofPos.xz / ${KACHEL.toFixed(1)});
    float weich = 1. - smoothstep(.25, .9, -vErde.y), hub = (tritt.b - .5) * ${SPANNE.toFixed(2)};
    float ufer = vErde.y - hub * 5. * weich + (.5 - hoehe) * .05 + (.5 - breit) * .08, fw = fwidth(ufer) * .7;
    hofNeigung = (tritt.rg - .5) * 2.5 * weich;
    hofNass = smoothstep(-.34, -.02, ufer);
    hofFilm = smoothstep(-.13, -.01, ufer);
    hofWasser = smoothstep(-.006 - fw, .012 + fw, ufer);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.52, .48, .44), hofNass);
    // Aufgewühlter Lehm trübt das Wasser: Nach wenigen Zentimetern sieht man statt des Grunds eine blasse Brühe.
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.088, .070, .050), diffuseColor.rgb * vec3(.80, .76, .70), exp(-9. * max(ufer, 0.))), hofWasser);
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .62, hofNass), .34, hofFilm);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
  {
    vec2 n = (texture2D(normalMap, vNormalMapUv).xy * 2. - 1.) * .8 * (1. - hofWasser);
    vec3 oben = inverseTransformDirection(normalize(tbn * vec3(n, 1.)), viewMatrix);
    oben = normalize(oben + vec3(hofNeigung.x, 0., hofNeigung.y) * .7 * (1. - .5 * hofFilm));
    normal = normalize((viewMatrix * vec4(mix(oben, vec3(0., 1., 0.), hofWasser), 0.)).xyz);
  }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  if (hofFilm > 0.) {
    vec3 d = normalize(vHofPos - cameraPosition), nWelt = inverseTransformDirection(normal, viewMatrix);
    // Leichter Wind: Das Bild im Wasser steht nie ganz still und bricht zum Ufer hin.
    vec2 kraeusel = (texture2D(normalMap, vMapUv * .9).xy + texture2D(normalMap, vMapUv * .31 + .4).xy - 1.) * .014;
    vec3 r = reflect(d, nWelt); r = normalize(vec3(r.x + kraeusel.x, max(r.y, .02), r.z + kraeusel.y));
    float spiegel = min(1., ${GRUNDGLANZ.toFixed(3)} + ${ZUGABE.toFixed(2)} * .98 * pow(1. - clamp(dot(-d, nWelt), 0., 1.), 5.));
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
      // Laibung, darin Rahmen, Pfosten und Kämpfer; nur die Felder dazwischen sind Glas.
      float laibung = (1. - smoothstep(.49, .53, mitte)) * smoothstep(.97, 1.01, y) * (1. - smoothstep(2.22, 2.26, y));
      float fenster = (1. - smoothstep(.38, .42, mitte)) * smoothstep(.035, .06, mitte) * smoothstep(1.08, 1.12, y) * (1. - smoothstep(2.10, 2.14, y)) * smoothstep(.025, .05, abs(y - 1.78));
      vec3 stoff = mix(vec3(.46, .39, .29) * mix(.5, 1., smoothstep(.35, .65, y)), vec3(.16, .085, .055), dach);
      // Unruhe des alten Putzes, sonst wirkt das Spiegelbild wie eine Platte.
      stoff *= 1. + .8 * (texture2D(normalMap, vec2(lauf, y) / 4.1, 3.).b - .5);
      // Unter der Traufe liegt ein Schattenstreifen.
      if (anTraufe) stoff *= 1. - .6 * smoothstep(.45, .12, abs(y - uEcke.w + .15));
      stoff = mix(stoff, vec3(.075, .088, .070), laibung);
      bild = licht * RECIPROCAL_PI * mix(stoff, vec3(.02), fenster);
      if (anTraufe) bild += vec3(.30, .15, .048) * fenster * step(abs(lauf - 8.4), .6) * (.45 + .55 * exp(-6. * ((lauf - 8.55) * (lauf - 8.55) + (y - 1.5) * (y - 1.5))));
    }
    reflectedLight.directSpecular *= 1. - hofWasser;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular + bild * spiegel * .5 * hofFilm * hofFilm, bild * spiegel, hofWasser);
  }`);
  };
  m.customProgramCacheKey = () => 'hofboden-1437';
  return m;
}
