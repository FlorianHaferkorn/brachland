/**
 * BRACHLAND — Pilzfäden und Zerfall des langen Flussvaters (D1789)
 *
 * In der Haut laufen die Fäden des Pilzes, am dichtesten um die Verwachsung mit dem Wehr, und leuchten matt in der einen Farbe des Befalls. Im Tod erlöschen sie vom Kopf zum
 * Schwanz (`fadenfront`), danach fällt der Leib, den nur der Pilz gehalten hat, grau in sich zusammen (`zerfallen`). Alles im Stoff, ohne weitere Netze und ohne `discard`.
 */
import { BufferAttribute, BufferGeometry, Color, NormalBlending, Points, PointsMaterial, type IUniform, type MeshStandardMaterial } from 'three';
import { PALETTE } from './palette.js';
import { ZERFALL } from './welslang.js';

export interface Pilzwerte { /** Helligkeit der Fäden; 0,2 in Ruhe. */ licht: IUniform<number>; /** Länge ab dem Maul, bis zu der sie dunkel sind. */ front: IUniform<number>; /** Sekunden seit dem Fallen; −1 lebend. */ tod: IUniform<number>; uhr: IUniform<number> }
export const pilzwerte = (): Pilzwerte => ({ licht: { value: .2 }, front: { value: -3 }, tod: { value: -1 }, uhr: { value: 0 } });

/** Dünner Grat, wo das Rauschen seine Mitte kreuzt; aus der Ferne nie schmaler als ein Bildpunkt, dafür schwächer. */
const GRAT = 'float pilzGrat(vec2 p, float breit);\n', GRAT_BAU = /* glsl */ `
float pilzGrat(vec2 p, float breit) { float n = abs(wwRauschen(p) - .5), w = fwidth(p.x) + fwidth(p.y), b = max(breit, w); return smoothstep(b, b * .25, n) * breit / b; }
`;
/** `faeden` nur für die Haut (`nasserGlanz` bringt das Rauschen mit); Augen und eingewachsene Teile fallen nur mit zusammen. */
export function pilzleib(m: MeshStandardMaterial, w: Pilzwerte, mass: { vorn: number; lang: number }, faeden: boolean): MeshStandardMaterial {
  if (m.userData.pilz) return m; m.userData.pilz = true; const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey(), f = (v: number) => v.toFixed(3);
  m.onBeforeCompile = (sh, r) => { vorher.call(m, sh, r); Object.assign(sh.uniforms, { pilzLicht: w.licht, pilzFront: w.front, pilzTod: w.tod, pilzUhr: w.uhr, pilzFarbe: { value: new Color(PALETTE.befall.signal) } });
    sh.vertexShader = 'uniform float pilzTod; varying vec3 vPilz; varying float vZerfall;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
  vPilz = vec3(position.xy, position.z + ${f(mass.vorn)}); vZerfall = 0.;
  if (pilzTod > ${f(ZERFALL.ab)}) {
    // Der Leib sackt zur Bauchseite, wird schmal und verschwindet im Bett.
    float q = smoothstep(0., 1., (pilzTod - ${f(ZERFALL.ab)} - (1. - clamp(vPilz.z / ${f(mass.lang)}, 0., 1.)) * ${f(ZERFALL.lauf * ZERFALL.dauer)}) / ${f((1 - ZERFALL.lauf) * ZERFALL.dauer)}), rest = 1. - smoothstep(.72, 1., q);
    // Barteln und Flossen stehen weit ab: Sie fallen zuerst.
    rest *= 1. - smoothstep(0., 3.5, pilzTod - ${f(ZERFALL.ab)}) * smoothstep(2.15, 2.6, length(position.xy));
    transformed.xy *= vec2(mix(1., .62, q), mix(1., .07, q)) * rest; transformed.y -= 1.35 * q + .9 * (1. - rest); vZerfall = q;
  }`);
    sh.fragmentShader = `uniform float pilzLicht, pilzFront, pilzUhr; uniform vec3 pilzFarbe; varying vec3 vPilz; varying float vZerfall;\n${faeden ? GRAT : ''}` + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  ${faeden ? `float pilzWinkel = atan(vPilz.x, vPilz.y), pilzOrt = mix(.42, 1., smoothstep(${f(mass.vorn - 14)}, ${f(mass.vorn - 6)}, vPilz.z) * smoothstep(${f(mass.vorn + 5.5)}, ${f(mass.vorn + 2.5)}, vPilz.z)) * smoothstep(2.3, 1.9, length(vPilz.xy));
  // Verworfene Koordinaten: Sonst liest man das Raster des Rauschens als runde Schlingen.
  vec2 pilzNetz = vec2(vPilz.z, pilzWinkel * 1.7); pilzNetz += .55 * vec2(wwRauschen(pilzNetz * 1.3), wwRauschen(pilzNetz * 1.3 + 7.)) + .16 * vec2(wwRauschen(pilzNetz * 5.1 + 3.), wwRauschen(pilzNetz * 5.1 + 11.));
  float pilzDicht = smoothstep(.30, .72, .7 * wwRauschen(pilzNetz * .75 + 2.) + .3 * wwRauschen(pilzNetz * 2.3));
  float pilzFaden = clamp(pilzGrat(pilzNetz * vec2(1.1, 2.3), .020) + .75 * pilzGrat(pilzNetz * vec2(2.6, 5.3) + 5., .026) * pilzDicht + .5 * pilzGrat(pilzNetz * vec2(6.1, 11.) + 9., .030) * pilzDicht * pilzDicht, 0., 1.) * pilzOrt * mix(.55, 1., pilzDicht);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .17, .17), .38 * pilzFaden + .10 * pilzDicht * pilzOrt);` : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .165, .15), min(1., vZerfall * 1.8));`);
    if (faeden) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += pilzFarbe * pilzFaden * pilzLicht * (.75 + .25 * sin(vPilz.z * .55 - pilzUhr * 1.1)) * smoothstep(pilzFront - .3, pilzFront + 1.4, vPilz.z);`) + GRAT_BAU; };
  m.customProgramCacheKey = () => schluessel + (faeden ? 'pilzfaeden' : 'pilzleib'); m.needsUpdate = true; return m;
}

/** Graue Flocken des zerfallenen Pilzes (`szenen.md` Szene 1, 8). `achse`: Mitte des Leibs als [Länge ab dem Maul, x, y, z] in Ruhe. Sie sinken aufs Wasser und treiben mit ihm durch das freie Wehr. */
export function pilzflocken(achse: readonly (readonly [number, number, number, number])[], w: Pilzwerte, pegel: IUniform<number>, zahl = 520): Points {
  const lang = achse[achse.length - 1][0], stelle = (s: number) => { let i = 0; while (i < achse.length - 2 && achse[i + 1][0] < s) i++; const a = achse[i], b = achse[i + 1], t = Math.min(1.6, Math.max(-.6, (s - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t); };
  const start = new Float32Array(zahl * 3), ziel = new Float32Array(zahl * 4), art = new Float32Array(zahl * 4), z = (i: number, k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < zahl; i++) { const s = z(i, 1) * lang, p = stelle(s), q = stelle(s + 5 + 5 * z(i, 2)), a = z(i, 3) * Math.PI, r = 1.7 * Math.sqrt(z(i, 4)) * (s > 24 ? .5 : 1);
    start.set([p[0] + Math.cos(a) * r * .6, p[1] + Math.sin(a) * r, p[2] + Math.cos(a) * r], i * 3); ziel.set([q[0] + (z(i, 5) - .5) * 2, q[2] + (z(i, 6) - .5) * 2, p[0] > 1.5 ? p[1] - .9 : -99, 0], i * 4);
    // Geburt: wenn der Leib an dieser Stelle zerfällt; Lebensdauer, Grösse, Taumeln.
    art.set([ZERFALL.ab + (1 - s / lang) * ZERFALL.lauf * ZERFALL.dauer + z(i, 7) * (1 - ZERFALL.lauf) * ZERFALL.dauer, 6 + 6 * z(i, 8), .035 + .085 * z(i, 9) ** 2, z(i, 10) * 6.283], i * 4); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(start, 3)); g.setAttribute('ziel', new BufferAttribute(ziel, 4)); g.setAttribute('art', new BufferAttribute(art, 4));
  const m = new PointsMaterial({ color: '#7d7b73', size: 1, sizeAttenuation: true, transparent: true, depthWrite: false, blending: NormalBlending }); m.customProgramCacheKey = () => 'pilzflocken';
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { pilzTod: w.tod, pegel });
    sh.vertexShader = 'uniform float pilzTod, pegel; attribute vec4 ziel, art; varying float vDa; varying float vSaat;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
  float alt = pilzTod - art.x, grund = max(ziel.z, pegel + .03), fall = .55 * max(alt, 0.); vDa = step(0., alt) * smoothstep(0., .5, alt) * smoothstep(art.y, art.y - 2.5, alt); vSaat = art.w;
  // Leichte Flocken sinken mit gut einem halben Meter je Sekunde und taumeln; auf dem Wasser nimmt sie der Strom mit.
  float unten = max(grund, position.y - fall), liegt = max(0., alt - max(0., position.y - grund) / .55);
  vec3 transformed = vec3(position.x, unten, position.z) + vec3(sin(alt * 1.7 + art.w), 0., cos(alt * 1.3 + art.w * 2.)) * .22 * step(grund + .02, unten);
  transformed.xz = mix(transformed.xz, ziel.xy, clamp(liegt * .085, 0., 1.));`).replace('gl_PointSize = size;', 'gl_PointSize = size * art.z * vDa;');
    sh.fragmentShader = 'varying float vDa; varying float vSaat;\n' + sh.fragmentShader.replace('#include <map_particle_fragment>', /* glsl */ `
  vec2 c = gl_PointCoord * 2. - 1.; float w = atan(c.y, c.x), rand = .62 + .22 * sin(w * 3. + vSaat * 5.) + .14 * sin(w * 7. + vSaat * 11.); if (vDa < .02 || length(c) > rand) discard; diffuseColor.a *= vDa * .85; diffuseColor.rgb *= .7 + .5 * fract(vSaat * 3.7);`); };
  const p = new Points(g, m); p.name = 'Pilzflocken'; p.frustumCulled = false; p.visible = false; p.renderOrder = 5; return p;
}
