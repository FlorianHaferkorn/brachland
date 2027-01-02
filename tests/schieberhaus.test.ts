/** D1786: zwei Türen, zwei Gründe. Nur mit beiden Schaltern. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { huetteOffen, kammerOffen, nimmSchluessel, SCHIEBERHAUS, SCHIEBERHAUS_AN, schieberhausAn, schluesselLiegt } from '../src/spiel/schieberhaus.js';
import { Gegenstand } from '../src/data/schema.js';

const ware = Gegenstand.parse(JSON.parse(readFileSync('content/gegenstaende/schluessel-schieberhaus.json', 'utf8'))), waren = new Map([[ware.id, ware]]);
const stand = (regenten: string[], fragmente: string[] = ['stauwehr'], beutel: Record<string, number> = {}, funde: string[] = []) => ({ regenten, fragmente, beutel, funde });

test('Vorgabe aus, ein Schalter allein öffnet nichts und gibt keinen Schlüssel', () => {
  assert.equal(SCHIEBERHAUS_AN, false);
  for (const [lohn, wehr] of [[false, false], [true, false], [false, true]] as const) {
    const an = schieberhausAn(lohn, wehr), s = stand(['flussvater']);
    assert.equal(an, false); assert.equal(huetteOffen(s, an), false); assert.equal(kammerOffen(s, an), false);
    assert.equal(schluesselLiegt(s, an), false); assert.equal(nimmSchluessel(s, waren, an), null);
  }
  assert.equal(schieberhausAn(true, true), true);
});

test('Vor dem Sieg ist abgesperrt, auch mit Schlüssel im Beutel; der Hinweis steht wörtlich da', () => {
  const s = stand([], ['stauwehr'], { [ware.id]: 1 });
  assert.equal(huetteOffen(s, true), false); assert.equal(kammerOffen(s, true), false); assert.equal(schluesselLiegt(stand([]), true), false);
  assert.equal(SCHIEBERHAUS.zu.text, 'Abgesperrt. Das Schloss trägt die Nummer 3 und braucht einen Vierkantschlüssel.');
});

test('Der gespeicherte Sieg öffnet beide Türen, auch in alten Ständen ohne Schlüssel', () => {
  const s = { regenten: ['flussvater'], fragmente: [], beutel: {} };
  assert.equal(huetteOffen(s, true), true); assert.equal(kammerOffen(s, true), true);
  assert.equal(huetteOffen(stand(['ein-anderer']), true), false);
});

test('Der Schlüssel kommt mit dem Fund am Stauwehr, genau einmal', () => {
  assert.equal(schluesselLiegt(stand(['flussvater'], []), true), true);
  assert.equal(nimmSchluessel(stand(['flussvater'], []), waren, true), null, 'ungelesen bleibt er liegen');
  const s = stand(['flussvater'], ['stauwehr'], {}, ['stauwehr']), n = nimmSchluessel(s, waren, true)!;
  assert.deepEqual(n.genommen, { [ware.id]: 1 });
  assert.equal(schluesselLiegt({ ...s, ...n.stand }, true), false);
  assert.equal(nimmSchluessel({ ...s, ...n.stand }, waren, true), null);
  assert.equal(schluesselLiegt({ ...s, ...n.stand, beutel: {} }, true), false, 'die Quittung hält auch ohne Beutel');
});

test('Der Gegenstand passt zur Tür', () => {
  assert.equal(ware.id, SCHIEBERHAUS.schluessel);
  assert.ok(ware.wirkung.art === 'zugang' && ware.wirkung.oeffnet === SCHIEBERHAUS.id);
});
