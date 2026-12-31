/** D916: Flurkarte und Pegelbuch in der Karte des Feldbuchs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hoehenlinie, kartenwissen, wissenslegende, ZEICHNUNGEN } from '../src/ui/kartenwissen.js';
import { entpackeWelt } from '../src/world/osm.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const region = lies('content/regions/oental.json'), welt = entpackeWelt(lies('public/world/oental.json').welt);
const meter = (a: readonly number[], b: readonly number[]) => Math.hypot((a[0] - b[0]) * 111_320, (a[1] - b[1]) * 111_320 * Math.cos(a[0] * Math.PI / 180));

test('Ohne Blatt im Beutel bleibt die Karte, wie sie war', () => {
  assert.deepEqual(kartenwissen({}, region), { zeichnungen: [] });
  assert.deepEqual(kartenwissen({ 'flurkarte-west': 1, pegelbuch: 1 }, { id: 'fahlmoos' }), { zeichnungen: [] });
});

test('Jedes Blatt bringt seine Zeichnung und seine Zeile in der Legende', () => {
  const w = kartenwissen({ 'flurkarte-west': 1, pegelbuch: 1 }, region);
  assert.deepEqual(wissenslegende(w).map(l => l.text), ['alter Almweg', 'Wasser hinter dem Wehr']);
});

test('Der Almweg liegt auf den Wegen der Welt und endet am Oberstollen, das Kreuz auf dem Weg', () => {
  const { linie, kreuz } = ZEICHNUNGEN.find(z => z.gegenstand === 'flurkarte-west')!;
  const name = (p: readonly number[]) => p.map(v => v.toFixed(6)).join(), netz = new Set(welt.wege.flatMap(w => w.punkte.map(name)));
  assert.equal(linie.filter(p => !netz.has(name(p))).length, 0);
  assert.ok(meter(linie.at(-1)!, lies('content/fragmente/oberstollen.json').ort) < 10);
  assert.ok(linie.some(p => name(p) === name(kreuz!)));
});

test('D1772: Das Pegelbuch zeichnet nur das Wasser hinter dem Wehr, Stadt und altes Dorf bleiben trocken', () => {
  const { linie } = ZEICHNUNGEN.find(z => z.gegenstand === 'pegelbuch')!;
  assert.deepEqual(linie[0], linie.at(-1), 'geschlossener Umriss');
  const wehr = lies('content/fragmente/stauwehr.json').ort as number[];
  // Der Förchenbach fließt hier nach Osten: Der Stau reicht vom Wehr nach Westen, nicht bachabwärts.
  assert.ok(linie.every(p => p[1] < wehr[1] + .0004 && meter(p, wehr) < 400));
  for (const f of ['kirchturm', 'tuer-im-schlamm', 'alter-tresen'])
    assert.ok(linie.every(p => meter(p, lies(`content/fragmente/${f}.json`).ort) > 250), f);
});

test('Die Höhenlinie trennt hoch von tief', () => {
  // Ein Loch in der Mitte: vier Strecken als Raute um die Zelle, auf halber Höhe.
  assert.equal(hoehenlinie([[2, 2, 2], [2, 0, 2], [2, 2, 2]], 1).length, 4);
  assert.deepEqual(hoehenlinie([[0, 2], [0, 2]], 1), [[.5, 0, .5, 1]]);
  assert.deepEqual(hoehenlinie([[2, 2], [2, 2]], 1), []);
});
