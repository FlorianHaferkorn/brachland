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
    ['?sonnenstand=1&datum=2026-06-21', 65.74], ['?sonnenstand=1&datum=2026-02-31', 42.5],
    ['?physik=1&datum=2026-06-21', 42.3], ['?sonnenstand=0&physik=1&datum=2026-06-21', 42.3], ['?datum=2026-06-21', 42.3],
  ] as const) {
    const code = `globalThis.location = {search: '${suche}'};
      import('./src/world/sonnenlauf.ts').then(m => console.log(m.sonnenbahn(${mittag}).hoehe))`;
    const lauf = spawnSync(process.execPath, ['--import', 'tsx', '-e', code], { encoding: 'utf8' });
    assert.equal(lauf.status, 0, lauf.stderr);
    assert.ok(Math.abs(Number(lauf.stdout) - soll) < .02, suche);
  }
});

// Modulschalter lesen die Adresse beim Laden. Getrennte Prozesse wie bei einem Neuladen im Spiel.
function lichtprobe(suche: string) {
  const code = `
    globalThis.location = {search: '?region=fahlmoos&${suche}'};
    const { Color } = await import('three');
    const { tageslicht } = await import('./src/world/tageslicht.ts');
    const { baueHimmel, setzeHimmel } = await import('./src/world/himmel.ts');
    const { STIMMUNG } = await import('./src/world/stimmung.ts');
    const { LICHTABFALL_AN } = await import('./src/engine/physik.ts');
    const vorher = JSON.stringify(STIMMUNG);
    const bei = (zeit, tag = 0) => tageslicht(zeit, tag, (a, b, f) => '#' + new Color(a).lerp(new Color(b), f).getHexString());
    const stadel = bei(.8);
    const nacht = bei(.0345);
    const himmel = baueHimmel({ ...nacht, dunst: nacht.nebel });
    // Die gepufferte Himmelskugel für das Wasser bleibt bei Zeitwechseln erhalten.
    setzeHimmel(himmel, { ...stadel, dunst: stadel.nebel });
    const werte = [bei(.0345), bei(.27), bei(.5345), stadel, bei(.8, 90)];
    if (JSON.stringify(STIMMUNG) !== vorher) throw Error('Stimmungen verändert');
    console.log(JSON.stringify({werte, abfall: LICHTABFALL_AN,
      saum: himmel.material.uniforms.uSaum?.value.toArray(),
      scheibe: himmel.material.fragmentShader.includes('smoothstep(0.999986')}));
  `;
  const lauf = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(lauf.status, 0, lauf.stderr);
  return JSON.parse(lauf.stdout) as { werte: import('../src/world/stimmung.js').Stimmung[];
    abfall: boolean; saum?: number[]; scheibe: boolean };
}

test('Bewegung und Wasser verändern weder Lichtwerte noch die Wahl des Ortslichts und der Scheibe', () => {
  const bestand = lichtprobe('');
  assert.deepEqual(lichtprobe('physik=1'), bestand);
  assert.equal(bestand.werte[3].kalender, undefined);
  assert.ok(!bestand.scheibe && !bestand.abfall);
  const kalender = lichtprobe('sonnenstand=1');
  assert.deepEqual(lichtprobe('physik=1&sonnenstand=1'), kalender);
  assert.ok(kalender.scheibe && !kalender.abfall);
  assert.notDeepEqual(kalender.werte[4], kalender.werte[3]);
  assert.deepEqual(lichtprobe('lichtabfall=1'), { ...bestand, abfall: true });

  const [nacht, morgen, mittag, stadel] = kalender.werte;
  for (const s of [morgen, stadel, nacht]) {
    for (const farbe of [s.himmel, s.zenit, s.nebel, s.horizont, s.umgebung, s.hemiBoden!, s.sonne]) {
      const [r, g, b] = farbe.slice(1).match(/../g)!.map(x => parseInt(x, 16));
      assert.ok(b > g && g > r, farbe);
    }
    assert.ok(s.sonneStaerke <= .45);
  }
  assert.equal(nacht.kalender!.saum, 0);
  assert.equal(mittag.kalender!.saum, 0);
  assert.ok(morgen.kalender!.ost > 0 && morgen.kalender!.saum > 0);
  // Sonnenrest im Westen, der Mond dagegen im Südosten.
  assert.ok(stadel.sonnenstand[0] > 0 && stadel.sonnenstand[2] > 0);
  assert.ok(kalender.saum![0] < -.99 && kalender.saum![2] > 0);
  assert.ok(stadel.umgebungStaerke > nacht.umgebungStaerke);
  const sommer = lichtprobe('sonnenstand=1&datum=2026-06-21').werte[3];
  assert.ok(sommer.sonneStaerke > 1 && sommer.kalender!.saum === 0);
});

test('Freifeld bei 20 °C, Laufzeit und −6,02 dB je Abstandsverdopplung', () => {
  assert.ok(Math.abs(schalllaufzeit(34.3) - .1) < 1e-8);
  assert.equal(schallpegel(0, 8), 1);
  assert.ok(Math.abs(20 * Math.log10(schallpegel(16, 8)) + 6.02) < .01);
  assert.equal(schallpegel(Infinity, 8), 0);
});
