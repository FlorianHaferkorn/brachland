/** D915: Funde bei den Fundstücken und das Eichsiegel in der Marke. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Fragment, Gegenstand } from '../src/data/schema.js';
import { nimmFunde } from '../src/spiel/funde.js';
import { fuelleMarke, laeuterung, stufeDerMarke } from '../src/spiel/marke.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';

const alle = (ordner: string) => readdirSync(`content/${ordner}`).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(`content/${ordner}/${f}`, 'utf8')));
const FRAGMENTE = alle('fragmente').map(f => Fragment.parse(f)), WAREN = new Map(alle('gegenstaende').map(g => Gegenstand.parse(g)).map(g => [g.id, g]));
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, region: 'oental', ...neu });
const nimm = (s: Spielstand) => nimmFunde(s, FRAGMENTE, WAREN);

test('Wer die Stelle gelesen hat, nimmt einmal mit, was dort liegt', () => {
  assert.equal(nimm(stand()), null);
  const s = stand({ fragmente: ['hoftor-fahrweg', 'alter-tresen'], beutel: { federstahl: 1 } }), fund = nimm(s)!;
  assert.deepEqual([fund.genommen, fund.stand], [{ federstahl: 2 }, { beutel: { federstahl: 3 }, funde: ['hoftor-fahrweg'] }]);
  assert.equal(nimm({ ...s, ...fund.stand, beutel: {} }), null, 'auch nicht, wenn es verbraucht ist');
});

test('Was nicht in den Beutel passt, kommt nach, sobald Platz ist', () => {
  const s = stand({ fragmente: ['hoftor-fahrweg', 'jagdhuette'], beutel: { federstahl: 5 } }), fund = nimm(s)!;
  assert.deepEqual(fund.genommen, { chitinspan: 4 });
  const spaeter = nimm({ ...s, ...fund.stand, beutel: { ...fund.stand.beutel, federstahl: 1 } })!;
  assert.deepEqual([spaeter.genommen, spaeter.stand.funde], [{ federstahl: 2 }, ['jagdhuette', 'hoftor-fahrweg']]);
});

test('Ein einmaliges Stück gibt es nicht zweimal', () => {
  const fund = nimm(stand({ fragmente: ['kirchturm'], beutel: { 'zettel-harz-auf-leinen': 1 } }))!;
  assert.deepEqual([fund.genommen, fund.stand.beutel['zettel-harz-auf-leinen'], fund.stand.funde], [{}, 1, ['kirchturm']]);
});

test('Fünf Eichsiegel heben die Marke um eine Stufe, ohne ein Tier zu reinigen', () => {
  const s = stand({ fragmente: FRAGMENTE.filter(f => f.region === 'oental').map(f => f.id) }), mit = { ...s, ...nimm(s)!.stand };
  assert.deepEqual([laeuterung(s), laeuterung(mit), stufeDerMarke(mit)], [0, 25, 1]);
  assert.equal(fuelleMarke(mit).ladung, fuelleMarke(s).ladung + 1);
});

test('Der Spielstand behält die Funde, alte Stände bekommen sie nachträglich', () => {
  const runde = (s: Spielstand) => (oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand) as unknown as { huelle: { spiel: Spielstand } }).huelle.spiel;
  const alt = runde(stand({ fragmente: ['stauwehr'] }));
  assert.equal(alt.funde, undefined);
  const neu = runde({ ...alt, ...nimm(alt)!.stand });
  assert.deepEqual([neu.funde, neu.beutel.eichsiegel, nimm(neu)], [['stauwehr'], 1, null]);
});
