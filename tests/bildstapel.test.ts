import assert from 'node:assert/strict';
import { baueBildstapel, GEDULD, liesStapel } from '../src/world/bildstapel.js';

assert.deepEqual([null, '', '0', '-1', 'x', '1.5', '2'].map(liesStapel), [0, 0, 0, 0, 0, 0, 2]);

const fertig = new Set<object>(), geloescht: object[] = [], alle: object[] = [];
const gl = {
  SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
  fenceSync: () => { const s = {}; alle.push(s); return s as WebGLSync; },
  getSyncParameter: (s: WebGLSync) => fertig.has(s) ? 3 : 4,
  deleteSync: (s: WebGLSync | null) => { geloescht.push(s!); },
} as unknown as Parameters<typeof baueBildstapel>[0];
let jetzt = 1000;
const stapel = baueBildstapel(gl, 2, () => jetzt);
assert(stapel.frei()); stapel.merke();
assert(stapel.frei(), 'ein Bild unterwegs lässt das zweite zu'); stapel.merke();
assert(!stapel.frei(), 'zwei Bilder unterwegs halten das dritte zurück');
fertig.add(alle[0]);
assert(stapel.frei()); stapel.merke();
assert.deepEqual(geloescht, [alle[0]]);
// Meldet die Grafikkarte nie etwas, steht das Spiel nicht still.
for (let i = 0; i < 1000; i++) assert(!stapel.frei(), 'viele Takte in kurzer Zeit zählen nicht');
jetzt += GEDULD;
assert(stapel.frei());
assert.equal(geloescht.length, 3);
console.log('bildstapel: ok');
