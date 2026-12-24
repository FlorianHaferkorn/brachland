import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { aufSteg, bohle, flachstein, legeSteg, STEG, stegLagen } from '../src/world/bachsteg.js';

const hang = (x: number, z: number) => 208 + .08 * (z - 23) + .22 * (x + 58);

test('D1080: Bohlen liegen über dem Gelände, eben genug zum Gehen und ohne hohe Stufe', () => {
  const { bohlen, steine } = stegLagen(hang), p = new THREE.Vector3(), g = bohle(3);
  assert.equal(bohlen.length, 2); assert.equal(steine.length, 2);
  let stufe = 0;
  for (const m of bohlen) {
    assert.ok(Math.abs(m.determinant() - 1) < 1e-6, 'nicht gespiegelt');
    for (const s of [-.48, -.2, 0, .2, .48]) for (const q of [-.12, .12]) {
      p.set(q, 0, s * STEG.lang).applyMatrix4(m);
      const luft = p.y - hang(p.x, p.z);
      assert.ok(luft > 0, `taucht ein: ${luft}`);
      stufe = Math.max(stufe, luft);
    }
    const auf = new THREE.Vector3().setFromMatrixColumn(m, 1);
    assert.ok(auf.y > Math.cos(12 * Math.PI / 180));
  }
  assert.ok(stufe < .25, `Stufe ${stufe.toFixed(2)} m`);
  g.computeBoundingBox();
  assert.ok(g.boundingBox!.max.y <= .001 && g.boundingBox!.min.y >= -STEG.dick - .001);
});

test('Bohle und Stein sind geschlossen und zeigen nach außen', () => {
  for (const g of [bohle(1), bohle(2), flachstein(4, .5, .4, .2)]) {
    const p = g.getAttribute('position'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let raum = 0;
    for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); raum += a.dot(b.cross(c)) / 6; }
    assert.ok(raum > .005, `Rauminhalt ${raum}`);
  }
});

test('Auf den Bohlen bleibt der Fuß trocken, daneben nicht', () => {
  const feld = {};
  assert.ok(!aufSteg(feld, STEG.x, STEG.z), 'ohne Steg gilt das Wasser');
  const nimmWeg = legeSteg(feld);
  for (const m of stegLagen(hang).bohlen) for (const s of [-1.1, 0, 1.1]) {
    const p = new THREE.Vector3(0, 0, s).applyMatrix4(m);
    assert.ok(aufSteg(feld, p.x, p.z));
  }
  assert.ok(!aufSteg(feld, STEG.x + STEG.dz * .5, STEG.z - STEG.dx * .5));
  assert.ok(!aufSteg(feld, STEG.x + STEG.dx * 1.4, STEG.z + STEG.dz * 1.4));
  nimmWeg();
  assert.ok(!aufSteg(feld, STEG.x, STEG.z));
});
