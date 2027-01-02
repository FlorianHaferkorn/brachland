/** D1813: Der Wasserkörper im offenen Durchlass folgt Höhe und Menge des Abflusses und bleibt zwischen den Pfeilern. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { LAUF, durchfluss, laufbreite, laufspiegel } = await import('../src/world/durchfluss.js'), { LOCHWASSER, feldstrom } = await import('../src/world/flutpegel.js');
const flut = JSON.parse(readFileSync('content/staubecken.json', 'utf8')).flut, aus = flut.auslauf, menge = (gesunken: number) => feldstrom(aus, flut.wehr.weite, aus.tiefe - gesunken);

test('Der Spiegel fällt vom See bis in den Bach und steht auf der Schwelle kritisch tief', t => {
  for (const gesunken of [0, 1, 2]) {
    const q = menge(gesunken); let vor = laufspiegel(LAUF.von, -gesunken, q).y; assert(Math.abs(vor + gesunken) < 1e-6);
    for (let x = LAUF.von; x <= LAUF.bis; x += .25) { const { y, v } = laufspiegel(x, -gesunken, q); assert(y <= vor + .02, `bei ${x} steigt er`); assert(v > 0 && v < 9); if (x > 0) assert(y > LAUF.bett); vor = y; }
    // Kontinuität: Was über die Schwelle geht, ist die gerechnete Menge.
    const H = -gesunken - LAUF.schwelle, auf = laufspiegel(-1.4, -gesunken, q); assert(Math.abs((auf.y - LAUF.schwelle) / H - 2 / 3) < .01);
    const unten = laufspiegel(6, -gesunken, q), tief = (unten.y - LAUF.bett) / 1.3; assert(Math.abs(tief * 2 * laufbreite(6) * unten.v / q - 1) < .02); t.diagnostic(`gesunken ${gesunken} m: ${q.toFixed(0)} m³/s, im Loch ${(auf.y - LAUF.schwelle).toFixed(2)} m tief, unten ${unten.v.toFixed(1)} m/s`);
  }
  assert.equal(laufbreite(0), flut.wehr.weite / 2);
});

test('Er läuft nur, solange das Feld offen ist und der See abfliesst', () => {
  const w = durchfluss(); w.schritt(.03, -1, 0, 45); assert(!w.netz.visible && !LOCHWASSER[0]);
  w.schritt(.03, 1, 0, menge(0), () => -4); assert(w.netz.visible && LOCHWASSER[0] === 1);
  w.schritt(.03, 200, -aus.tiefe, menge(aus.tiefe)); assert(!w.netz.visible && !LOCHWASSER[0]);
  w.schritt(.03, 1, 0, menge(0)); w.loese(); assert.equal(LOCHWASSER[0], 0);
});
