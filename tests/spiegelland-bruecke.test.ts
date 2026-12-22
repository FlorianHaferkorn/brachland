import assert from 'node:assert/strict';
import test from 'node:test';
import { bedeutung, gpsKalender, lotFenster, rasterIndex, stationierung } from '../tools/spiegelland-bruecke.js';

test('UTM-Profil folgt der Brückenachse ab West und setzt links einen positiven Querwert', () => {
  const achse = stationierung([100, 200], [103, 204]);
  assert.equal(achse.laenge, 5);
  const [e, n] = achse.zuUtm(2.5, 1);
  assert.deepEqual([e, n], [100.7, 202.6]);
  const [s, q] = achse.zuProfil(e, n);
  assert.ok(Math.abs(s - 2.5) < 1e-10);
  assert.ok(Math.abs(q - 1) < 1e-10);
  assert.throws(() => stationierung([100, 200], [100, 200]), /Ungültige Brückenachse/);
});

test('LAS-Zeitstempel liefert das Aufnahmejahr statt des Datei-Erstellungsjahrs', () => {
  assert.equal(gpsKalender(298384580.968, 'STANDARD'), '2021-02-26T14:23:00.968 GPS');
  assert.equal(gpsKalender(20400, 'WEEK_TIME'), null);
  assert.equal(gpsKalender(Number.NaN, 'STANDARD'), null);
  assert.equal(bedeutung(20, 2021), 'Objekt');
  assert.equal(bedeutung(22, 2020), 'Brücke');
  assert.equal(bedeutung(22, 2021), 'Kellerabgang');
  assert.match(bedeutung(22, null), /Aufnahmejahr fehlt/);
  assert.match(bedeutung(24, 2021), /Synthetischer.*bDOM/);
});

test('DOM-Index verwendet die Nordwestkante des PixelIsArea-Rasters', () => {
  const bbox = [752000, 5302000, 753000, 5303000] as const;
  assert.deepEqual(rasterIndex(752000.1, 5302999.9, bbox, .2), [0, 0]);
  assert.deepEqual(rasterIndex(752000.2, 5302999.8, bbox, .2), [1, 1]);
  assert.deepEqual(rasterIndex(752000.19, 5302999.81, bbox, .2), [0, 0]);
  assert.deepEqual(rasterIndex(752999.9, 5302000.1, bbox, .2), [4999, 4999]);
});

const punkt = (q: number, hoehe: number, klasse = 20, s = 8.5) => ({ s, q, hoehe, klasse, quelle: 1, gps: 0 });
const deck = Array.from({ length: 7 }, (_, i) => punkt(.5 + i * .2, 519.4 + (i % 3) * .01));

test('Dichtes niedriges Objektband und zwei schmale erhöhte Bänder werden getrennt vermessen', () => {
  const r = lotFenster([...deck, punkt(-.2, 520.25), punkt(2.6, 520.3),
    punkt(1.3, 532), punkt(4, 520.3), punkt(1, 518.13, 2), punkt(-.1, 520.3, 22)], 8, 9);
  assert.equal(r.deck?.median, 519.41);
  assert.equal(r.deck?.anzahl, 7);
  assert.equal(r.zusammenfassung.gelanderRechts.hoeheNHN?.anzahl, 1);
  assert.equal(r.zusammenfassung.gelanderLinks.hoeheNHN?.anzahl, 1);
  assert.equal(r.zusammenfassung.bandabstandMeter, 2.8);
});

test('Bodenpunkte, diffuse Objektwolke und Schwellwerte knapp außerhalb zählen nicht als Deck', () => {
  const mitBoden = lotFenster([...deck.map(p => ({ ...p, klasse: 2 })), punkt(-.2, 520.3), punkt(2.6, 520.3)], 8, 9);
  assert.equal(mitBoden.deck, null);
  assert.equal(mitBoden.zusammenfassung.bandabstandMeter, null);
  const streuung = [519, 519.15, 519.28, 519.4, 519.58, 519.78, 519.8].map(h => punkt(1.2, h));
  assert.equal(lotFenster(streuung, 8, 9).deck, null);
  assert.equal(lotFenster([...deck.slice(0, 4), punkt(1.2, 519.4, 20, 9)], 8, 9).deck, null);
});

test('Einseitige Höhe bleibt als Einzelbefund ohne Geländerabstand sichtbar', () => {
  const r = lotFenster([...deck, punkt(-.2, 520.29)], 8, 9);
  assert.ok(r.deck);
  assert.equal(r.zusammenfassung.gelanderRechts.hoeheNHN?.anzahl, 1);
  assert.equal(r.zusammenfassung.gelanderLinks.hoeheNHN, null);
  assert.equal(r.zusammenfassung.bandabstandMeter, null);
});
