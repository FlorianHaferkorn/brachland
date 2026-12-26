import assert from 'node:assert/strict';
import test from 'node:test';
import { hebungAmHaussitz, trockenerHausrand, ueberdeckung } from '../src/world/haussitz.js';

const a = [0, 0] as const, b = [5, 0] as const;
const frei = () => true;
test('EG-Fenster und Schwelle prüfen beide seitlichen Kanten und den jeweiligen Vorbereich', () => {
  const boden = (x: number, z: number) => 4 + x + Math.abs(z);
  const q = { x: 0, z: 0, nx: 1, nz: 0, halb: .5, y: 4 };
  assert.ok(Math.abs(ueberdeckung({ ...q, art: 'tuer' }, boden) - 1.22) < 1e-9);
  assert.ok(Math.abs(ueberdeckung({ ...q, art: 'fenster' }, boden) - .8) < 1e-9);
});
test('eine durchgehend eingegrabene Schwelle folgt dem vorhandenen Antritt', () => {
  const antritt = () => .6;
  assert.equal(hebungAmHaussitz(a, b, 1.05, .02, 2.5, antritt, () => .59, frei), .58);
});

test('eine Geländestufe, Fernlücke oder wenig Fundamentreserve begrenzen die Hebung', () => {
  const antritt = () => .6;
  assert.equal(hebungAmHaussitz(a, b, 1.05, .02, 2.5, x => x > 2.5 ? .3 : .6, antritt, frei), 0);
  assert.equal(hebungAmHaussitz(a, b, 1.05, .02, 2.5, antritt, () => .3, frei), 0);
  assert.equal(hebungAmHaussitz(a, b, 1.05, .02, .5, antritt, antritt, frei), 0);
});

test('eine blockierte Annäherung oder niedrige Überdeckung bleibt unverändert', () => {
  const antritt = () => .6;
  assert.equal(hebungAmHaussitz(a, b, 1.05, .02, 2.5, antritt, antritt, (_x, z) => z > -1), 0);
  assert.equal(hebungAmHaussitz(a, b, 1.05, .38, 2.5, antritt, antritt, frei), 0);
});


test('ein kartierter Bach am gegenüberliegenden Hausrand hält den Haussitz fest', () => {
  const ring = [a, b, [5, 3], [0, 3], a] as const;
  assert.equal(trockenerHausrand(ring, () => 0), true);
  assert.equal(trockenerHausrand(ring, (x, z) => x > 2 && x < 3 && z >= 3.3 ? .4 : 0), false);
});
