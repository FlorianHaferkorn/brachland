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
  assert.deepEqual(kartenwissen({}, region, 470), { zeichnungen: [], pegel: [] });
  assert.deepEqual(kartenwissen({ 'flurkarte-west': 1, pegelbuch: 1 }, { id: 'fahlmoos' }, 470), { zeichnungen: [], pegel: [] });
});

test('Jedes Blatt bringt seine Zeichnung und seine Zeile in der Legende', () => {
  const w = kartenwissen({ 'flurkarte-west': 1, pegelbuch: 1 }, region, 480);
  assert.deepEqual(w.pegel, [499, 494, 489, 484]);
  assert.deepEqual(wissenslegende(w).map(l => l.text), ['alter Almweg', 'Wasserstand 499 m, darunter alle 5 m']);
});

test('Der Almweg liegt auf den Wegen der Welt und endet am Oberstollen, das Kreuz auf dem Weg', () => {
  const { linie, kreuz } = ZEICHNUNGEN.find(z => z.gegenstand === 'flurkarte-west')!;
  const name = (p: readonly number[]) => p.map(v => v.toFixed(6)).join(), netz = new Set(welt.wege.flatMap(w => w.punkte.map(name)));
  assert.equal(linie.filter(p => !netz.has(name(p))).length, 0);
  assert.ok(meter(linie.at(-1)!, lies('content/fragmente/oberstollen.json').ort) < 10);
  assert.ok(linie.some(p => name(p) === name(kreuz!)));
});

test('Die Höhenlinie trennt trocken von nass', () => {
  // Ein Loch in der Mitte: vier Strecken als Raute um die Zelle, auf halber Höhe.
  assert.equal(hoehenlinie([[2, 2, 2], [2, 0, 2], [2, 2, 2]], 1).length, 4);
  assert.deepEqual(hoehenlinie([[0, 2], [0, 2]], 1), [[.5, 0, .5, 1]]);
  assert.deepEqual(hoehenlinie([[2, 2], [2, 2]], 1), []);
  const enklave = region.enklave.ort, linien = hoehenlinie(welt.hoehen, region.flutlinie), n = welt.hoehen.length;
  assert.ok(linien.length > 500);
  const [sued, west, nord, ost] = welt.bbox, zeile = Math.floor((nord - enklave[0]) / (nord - sued) * n), spalte = Math.floor((enklave[1] - west) / (ost - west) * n);
  assert.ok(welt.hoehen[zeile][spalte] > region.flutlinie, 'Brannburg liegt trocken');
});
