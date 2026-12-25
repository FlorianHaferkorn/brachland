/**
 * D930: Ferne Leute ruhen (D735, `begrenzeFigur`). Wacht eine feine Figur auf, dürfen Kleidung und Haar nicht springen. Dieselbe Bildfolge wie in `Mensch`:
 * Füsse lösen, Bewegung, Füsse setzen, feine Fassung zeigen. Ein Zwilling ruht nie, der andere ruht eine Weile und wird dabei versetzt.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { bindeAnSkelett, legeGestaltAn, bewohnerWahl } from '../src/spieler/held.js';
import { loeseFuesse, neuerFussZustand, setzeFuesse } from '../src/spieler/fussik.js';
import { baueWirtSchuerze } from '../src/spieler/wirt-schuerze.js';
import { begrenzeFigur, MENSCH_WEITE } from '../src/world/figurgrenze.js';
import { NAH, zeigtNah } from '../src/scenes/nahfigur.js';

const ORDNER = process.env.FIGUREN ?? 'public/figuren/held', lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const lade = (p: string) => lader.parseAsync(Uint8Array.from(readFileSync(p)).buffer, '');
const { animations } = await lade('public/figuren/held/held-clips.glb');
// Geladen, gezeigt und gelöst wird weit innerhalb der Ruhegrenze: Beim Aufwachen ist nie eine feine Figur zu sehen.
assert(MENSCH_WEITE > 10 * NAH.laden && NAH.laden > NAH.loesen); assert(!zeigtNah(MENSCH_WEITE, true));

const hang = (x: number, z: number) => .06 * Math.sin(x * 1.3) + .05 * Math.cos(z), BILD = 1 / 60;
async function zwilling(datei: string, ort: string) {
  const fern = (await lade(`${ORDNER}/${datei}-fern.glb`)).scene, quelle = (await lade(`${ORDNER}/${datei}-fein.glb`)).scene, gruppe = new THREE.Group(); gruppe.add(fern);
  const fein = bindeAnSkelett(quelle, fern)!; assert(fein, datei + ': Knochen'); legeGestaltAn(fein, { ...bewohnerWahl(ort.slice(5), 0, undefined, ort)!, haar: 'Long' });
  begrenzeFigur(fein, new THREE.Vector3(0, 1, 0), 2.4); gruppe.add(fein); // wie in `nahfigur.ts`
  assert.equal(baueWirtSchuerze(fern), undefined, datei + ': Die Schürze der alten Gestalt gehört nicht an das neue Modell');
  const grenze = begrenzeFigur(fern, new THREE.Vector3(0, 1, 0), 2.4), k = (n: string) => fern.getObjectByName(n) as THREE.Bone, fuss = neuerFussZustand();
  const beine = { becken: k('pelvis'), ol: k('thigh_l'), ul: k('calf_l'), fl: k('foot_l'), or: k('thigh_r'), ur: k('calf_r'), fr: k('foot_r') }, mixer = new THREE.AnimationMixer(fern), clip = animations.find(c => c.name === 'Walk')!; mixer.clipAction(clip).play();
  const netze: THREE.SkinnedMesh[] = []; fein.traverse(o => { if (o instanceof THREE.SkinnedMesh && o.visible) netze.push(o); });
  const p = new THREE.Vector3();
  return {
    netze, gruppe, fuss,
    schritt(ruht: boolean) { grenze.ruhe(ruht); gruppe.visible = !ruht; if (ruht) return; loeseFuesse(beine as never, fuss); mixer.update(BILD); gruppe.updateMatrixWorld(true); setzeFuesse(beine as never, fern, (x, z) => hang(x - gruppe.position.x, z - gruppe.position.z) + gruppe.position.y, fuss, BILD, true); },
    /** Lage jeder elften Ecke im Raum der Figur. */
    lage(o: THREE.SkinnedMesh) { gruppe.updateMatrixWorld(true); const aus: number[] = []; for (let i = 0; i < o.geometry.attributes.position!.count; i += 11) { o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld); gruppe.worldToLocal(p); aus.push(p.x, p.y, p.z); } return aus; },
  };
}
const weiteste = (a: number[], b: number[]) => { let m = 0; for (let i = 0; i < a.length; i += 3) m = Math.max(m, Math.hypot(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, a[i + 2]! - b[i + 2]!)); return m; };

const ALLE = [['w-magd', 'dorf-magd'], ['m-bursche', 'dorf-bursche'], ['m-wirt', 'dorf-wirt'], ['w-alte', 'dorf-alte']] as const;
for (const [datei, ort] of ALLE.filter(([d]) => existsSync(`${ORDNER}/${d}-fein.glb`))) {
  const wach = await zwilling(datei, ort), ruhend = await zwilling(datei, ort); assert.deepEqual(wach.netze.map(o => o.name).sort(), ['Haar_Long', 'Kopf', 'Magd_Kleid_Feet', 'Wimpern']);
  for (let i = 0; i < 70; i++) { wach.schritt(false); ruhend.schritt(false); }
  const vorher = ruhend.netze.map(o => ruhend.lage(o));
  for (let i = 0; i < 90; i++) { ruhend.gruppe.position.set(.3 * i, .01 * i, -.2 * i); ruhend.schritt(true); } // Der Tagesablauf versetzt sie weiter, während sie ruht.
  let normal = 0, sprung = 0, abweichung = 0; let vor = vorher;
  for (let i = 0; i < 45; i++) {
    wach.schritt(false); ruhend.schritt(false); const jetzt = ruhend.netze.map(o => ruhend.lage(o));
    jetzt.forEach((l, n) => { const weg = weiteste(l, vor[n]!); if (i) normal = Math.max(normal, weg); else sprung = Math.max(sprung, weg); abweichung = Math.max(abweichung, weiteste(l, wach.lage(wach.netze[n]!))); }); vor = jetzt;
  }
  assert(sprung <= normal * 1.05, `${datei}: springt beim Aufwachen ${(1000 * sprung).toFixed(1)} mm, ein Schritt bewegt sie ${(1000 * normal).toFixed(1)} mm je Bild`);
  assert(abweichung < 1e-4, `${datei}: weicht nach dem Aufwachen ${(1000 * abweichung).toFixed(2)} mm vom Zwilling ab, der nie ruhte`);
  // Ganz im Bild oder ganz draussen: Die Kugel um die feine Figur fasst jede Ecke.
  for (const o of ruhend.netze) { const kugel = (o as THREE.SkinnedMesh).boundingSphere!.clone().applyMatrix4(o.matrixWorld), p = new THREE.Vector3(); assert(o.frustumCulled); for (let i = 0; i < o.geometry.attributes.position!.count; i += 11) assert(kugel.containsPoint(o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld)), `${datei} ${o.name}: Ecke ausserhalb der Sichtkugel`); }
  console.log(`✓ ${datei}: erstes Bild nach dem Aufwachen ${(1000 * sprung).toFixed(1)} mm, sonst bis ${(1000 * normal).toFixed(1)} mm je Bild, Abweichung zum Zwilling ${(1000 * abweichung).toFixed(3)} mm`);
}
