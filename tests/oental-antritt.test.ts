import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanz, ladeOentalAntritt, oentalAntritt, pruefeOentalAntritt } from '../tools/mess/oental-antritt-probe.js';

const welt = await ladeOentalAntritt();
const messung = pruefeOentalAntritt(welt);

test('Der Messweg beginnt im regulären Lehrstart und erreicht Magd, Saal und Wehr zusammenhängend', () => {
  const weg = oentalAntritt;
  assert.equal(weg.region, 'oental');
  assert(distanz(messung.start, weg.start) < 0.001);
  assert(distanz(weg.punkte[0], weg.start) < 0.001);
  assert.equal(weg.blick, messung.blick);
  assert(weg.punkte.slice(1).every((p, i) => distanz(weg.punkte[i], p) <= 48.01));
  assert.deepEqual(weg.abschnitte.filter(a => a.art === 'ort').map(a => a.id),
    ['dorf-magd', 'terrasse-saal', 'dorf-wirt', 'dorf-wirt', 'werk-schichtbuch']);
  assert.deepEqual(weg.punkte[weg.bisWehr], messung.abschnitte.find(a => a.id === 'stauwehr')!.ende);
  assert.equal(weg.abschnitte.at(-1)?.id, 'flussvater');
});

test('Die Etappen bleiben mit Kollisions- und Trittflächen begehbar', () => {
  assert(messung.bandnetze > 100 && messung.strassenkoerper > 0);
  assert(messung.abschnitte.some(a => a.trittHub > 0.25));
  for (const a of messung.abschnitte) {
    assert(a.meter > 0, a.id);
    assert(a.hangGrad < 40, a.id);
    assert(a.tiefe < 1.35, a.id);
    assert(a.schub < 0.01, a.id);
    assert.deepEqual(a.kampfkontakte, [], a.id);
  }
  const zumWehr = messung.abschnitte.slice(0, 13).reduce((summe, a) => summe + a.meter, 0);
  assert(zumWehr > 2_500 && zumWehr < 4_000);
});

test('Alle markierten Auslöser liegen innerhalb der echten Reichweite mit Reserve für den Haltepunktradius', () => {
  for (const a of messung.abschnitte) {
    if (a.ausloeserRadius === null) continue;
    const zielfeld = oentalAntritt.abschnitte[a.etappe-1];
    const halte = oentalAntritt.halte as Record<string, { id: string; radius: number }>;
    const halt = halte[zielfeld.bis];
    assert.equal(halt.id, a.id);
    assert(a.restabstand + halt.radius < a.ausloeserRadius, a.id);
    if (a.ortsgang) assert(a.ortsgang.maxTagsueber + halt.radius < a.ausloeserRadius, a.id);
  }
  assert.deepEqual(messung.abschnitte.flatMap(a => a.funde.map(f => f.id)),
    ['hoftor-fahrweg', 'halle-gabelung', 'steg-an-der-furt', 'erstes-haus', 'pegellatte', 'stauwehr']);
});
