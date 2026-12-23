import assert from 'node:assert/strict';
import test from 'node:test';
import { netzbild, NETZMITTEL } from '../src/world/uferlicht.js';

test('D757: Die Kaustik verteilt das Sonnenlicht nur um, im Mittel kommt gleich viel an', () => {
  for (const t of [0, 7.3, 41]) {
    let summe = 0, n = 0;
    for (let i = 0; i < 500; i++) for (let j = 0; j < 500; j++) { summe += netzbild(i * .057, j * .061, t); n++; }
    assert.ok(Math.abs(summe / n / NETZMITTEL - 1) < .04, `t=${t}: ${summe / n}`);
  }
});
