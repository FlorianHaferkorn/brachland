/** D1806. Masten und Laternen werden je Form einmal gebaut und je Kachel kopiert. Jede Kachel behält gleiche, aber eigene Puffer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type * as THREE from 'three';
import { baueStrassenmobiliar, type Strassenmobiliar } from '../src/world/strassenmobiliar.js';

test('Jede Kachel bekommt gleiche Formen in eigenen Puffern', () => {
  const objekte: Strassenmobiliar[] = [];
  for (let i = 0; i < 60; i++) { const ort = { x: i * 7.3, z: i * -4.1, richtung: i * 31 % 360, verfall: .3 + .7 * (i % 11) / 10, gepflegt: i % 6 === 0, falllage: i % 4 ? undefined : { richtung: 40, neigung: .1 } };
    objekte.push(i % 3 === 0 ? { ...ort, art: 'laterne' } : i % 3 === 1 ? { ...ort, art: 'ortstafel', text: 'Milbing' } : i % 2 ? { ...ort, art: 'tempo', tempo: 30 } : { ...ort, art: 'strassenname', text: 'Am Steig' }); }
  const netze = () => { const b = baueStrassenmobiliar(objekte, () => 0, true, true); return { ...b, netze: b.gruppe.children as THREE.InstancedMesh[] }; };
  const a = netze(), abbild = a.netze.map(n => [n.name, ...Object.entries(n.geometry.attributes).map(([k, v]) => [k, v.itemSize, v.normalized, Array.from(v.array)]), Array.from(n.geometry.index!.array)]);
  assert.ok(a.netze.length >= 7, `Genug verschiedene Formen: ${a.netze.map(n => n.name)}`);
  const b = netze();
  for (const [i, n] of a.netze.entries()) for (const [k, v] of Object.entries(n.geometry.attributes)) assert.notEqual(v.array, b.netze[i].geometry.attributes[k].array, `${n.name}: ${k} gehört nur einer Kachel`);
  // Auch wer seine Kachel verändert und freigibt, lässt die nächste unberührt.
  for (const n of a.netze) for (const v of Object.values(n.geometry.attributes)) v.array.fill(7); a.freigeben();
  const c = netze(), noch = c.netze.map(n => [n.name, ...Object.entries(n.geometry.attributes).map(([k, v]) => [k, v.itemSize, v.normalized, Array.from(v.array)]), Array.from(n.geometry.index!.array)]);
  assert.deepEqual(noch, abbild); b.freigeben(); c.freigeben();
});
