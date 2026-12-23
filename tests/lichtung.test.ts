import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { lichteBaeume, lichtungsholz, LICHTUNG, stammfuss } from '../src/world/lichtung.js';

/** Holz mit außermittigem Fuß wie in der gepackten Datei: tiefster Punkt (0,2 | −0,9 | −0,1). */
const holz = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([.2, -.9, -.1, 0, .9, 0, .4, .2, .3], 3));
const ursprung = { x: -800, z: 600 };
const baum = (x: number, z: number, mass: number, fuss: THREE.Vector3) =>
  new THREE.Matrix4().makeScale(mass, mass, mass).setPosition(x - ursprung.x - fuss.x * mass, -fuss.y * mass, z - ursprung.z - fuss.z * mass);

test('D756: Altbäume weichen, Jungbäume bleiben klein am alten Fußpunkt, ferne Bäume unverändert', () => {
  const fuss = stammfuss(holz);
  assert.ok(fuss.distanceTo(new THREE.Vector3(.2, -.9, -.1)) < 1e-6);
  const netz = new THREE.InstancedMesh(holz, new THREE.MeshBasicMaterial(), 3);
  netz.setMatrixAt(0, baum(LICHTUNG.x + 4, LICHTUNG.z, 9, fuss));
  netz.setMatrixAt(1, baum(LICHTUNG.x, LICHTUNG.z + 5, 3, fuss));
  const fern = baum(LICHTUNG.x + 20, LICHTUNG.z, 9, fuss);
  netz.setMatrixAt(2, fern);
  lichteBaeume(netz, fuss, ursprung);
  assert.equal(netz.count, 2);
  const m = new THREE.Matrix4(), ort = new THREE.Vector3();
  netz.getMatrixAt(0, m);
  assert.ok(m.getMaxScaleOnAxis() < 1.2, 'Nachwuchs statt Baum');
  ort.copy(fuss).applyMatrix4(m);
  assert.ok(ort.distanceTo(new THREE.Vector3(LICHTUNG.x - ursprung.x, 0, LICHTUNG.z + 5 - ursprung.z)) < 1e-3);
  netz.getMatrixAt(1, m);
  assert.ok(m.elements.every((v, i) => Math.abs(v - fern.elements[i]) < 1e-4));
});

test('D756: Wurzelstock, Bruchstamm und Stumpf liegen auf dem Boden, 4 bis 7 m neben dem Posten', () => {
  const liste = lichtungsholz((x, z) => x + z);
  assert.equal(liste.length, 3);
  for (const p of liste) {
    assert.ok(p.variante >= 0, 'Variante gibt es');
    assert.equal(p.position[1], p.position[0] + p.position[2]);
    const d = Math.hypot(p.position[0] - LICHTUNG.x, p.position[2] - LICHTUNG.z);
    assert.ok(d > 4 && d < 7, String(d));
  }
});
