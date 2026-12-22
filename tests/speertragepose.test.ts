import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, Quaternion, Vector3 } from 'three';
import { bindeSpeertragepose, SPEERTRAGE } from '../src/kampf/speertragepose.js';

test('Der belastete Speer hält Länge und Tragepunkt beim Kippen auf geneigtem Boden', () => {
  const welt = new Group(), ansicht = new Group(), figur = new Group();
  const brust = new Group(), speer = new Group();
  welt.add(ansicht); ansicht.add(figur); figur.add(brust); brust.add(speer);
  welt.position.set(12, 4, 8);
  welt.rotation.y = 1.3;
  brust.rotation.set(0.65, -0.07, 0.13);
  brust.position.y = .07;
  speer.position.set(.1, .24, .28);
  speer.rotation.z = 2.4;
  const shaft = new Mesh(new BoxGeometry(.035, 2.65, .035));
  shaft.position.y = -.775;
  speer.add(shaft);
  const ruhe = speer.quaternion.clone();
  const trage = bindeSpeertragepose(speer, figur);
  const anker = new Vector3(0, -SPEERTRAGE.auf, 0);
  const tragepunkt = brust.worldToLocal(speer.localToWorld(anker.clone()));
  const boden = (x: number, z: number) => 4 + .20 * (x - 12) - .17 * (z - 8);
  const neutral = new Quaternion();
  let korrigiert = false;
  for (const zeit of [0, .22, .45, .6, .75, .83, 1, 0]) {
    ansicht.position.set(0, 0, 0);
    ansicht.quaternion.identity();
    trage.stelle(zeit);
    trage.stuetze(ansicht, zeit === 0 ? () => { throw Error('Bodenabfrage im Stand'); } : boden, zeit);
    const ankerSoll = brust.localToWorld(tragepunkt.clone());
    assert.ok(speer.localToWorld(anker.clone()).distanceTo(ankerSoll) < 1e-10);
    const a = speer.localToWorld(new Vector3(0, -2.1, 0)), b = speer.localToWorld(new Vector3(0, .55, 0));
    assert.ok(Math.abs(a.distanceTo(b) - 2.65) < 1e-10);
    if (ansicht.quaternion.angleTo(neutral) > 0.05 || ansicht.position.length() > 0.05) korrigiert = true;
    if (zeit === 0) {
      assert.equal(ansicht.position.lengthSq(), 0);
      assert.ok(ruhe.angleTo(speer.quaternion) < 1e-7);
    }
  }
  assert.equal(korrigiert, true);
});
