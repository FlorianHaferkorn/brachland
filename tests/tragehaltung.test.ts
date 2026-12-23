/** D924: Die Trage-Haltung liegt nur auf der gewählten Seite, folgt der Bewegung beim Lösen und hängt den Arm wirklich nach unten. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { baueTragehaltung, HALTUNG_EIMER } from '../src/spieler/tragehaltung.js';

const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(readFileSync('public/figuren/held/held-clips.glb')).buffer, '');
const haltung = animations.find(c => c.name === HALTUNG_EIMER); assert(haltung, 'Die Clipbank trägt die Haltung');
assert.equal(haltung.tracks.length, 38, 'beide Arme mit je 15 Fingergliedern');
assert(baueTragehaltung(scene, animations.filter(c => c !== haltung)) === null, 'ohne Haltung kein Eingriff');

const mixer = new THREE.AnimationMixer(scene), gang = mixer.clipAction(animations.find(c => c.name === 'Walk')!), dt = 1 / 60; gang.play();
const q = (n: string) => scene.getObjectByName(n)!.quaternion, trage = baueTragehaltung(scene, animations, 'l')!, ort = (n: string) => { scene.updateMatrixWorld(true); return scene.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()); };
assert.equal(trage.schritt(dt, false), 0);
const schwung = { l: [Infinity, -Infinity], r: [Infinity, -Infinity] };
for (let i = 0; i < 160; i++) {
  mixer.update(dt); const vorher = q('upperarm_r').clone(), w = trage.schritt(dt, true);
  assert(q('upperarm_r').equals(vorher), 'Der freie Arm bleibt, wie der Gang ihn setzt');
  if (w < 1) continue;
  for (const s of ['l', 'r'] as const) { const a = ort('upperarm_' + s), h = ort('hand_' + s), vor = h.z - a.z; schwung[s][0] = Math.min(schwung[s][0]!, vor); schwung[s][1] = Math.max(schwung[s][1]!, vor); }
}
const weite = (s: 'l' | 'r') => schwung[s][1]! - schwung[s][0]!;
assert(weite('l') < .5 * weite('r'), `Der tragende Arm schwingt weniger: ${weite('l').toFixed(3)} gegen ${weite('r').toFixed(3)} m`);
const schulter = ort('upperarm_l'), hand = ort('hand_l');
assert(schulter.y - hand.y > .4, 'Der Arm hängt'); assert(Math.abs(hand.x) > Math.abs(schulter.x) + .02, 'Der Eimer hat Platz neben dem Bein');
// Gelöst steht wieder genau das da, was der Mixer allein setzt, auch bei Gelenken, die der Clip nicht bewegt.
for (let i = 0; i < 40; i++) { mixer.update(dt); trage.schritt(dt, false); }
const rein = new Map(['upperarm_l', 'lowerarm_l', 'hand_l', 'index_02_l'].map(n => [n, q(n).clone()]));
const zeit = gang.time, zwei = scene.clone(true), m2 = new THREE.AnimationMixer(zwei), g2 = m2.clipAction(gang.getClip()); g2.play(); m2.setTime(zeit);
for (const [n, w] of rein) assert(w.angleTo(zwei.getObjectByName(n)!.quaternion) < 1e-3, n + ' ist nicht gelöst');
// Während sie liegt, gibt `loese` vor dem nächsten Mixerschritt genau die freie Bewegung zurück: Die Trägheitsblende liest nie die Haltung.
for (let i = 0; i < 30; i++) { trage.loese(); mixer.update(dt); trage.schritt(dt, true); }
const liegt = q('upperarm_l').clone(); trage.loese(); m2.setTime(gang.time);
assert(liegt.angleTo(q('upperarm_l')) > .05, 'Die Haltung lag'); for (const n of rein.keys()) assert(q(n).angleTo(zwei.getObjectByName(n)!.quaternion) < 1e-3, n + ' bleibt nach loese in der Haltung');
console.log(`Tragehaltung: tragender Arm schwingt ${(weite('l') * 100).toFixed(1)} cm, freier ${(weite('r') * 100).toFixed(1)} cm.`);
