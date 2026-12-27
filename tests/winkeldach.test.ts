import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector2 } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { baueWinkeldach, DACH_REICHWEITE, ueberhang, zerlegeGrundriss } from '../src/world/winkeldach.js';
import { baueWinkeldetails } from '../src/world/winkeldetail.js';

const L: [number, number][] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 28], [0, 28], [0, 0]];
const wand = new Color(), deckung = new Color(), untersicht = new Color(), stirn = new Color();

test('D1621: Haus 1716 hat eine Untersicht ohne freihängenden Rinnenbalken über ort-0', async () => {
  const spiel = await ladeSpielwelt('oental', 'dorfheute=1&absetzen=696.3,-656.8,0&zeit=.4');
  const geo = spiel.baueHauskachel([1716], undefined, { gruppen: [] });
  assert.ok(geo);
  const haus = new Mesh(geo, new MeshBasicMaterial());
  // Näherung des eingezogenen Kameraarms in ort-0. Die Strahlen trafen in Runde 1
  // die Unterseite der Rinne 0,14 m unter der Traufe, vor der eigentlichen Dachkante.
  const kamera = new PerspectiveCamera(55, 1.5, .04, 500);
  const x = 696.3, z = -656.8, y = spiel.boden.hoeheAn(x, z) + 1.5;
  kamera.position.set(x, y + 4.2 * Math.sin(.32), z + 4.2 * Math.cos(.32));
  kamera.lookAt(x, y, z);
  kamera.updateMatrixWorld();
  const strahl = new Raycaster();
  const trifft = (u: number, v: number) => {
    strahl.setFromCamera(new Vector2(u / 768 - 1, 1 - v / 512), kamera);
    return strahl.intersectObject(haus).length > 0;
  };
  assert.ok(trifft(200, 60), 'Der Dachüberstand bleibt erhalten');
  for (let i = 3; i <= 10; i++) assert.ok(!trifft(100 * i, 187 - 17 * i), 'Balken am Bildpunkt ' + 100 * i);
  haus.material.dispose();
  geo.dispose();
});

test('D752: ein Winkelhaus zerfällt in zwei Flügel, ein Rechteck bleibt eines', () => {
  assert.equal(zerlegeGrundriss([[0, 0], [20, 0], [20, 9], [0, 9], [0, 0]]).length, 1);
  const f = zerlegeGrundriss(L);
  assert.equal(f.length, 2);
  assert.notEqual(f[0].laengsU, f[1].laengsU, 'Die Firste stehen quer zueinander');
  assert.ok(f[1].innenA || f[1].innenB);
  // Der zweite Flügel läuft bis unter den First des ersten.
  assert.ok(f.every(r => r.u1 <= 30 && r.v1 <= 28));
});

test('D752: das Dach folgt dem Grundriss, Wand und Dach schließen aneinander', () => {
  assert.ok(ueberhang({ u0: 0, u1: 30, v0: 0, v1: 28 }, L) > 10, 'Das alte Rechteck hing weit über');
  const punkte: { u: number; v: number; y: number; farbe: Color }[] = [];
  const hoehe = baueWinkeldach(L, zerlegeGrundriss(L), { traufe: 6, first: 9, neigung: () => .4, ueber: 1, ueberGiebel: 1.8, dick: .2, walm: false, flach: false },
    (u, v) => [u, v], (a, b, c, d, farbe) => { for (const p of [a, b, c, d]) punkte.push({ u: p[0], y: p[1], v: p[2], farbe }); },
    { deckung, untersicht, stirn, wand });
  for (const p of punkte) {
    assert.ok(Number.isFinite(p.u + p.v + p.y));
    assert.ok(ueberhang({ u0: p.u, u1: p.u, v0: p.v, v1: p.v }, L) < DACH_REICHWEITE, `${p.u}/${p.v} ragt zu weit hinaus`);
    assert.ok(p.y >= 5.99 && p.y <= 9.21);
  }
  // Über jedem Punkt des Hauses liegt Dach, und die Wand reicht nirgends darüber.
  for (let u = .5; u < 30; u++) for (let v = .5; v < 28; v++)
    if (v < 10 || u < 10) assert.ok(hoehe(u, v) > 6.2, `Loch bei ${u}/${v}`);
  for (const p of punkte) if (p.farbe === wand) assert.ok(p.y <= hoehe(p.u, p.v) + .15 || p.y === 6);
});

test('D753: Rinne, Sparren und Laube hängen nur an freien Dachkanten', () => {
  const form = { traufe: 6, first: 9, neigung: () => .4, ueber: 1, ueberGiebel: 1.8, dick: .2, walm: false, flach: false };
  const sparren = new Color(), blech = new Color(), dunkel = new Color(), brett = new Color();
  for (const spiegel of [1, -1]) {
    const ring = L.map(([u, v]): [number, number] => [u, v * spiegel]), punkte: { u: number; v: number; y: number; farbe: Color }[] = [];
    let falsch = 0;
    baueWinkeldetails(ring, zerlegeGrundriss(ring), form, (u, v) => [u, v], (a, b, c, e, farbe, n) => {
      for (const p of [a, b, c, e]) punkte.push({ u: p[0], y: p[1], v: p[2], farbe });
      if (!Number.isFinite(n[0] + n[1] + n[2]) || Math.hypot(...n) < .9) falsch++;
    }, { wohnhaus: true, laube: 3.4, grund: () => 0, sparren, blech, dunkel, bretter: [brett] });
    assert.equal(falsch, 0);
    for (const f of [sparren, blech, dunkel, brett]) assert.ok(punkte.some(p => p.farbe === f));
    for (const p of punkte) {
      assert.ok(Number.isFinite(p.u + p.v + p.y) && p.y >= 0 && p.y < 9);
      // Rinne und Laube stehen im Freien; nur Balkenköpfe greifen ein Stück in die Wand.
      const v = p.v * spiegel, drin = p.u > .2 && v > .2 && (p.u < 9.8 && v < 27.8 || p.u < 29.8 && v < 9.8);
      if (p.farbe === blech || p.farbe === dunkel) assert.ok(!drin, `${p.u}/${p.v} steckt im Haus`);
      assert.ok(ueberhang({ u0: p.u, u1: p.u, v0: p.v, v1: p.v }, ring) < DACH_REICHWEITE);
    }
    assert.ok(Math.min(...punkte.filter(p => p.farbe === blech).map(p => p.y)) < .2, 'Das Fallrohr reicht bis zum Boden');
  }
});
