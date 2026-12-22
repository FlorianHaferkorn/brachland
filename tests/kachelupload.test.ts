import assert from 'node:assert/strict';
import { BufferAttribute, BufferGeometry } from 'three';
import type { Mesh, Scene, WebGLRenderer } from 'three';
import { baueKachelupload } from '../src/world/kachelupload.js';

/** Nachgebildeter Grafikkontext: merkt sich Pufferinhalte und die Größe jeder Datenübergabe. */
const ziele: Record<number, { daten: Uint8Array } | null> = {};
const uebergaben: number[] = [];
const kontext = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, COPY_WRITE_BUFFER: 3, ARRAY_BUFFER_BINDING: 11, ELEMENT_ARRAY_BUFFER_BINDING: 12,
  SYNC_GPU_COMMANDS_COMPLETE: 21, TIMEOUT_EXPIRED: 22, ALREADY_SIGNALED: 23,
  fenceSync: () => ({}), clientWaitSync: () => 23, deleteSync: () => undefined,
  getParameter: (n: number) => ziele[n - 10],
  bindBuffer: (z: number, p: { daten: Uint8Array } | null) => { ziele[z] = p; },
  bufferData(z: number, d: ArrayBufferView | number) {
    ziele[z]!.daten = typeof d === 'number' ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice();
    if (typeof d !== 'number') uebergaben.push(d.byteLength);
  },
  bufferSubData(z: number, ab: number, d: Uint8Array) { ziele[z]!.daten.set(d, ab); uebergaben.push(d.byteLength); },
};
const original = kontext.bufferData;
const puffer = new Map<BufferAttribute, { daten: Uint8Array }>();
const gl = {
  getContext: () => kontext, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  setRenderTarget: () => undefined,
  render(szene: Scene) {
    const g = (szene.children[0] as Mesh).geometry;
    assert.equal(g.drawRange.count, 0, 'der Vorlauf darf nichts zeichnen');
    for (const [a, ziel] of [...Object.values(g.attributes).map(x => [x, 1] as const), ...(g.index ? [[g.index, 2] as const] : [])]) {
      if (puffer.has(a as BufferAttribute)) continue;
      const p = { daten: new Uint8Array(0) };
      puffer.set(a as BufferAttribute, p);
      kontext.bindBuffer(ziel, p);
      kontext.bufferData(ziel, a.array as Float32Array);
    }
  },
} as unknown as WebGLRenderer;

const gross = (ecken: number) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: ecken * 3 }, (_, i) => i * 0.25), 3));
  g.setAttribute('uv', new BufferAttribute(Float32Array.from({ length: ecken * 2 }, (_, i) => -i), 2));
  g.setIndex(new BufferAttribute(Uint32Array.from({ length: ecken * 3 }, (_, i) => i % ecken), 1));
  return g;
};
const upload = baueKachelupload(gl);
const MB = 1024 * 1024;

// Alles kommt vollständig und unverändert an, kein Bild übergibt mehr als 2 MB.
const g = gross(300_000);
uebergaben.length = 0;
assert.equal(upload.ladeGrossenPuffer(g), true);
assert.equal(uebergaben.length, 0, 'im ersten Bild nur Speicher anlegen');
assert.equal(kontext.bufferData, original, 'der Kontext ist danach unverändert');
let bilder = 0;
for (let vorher = 0; !upload.bereit(); vorher = uebergaben.length) {
  assert.ok(uebergaben.slice(vorher).reduce((a, b) => a + b, 0) <= 2 * MB);
  assert.ok(++bilder < 50);
}
assert.ok(bilder >= 4);
for (const a of [g.attributes.position, g.attributes.uv, g.index!] as BufferAttribute[])
  assert.deepEqual(puffer.get(a)!.daten, new Uint8Array(a.array.buffer));
assert.equal(ziele[3], null, 'das Kopierziel bleibt frei');

// Ein verworfener Auftrag schreibt nicht mehr in freigegebene Puffer.
const weg = gross(300_000);
upload.ladeGrossenPuffer(weg);
assert.equal(upload.bereit(), false);
weg.dispose();
uebergaben.length = 0;
upload.bereit();
assert.equal(uebergaben.length, 0);
assert.equal(upload.bereit(), true);

// Kleine Kacheln gehen weiter den direkten Weg.
assert.equal(upload.ladeGrossenPuffer(gross(100)), false);
upload.dispose();
console.log('kachelupload: ok');
