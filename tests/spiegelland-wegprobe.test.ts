import assert from 'node:assert/strict';
import test from 'node:test';
import { baueKollision } from '../src/spieler/kollision.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { baueWelt } from '../src/world/osm.js';
import { trittflaeche } from '../src/world/trittflaeche.js';
import { abstandZurKante, baueSpur, distanz, pruefeSchritte, spurhoehen, unterteile } from '../tools/spiegelland-wegspur.js';
import type { Laserlot, Punkt, Wegpunkt } from '../tools/spiegelland-wegspur.js';
import { gewaesserschnitte, pruefstreifen } from '../tools/spiegelland-wegprobe.js';

function osm(weg: number, x: number) {
  return { weg, station: x + 10, xz: [x, 0] as const };
}
const weg = [osm(1, -8), osm(1, -4), osm(1, 0), osm(9630901, 0), osm(9630901, 10), osm(9630901, 20),
  osm(2, 20), osm(2, 24), osm(2, 28)];
function lot(s: number, boden: number | null, deck: number | null): Laserlot {
  return { stationAchseMeter: s, querMeter: 1.3, spielXZ: [s, -1.3], laserBodenNHN: boden, laserDeckkandidatNHN: deck };
}

test('Achsversatz bindet an die kartierte Linie an und erhält die Mittellots unverändert', () => {
  const messspur = [lot(2, 519.3, null), lot(8, null, 519.4), lot(18, 519.3, null)];
  const p = baueSpur(weg, [10, 30], 20, messspur);
  assert.deepEqual(p.westAnschluss[0].xz, [-3, 0]);
  assert.deepEqual(p.ostAnschluss.at(-1)?.xz, [23, 0]);
  assert.deepEqual(p.mitte.map(v => v.xz), messspur.map(m => m.spielXZ));
  assert.deepEqual(p.punkte[0].xz, weg[0].xz);
  assert.deepEqual(p.punkte.at(-1)?.xz, weg.at(-1)?.xz);
  const fein = unterteile(p.punkte);
  assert.ok(fein.slice(1).every((m, i) => distanz(fein[i].xz, m.xz) <= .12000001));
  assert.ok(fein.every(m => abstandZurKante(m.xz, [-8, 0], [28, 0]) <= 1.3 + 1e-8));
  assert.deepEqual(p.punkte, baueSpur(weg, [10, 30], 20, messspur).punkte);
  assert.throws(() => baueSpur(weg, [10, 30], 20, [...messspur].reverse()), /ungeordneten Punkt/);
});

test('Nur in der gemessenen Fugenklammer wird zwischen den beiden Quellen interpoliert', () => {
  const west = { weg: { s: 5, hoehe: 519.3 }, deck: { s: 5.5, hoehe: 519.4 } };
  const ost = { deck: { s: 14.5, hoehe: 519.4 }, weg: { s: 15, hoehe: 519.3 } };
  const p = [lot(4, 519.3, 519.41), lot(5.25, null, null), lot(8, 518.1, 519.43),
    lot(14.75, null, null), lot(16, 519.3, 519.5)];
  assert.deepEqual(spurhoehen(p, west, ost).map(h => +h.toFixed(2)), [519.3, 519.35, 519.43, 519.35, 519.3]);
  assert.throws(() => spurhoehen([lot(8, 518.1, null)], west, ost), /Keine gemessene Tritthöhe/);
  assert.throws(() => spurhoehen(p, { deck: west.weg, weg: west.deck }, ost), /keine geordnete Deckfläche/);
});

test('0,12-m-Abtastung und gerade Wegpunkte erhalten lokale Hindernisse zwischen Ankern', () => {
  const p: Wegpunkt[] = [{ xz: [-2, 0], teil: 'Uferweg', station: 0 }, { xz: [2, 0], teil: 'Uferweg', station: 4 }];
  const k = baueKollision([], undefined, 0, 0, []);
  const welt = { hoehe: () => 0, schiebeRaus: (xz: Punkt) => k.schiebeRaus(...xz) };
  assert.ok(pruefeSchritte(p, welt).bestanden);
  k.ergaenze([[.27, .12, .10]]);
  const r = pruefeSchritte(p, welt);
  assert.equal(r.bestanden, false);
  assert.equal(r.ersterFehler?.grund, 'Kollisionsschub');
  assert.ok(r.maxKollisionsschubMeter > .25);
});

test('Rückrichtung findet einen steilen Aufstieg, obwohl die Gegenrichtung bergab frei ist', () => {
  const p: Wegpunkt[] = [{ xz: [-2, 0], teil: 'Uferweg', station: 0 }, { xz: [2, 0], teil: 'Uferweg', station: 4 }];
  const welt = { hoehe: ([x]: Punkt) => x < 0 ? 2 : 0, schiebeRaus: (xz: Punkt) => xz };
  assert.equal(pruefeSchritte(p, welt).bestanden, true);
  assert.equal(pruefeSchritte([...p].reverse(), welt).ersterFehler?.grund, 'Gehgrenze überschritten');
  assert.throws(() => pruefeSchritte(p, { ...welt, hoehe: () => NaN }), /Fehlende Tritthöhe/);
});

test('Das echte Trittflächenlot verwendet registrierte Deckdreiecke auch seitlich für die Fußprobe', () => {
  const welt = baueWelt([0, 0, .001, .001], [], [[519, 519], [519, 519]]);
  const feld = baueHoehenfeld(welt, 0, []);
  const boden = trittflaeche(feld);
  const p: Wegpunkt[] = [{ xz: [-2, 0], teil: 'Messspur', station: 0 }, { xz: [2, 0], teil: 'Messspur', station: 4 }];
  const deck = pruefstreifen(p, [1, 1]);
  const abmelden = boden.anmelden([deck], true);
  try {
    assert.equal(boden.hoehe(0, 0), 1);
    assert.equal(boden.hoehe(0, -.35), 1);
    assert.equal(boden.hoehe(0, .35), 1);
    assert.equal(boden.hoehe(0, .60), 0);
  } finally { abmelden(); deck.dispose(); }
  assert.equal(boden.hoehe(0, 0), 0);
});

test('Jede offene oder verrohrte Gewässerachse wird in der geänderten Spur neu geschnitten', () => {
  const wegpunkte: Wegpunkt[] = [{ xz: [-2, 0], teil: 'Uferweg', station: 0 },
    { xz: [0, 0], teil: 'Messspur', station: 2 }, { xz: [2, 0], teil: 'Uferweg', station: 4 }];
  const knoten: Record<string, Punkt> = { 1: [0, -1], 2: [0, 0], 3: [0, 1], 4: [1, -1], 5: [1, 1] };
  const osm = { bbox: [0, 0, 1, 1] as [number, number, number, number], knoten, attribution: 'synthetisch',
    wege: [{ id: 8, knoten: [1, 2, 3], tags: { waterway: 'stream', tunnel: 'no' } },
      { id: 9, knoten: [4, 5], tags: { waterway: 'ditch', tunnel: 'yes' } }] };
  assert.deepEqual(gewaesserschnitte(wegpunkte, osm, p => p), [
    { gewaesser: 8, tunnel: false, stationD676: 2, xz: [0, 0] },
    { gewaesser: 9, tunnel: true, stationD676: 3, xz: [1, 0] },
  ]);
});
