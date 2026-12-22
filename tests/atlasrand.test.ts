import test from 'node:test';
import assert from 'node:assert/strict';
import { deckeAb, fuelleRand, mittel, ohneSchwarz, type Bild } from '../tools/atlasrand.js';

/** 64er-Atlas: ein drei Texel breiter grüner Halm auf Schwarz. */
function halm() {
  const b = 64, bild: Bild = { b, h: b, daten: new Float32Array(b * b * 3) }, maske = new Uint8Array(b * b);
  const u = [20, 0, 23, 0, 23, 64, 20, 0, 23, 64, 20, 64].map(v => v / b);
  deckeAb(maske, b, b, u);
  for (let y = 0; y < b; y++) for (let x = 20; x < 23; x++) bild.daten.set([.1, .12, .03], (y * b + x) * 3);
  ohneSchwarz(maske, b, b, i => bild.daten[i * 3 + 1]! < .003);
  return { bild, maske, b };
}

test('Leerraum im Atlas verdunkelt einen schmalen Halm in der Ferne, die Auffüllung behebt das', () => {
  const { bild, maske } = halm();
  assert.ok(mittel(bild, maske, 4)[1] < .06, 'ohne Auffüllung unter der Hälfte');
  fuelleRand(bild, maske);
  assert.ok(Math.abs(mittel(bild, maske, 4)[1] - .12) < 1e-3);
  assert.ok(bild.daten.every(v => v > 0), 'kein schwarzer Texel bleibt');
});

test('Innerhalb der Insel bleibt jeder Texel gleich', () => {
  const { bild, maske } = halm(), vorher = bild.daten.slice();
  fuelleRand(bild, maske);
  maske.forEach((m, i) => { if (m) for (let c = 0; c < 3; c++) assert.equal(bild.daten[i * 3 + c], vorher[i * 3 + c]); });
});

test('Winzige Dreiecke unter einem Texel werden trotzdem erfasst', () => {
  const maske = new Uint8Array(16);
  deckeAb(maske, 4, 4, [.51, .51, .52, .51, .51, .52]);
  assert.equal(maske[2 * 4 + 2], 1);
});
