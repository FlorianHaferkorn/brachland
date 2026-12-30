/** D1690 · CPU-Anteil des Skeletts ohne Bild, keine Aussage über die GPU. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { haltungFuer, menschlicheMasse } from '../src/spieler/koerpermass.js';
import { drehtMit } from '../src/spieler/unterarm.js';
import { bindeAnSkelett } from '../src/spieler/held.js';
import { FORMEN } from '../src/spieler/aermel.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => {
  parser.loadTextureImage = async () => new T.Texture();
  return { name: 'Schnittprobe' };
});
const lade = (pfad: string) => lader.parseAsync(Uint8Array.from(readFileSync(pfad)).buffer, '');
const pfad = (process.env.SCHNEIDER_ORDNER ?? 'public/figuren/held') + '/m-foerster-schneider';
const { animations } = await lade('public/figuren/held/held-clips.glb');
const { scene } = await lade(pfad + '-fern.glb');
menschlicheMasse(scene, 'm');
drehtMit(scene);
const nah = bindeAnSkelett((await lade(pfad + '.glb')).scene, scene);
assert(nah);
menschlicheMasse(nah, 'm');
drehtMit(nah);
scene.add(nah);
const kleid = scene.getObjectByName('SchneiderKleid');
assert(kleid instanceof T.SkinnedMesh);
const formen = kleid.morphTargetInfluences!;
assert.equal(formen.length, 2 * FORMEN + 1);
assert.equal(kleid.geometry.morphAttributes.position.length, formen.length);

const skelette = new Set<T.Skeleton>();
type Puffer = T.BufferAttribute | T.InterleavedBuffer;
const puffer = new Map<Puffer, { version: number; inhalt: T.TypedArray }>();
let ringe = 0, saum = 0, drall = 0;
scene.traverse(o => {
  if (o instanceof T.Bone) {
    if (o.name.startsWith('aermel_')) ringe++;
    if (o.name.startsWith('hosensaum_')) saum++;
    if (o.name.startsWith('unterarm_')) drall++;
  }
  if (!(o instanceof T.SkinnedMesh) || !o.geometry.userData.aermelEigen) return;
  skelette.add(o.skeleton);
  for (const a of [...Object.values(o.geometry.attributes), ...o.geometry.morphAttributes.position ?? []]) {
    const attribut = a as T.BufferAttribute | T.InterleavedBufferAttribute;
    const b = attribut instanceof T.InterleavedBufferAttribute ? attribut.data : attribut;
    if (!puffer.has(b)) puffer.set(b, { version: b.version, inhalt: b.array.slice() });
  }
});
assert.deepEqual([ringe, saum, drall], [18, 2, 4], 'Hilfsknochen fehlen oder mehrfach angelegt');
assert(skelette.size >= 2);
const paletten = [...skelette];
const clips = haltungFuer(animations, scene, 'm', true);
const mixer = new T.AnimationMixer(scene);
mixer.clipAction(clips.find(c => c.name === 'Koerper_Laufschritt')!).play();
// Körpermaß und Clipkorrektur werden beim Laden berechnet. Hier sogar
// den Mixer, die gesamte Hierarchie und alle betroffenen Paletten mitzählen.
function bild() {
  mixer.update(1 / 60);
  scene.updateMatrixWorld(true);
  for (let i = 0; i < paletten.length; i++) paletten[i].update();
}
for (let i = 0; i < 100; i++) bild();
const vorher = [...formen];
const start = performance.now();
for (let i = 0; i < 1000; i++) bild();
const mittel = (performance.now() - start) / 1000;
console.log('Schneider · 1000 Aufrufe · Mittel', mittel.toFixed(4), 'ms CPU');
assert(mittel <= .3);
assert.notDeepEqual(formen, vorher, 'Haltung unverändert');
assert(formen.every(Number.isFinite));
for (const [a, { version, inhalt }] of puffer) {
  assert.equal(a.version, version, 'Punktpuffer erneut zum Hochladen markiert');
  assert.deepEqual(a.array, inhalt, 'Punktdaten geändert');
}
