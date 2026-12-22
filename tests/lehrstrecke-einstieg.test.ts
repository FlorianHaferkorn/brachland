import assert from 'node:assert/strict';
import { test } from 'node:test';
import magd from '../content/orte/dorf-magd.json';
import weg from '../content/strecken/weg-nach-brannburg.json';
import { lehrankunft, lehrbeginn } from '../src/spiel/lehrstrecke.js';

const adresse = { pathname: '/', search: '', hash: '' };

test('regulärer Neubeginn nutzt den Ort der ersten Station und den Blick aus der Strecke', () => {
  const beginn = lehrbeginn(weg.region, adresse, true);
  assert.ok(beginn);
  assert.deepEqual(beginn.ort, weg.stationen[0].ort);
  assert.equal(weg.stationen.length, 8);
  assert.ok(Math.abs(beginn.blick * 180 / Math.PI - weg.start.blick) < 1e-10);
  assert.deepEqual(lehrbeginn(weg.region, { ...adresse, search: '?held=editor' }, true), beginn);
});

test('Fortsetzung, andere Region und Proben verdrängen den Lehrbeginn', () => {
  assert.equal(lehrbeginn(weg.region, adresse, false), undefined);
  assert.equal(lehrbeginn('fahlmoos', adresse, true), undefined);
  for (const search of ['?region=oental', '?absetzen=5,8,90', '?ziel=stauwehr', '?stube=dorf-magd']) {
    assert.equal(lehrbeginn(weg.region, { ...adresse, search }, true), undefined, search);
  }
  assert.equal(lehrbeginn(weg.region, { ...adresse, hash: '#probe' }, true), undefined);
});

test('die Magd hat einen Erstsatz ohne Zwischenziele und danach wieder den Ortstext', () => {
  assert.equal(lehrankunft(magd.region, magd.id, []), weg.ankunft.text);
  assert.equal(lehrankunft(magd.region, magd.id, [magd.id]), undefined);
  assert.equal(lehrankunft(magd.region, weg.ankunft.zuflucht, []), undefined);
  assert.equal(lehrankunft('fahlmoos', magd.id, []), undefined);
});
