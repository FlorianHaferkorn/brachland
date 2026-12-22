import assert from 'node:assert/strict';
import test from 'node:test';
import { stationierung } from '../tools/spiegelland-bruecke.js';
import { domRandtreffer, laserUebergang, pruefeGelaender } from '../tools/spiegelland-anschluss.js';

const lot = (s: number, hoehe: number, klasse: number, q = 1.3) => ({ s, q, hoehe, klasse, quelle: 5027, gps: 0 });
const westBoden = [4.5, 4.75, 5].map(s => lot(s, 519.4, 2));
const westDeck = [5.25, 5.5, 5.75].map(s => lot(s, 519.44, 20));

test('Westliche Fuge wird unabhängig von Punktreihenfolge aus benachbarten Klassen begrenzt', () => {
  const p = [...westDeck, ...westBoden, lot(5.1, 523, 20), lot(5.1, 519.4, 22), lot(5.1, 519.4, 2, 2.8)];
  const r = laserUebergang(p, 'West', 1.3, 519.43);
  assert.equal(r.status, 'eingegrenzt');
  assert.deepEqual(r.stichprobe?.stationsintervall, [5, 5.25]);
  assert.ok(Math.abs(r.stichprobe!.laserDeckMinusWegMeter - .04) < 1e-10);
  assert.equal(r.stichprobe!.nahbereich.deck, 3);
});

test('Ostseite läuft beim Suchen vom Weg zum Deck gegen die OSM-Stationierung', () => {
  const p = [...[14.75, 15, 15.25].map(s => lot(s, 519.39, 2)), ...[14, 14.25, 14.5].map(s => lot(s, 519.42, 20))];
  const r = laserUebergang(p, 'Ost', 1.3, 519.43);
  assert.deepEqual(r.stichprobe?.stationsintervall, [14.5, 14.75]);
  assert.equal(r.stichprobe?.weg.s, 14.75);
  assert.equal(r.stichprobe?.deck.s, 14.5);
  assert.ok(Math.abs(r.stichprobe!.laserDeckMinusWegMeter - .03) < 1e-10);
});

test('Eine tatsächlich tiefere Bodenklasse bleibt in der Höhenmessung erhalten', () => {
  const p = [...westBoden.map(v => ({ ...v, hoehe: 518.9 })), ...westDeck];
  const r = laserUebergang(p, 'West', 1.3, 519.43);
  assert.equal(r.status, 'eingegrenzt');
  assert.ok(Math.abs(r.stichprobe!.laserDeckMinusWegMeter - .54) < 1e-10);
});

test('Spärliche, überlappende oder zu weit entfernte Punkte liefern kein Fugenintervall', () => {
  assert.equal(laserUebergang(westBoden, 'West', 1.3, 519.43).stichprobe, null);
  const ueberlappung = [...westBoden, ...westDeck, lot(5.6, 519.4, 2)];
  assert.match(laserUebergang(ueberlappung, 'West', 1.3, 519.43).status, /überlappend/);
  const luecke = [...westBoden, ...westDeck.map(v => ({ ...v, s: v.s + .6 }))];
  assert.match(laserUebergang(luecke, 'West', 1.3, 519.43).status, /Längslücke/);
});

test('DOM-Umgebung akzeptiert eine leicht versetzte Randhöhe innerhalb des Suchradius', () => {
  const a = stationierung([100, 200], [120, 200]);
  const p = lot(8.5, 520.3, 20, -.2);
  const dom = { abtasten: (e: number, n: number) => Math.abs(e - 108.9) < .02 && Math.abs(n - 199.8) < .02 ? 520.27 : 519.4 };
  assert.equal(domRandtreffer(dom, a, p, 519.4), true);
  assert.equal(domRandtreffer({ abtasten: () => 522 }, a, p, 519.4), false);
  assert.equal(domRandtreffer({ abtasten: () => 519.4 }, a, p, 519.4), false);
  assert.equal(domRandtreffer({ abtasten: () => null }, a, p, 519.4), false);
});

test('Historische Randbänder allein reichen für aktuelle Geländergeometrie nicht aus', () => {
  const p = Array.from({ length: 10 }, (_, i) => {
    const s = 5.5 + i;
    const deck = [.4, .65, .9, 1.2, 1.5, 1.8, 2.1].map(q => lot(s, 519.4, 20, q));
    return [...deck, lot(s, 520.3, 20, -.2), lot(s, 520.3, 20, 2.65)];
  }).flat();
  const a = stationierung([100, 200], [120, 200]);
  const keinRand = pruefeGelaender(p, a, { abtasten: () => 519.4 });
  assert.equal(keinRand.laserPaarigeFenster, 10);
  assert.equal(keinRand.domPaarigeFenster, 0);
  assert.equal(keinRand.beideEpochenHinreichend, false);
  const beideRaender = pruefeGelaender(p, a, { abtasten: (_, n) => n < 200 || n > 202.45 ? 520.3 : 519.4 });
  assert.equal(beideRaender.domPaarigeFenster, 10);
  assert.equal(beideRaender.beideEpochenHinreichend, true);
});
