/** D953: nur die genannten Clips einer GLB, ohne Netz, Haut und Bilder. So kommt eine Clipfassung ins Spiel, ohne Körper und übrige Clips doppelt auszuliefern.
 * node tools/clipauszug.mjs <voll.glb> <aus.glb> <Clip,Clip,…> */
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { statSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [voll, aus, liste] = process.argv.slice(2), namen = new Set(liste.split(','));
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const d = await io.read(voll), w = d.getRoot();
for (const a of w.listAnimations()) if (!namen.delete(a.getName())) { a.listSamplers().forEach(s => s.dispose()); a.dispose(); }
if (namen.size) { console.error(`fehlt in ${voll}: ${[...namen]}`); process.exit(1); }
for (const x of [...w.listMeshes().flatMap(m => m.listPrimitives()), ...w.listMeshes(), ...w.listSkins(), ...w.listMaterials(), ...w.listTextures()]) x.dispose();
// Die Knoten bleiben alle: Ihre Ruhelage braucht, wer den Clip misst.
await d.transform(resample(), prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.ANIMATION_SAMPLER, PropertyType.BUFFER] }), dedup({ propertyTypes: [PropertyType.ACCESSOR] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(aus, d); console.log(`${aus}: ${w.listAnimations().length} Clips, ${(statSync(aus).size / 1024).toFixed(0)} KB`);
