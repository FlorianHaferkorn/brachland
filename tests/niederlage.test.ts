/**
 * D951: Wer fällt, liegt am Boden. Gespielt wird der echte Clip `Death` aus der Datei des Spiels, auf ebenem Boden und
 * auf Hängen in mehreren Richtungen; geprüft werden die Höhen der Knochen über dem Gelände.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { findeLiegende, legeAufBoden } from '../src/figur/niederlage.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene, animations } = await lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/held-clips.glb')).buffer, '');
const clip = animations.find(c => c.name === 'Death')!, mixer = new THREE.AnimationMixer(scene), tod = mixer.clipAction(clip);
tod.setLoop(THREE.LoopOnce, 1); tod.clampWhenFinished = true; tod.play();
const gruppe = new THREE.Group(), halter = new THREE.Group(); gruppe.add(halter); halter.add(scene);
const liegende = findeLiegende(scene)!; assert(liegende); assert.deepEqual([liegende.oben.length, liegende.mitte.length, liegende.unten.length, liegende.arme.length], [2, 1, 4, 2], 'alle Auflagepunkte gefunden');
assert.equal(findeLiegende(new THREE.Group()), null, 'fremdes Skelett');

const v = new THREE.Vector3(), LEIB = ['pelvis', 'spine_03', 'Head', 'foot_l', 'foot_r', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r'];
type Boden = (x: number, z: number) => number;
const hoehen = (h: Boden) => LEIB.map(n => { scene.getObjectByName(n)!.getWorldPosition(v); return v.y - h(v.x, v.z); });
const pose = (t: number) => { tod.time = t * clip.duration * 0.9999; mixer.update(0); halter.position.set(0, 0, 0); halter.quaternion.identity(); halter.updateWorldMatrix(true, true); };

// Gegenprobe: Ohne die Auflage liegt sie in der Luft. Hält der Clip das Becken eines Tages selbst unten, ist `niederlage.ts` überflüssig.
gruppe.position.set(0, 0, 0); pose(1); assert(Math.min(...hoehen(() => 0)) > 0.5, 'der Clip allein lässt den Leib in der Luft');

for (const grad of [0, 10, 20, 30]) for (const gier of [0, 1, 2.2, 3.5, 5]) {
  const s = Math.tan(grad * Math.PI / 180), h: Boden = (x, z) => 3 + s * (0.6 * x + 0.8 * z), wo = `${grad}° Hang, Blick ${gier}`;
  gruppe.position.set(4, h(4, -7), -7); gruppe.rotation.y = gier;
  let vor: number | null = null;
  for (let i = 0; i <= 80; i++) {
    pose(i / 80); legeAufBoden(liegende, halter, h);
    const alle = hoehen(h);
    // Kein Sprung: 80 Bilder auf 1,33 s, also 60 Bilder je Sekunde. Freier Fall aus 0,93 m endet bei 4,3 m/s (7 cm je Bild).
    if (vor !== null) assert(Math.abs(alle[0]! - vor) < 0.09, `${wo}, Bild ${i}: Becken springt um ${(alle[0]! - vor).toFixed(3)} m`);
    vor = alle[0]!;
    if (i < 80) continue;
    assert(Math.max(...alle) < 0.3, `${wo}: liegt auf (${alle.map(x => x.toFixed(2))})`);
    assert(Math.min(...alle) > 0.02, `${wo}: nicht in der Erde (${alle.map(x => x.toFixed(2))})`);
  }
}
// Im Stand ändert die Auflage nichts.
gruppe.position.set(0, 0, 0); gruppe.rotation.y = 0; pose(0);
assert(Math.abs(legeAufBoden(liegende, halter, () => 0)) < 0.02, 'im Stand kein Versatz');
// Jedes Bild neu gerechnet, nicht aufaddiert.
pose(1); const a = legeAufBoden(liegende, halter, () => 0); pose(1); assert.equal(legeAufBoden(liegende, halter, () => 0), a);
console.log('niederlage: 20 Lagen am Hang, Auflage, kein Sprung, Gegenprobe — ok');
