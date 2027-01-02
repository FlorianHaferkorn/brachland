/** D1842 · Regeln der Liste offener Stellen und Sperre: ?kimodo=1 wird nicht Vorgabe, solange dort etwas offen ist. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { offeneStellen, SPIELRAUM, type Offen } from './offeneStellen.js';
import liste from './kimodo-offen.json';
import { aufnahmewahl } from '../src/spieler/aufnahmen.js';
import { absprungAusAdresse, BEWEGUNG, renntempoAusAdresse } from '../src/spieler/tempo.js';

const o: Offen = { stelle: 'Knie', gruppe: 'Vorgabe', wert: 10, grenze: 6, grund: 'Probe', ledger: 'D1842' };
const lauf = (l: Offen[], ...werte: [string, number, number][]) => () => {
  const p = offeneStellen(l); for (const w of werte) p.hoechstens(...w); return p.abschluss();
};
assert.equal(lauf([])(), 0);
assert.equal(lauf([], ['Knie', 6, 6])(), 0);
assert.throws(lauf([], ['Knie', 6.01, 6]), /nicht gelistet/);
assert.equal(lauf([o], ['Knie', 10 * SPIELRAUM, 6])(), 1);
assert.equal(lauf([o], ['Knie', 2, 6], ['Knie', 9, 6])(), 1, 'Der schlechteste Wert zählt');
assert.throws(lauf([o], ['Knie', 10.31, 6]), /schlechter/);
assert.throws(lauf([o], ['Knie', 6, 6]), /von der Liste nehmen/);
assert.throws(lauf([o], ['Knie', 9, 7]), /Grenze geändert/);
assert.throws(lauf([o]), /nicht gemessen/);
assert.throws(lauf([o, o]), /doppelt/);
assert.throws(lauf([o], ['Knie', NaN, 6]), /ohne Messwert/);

const offen = liste as Offen[];
for (const e of offen) {
  assert.deepEqual(Object.keys(e).sort(), ['gruppe', 'grenze', 'grund', 'ledger', 'stelle', 'wert'].sort());
  assert.ok(['Vorgabe', 'Kleidung'].includes(e.gruppe) && e.wert > e.grenze && e.grund.length > 10 && /^D\d+$/.test(e.ledger), e.stelle);
}
const sperre = offen.filter(e => e.gruppe === 'Vorgabe').length;
if (sperre) {
  assert.equal(aufnahmewahl('').KIMODO, false, 'Kimodo ist Vorgabe, obwohl Stellen offen sind');
  assert.equal(renntempoAusAdresse(''), BEWEGUNG.laufen.rennen.standard);
  assert.equal(absprungAusAdresse(''), BEWEGUNG.sprung.standard);
  // Jede Abfrage des Schalters verlangt ausdrücklich die 1.
  let abfragen = 0;
  for (const datei of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(datei)) continue;
    for (const [treffer] of readFileSync('src/' + datei, 'utf8').matchAll(/get\(['"]kimodo['"]\)[^;,\n]{0,12}/g)) {
      abfragen++; assert.match(treffer, /^get\('kimodo'\) === '1'/, datei);
    }
  }
  assert.ok(abfragen >= 4, 'Schalterabfragen nicht gefunden');
}
console.log(`Liste offener Stellen: ${offen.length} offen, davon ${sperre} gegen die Vorgabe`);
