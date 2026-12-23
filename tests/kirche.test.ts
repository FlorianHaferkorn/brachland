import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Color } from 'three';
import kirchen from '../content/kirchen.json';
import lod2 from '../public/world/oental-lod2.json';
import { entpackeWelt } from '../src/world/osm.js';
import { baueKirche, kirchendaten, plausiblesDach } from '../src/world/kirche.js';

const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const [s, w, n, o] = welt.bbox, breit = 111320 * Math.cos((s + n) / 2 * Math.PI / 180);
const f = Object.fromEntries(['wand', 'dach', 'helm', 'sockel', 'glas', 'holz', 'stein'].map(k => [k, new Color()])) as Record<string, Color>;

test('D751: Kirchendaten passen zu Grundriss und amtlicher Höhe', () => {
  for (const k of kirchen.kirchen) {
    const g = welt.gebaeude[k.gebaeudeIndex];
    assert.equal(kirchendaten(g.art, g.punkte), k, k.name);
    const ring = g.punkte.map(([lat, lon]): [number, number] => [(lon - (w + o) / 2) * breit, ((s + n) / 2 - lat) * 111320]);
    // D1082: `giebel[1]` und `ende[0]` liegen auf derselben Längsseite; vertauscht kreuzen sich die Traufen und das Dach verdreht sich.
    const [ga, gb] = k.schiff.giebel.map(i => ring[i]), [ea, eb] = k.schiff.ende.map(i => ring[i]);
    const laengs = (p: number[], q: number[]) => [q[0] - p[0], q[1] - p[1]], [r1, r2] = [laengs(gb, ea), laengs(ga, eb)];
    assert.ok((r1[0] * r2[0] + r1[1] * r2[1]) / (Math.hypot(...r1) * Math.hypot(...r2)) > .97, `${k.name}: Traufen nicht parallel`);
    const farben = { wand: f.wand, dach: f.dach, helm: f.helm, sockel: f.sockel, glas: f.glas, holz: f.holz, stein: f.stein };
    const hoehe = lod2[k.gebaeudeIndex]!.f;
    let oben = -Infinity, dachOben = -Infinity, flaechen = 0;
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    baueKirche(k, ring, -1, 0, hoehe, () => 0, (a, b, c, d, farbe) => {
      flaechen++;
      for (const p of [a, b, c, d]) {
        assert.ok(p.every(Number.isFinite), k.name);
        oben = Math.max(oben, p[1]);
        if (farbe === f.dach && k.turm.helm === 'spitz') dachOben = Math.max(dachOben, p[1]);
        // Nichts ragt weiter als Stufen und Dachüberstand über den Grundriss.
        assert.ok(p[0] > Math.min(...xs) - 4 && p[0] < Math.max(...xs) + 4 && p[2] > Math.min(...zs) - 4 && p[2] < Math.max(...zs) + 4, `${k.name}: ${p}`);
      }
    }, farben);
    assert.ok(Math.abs(oben - hoehe) < .01, `${k.name}: Spitze ${oben} statt ${hoehe} m`);
    if (dachOben > 0) assert.ok(dachOben < hoehe * .65, `${k.name}: Das Schiffsdach reicht bis ${dachOben} m`);
    assert.ok(flaechen > 100 && flaechen < 900, `${k.name}: ${flaechen} Flächen`);
  }
});

test('D751: kein Dach steiler als 50°, die Gesamthöhe eines Hauses bleibt', () => {
  assert.deepEqual(plausiblesDach(5, 8, 12, false), { t: 5, f: 8 });
  const steil = plausiblesDach(0, 8.68, 9.6, false);
  assert.equal(steil.f, 8.68);
  assert.ok((steil.f - steil.t) / 4.8 <= Math.tan(50 * Math.PI / 180) + 1e-9 && steil.t > 2.5);
  const turm = plausiblesDach(3.91, 32.14, 19.6, true);
  assert.ok(turm.f < 20 && turm.t >= 3.91);
});
