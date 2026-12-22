import assert from 'node:assert/strict';
import test from 'node:test';
import { Color } from 'three';
import { baueWinkeldach, DACH_REICHWEITE, ueberhang, zerlegeGrundriss } from '../src/world/winkeldach.js';

const L: [number, number][] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 28], [0, 28], [0, 0]];
const wand = new Color(), deckung = new Color(), untersicht = new Color(), stirn = new Color();

test('D752: ein Winkelhaus zerfällt in zwei Flügel, ein Rechteck bleibt eines', () => {
  assert.equal(zerlegeGrundriss([[0, 0], [20, 0], [20, 9], [0, 9], [0, 0]]).length, 1);
  const f = zerlegeGrundriss(L);
  assert.equal(f.length, 2);
  assert.notEqual(f[0].laengsU, f[1].laengsU, 'Die Firste stehen quer zueinander');
  assert.ok(f[1].innenA || f[1].innenB);
  // Der zweite Flügel läuft bis unter den First des ersten.
  assert.ok(f.every(r => r.u1 <= 30 && r.v1 <= 28));
});

test('D752: das Dach folgt dem Grundriss, Wand und Dach schließen aneinander', () => {
  assert.ok(ueberhang({ u0: 0, u1: 30, v0: 0, v1: 28 }, L) > 10, 'Das alte Rechteck hing weit über');
  const punkte: { u: number; v: number; y: number; farbe: Color }[] = [];
  const hoehe = baueWinkeldach(L, zerlegeGrundriss(L), { traufe: 6, first: 9, neigung: () => .4, ueber: 1, ueberGiebel: 1.8, dick: .2, walm: false, flach: false },
    (u, v) => [u, v], (a, b, c, d, farbe) => { for (const p of [a, b, c, d]) punkte.push({ u: p[0], y: p[1], v: p[2], farbe }); },
    { deckung, untersicht, stirn, wand });
  for (const p of punkte) {
    assert.ok(Number.isFinite(p.u + p.v + p.y));
    assert.ok(ueberhang({ u0: p.u, u1: p.u, v0: p.v, v1: p.v }, L) < DACH_REICHWEITE, `${p.u}/${p.v} ragt zu weit hinaus`);
    assert.ok(p.y >= 5.99 && p.y <= 9.21);
  }
  // Über jedem Punkt des Hauses liegt Dach, und die Wand reicht nirgends darüber.
  for (let u = .5; u < 30; u++) for (let v = .5; v < 28; v++)
    if (v < 10 || u < 10) assert.ok(hoehe(u, v) > 6.2, `Loch bei ${u}/${v}`);
  for (const p of punkte) if (p.farbe === wand) assert.ok(p.y <= hoehe(p.u, p.v) + .15 || p.y === 6);
});
