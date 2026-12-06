/**
 * BRACHLAND — Spielclips in eine Figurdatei kopieren (D594), damit Blender die Figur so bewegt wie das Spiel.
 *
 *   node tools/bewohnerclips.mjs <figur.glb> <ausgabe.glb> [Clip …]
 *
 * Das Spiel spielt die Clips aus `public/figuren/held/held-clips.glb` über Knotennamen ab (three.js bindet Spuren an
 * gleichnamige Knochen; D176). Genau das macht dieses Werkzeug in der Datei: Jede Spur der gewählten Clips (Vorgabe:
 * die vier Bewohnerclips `Idle`, `Idle_Ruhig`, `Gruss`, `Walk`) zeigt danach auf den gleichnamigen Knoten der Figur.
 * Die Clips tragen nur Drehungen je Knochen und die Verschiebung des Beckens — die Gelenkorte bleiben die der Figur.
 * `tools/bewohnerbau.py` liest daraus die Drapierpose und misst die Durchdringung von Stoff und Körper in den Clips.
 * Reines Hilfsmittel für Bau und Messung; die Ausgabe gehört in den Cache, nicht ins Repo.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HIER = dirname(fileURLToPath(import.meta.url));
const CLIPS = join(HIER, '..', 'public', 'figuren', 'held', 'held-clips.glb');
export const BEWOHNER_CLIPS = ['Idle', 'Idle_Ruhig', 'Gruss', 'Walk'];

const [ein, aus, ...wahl] = process.argv.slice(2);
if (!ein || !aus) { console.error('node tools/bewohnerclips.mjs <figur.glb> <ausgabe.glb> [Clip …]'); process.exit(1); }
const namen = wahl.length ? wahl : BEWOHNER_CLIPS;

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ein);
const quelle = await io.read(CLIPS);
const root = doc.getRoot(), buf = root.listBuffers()[0] ?? doc.createBuffer();
const knoten = new Map(root.listNodes().map(n => [n.getName(), n]));
const kopie = new Map();
const acc = a => {
  if (!kopie.has(a)) kopie.set(a, doc.createAccessor(a.getName()).setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buf));
  return kopie.get(a);
};
for (const alt of root.listAnimations()) alt.dispose();
let spuren = 0;
for (const a of quelle.getRoot().listAnimations()) {
  if (!namen.includes(a.getName())) continue;
  const neu = doc.createAnimation(a.getName());
  for (const k of a.listChannels()) {
    const ziel = knoten.get(k.getTargetNode()?.getName());
    if (!ziel) continue;
    const s = k.getSampler();
    const ns = doc.createAnimationSampler().setInput(acc(s.getInput())).setOutput(acc(s.getOutput())).setInterpolation(s.getInterpolation());
    neu.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(ziel).setTargetPath(k.getTargetPath()).setSampler(ns));
    spuren++;
  }
}
await io.write(aus, doc);
console.log(`${aus}: ${namen.join(', ')} (${spuren} Spuren)`);
