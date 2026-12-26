/** D1238: Das geschlossene Oberlid trägt Hautton. Bei Wirt und Magd stand dort ein dunkler Fleck, gemalt aus Lidfalte und Wimpernschatten. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), ordner = process.argv[2] ?? 'public/figuren/held';
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
for (const name of ['w-magd', 'w-waldlaeufer', 'w-alte', 'm-bursche', 'm-wirt']) {
  const datei = readFileSync(`${ordner}/${name}-fein.glb`), gltf = await lader.parseAsync(Uint8Array.from(datei).buffer, ''), kopf = gltf.scene.getObjectByName('Kopf') as THREE.SkinnedMesh, g = kopf.geometry;
  const json = gltf.parser.json, bild = json.images.find((b: { name?: string }) => b.name === 'Kopf Farbe'), sicht = json.bufferViews[bild.bufferView], ab = 20 + datei.readUInt32LE(12) + 8 + (sicht.byteOffset ?? 0);
  const { data, info } = await sharp(datei.subarray(ab, ab + sicht.byteLength)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ort = g.getAttribute('position'), farbe = g.getAttribute('color'), uv = g.getAttribute('uv'), lid = g.morphAttributes.position![kopf.morphTargetDictionary!.Lidschluss!]!;
  const hell = (i: number) => { const o = 3 * (Math.min(info.height - 1, Math.floor(uv.getY(i) * info.height)) * info.width + Math.min(info.width - 1, Math.floor(uv.getX(i) * info.width))); return [.2126, .7152, .0722].reduce((s, w, k) => s + w * (data[o + k]! / 255) ** 2.2, 0); };
  for (const seite of [-1, 1]) {
    const oben: number[] = [], ringsum: number[] = [], weg = (i: number) => Math.hypot(lid.getX(i), lid.getY(i), lid.getZ(i)), mitte = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < ort.count; i++) if (farbe.getW(i) > .75 && ort.getX(i) * seite > 0 && lid.getY(i) < -.004) oben.push(i);
    assert(oben.length > 20, `${name}: Oberlid gefunden`); for (const i of oben) mitte.add(p.fromBufferAttribute(ort, i)); mitte.divideScalar(oben.length);
    for (let i = 0; i < ort.count; i++) if (farbe.getW(i) > .75 && weg(i) < .0003 && p.fromBufferAttribute(ort, i).distanceTo(mitte) < .034) ringsum.push(hell(i));
    ringsum.sort((a, b) => a - b); const lidton = oben.map(hell).sort((a, b) => a - b), v = lidton[lidton.length >> 1]! / ringsum[ringsum.length >> 1]!;
    if (process.argv[2]) console.log(name, seite, v.toFixed(2)); else assert(v > .6 && v < 1.15, `${name}: Lid ${v.toFixed(2)} der Haut ringsum`);
  }
}
console.log('Lidhaut: fünf Köpfe geprüft');
