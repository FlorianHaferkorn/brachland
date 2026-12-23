// BRACHLAND — Waffenteile (D596, `tools/teilmodelle.py`) nach `public/figuren/kampf/waffenteile.glb` packen.
//
//   node tools/teilmodelle_pack.mjs .cache/d596/teile-roh.glb public/figuren/kampf/waffenteile.glb .cache/d596/karten [px]
//
// Eine Datei für die Teilebibliothek (seit D596 die Axt; Klinge, Saufeder, Zeug kommen als weitere Knoten dazu) — die
// Datei wird ganz neu geschrieben, die Knotennamen sagen, was ein Teil ist (`Teil_<familie>_<kopf|schaft>_<id>`,
// `Gestalt_<familie>_<gestalt>_<variante>_<für>`). Gepackt wie `waffenmodelle_pack.mjs`: Normalen 8 Bit, UV 12 Bit,
// Meshopt `high`, `prune({ keepAttributes: true })` (sonst fiele das UV weg, D595). Die vier Karten (Farbe, Normal,
// Rauheit/Metall, Maske) gehen als WebP nach `public/material/waffenteile-axt-*.webp` — ein Atlas je Waffenfamilie (A-74 (6)), hier die Axt; die Maske
// (Nähe zur Schneide, Flecken, Rost) reicht in 512 px, sie trägt nur weiche Felder.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, join as fuegeZusammen, meshopt, prune, quantize, weld } from '@gltf-transform/functions';
import { PropertyType } from '@gltf-transform/core';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [rohPfad, zielPfad, karten, pxArg] = process.argv.slice(2);
if (!rohPfad || !zielPfad) { console.error('Aufruf: node tools/teilmodelle_pack.mjs <roh.glb> <waffenteile.glb> [<kartenordner> [px]]'); process.exit(1); }
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(rohPfad);
// Materialien nicht zusammenlegen: `Teilstoff`, `Kohle` und `Kerbe` sehen ohne Textur gleich aus, die Laufzeit
// unterscheidet sie am Namen (`src/kampf/teilwaffe.ts`). `join` legt die Teilstoff-Primitive eines Teils zusammen.
await doc.transform(weld(), dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }), fuegeZusammen({ keepMeshes: true, keepNamed: true }), prune({ keepAttributes: true }), quantize({ quantizeNormal: 8, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(zielPfad, doc);
const liste = doc.getRoot().listNodes().filter(n => n.getMesh() && n.getName().startsWith('Teil_')).map(n => {
  const tri = n.getMesh().listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0);
  return `${n.getName()} ${tri}`;
});
console.log(`${zielPfad}: ${(statSync(zielPfad).size / 1024).toFixed(0)} KB · ${doc.getRoot().listNodes().length} Knoten · ${liste.join(', ')}`);

if (karten) {
  const px = Number(pxArg ?? 1024);
  for (const [name, gute, groesse] of [['farbe', 85, px], ['normal', 90, px], ['orm', 85, px], ['maske', 85, Math.min(px, 1024)]]) {
    const aus = join('public/material', `waffenteile-axt-${name}.webp`);
    await sharp(join(karten, `teile-${name}.png`)).resize(groesse, groesse, { kernel: 'lanczos3' }).webp({ quality: gute }).toFile(aus);
    console.log(`${aus}: ${groesse} px, ${(statSync(aus).size / 1024).toFixed(0)} KB`);
  }
}
