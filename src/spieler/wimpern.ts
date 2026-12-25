/**
 * D1237: Wimpern der feinen Köpfe (nur `?heldfein=1`). Im Kopfnetz sind es je Auge 71 kurze, deckende Bänder: Am abgewandten Auge standen sie als schwarze
 * Klümpchen vor dem Grund, auf dem Augenweiss als Punkte. Hier wachsen an denselben Lidpunkten feine, gebogene Haare, gezeichnet wie die Kopfsträhnen:
 * mindestens einen Bildpunkt breit und entsprechend weniger deckend. Die Wurzeln übernehmen Knochen und Gesichtsformen des Lids, beim Lidschlag senken sich die Spitzen mit.
 */
import * as THREE from 'three';
import { strichMaterial } from './straehnen.js';

/** Ecken je Band in der Datei (`STRAEHNEN` in `tools/heldfein.mjs`): drei Ringe zu zwei Ecken, der erste sitzt am Lid. */
const JE_BAND = 6, PUNKTE = 5;
/** Meter: Länge am inneren Winkel, in der Mitte und aussen; Halbmesser an der Wurzel in µm (Mensch: 8–12 mm lang, rund 0,07 mm dick). */
const LAENGE = [.0045, .008, .0085] as const, DICKE = 42;
/** Ab `VOLL` Metern laufen die Wimpern aus, ab `WEG` werden sie nicht mehr gezeichnet (D1238): Dort ist das Auge wenige Bildpunkte breit, den Lidstrich trägt das Hautbild. */
const VOLL = 3, WEG = 5;

const gebaut = new WeakMap<THREE.BufferGeometry, { kopf: THREE.BufferGeometry; wimpern: THREE.BufferGeometry }>();

/** Teilt das Kopfnetz: Haut und Augen ohne die alten Bänder, dazu die neuen Wimpern. `null`, wenn das Netz keine Lider oder keine Bänder in der erwarteten Form trägt. */
export function teileWimpern(alt: THREE.BufferGeometry, formen: Readonly<Record<string, number>> = {}, saat = 1237): { kopf: THREE.BufferGeometry; wimpern: THREE.BufferGeometry } | null {
  const ort = alt.getAttribute('position'), farbe = alt.getAttribute('color'), knochen = alt.getAttribute('skinIndex'), last = alt.getAttribute('skinWeight'), index = alt.index, morphe = alt.morphAttributes.position ?? [], schluss = formen.Lidschluss;
  if (!farbe || farbe.itemSize !== 4 || !index || !knochen || !last || schluss === undefined || !morphe[schluss] || !alt.morphTargetsRelative) return null;
  const baender: number[] = []; for (let i = 0; i < farbe.count; i++) if (farbe.getW(i) < .25) baender.push(i);
  if (!baender.length || baender.length % JE_BAND || baender.at(-1)! - baender[0]! !== baender.length - 1) return null;
  const zufall = () => { saat = (Math.imul(saat, 1664525) + 1013904223) >>> 0; return saat / 4294967296; }, hoehe = ort.getY(baender[0]!);
  const pos: number[] = [], nor: number[] = [], strich: number[] = [], haar: number[] = [], kn: number[] = [], gew: number[] = [], neu: number[][] = morphe.map(() => []), folge: number[] = [];
  for (const seite of [-1, 1]) {
    const wurzeln = baender.filter((i, k) => k % JE_BAND === 0 && ort.getX(i) * seite > 0).sort((a, b) => (ort.getX(a) - ort.getX(b)) * seite); if (wurzeln.length < 8) return null;
    // Mitte des Augapfels: Die Augenflächen (Eckfarbe 0,5) liegen vorn, der Mittelpunkt rund 9 mm dahinter.
    let mx = 0, mz = 0, n = 0; for (let i = 0; i < farbe.count; i++) if (farbe.getW(i) > .25 && farbe.getW(i) < .75 && ort.getX(i) * seite > 0 && Math.abs(ort.getY(i) - hoehe) < .02) { mx += ort.getX(i); mz += ort.getZ(i); n++; } if (!n) return null; mx /= n; mz = mz / n + .009;
    const zahl = 2 * wurzeln.length;
    for (let w = 0; w < zahl; w++) {
      const x = Math.min(wurzeln.length - 1.001, Math.max(0, (w + .8 * (zufall() - .5)) / (zahl - 1) * (wurzeln.length - 1))), a = wurzeln[Math.floor(x)]!, b = wurzeln[Math.floor(x) + 1]!, t = x - Math.floor(x), u0 = w / (zahl - 1);
      const misch = (q: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, c: number) => q.getComponent(a, c) * (1 - t) + q.getComponent(b, c) * t, o = [0, 1, 2].map(c => misch(ort, c));
      const lang = (u0 < .5 ? LAENGE[0] + (LAENGE[1] - LAENGE[0]) * Math.sin(Math.PI * u0) : LAENGE[1] + (LAENGE[2] - LAENGE[1]) * (2 * u0 - 1)) * (.72 + .4 * zufall()), dreh = .22 * (zufall() - .5), senk = .3 + .16 * (zufall() - .5), bogen = .44 + .2 * (zufall() - .5);
      let rx = o[0]! - mx, rz = o[2]! - mz; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l; [rx, rz] = [rx * Math.cos(dreh) - rz * Math.sin(dreh), rx * Math.sin(dreh) + rz * Math.cos(dreh)];
      const punkt = (u: number) => [o[0]! + lang * rx * (u - .1 * u * u), o[1]! + lang * (bogen * u * u - senk * u), o[2]! + lang * rz * (u - .1 * u * u)], e0 = pos.length / 3;
      for (let j = 0; j < PUNKTE; j++) {
        const u = j / (PUNKTE - 1), p = punkt(u), v = [rx * (1 - .2 * u), 2 * bogen * u - senk, rz * (1 - .2 * u)], vl = Math.hypot(...v);
        for (const q of [-1, 1]) {
          pos.push(...p); nor.push(rx, 0, rz); strich.push(...v.map(k => 127 * k / vl), 127 * q); haar.push(255, 255, 255, DICKE * (1 - .8 * u * u));
          for (let c = 0; c < 4; c++) { kn.push(knochen.getComponent(t < .5 ? a : b, c)); gew.push(last.getComponent(t < .5 ? a : b, c)); }
          morphe.forEach((m, f) => { for (let c = 0; c < 3; c++) neu[f]!.push(misch(m, c) + (f === schluss && c === 1 ? -.5 * lang * u : 0)); });
        }
        if (j) { const e = e0 + 2 * j; folge.push(e - 2, e - 1, e, e, e - 1, e + 1); }
      }
    }
  }
  const wimpern = new THREE.BufferGeometry(); wimpern.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wimpern.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  wimpern.setAttribute('_strich', new THREE.BufferAttribute(Int8Array.from(strich), 4, true)); wimpern.setAttribute('_haar', new THREE.BufferAttribute(Uint8Array.from(haar), 4, true));
  wimpern.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(kn, 4)); wimpern.setAttribute('skinWeight', new THREE.Float32BufferAttribute(gew, 4));
  wimpern.morphAttributes.position = neu.map(m => new THREE.Float32BufferAttribute(m, 3)); wimpern.morphTargetsRelative = true; wimpern.setIndex(folge); wimpern.computeBoundingSphere();
  const kopf = new THREE.BufferGeometry(), bleibt: number[] = []; for (let i = 0; i < index.count; i += 3) if (farbe.getW(index.getX(i)) >= .25) bleibt.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  for (const [n, a] of Object.entries(alt.attributes)) kopf.setAttribute(n, a); Object.assign(kopf.morphAttributes, alt.morphAttributes); kopf.morphTargetsRelative = true; kopf.setIndex(bleibt); kopf.boundingSphere = alt.boundingSphere; kopf.boundingBox = alt.boundingBox;
  return { kopf, wimpern };
}

/** Hängt die Wimpern als Kind an das Kopfnetz. Sie teilen Skelett und Gesichtsformen mit ihm, der Lidschlag bewegt beide. */
export function legeWimpern(kopf: THREE.SkinnedMesh, haarfarbe: THREE.Color, glanz: string): void {
  const ton = (m: THREE.MeshStandardMaterial) => m.color.copy(haarfarbe).multiplyScalar(.35), da = kopf.getObjectByName('Wimpern') as THREE.Mesh | undefined; if (da) { ton(da.material as THREE.MeshStandardMaterial); return; }
  let teile = gebaut.get(kopf.geometry); if (!teile) { const neu = teileWimpern(kopf.geometry, kopf.morphTargetDictionary); if (!neu) return; gebaut.set(kopf.geometry, neu); teile = neu; }
  kopf.geometry = teile.kopf;
  const stoff = strichMaterial(glanz, true), n = new THREE.SkinnedMesh(teile.wimpern, stoff), werte = stoff.userData.werte as { uHoehe: { value: number }; uBreite: { value: number } }, ort = new THREE.Vector3(), groesse = new THREE.Vector2(); ton(stoff);
  n.name = 'Wimpern'; n.bind(kopf.skeleton, kopf.bindMatrix); n.bindMode = kopf.bindMode; n.morphTargetDictionary = kopf.morphTargetDictionary; n.morphTargetInfluences = kopf.morphTargetInfluences;
  n.castShadow = false; n.receiveShadow = true; n.frustumCulled = false; n.renderOrder = 1;
  const nr = kopf.skeleton.bones.findIndex(b => b.name === 'Head');
  const abstand = (kamera: THREE.Camera) => ort.setFromMatrixPosition(nr < 0 ? n.matrixWorld : kopf.skeleton.bones[nr]!.matrixWorld).distanceTo(blick.setFromMatrixPosition(kamera.matrixWorld)), blick = new THREE.Vector3();
  n.onBeforeRender = (r, _s, kamera) => {
    const flaeche = r.getRenderTarget(); werte.uHoehe.value = flaeche ? flaeche.height : r.getDrawingBufferSize(groesse).y; stoff.opacity = Math.min(1, Math.max(0, (WEG - abstand(kamera)) / (WEG - VOLL)));
  };
  // D1238: `onBeforeRender` läuft erst, wenn der Aufruf schon feststeht. Den Knoten `LOD` fragt der Renderer je Kamera vorher, so entfällt er ganz.
  const stufe = new THREE.LOD(); stufe.name = 'Wimpernstufe'; stufe.update = kamera => { n.visible = abstand(kamera) < WEG; }; stufe.add(n); kopf.add(stufe);
}
