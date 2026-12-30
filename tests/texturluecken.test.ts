/** D1721. Ungebackene Texel übernehmen die Farbe ihrer Umgebung, gebackene bleiben unverändert. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { schliesse, texturluecken } from '../tools/texturluecken.js';

const bild = (kante: number, f: (x: number, y: number) => number[]) => {
  const b = new Uint8Array(kante * kante * 3);
  for (let y = 0; y < kante; y++) for (let x = 0; x < kante; x++) b.set(f(x, y), 3 * (y * kante + x));
  return b;
};

test('Lücken bekommen Farben zwischen ihren Nachbarn, Gebackenes bleibt', () => {
  const k = 33, b = bild(k, (x, y) => (x + y) % 5 ? [0, 0, 0] : [80 + x, 60, 40]), vorher = b.slice();
  const leer = new Uint8Array(k * k).map((_, i) => +!b[3 * i]);
  schliesse(b, k, k, leer);
  for (let i = 0; i < leer.length; i++) {
    if (leer[i]) { assert.ok(b[3 * i] >= 80 && b[3 * i] <= 112); assert.equal(b[3 * i + 1], 60); assert.equal(b[3 * i + 2], 40); }
    else assert.deepEqual([...b.subarray(3 * i, 3 * i + 3)], [...vorher.subarray(3 * i, 3 * i + 3)]);
  }
});

test('Rauheit und Normale folgen den Lücken der Farbe, volle Bilder bleiben unberührt', async () => {
  const k = 16, png = (b: Uint8Array) => sharp(b, { raw: { width: k, height: k, channels: 3 } }).png().toBuffer();
  const d = new Document(), tex = async (n: string, f: (x: number, y: number) => number[]) => d.createTexture(n).setImage(await png(bild(k, f))).setMimeType('image/png');
  const luecke = (x: number, w: number[], l: number[]) => (x < 8 ? w : l);
  const farbe = await tex('f', x => luecke(x, [90, 70, 50], [0, 0, 0])), rau = await tex('r', x => luecke(x, [0, 200, 0], [0, 0, 0]));
  const normal = await tex('n', x => luecke(x, [140, 120, 250], [0, 0, 0])), voll = await tex('v', () => [10, 10, 10]);
  d.createMaterial('a').setBaseColorTexture(farbe).setMetallicRoughnessTexture(rau).setNormalTexture(normal);
  d.createMaterial('b').setBaseColorTexture(voll);
  const vollVorher = voll.getImage();
  await d.transform(texturluecken());
  const lies = async (t: typeof farbe) => (await sharp(t.getImage()!).raw().toBuffer()).subarray(3 * 15, 3 * 16);
  assert.deepEqual([...await lies(farbe)], [90, 70, 50]);
  assert.deepEqual([...await lies(rau)], [0, 200, 0]);
  assert.deepEqual([...await lies(normal)], [128, 128, 255]);
  assert.equal(voll.getImage(), vollVorher);
});
