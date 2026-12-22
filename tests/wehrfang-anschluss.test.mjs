import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wehrfangRueckweg } from '../tools/mess/wehrfang.mjs';

test('Vorzeitige Begegnung kehrt am tatsächlichen Haltepunkt auf die ergangene Spur um', () => {
  const hin = [[0, 0], [8, 0], [8, 8], [12, 8]];
  assert.deepEqual(wehrfangRueckweg(hin, [8, 3], 1), [[8, 3], [8, 0], [0, 0]]);
  assert.deepEqual(wehrfangRueckweg(hin, [8, 0], 1), [[8, 0], [0, 0]]);
  assert.throws(() => wehrfangRueckweg(hin, [8, 0], 4));
});
