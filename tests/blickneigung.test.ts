import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { neigeBlick, neuerBlick, NEIGUNG_START } from '../src/spieler/blickneigung.js';
import { giltIn } from '../src/spieler/eingabe.js';

const ruhe = { neigDelta: 0, neigRate: 0, drehDelta: 0, drehRate: 0 };

test('Ein kurzer Mauszug zählt auch bei Zielbindung nur einmal', () => {
  const b = neuerBlick(), e = { ...ruhe, neigDelta: -0.05 };
  for (let i = 0; i < 180; i++) neigeBlick(b, e, 1 / 60, false);
  assert.equal(e.neigDelta, 0);
  assert.equal(b.winkel, NEIGUNG_START - 0.05);
});

test('Zieltaste zentriert im Stand und im Gefecht. Freies Umschauen hat Vorrang.', () => {
  assert.ok(giltIn('zielen', 'welt') && giltIn('zielen', 'kampf_ziel'));
  const b = neuerBlick();
  neigeBlick(b, { ...ruhe, neigDelta: -2 }, 0.01, false);
  assert.equal(b.winkel, -0.3);
  b.rueckkehr = 'taste';
  neigeBlick(b, ruhe, 0.04, false);
  assert.ok(b.winkel > -0.3 && b.winkel < 0);
  const anfang = b.winkel;
  neigeBlick(b, { ...ruhe, neigRate: 1 }, 0.04, false);
  assert.equal(b.winkel, anfang + 0.04);
  assert.equal(b.rueckkehr, null);
  b.rueckkehr = 'taste';
  for (let i = 0; i < 60; i++) neigeBlick(b, ruhe, 1 / 60, false);
  assert.equal(b.winkel, NEIGUNG_START);
});

test('Laufen fängt extreme Neigung erst nach der Schonzeit ab und lässt normale Wahl stehen', () => {
  for (const hz of [30, 60, 120]) {
    const b = neuerBlick();
    for (const winkel of [-0.30, 1.05, 0.52]) {
      neigeBlick(b, { ...ruhe, neigDelta: winkel - b.winkel }, 1 / hz, true);
      for (let i = 0; i < hz / 2; i++) neigeBlick(b, ruhe, 1 / hz, true);
      assert.ok(Math.abs(b.winkel - winkel) < 1e-8);
      for (let i = 0; i < 3 * hz; i++) neigeBlick(b, ruhe, 1 / hz, true);
      assert.equal(b.winkel, winkel === 0.52 ? 0.52 : NEIGUNG_START);
    }
  }
});
