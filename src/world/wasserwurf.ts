/**
 * BRACHLAND — Geworfenes Wasser am Wehr (D1813): die Wand aus Wasser, wenn der lange Flussvater aufschlägt, und die Strahlen, die an ihm vorbeischiessen
 *
 * `welswasser.ts` rechnet das Wasser am Leib: Saum, Fäden, Gischt bis einen halben Meter und den kleinen Schwall eines Schlags. Hier geht es um Tonnen.
 * Vorlage: springende Buckelwale (Wikimedia Commons, nur angesehen). Merkmale: Das Wasser steigt längs des ganzen Leibs als Wand mit gezackter Krone; unten ist sie dicht und weiss, oben zerreisst
 * sie in Fetzen und Tropfen; danach bleibt eine Wolke aus feinem Dunst stehen, zieht ab und sinkt. Für Strahlen: Wehrfeld des Folsom-Damms 1995 (ASDSO): kein Glas, sondern weisses, zerrissenes Wasser.
 * Alles rechnet die Grafikkarte aus Start, Wurf und Geburt; die CPU schreibt nur, was neu dazukommt. Ein Netz, ein Zeichenaufruf.
 */
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, Sphere, Vector3 } from 'three';
import { PHYSIK } from '../engine/physik.js';

const G = PHYSIK.schwerkraft;
/** Tropfen fallen, Fetzen zerreissen im Flug, Dunst bremst sofort und schwebt; Sog ist Schaum, der flach auf dem See ins Loch gezogen wird. */
export const SORTE = { tropfen: 0, fetzen: 1, dunst: 2, sog: 3 } as const;
export interface Spritzer { ort: [number, number, number]; tempo: [number, number, number]; /** Halbe Breite in Metern. */ dick: number; sorte: 0 | 1 | 2 | 3; /** Sekunden, bis es losfliegt. */ spaeter: number; /** Unter dieser Höhe ist es wieder im Wasser. */ grund: number }

/** Die Wasserwand: Der Vorderleib schlägt längs `von`–`bis` [x, z] auf und drückt das Wasser nach beiden Seiten weg. `kraft` 1 = letzter Aufschlag; die Höhe folgt aus dem Tempo (v²/2g). */
export function wasserwand(von: readonly [number, number], bis: readonly [number, number], pegel: number, kraft: number, halb = 1.9, zufall: () => number = Math.random): Spritzer[] {
  const dx = bis[0] - von[0], dz = bis[1] - von[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, liste: Spritzer[] = [], zahl = (n: number) => Math.round(n * kraft);
  const wirf = (sorte: 0 | 1 | 2, n: number, tempo: [number, number], dick: [number, number], steil: number) => { for (let i = 0; i < n; i++) {
    // Vom Kopf (`von`) her taucht er ein: Dort steigt es zuerst und am höchsten. Die Krone hat Zacken, keinen glatten Rand.
    const u = zufall(), seite = zufall() < .5 ? -1 : 1, zacke = .72 + .28 * Math.sin(u * 23 + seite * 2) * Math.sin(u * 9.1 + seite), v = (tempo[0] + (tempo[1] - tempo[0]) * zufall() ** .75) * zacke * (1 - .35 * u) * Math.sqrt(kraft), aus = steil * (.55 + .9 * zufall()), laengs = (zufall() - .62) * .5, c = 1 / Math.hypot(1, aus, laengs);
    liste.push({ sorte, ort: [von[0] + dx * u + nx * seite * halb * (.75 + .35 * zufall()), pegel + .05, von[1] + dz * u + nz * seite * halb * (.75 + .35 * zufall())], tempo: [(nx * seite * aus + dx / l * laengs) * v * c, v * c, (nz * seite * aus + dz / l * laengs) * v * c], dick: dick[0] + (dick[1] - dick[0]) * zufall() ** 2, spaeter: .22 * u + .16 * zufall(), grund: pegel }); } };
  wirf(1, zahl(620), [4.5, 12], [.16, .62], .42); wirf(0, zahl(900), [6, 13.5], [.014, .045], .5); wirf(2, zahl(110), [3.5, 11], [.8, 1.9], .4); return liste;
}

/** Strahlen an Flanken und Rücken vorbei durch das verstopfte Feld; `tempo` = √(2 g h). `n` Fetzen, dazu Tropfen und Dunst. */
export function strahl(orte: readonly (readonly [number, number, number, number])[], tempo: number, n: number, dicke: number, sohle: number, zufall: () => number = Math.random): Spritzer[] {
  const liste: Spritzer[] = []; for (let i = 0; i < n; i++) { const [x, y, z, hoch] = orte[Math.floor(zufall() * orte.length)], w = zufall(), sorte = w < .55 ? 1 : w < .92 ? 0 : 2, v = tempo * (.8 + .3 * zufall());
    liste.push({ sorte, ort: [x + .3 * zufall(), y + (zufall() - .5) * hoch, z + (zufall() - .5) * .35], tempo: [v, (zufall() - .35) * 1.5, (zufall() - .5) * 1.3 + Math.sign(z) * .3], dick: sorte === 1 ? dicke * (.5 + zufall()) : sorte ? .5 + .5 * zufall() : .012 + .02 * zufall(), spaeter: .1 * zufall(), grund: sohle }); }
  return liste;
}
/** Dunst, der hinter dem Wehr über den Steg steigt: Vom See aus ist er das Zeichen, dass es unten hindurchschiesst. `wucht` 1 im Augenblick des Durchbruchs. */
export function gischtwolke(n: number, wucht: number, mitte: (x: number) => number, zufall: () => number = Math.random): Spritzer[] {
  return Array.from({ length: n }, (): Spritzer => { const x = 2.5 + (4.5 + 3.5 * wucht) * zufall() ** 1.4, z = mitte(x) + (zufall() - .5) * 4.4; return { sorte: 2, ort: [x, -2.4, z], tempo: [3.5 * zufall(), (6 + 9 * zufall() ** 1.5) * (.55 + .45 * wucht), (zufall() - .5) * 4], dick: .9 + 1.5 * zufall(), spaeter: .5 * zufall(), grund: -3.6 }; });
}
/** Tiefe des Wassers vor dem Loch, durch die der See zufliesst (m). */
const ZULAUF = 3.4;
/**
 * Schaum auf dem See, den der Abfluss `menge` (m³/s) ins Loch zieht. Zum Loch hin fliesst das Wasser wie in einen halben Trichter: v = Menge / (π r Tiefe), also r² = r0² − 2 Menge t / (π Tiefe).
 * Weit draussen steht er fast, vor dem Loch schiesst er. `nass` sagt, ob dort See ist.
 */
export function sogschaum(n: number, menge: number, nass: (x: number, z: number) => boolean, zufall: () => number = Math.random): Spritzer[] {
  const liste: Spritzer[] = [], k = 2 * menge / (Math.PI * ZULAUF);
  for (let i = 0; i < n; i++) { const r = 3 + 15 * zufall(), w = (zufall() - .5) * 2.8, x = -.6 - Math.cos(w) * r, z = Math.sin(w) * r; if (nass(x, z)) liste.push({ sorte: 3, ort: [x, 0, z], tempo: [k, 0, 0], dick: .07 + .24 * zufall() ** 2, spaeter: .3 * zufall(), grund: 0 }); }
  return liste;
}

/** Fester Vorrat an Spritzern im Raum des Modells: Ist er voll, ersetzt Neues das Älteste. */
export function wasserwurf(zahl = 3200, name = 'Wasserwurf') {
  const g = new InstancedBufferGeometry(), start = new InstancedBufferAttribute(new Float32Array(zahl * 4), 4), wurf = new InstancedBufferAttribute(new Float32Array(zahl * 4).fill(-99), 4), art = new InstancedBufferAttribute(new Float32Array(zahl * 3), 3), uhr = { value: 0 }, see = { value: 0 }; let naechster = 0, letzte = -99;
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
  g.setAttribute('start', start); g.setAttribute('wurf', wurf); g.setAttribute('art', art); g.instanceCount = zahl; g.boundingSphere = new Sphere(new Vector3(), 60);
  const m = new MeshLambertMaterial({ color: '#bcbeb6', transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true }); m.customProgramCacheKey = () => 'wasserwurf';
  m.onBeforeCompile = sh => { sh.uniforms.uhr = uhr; sh.uniforms.see = see;
    sh.vertexShader = 'uniform float uhr, see; attribute vec4 start, wurf; attribute vec3 art; varying vec4 vWurf; varying float vAlt, vUeber;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      // wurf.w ist die Geburt, art = Sorte, Saat, Höhe des Wassers darunter.
      float alt = uhr - wurf.w, da = step(0., alt); vec3 mitte, tempo, transformed; float dick = start.w;
      vec3 auge;
      if (art.x > 2.5) { // Schaum im Sog: liegt auf dem Spiegel, wird schneller und länger, je näher er dem Loch kommt.
        vec2 ab = start.xz - vec2(-.6, 0.); float r0 = length(ab), r = sqrt(max(r0 * r0 - wurf.x * alt, 0.)), v = wurf.x / (2. * max(r, .8)); ab /= r0; da *= step(1., r) * step(alt, 9.);
        vec2 p = ab * (r + position.y * dick * (1.5 + 2.4 * v)) + vec2(-ab.y, ab.x) * position.x * dick; transformed = vec3(p.x - .6, see + .025, p.y); if (da < .5) transformed = vec3(0., -99., 0.); mitte = transformed;
      } else if (art.x > 1.5) { // Dunst: der Luftwiderstand bremst ihn in einer halben Sekunde, dann sinkt er langsam und zieht mit dem Wind.
        float zug = (1. - exp(-alt * 1.9)) / 1.9; mitte = start.xyz + wurf.xyz * zug + vec3(.45, -.16 * alt, -.2) * alt; dick *= 1. + 1.5 * (1. - exp(-alt * .8)); da *= step(alt, 6.);
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), o = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); mat3 um = transpose(mat3(modelMatrix)); float w = art.y * 6.283 + alt * .12;
        transformed = mitte + (um * (r * (position.x * cos(w) - position.y * sin(w)) + o * (position.x * sin(w) + position.y * cos(w)))) * dick * da;
      } else {
        mitte = start.xyz + wurf.xyz * alt - vec3(0., ${(G / 2).toFixed(3)} * alt * alt, 0.); tempo = wurf.xyz - vec3(0., ${G.toFixed(2)} * alt, 0.); auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
        da *= step(art.z - .3, mitte.y) * step(alt, 3.5); float fetzen = step(.5, art.x); dick *= mix(1., .55 + 1.1 * min(alt, 1.2), fetzen);
        transformed = mitte + (normalize(cross(tempo, auge) + 1e-5) * position.x + normalize(tempo + 1e-5) * position.y * mix(1.2 + .30 * length(tempo), 1.25 + .10 * length(tempo), fetzen)) * dick * da;
      }
      vWurf = vec4(position.xy, art.xy); vAlt = alt; vUeber = art.x > 2.5 ? 1. : art.x > 1.5 ? min(transformed.y - art.z, .4 * distance(cameraPosition, (modelMatrix * vec4(transformed, 1.)).xyz) - .8) : transformed.y - (transformed.x < -.1 ? max(art.z, see) : art.z);`);
    sh.fragmentShader = /* glsl */ `varying vec4 vWurf; varying float vAlt, vUeber;
float wuHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wuRauschen(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wuHash(i), wuHash(i + vec2(1, 0)), f.x), mix(wuHash(i + vec2(0, 1)), wuHash(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float rund = 1. - dot(vWurf.xy, vWurf.xy); if (rund < 0. || vUeber < -.02) { discard; return; } // Was wieder eingetaucht ist, scheint nicht durch die Oberfläche.
      if (vWurf.z > 2.5) { vec2 q = vWurf.xy + .35 * (vec2(wuRauschen(vWurf.xy * 2.1 + vWurf.w * 19.), wuRauschen(vWurf.xy * 2.1 + vWurf.w * 43.)) - .5); float w = wuRauschen(q * vec2(3.4, 1.5) + vWurf.w * 57.) * .42 + wuRauschen(q * vec2(11., 4.) + vWurf.w * 23.) * .34 + wuRauschen(q * vec2(27., 10.) + vWurf.w * 71.) * .24; // Schlieren längs der Strömung, keine Scheiben.
        diffuseColor.a = smoothstep(.47, .66, w + .16 * (rund - .6)) * smoothstep(0., .25, rund) * .46 * smoothstep(0., .6, vAlt) * smoothstep(9., 7., vAlt); diffuseColor.rgb *= .58; }
      else if (vWurf.z > 1.5) { float w = wuRauschen(vWurf.xy * 1.6 + vWurf.w * 71.) * .6 + wuRauschen(vWurf.xy * 4.2 + vWurf.w * 33. + vAlt * .15) * .4; // Über dem Wasser und dicht vor dem Auge blendet er aus, sonst schneidet die Fläche eine gerade Kante.
        diffuseColor.a = smoothstep(0., .9, rund) * smoothstep(.26, .80, w) * .095 * smoothstep(0., .25, vAlt) * smoothstep(6., 1.4, vAlt) * smoothstep(0., 1.5, vUeber); diffuseColor.rgb *= .88; }
      else if (vWurf.z > .5) { // Fetzen: erst fast geschlossen, dann reissen Löcher auf, zuletzt bleiben Körner.
        float grob = wuRauschen(vWurf.xy * vec2(3.6, 2.1) + vWurf.w * 91.), korn = wuRauschen(vWurf.xy * vec2(13., 7.) + vWurf.w * 37.), fein = wuRauschen(vWurf.xy * vec2(31., 19.) + vWurf.w * 11.), jung = smoothstep(1.3, .1, vAlt), s = grob * mix(.16, .46, jung) + korn * mix(.30, .34, jung) + fein * mix(.54, .20, jung) + .16 * rund, reisst = min(vAlt, 1.8);
        diffuseColor.a = smoothstep(0., .40, rund) * smoothstep(.38 + .15 * reisst, .54 + .16 * reisst, s) * .86 * smoothstep(3.2, 1.5, vAlt); diffuseColor.rgb *= .70 + .42 * s; }
      else diffuseColor.a = smoothstep(0., .6, rund) * .72;
      if (diffuseColor.a < .015) { discard; return; }`); };
  const netz = new Mesh(g, m); netz.name = name; netz.renderOrder = 6; netz.visible = false; netz.frustumCulled = false;
  return { netz, uhr, loese: () => { g.dispose(); m.dispose(); },
    wirf(liste: readonly Spritzer[]) {
      const ab = naechster; for (const s of liste) { const i = naechster; naechster = (naechster + 1) % zahl; start.setXYZW(i, ...s.ort, s.dick); wurf.setXYZW(i, ...s.tempo, uhr.value + s.spaeter); art.setXYZ(i, s.sorte, (i * .618034) % 1, s.grund); letzte = Math.max(letzte, uhr.value + s.spaeter + (s.sorte === 3 ? 9 : s.sorte === 2 ? 6 : 3.5)); }
      for (const [q, w] of [[start, 4], [wurf, 4], [art, 3]] as const) { if (ab + liste.length <= zahl) q.addUpdateRange(ab * w, liste.length * w); else q.addUpdateRange(0, zahl * w); q.needsUpdate = true; }
    },
    schritt(dt: number, spiegel = 0) { uhr.value += dt; see.value = spiegel; netz.visible = uhr.value < letzte; } };
}
