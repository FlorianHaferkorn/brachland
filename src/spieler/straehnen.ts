/**
 * D1230: Einzelne Haarsträhnen der Brachgängerin, seit D1233 auch der Magd, seit D1343 des Brachgängers; seit D1346 Vorgabe, `?straehnen=0` schaltet sie ab. `tools/haarstraehnen.mjs` legt sie über
 * die Haarkarten. Jede Strähne ist ein Band, das der Vertex-Shader zur Kamera dreht. Ist sie schmaler als ein Bildpunkt, bleibt das Band
 * einen Bildpunkt breit und deckt entsprechend weniger: So flimmert auch ohne Kantenglättung nichts.
 *
 * Datei (little endian): u32 Strähnen, u32 Punkte, f32×3 Ursprung, f32 Kantenlänge; je Strähne u8 Punktzahl, u8 Halbmesser in µm,
 * u8×3 Helligkeit (Wurzel), u8 Helligkeit am Ende in Prozent des Anfangs (0 = gleich); danach je Punkt u16×3 Ort; danach je Ecke des Haarnetzes u8 verbleibende Deckung der Karte; bei gewelltem Haar (D1235) danach je Ecke i8×3 Versatz in Zwanzigstelmillimetern, und mit eigener Farbkarte (D1236) je Ecke u8×3 Farbfaktor in Prozent, der Versatz dann in Zehntelmillimetern (D1237). Die Reihenfolge ist gemischt, ein Anfangsstück ist eine Stichprobe.
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_GLSL, mitWindfeld } from '../world/windfeld.js';
import * as THREE from 'three';
import { MITTE } from './haarmitte.js';

/** Strähnendatei je feiner Figur, Schlüssel wie im Dateinamen. `hals` = so viele Meter liegt ihr Kopf tiefer (`KURZHALS` in `tools/heldfein.mjs`), `tief` = so viele weiter hinten (`MANNKOPF`). */
export interface Straehnendatei { datei: string; hals: number; tief?: number }
export const STRAEHNEN_DATEI: Readonly<Record<string, Straehnendatei>> = { 'w-waldlaeufer': { datei: '/figuren/held/w-waldlaeufer-straehnen.bin', hals: 0 }, 'gangkleid/w-waldlaeufer': { datei: '/figuren/held/gangkleid/w-waldlaeufer-straehnen.bin', hals: 0 }, 'm-waldlaeufer': { datei: '/figuren/held/m-waldlaeufer-straehnen.bin', hals: -.0502, tief: .0065 }, 'w-magd': { datei: '/figuren/held/w-magd-straehnen.bin', hals: .022 }, 'w-schmiedin': { datei: '/figuren/held/w-schmiedin-straehnen.bin', hals: .02 } };
export const straehnenGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('straehnen') !== '0';
/** Ohne Browser (Tests) gibt es keine Adresse, von der die Datei käme. */
export const STRAEHNEN_AN = typeof location !== 'undefined' && straehnenGewaehlt(location.search);

/** D1345: Ab `ab` Metern dürfen die Bänder um `toleranz` Meter von der Strähne abweichen, rund ein drittel Bildpunkt bei 1080 Zeilen. Nah bleibt jeder Punkt. */
export const STRANGSTUFEN = [{ ab: 0, toleranz: 0 }, { ab: 1.25, toleranz: .0004 }, { ab: 3.2, toleranz: .001 }] as const;
export interface Strangstufe { ab: number; start: number; zahl: number }
/** Punkte zwischen `a` und `e`, ohne die der Streckenzug um mehr als `toleranz` abwiche (Douglas-Peucker). */
function wesentlich(P: Float32Array, a: number, e: number, toleranz: number): number[] {
  if (!toleranz) return Array.from({ length: e - a + 1 }, (_, i) => a + i);
  const A = 3 * a, dx = P[3 * e]! - P[A]!, dy = P[3 * e + 1]! - P[A + 1]!, dz = P[3 * e + 2]! - P[A + 2]!, l = dx * dx + dy * dy + dz * dz || 1e-12; let weit = toleranz, m = -1;
  for (let i = a + 1; i < e; i++) { const x = P[3 * i]! - P[A]!, y = P[3 * i + 1]! - P[A + 1]!, z = P[3 * i + 2]! - P[A + 2]!, t = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / l)), d = Math.hypot(x - t * dx, y - t * dy, z - t * dz); if (d > weit) { weit = d; m = i; } }
  return m < 0 ? [a, e] : [...wesentlich(P, a, m, toleranz).slice(0, -1), ...wesentlich(P, m, e, toleranz)];
}

/** Bandgeometrie im Binderaum des Modells: zwei Ecken je Punkt, `_strich.w` nennt die Seite. */
export function baueStraehnen(roh: ArrayBuffer, hals = 0, tief = 0): THREE.BufferGeometry {
  const v = new DataView(roh), zahl = v.getUint32(0, true), punkte = v.getUint32(4, true), ur = [8, 12, 16].map(o => v.getFloat32(o, true)) as [number, number, number], mass = v.getFloat32(20, true) / 65535;
  const kopf = new Uint8Array(roh, 24, zahl * 6), ort = 24 + zahl * 6;
  if (roh.byteLength < ort + punkte * 6) throw new Error('Strähnendatei: Länge passt nicht');
  const pos = new Float32Array(punkte * 6), nor = new Int8Array(punkte * 8), strich = new Int8Array(punkte * 8), farbe = new Uint8Array(punkte * 8);
  const frei = PHYSIK_AKTIV ? new Uint8Array(punkte * 2) : null;
  const P = new Float32Array(punkte * 3); for (let i = 0; i < punkte * 3; i++) P[i] = ur[i % 3]! + v.getUint16(ort + 2 * i, true) * mass;
  let k = 0;
  for (let s = 0; s < zahl; s++) {
    const n = kopf[6 * s]!, r = kopf[6 * s + 1]!, ende = (kopf[6 * s + 5]! || 100) / 100;
    for (let j = 0; j < n; j++, k++) {
      const a = 3 * (j ? k - 1 : k), b = 3 * (j < n - 1 ? k + 1 : k), o = 3 * k;
      const tx = P[b]! - P[a]!, ty = P[b + 1]! - P[a + 1]!, tz = P[b + 2]! - P[a + 2]!, tl = 127 / (Math.hypot(tx, ty, tz) || 1);
      // Dieselbe Wölbung wie bei den Karten: Unter dem Kopf zeigte sie zum Boden, das Nackenhaar stand schwarz in der Sonne.
      let nx = P[o]! - MITTE[0], ny = P[o + 1]! - MITTE[1] + hals, nz = P[o + 2]! - MITTE[2] - tief; ny = Math.max(-.12 * Math.hypot(nx, ny, nz), ny); const nl = 127 / (Math.hypot(nx, ny, nz) || 1);
      const u = j / (n - 1), spitz = Math.min(1, 6 * u + .35) * Math.min(1, 3.2 * (1 - u) + .12), hell = Math.sqrt(1 + (ende - 1) * u);
      for (let q = 0; q < 2; q++) {
        const e = 2 * k + q, f = 4 * e;
        pos[3 * e] = P[o]!; pos[3 * e + 1] = P[o + 1]!; pos[3 * e + 2] = P[o + 2]!;
        if (frei) frei[e] = Math.round(255 * u * u);
        nor[f] = nx * nl; nor[f + 1] = ny * nl; nor[f + 2] = nz * nl;
        strich[f] = tx * tl; strich[f + 1] = ty * tl; strich[f + 2] = tz * tl; strich[f + 3] = q ? 127 : -127;
        for (let c = 0; c < 3; c++) farbe[f + c] = Math.min(255, kopf[6 * s + 2 + c]! * hell); farbe[f + 3] = r * spitz;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  if (frei) g.setAttribute('_frei', new THREE.BufferAttribute(frei, 1, true));
  g.setAttribute('_strich', new THREE.BufferAttribute(strich, 4, true)); g.setAttribute('_haar', new THREE.BufferAttribute(farbe, 4, true));
  // D1345: dieselben Strähnen mehrfach im Index, je Stufe mit weniger Punkten, der Reihe nach hintereinander.
  const index: number[] = [], stufen: Strangstufe[] = [];
  for (const { ab, toleranz } of STRANGSTUFEN) {
    const start = index.length; let k = 0;
    for (let s = 0; s < zahl; s++) { const n = kopf[6 * s]!, l = wesentlich(P, k, k + n - 1, toleranz); for (let j = 1; j < l.length; j++) { const u = 2 * l[j - 1]!, o = 2 * l[j]!; index.push(u, u + 1, o, o, u + 1, o + 1); } k += n; }
    stufen.push({ ab, start, zahl: index.length - start });
  }
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1)); g.userData.stufen = stufen; g.computeBoundingSphere(); g.userData.deckung = new Uint8Array(roh, ort + punkte * 6);
  return g;
}

/** Anteil der Strähnen, den das Spiel aus `abstand` Metern zeichnet. Die übrigen werden im selben Mass breiter, die Deckung bleibt gleich. */
export const straehnenAnteil = (abstand: number): number => Math.min(1, Math.max(.12, 1.25 / Math.max(.01, abstand)));
/** Ausschnitt des Index für `abstand` und wie viel breiter die Bänder darin werden. */
export function strangausschnitt(stufen: readonly Strangstufe[], abstand: number): { start: number; zahl: number; breite: number } {
  let s = stufen[0]!; for (const q of stufen) if (abstand >= q.ab) s = q;
  const anteil = straehnenAnteil(abstand); return { start: s.start, zahl: Math.floor(s.zahl * anteil / 6) * 6, breite: 1 / anteil };
}

/** Werkstoff der Bänder. `gelenkig`: Das Netz trägt eigene Knochen und Gesichtsformen (Wimpern, D1237), die Haarrichtung dreht mit. */
export function strichMaterial(glanz: string, gelenkig = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: .74, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.name = 'Haarstraehnen'; m.userData.werte = { uHoehe: { value: 1080 }, uBreite: { value: 1 } };
  m.customProgramCacheKey = () => gelenkig ? 'brachland-wimpern-v1' : 'brachland-haar-straehnen-v1';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.werte);
    const weht = PHYSIK_AKTIV && !gelenkig; // Wimpern bleiben am Lid.
    if (weht) {
      mitWindfeld(sh);
      sh.vertexShader = 'attribute float _frei;\n' + sh.vertexShader;
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 _strich; attribute vec4 _haar; uniform float uHoehe, uBreite;
        varying vec3 vHaarStrich, vHaarTon; varying vec2 vHaarQuer;`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
        ${weht ? `vec2 auslenkung = ${WIND_GLSL} * (windlast((modelMatrix * vec4(transformed, 1.)).xz) * _frei * ${PHYSIK.wind.haarspitze.toFixed(7)});
        mvPosition.xyz += mat3(viewMatrix) * vec3(auslenkung.x, 0., auslenkung.y);` : ''}
        vec3 strichSicht = normalize((modelViewMatrix * ${gelenkig ? 'skinMatrix * ' : ''}vec4(_strich.xyz, 0.)).xyz);
        {
          float punkt = -mvPosition.z * 2. / (projectionMatrix[1][1] * uHoehe), halb = _haar.a * 255e-6 * uBreite;
          vec3 quer = cross(strichSicht, normalize(mvPosition.xyz)); quer /= max(length(quer), .02);
          float rand = max(halb, .5 * punkt) + .5 * punkt;
          mvPosition.xyz += quer * _strich.w * rand;
          vHaarQuer = vec2(_strich.w * rand, halb) / punkt;
        }
        vHaarStrich = strichSicht; vHaarTon = _haar.rgb * _haar.rgb;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHaarTon; varying vec2 vHaarQuer;')
      .replace('#include <map_fragment>', `
        vec4 sampledDiffuseColor = vec4(vHaarTon, 1.);
        diffuseColor.rgb *= vHaarTon;
        // Anteil des Bildpunkts, den die Strähne bedeckt.
        { float d = abs(vHaarQuer.x); diffuseColor.a ${gelenkig ? '*' : ''}= clamp(min(d + .5, vHaarQuer.y) - max(d - .5, -vHaarQuer.y), 0., 1.); if (diffuseColor.a < .004) discard; }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;') // Die Wölbung des Kopfs trägt das Licht, gleich welche Bandseite zur Kamera zeigt.
      .replace('#include <lights_physical_pars_fragment>', () => glanz)
      .replace('#include <lights_physical_fragment>', () => `
        haarGruen = 1. - .16 * clamp(1. - diffuse.b / max(diffuse.r, .001), 0., 1.);
        #include <lights_physical_fragment>
        material.specularColor *= .3; material.specularColorBlended *= .3; material.specularF90 *= .3;
        haarStrich = normalize(vHaarStrich); haarVersatz = .3 * (sampledDiffuseColor.g - .3); haarHell = smoothstep(.04, .5, sampledDiffuseColor.g);`);
  };
  return m;
}

/** Nimmt den Karten die Deckung, wo Strähnen sie ersetzen, und lässt ganz verdeckte Dreiecke weg. Das Netz bekommt eine eigene Hülle, die Datei bleibt unberührt. */
export function duenneKarten(alt: THREE.BufferGeometry, deckung: Uint8Array): THREE.BufferGeometry | null {
  const farbe = alt.getAttribute('color'), index = alt.index; if (!farbe || farbe.itemSize !== 4 || !index) return null;
  const zahl = farbe.count, getoent = deckung.length === 7 * zahl, wellig = getoent || deckung.length === 4 * zahl; if (!wellig && deckung.length !== zahl) return null;
  const neu = new Float32Array(farbe.count * 4), bleibt: number[] = [];
  for (let i = 0; i < farbe.count; i++) { neu[4 * i] = farbe.getX(i); neu[4 * i + 1] = farbe.getY(i); neu[4 * i + 2] = farbe.getZ(i); neu[4 * i + 3] = farbe.getW(i) * deckung[i]! / 255; }
  if (getoent) for (let i = 0; i < zahl; i++) for (let c = 0; c < 3; c++) neu[4 * i + c]! *= deckung[4 * zahl + 3 * i + c]! / 100;
  for (let i = 0; i < index.count; i += 3) { const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2); if (deckung[a]! + deckung[b]! + deckung[c]!) bleibt.push(a, b, c); }
  const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(alt.attributes)) g.setAttribute(n, a);
  if (wellig) { // Die Karten machen den Schwung der Strähnen mit, sonst liegt glattes Haar unter gewelltem.
    const ort = alt.getAttribute('position'), v = new Int8Array(deckung.buffer, deckung.byteOffset + zahl, 3 * zahl), p = new Float32Array(3 * zahl), teiler = getoent ? 10000 : 20000;
    for (let i = 0; i < zahl; i++) { for (let c = 0; c < 3; c++) p[3 * i + c] = ort.getComponent(i, c) + v[3 * i + c]! / teiler; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  }
  g.setAttribute('color', new THREE.BufferAttribute(neu, 4)); g.setIndex(bleibt); g.boundingSphere = alt.boundingSphere; g.boundingBox = alt.boundingBox;
  for (const q of alt.groups) g.addGroup(0, bleibt.length, q.materialIndex);
  return g;
}

const geladen = new Map<string, Promise<THREE.BufferGeometry>>(), laeuft = new Set<Promise<void>>();
/** Fertig, wenn alle bisher bestellten Strähnen hängen: Dann übersetzt die Karte ihr Programm zusammen mit der Figur statt beim ersten Zeigen. */
export const straehnenBereit = async (): Promise<void> => { await Promise.all(laeuft); };

/**
 * Hängt die Strähnen als Kind an das Haarnetz: Sie erscheinen und verschwinden mit ihm. Das Haar der Karten hängt ganz am Kopfknochen,
 * deshalb folgen sie ihm starr. Passt die Datei nicht zum Netz (leichtes Fernmodell), geschieht nichts.
 */
export function legeStraehnen(haar: THREE.SkinnedMesh, farbe: THREE.Color, glanz: string, { datei, hals, tief }: Straehnendatei): void {
  const da = haar.children.find(k => k.name === 'Straehnen') as THREE.Mesh | undefined, zettel = haar.userData as { straehnenfarbe?: THREE.Color };
  if (da) { (da.material as THREE.MeshStandardMaterial).color.copy(farbe); return; }
  if (zettel.straehnenfarbe) { zettel.straehnenfarbe.copy(farbe); return; } // lädt schon
  zettel.straehnenfarbe = farbe.clone();
  if (!geladen.has(datei)) geladen.set(datei, fetch(datei).then(a => { if (!a.ok) throw new Error(`Strähnen: ${a.status}`); return a.arrayBuffer(); }).then(a => baueStraehnen(a, hals, tief)));
  const auftrag = geladen.get(datei)!.then(g => {
    const karten = duenneKarten(haar.geometry, g.userData.deckung as Uint8Array), nr = haar.skeleton.bones.findIndex(b => b.name === 'Head'); if (!karten || nr < 0) return;
    haar.geometry = karten;
    // Eigene Hülle um die geteilten Puffer: `drawRange` gilt je Figur.
    const eigen = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) eigen.setAttribute(n, a); eigen.setIndex(g.index); eigen.boundingSphere = g.boundingSphere;
    const n = new THREE.Mesh(eigen, strichMaterial(glanz)), werte = (n.material as THREE.Material).userData.werte as { uHoehe: { value: number }; uBreite: { value: number } }, stufen = g.userData.stufen as Strangstufe[], ort = new THREE.Vector3(), groesse = new THREE.Vector2();
    n.name = 'Straehnen'; n.receiveShadow = true; n.castShadow = false; n.renderOrder = 1; n.matrixAutoUpdate = false;
    (n.material as THREE.MeshStandardMaterial).color.copy(zettel.straehnenfarbe!);
    const folge = () => { n.matrixWorld.copy(haar.skeleton.bones[nr]!.matrixWorld).multiply(haar.skeleton.boneInverses[nr]!).multiply(haar.bindMatrix); };
    n.updateMatrixWorld = folge; // für die Sichtprüfung; der Knochen kann in diesem Bild noch alt sein
    n.onBeforeRender = (r, _s, kamera) => {
      folge();
      const flaeche = r.getRenderTarget(), teil = strangausschnitt(stufen, ort.setFromMatrixPosition(haar.skeleton.bones[nr]!.matrixWorld).distanceTo(kamera.position));
      werte.uHoehe.value = flaeche ? flaeche.height : r.getDrawingBufferSize(groesse).y; werte.uBreite.value = teil.breite;
      eigen.setDrawRange(teil.start, teil.zahl);
    };
    haar.add(n);
  }).catch(f => console.warn(f));
  laeuft.add(auftrag); void auftrag.then(() => laeuft.delete(auftrag));
}
