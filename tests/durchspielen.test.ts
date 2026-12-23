/** D881: Verbaut sich jemand mit erlaubten Zügen den Weg? Gespielt mit den Regeln und dem Bestand des Spiels. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AUFTRAEGE, ladeBestand, REGIONEN, spieleDurch, WESEN } from '../tools/durchspielen.js';
import { auftragstatenAus } from '../src/spiel/auftragstaten.js';

const bestand = await ladeBestand();
const LAEUFE = 12;
/** Wer im Moor alle befallenen Molche tötet, bekommt keine Eiprobe (A-81). Das Spiel warnt vor den letzten. */
const OHNE_MOLCHE = ['ein-gelege-ohne-fahl', 'was-unter-dem-torf-bruetet', 'wenn-die-brutwaerme-nachlaesst', 'wer-zurueckkommt'];
const id = (offen: string) => offen.split(' ')[0];

test('Alle drei Regionen und alle Aufträge sind im Spiel', () => {
  assert.deepEqual([...REGIONEN].sort(), [...new Set(AUFTRAEGE.map(a => a.region))].sort());
  assert(REGIONEN.every(r => bestand[r].length > 100));
});

const enden = new Set<string>(), vorgabe = new Set<string>();
for (const wesen of WESEN) {
  test(`${wesen.name}: ${LAEUFE} Läufe ohne Sackgasse, mit offenem Ende und haltbarem Spielstand`, () => {
    for (let saat = 1; saat <= LAEUFE; saat++) {
      const lauf = spieleDurch(bestand, wesen, saat);
      assert.deepEqual(lauf.offen.map(id), wesen.name === 'jagt alles' ? OHNE_MOLCHE : [], `Saat ${saat}`);
      assert.deepEqual(lauf.wartet, {}, `Saat ${saat}: Warten auf Wegelager`);
      assert.deepEqual(lauf.speicherfehler, [], `Saat ${saat}`);
      assert(lauf.enden.size > 0, `Saat ${saat}: kein Ende`);
      lauf.enden.forEach(e => enden.add(e));
      lauf.endenVorgabe.forEach(e => vorgabe.add(e));
    }
  });
}

test('Alle drei Enden sind erspielbar, mit und ohne Aschefeld', () => {
  for (const e of [enden, vorgabe]) assert.deepEqual([...e].sort(), ['uebernehmen', 'vollenden', 'zurueckdrehen']);
});

test('Kein Wildtier trägt in zwei Regionen dieselbe Kennung', () => {
  const alle = REGIONEN.flatMap(r => bestand[r].map(t => t.id));
  assert.equal(new Set(alle).size, alle.length);
});

test('Gegenprobe: Ohne die Regel zur Heilung findet der Durchspieler die Sackgasse', () => {
  const alt = (region: string, stand: Parameters<typeof auftragstatenAus>[1]) => ({ ...auftragstatenAus(region, stand), alleRein: undefined });
  const lauf = spieleDurch(bestand, WESEN[0], 1, alt);
  for (const a of ['die-zahl-am-morgen', 'eine-fuer-den-hof', 'ein-schwieriger-nachbar', 'was-im-heft-steht']) {
    assert(lauf.offen.map(id).includes(a), a);
  }
});
