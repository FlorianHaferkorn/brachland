/**
 * D1022: Wasser am Körper des Flussvaters. Sechs Netze, je ein Zeichenaufruf, alle im Raum des Tiers:
 *   Saum   Schaum entlang der Linie, an der die Haut den Wasserspiegel schneidet. Die Linie wird je Bild aus den Spanten des
 *          Rumpfs und der Haltung gerechnet: Hebt er den Kopf, wandert sie mit, ohne Berührung verschwindet sie.
 *   Fäden  Wasser, das aus den Filterbögen läuft. Tropfen fallen beschleunigt (Weg = ½·g·t²), der Faden reisst dabei auf.
 *   Schwall Wasser und Schlamm, die ein Schlag aufwirft (D1024): Tropfen auf Wurfbahnen, nur für zwei Sekunden sichtbar.
 *   Spritzer kleine Tropfen, wo ein Faden auf Wasser oder Rücken schlägt (D1023).
 *   Feld   aufgewühlter Schaum ringsum, bis zwei Meter vor der Haut (D1312). Er hängt an der Unruhe: geheilt liegt das Wasser fast still.
 *   Gischt Wasser, das seine Kiemenstösse an der Wasserlinie hochwerfen; Kronen bis einen halben Meter, bald hier, bald dort (D1312).
 * Spanten und Ansatzpunkte stehen in der Modelldatei (`userData.wasser`), geschrieben von `tools/tiere/welsfein.mjs`.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardMaterial, Raycaster, Sphere, Vector3, type Object3D, type SkinnedMesh } from 'three';

/** [z, Mitte, halbe Breite oben, Höhe oben, Tiefe unten, Exponent, halbe Breite unten] in Metern der Bindelage; `gelenke` [Name, Gewicht] je Spant; `faeden` [Gelenk, x, y, z, Länge höchstens]. */
export interface Wasserdaten { spanten: number[][]; gelenke: [string, number][][]; faeden: [string, number, number, number, number][] }
/** Hülle für die Sichtprüfung im Raum des Tiers: fasst Arme, Barteln, Schwanz und Wasser in jedem Clip. */
export const WELSKUGEL = new Sphere(new Vector3(0, .6, -.5), 6);
/** Wasserspiegel über dem Ursprung des Tiers, solange die Szene keinen gemessenen liefert (Ursprung 1,1 m über dem Bett). */
export const SPIEGEL = -.1;
/** Aufschlag: Ort im Raum des Tiers, Richtung (Radiant, 0 = nach vorn, positiv links), Fächer ±, Wurftempo von … bis (m/s), Anteil der Tropfen, Schlamm 0…1. */
export interface Wurf { ort: [number, number, number]; richtung: number; faecher: number; tempo: [number, number]; anteil: number; schlamm: number }
const TROPFEN = 260;
/** D1312: Ringe des Schaumfelds [Abstand von der Haut in Metern, Kraft]; der erste liegt auf der Achse unter dem Leib. Gischt: Anzahl, Wurftempo von … bis in m/s (Höhe = v²/2g). */
export const FELD = [[0, 1], [.10, 1], [.50, .74], [1.10, .40], [2.0, 0]] as const, GISCHT = { anzahl: 112, tempo: [1.3, 3.0] } as const;
const RINGE = [[-.05, .0], [.04, 1], [.16, .8], [.46, 0]] as const, G = 9.81;
// Leere Bildpunkte enden mit `discard; return;`: `discard` allein rechnet auf dem M1 die ganze Beleuchtung noch zu Ende.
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
  const mass = new Vector3().setFromMatrixScale(traeger.matrixWorld).y;
  const hoehen = [-4, 3].map(z => { ab.set(0, 6, z).applyMatrix4(traeger.matrixWorld); strahl.set(ab, runter); strahl.far = 9 * mass; const t = strahl.intersectObjects(flaechen, false)[0]; return t ? traeger.worldToLocal(t.point.clone()).y : null; });
  const da = hoehen.find(h => h !== null); return da === undefined ? null : hoehen.map(h => h ?? da!);
}

/**
 * Glanz der nassen Haut: Der gespiegelte Himmel wirkt nur als Glanzlicht, das Fülllicht kommt weiter aus der Hemisphäre der Szene. Zum Boden hin
 * spiegelt sie Wasser und Ufer statt Himmel, in Falten (Eckenfarbe) nichts. `VERDECKT` steht für die Kronen über dem Bach.
 */
const VERDECKT = .8, LEUCHTEN = .30, FILMUHR = { value: 0 };
/** Höhe des Wasserfilms gegenüber der Rechnung in Metern: 1 = 7 mm in den Lachen. */
const FILMTIEFE = 1;
export function nasserGlanz(m: MeshStandardMaterial): MeshStandardMaterial {
  if (m.userData.nass) return m; m.userData.nass = true; const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { vorher.call(m, sh, r); sh.uniforms.filmuhr = FILMUHR;
    sh.vertexShader = 'varying vec3 vFilm;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFilm = position;');
    sh.fragmentShader = 'uniform float filmuhr; varying vec3 vFilm;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
  // D1316: Wasser steht nie glatt auf der Haut. Oben liegt es als bewegter Film in Lachen, an den Flanken läuft es in Rinnsalen ab; beides bricht das Glanzlicht.
  float filmOben = smoothstep(.25, .80, inverseTransformDirection(normal, viewMatrix).y), lache = wwRauschen(vFilm.xz * vec2(5.5, 3.2) + vec2(filmuhr * .10, filmuhr * .06)), kraeusel = wwRauschen(vFilm.xz * vec2(21., 15.) + vec2(filmuhr * .9, -filmuhr * .5));
  float rinnsal = wwRauschen(vec2((vFilm.z + .35 * vFilm.x) * 13. + 1.6 * lache, vFilm.y * 2.2 + filmuhr * .55)), film = mix(smoothstep(.52, .80, rinnsal), smoothstep(.30, .62, lache), filmOben);
  float filmhoehe = (film * .007 + film * kraeusel * .006) * ${FILMTIEFE.toFixed(2)}; vec3 filmX = dFdx(-vViewPosition), filmY = dFdy(-vViewPosition), filmA = cross(filmY, normal), filmB = cross(normal, filmX); float filmDet = dot(filmX, filmA);
  normal = normalize(abs(filmDet) * normal - sign(filmDet) * (dFdx(filmhoehe) * filmA + dFdy(filmhoehe) * filmB)); roughnessFactor = mix(roughnessFactor, .075, film * .85);
`).replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    iblIrradiance = vec3(0.); vec3 spiegelung = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    radiance *= mix(.10, ${VERDECKT.toFixed(2)} * (1. + 2.6 * film), smoothstep(-.12, .40, spiegelung.y))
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

/**
 * `mass` ist der Massstab des Tiers in der Welt (D1313). Gerechnet wird im Raum des Tiers mit seiner Fallbeschleunigung. Bei `mass`-facher Länge laufen Wellen und
 * Würfe um √mass langsamer ab (Froude), deshalb geht nur die Uhr anders. Tropfen werden nicht grösser, ihre Dicke wird durch `mass` geteilt.
 */
export function welswasser(haut: SkinnedMesh, daten: Wasserdaten, mass = 1) {
  const traege = 1 / Math.sqrt(mass), tropf = (1 / mass).toFixed(3);
  const { spanten, gelenke, faeden } = daten, N = spanten.length, R = RINGE.length, namen = haut.skeleton.bones.map(b => b.name), nr = (n: string) => namen.indexOf(n);
  const gewicht = gelenke.map(l => l.map(([n, w]) => [nr(n), w] as const)), uhr = { value: 0 }, nass = { value: 1 }, unruhe = { value: 1 }, spiegelhoehe = { value: SPIEGEL };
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
      if (diffuseColor.a < .01) { discard; return; }`);
  };
  const saum = new Mesh(sg, sm); saum.name = 'Wassersaum'; sg.boundingSphere = WELSKUGEL; saum.receiveShadow = true; saum.renderOrder = 3;
  // ---- Fäden: ein Streifen je Ansatz, dem Blick zugewandt
  const S = 6, fg = new InstancedBufferGeometry(), p0: number[] = [], fi: number[] = []; for (let i = 0; i <= S; i++) { for (const x of [-1, 1]) p0.push(x, (i / S) ** 1.3, 0); if (i < S) { const e = i * 2; fi.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); } }
  const ab = new InstancedBufferAttribute(new Float32Array(faeden.length * 4), 4), art = new InstancedBufferAttribute(new Float32Array(faeden.length * 2), 2); faeden.forEach((_, i) => art.setXY(i, (i * .618034) % 1, .55 + .45 * ((i * .7548777) % 1)));
  fg.setAttribute('position', new BufferAttribute(Float32Array.from(p0), 3)); fg.setAttribute('normal', new BufferAttribute(Float32Array.from(p0, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); fg.setAttribute('ab', ab); fg.setAttribute('art', art); fg.setIndex(fi); fg.instanceCount = faeden.length;
  const fm = new MeshStandardMaterial({ color: '#76827f', roughness: .42, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  fm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.nass = nass;
    sh.vertexShader = 'attribute vec4 ab; attribute vec2 art; varying vec3 vFaden; varying float vFall;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      vec3 zumAuge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - ab.xyz; vec2 seit = normalize(vec2(-zumAuge.z, zumAuge.x) + 1e-5); float weg = position.y * ab.w;
      vFall = sqrt(2. * weg / ${G.toFixed(2)}); vFaden = vec3(position.x, art.x, art.y); float halb = (.008 + .026 * art.x * art.x) * mix(1., 1.6, position.y) * ${tropf};
      vec3 transformed = ab.xyz + vec3(seit.x * position.x * halb, -weg, seit.y * position.x * halb);`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - ab.xyz + vec3(0., 2., 0.));');
    sh.fragmentShader = 'uniform float uhr; uniform float nass; varying vec3 vFaden; varying float vFall;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // vFall ist die Fallzeit an dieser Stelle: Was hier ist, liess vor vFall Sekunden los. Gleiches Muster heisst gleicher Tropfen, er wird mit dem Fall schneller und länger.
      float los = uhr - vFall, reiss = smoothstep(.02, .42, vFall), puls = wwRauschen(vec2(los * 1.1, vFaden.y * 71.)), tropf = wwRauschen(vec2(los * 26., vFaden.y * 97. + vFaden.x * 1.4)), quer = 1. - abs(vFaden.x + .5 * (wwRauschen(vec2(los * 7., vFaden.y * 41.)) - .5));
      // Breite Fäden sind ein Bündel dünner Strähnen, kein Band: In der Sonne standen sie sonst als weisse Stäbe da.
      float straehne = mix(1., smoothstep(.34, .62, wwRauschen(vec2(vFaden.x * 2.6 + vFaden.y * 53. + .8 * sin(los * 3.1), los * 2.3))), smoothstep(.2, .6, vFaden.y));
      float dichte = nass * (.45 + .9 * puls) * vFaden.z * straehne, schmal = smoothstep(.15, .75, quer * (.6 + .7 * dichte)); diffuseColor.a = clamp(schmal * smoothstep(reiss * .70, reiss * .70 + .2, tropf + .30 * dichte - .12) * dichte, 0., .36); if (diffuseColor.a < .02) { discard; return; }`);
  };
  const strom = new Mesh(fg, fm); strom.name = 'Wasserfaeden'; fg.boundingSphere = WELSKUGEL; strom.renderOrder = 4;
  // ---- Spritzer: Wo ein Faden aufkommt, springen Tropfen hoch und fallen zurück; je Faden `SP` Stück mit eigenem Takt
  const SP = 5, hg = new InstancedBufferGeometry(), fuss = new InstancedBufferAttribute(new Float32Array(faeden.length * SP * 4), 4), saat = new InstancedBufferAttribute(new Float32Array(faeden.length * SP * 3), 3); for (let i = 0; i < saat.count; i++) saat.setXYZ(i, (i * .618034 + .13) % 1, (i * .7548777 + .41) % 1, (i * .5698403 + .77) % 1);
  hg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); hg.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); hg.setIndex([0, 1, 2, 1, 3, 2]); hg.setAttribute('fuss', fuss); hg.setAttribute('saat', saat); hg.instanceCount = saat.count;
  const hm = new MeshStandardMaterial({ color: '#c9d0cd', roughness: .35, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  hm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.nass = nass;
    sh.vertexShader = 'uniform float uhr; uniform float nass; attribute vec4 fuss; attribute vec3 saat; varying vec4 vTropf;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      // Rücksprung mit einem Fünftel bis Drittel des Aufpralltempos; die Flugdauer folgt daraus.
      float auf = sqrt(${(2 * G).toFixed(2)} * max(fuss.w, .01)) * mix(.18, .34, saat.y), dauer = 2. * auf / ${G.toFixed(2)}, zug = uhr / (dauer + .12) + saat.x, t = fract(zug) * (dauer + .12), w = 6.2832 * fract(saat.z + floor(zug) * .381966);
      vec3 tempo = vec3(cos(w) * auf * .55, auf - ${G.toFixed(2)} * t, sin(w) * auf * .55), mitte = fuss.xyz + vec3(tempo.x * t, auf * t - ${(G / 2).toFixed(3)} * t * t, tempo.z * t), auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
      float da = step(t, dauer) * step(.25, fuss.w) * smoothstep(.02, .35, nass), dick = mix(.007, .020, saat.z * saat.z) * da * ${tropf}; vTropf = vec4(position.xy, saat.x, t / dauer);
      vec3 transformed = mitte + normalize(cross(tempo, auge) + 1e-5) * position.x * dick + normalize(tempo + 1e-5) * position.y * dick * (1.1 + .5 * length(tempo));`);
    sh.fragmentShader = 'varying vec4 vTropf;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      diffuseColor.a = smoothstep(.0, .4, 1. - dot(vTropf.xy, vTropf.xy) - .5 * wwRauschen(vTropf.xy * 3. + vTropf.z * 41.)) * (.75 - .35 * vTropf.w); if (diffuseColor.a < .02) { discard; return; }`);
  };
  const spritzer = new Mesh(hg, hm); spritzer.name = 'Spritzer'; hg.boundingSphere = WELSKUGEL; spritzer.receiveShadow = true; spritzer.renderOrder = 4;
  // ---- Schwall: Tropfen auf Wurfbahnen, längs zur Flugrichtung gestreckt
  const wg = new InstancedBufferGeometry(), start = new InstancedBufferAttribute(new Float32Array(TROPFEN * 4), 4), wurf = new InstancedBufferAttribute(new Float32Array(TROPFEN * 4), 4), flug = { value: 9 };
  wg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); wg.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); wg.setIndex([0, 1, 2, 1, 3, 2]); wg.setAttribute('start', start); wg.setAttribute('wurf', wurf); wg.instanceCount = TROPFEN;
  const wm = new MeshStandardMaterial({ color: '#c3cbc8', roughness: .3, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  wm.onBeforeCompile = sh => {
    sh.uniforms.flug = flug; sh.uniforms.spiegelhoehe = spiegelhoehe;
    sh.vertexShader = 'uniform float flug; uniform float spiegelhoehe; attribute vec4 start; attribute vec4 wurf; varying vec3 vTropf;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      vec3 mitte = start.xyz + wurf.xyz * flug - vec3(0., ${(G / 2).toFixed(3)} * flug * flug, 0.), tempo = wurf.xyz - vec3(0., ${G.toFixed(2)} * flug, 0.), auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
      float da = step(spiegelhoehe - .04, mitte.y) * smoothstep(2., 1.3, flug), dick = start.w * (1. + .5 * flug) * da * ${tropf}; vTropf = vec3(position.xy, wurf.w);
      vec3 transformed = mitte + normalize(cross(tempo, auge) + 1e-5) * position.x * dick + normalize(tempo + 1e-5) * position.y * dick * (1.1 + .42 * length(tempo));`);
    sh.fragmentShader = 'uniform float flug; varying vec3 vTropf;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float rund = 1. - dot(vTropf.xy, vTropf.xy), zerfall = wwRauschen(vTropf.xy * 4.5 + vTropf.z * 53. + flug * 2.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .066, .040), step(1., vTropf.z) * .85);
      diffuseColor.a = smoothstep(.0, .35, rund - zerfall * (.35 + .5 * flug)) * .62; if (diffuseColor.a < .02) { discard; return; }`);
  };
  const schwall = new Mesh(wg, wm); schwall.name = 'Schwall'; wg.boundingSphere = new Sphere(new Vector3(0, .6, -.5), 14); schwall.visible = false; schwall.receiveShadow = true; schwall.renderOrder = 5;
  // ---- Feld: ein geschlossener Ring um den Leib, links vom Schwanz zum Kopf, rechts zurück
  const K = N * 2, FR = FELD.length, feldort = new BufferAttribute(new Float32Array(K * FR * 3), 3), feldkraft = new BufferAttribute(new Float32Array(K * FR), 1), feldoben = new BufferAttribute(new Float32Array(K * FR * 3), 3), fx: number[] = [];
  for (let j = 0; j < K; j++) for (let q = 0; q < FR; q++) { const e = j * FR + q, w = ((j + 1) % K) * FR + q; feldoben.setXYZ(e, 0, 1, 0); if (q < FR - 1) fx.push(e, w, e + 1, w, w + 1, e + 1); }
  const lg = new BufferGeometry(); lg.setAttribute('position', feldort); lg.setAttribute('normal', feldoben); lg.setAttribute('kraft', feldkraft); lg.setIndex(fx); lg.boundingSphere = WELSKUGEL;
  const lm = new MeshStandardMaterial({ color: '#c4cbc4', roughness: .8, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  lm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.unruhe = unruhe;
    sh.vertexShader = 'attribute float kraft; varying float vKraft; varying vec2 vOrt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKraft = kraft; vOrt = position.xz;');
    sh.fragmentShader = 'uniform float uhr; uniform float unruhe; varying float vKraft; varying vec2 vOrt;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      if (vKraft * unruhe < .012) { discard; return; }
      // Schaum steht auf Wasser als Netz aus Blasenstegen: gefaltetes Rauschen, vom Strudel verzogen, nach hinten abgetrieben.
      vec2 f = vOrt * 1.5 + vec2(0., -uhr * .10); f += .75 * (vec2(wwRauschen(f * 1.2 + uhr * .13), wwRauschen(f * 1.2 + 17. - uhr * .11)) - .5);
      float steg = 1. - abs(2. * wwRauschen(f * 2.1) - 1.), netz = 1. - abs(2. * wwRauschen(f * 5.3 + 5.) - 1.), blase = wwRauschen(vOrt * 26. + vec2(uhr * .3, 0.));
      float k = clamp(vKraft * unruhe, 0., 1.2), s = steg * steg * .50 + netz * .32 + blase * .18; diffuseColor.a = smoothstep(.98 - .80 * k, 1.20 - .74 * k, s) * smoothstep(0., .15, k) * .80;
      diffuseColor.rgb *= .74 + .36 * blase; if (diffuseColor.a < .01) { discard; return; }`);
  };
  const feld = new Mesh(lg, lm); feld.name = 'Schaumfeld'; feld.receiveShadow = true; feld.renderOrder = 2;
  // ---- Gischt: Ballen aus Tropfen, dem Blick zugewandt
  const A = GISCHT.anzahl, gg = new InstancedBufferGeometry(), gfuss = new InstancedBufferAttribute(new Float32Array(A * 4), 4), raus = new InstancedBufferAttribute(new Float32Array(A * 2), 2), gsaat = new InstancedBufferAttribute(new Float32Array(A * 3), 3);
  for (let i = 0; i < A; i++) gsaat.setXYZ(i, (i * .618034 + .21) % 1, (i * .7548777 + .37) % 1, (i * .5698403 + .11) % 1);
  gg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); gg.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); gg.setIndex([0, 1, 2, 1, 3, 2]);
  gg.setAttribute('fuss', gfuss); gg.setAttribute('raus', raus); gg.setAttribute('saat', gsaat); gg.instanceCount = A; gg.boundingSphere = WELSKUGEL;
  const gm = new MeshStandardMaterial({ color: '#cfd6d3', roughness: .6, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  gm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr;
    sh.vertexShader = 'uniform float uhr; attribute vec4 fuss; attribute vec2 raus; attribute vec3 saat; varying vec4 vBall;\n' + RAUSCHEN + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      // Acht Stellen wallen unabhängig auf; ein Ballen fliegt nur, wenn seine Stelle beim Start gerade wallt.
      float v0 = mix(${GISCHT.tempo[0].toFixed(2)}, ${GISCHT.tempo[1].toFixed(2)}, fract(saat.y * 7.)) * sqrt(clamp(fuss.w, 0., 1.)), dauer = 2. * v0 / ${G.toFixed(2)} + .10, takt = .72 + .3 * saat.z, zug = uhr / takt + saat.x, t = fract(zug) * takt;
      float wallt = smoothstep(.42, .62, wwRauschen(vec2(floor(zug) * takt * .55, floor(saat.x * 8.) * 7.3))), lebt = clamp(t / dauer, 0., 1.), da = step(t, dauer) * wallt * step(.05, fuss.w);
      vec3 wurf = vec3(raus.x * v0 * .5, v0, raus.y * v0 * .5), mitte = fuss.xyz + wurf * t - vec3(0., ${(G / 2).toFixed(3)} * t * t, 0.), auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
      // Der Ballen liegt längs zu seiner Wurfrichtung: unten geschlossen, oben reisst er auf.
      vec3 laengs = normalize(wurf * vec3(.7, 1., .7)), seit = normalize(cross(laengs, auge) + 1e-5);
      float dick = mix(.07, .24, sqrt(lebt)) * (.65 + .7 * saat.z) * da; vBall = vec4(position.xy, lebt, saat.x * 37. + floor(zug));
      vec3 transformed = mitte + seit * position.x * dick + laengs * position.y * dick * mix(2.3, 1.2, lebt);`);
    sh.fragmentShader = 'varying vec4 vBall;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // Kein Dunst: Das Wasser zerfällt im Flug in Fetzen und Tropfen, aussen zuerst.
      float fetzen = wwRauschen(vBall.xy * vec2(4.2, 2.4) + vBall.w * 5.), korn = wwRauschen(vBall.xy * vec2(15., 11.) + vBall.w * 11.), kern = 1. - dot(vBall.xy, vBall.xy);
      diffuseColor.a = smoothstep(.0, .5, kern) * (.16 * fetzen + smoothstep(.46 + .30 * vBall.z, .74 + .26 * vBall.z, fetzen * .50 + korn * .55 + .22 * kern) * .66) * (1. - .45 * vBall.z); if (diffuseColor.a < .02) { discard; return; }`);
  };
  const gischt = new Mesh(gg, gm); gischt.name = 'Gischt'; gischt.receiveShadow = true; gischt.renderOrder = 4;
  const rand = new Float32Array(K * 5);
  const zurueck = new Matrix4(), M = new Matrix4(), v = new Vector3(), m = new Vector3(), quer = new Vector3(), hoch = new Vector3(), mitte = new Float32Array(N * 2), breite = new Float32Array(N), kopf = new Float32Array(N);
  /** Haltung am Spant: gewichtete Gelenke der letzten Zeichnung, zurück in den Raum des Tiers. */
  const haltung = (l: readonly (readonly [number, number])[]) => { M.elements.fill(0); const B = haut.skeleton.boneMatrices!; for (const [j, w] of l) for (let x = 0; x < 16; x++) M.elements[x] += B[j * 16 + x] * w; return M.premultiply(zurueck); };
  return {
    saum, strom, spritzer, schwall, feld, gischt,
    /** Ein Schlag trifft Wasser oder Ufer. */
    wirf(quellen: Wurf[]) {
      let i = 0; const zufall = (k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      quellen.forEach((q, nr) => { const bis = nr === quellen.length - 1 ? TROPFEN : Math.min(TROPFEN, i + Math.round(q.anteil * TROPFEN)); for (; i < bis; i++) { const w = q.richtung + (zufall(1) * 2 - 1) * q.faecher, hoch = .35 + .75 * zufall(2) ** 1.4, v = q.tempo[0] + (q.tempo[1] - q.tempo[0]) * zufall(3), z = .35 * zufall(4), q2 = (zufall(8) - .5) * 1.1;
        start.setXYZW(i, q.ort[0] - Math.sin(w) * z + Math.cos(q.richtung) * q2, q.ort[1], q.ort[2] - Math.cos(w) * z - Math.sin(q.richtung) * q2, .006 + .026 * zufall(5) ** 3); wurf.setXYZW(i, -Math.sin(w) * Math.cos(hoch) * v, Math.sin(hoch) * v, -Math.cos(w) * Math.cos(hoch) * v, zufall(6) + (zufall(7) < q.schlamm ? 1 : 0)); } });
      start.needsUpdate = wurf.needsUpdate = true; flug.value = 0;
    },
    /** `traeger` ist die Gruppe, in der beide Netze hängen; `stand` der Wasserstand darin bei z = −4 und z = 3; `lauf` 0…1 das Wasser in den Bögen. */
    schritt(dt: number, traeger: Object3D, stand: number[], triefen: number, unruh: number) {
      if (!haut.skeleton.boneMatrices) return; const pegel = (z: number) => stand[0] + (stand[1] - stand[0]) * (z + 4) / 7; dt *= traege; uhr.value = FILMUHR.value = (uhr.value + dt) % 3600; nass.value = triefen; unruhe.value = unruh; flug.value += dt; schwall.visible = flug.value < 2; spiegelhoehe.value = stand[0]; zurueck.copy(traeger.matrixWorld).invert();
      for (let i = 0; i < N; i++) {
        const s = spanten[i], H = haltung(gewicht[i]); m.set(0, s[1], s[0]).applyMatrix4(H); quer.set(1, 0, 0).transformDirection(H); hoch.set(0, 1, 0).transformDirection(H); mitte[i * 2] = m.x; mitte[i * 2 + 1] = m.z;
        const spiegel = pegel(m.z), dy = (spiegel - m.y) / Math.max(.3, hoch.y), b = breite[i] = spantbreite(s, dy); kopf[i] = m.y + hoch.y * s[3];
        const stark = Math.min(1, b / .12) * (1 - .55 * Math.min(1, Math.max(0, (i / (N - 1) - .12) * 1.6)));
        // Die Strömung staut sich am Kopf: Dort liegt der Schaum breiter als an der Flanke.
        const bug = 1 + 1.1 * Math.exp(-i / (N * .16));
        for (let d = 0; d < 2; d++) { const f = d ? 1 : -1; RINGE.forEach(([w, k], r) => { const e = (d * N + i) * R + r, aus = f * (b + w * (r > 1 ? bug : 1) * (b > 0 ? 1 : 0)); ort.setXYZ(e, m.x + quer.x * aus + hoch.x * dy, spiegel + .012 + (r === 1 ? .02 * unruh * stark : 0), m.z + quer.z * aus + hoch.z * dy); kraft.setX(e, k * stark); }); }
      }
      ort.needsUpdate = kraft.needsUpdate = true;
      // Umriss des Felds: Achse und halbe Breite je Spant. Wo er sich aus dem Wasser hebt, schäumt es unter ihm weiter; über einem abgetauchten Rücken legt es sich.
      for (let j = 0; j < K; j++) {
        const links = j < N, i = links ? N - 1 - j : j - N, s = spanten[i], x = mitte[i * 2], z = mitte[i * 2 + 1], w = Math.max(breite[i], s[2] * .4), unter = Math.max(0, pegel(z) - kopf[i]);
        rand[j * 5] = x + (links ? -w : w); rand[j * 5 + 1] = z; rand[j * 5 + 2] = x; rand[j * 5 + 3] = z; rand[j * 5 + 4] = Math.exp(-unter * 5) * (1 - .55 * Math.min(1, Math.max(0, (i / (N - 1) - .45) * 2.5)));
      }
      const nach = (i: number, vor: number, quer: number) => { const a = ((i + vor + K) % K) * 5; return rand[a + quer]; };
      for (let j = 0; j < K; j++) {
        // Tangente über fünf Stellen: Sonst überschlagen sich die äusseren Ringe an jeder kleinen Einbuchtung.
        const t0 = nach(j, 2, 0) + nach(j, 1, 0) - nach(j, -1, 0) - nach(j, -2, 0), t1 = nach(j, 2, 1) + nach(j, 1, 1) - nach(j, -1, 1) - nach(j, -2, 1), l = Math.hypot(t0, t1) || 1, nx = t1 / l, nz = -t0 / l, x = rand[j * 5], z = rand[j * 5 + 1], stark = rand[j * 5 + 4], y = pegel(z) + .008;
        for (let q = 0; q < FR; q++) { const e = j * FR + q, [aus, k] = FELD[q]; if (q) feldort.setXYZ(e, x + nx * aus, y, z + nz * aus); else feldort.setXYZ(e, rand[j * 5 + 2], y, rand[j * 5 + 3]); feldkraft.setX(e, k * stark); }
      }
      feldort.needsUpdate = feldkraft.needsUpdate = true;
      for (let i = 0; i < A; i++) {
        // Vorn und unter den Armen dichter als am Schwanz.
        const stelle = Math.floor(gsaat.getX(i) * 8), u = .13 + .74 * ((stelle * .618034 + .3) % 1) + (gsaat.getY(i) - .5) * .07, j = Math.min(K - 1, Math.floor(u * K)), e = j * FR + 1, a = j * FR + 2, dx = feldort.getX(a) - feldort.getX(e), dz = feldort.getZ(a) - feldort.getZ(e), l = Math.hypot(dx, dz) || 1, ab2 = gsaat.getZ(i) * .22;
        gfuss.setXYZW(i, feldort.getX(e) + dx / l * ab2, feldort.getY(e) - .04, feldort.getZ(e) + dz / l * ab2, Math.min(1, Math.max(0, unruh - .5) * 1.7) * rand[j * 5 + 4]); raus.setXY(i, dx / l, dz / l);
      }
      gfuss.needsUpdate = raus.needsUpdate = true; gischt.visible = unruh > .52;
      const B = haut.skeleton.boneMatrices; faeden.forEach(([n, x, y, z, lang], i) => { M.fromArray(B, nr(n) * 16).premultiply(zurueck); v.set(x, y, z).applyMatrix4(M);
        // Landet auf dem Rücken, sonst auf dem Wasser.
        let grund = pegel(v.z); for (let j = 0; j < N - 1; j++) if ((v.z - mitte[j * 2 + 1]) * (v.z - mitte[j * 2 + 3]) <= 0) { const q = Math.abs(v.x - mitte[j * 2]) / spanten[j][2]; if (q < 1) grund = Math.max(grund, kopf[j] - spanten[j][3] * (1 - Math.sqrt(1 - q * q))); break; }
        const fall = Math.max(0, Math.min(lang, v.y - grund)), trifft = v.y - fall < grund + .02 ? fall : 0; ab.setXYZW(i, v.x, v.y, v.z, fall); for (let k = 0; k < SP; k++) fuss.setXYZW(i * SP + k, v.x, v.y - fall + .01, v.z, trifft); }); ab.needsUpdate = fuss.needsUpdate = true;
      strom.visible = spritzer.visible = triefen > .02;
    },
    loese() { sg.dispose(); sm.dispose(); fg.dispose(); fm.dispose(); wg.dispose(); wm.dispose(); hg.dispose(); hm.dispose(); lg.dispose(); lm.dispose(); gg.dispose(); gm.dispose(); },
  };
}
