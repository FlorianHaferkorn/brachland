/** D801: Welche Enden offenstehen — Regel, echte Daten und beide Wege durch beide Regionen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Enden } from '../src/data/schema.js';
import { endenAktiv, endenImAschefeld, endenlage, entscheidungReif, noetigeFaeden } from '../src/spiel/enden.js';
import type { Weltstand } from '../src/spiel/wanderfiguren.js';

const enden = Enden.parse(JSON.parse(readFileSync('content/enden.json', 'utf8')));
const beide = ['flussvater', 'brutmutter'];
const stand = (zusatz: Partial<Weltstand>): Weltstand =>
  ({ fragmente: [], regenten: beide, geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], ...zusatz });
const offen = (w: Weltstand, anteil?: (r: string) => number) =>
  endenlage(enden, w, anteil).filter(l => l.offen).map(l => l.ende.id).sort();
const abgeholt = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, 'abgeholt']));

test('Vorgabe aus, Schalter öffnet und schließt', () => {
  assert.equal(enden.aktiv, false, 'A-59 ist offen');
  assert(!endenAktiv(enden, '') && endenAktiv(enden, '?enden=1') && !endenAktiv({ aktiv: true }, '?enden=0'));
});

test('Schwelle: zwei von zwei, drei von fünf, nie null', () => {
  assert.equal(noetigeFaeden(enden, 2), 2);
  assert.equal(noetigeFaeden(enden, 5), 3);
  assert.equal(noetigeFaeden({ mindestAnteil: .01 }, 5), 1);
});

test('Vor beiden Regenten ist nichts zu entscheiden', () => {
  const w = stand({ regenten: ['flussvater'], auftraege: abgeholt('die-letzte-kerbe', 'der-graben-zieht-nicht') });
  assert(!entscheidungReif(enden, w));
  assert.deepEqual(offen(w), []);
});

test('Besiegen ohne Heilung: Zurückdrehen und Übernehmen', () =>
  assert.deepEqual(offen(stand({ besiegt: beide.map(r => 'regent:' + r) })), ['uebernehmen', 'zurueckdrehen']));

test('Heilen mit wenigen Eingriffen: Vollenden', () =>
  assert.deepEqual(offen(stand({ geheilt: beide })), ['vollenden']));

test('Gemischt geheilt und besiegt: ohne Zweitweg steht kein Ende offen', () =>
  assert.deepEqual(offen(stand({ geheilt: ['flussvater'] })), []));

test('Zu viele Eingriffe verschließen Vollenden, je Region gemessen', () => {
  const viele = Array.from({ length: 41 }, (_, i) => 'spuerfuchs:1:' + i);
  assert.deepEqual(offen(stand({ geheilt: beide, besiegt: viele })), []);
  assert.deepEqual(offen(stand({ geheilt: beide }), r => r === 'oental' ? .4 : 1), []);
  assert.deepEqual(offen(stand({ geheilt: beide }), () => .5), ['vollenden']);
});

const zurueck = { auftraege: abgeholt('die-letzte-kerbe', 'der-graben-zieht-nicht') };
const schlimmstens = Array.from({ length: 200 }, (_, i) => 'spuerfuchs:1:' + i);
const heilungen = [[], beide, ['flussvater'], ['brutmutter']];

test('Zurückdrehen bleibt nach jeder früheren Tat erreichbar', () => {
  for (const geheilt of heilungen)
    assert(offen(stand({ geheilt, besiegt: schlimmstens, ...zurueck }), () => 0).includes('zurueckdrehen'));
});

test('Verlorenes Vertrauen der Mönche lässt sich nach der Heilung ersetzen', () => {
  const taten = { auftraege: abgeholt('was-schon-geschluepft-ist'), fragmente: ['jagdhuette'], besiegt: schlimmstens };
  assert(offen(stand({ geheilt: beide, ...taten }), () => 0).includes('vollenden'));
  assert(!offen(stand({ geheilt: ['flussvater'], ...taten }), () => 0).includes('vollenden'));
});

test('A-27 (5): Vollenden und Übernehmen halten in keiner Region zugleich', () => {
  const alles = { fragmente: ['jagdhuette', 'opferstock', 'leere-schalen'],
    auftraege: abgeholt('die-letzte-kerbe', 'was-im-heft-steht', 'der-graben-zieht-nicht', 'was-schon-geschluepft-ist', 'die-zweite-anlage') };
  for (const geheilt of heilungen) {
    const lagen = endenlage(enden, stand({ geheilt, ...alles }));
    for (const region of ['oental', 'fahlmoos']) {
      const haelt = lagen.filter(l => l.faeden.find(f => f.region === region)!.haelt).map(l => l.ende.id);
      assert.equal(haelt.length, 2);
      assert(haelt.includes('zurueckdrehen'));
    }
  }
});

const umgezogen = endenImAschefeld(enden), drei = [...beide, 'werksleib'];
const offenDrei = (z: Partial<Weltstand>) => endenlage(umgezogen, stand({ regenten: drei, ...z }), () => 1).filter(l => l.offen).map(l => l.ende.id).sort();

test('ADR-0023: Mit dem Aschefeld zieht die Entscheidung um, ohne den Block nicht', () => {
  assert.equal(enden.ort.region, 'fahlmoos');
  assert.equal(umgezogen.ort.region, 'aschefeld');
  assert(entscheidungReif(enden, stand({})) && !entscheidungReif(umgezogen, stand({})), 'erst der Werksleib');
  assert(entscheidungReif(umgezogen, stand({ regenten: drei })));
  assert.deepEqual(umgezogen.enden.map(e => e.faeden.length), [3, 3, 3]);
  assert.equal(noetigeFaeden(umgezogen, 3), 2);
  assert.equal(endenImAschefeld({ ...enden, aschefeld: undefined }).ort.region, 'fahlmoos');
});

test('ADR-0023: Zwei von drei entscheiden, gemischt gespielt steht immer etwas offen', () => {
  for (let maske = 0; maske < 8; maske++) {
    const geheilt = drei.filter((_, i) => maske & 1 << i);
    assert.deepEqual(offenDrei({ geheilt }), geheilt.length >= 2 ? ['vollenden'] : ['uebernehmen', 'zurueckdrehen'], geheilt.join());
  }
});
