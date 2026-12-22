/** D844: Der Wolf weicht vor der Magd genau drei Schritte, behält sie im Blick und richtet sich erst auf, wenn sie geht. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baueZurueckweichen, WOLF_WEICHT } from '../src/world/zurueckweichen.js';

const dt = 1 / 60, blick = (l: { x: number; z: number; kurs: number }, p: { x: number; z: number }) => (-(p.x - l.x) * Math.sin(l.kurs) - (p.z - l.z) * Math.cos(l.kurs)) / Math.hypot(p.x - l.x, p.z - l.z);
const lage = () => ({ x: 0, y: 0, z: 0, kurs: 2 });

test('drei Schritte zurück, zwischen den Schritten steht er, der Blick bleibt auf ihr', () => {
  const w = baueZurueckweichen(WOLF_WEICHT), l = lage(), magd = { x: 0, z: -6 };
  for (let i = 0; i < 60; i++) assert.equal(w.rueck(l, magd, dt), false);
  assert.deepEqual(l, lage()); magd.z = -4;
  let halte = 0, ging = false, laengster = 0;
  for (let i = 0; i < 240; i++) { const z = l.z; assert.equal(w.rueck(l, magd, dt), true); const geht = l.z !== z; if (ging && !geht) halte++; ging = geht; laengster = Math.max(laengster, Math.abs(l.z - z) / dt); }
  assert.equal(halte, 3); assert(Math.abs(l.z - 3 * WOLF_WEICHT.weite) < 1e-6, String(l.z)); assert(Math.abs(l.x) < 1e-6);
  assert(laengster <= WOLF_WEICHT.tempo + 1e-6); assert(blick(l, magd) > .999);
  assert.equal(w.rueck(l, { x: 0, z: -12 }, dt), false);
});
test('geht sie ihm nach, weicht er erneut; ohne Platz dahinter weicht er schräg aus oder bleibt geduckt stehen', () => {
  const w = baueZurueckweichen(WOLF_WEICHT), l = lage(), magd = { x: 0, z: -4 };
  for (let i = 0; i < 240; i++) w.rueck(l, magd, dt);
  const erst = l.z; magd.z = l.z - 2; for (let i = 0; i < 240; i++) w.rueck(l, magd, dt); assert(l.z > erst + .8);
  const eng = lage(), an = baueZurueckweichen(WOLF_WEICHT, (_, z) => z < .25); for (let i = 0; i < 240; i++) an.rueck(eng, { x: 0, z: -4 }, dt); assert(eng.z < .25 && Math.abs(eng.x) > .1, JSON.stringify(eng));
  const zu = lage(), fest = baueZurueckweichen(WOLF_WEICHT, () => false); let geduckt = false; for (let i = 0; i < 240; i++) geduckt = fest.rueck(zu, { x: 0, z: -4 }, dt); assert(geduckt && zu.x === 0 && zu.z === 0);
});
