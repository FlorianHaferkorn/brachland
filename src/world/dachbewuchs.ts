/**
 * Bewuchs auf Dächern als Körper statt nur als Farbe (D1434): Moospolster und kleine Grasbüschel.
 *
 * `dachmoos` ist die eine Moosrechnung: Sie färbt die Dachhaut und gibt die Dichte der Polster vor. Moos sitzt, wo es lange feucht
 * bleibt: an der Traufe, in Kehlen, auf der Schattenseite, unter Bäumen; am First und auf glattem Blech kaum. Gras braucht den
 * Humus, den dichte Polster gebildet haben. Orte kommen aus einer Saat.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { HORST_GRUEN, HORST_STROH, horstRechteckAbWurzel, ladeHorstAtlas } from './grashorst.js';
import type { P3 } from './netzbau.js';
import { mulberry } from './wandschaden.js';

/** Alle Werte 0 bis 1. `feld`: ungleiche Verteilung aus einem Rauschen. */
export interface Dachlage { feld: number; traufe: number; first: number; norden: number; kehle?: number; baum?: number; glatt?: number }
export const dachmoos = (l: Dachlage): number =>
  Math.min(1, Math.max(0, (l.feld - .36) * 2.3 + .18 * l.norden + .30 * l.traufe + .30 * (l.kehle ?? 0) + .28 * (l.baum ?? 0) - .32 * l.first)) * (1 - (l.glatt ?? 0));

/** Sichtbares Stück einer Schindel oder eines Ziegels: untere linke Ecke, Kanten quer und zum First, Normale, Moos an der Unterkante. */
export interface Dachstelle { ort: P3; quer: P3; hoch: P3; n: P3; moos: number }
export interface Dachpflanze { ort: P3; n: P3; breit: number; hoch: number; dreh: number; moos: number; art: number }

/** Polster je m² bei voller Deckung. */
const DICHTE = 78;
export function streueDachbewuchs(stellen: readonly Dachstelle[], saat: number): { polster: Dachpflanze[]; halme: Dachpflanze[] } {
  const wurf = mulberry(saat), polster: Dachpflanze[] = [], halme: Dachpflanze[] = [];
  for (const s of stellen) {
    const flaeche = Math.hypot(...s.quer) * Math.hypot(...s.hoch), soll = DICHTE * flaeche * s.moos * s.moos;
    for (let k = Math.floor(soll + wurf()); k > 0; k--) {
      // An der Unterkante staut sich Wasser und Staub, dort sitzen mehr und größere Polster.
      const a = wurf(), b = wurf() ** 1.6, ort = s.ort.map((v, i) => v + s.quer[i] * a + s.hoch[i] * b) as unknown as P3, r = (.026 + .070 * wurf() ** 1.8) * (.7 + .5 * s.moos) * (1.15 - .35 * b);
      polster.push({ ort, n: s.n, breit: r, hoch: r * (.50 + .38 * wurf()), dreh: wurf() * 6.283, moos: s.moos, art: Math.floor(wurf() * 3) });
      if (s.moos > .5 && wurf() < .13) halme.push({ ort, n: s.n, breit: .62 + .62 * wurf(), hoch: 0, dreh: wurf() * 6.283, moos: s.moos, art: wurf() < .4 ? Math.floor(wurf() * HORST_GRUEN) : HORST_GRUEN + Math.floor(wurf() * HORST_STROH) });
    }
  }
  return { polster, halme };
}

/** Deckung des Mooses aus dem Wert je Punkt und zwei Stufen der Reliefkarte. Dachfarbe und Bewuchs rechnen damit dasselbe. */
export const MOOSDECKUNG = /* glsl */`
float moosdeckung(float moos, float korn, float polster) {
  return smoothstep(.40, .74, moos + (korn - .5) * 1.1 + (polster - .5) * 1.5) * smoothstep(0., .12, moos);
}`;
/** Ab hier schrumpfen die Pflanzen in die Dachhaut, am Ende bleibt nur die Farbe. Meter zur Kamera. */
export const BEWUCHS_WEIT = [26, 40] as const;
const WUCHS = /* glsl */`
attribute float aMoos;
uniform sampler2D uKorn;
varying float vKuppe;
${MOOSDECKUNG}
float dachwuchs(vec3 ort) {
  float korn = textureLod(uKorn, ort.xz * 1.3, 2.).b, polster = textureLod(uKorn, ort.xz * .41 + .3, 3.5).b;
  return smoothstep(.15, .7, moosdeckung(aMoos, korn, polster)) * (1. - smoothstep(${BEWUCHS_WEIT[0].toFixed(1)}, ${BEWUCHS_WEIT[1].toFixed(1)}, distance(ort, cameraPosition)));
}`;

/** Flache Kuppe mit unruhigem Rand; `uv` liegt im Einheitskreis. */
function polsternetz(): THREE.BufferGeometry {
  const n = 8, wurf = mulberry(9), rand = Array.from({ length: n }, () => .84 + .28 * wurf()), ort = [0, 1, 0], normale = [0, 1, 0], uv = [0, 0], index: number[] = [];
  for (const [r, y] of [[.55, .82], [.92, .38], [1, -.25]]) for (let i = 0; i < n; i++) {
    const w = i / n * 6.283, x = Math.cos(w) * r * rand[i], z = Math.sin(w) * r * rand[i], l = Math.hypot(x * .55, 1, z * .55);
    ort.push(x, y, z); normale.push(x * .55 / l, 1 / l, z * .55 / l); uv.push(x * .85, z * .85);
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(0, 1 + j, 1 + i); for (const b of [1, 1 + n]) index.push(b + i, b + j, b + n + i, b + j, b + n + j, b + n + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); return g;
}
/** Zwei gekreuzte Karten mit dem Fuß im Ursprung, Kante 1; das Licht kommt wie bei allem Gras von oben. */
function halmnetz(): THREE.BufferGeometry {
  const ort: number[] = [], normale: number[] = [], uv: number[] = [], index: number[] = [];
  for (const [x, z] of [[.5, 0], [0, .5]]) { const b = ort.length / 3; for (const [s, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { ort.push(x * s, y - .03, z * s); normale.push(0, 1, 0); uv.push((s + 1) / 2, y); } index.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); return g;
}

/** Drei Polster aus der Moospolsterkarte der Bodenpflanzen: Mitte und Halbmesser in der Karte. */
const KREISE = [[.6114, .7571, .040], [.7929, .9057, .038], [.6357, .9000, .036]] as const;

/** Ein Netz je Art; `relief` ist die Reliefkarte, nach der auch die Dachfarbe ihr Moos verteilt. */
export function baueDachbewuchs(stellen: readonly Dachstelle[], saat: number, relief: THREE.Texture): { gruppe: THREE.Group; entsorge: () => void } {
  const { polster, halme } = streueDachbewuchs(stellen, saat), gruppe = new THREE.Group(), weg: { dispose(): void }[] = [], uKorn = { value: relief };
  const oben = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Quaternion(), p = new THREE.Vector3(), g = new THREE.Vector3(), M = new THREE.Matrix4();
  const lege = (l: readonly Dachpflanze[], netz: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, lot: boolean, karte: (a: number) => readonly number[], mass: (f: Dachpflanze) => readonly [number, number]) => {
    const i = new THREE.InstancedMesh(netz, m, l.length), moos = new Float32Array(l.length), k = karte(0).length, bild = new Float32Array(l.length * k);
    l.forEach((f, j) => { const [b, h] = mass(f); q.setFromUnitVectors(oben, lot ? oben : n.set(...f.n)).multiply(d.setFromAxisAngle(oben, f.dreh)); i.setMatrixAt(j, M.compose(p.set(...f.ort), q, g.set(b, h, b))); moos[j] = f.moos; bild.set(karte(f.art), j * k); });
    netz.setAttribute('aMoos', new THREE.InstancedBufferAttribute(moos, 1)); netz.setAttribute('aKarte', new THREE.InstancedBufferAttribute(bild, k));
    i.receiveShadow = true; i.computeBoundingSphere(); gruppe.add(i); weg.push(netz, m, i);
  };
  const stoff = (m: THREE.MeshStandardMaterial, name: string, uv: string, mehr: (f: string) => string) => {
    m.onBeforeCompile = s => {
      s.uniforms.uKorn = uKorn;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WUCHS + '\n' + (name === 'polster' ? 'attribute vec3 aKarte;' : 'attribute vec4 aKarte;'))
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n' + uv).replace('#include <begin_vertex>', '#include <begin_vertex>\n  vKuppe = position.y; transformed *= dachwuchs(instanceMatrix[3].xyz);');
      s.fragmentShader = mehr(s.fragmentShader);
    };
    m.customProgramCacheKey = () => 'dachbewuchs-' + name; return m;
  };
  if (polster.length) {
    const karte = (name: string, farbig: boolean) => { const t = ladeBild(`/material/bodenflach-karten-${name}.webp`); t.colorSpace = farbig ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
    // Der Grundton der Karte ist frisches Waldmoos; auf dem Dach ist es trockener und liegt nah an der Moosfarbe der Dachhaut.
    lege(polster, polsternetz(), stoff(new THREE.MeshStandardMaterial({ map: karte('farbe', true), color: new THREE.Color(.62, .55, .54), roughness: .96 }), 'polster', '  vMapUv = aKarte.xy + uv * aKarte.z;',
      // Zwischen den Polstern steht Schatten, die Kuppen fangen den Himmel.
      f => f.replace('#include <common>', '#include <common>\nvarying float vKuppe;').replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= mix(.22, 1.3, smoothstep(-.1, 1., vKuppe));')), false, a => KREISE[a], f => [f.breit, f.hoch]);
  }
  if (halme.length) {
    const m = stoff(new THREE.MeshStandardMaterial({ color: new THREE.Color(1.5, 1.35, 1.05), roughness: .92, alphaTest: .35, side: THREE.DoubleSide, map: new THREE.DataTexture(new Uint8Array(4), 1, 1) }), 'halme', '  vMapUv = aKarte.xy + uv * aKarte.zw;',
      f => f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'));
    m.map!.needsUpdate = true; m.alphaToCoverage = true;
    lege(halme, halmnetz(), m, true, () => [0, 0, 1, 1], f => [f.breit, f.breit]);
    const netz = gruppe.children[gruppe.children.length - 1] as THREE.InstancedMesh; netz.visible = false;
    void ladeHorstAtlas().then(({ textur, kacheln }) => {
      const a = netz.geometry.getAttribute('aKarte') as THREE.InstancedBufferAttribute; m.map!.dispose(); m.map = textur;
      halme.forEach((f, j) => { const k = kacheln[f.art]; a.setXYZW(j, ...horstRechteckAbWurzel(k)); netz.getMatrixAt(j, M); M.scale(g.setScalar(k.groesse)); netz.setMatrixAt(j, M); });
      a.needsUpdate = netz.instanceMatrix.needsUpdate = true; netz.visible = true;
    });
  }
  return { gruppe, entsorge: () => { for (const w of weg) w.dispose(); } };
}
