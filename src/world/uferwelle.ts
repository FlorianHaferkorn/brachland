/**
 * BRACHLAND — Die Welle, die nach einem Aufschlag des Flussvaters bis ans Ufer läuft (D1813)
 *
 * Ein Kranz um den Vorderleib. Die Welle läuft mit √(g·Tiefe) nach aussen, wird mit der Weite niedriger (1/√r) und steigt am flachen Ufer auf den Kies, bis ihr die Höhe ausgeht:
 * Wo das Gelände höher ist als das Wasser, verdeckt es sie von selbst. Die See selbst bleibt ein ebenes Netz; gezeichnet wird, was darüber steht.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, Sphere, Vector3 } from 'three';
import { PHYSIK } from '../engine/physik.js';

/** Höhe des ersten Kamms in `R0` Metern, mittlere Wassertiefe auf dem Weg, Länge des Kamms, Sekunden bis zum Abklingen. */
export const WELLE = { hoch: .85, r0: 3, tiefe: 2.4, lang: 1.15, klingt: 6, weit: 27 } as const;
export const wellentempo = Math.sqrt(PHYSIK.schwerkraft * WELLE.tiefe);
/** Höhe der Welle über dem Spiegel, `r` Meter von der Mitte, `t` Sekunden nach dem Aufschlag; dieselbe Rechnung wie im Stoff. */
export function wellenhoehe(r: number, t: number, kraft = 1): number {
  const kamm = (d: number) => { const c = Math.cosh(d / WELLE.lang); return 1 / (c * c); }, front = 1.5 + wellentempo * t, d = r - front;
  return kraft * WELLE.hoch * Math.sqrt(WELLE.r0 / Math.max(WELLE.r0, r)) * Math.exp(-t / WELLE.klingt) * (kamm(d) - .42 * kamm(d + 2.1) + .46 * kamm(d + 4.4) + .22 * kamm(d + 8.1));
}
const f = (v: number) => v.toFixed(3), KREIS = 72, RINGE = 60;

/** `boden(x, z)`: Gelände über dem vollen See, im Raum des Modells; `osten`: Dort steht die Mauer. */
export function uferwelle(mitte: readonly [number, number], boden: (x: number, z: number) => number, osten: number) {
  const ort: number[] = [], grund: number[] = [], index: number[] = [], t = { value: 99 }, kraft = { value: 0 }, pegel = { value: 0 };
  for (let j = 0; j <= RINGE; j++) for (let i = 0; i < KREIS; i++) { const r = .8 + (WELLE.weit - .8) * (j / RINGE), w = (i / KREIS) * 2 * Math.PI, x = mitte[0] + Math.cos(w) * r, z = mitte[1] + Math.sin(w) * r; ort.push(x, 0, z); grund.push(x > osten ? 9 : boden(x, z)); if (j < RINGE) { const a = j * KREIS + i, b = j * KREIS + (i + 1) % KREIS; index.push(a, b, a + KREIS, b, b + KREIS, a + KREIS); } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(ort.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('grund', new BufferAttribute(new Float32Array(grund), 1)); g.setIndex(index); g.boundingSphere = new Sphere(new Vector3(mitte[0], 0, mitte[1]), WELLE.weit + 1);
  const m = new MeshStandardMaterial({ color: '#b9c3c4', roughness: .35, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.customProgramCacheKey = () => 'uferwelle';
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { wellezeit: t, wellekraft: kraft, wellepegel: pegel });
    sh.vertexShader = /* glsl */ `uniform float wellezeit, wellekraft, wellepegel; attribute float grund; varying float vHoch, vFlach, vFront, vSteil; varying vec2 vOrt;
float kamm(float d) { float c = cosh(clamp(d / ${f(WELLE.lang)}, -9., 9.)); return 1. / (c * c); }
float welle(vec2 p) { float r = length(p - vec2(${f(mitte[0])}, ${f(mitte[1])})), w = atan(p.y - ${f(mitte[1])}, p.x - ${f(mitte[0])}), d = r - 1.5 - ${f(wellentempo)} * wellezeit + .35 * sin(w * 5. + 1.) + .2 * sin(w * 11.);
  return wellekraft * ${f(WELLE.hoch)} * sqrt(${f(WELLE.r0)} / max(${f(WELLE.r0)}, r)) * exp(-wellezeit / ${f(WELLE.klingt)}) * (kamm(d) - .42 * kamm(d + 2.1) + .46 * kamm(d + 4.4) + .22 * kamm(d + 8.1)); }
` + sh.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `float hier = welle(position.xz); vec3 objectNormal = normalize(vec3(hier - welle(position.xz + vec2(.12, 0.)), .12, hier - welle(position.xz + vec2(0., .12)))); vSteil = length(objectNormal.xz);`).replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = vec3(position.x, wellepegel + hier, position.z);
  // Über dem Ufer läuft sie als dünnes Blatt den Kies hinauf.
  float nass = wellepegel - grund; vHoch = hier; vFlach = smoothstep(.45, .02, nass); vFront = hier + nass; transformed.y = max(transformed.y, grund + .015) - step(vFront, 0.) * .2; vOrt = position.xz;`);
    sh.fragmentShader = /* glsl */ `uniform float wellezeit; varying float vHoch, vFlach, vFront, vSteil; varying vec2 vOrt;
float wuHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wuRauschen(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wuHash(i), wuHash(i + vec2(1, 0)), f.x), mix(wuHash(i + vec2(0, 1)), wuHash(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  if (vFront < .004 || vHoch < .012) { discard; return; }
  vec2 p = vOrt * 1.7; p += .8 * (vec2(wuRauschen(p + wellezeit * .4), wuRauschen(p + 17.)) - .5); float steg = 1. - abs(2. * wuRauschen(p * 1.9) - 1.), netz = 1. - abs(2. * wuRauschen(p * 5.1 + 3.) - 1.), blase = wuRauschen(vOrt * 23.);
  // Schaum auf dem Kamm und, wo sie auf den Kies läuft, am ganzen Rand.
  float fladen = wuRauschen(vOrt * .75 + wellezeit * .1) * .6 + wuRauschen(vOrt * 2.1 + 7.) * .4;
  float k = clamp(smoothstep(.30, .85, vHoch) * mix(.25, 1., smoothstep(.34, .62, fladen)) + vFlach * smoothstep(.05, .22, vHoch) * smoothstep(.30, .60, fladen) * .8, 0., .92), schaum = smoothstep(.98 - .74 * k, 1.20 - .70 * k, steg * steg * .5 + netz * .32 + blase * .2) * .8, // Sichtbar ist die Welle nur, wo ihre Fläche kippt; der breite Rücken unterscheidet sich nicht vom See.
  wasser = smoothstep(.05, .34, vSteil) * smoothstep(.012, .09, vHoch) * mix(.58, .36, vFlach) * smoothstep(0., .03, vFront);
  diffuseColor.a = max(schaum * smoothstep(0., .02, vFront), wasser); diffuseColor.rgb = mix(vec3(.105, .108, .088), diffuseColor.rgb * (.76 + .3 * blase), schaum / max(diffuseColor.a, .001)); if (diffuseColor.a < .01) { discard; return; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(.12, .85, clamp(diffuseColor.r * 1.6 - .2, 0., 1.));'); };
  const netz = new Mesh(g, m); netz.name = 'Uferwelle'; netz.renderOrder = 4; netz.visible = false; netz.receiveShadow = true;
  return { netz, stoff: m, loese: () => { g.dispose(); m.dispose(); }, zeit: t, kraft,
    los(k: number) { t.value = 0; kraft.value = k; }, schritt(dt: number, spiegel: number) { t.value += dt; pegel.value = spiegel; netz.visible = t.value < WELLE.klingt * 1.4; } };
}
