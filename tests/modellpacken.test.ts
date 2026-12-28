/** D895: Jedes gepackte Modell liefert dem Lader des Spiels dieselben Zahlen wie das rohe. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import type { BufferAttribute, InterleavedBufferAttribute, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { packe, zerlege } from '../tools/modellpacken.js';

/** Bilder gehen unverändert durch und brauchen einen Browser; für den Lader fallen sie hier weg. */
function ohneBilder(glb: Uint8Array): ArrayBuffer {
  const { json, bin } = zerlege(glb), j = json as Record<string, unknown>;
  delete j.images; delete j.textures; delete j.samplers;
  j.materials = ((j.materials as unknown[]) ?? []).map(() => ({}));
  const n = new TextEncoder().encode(JSON.stringify(j)), a = (n.length + 3) & ~3, b = new Uint8Array(28 + a + bin.length).fill(0x20, 20, 20 + a), s = new DataView(b.buffer);
  [0x46546c67, 2, b.length, a, 0x4e4f534a].forEach((x, i) => s.setUint32(i * 4, x, true));
  b.set(n, 20); s.setUint32(20 + a, bin.length, true); s.setUint32(24 + a, 0x004e4942, true); b.set(bin, 28 + a);
  return b.buffer;
}
async function zahlen(glb: Uint8Array): Promise<[string, number[]][]> {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(ohneBilder(glb), '');
  const werte: [string, number[]][] = [];
  const lies = (name: string, a: BufferAttribute | InterleavedBufferAttribute) => {
    const w: number[] = [];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) w.push(a.getComponent(i, k));
    werte.push([name, w]);
  };
  g.scene.traverse(o => {
    const geo = (o as Mesh).geometry;
    if (!geo) return;
    if (geo.index) lies(o.name + ':index', geo.index);
    for (const [n, a] of Object.entries(geo.attributes)) lies(`${o.name}:${n}`, a);
    for (const [n, l] of Object.entries(geo.morphAttributes)) l!.forEach((a, i) => lies(`${o.name}:${n}${i}`, a));
  });
  for (const c of g.animations) for (const s of c.tracks) werte.push([`${c.name}:${s.name}`, [...s.times, ...s.values]]);
  // Der Lader hängt Attribute in der Reihenfolge ein, in der sie fertig werden. Verglichen wird nach Namen, Werte unverändert.
  return werte.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
}

test('Alle Modelle des Spiels: gepackt kleiner, für den Lader dieselben Zahlen', async () => {
  let gepackt = 0;
  for (const name of readdirSync('public', { recursive: true, encoding: 'utf8' }).filter(n => n.endsWith('.glb'))) {
    const roh = readFileSync('public/' + name), klein = await packe(roh);
    if (klein === roh) continue;
    gepackt++;
    assert((await zahlen(roh)).some(([, w]) => w.length), name + ' ist leer');
    assert(klein.length < roh.length, name);
    assert.deepEqual(await zahlen(klein), await zahlen(roh), name);
    assert.equal(await packe(klein), klein, 'zweimal packen ändert nichts');
  }
  assert(gepackt > 0);
});
