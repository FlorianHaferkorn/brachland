import assert from 'node:assert/strict';
import { bildzeiten, laufzeiten } from '../tools/mess/bildzeiten.mjs';
import { runInNewContext } from 'node:vm';
import { bereiteHofwestroute, hofwestZeiten } from '../tools/mess/hofwestroute.mjs';
import { hofBefund } from '../tools/mess/hofwertung.mjs';

const schnell = { fps: 51.8, p95: 33.3, max: 49.9, spitzen: [] };
const langsam = { fps: 51.1, p95: 33.4, max: 98.5, spitzen: [81, 98.5] };
assert.deepEqual(hofBefund([langsam, schnell]), []);
for (const fehler of [{ p95: 36 }, { fps: 40 }, { max: 100 }, { spitzen: [51, 52, 53] }, { fps: NaN }]) {
  assert.equal(hofBefund([{ ...langsam, ...fehler }, schnell]).length, 1);
}
assert.ok(hofBefund([schnell]).length);
assert.deepEqual(hofBefund([{ ...schnell, fps: 49.99 }, { ...schnell, fps: 55 }]), ['Ein Lauf unter 50 B/s']);
assert.deepEqual(hofBefund([{ ...schnell, fps: 50 }, schnell]), []);
console.log('Hofwertung: Grenzwerte je Lauf und für beide Fahrten geprüft.');

// Den echten Routenbeobachter mit kontrollierten Positionen und Browserzeiten ausführen.
async function beobachte(bilder) {
  const position = { x: 0, z: 0 };
  let taste, schritt;
  const fenster = {
    __szene: { children: [{ type: 'Object3D', position }] },
    addEventListener: (_, fn) => { taste = fn; },
    dispatchEvent(ereignis) {
      if (ereignis.type === 'pointerdown') assert.ok(ereignis.clientX > 720, 'Maus startet im Blickfeld der 1440-px-Leinwand');
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
  };
  const umgebung = { window: fenster, document: { querySelector: () => fenster },
    performance: { timeOrigin: 0, now: () => 0 },
    PointerEvent: class { constructor(type, werte) { Object.assign(this, { type, ...werte }); } },
    KeyboardEvent: class {},
    requestAnimationFrame: fn => { schritt = fn; } };
  await bereiteHofwestroute({ evaluate: (fn, weg) => runInNewContext('(' + fn + ')(weg)', { ...umgebung, weg }) },
    { punkte: [[0, 0], [0, -10]], blick: 0, fahrbahnAb: 1 });
  taste({ code: 'KeyW' });
  for (const [zeit, z] of bilder) {
    if (fenster.__hofwestroute.fertig) break;
    position.z = z; schritt(zeit);
  }
  return fenster.__hofwestroute;
}
const weitergehen = Array.from({ length: 150 }, (_, i) => [1382 + 16 * (i + 1), -.42 - .0672 * (i + 1)]);
const pause = await beobachte([[16, 0], [1382, -.42], ...weitergehen]);
assert.equal(pause.fehler, null);
assert.equal(pause.wegpunkte.length, 1);
assert.equal(Math.max(...hofwestZeiten(pause).gesamt), 1366);
const wand = await beobachte(Array.from({ length: 65 }, (_, i) => [16 * (i + 1), 0]));
assert.match(wand.fehler, /Zu wenig Bewegung vor Wegpunkt 1/);

// Schnelle Bilder kaschieren einen verpassten Takt im Mittel.
const spitzenprobe = bildzeiten([...Array(98).fill(8), 30, 60]);
assert.ok(spitzenprobe.fps > 60);
assert.equal(spitzenprobe.p95Ms, 8);
assert.equal(spitzenprobe.p99Ms, 60);
assert.equal(spitzenprobe.ueberBudget, 2);
assert.equal(spitzenprobe.ueber50ms, 1);
assert.equal(spitzenprobe.alleIntervalleImBudget, false);
// Der rohe Grenzwert und das separat ausgewiesene Rundungsband bleiben unterscheidbar.
const raster = bildzeiten([16.6, 16.7, 16.8, 33.3]);
assert.equal(raster.ueberBudget, 3);
assert.equal(raster.davonImRundungsband, 1);
assert.equal(raster.ueberBudgetMitAbstand, 2);
assert.equal(bildzeiten([8, 16]).alleIntervalleImBudget, true);
assert.equal(bildzeiten([]).alleIntervalleImBudget, false);
assert.throws(() => bildzeiten([16, NaN]));
// Wiederholung mit anderer Startzeit und anderer Anzahl gerenderter Bilder.
assert.deepEqual(laufzeiten([[300],[310],[320],[330]], [[5],[65]]), bildzeiten([10,10,10,60]));
assert.throws(() => laufzeiten([[0],[16]], [[12]]));
