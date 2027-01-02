/** D1788: der verkeilte Treibholzhaufen auf der Seeseite (`?flut=1&wehrziel=1`): Maße, Sicht aus der Seekamera, keiner schwebt, keiner steckt im anderen, Strahlen unverändert, Aufwand; die alten Stämme davor nass. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js'), { HAUFEN, streckenabstand, wehrhaufen, wehrnass } = await import('../src/world/wehrhaufen.js');
const { raeumeHuette } = await import('../src/world/wehrhuette.js'), { WELSFELD } = await import('../src/world/welslang.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, W = becken.plan.wehr!, Z = W.ziel!, X = becken.plan.damm.linie[0]![0], halb = W.weite / 2;
const holz = raeumeHuette(feld, treibholz(feld, WELSFELD, true)), haufen = wehrhaufen(feld, holz), mitte = [...W.felder].sort((a, b) => a - b)[1]!, aussen = W.felder.filter(m => m !== mitte);
type Stamm = (typeof haufen)[number];
// Teile: die Scanstämme; `stab` ist Astwerk.
const istStamm = (h: Stamm) => h.art === 'bruch' || h.art === 'moder', staemme = haufen.filter(istStamm), imFeld = (h: Stamm) => W.felder[h.bricht!.feld]!;
const luft = (a: Stamm, b: Stamm) => streckenabstand(a.a, a.b, b.a, b.b) - a.r - b.r;

test('Je Aussenfeld 8 bis 10 kräftige Stämme, schräg nach beiden Seiten, vor dem Blech, Mittelfeld frei', () => {
  assert(!haufen.some(h => Math.abs((h.a[2] + h.b[2]) / 2 - mitte) < halb));
  for (const m of aussen) {
    const hier = staemme.filter(h => imFeld(h) === m); assert(hier.length >= 8 && hier.length <= 10, `${hier.length} Stämme bei ${m}`);
    for (const h of hier) {
      const lang = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1], h.b[2] - h.a[2]), neigung = Math.asin((h.b[1] - h.a[1]) / lang) * 180 / Math.PI;
      assert(lang >= 2.49 && lang <= 4.51 && h.r >= .1 && h.r <= .2 && neigung >= 25 && neigung <= 50, `Länge ${lang}, Halbmesser ${h.r}, Neigung ${neigung}`);
      for (const p of [h.a, h.b]) assert(Math.abs(p[2] - m) + h.r <= halb - .09 && p[0] + h.r <= X + HAUFEN.blech && p[0] - h.r >= X + HAUFEN.vorn - .01);
      assert((h.a[0] + h.b[0]) / 2 <= X + HAUFEN.mitte, 'zu dicht am Blech');
      // Das untere Ende liegt im Wasser (Auftrieb) oder auf einem anderen Stamm.
      assert(h.a[1] >= S + HAUFEN.tauch && (h.a[1] - h.r <= S + .05 || [...holz.filter(istStamm), ...hier].some(o => o !== h && streckenabstand(h.a, h.a.map((v, j) => v + (h.b[j]! - v) * .15) as [number, number, number], o.a, o.b) - h.r - o.r <= .02)), `unteres Ende ${h.a[1] - h.r - S} m frei in der Luft`);
    }
    const oben = Math.max(...hier.map(h => h.b[1] + h.r - S)); assert(oben >= 1.3 && oben <= 1.7 + 1e-6, `Oberkante ${oben}`);
    for (const seite of [1, -1]) assert(hier.filter(h => Math.sign(h.b[2] - h.a[2]) === seite).length >= 3, 'nicht über Kreuz');
  }
  assert(haufen.every(h => h.bricht && !h.weg && !h.schwimmt));
});

test('In der Seekamera bleiben je Feld mindestens 60 % der Breite und 1,2 m Höhe sichtbar, alte Stämme und Pfeiler davor abgezogen', () => {
  const k: [number, number, number] = [1063.07, 48.7, 863.5], ebene = X + HAUFEN.blech, zahl = 54, breit = W.weite / zahl, p = W.pfeiler / 2, alt = holz.filter(istStamm);
  // Pfeiler: 4,5 m lang mit rundem Vorkopf, bis zum Steg. Den Flussvater lässt die Rechnung weg, von seinem Leib werden keine Maße abgeleitet.
  const pfeiler = [...W.felder].sort((a, b) => a - b).flatMap((m, i) => (i ? [m + halb + p] : [m - halb - p, m + halb + p]));
  const imPfeiler = (x: number, z: number) => pfeiler.some(zp => { const ab = x - X, dz = z - zp; return ab >= -2 ? ab <= 2.5 && Math.abs(dz) <= p : (ab + 2) ** 2 + dz * dz <= p * p; });
  const sichtbar = (q: [number, number, number]) => {
    for (let i = 0; i <= 60; i++) { const t = 1 - i / 240, y = k[1] + (q[1] - k[1]) * t; if (y < S + 3.03 && imPfeiler(k[0] + (q[0] - k[0]) * t, k[2] + (q[2] - k[2]) * t)) return false; }
    return !alt.some(h => streckenabstand(k, q, h.a, h.b) < h.r - .01);
  };
  for (const m of aussen) {
    const spalten = new Array<number>(zahl).fill(0);
    // Sichtstrahlen zum Leib über dem Wasser, gezählt auf der Ebene des Blechs.
    for (const h of staemme.filter(h => imFeld(h) === m)) for (let i = 0; i <= 60; i++) { const q = h.a.map((v, j) => v + (h.b[j]! - v) * i / 60); for (const dy of [-h.r * .8, 0, h.r * .8]) {
      const pt: [number, number, number] = [q[0]!, q[1]! + dy, q[2]!]; if (pt[1] < S) continue; const t = (ebene - k[0]) / (pt[0] - k[0]), y = k[1] + (pt[1] - k[1]) * t, z = k[2] + (pt[2] - k[2]) * t, c = Math.floor((z - m + halb) / breit);
      if (c >= 0 && c < zahl && y - S > spalten[c]! && sichtbar(pt)) spalten[c] = y - S; } }
    assert(spalten.filter(v => v > 0).length / zahl >= .6 && Math.max(...spalten) >= 1.2, `${m}: ${spalten.filter(v => v > 0).length} Spalten, höchste ${Math.max(...spalten).toFixed(2)}`);
  }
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

test('Aus der Seekamera ist die Unterkante des Blechs zum grössten Teil verdeckt', () => {
  const k: [number, number, number] = [1063.07, 48.7, 863.5], davor = [...staemme, ...holz.filter(istStamm)];
  for (const m of aussen) {
    let gedeckt = 0, alle = 0;
    // Sichtstrahl zur Unterkante der Riegel: trifft er einen Stamm des Haufens oder davor liegendes Holz?
    for (let s = -halb + .25; s <= halb - .25; s += .1, alle++) { const e: [number, number, number] = [X - .38, S + Z.tafel.unten - Z.tafel.kipp * s / (W.weite - .26), m + s]; if (davor.some(h => streckenabstand(k, e, h.a, h.b) < h.r)) gedeckt++; }
    assert(gedeckt / alle >= .75, `${m}: ${gedeckt} von ${alle}`);
  }
});

test('Nass und dunkel sind nur die alten Stämme vor den äusseren Blechen, ihre Lage bleibt', () => {
  const nass = wehrnass(feld, holz), dunkel = nass.filter(h => h.ton !== undefined);
  assert.deepEqual(nass.map(({ ton: _, ...h }) => h), holz);
  assert(dunkel.filter(istStamm).length >= 6 && dunkel.every(h => h.ton === HAUFEN.nass && !h.weg && (h.a[0] + h.b[0]) / 2 < X + .5));
  for (const h of dunkel.filter(istStamm)) assert(aussen.some(m => Math.max(h.a[2], h.b[2]) > m - halb && Math.min(h.a[2], h.b[2]) < m + halb));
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
