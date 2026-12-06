// BRACHLAND — eigene Waffenmodelle (D414, `tools/waffenmodelle.py`) in `public/figuren/kampf/waffen.glb` legen.
//
//   node tools/waffenmodelle_pack.mjs .cache/d414/waffen-neu.glb public/figuren/kampf/waffen.glb
//
// Knoten, die die neue Datei nicht hat, bleiben unverändert drin; gleichnamige werden ersetzt (seit D421 ersetzt
// `tools/waffenmodelle.py` alle — die Paketwaffen aus `tools/waffenbau.py` sind damit raus). Materialien gleichen
// Namens werden zusammengelegt (die Szene tönt `Steel` nach Schmiedestufe). Gepackt wie bisher: Quantisierung, Meshopt.
// D575: Mit `<kartenordner>` (aus `waffenmodelle.py … -- <neu.glb> <kartenordner>`) legt es die drei gebackenen Karten als
// WebP nach `public/material/waffen-{farbe,normal,orm}.webp` (Kantenlänge `[px]`, Vorgabe 1024). Die Karten liegen nicht in
// der GLB (Budget 100 KB je Datei, D178): Die Szene hängt sie an die Spielmaterialien (`src/kampf/waffenstoff.ts`).
// Normalen (8 Bit) und UV (12 Bit) gehen seit D575 mit; Meshopt `high` (Filter für Normalen und Lage).
//
//   node tools/waffenmodelle_pack.mjs .cache/d575/waffen-neu.glb public/figuren/kampf/waffen.glb .cache/d575/karten 1024
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, dequantize, mergeDocuments, meshopt, prune, quantize, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [neuPfad, zielPfad, karten, pxArg] = process.argv.slice(2);
if (!neuPfad || !zielPfad) { console.error('Aufruf: node tools/waffenmodelle_pack.mjs <neu.glb> <waffen.glb> [<kartenordner> [px]]'); process.exit(1); }
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
});
const vorher = statSync(zielPfad).size / 1024;
const ziel = await io.read(zielPfad);
const neu = await io.read(neuPfad);
await ziel.transform(dequantize());
const namen = new Set(neu.getRoot().listNodes().map(n => n.getName()));
for (const n of ziel.getRoot().listNodes()) if (namen.has(n.getName())) { n.getMesh()?.dispose(); n.dispose(); }
// D421: Erst aufräumen, was die ersetzten Knoten trugen — sonst gewönnen beim Zusammenlegen nach Namen die alten
// Materialien (gleicher Name `Steel`, andere Farbe).
await ziel.transform(prune({ keepAttributes: true }));
const szene = ziel.getRoot().getDefaultScene() ?? ziel.getRoot().listScenes()[0];
const karte = mergeDocuments(ziel, neu);
for (const s of neu.getRoot().listScenes()) {
  for (const k of karte.get(s).listChildren()) szene.addChild(k);
  karte.get(s).dispose();
}
// Materialien gleichen Namens: das erste behalten (die Paketmaterialien stehen vorn).
const erstes = new Map();
for (const m of ziel.getRoot().listMaterials()) {
  const n = m.getName();
  if (!erstes.has(n)) { erstes.set(n, m); continue; }
  for (const mesh of ziel.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) if (p.getMaterial() === m) p.setMaterial(erstes.get(n));
  m.dispose();
}
// D595: `prune` ohne `keepAttributes` wirft TEXCOORD_0 weg, weil kein Material der Datei eine Textur trägt (die Karten hängt
// erst `waffenstoff.ts` an) — seit D575 kam so kein UV im Spiel an und die Karten griffen nie. `tests/waffenform.test.ts` prüft es.
await ziel.transform(unpartition(), weld(), dedup(), prune({ keepAttributes: true }), quantize({ quantizeNormal: 8, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(zielPfad, ziel);
const liste = ziel.getRoot().listNodes().map(n => {
  const m = n.getMesh();
  const tri = m ? m.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0) : 0;
  return `${n.getName()} ${tri}`;
});
console.log(`${zielPfad}: ${vorher.toFixed(0)} → ${(statSync(zielPfad).size / 1024).toFixed(0)} KB · ${liste.join(', ')}`);

if (karten) {
  const px = Number(pxArg ?? 1024);
  for (const [name, gute] of [['farbe', 85], ['normal', 90], ['orm', 85]]) {
    const aus = join('public/material', `waffen-${name}.webp`);
    await sharp(join(karten, `waffen-${name}.png`)).resize(px, px, { kernel: 'lanczos3' }).webp({ quality: gute }).toFile(aus);
    console.log(`${aus}: ${px} px, ${(statSync(aus).size / 1024).toFixed(0)} KB`);
  }
}
