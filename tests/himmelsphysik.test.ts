/** D1528–D1534. Geometrische Referenzen ohne Dunst, Geländehorizont oder Refraktion. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { schalllaufzeit, schallpegel } from '../src/ton/klanglage.js';
import { gestirne, kalenderlicht, schattenlaenge } from '../src/world/sonnenlauf.js';

const mittag = .5345; // Spieluhr = wahre Sonnenzeit + 49,68 min (D758).

test('Vier Daten auf 47,7° Nord, Sonnenmittag nach 90° − Breite + Deklination', () => {
  // Am Kalendertag der Tagundnachtgleiche fällt das Ereignis nicht genau auf den Sonnenmittag.
  for (const [datum, deklination, toleranz] of [
    ['2026-03-20', 0, .25], ['2026-06-21', 23.44, .02],
    ['2026-09-22', 0, .25], ['2026-12-21', -23.44, .02],
  ] as const) {
    const { sonne } = gestirne(datum, mittag);
    assert.ok(Math.abs(sonne.hoehe - (90 - 47.7 + deklination)) < toleranz, datum);
    assert.ok(Math.abs(sonne.azimut - 180) < 1e-8, datum);
    const [x, y, z] = kalenderlicht(datum, mittag).stand;
    assert.ok(z > 0 && Math.abs(x) < 1e-8);
    assert.ok(Math.abs(2 * z / y - schattenlaenge(2, sonne.hoehe)!) < 1e-8);
  }
  assert.ok(Math.abs(schattenlaenge(2, 45)! - 2) < 1e-8);
  assert.equal(schattenlaenge(2, 0), null);
  assert.equal(schattenlaenge(2, -1), null);
});

test('Keine künstliche Mindesthöhe bei flacher Morgensonne und kein Mondlicht unter dem Horizont', () => {
  const morgen = kalenderlicht('2026-03-20', .2945);
  assert.ok(!morgen.mond && morgen.stand[0] > 0 && morgen.stand[1] > 0 && morgen.stand[1] < 6);
  const neu = kalenderlicht('2026-09-11', .0345);
  assert.ok(neu.mond && neu.staerke === 0 && neu.scheibe === 0);
  const voll = kalenderlicht('2026-09-26', .0345);
  assert.ok(voll.mond && voll.staerke > .98 && voll.stand[1] > 0);
  assert.deepEqual(gestirne('2026-09-25', 1.5), gestirne('2026-09-26', .5));
});

test('Die Adresse aktiviert die datierte Bahn, ungültige Kalendertage fallen aufs Startdatum zurück', () => {
  for (const [suche, soll] of [
    ['?physik=1&datum=2026-06-21', 65.74], ['?physik=1&datum=2026-02-31', 42.5], ['?datum=2026-06-21', 42.3],
  ] as const) {
    const code = `globalThis.location = {search: '${suche}'};
      import('./src/world/sonnenlauf.ts').then(m => console.log(m.sonnenbahn(${mittag}).hoehe))`;
    const lauf = spawnSync(process.execPath, ['--import', 'tsx', '-e', code], { encoding: 'utf8' });
    assert.equal(lauf.status, 0, lauf.stderr);
    assert.ok(Math.abs(Number(lauf.stdout) - soll) < .02, suche);
  }
});

test('Freifeld bei 20 °C, Laufzeit und −6,02 dB je Abstandsverdopplung', () => {
  assert.ok(Math.abs(schalllaufzeit(34.3) - .1) < 1e-8);
  assert.equal(schallpegel(0, 8), 1);
  assert.ok(Math.abs(20 * Math.log10(schallpegel(16, 8)) + 6.02) < .01);
  assert.equal(schallpegel(Infinity, 8), 0);
});
