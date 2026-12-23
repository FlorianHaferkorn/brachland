/**
 * D1022: Wasser am Körper des Flussvaters. Zwei Netze, je ein Zeichenaufruf, beide im Raum des Tiers:
 *   Saum   Schaum entlang der Linie, an der die Haut den Wasserspiegel schneidet. Die Linie wird je Bild aus den Spanten des
 *          Rumpfs und der Haltung gerechnet: Hebt er den Kopf, wandert sie mit, ohne Berührung verschwindet sie.
 *   Fäden  Wasser, das aus den Filterbögen läuft. Tropfen fallen beschleunigt (Weg = ½·g·t²), der Faden reisst dabei auf.
 * Spanten und Ansatzpunkte stehen in der Modelldatei (`userData.wasser`), geschrieben von `tools/tiere/welsfein.mjs`.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardMaterial, Raycaster, Sphere, Vector3, type Object3D, type SkinnedMesh } from 'three';

/** [z, Mitte, halbe Breite oben, Höhe oben, Tiefe unten, Exponent, halbe Breite unten] in Metern der Bindelage; `gelenke` [Name, Gewicht] je Spant; `faeden` [Gelenk, x, y, z, Länge höchstens]. */
export interface Wasserdaten { spanten: number[][]; gelenke: [string, number][][]; faeden: [string, number, number, number, number][] }
/** Hülle für die Sichtprüfung im Raum des Tiers: fasst Arme, Barteln, Schwanz und Wasser in jedem Clip. */
export const WELSKUGEL = new Sphere(new Vector3(0, .6, -.5), 6);
/** Wasserspiegel über dem Ursprung des Tiers, solange die Szene keinen gemessenen liefert (Ursprung 1,1 m über dem Bett). */
export const SPIEGEL = -.1;
const RINGE = [[-.05, .0], [.04, 1], [.16, .8], [.46, 0]] as const, G = 9.81;
const RAUSCHEN = /* glsl */ `
float wwHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wwRauschen(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wwHash(i), wwHash(i + vec2(1, 0)), f.x), mix(wwHash(i + vec2(0, 1)), wwHash(i + vec2(1, 1)), f.x), f.y); }
`;

/** Halbe Breite des Spants auf Höhe `y` über seiner Mitte; 0, wenn der Spiegel ihn nicht schneidet. */
export function spantbreite([, , breit, oben, unten, e, breitUnten]: number[], dy: number): number {
  const q = Math.abs(dy) / (dy > 0 ? oben : unten); if (q >= 1) return 0;
  const t = Math.min(1, Math.max(0, (Math.sign(dy) * q + .3) / .6)); return (breitUnten + (breit - breitUnten) * t * t * (3 - 2 * t)) * (1 - q ** e) ** (1 / e);
}

/** Zwei Lote auf die Wasserflächen der Szene, vorn und hinten am Tier: Der Bach hat Gefälle. Höhen im Raum des Tiers bei z = −4 und z = 3, `null` ohne Wasser. */
export function wasserstand(szene: Object3D, traeger: Object3D): number[] | null {
  const flaechen: Object3D[] = []; szene.traverse(o => { const m = (o as Mesh).material; if ((o as Mesh).isMesh && !Array.isArray(m) && m?.userData.istWasser) flaechen.push(o); });
  const strahl = new Raycaster(), ab = new Vector3(), runter = new Vector3(0, -1, 0); traeger.updateWorldMatrix(true, false);
  const hoehen = [-4, 3].map(z => { ab.set(0, 6, z).applyMatrix4(traeger.matrixWorld); strahl.set(ab, runter); strahl.far = 9; const t = strahl.intersectObjects(flaechen, false)[0]; return t ? traeger.worldToLocal(t.point.clone()).y : null; });
  const da = hoehen.find(h => h !== null); return da === undefined ? null : hoehen.map(h => h ?? da!);
}

/**
 * Glanz der nassen Haut: Der gespiegelte Himmel wirkt nur als Glanzlicht, das Fülllicht kommt weiter aus der Hemisphäre der Szene. Zum Boden hin
 * spiegelt sie Wasser und Ufer statt Himmel, in Falten (Eckenfarbe) nichts. `VERDECKT` steht für die Kronen über dem Bach.
 */
const VERDECKT = .8, LEUCHTEN = .55;
export function nasserGlanz(m: MeshStandardMaterial): MeshStandardMaterial {
  if (m.userData.nass) return m; m.userData.nass = true; const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { vorher.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    iblIrradiance = vec3(0.); vec3 spiegelung = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    radiance *= mix(.10, ${VERDECKT.toFixed(2)}, smoothstep(-.12, .40, spiegelung.y))
    #ifdef USE_COLOR
      * smoothstep(.25, .85, vColor.r)
    #endif
    ;
  #endif`).replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  #ifdef USE_COLOR
    // Köpfe der Fruchtkörper: Nur sie tragen eine bläuliche Eckenfarbe (Signalfarbe), sie leuchten matt aus sich.
    totalEmissiveRadiance += vColor.rgb * smoothstep(.12, .22, vColor.b - vColor.r) * ${LEUCHTEN.toFixed(2)};
  #endif`); };
  m.customProgramCacheKey = () => schluessel + 'nass'; m.needsUpdate = true; return m;
}

export function welswasser(haut: SkinnedMesh, daten: Wasserdaten) {
  const { spanten, gelenke, faeden } = daten, N = spanten.length, R = RINGE.length, namen = haut.skeleton.bones.map(b => b.name), nr = (n: string) => namen.indexOf(n);
  const gewicht = gelenke.map(l => l.map(([n, w]) => [nr(n), w] as const)), uhr = { value: 0 }, nass = { value: 1 }, unruhe = { value: 1 };
  // ---- Saum: je Seite ein Band aus vier Reihen
  const ort = new BufferAttribute(new Float32Array(N * 2 * R * 3), 3), kraft = new BufferAttribute(new Float32Array(N * 2 * R), 1), lauf = new BufferAttribute(new Float32Array(N * 2 * R * 2), 2), oben = new BufferAttribute(new Float32Array(N * 2 * R * 3), 3), index: number[] = [];
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let r = 0; r < R; r++) { const e = (s * N + i) * R + r; lauf.setXY(e, spanten[i][0], RINGE[r][0] + s * 7); oben.setXYZ(e, 0, 1, 0); if (i < N - 1 && r < R - 1) { const [a, b] = s ? [e + 1, e] : [e, e + 1]; index.push(a, b, a + R, b, b + R, a + R); } }
  const sg = new BufferGeometry(); sg.setAttribute('position', ort); sg.setAttribute('normal', oben); sg.setAttribute('kraft', kraft); sg.setAttribute('lauf', lauf); sg.setIndex(index);
  const sm = new MeshStandardMaterial({ color: '#cdd3cf', roughness: .72, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  sm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.unruhe = unruhe;
    sh.vertexShader = 'attribute float kraft; attribute vec2 lauf; varying float vKraft; varying vec2 vLauf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKraft = kraft; vLauf = lauf;');
    sh.fragmentShader = 'uniform float uhr; uniform float unruhe; varying float vKraft; varying vec2 vLauf;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec2 q = vec2(vLauf.x - uhr * .42, vLauf.y); float gross = wwRauschen(q * vec2(2.3, 3.1)), fein = wwRauschen(q * vec2(9., 13.) + vec2(-uhr * .5, 0.)), blase = wwRauschen(q * vec2(34., 38.));
      float s = gross * .52 + fein * .33 + blase * .15, schwelle = mix(.86, .40, clamp(vKraft * unruhe, 0., 1.));
      diffuseColor.a = smoothstep(schwelle, schwelle + .16, s) * smoothstep(0., .22, vKraft) * .86; diffuseColor.rgb *= .80 + .30 * blase;
      if (diffuseColor.a < .01) discard;`);
  };
  const saum = new Mesh(sg, sm); saum.name = 'Wassersaum'; sg.boundingSphere = WELSKUGEL; saum.receiveShadow = true; saum.renderOrder = 3;
  // ---- Fäden: ein Streifen je Ansatz, dem Blick zugewandt
  const S = 6, fg = new InstancedBufferGeometry(), p0: number[] = [], fi: number[] = []; for (let i = 0; i <= S; i++) { for (const x of [-1, 1]) p0.push(x, (i / S) ** 1.3, 0); if (i < S) { const e = i * 2; fi.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); } }
  const ab = new InstancedBufferAttribute(new Float32Array(faeden.length * 4), 4), art = new InstancedBufferAttribute(new Float32Array(faeden.length * 2), 2); faeden.forEach((_, i) => art.setXY(i, (i * .618034) % 1, .55 + .45 * ((i * .7548777) % 1)));
  fg.setAttribute('position', new BufferAttribute(Float32Array.from(p0), 3)); fg.setAttribute('normal', new BufferAttribute(Float32Array.from(p0, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); fg.setAttribute('ab', ab); fg.setAttribute('art', art); fg.setIndex(fi); fg.instanceCount = faeden.length;
  const fm = new MeshStandardMaterial({ color: '#b9c2c2', roughness: .18, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  fm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.nass = nass;
    sh.vertexShader = 'attribute vec4 ab; attribute vec2 art; varying vec3 vFaden; varying float vFall;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      vec3 zumAuge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - ab.xyz; vec2 seit = normalize(vec2(-zumAuge.z, zumAuge.x) + 1e-5); float weg = position.y * ab.w;
      vFall = sqrt(2. * weg / ${G.toFixed(2)}); vFaden = vec3(position.x, art.x, art.y); float halb = (.008 + .022 * art.x * art.x) * mix(1., 1.8, position.y);
      vec3 transformed = ab.xyz + vec3(seit.x * position.x * halb, -weg, seit.y * position.x * halb);`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - ab.xyz + vec3(0., 2., 0.));');
    sh.fragmentShader = 'uniform float uhr; uniform float nass; varying vec3 vFaden; varying float vFall;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // vFall ist die Fallzeit an dieser Stelle: Was hier ist, liess vor vFall Sekunden los. Gleiches Muster heisst gleicher Tropfen, er wird mit dem Fall schneller und länger.
      float los = uhr - vFall, reiss = smoothstep(.05, .62, vFall), puls = wwRauschen(vec2(los * 1.1, vFaden.y * 71.)), tropf = wwRauschen(vec2(los * 26., vFaden.y * 97. + vFaden.x * 1.4)), quer = 1. - abs(vFaden.x + .5 * (wwRauschen(vec2(los * 7., vFaden.y * 41.)) - .5));
      float dichte = nass * (.45 + .9 * puls) * vFaden.z, schmal = smoothstep(.15, .75, quer * (.6 + .7 * dichte)); diffuseColor.a = clamp(schmal * smoothstep(reiss * .70, reiss * .70 + .2, tropf + .30 * dichte - .12) * dichte, 0., .72); if (diffuseColor.a < .02) discard;`);
  };
  const strom = new Mesh(fg, fm); strom.name = 'Wasserfaeden'; fg.boundingSphere = WELSKUGEL; strom.renderOrder = 4;
  const zurueck = new Matrix4(), M = new Matrix4(), v = new Vector3(), m = new Vector3(), quer = new Vector3(), hoch = new Vector3(), mitte = new Float32Array(N * 2), breite = new Float32Array(N), kopf = new Float32Array(N);
  /** Haltung am Spant: gewichtete Gelenke der letzten Zeichnung, zurück in den Raum des Tiers. */
  const haltung = (l: readonly (readonly [number, number])[]) => { M.elements.fill(0); const B = haut.skeleton.boneMatrices!; for (const [j, w] of l) for (let x = 0; x < 16; x++) M.elements[x] += B[j * 16 + x] * w; return M.premultiply(zurueck); };
  return {
    saum, strom,
    /** `traeger` ist die Gruppe, in der beide Netze hängen; `stand` der Wasserstand darin bei z = −4 und z = 3; `lauf` 0…1 das Wasser in den Bögen. */
    schritt(dt: number, traeger: Object3D, stand: number[], triefen: number, unruh: number) {
      if (!haut.skeleton.boneMatrices) return; const pegel = (z: number) => stand[0] + (stand[1] - stand[0]) * (z + 4) / 7; uhr.value = (uhr.value + dt) % 3600; nass.value = triefen; unruhe.value = unruh; zurueck.copy(traeger.matrixWorld).invert();
      for (let i = 0; i < N; i++) {
        const s = spanten[i], H = haltung(gewicht[i]); m.set(0, s[1], s[0]).applyMatrix4(H); quer.set(1, 0, 0).transformDirection(H); hoch.set(0, 1, 0).transformDirection(H); mitte[i * 2] = m.x; mitte[i * 2 + 1] = m.z;
        const spiegel = pegel(m.z), dy = (spiegel - m.y) / Math.max(.3, hoch.y), b = breite[i] = spantbreite(s, dy); kopf[i] = m.y + hoch.y * s[3];
        const stark = Math.min(1, b / .12) * (1 - .55 * Math.min(1, Math.max(0, (i / (N - 1) - .12) * 1.6)));
        for (let d = 0; d < 2; d++) { const f = d ? 1 : -1; RINGE.forEach(([w, k], r) => { const e = (d * N + i) * R + r, aus = f * (b + w * (b > 0 ? 1 : 0)); ort.setXYZ(e, m.x + quer.x * aus + hoch.x * dy, spiegel + .012 + (r === 1 ? .02 * unruh * stark : 0), m.z + quer.z * aus + hoch.z * dy); kraft.setX(e, k * stark); }); }
      }
      ort.needsUpdate = kraft.needsUpdate = true;
      const B = haut.skeleton.boneMatrices; faeden.forEach(([n, x, y, z, lang], i) => { M.fromArray(B, nr(n) * 16).premultiply(zurueck); v.set(x, y, z).applyMatrix4(M);
        // Landet auf dem Rücken, sonst auf dem Wasser.
        let grund = pegel(v.z); for (let j = 0; j < N - 1; j++) if ((v.z - mitte[j * 2 + 1]) * (v.z - mitte[j * 2 + 3]) <= 0) { const q = Math.abs(v.x - mitte[j * 2]) / spanten[j][2]; if (q < 1) grund = Math.max(grund, kopf[j] - spanten[j][3] * (1 - Math.sqrt(1 - q * q))); break; }
        ab.setXYZW(i, v.x, v.y, v.z, Math.max(0, Math.min(lang, v.y - grund))); }); ab.needsUpdate = true;
      strom.visible = triefen > .02;
    },
    loese() { sg.dispose(); sm.dispose(); fg.dispose(); fm.dispose(); },
  };
}
