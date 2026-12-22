/**
 * D921: Bewohner mit eigenem Modell stehen mit lockeren Händen, tragen mit geschlossenen und behalten Beine und Rumpf des Gangs.
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bewohnerClips, eimerInHand, TATCLIPS } from '../src/spieler/bewohnerclips.js';

const spur = (n: string, w: number[]) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', [0], w);
const clip = (n: string, ...t: THREE.KeyframeTrack[]) => new THREE.AnimationClip(n, 1, t);
const LOCKER = [.1, .2, .3, .9], FAUST = [.7, 0, 0, .7], ARM = [0, 0, .5, .8], BEIN = [.3, 0, 0, .9];
const bank = [
  clip('Idle', spur('index_01_l', LOCKER), spur('index_01_r', FAUST), spur('upperarm_r', [0, 0, 0, 1])),
  clip('Walk', spur('index_01_l', LOCKER), spur('index_01_r', FAUST), spur('upperarm_r', [0, 0, .1, 1]), spur('calf_r', BEIN)),
];
bank.push(clip('Haltung_Eimer', spur('index_01_l', FAUST), spur('index_01_r', FAUST), spur('upperarm_r', ARM)));
const wert = (c: THREE.AnimationClip[], n: string, t: string) => [...c.find(x => x.name === n)!.tracks.find(x => x.name === t + '.quaternion')!.values].map(v => Math.round(v * 100) / 100);

assert.equal(bewohnerClips(bank, []), bank, 'Ohne eigene Clips bleibt die Bank dieselbe');
const eigene = [clip('Koerper_Schoepfen', spur('calf_r', [1, 0, 0, 0]))], neu = bewohnerClips(bank, eigene);
assert.deepEqual(wert(neu, 'Walk', 'index_01_r'), [.1, -.2, -.3, .9], 'Die rechte Hand ist die gespiegelte linke');
assert.deepEqual(wert(neu, 'Walk_Eimer', 'index_01_r'), FAUST, 'Am Eimer greift die Hand zu');
assert.deepEqual(wert(neu, 'Walk_Eimer', 'upperarm_r'), ARM, 'Der Arm hängt mit dem Eimer');
assert.deepEqual(wert(neu, 'Walk_Eimer', 'calf_r'), BEIN, 'Die Beine gehen den gewöhnlichen Gang');
assert.deepEqual(wert(bank, 'Walk', 'index_01_r'), FAUST, 'Die gemeinsame Bank bleibt unverändert');
assert.equal(eimerInHand(0), 0); assert.equal(eimerInHand(2.5), 1); assert.equal(eimerInHand(5), 0);
assert.ok(Object.values(TATCLIPS).every(t => t.clip.startsWith('Koerper_')));
console.log('Bewohnerclips: lockere Hände, Tragen und Schöpfen stimmen.');
