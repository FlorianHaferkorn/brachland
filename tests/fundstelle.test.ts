/** D1095: Ein Fundtext öffnet erst, wenn das Gelände steht, und geht beim Warten nicht verloren. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
(globalThis as { location?: unknown }).location = { search: '?weltlook=1' };
const { ANKUNFTSBLENDE } = await import('../src/scenes/ankunftsblende.js');
const { LANDSCHAFT_FRIST_MS, landschaftSteht, meldeFertig } = await import('../src/scenes/ladezeit.js');
const { FUND_AB, offenerFund } = await import('../src/spiel/fundstelle.js');
const { oeffne, verpacke } = await import('../src/spiel/speicherformat.js');
const { ergaenzeStand, LEERER_STAND } = await import('../src/spiel/spielstand.js');

const eimer = { id: 'eimer-am-becken', position: [-806, 453, 598] as [number, number, number] };
const fern = { id: 'weit-weg', position: [-700, 453, 598] as [number, number, number] };

test('Leseabstand, Reihenfolge und gelesene Funde wie bisher', () => {
  assert.equal(offenerFund([fern, eimer], new Set(), -806 + FUND_AB - .1, 598, true), eimer);
  assert.equal(offenerFund([fern, eimer], new Set(), -806 + FUND_AB + .1, 598, true), undefined);
  assert.equal(offenerFund([eimer], new Set([eimer.id]), -806, 598, true), undefined);
  assert.equal(offenerFund([{ ...eimer, leseabstandAmBauwerk: 2 }], new Set(), -803, 598, true), undefined);
});

test('Spielstand neben einem ungelesenen Fund: erst die ganze Landschaft, dann der Text', () => {
  const geladen = oeffne(JSON.parse(JSON.stringify(verpacke({ ...LEERER_STAND, region: 'oental', position: [-808, 601] }))), ergaenzeStand);
  const stand = geladen.art === 'ok' ? geladen.huelle.spiel : undefined;
  assert.ok(stand, 'Spielstand lässt sich öffnen');
  assert.deepEqual(stand.position, [-808, 601]);
  const bild = () => offenerFund([fern, eimer], new Set(stand.fragmente), ...stand.position, landschaftSteht() && !ANKUNFTSBLENDE.zu);
  assert.equal(bild(), undefined, 'vor leerem Boden');
  meldeFertig('terrain');
  assert.equal(bild(), undefined, 'Boden ohne Häuser und Wege');
  meldeFertig('baender');
  assert.equal(bild(), undefined, 'Gelände ohne Mauern, Bäume und Felsen');
  assert.equal(landschaftSteht(performance.now() + LANDSCHAFT_FRIST_MS + 1000), true, 'eine fehlende Datei hält den Fund nicht für immer zurück');
  for (const teil of ['weltholz', 'weltstreu', 'bodenflach', 'bodenbusch', 'weltmobiliar', 'weltprogramme'] as const) meldeFertig(teil);
  assert.equal(bild(), eimer, 'der Fund meldet sich nach dem Aufbau');
  stand.fragmente = [...stand.fragmente, eimer.id];
  assert.equal(bild(), undefined, 'einmal gelesen');
});

test('Hinter der Blende beim Aufwachen bleibt der Text zu', () => {
  const bild = () => offenerFund([eimer], new Set(), -806, 598, landschaftSteht() && !ANKUNFTSBLENDE.zu);
  ANKUNFTSBLENDE.schliesse(0);
  assert.equal(bild(), undefined);
  ANKUNFTSBLENDE.schritt(60_000);
  assert.equal(bild(), eimer);
});

test('Die Szene fragt Gelände und Blende, bevor sie einen Fund meldet', () => {
  const szene = readFileSync('src/scenes/RegionsSzene.tsx', 'utf8');
  assert.match(szene, /offenerFund\(nah, gelesen, p\.x, p\.z, landschaftSteht\(\) && !ANKUNFTSBLENDE\.zu\)/);
  assert.equal(szene.match(/onFund\(/g)?.length, 1, 'kein zweiter Weg zum Fundtext');
});
