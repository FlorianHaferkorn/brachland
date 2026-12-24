/** D1109: Das Buch über den Grafikspeicher (`tools/mess/speicherbuch.mjs`) rechnet an nachgebauten WebGL-Aufrufen richtig. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fuehreBuch } from '../tools/mess/speicherbuch.mjs';

function fenster() {
  class GL { getParameter() { return null; } }
  for (const n of ['activeTexture', 'bindTexture', 'texStorage2D', 'texStorage3D', 'texImage2D', 'texImage3D', 'texSubImage2D', 'generateMipmap', 'framebufferTexture2D', 'deleteTexture',
    'compressedTexImage2D', 'bindRenderbuffer', 'renderbufferStorageMultisample', 'deleteRenderbuffer', 'bindBuffer', 'bufferData', 'deleteBuffer']) GL.prototype[n] = () => undefined;
  class HTMLImageElement { constructor(src, b, h) { Object.assign(this, { src, naturalWidth: b, naturalHeight: h }); } }
  class ImageBitmap { constructor(b, h) { this.width = b; this.height = h; } close() { this.width = this.height = 0; } }
  const f = { WebGL2RenderingContext: GL, HTMLImageElement, ImageBitmap, Blob, WeakRef, crypto, performance, console, createImageBitmap: async () => new ImageBitmap(256, 256) };
  fuehreBuch(f);
  return { f, gl: new GL(), buch: f.__speicherbuch };
}
const T2D = 0x0DE1, T2A = 0x8C1A, RGBA8 = 0x8058, RGBA16F = 0x881A, D24 = 0x81A6, ASTC = 0x93B0;
/** Volle Mip-Kette, 4 Bytes je Bildpunkt. */
const kette = (b, h, je = 4) => { let s = 0; for (;;) { s += b * h * je; if (b === 1 && h === 1) return s; b = Math.max(1, b >> 1); h = Math.max(1, h >> 1); } };

test('Texturen mit Mipstufen, Lagen und Freigabe', () => {
  const { gl, buch } = fenster(), a = {}, b = {}, c = {};
  gl.activeTexture(3); gl.bindTexture(T2D, a); gl.texStorage2D(T2D, 11, RGBA8, 1024, 1024);
  assert.equal(buch.summe(), kette(1024, 1024));
  gl.activeTexture(4); gl.bindTexture(T2A, b); gl.texStorage3D(T2A, 1, RGBA8, 512, 512, 4);
  assert.equal(buch.summe(), kette(1024, 1024) + 4 * 2 ** 20);
  gl.activeTexture(3); gl.deleteTexture(a);
  assert.equal(buch.summe(), 4 * 2 ** 20);
  // Kette nachträglich gebaut, und gepackt zählt, was hochgeht.
  gl.bindTexture(T2D, c); gl.texImage2D(T2D, 0, RGBA8, 64, 64, 0, 0, 0, null); gl.generateMipmap(T2D);
  assert.equal(buch.liste().at(-1).byte, kette(64, 64)); assert.equal(buch.liste().at(-1).mips, 7);
  const d = {}; gl.bindTexture(T2D, d); gl.compressedTexImage2D(T2D, 0, ASTC, 64, 64, 0, new Uint8Array(4096));
  assert.equal(buch.liste().at(-1).byte, 4096); assert.equal(buch.unbekannt(), 0);
});

test('Renderziele, Abtastungen und Puffer', () => {
  const { gl, buch } = fenster(), ziel = {}, rb = {}, vb = {};
  gl.bindTexture(T2D, ziel); gl.texStorage2D(T2D, 1, RGBA16F, 100, 50); gl.framebufferTexture2D(0, 0, T2D, ziel, 0);
  assert.deepEqual([buch.liste()[0].art, buch.liste()[0].byte], ['Renderziel', 40_000]);
  gl.bindRenderbuffer(0, rb); gl.renderbufferStorageMultisample(0, 4, D24, 100, 50);
  assert.equal(buch.liste()[1].byte, 80_000);
  gl.bindBuffer(0x8892, vb); gl.bufferData(0x8892, new Float32Array(300), 0);
  assert.equal(buch.liste()[2].byte, 1200);
  gl.bufferData(0x8892, 16, 0); assert.equal(buch.liste()[2].byte, 16, 'neu angelegt ersetzt, zählt nicht dazu');
  gl.deleteBuffer(vb); gl.deleteRenderbuffer(rb); assert.equal(buch.summe(), 40_000);
});

test('Kopien im Arbeitsspeicher: geschlossene Bilder zählen nicht mehr', async () => {
  const { f, gl, buch } = fenster(), bild = new f.HTMLImageElement('/material/x.webp', 128, 128), bitmap = await f.createImageBitmap(new Blob(['abc']));
  gl.bindTexture(T2D, {}); gl.texStorage2D(T2D, 1, RGBA8, 128, 128); gl.texSubImage2D(T2D, 0, 0, 0, 0, 0, bild);
  gl.bindTexture(T2D, {}); gl.texStorage2D(T2D, 1, RGBA8, 256, 256); gl.texSubImage2D(T2D, 0, 0, 0, 0, 0, bitmap);
  assert.deepEqual(buch.kopien().map(k => [k.art, k.byte, k.was]), [['Bildelement', 65_536, '/material/x.webp'], ['Bitmap', 262_144, 'sha1:a9993e3647']]);
  bitmap.close(); assert.deepEqual(buch.kopien().map(k => k.art), ['Bildelement']);
});
