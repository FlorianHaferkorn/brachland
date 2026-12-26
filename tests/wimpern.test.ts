/** D1237: Wimpern der feinen Köpfe. Sie müssen am Lid sitzen, mit ihm wandern und die alten Bänder ganz ersetzen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { legeWimpern, teileWimpern } from '../src/spieler/wimpern.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
for (const name of ['w-magd', 'w-waldlaeufer', 'w-alte', 'm-bursche', 'm-wirt']) {
  const { scene } = await lader.parseAsync(Uint8Array.from(readFileSync(`public/figuren/held/${name}-fein.glb`)).buffer, ''), kopf = scene.getObjectByName('Kopf') as THREE.SkinnedMesh, alt = kopf.geometry, formen = kopf.morphTargetDictionary!;
  const teile = teileWimpern(alt, formen); assert(teile, `${name}: Wimpern gefunden`);
  const { wimpern, kopf: haut } = teile, p = wimpern.getAttribute('position'), dreiecke = wimpern.index!.count / 3, farbe = alt.getAttribute('color');
  assert(dreiecke > 1500 && dreiecke < 2500, `${name}: ${dreiecke} Dreiecke`);
  for (let i = 0; i < haut.index!.count; i++) assert(farbe.getW(haut.index!.getX(i)) > .25, `${name}: altes Band im Kopfnetz`);
  assert.equal(wimpern.morphAttributes.position!.length, alt.morphAttributes.position!.length);
  const schluss = wimpern.morphAttributes.position![formen.Lidschluss!]!; let links = 0, tief = 0;
  for (let i = 0; i < p.count; i += 10) { // je Haar fünf Punkte zu zwei Ecken
    const lang = Math.hypot(...[0, 1, 2].map(c => p.getComponent(i + 8, c) - p.getComponent(i, c))); assert(lang > .002 && lang < .011, `${name}: Wimper ${lang} m`);
    assert(p.getZ(i + 8) < p.getZ(i) + .0005, `${name}: Wimper zeigt vom Auge weg`); assert(schluss.getY(i + 8) < schluss.getY(i), 'die Spitze senkt sich beim Lidschlag stärker als die Wurzel');
    if (p.getX(i) < 0) links++; tief = Math.min(tief, schluss.getY(i));
  }
  assert(Math.abs(links * 2 - p.count / 10) <= 2, `${name}: beide Augen gleich dicht`); assert(tief < -.004, `${name}: Wurzeln wandern mit dem Lid`);
  assert.deepEqual([...teileWimpern(alt, formen)!.wimpern.getAttribute('position').array], [...p.array], 'fester Saatwert');
  assert.equal(teileWimpern(alt, {}), null, 'ohne Lidschluss bleibt das Netz unberührt');
  // D1238: jenseits von 5 m kein Zeichenaufruf. Der Renderer ruft `update` je Kamera vor dem Einsammeln der Netze.
  scene.updateMatrixWorld(true); legeWimpern(kopf, new THREE.Color('#332211'), 'float strichglanz() { return 0.; }'); legeWimpern(kopf, new THREE.Color('#443322'), '');
  const stufe = kopf.children.filter(k => k instanceof THREE.LOD) as THREE.LOD[]; assert.equal(stufe.length, 1, `${name}: Wimpern nur einmal angelegt`);
  const netz = kopf.getObjectByName('Wimpern')!, ort = new THREE.Vector3().setFromMatrixPosition(kopf.skeleton.bones.find(b => b.name === 'Head')!.matrixWorld), kamera = new THREE.PerspectiveCamera();
  for (const [meter, da] of [[1, true], [4.9, true], [5.1, false], [30, false], [2, true]] as const) { kamera.position.copy(ort).add(new THREE.Vector3(0, 0, -meter)); kamera.updateMatrixWorld(true); stufe[0]!.update(kamera); assert.equal(netz.visible, da, `${name}: ${meter} m`); }
}
console.log('Wimpern: fünf Köpfe geprüft');
