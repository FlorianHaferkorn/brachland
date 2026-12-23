/** Lädt eine Kreaturdatei ohne Karten: Node kennt keine Bilder, für Geometrie und Bewegung genügt der Rest. */
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ziehHaare } from '../src/world/haarzug.js';

export async function lade(datei: string) {
  const roh = await readFile(process.env[datei] ?? new URL(`../public/creatures/${datei}.glb`, import.meta.url));
  const laenge = roh.readUInt32LE(12), kopf = JSON.parse(roh.subarray(20, 20 + laenge).toString('utf8'));
  for (const k of ['images', 'textures', 'samplers']) delete kopf[k];
  for (const m of kopf.materials ?? []) { delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; delete m.pbrMetallicRoughness?.baseColorTexture; delete m.pbrMetallicRoughness?.metallicRoughnessTexture; }
  const weg = (l?: string[]) => l?.filter(e => e !== 'EXT_texture_webp');
  kopf.extensionsUsed = weg(kopf.extensionsUsed); kopf.extensionsRequired = weg(kopf.extensionsRequired);
  let text = Buffer.from(JSON.stringify(kopf)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
  const rest = roh.subarray(20 + laenge), vorn = Buffer.alloc(20);
  roh.copy(vorn, 0, 0, 20); vorn.writeUInt32LE(20 + text.length + rest.length, 8); vorn.writeUInt32LE(text.length, 12);
  const daten = Uint8Array.from(Buffer.concat([vorn, text, rest]));
  const modell = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(daten.buffer, '');
  ziehHaare(modell.scene);   // wie im Spiel (D859)
  return modell;
}
