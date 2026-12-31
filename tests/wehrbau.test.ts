/** D1780: Betonwehr am Riegel der Flut (`?flut=1`): dicht, im Boden verankert, offene Durchlässe, Holz davor, Sperren. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js'), { baueWehr } = await import('../src/world/wehrbau.js'), { mitWehr } = await import('../src/world/staubecken.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, plan = becken.plan, W = plan.wehr!, X = plan.damm.linie[0][0], boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const bau = baueWehr(feld)!, ort = bau.beton.getAttribute('position'), stahl = bau.stahl.getAttribute('position');

test('Beide Bacharme laufen durch ein Feld, die Schütze darüber stehen offen', () => {
  for (const nord of [true, false]) {
    let mitte = NaN; for (let z = 840, nah = 9; z < 876; z += .1) { const p = becken.ohne.wehrbett!.profil(X, z); if (p && p.nord === nord && Math.abs(p.u - p.mitte) < nah) { nah = Math.abs(p.u - p.mitte); mitte = z; } }
    assert(W.felder.some(m => Math.abs(m - mitte) < W.weite / 2 - 1), `Arm bei z ${mitte.toFixed(1)} läuft gegen Beton`);
  }
  for (let i = 0; i < ort.count; i += 3) { const z = (ort.getZ(i) + ort.getZ(i + 1) + ort.getZ(i + 2)) / 3, y = Math.min(ort.getY(i), ort.getY(i + 1), ort.getY(i + 2)); assert(!(W.felder.some(m => Math.abs(z - m) < W.weite / 2 - .01) && y < S + .3), `Beton im Durchlass bei ${z}`); }
});

test('Die Mauer steckt überall im Boden, an den Enden im Hang, und deckt den Erdriegel zu', () => {
  const p = W.pfeiler / 2, rand = [Math.max(...W.felder) + W.weite / 2 + p, Math.min(...W.felder) - W.weite / 2 - p];
  for (let z = W.nord + .1; z < W.sued; z += .5) {
    if (z < rand[0] && z > rand[1]) continue;
    let unten = Infinity, oben = -Infinity; for (let i = 0; i < ort.count; i++) if (Math.abs(ort.getZ(i) - z) < 5.5) { unten = Math.min(unten, ort.getY(i)); oben = Math.max(oben, ort.getY(i)); }
    for (const ab of [-W.dick / 2, W.dick / 2]) assert(boden(X + ab, z) > unten, `Luft unter der Mauer bei z ${z}`);
    if (z < 876.5) assert(boden(X, z) < S + W.krone + .02, `Erde über der Krone bei z ${z}: ${(boden(X, z) - S).toFixed(2)}`);
  }
  assert(boden(X, W.sued) > S && boden(X, W.nord) > S - .02, 'ein Ende steht frei im Wasser');
});

const imFeld = (h: { a: readonly number[]; b: readonly number[] }) => W.felder.some(m => [h.a, h.b].every(q => q[0] > X && Math.abs(q[2] - m) < W.weite / 2));
test('Die Durchlässe sind verklaust: Stämme von Pfeiler zu Pfeiler, vom Bett bis über den Spiegel, auch nach dem Auslaufen; dahinter steht kein Wasser', () => {
  for (const m of W.felder) {
    const s = treibholz(feld).filter(h => (h.art === 'bruch' || h.art === 'moder') && imFeld(h) && Math.abs(h.a[2] - m) < W.weite / 2); assert(s.length >= 8, `${s.length} Stämme bei ${m}`);
    assert(Math.max(...s.map(h => h.a[1] + h.r)) > S && s.some(h => h.a[1] - h.r < boden(X + 1.1, m) + .5)); for (const h of s) assert(boden(h.a[0], h.a[2]) + h.ruht[0] >= h.a[1]);
  }
  for (let z = 815; z < 877; z += .5) for (const x of [X + .2, X + 1.2, X + 2.8]) assert.equal(becken.tiefe(x, z), undefined, `See hinter der Mauer bei ${x}/${z}`);
});

test('Verkeilte Stämme liegen vor der Mauer, nicht in ihr', () => { for (const h of treibholz(feld)) if (!h.weg && !h.schwimmt && h.art !== 'ast' && h.art !== 'wurzel' && !imFeld(h)) for (const q of [h.a, h.b]) assert(q[0] < X - W.dick / 2, `${h.art} bei ${q[0].toFixed(1)}`); });

test('Wer dagegenläuft, bleibt stehen; der Aufwand bleibt klein', () => {
  for (let z = W.nord + .5; z < W.sued; z += .25) if (!W.felder.some(m => Math.abs(z - m) < W.weite / 2)) assert(bau.sperren.some(([x, u, r]) => Math.hypot(x - X, u - z) < r + .1), `Lücke bei z ${z}`);
  assert((ort.count + stahl.count) / 3 < 9000, `${(ort.count + stahl.count) / 3} Dreiecke`);
  for (const a of [ort, stahl]) for (let i = 0; i < a.array.length; i++) assert(Number.isFinite(a.array[i]));
});

test('`?wehr=0` lässt Riegel und Verhau, wie sie waren', () => { const { wehr, ...rest } = plan; assert(wehr); assert.deepEqual(mitWehr({ ...rest, wehr }, false), rest); assert.equal(mitWehr(rest, true).damm, rest.damm); });
