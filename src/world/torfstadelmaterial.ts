/**
 * Materialien am Torfstadel (D1430). Die Laterne leuchtet als `SpotLight` in den Halbraum vor der Torwand, so fällt ohne
 * Schattenkarte kein Licht durch den Stadel. Die Wand, an der sie hängt, liegt hinter diesem Halbraum; `LATERNE_WAND` rechnet
 * ihren Anteil hier mit demselben Abstandsgesetz nach.
 */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { MOOSDECKUNG } from './dachbewuchs.js';
import { DIELE, TORWAND } from './torfstadel.js';
import { DACH } from './torfstadelbau.js';
import { SPUR_GLSL, SPUR_AO, type Spuruniformen } from './spurnetz.js';
import { KACHEL, SPANNE, trittkachel } from './trittboden.js';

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

let kachelbild: THREE.DataTexture | undefined;
/** Getretener Boden als Bild; eines für alle Orte. */
export function trittbild(): THREE.DataTexture {
  if (kachelbild) return kachelbild;
  const n = 512, t = new THREE.DataTexture(trittkachel(n), n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return kachelbild = t;
}
/**
 * Moorboden, lineare Farbe trocken und nass (D1436). Gemessen am Foto eines Pfads auf der Torfbank im Tarbeker Moor (Wikimedia Commons, nur angesehen):
 * Rot zu Grün 1,2 bis 1,7, je nasser und dunkler, desto näher an 1,2. Bis D1435 lag das Verhältnis bei 1,84, deshalb leuchtete der Boden im Laternenlicht rot.
 */
export const TORFFARBE = { trocken: [.125, .085, .060], nass: [.032, .0232, .0170], faser: [.190, .145, .085] } as const;
const v3 = (c: readonly number[]) => `vec3(${c.map(v => v.toFixed(4)).join(', ')})`;
/**
 * Moorboden mit Tritten, Radspuren und Pfützen. Das Wasser spiegelt rechnerisch: Der gespiegelte Blickstrahl trifft Torwand, Seitenwand,
 * Waldsaum oder Himmel, und die Laterne erscheint dort, wo er an ihr vorbeiläuft. Ein zweites Bild der Szene entsteht nicht. Am Ufer steht das
 * Wasser zuerst in den Tritten, davor glänzt ein Film auf dem Schlamm.
 * Benannte Abweichung (D398): `ZUGABE` hebt die Spiegelung über Fresnel an, weil das Spiel den hellen Himmelsrand hinter dem Wald nicht im Lichtfeld führt;
 * `GRUNDGLANZ` ersetzt die 2 % von senkrecht oben, damit die Pfütze auch dort als Wasser zu lesen ist.
 */
export const ZUGABE = 1.7, GRUNDGLANZ = .05;
export function torfbodenmaterial(w: Laternenwerte, spuren?: Spuruniformen): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild('dorf-erde', true), normalMap: bild('dorf-erde-relief'), roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLaterne: w.ort, uLaternenlicht: w.licht, uTorwand: w.wand, uZeit: w.zeit, uTritt: { value: trittbild() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 erde;\nattribute vec3 spur;\nvarying vec2 vErde;\nvarying vec3 vSpur;\nvarying vec3 vMoorPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vErde = erde; vSpur = spur; vMoorPos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec2 vErde;
varying vec3 vSpur, vMoorPos;
uniform sampler2D uTritt;
uniform vec3 uLaterne, uLaternenlicht;
uniform vec2 uTorwand;
uniform float uZeit;
float torfWasser = 0., torfFilm = 0., torfNass = 0.;
vec2 torfNeigung = vec2(0.);`)
      .replace('#include <map_fragment>', /* glsl */`
${spuren ? '  vec4 fussspur = frischerTritt(vMoorPos.xz);\n' : ''}  {
    float korn = texture2D(normalMap, vMapUv).b, breit = texture2D(normalMap, vMapUv * .37 + .2).b;
    if (vErde.x + ((korn - .5) * .5 + (breit - .5) * .6) * (1. - .75 * smoothstep(.50, .64, vErde.x)) < .42) discard;
    // Zwei Lagen Tritte, die zweite größer verdreht und flacher; in der Radspur laufen statt dessen Riefen längs.
    vec2 p = vMoorPos.xz / ${KACHEL.toFixed(1)};
    vec4 a = texture2D(uTritt, p), b = texture2D(uTritt, vec2(p.x * .57 - p.y * .41, p.x * .41 + p.y * .57) + .37), r = texture2D(uTritt, vec2(vSpur.x * .85, vSpur.y * .055));
    float rad = vSpur.z, hub = (mix(a.b + .55 * (b.b - .5), r.b + .35 * (a.b - .5), rad * .75) - .5) * ${SPANNE.toFixed(2)};
    torfNeigung = mix((a.rg - .5) * 2.5 + (b.rg - .5) * 1.0, (a.rg - .5) * .9, rad * .75);
${spuren ? '    hub -= fussspur.b;\n    torfNeigung += fussspur.rg;\n' : ''}    // Quer zur Fahrt stehen die Riefen steil; die Wegrichtung steckt in den Ableitungen von vSpur.
    vec2 gx = vec2(dFdx(vSpur.x), dFdy(vSpur.x)); vec3 px = dFdx(vMoorPos), py = dFdy(vMoorPos); float det = px.x * py.z - px.z * py.x;
    vec2 quer = abs(det) > 1e-9 ? vec2(gx.x * py.z - gx.y * px.z, gx.y * px.x - gx.x * py.x) / det : vec2(0.);
    torfNeigung += quer * (r.r - .5) * 2.4 * rad * step(dot(quer, quer), 4.);
    // Wassertiefe in Metern. Tritte und Krume ragen 1 bis 3 cm hinein oder hinunter: So läuft das Wasser flach und gezackt aus.
    float tiefe = vErde.y - hub * .8 - (breit - .5) * .02, weich = fwidth(tiefe) * .7;
    torfWasser = smoothstep(-.0008 - weich, .0035 + weich, tiefe);
    torfFilm = max(smoothstep(-.017, -.001, tiefe), .45 * rad * smoothstep(.004, -.012, hub) * smoothstep(.46, .60, breit));
    // Nass sind Ufer, Radspuren und die Tiefen der Tritte, trocken die Buckel; dazwischen wechselt es fleckig.
    torfNass = clamp(smoothstep(.40, .62, breit + rad * .13 - hub * 9.) * .85 + smoothstep(-.075, -.012, tiefe), 0., 1.);
    float mulm = dot(mix(texture2D(map, vMapUv * 1.6).rgb, texture2D(map, vMapUv * .37 + .2).rgb, .35), vec3(.333)) / .115;
    vec3 trocken = ${v3(TORFFARBE.trocken)}, nass = ${v3(TORFFARBE.nass)};
    diffuseColor.rgb = mix(trocken, nass, torfNass) * clamp(.35 + .65 * mulm, .4, 1.9) * clamp(1. + hub * 24., .35, 1.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${v3(TORFFARBE.faser)} * mix(1., .42, torfNass), max(a.a, b.a * .7) * .8 * (1. - .7 * rad));
    // Wo niemand fährt und tritt, setzt sich Moos in den Boden.
    float narbe = 1. - smoothstep(.60, .80, vErde.x + (breit - .5) * .5);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.030, .034, .014), vec3(.085, .078, .036), korn) * clamp(.4 + .6 * mulm, .4, 1.6), narbe * .78 * (1. - torfNass * .5));
    // Moorwasser ist tee- bis kaffeebraun: Der Grund verliert erst Blau, dann Grün; ab einer Handbreit bleibt nur Braunschwarz.
    float t = max(tiefe, 0.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0075, .0055, .0036) + diffuseColor.rgb * .8 * exp(-t * vec3(26., 40., 70.)), torfWasser);
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .62, torfNass), .40, torfFilm);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
  {
    vec3 oben = inverseTransformDirection(normal, viewMatrix); float glatt = 1. - .80 * torfFilm;
    oben = normalize(oben + vec3(torfNeigung.x, 0., torfNeigung.y) * 1.15 * glatt);
    normal = normalize((viewMatrix * vec4(mix(oben, vec3(0., 1., 0.), torfWasser), 0.)).xyz);
  }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  if (torfFilm > 0.) {
    vec3 d = normalize(vMoorPos - cameraPosition), nWelt = inverseTransformDirection(normal, viewMatrix);
    vec2 welle = (texture2D(normalMap, vMoorPos.xz * .55 + uZeit * vec2(.011, .007)).xy + texture2D(normalMap, vMoorPos.zx * .83 - uZeit * vec2(.008, .013)).xy - 1.) * .035;
    vec3 r = reflect(d, nWelt); r = normalize(vec3(r.x + welle.x, max(r.y, .02), r.z + welle.y));
    float spiegel = min(1., ${GRUNDGLANZ.toFixed(3)} + ${ZUGABE.toFixed(2)} * .98 * pow(1. - clamp(dot(-d, nWelt), 0., 1.), 5.));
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
    // Flamme: Kleine Wellen ziehen ihr Bild in die Länge, auf dem Schlammfilm zerläuft es ganz.
    vec3 zu = uLaterne - vMoorPos; float nah = dot(zu, r); vec3 ab = zu - r * nah; float br = (.022 + .007 * length(zu)) * mix(4., 1., torfWasser);
    if (nah > 0. && pt > 0.) bild += uLaternenlicht * mix(.05, .5, torfWasser) * exp(-dot(ab.xz, ab.xz) / (br * br) - ab.y * ab.y / (br * br * 40.));
    reflectedLight.directSpecular *= (1. - torfWasser) * (1. - .55 * torfFilm);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular + bild * spiegel * .55 * torfFilm * torfFilm, bild * spiegel, torfWasser);
  }`);
    if (spuren) {
      Object.assign(s.uniforms, spuren);
      // Die Torfdecke liegt über dem Gelände. Dieselbe Höhe speist Wasser,
      // Verdeckung und Farbe, dieselbe Neigung die normale Lichtrechnung.
      s.fragmentShader = SPUR_GLSL + s.fragmentShader
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + SPUR_AO);
    }
  };
  m.customProgramCacheKey = () => spuren ? 'torfboden-1436-fussspuren' : 'torfboden-1436';
  return m;
}

/** Zylinder und Flamme der Laterne: Glas mit Rußrand, darin eine Flamme. Reine Lichtquelle. */
export function laternenglas(w: Laternenwerte): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLaterne: w.ort, uLaternenlicht: w.licht },
    vertexShader: PHYSIK_AKTIV
      ? 'varying vec3 vP; varying vec3 vN; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
      : 'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec3 vP, vN; uniform vec3 uLaterne, uLaternenlicht;
      void main() {
        vec3 d = normalize(vP - cameraPosition), zu = uLaterne - vec3(0., .012, 0.) - vP; vec3 ab = zu - d * dot(zu, d); float quer = length(ab.xz);
        float flamme = exp(-pow(quer / (.013 * (1. - .5 * smoothstep(-.03, .04, -ab.y))), 2.) - pow(ab.y / .027, 2.)), schein = exp(-dot(ab, ab) / .0016), kante = pow(1. - abs(dot(normalize(vN), d)), 3.);
        gl_FragColor = vec4(uLaternenlicht * (flamme * 9. + schein * .55 + .06 + .12 * kante) + vec3(.02), 1.);
      }`,
  });
}
