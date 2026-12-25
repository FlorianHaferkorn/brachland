// BRACHLAND — feine Waffen (D1320): Netz und gebackene Bilder aus `tools/waffenspiel.py` (D1323) zu je einer Datei packen.
//   node tools/waffenfein_pack.mjs <ordner> public/figuren/kampf/fein
// Bilder als WebP in der Datei; Netz quantisiert und mit Meshopt gepackt wie `tools/waffenmodelle_pack.mjs`.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [von, nach] = process.argv.slice(2);
if (!von || !nach) { console.error('Aufruf: node tools/waffenfein_pack.mjs <ordner> <zielordner>'); process.exit(1); }
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync(nach, { recursive: true });
/** Bildbreite aus `tools/waffenspiel.py`; Rauheit, Metall und Hohlraum reichen in halber Auflösung. */
const BREITE = 2048;
for (const datei of readdirSync(von).filter(d => /^[a-z]+-\d\.glb$/.test(d))) {
  const name = datei.slice(0, -4), dok = await io.read(join(von, datei));
  dok.createExtension(EXTTextureWebP).setRequired(true);
  const bild = (art, guete, mass = 1) => {
    const webp = join(von, `${name}-${art}.webp`);
    execFileSync('cwebp', ['-quiet', '-m', '6', '-q', String(guete), ...(mass < 1 ? ['-resize', String(BREITE * mass), '0'] : []), ...(art === 'farbe' ? [] : ['-sharp_yuv']), join(von, `${name}-${art}.png`), '-o', webp]);
    return dok.createTexture(`${name}-${art}`).setImage(readFileSync(webp)).setMimeType('image/webp');
  };
  const farbe = bild('farbe', 80), orm = bild('orm', 72, 0.5), normal = bild('normal', 78);
  for (const m of dok.getRoot().listMaterials()) m.setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(1).setRoughnessFactor(1)
    .setBaseColorTexture(farbe).setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setNormalTexture(normal);
  await dok.transform(weld(), prune(), quantize({ quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(join(nach, datei), dok);
  console.log(datei, `${(statSync(join(nach, datei)).size / 1024).toFixed(0)} KB`);
}
