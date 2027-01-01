/** D1819: Ein Hautrezept für alle feinen Köpfe. Es rechnet in Metern ab der Augenmitte und gilt nur, solange Nase und Augen überall gleich liegen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { augenmitte, hautart, hautGewaehlt, HAUT_BILD_FARBE, HAUT_BILD_KOPF, HAUT_BILD_RELIEF, HAUT_LICHT } from '../src/spieler/hautrezept.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const KOEPFE = ['w-magd', 'w-waldlaeufer', 'w-alte', 'w-schmiedin', 'm-bursche', 'm-wirt', 'm-foerster', 'm-waldlaeufer'];

test('Nur ?haut=1 schaltet ein', () => { for (const [s, an] of [['', false], ['?haut=0', false], ['?haut=1', true]] as const) assert.equal(hautGewaehlt(s), an); });

test('Augenmitte und Nasenspitze liegen an allen feinen Köpfen am selben Ort', async () => {
  for (const name of KOEPFE) {
    const gltf = await lader.parseAsync(Uint8Array.from(readFileSync(`public/figuren/held/${name}-fein.glb`)).buffer, ''), kopf = gltf.scene.getObjectByName('Kopf') as THREE.SkinnedMesh;
    const m = augenmitte(kopf); assert(m, `${name}: keine Augen gefunden`);
    const p = kopf.geometry.getAttribute('position'), q = new THREE.Vector3(), nase = new THREE.Vector3(0, 0, 9);
    for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).sub(m as unknown as THREE.Vector3).multiplyScalar(m.w); if (Math.abs(q.x) < .01 && q.y < -.02 && q.y > -.055 && q.z < nase.z) nase.copy(q); }
    const ab = nase.distanceTo(new THREE.Vector3(0, -.039, -.039)); assert(ab < .009, `${name}: Nasenspitze ${nase.toArray().map(v => (1000 * v).toFixed(1))} mm, ${(1000 * ab).toFixed(1)} mm daneben`);
  }
});

test('Die Magd bleibt ruhig (D385), der Wirt ist am stärksten durchblutet', () => {
  assert(hautart('w-magd').blut <= .4 && hautart('w-magd').poren <= .4);
  for (const n of ['w-magd', 'w-alte', 'm-bursche', 'w-schmiedin', 'm-foerster', 'unbekannt']) assert(hautart(n).blut < hautart('m-wirt').blut, n);
});

test('GLSL-Bausteine sind geschlossen und teilen nicht durch null', () => {
  for (const t of [HAUT_BILD_KOPF, HAUT_BILD_FARBE, HAUT_BILD_RELIEF, HAUT_LICHT]) for (const [a, b] of ['()', '{}']) assert.equal(t.split(a).length, t.split(b).length);
  assert(!/pow\(vec3\([^)]*\), vec3\(blut\)\)/.test(HAUT_BILD_FARBE), 'negative Hochzahl hellt auf');
});

test('Hände liegen außerhalb des Kopfbereichs und werden von der Röte des Bildes entlastet', async () => {
  const gltf = await lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/m-wirt-schneider.glb')).buffer, ''), kopf = gltf.scene.getObjectByName('Kopf') as THREE.SkinnedMesh, m = augenmitte(kopf)!;
  const p = kopf.geometry.getAttribute('position'), j = kopf.geometry.getAttribute('skinIndex'), w = kopf.geometry.getAttribute('skinWeight'), q = new THREE.Vector3(); let haende = 0, koepfe = 0;
  for (let i = 0; i < p.count; i++) {
    const k = [0, 1, 2, 3].reduce((a, b) => w.getComponent(i, b) > w.getComponent(i, a) ? b : a), name = kopf.skeleton.bones[j.getComponent(i, k)]!.name; q.fromBufferAttribute(p, i).sub(m as unknown as THREE.Vector3).multiplyScalar(m.w);
    const hand = Math.abs(q.x) > .4 || -q.y > .45; if (/^(hand|index|middle|ring|pinky|thumb)_/.test(name)) { haende++; assert(hand, `${name} ${q.toArray().map(v => v.toFixed(2))}`); } else if (/^(Head|neck_01)$/.test(name)) { koepfe++; assert(Math.abs(q.x) < .3 && -q.y < .35, name); }
  }
  assert(haende > 1000 && koepfe > 5000); assert.match(HAUT_BILD_FARBE, /diffuseColor\.gb \*= mix\(1\., rot/);
});
