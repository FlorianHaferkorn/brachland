/** Bergwiese (D1461): Bestand und Netze ohne Darstellung. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Krautstandort } from '../src/world/hofkraut.js';
import { bestandsanteil, WIESE_WEIT, WIESENARTEN, wieseInZelle, type Wiesenpflanze } from '../src/world/bergwiese.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import { wiesennetz } from '../src/world/bergwiesenbau.js';

const wiese: Krautstandort = { hoehe: () => 5, biom: () => 'wiese', aufgabe: () => 1, wandabstand: () => 99, belegt: () => false };
const feld = (ort: Krautstandort, r = 40): Wiesenpflanze[] => { const l: Wiesenpflanze[] = []; for (let i = -r; i < r; i++) for (let j = -r; j < r; j++) { const p = wieseInZelle(i, j, ort); if (p) l.push(p); } return l; };

test('derselbe Fleck trägt immer denselben Bestand, jede Art kommt vor', () => {
  const a = feld(wiese, 90); assert.deepEqual(a, feld(wiese, 90));
  WIESENARTEN.forEach((n, k) => assert.ok(a.some(p => p.art === k), n));
});
test('Überständer lassen Lücken und stehen nicht auf jeder Zelle', () => {
  const je = feld(wiese, 90).length / 180 ** 2; assert.ok(je > .15 && je < .75, String(je));
});
test('Weg, Wasser, Wald und gemähte Flächen bleiben frei oder dünn', () => {
  assert.equal(feld({ ...wiese, belegt: () => true }).length, 0);
  assert.equal(feld({ ...wiese, biom: () => 'wald' }).length, 0);
  assert.ok(feld({ ...wiese, belegt: x => Math.abs(x) < 1 }).every(p => Math.abs(p.x) >= 1.1));
  assert.ok(feld({ ...wiese, aufgabe: () => 0 }).length < .5 * feld(wiese).length);
});
test('Blüten stehen in Gruppen: Nachbarn sind öfter von derselben Art als im Mittel', () => {
  const b = feld(wiese, 90).filter(p => p.art > 1), gleich = (p: Wiesenpflanze) => { const n = b.filter(q => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 1.5); return n.length ? n.filter(q => q.art === p.art).length / n.length : NaN; };
  const w = b.slice(0, 400).map(gleich).filter(v => !Number.isNaN(v)); assert.ok(w.reduce((s, v) => s + v, 0) / w.length > .55);
});
test('Pflanzen haben natürliches Maß, das ferne Netz ist leichter', () => {
  for (const art of WIESENARTEN) {
    const nah = wiesennetz(art, 7, false), fern = wiesennetz(art, 7, true); nah.computeBoundingBox();
    const h = nah.boundingBox!.max.y; assert.ok(h > .15 && h < 1.05, `${art} ${h}`); assert.ok(nah.boundingBox!.min.y > -.05);
    assert.ok(fern.index!.count < .65 * nah.index!.count, art); assert.ok(nah.index!.count / 3 < 1000, art); assert.equal(nah.getAttribute('quer').count, nah.getAttribute('position').count);
  }
});
test('Der Bestand lichtet sich zum Rand hin stetig', () => {
  let vor = 1; for (let r = 0; r <= WIESE_WEIT; r++) { const a = bestandsanteil(r); assert.ok(a <= vor && vor - a < .08); vor = a; }
  assert.equal(bestandsanteil(5), 1); assert.ok(bestandsanteil(WIESE_WEIT) < .25);
});

test('D1441: Auf der Bergwiese stehen Rispen über der Duckhöhe', () => {
  const art = WIESENARTEN.indexOf('rispe'), g = wiesennetz('rispe', 1461 + art, false);
  g.computeBoundingBox();
  assert.ok(feld(wiese).some(p => p.art === art && g.boundingBox!.max.y * p.mass - .015 > BEWEGUNG.schleichen.hoehe));
});
