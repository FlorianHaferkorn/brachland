/**
 * Materialien am Torfstadel (D1430). Die Laterne leuchtet als `SpotLight` in den Halbraum vor der Torwand, so fällt ohne
 * Schattenkarte kein Licht durch den Stadel. Die Wand, an der sie hängt, liegt hinter diesem Halbraum; `LATERNE_WAND` rechnet
 * ihren Anteil hier mit demselben Abstandsgesetz nach.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { MOOSDECKUNG } from './dachbewuchs.js';
import { DIELE, TORWAND } from './torfstadel.js';
import { DACH } from './torfstadelbau.js';

export interface Laternenwerte { ort: { value: THREE.Vector3 }; licht: { value: THREE.Color }; wand: { value: THREE.Vector2 }; zeit: { value: number } }
/** Halber Öffnungswinkel des Laternenlichts und Breite seines weichen Rands. */
export const KEGEL = { winkel: 1.50, saum: .22, weite: 17 };

function bild(name: string, farbig = false): THREE.Texture {
  const t = ladeBild(`/material/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (farbig) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const LATERNE_KOPF = /* glsl */`
uniform vec3 uLaterne, uLaternenlicht;
uniform vec2 uTorwand;
/** Beleuchtungsstärke der Laterne an der Wand, die der Kegel des SpotLight nicht erfasst. */
vec3 laterneWand(vec3 p, vec3 n) {
  vec3 l = uLaterne - p; float d2 = max(dot(l, l), .01), d = sqrt(d2); l /= d;
  // Der Dachüberstand schirmt alles ab, was über seiner Unterseite liegt.
  float t = dot(p.xz - vec2(${TORWAND.x.toFixed(3)}, ${TORWAND.z.toFixed(3)}), uTorwand), frei = 1. - smoothstep(.02, .05, p.y - (${(DIELE + DACH.trauf).toFixed(3)} - ${Math.tan(DACH.neigung).toFixed(4)} * t));
  float imKegel = smoothstep(${Math.cos(KEGEL.winkel).toFixed(4)}, ${Math.cos(KEGEL.winkel * (1 - KEGEL.saum)).toFixed(4)}, dot(-l.xz, uTorwand));
  return uLaternenlicht * (frei * max(dot(n, l), 0.) * (1. - imKegel) / d2);
}`;

/** Reliefkarte des Holzes; nach ihr verteilt sich das Moos auf Brettern und Dach. */
export const holzrelief = () => bild('dorf-holz-relief');

/** Bretter und Torf: Ton je Punkt, Moos als Zusatzwert. */
export function moorstoff(stoff: 'holz' | 'torf', w: Laternenwerte, nass = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild(stoff === 'holz' ? 'dorf-holz' : 'dorf-putz'), normalMap: bild(stoff === 'holz' ? 'dorf-holz-relief' : 'dorf-erde-relief'), vertexColors: true, roughness: nass ? .55 : .92 });
  m.normalScale.setScalar(stoff === 'holz' ? 1.1 : 1.6); m.color.setScalar(2);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLaterne: w.ort, uLaternenlicht: w.licht, uTorwand: w.wand });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float moos;\nvarying float vMoos;\nvarying vec3 vMoorPos, vMoorN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMoos = moos; vMoorPos = position; vMoorN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMoos;\nvarying vec3 vMoorPos, vMoorN;\nfloat moorMoos = 0.;' + MOOSDECKUNG + LATERNE_KOPF)
      .replace('#include <map_fragment>', stoff === 'holz' ? /* glsl */`#include <map_fragment>
  // Alte Bretter reißen längs auf; die Maserung trägt mehr Tiefe als auf gehobeltem Holz.
  diffuseColor.rgb *= .62 + .76 * smoothstep(.25, .62, texture2D(map, vMapUv * vec2(2.3, .7) + .31).r);` : /* glsl */`
  { float grob = texture2D(map, vMapUv * .9).b, fein = texture2D(map, vMapUv * 3.7).b; diffuseColor.rgb *= clamp(.5 + 2.4 * (grob - .5) + 1.6 * (fein - .5), .16, 1.1); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  {
    // An der Wand läuft das Muster mit der Wandlänge, auf dem Dach mit dem Grundriss.
    vec2 ort = abs(vMoorN.y) > .5 ? vMoorPos.xz : vec2(vMoorPos.z * vMoorN.x - vMoorPos.x * vMoorN.z, vMoorPos.y);
    float korn = texture2D(normalMap, ort * 1.3).b, polster = texture2D(normalMap, ort * .41 + .3, 1.5).b;
    moorMoos = moosdeckung(vMoos, korn, polster);
    vec3 moos = mix(vec3(.018, .022, .008), vec3(.066, .074, .022), clamp(korn * 1.5 - .25, 0., 1.));
    diffuseColor.rgb = mix(diffuseColor.rgb, moos, moorMoos * .9);
  }`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
#ifdef USE_NORMALMAP_TANGENTSPACE
  { vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2. - 1., 1.); mapN.xy *= normalScale * (1. - .6 * moorMoos); normal = normalize(tbn * mapN); }
#endif`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  reflectedLight.directDiffuse += laterneWand(vMoorPos, inverseTransformDirection(normal, viewMatrix)) * BRDF_Lambert(diffuseColor.rgb);`);
  };
  m.customProgramCacheKey = () => 'moorstoff-1430-' + stoff;
  return m;
}

/**
 * Nasser Torfboden mit Pfützen. Das Wasser spiegelt rechnerisch: Der gespiegelte Blickstrahl trifft Torwand, Seitenwand,
 * Waldsaum oder Himmel, und die Laterne erscheint dort, wo er an ihr vorbeiläuft. Ein zweites Bild der Szene entsteht nicht.
 * Benannte Abweichung (D398): `ZUGABE` hebt die Spiegelung über Fresnel an, weil das Spiel den hellen Himmelsrand hinter dem Wald nicht im Lichtfeld führt.
 */
export const ZUGABE = 1.6;
export function torfbodenmaterial(w: Laternenwerte): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild('dorf-erde', true), normalMap: bild('dorf-erde-relief'), roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLaterne: w.ort, uLaternenlicht: w.licht, uTorwand: w.wand, uZeit: w.zeit });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 erde;\nvarying vec2 vErde;\nvarying vec3 vMoorPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vErde = erde; vMoorPos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec2 vErde;
varying vec3 vMoorPos;
uniform vec3 uLaterne, uLaternenlicht;
uniform vec2 uTorwand;
uniform float uZeit;
float torfWasser = 0., torfNass = 0.;`)
      .replace('#include <map_fragment>', /* glsl */`
  {
    float korn = texture2D(normalMap, vMapUv).b, breit = texture2D(normalMap, vMapUv * .37 + .2).b;
    if (vErde.x + (korn - .5) * .5 + (breit - .5) * .6 < .42) discard;
    vec3 f = mix(texture2D(map, vMapUv).rgb, texture2D(map, vMapUv, 3.5).rgb, .4), f2 = texture2D(map, vMapUv * .37 + .2).rgb;
    diffuseColor.rgb = f * (.55 + 3.6 * dot(f2, vec3(.33))) * vec3(.60, .47, .37);
    // Wassertiefe in Metern; das Korn des Bodens ragt 1 bis 2 cm hinein und zerfranst das Ufer.
    float tiefe = vErde.y - (korn - .5) * .022 - (breit - .5) * .016;
    torfWasser = smoothstep(-.0012, .0012, tiefe);
    torfNass = smoothstep(-.075, -.004, tiefe) * .75 + .25 * smoothstep(.45, .62, breit);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.46, .42, .38), torfNass);
    // Moorwasser ist braun: Nach wenigen Zentimetern sieht man keinen Grund mehr.
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.010, .007, .004), diffuseColor.rgb * vec3(.7, .55, .4), exp(-max(tiefe, 0.) * 45.)), torfWasser);
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, torfNass * (1. - torfWasser));')
      .replace('#include <normal_fragment_maps>', /* glsl */`
  normal = normalize(tbn * vec3((texture2D(normalMap, vNormalMapUv).xy * 2. - 1.) * 1.1 * (1. - torfWasser), 1.));
  if (torfWasser > .5) normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  if (torfWasser > 0.) {
    vec3 d = normalize(vMoorPos - cameraPosition);
    vec2 welle = (texture2D(normalMap, vMoorPos.xz * .55 + uZeit * vec2(.011, .007)).xy + texture2D(normalMap, vMoorPos.zx * .83 - uZeit * vec2(.008, .013)).xy - 1.) * .035;
    vec3 r = normalize(vec3(d.x + welle.x, -d.y, d.z + welle.y));
    float spiegel = min(1., ${ZUGABE.toFixed(2)} * (.02 + .98 * pow(1. - clamp(-d.y, 0., 1.), 5.)));
    vec3 himmel = vec3(0.), ambi = getAmbientLightIrradiance(ambientLightColor);
    #if NUM_HEMI_LIGHTS > 0
      himmel = RECIPROCAL_PI * mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-.1, .4, r.y));
      ambi += .5 * (hemisphereLights[0].groundColor + hemisphereLights[0].skyColor);
    #endif
    // Waldsaum: Die Fichten sind rund 25 m hoch und stehen 25 bis 35 m entfernt, ihre Wipfel reichen also bis etwa 40°, dazwischen klaffen Lücken.
    // Unter der Krone steht heller Dunst zwischen den Stämmen.
    float az = atan(r.x, r.z), zacken = abs(fract(az * 4.1 + .3 * sin(az * 9.)) - .5) * 2., saum = .60 - .40 * zacken + .05 * sin(az * 47.) + .04 * sin(az * 23. + r.y * 40.);
    float krone = smoothstep(saum + .04, saum - .04, r.y), stamm = smoothstep(.10, .22, abs(fract(az * 8.7 + .2 * sin(az * 5.)) - .5)), dunst = (1. - smoothstep(.10, .30, r.y)) * stamm;
    vec3 bild = himmel * mix(1.25, mix(.10, .60, dunst), krone);
    // Stadel als Quader im Wandsystem.
    vec2 a = vec2(${TORWAND.ax.toFixed(4)}, ${TORWAND.az.toFixed(4)}), q = vMoorPos.xz - vec2(${TORWAND.x.toFixed(3)}, ${TORWAND.z.toFixed(3)});
    float ps = dot(q, a), pt = dot(q, uTorwand), rs = dot(r.xz, a), rt = dot(r.xz, uTorwand);
    float t1 = rt < -1e-4 ? -pt / rt : -1., t2 = rs < -1e-4 ? (${TORWAND.lang.toFixed(2)} - ps) / rs : -1.;
    float s1 = ps + rs * t1, y1 = vMoorPos.y + r.y * t1 - ${DIELE.toFixed(1)}, u2 = pt + rt * t2, y2 = vMoorPos.y + r.y * t2 - ${DIELE.toFixed(1)};
    bool vorn = t1 > 0. && s1 > -.3 && s1 < ${(TORWAND.lang + .3).toFixed(2)} && y1 < ${(DACH.trauf + .12).toFixed(2)};
    bool seite = t2 > 0. && u2 < 0. && u2 > ${(-TORWAND.tief).toFixed(2)} && y2 < ${(DACH.trauf + .3).toFixed(2)};
    if (vorn || seite) {
      float lauf = vorn ? s1 : u2, y = vorn ? y1 : y2, brett = lauf / .175, rand = abs(fract(brett) - .5), ton = .7 + .6 * fract(sin(floor(brett) * 12.9) * 437.5);
      vec3 holz = vec3(.115, .098, .078) * ton * (1. - .9 * smoothstep(.455, .49, rand)) * mix(.35, 1., smoothstep(0., .5, y)), e = ambi * .8;
      if (vorn) { vec3 l = uLaterne - vec3(vMoorPos.x + r.x * t1, vMoorPos.y + r.y * t1, vMoorPos.z + r.z * t1); float d2 = dot(l, l); e += uLaternenlicht * abs(dot(l.xz, uTorwand)) / (d2 * sqrt(d2)); }
      bild = holz * e * RECIPROCAL_PI;
    }
    // Flamme: Kleine Wellen ziehen ihr Bild in die Länge.
    vec3 zu = uLaterne - vMoorPos; float nah = dot(zu, r); vec3 ab = zu - r * nah; float br = .022 + .007 * length(zu);
    if (nah > 0. && pt > 0.) bild += uLaternenlicht * .5 * exp(-dot(ab.xz, ab.xz) / (br * br) - ab.y * ab.y / (br * br * 40.));
    reflectedLight.directSpecular *= 1. - torfWasser;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, bild * spiegel, torfWasser);
  }`);
  };
  m.customProgramCacheKey = () => 'torfboden-1430';
  return m;
}

/** Zylinder und Flamme der Laterne: Glas mit Rußrand, darin eine Flamme. Reine Lichtquelle. */
export function laternenglas(w: Laternenwerte): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLaterne: w.ort, uLaternenlicht: w.licht },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec3 vP, vN; uniform vec3 uLaterne, uLaternenlicht;
      void main() {
        vec3 d = normalize(vP - cameraPosition), zu = uLaterne - vec3(0., .012, 0.) - vP; vec3 ab = zu - d * dot(zu, d); float quer = length(ab.xz);
        float flamme = exp(-pow(quer / (.013 * (1. - .5 * smoothstep(-.03, .04, -ab.y))), 2.) - pow(ab.y / .027, 2.)), schein = exp(-dot(ab, ab) / .0016), kante = pow(1. - abs(dot(normalize(vN), d)), 3.);
        gl_FragColor = vec4(uLaternenlicht * (flamme * 9. + schein * .55 + .06 + .12 * kante) + vec3(.02), 1.);
      }`,
  });
}
