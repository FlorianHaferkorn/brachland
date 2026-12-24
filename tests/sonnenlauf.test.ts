/** D758: Die Sonne läuft von Ost über Süd nach West, trifft das freigegebene Tageslicht und springt nie bei vollem Licht. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { STIMMUNG } from '../src/world/stimmung.js';
import { himmelslicht, sonnenbahn } from '../src/world/sonnenlauf.js';

const winkel = (a: readonly number[], b: readonly number[]) =>
  Math.acos(Math.min(1, a.reduce((s, v, i) => s + v * b[i]!, 0) / Math.hypot(...a) / Math.hypot(...b))) * 180 / Math.PI;

test('D758: Der Azimut wächst den ganzen Tag, mittags steht die Sonne im Süden auf 42,3°', () => {
  let vorher = 0, hoechste = { azimut: 0, hoehe: -90 };
  for (let t = .29; t < .78; t += .005) {
    const s = sonnenbahn(t);
    assert.ok(s.hoehe > 0 && s.azimut > vorher, `${t}: ${s.azimut}`);
    vorher = s.azimut;
    if (s.hoehe > hoechste.hoehe) hoechste = s;
  }
  assert.ok(Math.abs(hoechste.azimut - 180) < 3 && Math.abs(hoechste.hoehe - 42.3) < .1);
});

test('D758: Um 0,39 steht sie wie im freigegebenen Tageslicht', () => {
  assert.ok(winkel(himmelslicht(.39).stand, STIMMUNG.klartag.sonnenstand) < .5);
});

test('D758: Das Licht kommt nie von unten und springt nur, wenn es dunkel ist', () => {
  let a = himmelslicht(0);
  assert.ok(a.mond && !himmelslicht(.26).mond && himmelslicht(.26).staerke === 1);
  for (let t = .001; t <= 1; t += .001) {
    const b = himmelslicht(t);
    assert.ok(b.stand[1] > 6);
    if (winkel(a.stand, b.stand) > 1) assert.ok(a.staerke < .1 && b.staerke < .1, `Sprung bei ${t}`);
    a = b;
  }
});

test('D758: Mittag und Nachmittag sind klar, im Fahlmoos bleibt der Dunst nah', () => {
  assert.ok(STIMMUNG.mittag.nebelFern > STIMMUNG.klartag.nebelFern && STIMMUNG.nachmittag === STIMMUNG.klartag);
  const code = `import('./src/world/stimmung.ts').then(({ STIMMUNG: s }) => console.log(JSON.stringify([s.mittag.nebelFern, s.nachmittag.nebelFern, s.zielbild.nebelFern])))`;
  const lauf = spawnSync(process.execPath, ['--import', 'tsx', '-e', `globalThis.location = { search: '?region=fahlmoos' };${code}`], { encoding: 'utf8' });
  const [mittag, nachmittag, moor] = JSON.parse(lauf.stdout.trim());
  assert.deepEqual([mittag, nachmittag], [moor, moor]);
});
