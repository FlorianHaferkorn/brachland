/** D843: Der Flussvater liegt längs im Bach, Kopf gegen die Strömung, auch wenn der Regentenort am Ufer steht. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { wehrlager } from '../src/world/wehrlager.js';

test('Wehrlager: längs im Bett, Mitte des Bachs, Kopf bergauf', () => {
  for (const grad of [0, 35, 80, 140, 200, 310]) {
    const w = grad * Math.PI / 180, ax = Math.sin(w), az = Math.cos(w);   // Fliessrichtung
    const hoehe = (x: number, z: number) => {
      const laengs = (x - 50) * ax + (z - 20) * az, quer = Math.abs((x - 50) * az - (z - 20) * ax);
      return 10 - .01 * laengs + Math.min(1.6, Math.max(0, quer - 1.6) * .9);
    };
    const l = wehrlager(hoehe, 50 + az * 1.8, 20 - ax * 1.8);
    const versatz = Math.abs((l.x - 50) * az - (l.z - 20) * ax);
    assert(versatz < .75, `${grad}°: ${versatz.toFixed(2)} m neben der Bachmitte`);
    // Schwanz (+Z des Tiers) zeigt mit der Strömung.
    assert(Math.sin(l.drehung) * ax + Math.cos(l.drehung) * az > .985, `${grad}°: Drehung ${(l.drehung * 57.3).toFixed(0)}°`);
  }
});
