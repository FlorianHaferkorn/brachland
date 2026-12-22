/** D882: Töten zahlt Material, Reinigen die Marke. Gerechnet am echten Bestand beider Karten. */
import assert from 'node:assert/strict';
import test from 'node:test';
import oekonomie from '../content/oekonomie.json';
import brutmutter from '../content/regenten/brutmutter.json';
import flussvater from '../content/regenten/flussvater.json';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { materialVonGetoeteten } from '../src/spiel/begegnungen.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { stufeDerMarke } from '../src/spiel/marke.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import { ladeBestand } from '../tools/durchspielen.js';

const bestand = await ladeBestand();
const kranke = (region: string, befall: number) => bestand[region].filter(t => wildZustand(vorkommenSaatId(t.id), befall, false) === 'befallen'
  && wildbegegnungsArt(t.kreatur, region, true, false, false)).map(t => t.id);
const tal = kranke('oental', flussvater.befall), moor = kranke('fahlmoos', brutmutter.befall);
const span = (ids: string[], art: 'getoetet' | 'gereinigt' = 'getoetet') =>
  materialVonGetoeteten(ids.map(gegnerId => ({ art, gegnerId }))).chitinspan ?? 0;

test('Nur Getötete geben Material, Menschen immer, und Neuladen würfelt nicht neu', () => {
  assert.equal(span(tal, 'gereinigt'), 0);
  assert.equal(span(tal), span(tal));
  assert.deepEqual(materialVonGetoeteten([{ art: 'getoetet', gegnerId: 'a', mensch: true }, { art: 'verschont', gegnerId: 'b', mensch: true }]), { federstahl: 1 });
});

test('Die Rate trifft im echten Bestand; das Tal gibt etwa so viel, wie D393 vorsah', () => {
  // D393 rechnete mit 280 Tieren zu 15 %, also 42 Span. Kampfbereit sind 120 (A-82), deshalb 35 %.
  assert.equal(tal.length, 120);
  assert(Math.abs(span(tal) - 42) <= 10, `${span(tal)} Span`);
  for (const ids of [tal, moor]) assert(Math.abs(span(ids) / ids.length - oekonomie.beute.tier.chance) < 0.1, `${span(ids)} von ${ids.length}`);
});

test('Beide Wege lohnen sich: Jagd zahlt die erste Waffenstufe, Reinigung hebt die Marke', () => {
  const halb = tal.filter((_, i) => i % 2 === 0);
  assert(span(halb) >= oekonomie.schmiede[0].preis.chitinspan!, `${span(halb)} Span`);
  assert(stufeDerMarke({ gereinigt: halb }) >= 1);
  assert.equal(stufeDerMarke({ gereinigt: [] }), 0);
});
