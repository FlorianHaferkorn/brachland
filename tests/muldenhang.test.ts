import assert from 'node:assert/strict';
import test from 'node:test';
import { MULDE, muldenhang } from '../src/world/muldenhang.js';

test('D755: Der Hang ist verbuscht, die Mulde bleibt frei', () => {
  const hang = muldenhang(x => -x / 2);
  const strauch = hang.filter(p => p.art === 'busch'), buche = hang.filter(p => p.art === 'laubbaum');
  assert.ok(strauch.length > 90 && strauch.length < 240, `${strauch.length} Sträucher`);
  assert.ok(buche.length > 15 && buche.length < 60, `${buche.length} Buchen`);
  for (const p of hang) {
    const [x, y, z] = p.position;
    assert.ok(Math.hypot(x - MULDE.x, z - MULDE.z) >= MULDE.frei);
    assert.ok(Math.abs(y + x / 2) < .06, 'steht am Boden');
    assert.ok(p.skalierung > 0 && Number.isFinite(p.skalierung));
  }
  assert.deepEqual(muldenhang(x => -x / 2), hang, 'gleicher Seed, gleicher Hang');
  assert.equal(muldenhang(() => 0, () => false).length, 0, 'Sperren gelten');
});
