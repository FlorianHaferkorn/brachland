/**
 * Decke der Hofzufahrt (D1420): alter Asphalt mit Rissen und bröckelnder Kante, dahinter Kies über feuchter Erde. UV sind Meter im
 * System der Einfahrt (`hofzufahrt.ts`), `lage` trägt Deckung, Kies, Radspur und Mittelstreifen.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { DECKEL } from './hofzufahrt.js';

export function hofzufahrtmaterial(): THREE.MeshStandardMaterial {
  const bild = (name: string, farbig: boolean) => { const t = ladeBild(`/material/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (farbig) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const m = new THREE.MeshStandardMaterial({ map: bild('hof-kies-farbe', true), normalMap: bild('hof-kies-normal', false), roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const erde = bild('dorf-erde', true), relief = bild('dorf-erde-relief', false), korn = bild('asphalt-korn', false);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uErde: { value: erde }, uErdrelief: { value: relief }, uKorn: { value: korn } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lage;\nvarying vec4 vLage;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLage = lage;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec4 vLage;
uniform sampler2D uErde, uErdrelief, uKorn;
vec2 zufahrtNormale = vec2(0.);
float zufahrtRauh = .95;
float zWurf(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float zRausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(zWurf(i), zWurf(i + vec2(1., 0.)), f.x), mix(zWurf(i + vec2(0., 1.)), zWurf(i + 1.), f.x), f.y); }
// Abstand zur nächsten Grenze zwischen zwei Schollen, in Zellen.
float zRiss(vec2 p) {
  vec2 i = floor(p), f = fract(p), zumKern = vec2(0.); float d = 8., rand = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), q = g + .15 + .7 * vec2(zWurf(i + g), zWurf(i + g + 17.3)) - f; float l = dot(q, q); if (l < d) { d = l; zumKern = q; } }
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), q = g + .15 + .7 * vec2(zWurf(i + g), zWurf(i + g + 17.3)) - f, w = q - zumKern; if (dot(w, w) > 1e-4) rand = min(rand, dot(.5 * (zumKern + q), normalize(w))); }
  return rand;
}`)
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
    float satt = clamp(vLage.y * (1. - .80 * vLage.z) * (1. - .75 * vLage.w), 0., 1.);
    float liegt = smoothstep(-.16, .16, satt - .50 + .55 * (h2 - 1.) + .28 * (h1 - 1.) + .55 * (n1 - .5) + .30 * (n2 - .5));
    // Gröbere Steine schauen einzeln aus dem Feinkies.
    vec3 kies = mix(k1 * (.55 + .45 * h1), k2 * (.5 + .5 * h2), smoothstep(.95, 1.25, h2)) * vec3(.80, .70, .57);
    float feucht = clamp(.35 + .65 * vLage.z + .5 * (1. - vLage.y) * (n1 - .2), 0., 1.);
    vec3 boden = e * mix(vec3(1.10, .96, .84), vec3(.50, .43, .37), feucht);
    diffuseColor.rgb = mix(boden, kies * mix(1., .70, vLage.z), liegt);
    diffuseColor.rgb *= .86 + .28 * n1;
    zufahrtNormale = mix((er.rg * 2. - 1.) * .9, (texture2D(normalMap, g1).rg * 2. - 1.) + (texture2D(normalMap, g2).rg * 2. - 1.) * .9, liegt);
    zufahrtRauh = mix(.95, .66, feucht * (1. - liegt) * vLage.z);
    if (asphalt > 0.) {
      vec4 a1 = texture2D(uKorn, p / 1.7);
      float grob = zRiss(p * vec2(.62, .8) + .35 * vec2(n1, n2)), eng = zRiss(p * 2.9 + .22 * vec2(n2, n1)), nah = smoothstep(-1.5, -.15, bruch - .5 * (n1 - .5));
      float w = .010 + .75 * pixel, riss = max((1. - smoothstep(w * .35, w, grob / .72)) * .95, (1. - smoothstep(w * .3, w, eng / 2.9)) * nah * .85);
      vec3 teer = vec3(.150, .146, .138) * (.62 + .76 * a1.r) * (.86 + .28 * n1) * mix(1., .80, a1.g);
      // Zum Rand hin liegt Staub und ausgefahrener Kies auf der Decke.
      float staub = smoothstep(-.75, 0., bruch) * smoothstep(.35, .75, .55 * n2 + .45 * n1 + .15);
      teer = mix(teer, mix(e * vec3(.95, .84, .72), kies, .45), .55 * staub);
      teer *= 1. - .72 * riss;
      // Unter der Bruchkante steht ein schmaler Schatten, darüber glänzt frischer Bruch.
      teer *= 1. - .35 * (1. - smoothstep(0., .03, -bruch));
      diffuseColor.rgb = mix(diffuseColor.rgb, teer, asphalt);
      zufahrtNormale = mix(zufahrtNormale, vec2(dFdx(a1.a), dFdy(a1.a)) * .35, asphalt); zufahrtRauh = mix(zufahrtRauh, .90, asphalt);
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
  m.customProgramCacheKey = () => 'hofzufahrt-1420';
  return m;
}
