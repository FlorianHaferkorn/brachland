/** D1230: Einzelsträhnen der Brachgängerin. Datei, Haarnetz und Schalter müssen zusammenpassen, sonst fehlt Haar über dem Ohr. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { baueStraehnen, duenneKarten, straehnenAnteil, STRAEHNEN_AN, STRAEHNEN_DATEI } from '../src/spieler/straehnen.js';

assert.equal(STRAEHNEN_AN, false, 'Vorgabe aus');
const lies = (p: string) => Uint8Array.from(readFileSync('public' + p)).buffer, g = baueStraehnen(lies(STRAEHNEN_DATEI));
const p = g.getAttribute('position'), index = g.index!, dreiecke = index.count / 3;
assert(dreiecke > 150_000 && dreiecke <= 260_000, `Dreiecke ${dreiecke}`);
for (let i = 0; i < index.count; i++) assert(index.getX(i) < p.count);
g.computeBoundingBox(); const { min, max } = g.boundingBox!;
assert(min.y > 1.4 && max.y < 1.82 && max.x - min.x < .24 && max.z - min.z < .3, 'Strähnen liegen am Kopf');

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const { scene } = await lader.parseAsync(lies('/figuren/held/w-waldlaeufer-fein.glb'), ''), haar = scene.getObjectByName('Haar_Long') as THREE.SkinnedMesh, vorher = haar.geometry.index!.count;
// Die Strähnen hängen starr am Kopfknochen. Das geht nur, solange die Karten es auch tun.
const kopf = haar.skeleton.bones.findIndex(b => b.name === 'Head'), knochen = haar.geometry.getAttribute('skinIndex'), last = haar.geometry.getAttribute('skinWeight');
for (let i = 0; i < knochen.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (knochen.getComponent(i, k) === kopf) w += last.getComponent(i, k); assert(w > .99, `Ecke ${i} hängt nicht am Kopf`); }

const deckung = g.userData.deckung as Uint8Array, duenn = duenneKarten(haar.geometry, deckung);
assert(duenn, 'Strähnendatei gehört zu einem anderen Haarnetz: tools/haarstraehnen.mjs neu laufen lassen');
assert(duenn.index!.count < vorher && duenn.index!.count > .6 * vorher, 'Karten bleiben als Unterlage');
assert.equal(haar.geometry.index!.count, vorher, 'das geladene Netz bleibt unberührt');
assert.equal(duenneKarten(haar.geometry, deckung.slice(1)), null, 'fremdes Haarnetz wird abgewiesen');

assert.equal(straehnenAnteil(.5), 1); assert.equal(straehnenAnteil(100), .12); assert(straehnenAnteil(4) < straehnenAnteil(2));
assert.throws(() => baueStraehnen(lies(STRAEHNEN_DATEI).slice(0, 5000)));
console.log(`Einzelsträhnen: ${dreiecke} Dreiecke, Karten ${vorher / 3} → ${duenn.index!.count / 3}`);
