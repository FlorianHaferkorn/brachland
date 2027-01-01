/** D1801. Spielerporträt im Ortsfenster: erscheint, sobald seine Grafikprogramme fertig sind, auch spät; im Notfall nach der Frist; nie nach dem Schließen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { NOTFALL_MS, zeigeWennBereit } from '../src/ui/Figurenbilder.js';

/** Stellt die Uhr und lässt die wartenden Zusagen durchlaufen. */
const vor = async (t: TestContext, ms: number) => { t.mock.timers.tick(ms); for (let i = 0; i < 8; i++) await Promise.resolve(); };
function probe(t: TestContext, nach?: number) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stand = { bilder: 0, ende: undefined as AbortSignal | undefined }, fenster = new AbortController();
  const lauf = zeigeWennBereit(ende => { stand.ende = ende; return new Promise<void>(ok => { if (nach !== undefined) setTimeout(ok, nach); }); }, () => { stand.bilder++; }, fenster.signal);
  return { stand, fenster, lauf };
}

test('rechtzeitig fertig: erscheint sofort und genau einmal', async t => {
  const { stand, lauf } = probe(t, 800);
  await vor(t, 799); assert.equal(stand.bilder, 0);
  await vor(t, 1); assert.equal(stand.bilder, 1); await lauf;
  await vor(t, NOTFALL_MS); assert.equal(stand.bilder, 1, 'die Frist zeichnet kein zweites Mal');
});

test('nach mehr als 4 s fertig: bis dahin nur der Grund, dann das Porträt', async t => {
  const { stand } = probe(t, 9000);
  await vor(t, 4000); assert.equal(stand.bilder, 0, 'nach 4 s zeichnet nichts am Stück');
  await vor(t, 4999); assert.equal(stand.bilder, 0);
  await vor(t, 1); assert.equal(stand.bilder, 1);
});

test('nie fertig: Notfall nach 15 s, der Vorlauf hört auf', async t => {
  assert.equal(NOTFALL_MS, 15000);
  const { stand, lauf } = probe(t);
  await vor(t, NOTFALL_MS - 1); assert.equal(stand.bilder, 0);
  await vor(t, 1); assert.equal(stand.bilder, 1); await lauf; assert.equal(stand.ende!.aborted, true);
});

test('Fenster vorher geschlossen: danach zeichnet nichts mehr', async t => {
  for (const nach of [6000, undefined]) {
    const { stand, fenster, lauf } = probe(t, nach);
    await vor(t, 1000); fenster.abort(); await vor(t, 0); await lauf;
    assert.equal(stand.ende!.aborted, true, 'auch der Vorlauf hört auf');
    await vor(t, 2 * NOTFALL_MS); assert.equal(stand.bilder, 0); t.mock.timers.reset();
  }
  const zu = new AbortController(); zu.abort(); let lief = 0;
  await zeigeWennBereit(async () => { lief++; }, () => { lief++; }, zu.signal); assert.equal(lief, 0);
});

test('ein Fehler im Vorlauf hält das Porträt nicht auf', async t => {
  t.mock.method(console, 'warn', () => {}); let bilder = 0;
  await zeigeWennBereit(() => Promise.reject(new Error('Treiber')), () => { bilder++; }, new AbortController().signal); assert.equal(bilder, 1);
});

test('Fläche und Name stehen von Anfang an, der Grund ist ruhig', () => {
  assert.match(readFileSync('src/ui/Ortsfenster.tsx', 'utf8'), /<div className="ortsfigur">\s*<div aria-hidden="true"><Suspense fallback=\{null\}><Figurenbilder wahl=\{wahl\} \/><\/Suspense><\/div>\s*<span>\{wahl\.name\}<\/span>/);
  assert.match(readFileSync('src/ui/Figureneditor.css', 'utf8'), /\.ortsfigur > div \{ width: 7vh; height: 8vh; flex-shrink: 0; background: radial-gradient\(/);
});
