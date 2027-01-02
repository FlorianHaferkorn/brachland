/**
 * Decke der Hofzufahrt (D1420): alter Asphalt mit eingetieften Rissen und ausgebrochenem Rand, dahinter Kies über feuchter Erde. UV sind Meter im
 * System der Einfahrt (`hofzufahrt.ts`), `lage` trägt Deckung, Kies, Radspur und Mittelstreifen,
 * `kante` den Abstand zur Bruchkante und die Stirn darunter.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { DECKEL } from './hofzufahrt.js';
import { maleRisse, RISSBILD } from './hofzufahrtbau.js';
import { STRASSENRISSE_AN } from './echt.js';
import { RISSWERT_GLSL } from './strassenrisse.js';

export function hofzufahrtmaterial(): THREE.MeshStandardMaterial {
  const bild = (name: string, farbig: boolean) => { const t = ladeBild(`/material/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (farbig) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const m = new THREE.MeshStandardMaterial({ map: bild('hof-kies-farbe', true), normalMap: bild('hof-kies-normal', false), roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const erde = bild('dorf-erde', true), relief = bild('dorf-erde-relief', false), korn = bild('asphalt-korn', false);
  const r = maleRisse(), riss = new THREE.DataTexture(r.daten, r.breite, r.hoehe); riss.magFilter = THREE.LinearFilter; riss.minFilter = THREE.LinearMipmapLinearFilter; riss.generateMipmaps = true; riss.anisotropy = 8; riss.needsUpdate = true;
  m.addEventListener('dispose', () => riss.dispose());
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uErde: { value: erde }, uErdrelief: { value: relief }, uKorn: { value: korn }, uRiss: { value: riss } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lage;\nattribute vec2 kante;\nvarying vec4 vLage;\nvarying vec2 vKante;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLage = lage; vKante = kante;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec4 vLage;
varying vec2 vKante;
uniform sampler2D uErde, uErdrelief, uKorn, uRiss;${STRASSENRISSE_AN ? RISSWERT_GLSL : ''}
vec2 zufahrtNormale = vec2(0.);
float zufahrtRauh = .95;
float zWurf(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zRausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(zWurf(i), zWurf(i + vec2(1., 0.)), f.x), mix(zWurf(i + vec2(0., 1.)), zWurf(i + 1.), f.x), f.y); }`)
      .replace('#include <map_fragment>', /* glsl */`
  {
    vec2 p = vMapUv; float pixel = max(length(dFdx(p)), length(dFdy(p))), n1 = zRausch(p * 1.3), n2 = zRausch(p * 5.1 + 7.), n3 = zRausch(p * 17. + 3.);
    float innen = p.y + .044 * p.x, bruch = innen + .30 * (n1 - .5) + .16 * (n2 - .5) + .05 * (n3 - .5) + .10;
    float asphalt = 1. - smoothstep(-max(.006, pixel), max(.006, pixel), bruch);
    // Zwei Größen aus demselben Scan: Feinkies und die gröberen Steine darin.
    vec2 g1 = p / 1.35, g2 = p.yx / 3.1 + .37;
    vec3 k1 = texture2D(map, g1).rgb, k2 = texture2D(map, g2).rgb, e = texture2D(uErde, p / 2.6).rgb, er = texture2D(uErdrelief, p / 2.6).rgb;
    float h1 = dot(k1, vec3(.33)) / .34, h2 = dot(k2, vec3(.33)) / .34;
    if (asphalt < .5 && vLage.x + (er.b - .5) * .45 + (n2 - .5) * .40 + (n3 - .5) * .20 < .42) discard;
    float satt = clamp(vLage.y * (1. - .52 * vLage.z) * (1. - .75 * vLage.w), 0., 1.);
    float liegt = smoothstep(-.16, .16, satt - .50 + .55 * (h2 - 1.) + .28 * (h1 - 1.) + .55 * (n1 - .5) + .30 * (n2 - .5));
    // Gröbere Steine schauen einzeln aus dem Feinkies.
    vec3 kies = mix(k1 * (.55 + .45 * h1), k2 * (.5 + .5 * h2), smoothstep(.95, 1.25, h2)) * vec3(.60, .52, .42);
    float feucht = clamp(.35 + .65 * vLage.z + .5 * (1. - vLage.y) * (n1 - .2), 0., 1.);
    vec3 boden = e * mix(vec3(1.10, .96, .84), vec3(.78, .70, .62), feucht);
    diffuseColor.rgb = mix(boden, kies * mix(1., .70, vLage.z), liegt);
    diffuseColor.rgb *= .86 + .28 * n1;
    zufahrtNormale = mix((er.rg * 2. - 1.) * .9, (texture2D(normalMap, g1).rg * 2. - 1.) + (texture2D(normalMap, g2).rg * 2. - 1.) * .9, liegt);
    zufahrtRauh = mix(.95, .66, feucht * (1. - liegt) * vLage.z);
    if (asphalt > 0.) {
      vec4 a1 = texture2D(uKorn, p / 1.7);
      vec3 teer = vec3(.150, .146, .138) * (.62 + .76 * a1.r) * (.86 + .28 * n1) * mix(1., .80, a1.g);
      // Abgefahrener Überzug: Zuschlag steht einzeln heraus, dazwischen liegen ausgelaugte und geflickte Flächen.
      teer *= mix(1., .90 + .22 * zRausch(p * 120.), 1. - smoothstep(.004, .012, pixel));
      teer = mix(teer, teer * vec3(1.24, 1.19, 1.10), smoothstep(.42, .7, .6 * n1 + .4 * n2)) * (1. - .20 * smoothstep(.55, .62, zRausch(p * vec2(.55, .9) + 21.) + .12 * (n2 - .5)));
      // Zur Bruchkante hin ist der Überzug ausgelaugt und sandig.
      float locker = 1. - smoothstep(.0, 1.3, vKante.x);
      teer *= 1. + .22 * locker * n2;
      // Zum Rand hin liegt Staub und ausgefahrener Kies auf der Decke.
      float staub = smoothstep(-.75, 0., bruch) * smoothstep(.35, .75, .55 * n2 + .45 * n1 + .15);
      teer = mix(teer, mix(e * vec3(.95, .84, .72), kies, .45), .55 * staub);
      vec4 rb = texture2D(uRiss, (p - vec2(${RISSBILD.u0.toFixed(2)}, ${RISSBILD.v0.toFixed(2)})) / vec2(${RISSBILD.lang.toFixed(2)}, ${RISSBILD.breit.toFixed(2)}));${STRASSENRISSE_AN ? ' Rissstelle stelle = rissstelle(rb); vec2 hin = stelle.hin;' : ' vec2 hin = rb.gb * 2. - 1.;'}
      // Gefiltert wird quer zum Riss, sonst löscht der flache Blick ihn im Mittelgrund aus.
      vec2 quer = hin / max(length(hin), .001); float zelle = .5 * (abs(dot(quer, dFdx(p))) + abs(dot(quer, dFdy(p)))) + .0008;
      ${STRASSENRISSE_AN ? 'float tief = stelle.tief + .007 * stelle.weit * (zRausch(p * 70.) - .5), breit = 1. - smoothstep(.006, .03, zelle); rb.a = stelle.weit;' : `float tief = (rb.r - .5) * ${RISSBILD.spanne.toFixed(3)} + .005 * (zRausch(p * 70.) - .5), breit = .007 / (.007 + zelle);`}
      ${STRASSENRISSE_AN ? 'float spalt = mix(stelle.deckung, smoothstep(-zelle, zelle, tief), breit), lippe = stelle.weit * smoothstep(-.016, -.001, tief) * (1. - spalt) * breit;' : 'float spalt = smoothstep(-zelle, zelle, tief) * breit, lippe = smoothstep(-.016, -.001, tief) * (1. - spalt) * breit;'}
      // Die Kanten sind abgestoßen: heller Zuschlag oben, steile Wand, Erde und Moos im Grund.
      teer *= 1. + .10 * lippe * (.4 + a1.r);
      vec3 grund = mix(e * vec3(.34, .29, .24), vec3(.050, .066, .020) * (.55 + .9 * n3), rb.a * smoothstep(.25, .6, n2 + .25 * rb.a));
      teer = mix(teer, grund * mix(.55, 1., smoothstep(.003, .012, tief)), spalt);
      teer *= 1. - .35 * (1. - smoothstep(0., .03, -bruch));
      // Bruchkante und Stirn: oben abgeplatzt, unten feucht und dunkel.
      teer *= 1. + .25 * (1. - smoothstep(.0, .035, vKante.x + .03 * (n3 - .5))) * (1. - vKante.y);
      teer *= mix(1., .42 + .5 * zRausch(p * 90.), smoothstep(.05, .5, vKante.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, teer, asphalt);
      zufahrtNormale = mix(zufahrtNormale, (vec2(a1.a) - vec2(texture2D(uKorn, p / 1.7 + vec2(.003, 0.)).a, texture2D(uKorn, p / 1.7 + vec2(0., .003)).a)) * .9 + hin * (.55 * lippe + 2. * spalt * (1. - smoothstep(.002, .010, tief))), asphalt); zufahrtRauh = mix(zufahrtRauh, .90, asphalt);
    }
    diffuseColor.rgb *= 1. - .45 * smoothstep(.10, 0., bruch) * step(0., bruch);
    // Kanaldeckel aus Gusseisen, eingelassen am Ende der linken Radspur.
    vec2 d = p - vec2(${DECKEL.u.toFixed(2)}, ${DECKEL.v.toFixed(2)}); float r = length(d) / ${DECKEL.r.toFixed(3)};
    if (r < 1.12) {
      float ring = smoothstep(.86, .88, r) - smoothstep(.93, .95, r), w = atan(d.y, d.x), muster = step(.5, fract(d.x * 16.)) * step(.5, fract(d.y * 16.)) * step(r, .84), fuge = smoothstep(.97, 1., r) * (1. - smoothstep(1.03, 1.10, r));
      vec3 guss = vec3(.050, .043, .038) * (1. + .9 * muster + .7 * ring) * (.8 + .5 * n2) + e * .10 * smoothstep(.45, .8, n1);
      float drauf = 1. - smoothstep(1., 1.03, r); diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .6 * fuge), guss, drauf); zufahrtNormale *= 1. - .8 * drauf; zufahrtRauh = mix(zufahrtRauh, .62, drauf);
    }
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = zufahrtRauh;')
      .replace('#include <normal_fragment_maps>', '  normal = normalize(tbn * vec3(zufahrtNormale, 1.));');
  };
  m.customProgramCacheKey = () => 'hofzufahrt-1420-bruch' + (STRASSENRISSE_AN ? '-risse' : '');
  return m;
}
