import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ShaderChunk, ShaderLib } from 'three';
import { meldeOrtsraum, mitDurchlicht, ortsnaehe } from '../src/world/ortlicht.js';

test('Durchlicht greift in die direkte Beleuchtung von three.js und hebt die Halmnormale an', () => {
  const vorher = ShaderLib.physical.fragmentShader, nachher = mitDurchlicht(vorher);
  // Ein three.js-Wechsel darf die Ersetzung nicht still verlieren.
  assert.equal(nachher.split('saturate(-dot(geometryNormal, directLight.direction))').length, 2);
  assert.equal(nachher.split('normal = normalize(normal + .85').length, 2);
  assert.ok(!nachher.includes('#include <lights_physical_pars_fragment>'));
  // Das Original bleibt für alle anderen Materialien unverändert.
  assert.ok(!ShaderChunk.lights_physical_pars_fragment.includes('geometryNormal, directLight.direction)) * directLight.color'));
  assert.equal(ShaderLib.physical.fragmentShader, vorher);
});

test('Ein Blatt gibt nie mehr Licht ab, als auf es fällt', () => {
  const faktor = /diffuseBRDF \* vec3\(([^)]+)\)/.exec(mitDurchlicht(ShaderLib.physical.fragmentShader))![1]!.split(',').map(Number);
  assert.equal(faktor.length, 3);
  // Rückwurf plus Durchlass bleibt für Albedo bis 0,5 unter 1.
  for (const f of faktor) assert.ok(f > 0 && .5 * (1 + f) <= 1);
  assert.ok(faktor[1]! > faktor[0]! && faktor[0]! > faktor[2]!, 'durchscheinendes Laub ist gelbgrün');
});

test('Verdeckung im Schlussbild: im Raum des Ortslichts zurückgenommen, nach 12 m wie sonst', () => {
  const ab = meldeOrtsraum(new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 5, 10)));
  assert.equal(ortsnaehe(new THREE.Vector3(5, 2, 5)), 1);
  assert.equal(ortsnaehe(new THREE.Vector3(16, 2, 5)), .5);
  assert.equal(ortsnaehe(new THREE.Vector3(30, 2, 5)), 0);
  ab();
  assert.equal(ortsnaehe(new THREE.Vector3(5, 2, 5)), 0);
});
