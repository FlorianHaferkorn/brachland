/** D1788: der verkeilte Treibholzhaufen auf der Seeseite (`?flut=1&wehrziel=1`): Maße, keiner schwebt, keiner steckt im anderen, Strahlen unverändert, Aufwand. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js'), { HAUFEN, streckenabstand, wehrhaufen } = await import('../src/world/wehrhaufen.js');
const { raeumeHuette } = await import('../src/world/wehrhuette.js'), { WELSFELD } = await import('../src/world/welslang.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, W = becken.plan.wehr!, Z = W.ziel!, X = becken.plan.damm.linie[0]![0], halb = W.weite / 2;
const holz = raeumeHuette(feld, treibholz(feld, WELSFELD, true)), haufen = wehrhaufen(feld, holz), mitte = [...W.felder].sort((a, b) => a - b)[1]!, aussen = W.felder.filter(m => m !== mitte);
type Stamm = (typeof haufen)[number];
// Teile: Scanstämme und die dicken Stangen (`stab` ab 12 cm Dicke); darunter ist es Astwerk.
const istStamm = (h: Stamm) => h.art === 'bruch' || h.art === 'moder' || h.art === 'stab' && h.r >= .06, staemme = haufen.filter(istStamm), imFeld = (h: Stamm) => W.felder[h.bricht!.feld]!;
const luft = (a: Stamm, b: Stamm) => streckenabstand(a.a, a.b, b.a, b.b) - a.r - b.r;

test('Je Aussenfeld 10 bis 16 Teile in Maß und Neigung, zwischen den Wangen, vor dem Blech, Mittelfeld frei', () => {
  assert(!haufen.some(h => Math.abs((h.a[2] + h.b[2]) / 2 - mitte) < halb));
  for (const m of aussen) {
    const hier = staemme.filter(h => imFeld(h) === m); assert(hier.length >= 10 && hier.length <= 16, `${hier.length} Stämme bei ${m}`);
    for (const h of hier) {
      const lang = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1], h.b[2] - h.a[2]), neigung = Math.asin(Math.abs(h.b[1] - h.a[1]) / lang) * 180 / Math.PI;
      assert(lang >= 1.49 && lang <= 4.01 && h.r >= .06 && h.r <= .175 && neigung >= 20 && neigung <= 55, `Länge ${lang}, Halbmesser ${h.r}, Neigung ${neigung}`);
      for (const p of [h.a, h.b]) assert(Math.abs(p[2] - m) + h.r <= halb - .09 && p[0] + h.r <= X + HAUFEN.blech && p[0] - h.r >= X + HAUFEN.vorn - .01 && p[1] + h.r <= S + HAUFEN.oben + .01);
    }
    const oben = Math.max(...hier.map(h => Math.max(h.a[1], h.b[1]) + h.r - S)); assert(oben >= .9 && oben <= 1.31, `Oberkante ${oben}`);
  }
  assert(haufen.every(h => h.bricht && !h.weg && !h.schwimmt));
});

test('Keiner steckt mehr als 4 cm in einem anderen, jeder hängt über Nachbarn an Pfeiler, Blech oder altem Holz', () => {
  const alt = holz.filter(istStamm);
  for (const h of staemme) for (const o of [...alt, ...staemme]) if (o !== h) assert(luft(h, o) >= -.04, `${(-luft(h, o)).toFixed(3)} m ineinander`);
  for (const h of haufen) if (h.art === 'wurzel') for (const o of staemme) if (o.bricht !== h.bricht) assert(streckenabstand(h.a, h.b, o.a, o.b) - h.r * .6 - o.r >= -.04);
  const anker = (h: Stamm) => [h.a, h.b].some(p => halb - .1 - h.r - Math.abs(p[2] - imFeld(h)) < .04 || X + HAUFEN.blech - h.r - p[0] < .04 && p[1] - S > Z.tafel.unten - h.r) || alt.some(o => luft(h, o) < .02);
  const fest = new Set(staemme.filter(anker));
  for (let neu = true; neu;) { neu = false; for (const h of staemme) if (!fest.has(h) && [...fest].some(o => luft(h, o) < .02)) { fest.add(h); neu = true; } }
  assert.equal(fest.size, staemme.length, `${staemme.length - fest.size} schweben`);
});

test('Der Haufen verdeckt die Unterkante des Blechs zum grössten Teil', () => {
  for (const m of aussen) {
    const teile = haufen.filter(h => imFeld(h) === m); let gedeckt = 0, alle = 0;
    for (let s = -halb + .25; s <= halb - .25; s += .1, alle++) {
      const unten = S + Z.tafel.unten - Z.tafel.kipp * s / (W.weite - .26);
      if (teile.some(h => { const t = (m + s - h.a[2]) / (h.b[2] - h.a[2]); return t >= 0 && t <= 1 && h.a[1] + (h.b[1] - h.a[1]) * t + h.r >= unten; })) gedeckt++;
    }
    assert(gedeckt / alle >= .75, `${m}: ${gedeckt} von ${alle}`);
  }
});

test('Die Strahlen sehen den Haufen nicht: ihre Stämme sind die von vorher', () => {
  const auswahl = treibholz(feld, mitte, true).filter(h => h.bricht && istStamm(h)).map(h => [h.a, h.b, h.r].flat().map(v => Math.round(v * 1000)));
  assert.equal(createHash('sha1').update(JSON.stringify(auswahl)).digest('hex').slice(0, 12), '1865f0d88f52');
  assert.deepEqual(treibholz(feld, WELSFELD, true), treibholz(feld, WELSFELD, true));
});

test('Höchstens 15 000 Dreiecke mehr, nur Arten, die das Flutholz schon zeichnet', () => {
  const ecken = (datei: string) => { const b = readFileSync(`public/props/${datei}.glb`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); return j.meshes.flatMap((m: { primitives: { indices: number }[] }) => m.primitives).reduce((n: number, p: { indices: number }) => n + j.accessors[p.indices].count / 3, 0); };
  const je = { bruch: ecken('totholz_bruchstamm'), moder: ecken('totholz_moderstamm'), wurzel: ecken('totholz_scan_wurzelstock'), ast: ecken('totholz_scan_ast'), stab: 20 };
  const summe = haufen.reduce((n, h) => n + je[h.art], 0);
  assert(summe <= 15000, `${summe} Dreiecke`);
  for (const art of new Set(haufen.map(h => h.art))) assert(holz.some(h => h.art === art), `${art} wäre ein neuer Zeichenaufruf`);
});
