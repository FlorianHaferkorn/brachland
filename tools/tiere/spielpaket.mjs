/**
 * D761/D762: geprüfte Tierreferenz → Spieldatei. Reines Node, Gewichte und Clips bleiben unverändert, die Form ebenso (Ausnahme: `weniger`).
 *   node tools/tiere/spielpaket.mjs <fuchs|wels> [ausgabe.glb]
 * Netze einer Gruppe werden ein Zeichenaufruf; Farbfaktoren wandern dabei in die Eckfarbe. Karten als WebP,
 * Geometrie mit Meshopt. Tangenten entfallen, three.js leitet sie im Shader aus den UVs ab.
 */
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const AUFTRAG = {
  fuchs: {
    ein: 'assets/referenz/marionettenfuchs.glb', aus: 'public/creatures/spuerfuchs-endwirt.glb', breite: 1024,
    gruppen: [
      { name: 'Trockenes Geflecht und Grannen', rau: .93, netze: ['Geflochtenes totes Rippenmyzel', 'Aschiges Lid · trocken', 'Feuchtes Moos im Geflecht', 'Trockene Lastfasern im dunklen Myzel', 'Grannen'] },
      { name: 'Horn, Nase und Seide', rau: .43, netze: ['Dunkles Horn', 'Nasenspiegel · feinrau', 'Dunkelrostfarbene Steuerseide'] },
    ],
  },
  wels: {
    ein: 'assets/referenz/flussvater.glb', aus: 'public/creatures/flussvater-wehr.glb', breite: 1024,
    // Glatte Flächen ohne Karte: Augen und Flossenhaut. Damit bleibt das Modell unter dem Skelettdeckel von 65.000.
    weniger: { Augen: 1500, Flossen: 5700 },
    // Das Zielbild zeigt schwarzbraune Haut mit Olivstich, die Referenzkarte ist deutlich grüner.
    ton: { Wels_Haut_Pigment: { saturation: .5, brightness: .86, hue: -14 } },
    gruppen: [{ name: 'Filter, Falten und Barteln', rau: 1, netze: ['Filterlamellen und Kammer', 'Weichteile'] }],
  },
};
const [art, ausgabe] = process.argv.slice(2), a = AUFTRAG[art];
if (!a) throw Error('Aufruf: node tools/tiere/spielpaket.mjs <' + Object.keys(AUFTRAG).join('|') + '> [ausgabe.glb]');
const ziel = ausgabe ?? a.aus;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const d = await io.read(a.ein), wurzel = d.getRoot(), puffer = wurzel.listBuffers()[0];
const netze = () => wurzel.listNodes().filter(k => k.getMesh());
const zaehle = () => netze().reduce((s, k) => s + k.getMesh().listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0), 0);
const vorher = zaehle(), rufe = netze().length;

for (const [name, soll] of Object.entries(a.weniger ?? {})) {
  const p = netze().find(k => k.getName() === name).getMesh().listPrimitives()[0], q = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL');
  const ort = new Float32Array(q.getCount() * 3), nor = new Float32Array(ort.length), e = [];
  for (let i = 0; i < q.getCount(); i++) { q.getElement(i, e); ort.set(e, i * 3); n.getElement(i, e); nor.set(e, i * 3); }
  const [idx, fehler] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(p.getIndices().getArray()), ort, 3, nor, 3, [.3, .3, .3], null, soll * 3, .004, ['LockBorder']);
  p.setIndices(d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(q.getCount() < 65535 ? Uint16Array.from(idx) : idx));
  console.log(`${name}: ${idx.length / 3} Dreiecke, relativer Fehler ${fehler.toFixed(5)}`);
}
const gepackt = zaehle();

for (const g of a.gruppen) {
  const teile = g.netze.map(n => { const k = netze().find(x => x.getName() === n); assert(k, 'Netz fehlt: ' + n); return k; });
  const [erster] = teile, prim = teile.map(k => { assert.equal(k.getMesh().listPrimitives().length, 1); return k.getMesh().listPrimitives()[0]; });
  assert(teile.every(k => k.getSkin() === erster.getSkin() && k.getParentNode() === erster.getParentNode()), 'gleiche Bindung');
  const karte = prim[0].getMaterial().getBaseColorTexture();
  assert(prim.every(p => p.getMaterial().getBaseColorTexture() === karte), 'gleiche Karten');
  const felder = { POSITION: 3, NORMAL: 3, COLOR_0: 3, JOINTS_0: 4, WEIGHTS_0: 4, ...(karte ? { TEXCOORD_0: 2 } : {}) };
  const werte = Object.fromEntries(Object.keys(felder).map(k => [k, []])), idx = [], e = [];
  let ab = 0;
  for (const p of prim) {
    const n = p.getAttribute('POSITION').getCount(), f = p.getMaterial().getBaseColorFactor();
    for (const [sem, b] of Object.entries(felder)) {
      const q = p.getAttribute(sem);
      assert(q || sem === 'COLOR_0', sem);
      for (let i = 0; i < n; i++) {
        if (q) q.getElement(i, e); else e.splice(0, 4, 1, 1, 1, 1);
        for (let k = 0; k < b; k++) werte[sem].push(sem === 'COLOR_0' ? e[k] * f[k] : e[k]);
      }
    }
    for (const i of p.getIndices().getArray()) idx.push(i + ab);
    ab += n;
  }
  const m = prim[0].getMaterial().clone().setName(g.name).setRoughnessFactor(g.rau).setBaseColorFactor([1, 1, 1, 1]).setDoubleSided(prim.some(p => p.getMaterial().getDoubleSided()));
  const neu = d.createPrimitive().setMaterial(m), acc = (typ, feld) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
  neu.setIndices(acc('SCALAR', ab < 65535 ? Uint16Array.from(idx) : Uint32Array.from(idx)));
  for (const [sem, b] of Object.entries(felder)) neu.setAttribute(sem, sem === 'COLOR_0'
    ? acc('VEC3', Uint16Array.from(werte[sem], v => Math.round(65535 * Math.min(1, v)))).setNormalized(true)
    : acc('VEC' + b, sem === 'JOINTS_0' ? Uint8Array.from(werte[sem]) : Float32Array.from(werte[sem])));
  erster.getParentNode().addChild(d.createNode(g.name).setMesh(d.createMesh(g.name).addPrimitive(neu)).setSkin(erster.getSkin()));
  for (const k of teile) { k.getMesh().dispose(); k.dispose(); }
}
for (const k of netze()) for (const p of k.getMesh().listPrimitives()) p.setAttribute('TANGENT', null);

d.createExtension(EXTTextureWebP).setRequired(true);
await Promise.all(wurzel.listTextures().map(async t => {
  const normal = /normal/i.test(t.getName());
  const bild = sharp(Buffer.from(t.getImage())).removeAlpha(), ton = a.ton?.[t.getName()];
  t.setImage(new Uint8Array(await (ton ? bild.modulate(ton).sharpen({ sigma: 2.5, m2: 6 }) : bild).resize({ width: a.breite, withoutEnlargement: true })
    .webp({ quality: normal ? 88 : 84, smartSubsample: true }).toBuffer())).setMimeType('image/webp');
}));
await d.transform(prune({ keepLeaves: true, keepAttributes: false }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
assert.equal(zaehle(), gepackt, 'Dreiecke');
await io.write(ziel, d);
console.log(`${ziel}: ${vorher} → ${gepackt} Dreiecke, ${rufe} → ${netze().length} Netze, ${(((await stat(a.ein)).size) / 1024).toFixed(0)} → ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
