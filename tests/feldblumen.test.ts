/** D1085: Feldblumen in wirklichem Maß, zwei Stufen mit gleichem Umriss. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { FELDBLUMEN, feldblumeGeometrie } from '../src/world/feldblumen.js';
import { VARIANTEN } from '../src/world/props.js';

test('Zu jeder Blumenvariante gehört eine Art', () => assert.equal(FELDBLUMEN.length, VARIANTEN.blume.length));

for (const [i, art] of FELDBLUMEN.entries()) test(`${art.name}: Höhe, Netz und Kosten`, () => {
  const fein = feldblumeGeometrie(i, true), fern = feldblumeGeometrie(i, false);
  for (const g of [fein, fern]) {
    for (const name of ['position', 'normal', 'color', 'aWind']) {
      const a = g.getAttribute(name);
      assert.equal(a.count, g.getAttribute('position').count, name);
      assert.ok([...a.array].every(Number.isFinite), name);
    }
    const n = g.getAttribute('normal');
    for (let k = 0; k < n.count; k++) assert.ok(Math.abs(Math.hypot(n.getX(k), n.getY(k), n.getZ(k)) - 1) < 1e-3, 'Normale');
    const b = g.boundingBox!, soll = VARIANTEN.blume[i].hoehe;
    assert.ok(b.max.y > soll * .85 && b.max.y < soll * 1.15, `Höhe ${b.max.y} statt ${soll}`);
    assert.ok(b.min.y > -.03, 'Blätter reichen nicht tief in den Boden');
    assert.ok(b.max.x - b.min.x < .30 && b.max.z - b.min.z < .30, 'schmaler Horst');
  }
  const dreiecke = (g: typeof fein) => g.getAttribute('position').count / 3;
  assert.ok(dreiecke(fein) <= 4200, `${dreiecke(fein)} Dreiecke nah`);
  assert.ok(dreiecke(fern) <= 800 && dreiecke(fern) < dreiecke(fein) / 2, `${dreiecke(fern)} Dreiecke fern`);
  assert.ok(fein.boundingBox!.max.distanceTo(fern.boundingBox!.max) < .03, 'Beim Stufenwechsel springt die Pflanze nicht');
  assert.equal(feldblumeGeometrie(i, true), fein, 'geteilte Geometrie');
});
