/**
 * BRACHLAND — Das Wasser im offenen Durchlass (D1813): der geschlossene Wasserkörper, der nach dem Durchbruch durch das mittlere Feld schiesst
 *
 * `wasserwurf.ts` wirft Fetzen, Tropfen und Dunst. Dahinter fehlte die Masse: Man sah unter dem Seespiegel hindurch ins Helle. Vorlage: Abfluss über eine breite Schwelle (Bos; USBR Water
 * Measurement Manual, wie der Beiwert in `content/staubecken.json`). Merkmale: Der Spiegel sinkt schon vor dem Loch, auf der Schwelle steht die kritische Tiefe (zwei Drittel der Höhe im See),
 * an der Kante noch gut 70 % davon. Dahinter schiesst es mit v = √(2 g Fallhöhe) und ist so tief, wie Menge, Breite und Tempo verlangen.
 * Oberhalb der Kante glatt und trüb, unterhalb weiss vor Luft. Wie im Auftrag endet es nach 14 m im Bach; der Sturzbach im Tal ist ein eigenes Teil.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Sphere, Vector3 } from 'three';
import { PHYSIK } from '../engine/physik.js';
import { LOCHWASSER } from './flutpegel.js';
import { bettmitte } from './welsbruch.js';

const G = PHYSIK.schwerkraft, LANG = 64, QUER = 28;
/** Schwelle und Bett hinter ihr unter dem vollen Spiegel, halbe lichte Weite, Anfang im See und Ende im Bach. Meter im Raum des Modells. */
export const LAUF = { schwelle: -3.35, bett: -4.1, halb: 2.7, von: -6, bis: 14 } as const;
const glatt = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Halbe Breite: im See ein Trichter, im Feld die lichte Weite, dahinter läuft es auseinander. */
export const laufbreite = (x: number): number => LAUF.halb + (x < -1 ? .62 * (-1 - x) : Math.max(0, x - .7) * .24);
/** Luft im weissen Wasser hebt den Spiegel. */
const LUFT = 1.3;
/** Höhe der Oberfläche in der Mitte und Tempo bei `x`, wenn der See bei `pegel` steht und `menge` m³/s fliessen. */
export function laufspiegel(x: number, pegel: number, menge: number): { y: number; v: number } {
  const H = Math.max(.05, pegel - LAUF.schwelle), kritisch = H * 2 / 3, kante = LAUF.schwelle + .715 * kritisch, q = menge / (2 * LAUF.halb);
  if (x < 0) { const s = glatt(LAUF.von, 0, x), y = x < -1.4 ? pegel + (LAUF.schwelle + kritisch - pegel) * glatt(LAUF.von, -1.4, x) : LAUF.schwelle + kritisch + (kante - LAUF.schwelle - kritisch) * glatt(-1.4, 0, x); return { y, v: .4 + (q / kritisch - .4) * s }; }
  const v = .9 * Math.sqrt(2 * G * Math.max(.3, pegel - (LAUF.bett + .8))), tief = LAUF.bett + LUFT * menge / (2 * laufbreite(x) * v), t = glatt(0, 4.5, x);
  return { y: kante + (Math.min(kante, tief) - kante) * t, v: q / (.715 * kritisch) * (1 - t) + v * t };
}

/** Ein Netz im Raum des Modells. Das Gelände wird einmal abgetastet: Wo es höher liegt als das Wasser, läuft keins. */
export function durchfluss() {
  const g = new BufferGeometry(), n = (LANG + 1) * (QUER + 1), ort = new Float32Array(n * 3), lage = new Float32Array(n * 4), index: number[] = [], xs = Array.from({ length: LANG + 1 }, (_, i) => LAUF.von + (LAUF.bis - LAUF.von) * i / LANG);
  const zeile = new Float32Array((LANG + 1) * 2), uhr = { value: 0 }, da = { value: new Float32Array(2) }; let weg = 0;
  for (const [i, x] of xs.entries()) {
    if (i) weg += (x - xs[i - 1]) / laufspiegel(x, 0, 45).v;
    for (let j = 0; j <= QUER; j++) { const k = i * (QUER + 1) + j, q = j / QUER * 2 - 1; ort.set([x, 0, (x > 0 ? bettmitte(x) : 0) + q * laufbreite(x)], k * 3); lage.set([i, q, weg, -9], k * 4); if (i < LANG && j < QUER) index.push(k, k + 1, k + QUER + 1, k + 1, k + QUER + 2, k + QUER + 1); }
  }
  g.setAttribute('position', new BufferAttribute(ort, 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('lage', new BufferAttribute(lage, 4)); g.setIndex(index); g.boundingSphere = new Sphere(new Vector3(4, -2, 1), 14);
  const m = new MeshStandardMaterial({ color: '#5a5440', roughness: .34, envMapIntensity: .3, metalness: 0, transparent: true, depthWrite: true }); m.customProgramCacheKey = () => 'durchfluss';
  m.onBeforeCompile = sh => { sh.uniforms.zeile = { value: zeile }; sh.uniforms.laufUhr = uhr; sh.uniforms.laufDa = da;
    const rauschen = /* glsl */ `float dfHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float dfRauschen(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dfHash(i), dfHash(i + vec2(1, 0)), f.x), mix(dfHash(i + vec2(0, 1)), dfHash(i + vec2(1, 1)), f.x), f.y); }
`;
    // lage = Zeile, quer −1…1, Laufzeit bis hierher, Gelände. Das Muster hängt an der Laufzeit: Es zieht überall genau so schnell wie das Wasser.
    sh.vertexShader = `uniform vec2 zeile[${LANG + 1}]; uniform float laufUhr; uniform vec2 laufDa; attribute vec4 lage; varying vec4 vLauf; varying float vTief;\n` + rauschen + sh.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
      int nr = int(lage.x + .5); float mitteY = zeile[nr].x, wild = smoothstep(-1., 5., position.x), rand = pow(abs(lage.y), 4.), kopf = smoothstep(0., 3., laufDa.y - position.x);
      // Im See sinkt nur die Mitte, im Feld steht es waagrecht, dahinter wölbt es sich zum Bach hin ab.
      float y = mix(mix(mitteY, laufDa.x, rand * smoothstep(-1.2, -3., position.x)), mitteY - .55 * rand, smoothstep(.5, 4., position.x)) - (1. - kopf) * 1.6 * step(0., position.x);
      vec2 muster = vec2(lage.z - laufUhr, lage.y * zeile[nr].y); float buckel = (dfRauschen(muster * vec2(3.1, .9)) - .5) * .62 + (dfRauschen(muster * vec2(7.5, 2.1) + 7.) - .5) * .30; y += buckel * mix(.10, 1., wild);
      float e = .06, quer = (dfRauschen((muster + vec2(0., .3)) * vec2(3.1, .9)) - dfRauschen((muster - vec2(0., .3)) * vec2(3.1, .9))) * .62 / .6, laengs = (dfRauschen((muster + vec2(e, 0.)) * vec2(3.1, .9)) - dfRauschen((muster - vec2(e, 0.)) * vec2(3.1, .9))) * .62 / .8;
      vec3 objectNormal = normalize(vec3(-laengs * mix(.1, 1., wild) + (zeile[max(nr - 1, 0)].x - zeile[min(nr + 1, ${LANG})].x) / ${(2 * (LAUF.bis - LAUF.von) / LANG).toFixed(4)}, 1., -quer * mix(.1, 1., wild)));
      vLauf = vec4(muster, position.x, lage.y); vTief = y - lage.w;`).replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, y, position.z);');
    sh.fragmentShader = 'uniform vec2 laufDa; varying vec4 vLauf; varying float vTief;\n' + rauschen + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // Schaum: im Feld nur Streifen an den Pfeilern und in den Wirbeln, hinter der Kante fast geschlossen, mit dunklen Mulden.
      vec2 f = vLauf.xy; float grob = dfRauschen(f * vec2(5.5, 2.6)), mittel = dfRauschen(f * vec2(15., 7.5) + 11.), fein = dfRauschen(f * vec2(40., 19.) + 5.), s = grob * .22 + mittel * .32 + fein * .28 + dfRauschen(f * vec2(97., 43.) + 3.) * .18;
      float weiss = mix(.12, .66, smoothstep(-1.5, 3.5, vLauf.z)) + .34 * smoothstep(.72, 1., abs(vLauf.w)) * smoothstep(-2.4, -.4, vLauf.z) - .20 * smoothstep(8., 14., vLauf.z), schaum = smoothstep(.76 - weiss * .74, 1.08 - weiss * .74, s);
      diffuseColor.rgb = mix(diffuseColor.rgb * (.7 + .5 * grob), vec3(.245, .232, .198) * (.40 + 1.05 * s), schaum);
      float saum = smoothstep(.0, .30, vTief) * smoothstep(0., 1.1, laufDa.y - vLauf.z + (s - .5) * 2.), ende = smoothstep(${LAUF.bis.toFixed(1)}, ${(LAUF.bis - 5).toFixed(1)}, vLauf.z + (s - .5) * 5.);
      diffuseColor.a = saum * ende * smoothstep(${LAUF.von.toFixed(1)}, ${(LAUF.von + .8).toFixed(1)}, vLauf.z); if (diffuseColor.a < .02) { discard; return; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      roughnessFactor = mix(roughnessFactor, .85, schaum);'); };
  const netz = new Mesh(g, m); netz.name = 'Durchfluss'; netz.renderOrder = -590; netz.visible = false; netz.receiveShadow = true; let getastet = false, front = -9;
  return { netz, stoff: m, loese: () => { g.dispose(); m.dispose(); LOCHWASSER[0] = 0; },
    /** `seit` Sekunden seit dem Durchbruch (negativ: noch zu), See bei `pegel`, `menge` m³/s im mittleren Feld. */
    schritt(dt: number, seit: number, pegel: number, menge: number, boden?: (x: number, z: number) => number) {
      // Schon beim Laden abgetastet, nicht erst im Augenblick des Durchbruchs.
      if (!getastet && boden) { getastet = true; for (let k = 0; k < n; k++) lage[k * 4 + 3] = boden(ort[k * 3], ort[k * 3 + 2]); g.getAttribute('lage').needsUpdate = true; }
      const fliesst = seit >= 0 && menge > 5; netz.visible = fliesst; LOCHWASSER[0] = fliesst && seit > .5 ? 1 : 0; if (!fliesst) { front = -9; return; }
      front = Math.min(LAUF.bis + 6, -1 + 7 * seit); uhr.value += dt * Math.sqrt(Math.max(.1, (pegel - LAUF.schwelle) / -LAUF.schwelle)); da.value[0] = pegel; da.value[1] = front;
      for (const [i, x] of xs.entries()) { zeile[i * 2] = laufspiegel(x, pegel, menge).y; zeile[i * 2 + 1] = laufbreite(x); }
    } };
}
