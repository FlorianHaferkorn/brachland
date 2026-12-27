/** D1086: Am gepflegten Weg schließt das Trittgras nach einem Schritt auf, auf der Decke wächst weiter nichts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
(globalThis as { location?: unknown }).location = { search: '?dorfheute=0&weltlook=1&wegsaum=1' };
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
const { WEGSAUM_AN, FELDBLUMEN_AN, RUECKSTRAHL_AN } = await import('../src/world/echt.js');
const { baueWegMaterial } = await import('../src/world/bandmaterial.js');

const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
// Der Bachplatz gilt als bewohnt: dort ist die Aufgabe null.
const feld = baueStrassenwuchsfeld(welt, [], [[-64, 21]]);

test('Schalter wirken einzeln', () => { assert.ok(WEGSAUM_AN); assert.ok(!FELDBLUMEN_AN && !RUECKSTRAHL_AN); });

test('Querprofil am Bach: Decke frei, Kante licht, Narbe nach einem Meter fast geschlossen', () => {
  let decke = 0, kante = 0, narbe = 0;
  for (let x = -74; x < -52; x += .5) for (let z = 8; z < 34; z += .25) {
    const o = feld.probe(x, z);
    if (!o || o.osmWeg !== 143680515) continue;
    assert.equal(o.aufgabe, 0);
    assert.equal(o.strauch, 0, 'kein Strauch am gepflegten Weg');
    if (o.rand <= 0) { assert.equal(o.gras, 0, `Gras auf der Decke bei ${x}/${z}`); decke++; }
    else if (o.rand < .4) { assert.ok(o.gras < .75); kante++; }
    else if (o.rand > 1 && o.rand < 3) { if (o.gras > 0) { assert.ok(o.gras > .6, `Lücke ${o.gras} bei ${x}/${z}`); narbe++; } }
  }
  assert.ok(decke > 100 && kante > 50 && narbe > 200, `${decke} ${kante} ${narbe}`);
});

test('Das Wegmaterial trägt die gebrochene Kante unter eigenem Programmschlüssel', () =>
  assert.match(baueWegMaterial().customProgramCacheKey(), /-saum/));
