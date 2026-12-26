/** D1430: Torfstadel, Mulden, Pfützen, Laterne und Bodennebel. Eigener Prozess, die Adresse muss vor den Weltmodulen stehen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ladeSpielwelt } from '../tools/spielwelt.js';

const w = await ladeSpielwelt('fahlmoos', 'torfstadel=1');
const T = await import('../src/world/torfstadel.js');
const { baueTorfboden, baueTorfstadel, horstgeometrie } = await import('../src/world/torfstadelbau.js');
const { nimmHausAuf } = await import('../src/world/hausaufnahme.js');
const { hoeheAufFlaeche } = await import('../src/world/lod.js');
const { imPolygon } = await import('../src/world/osm.js');
const { himmelslicht, laternenstaerke } = await import('../src/world/moorabend.js');
const { MOORNEBEL, sichtweite } = await import('../src/world/moornebel.js');

const feld = { ...w.feld, feinrelief: T.torfrelief(w.feld.feldwegrelief) }, hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const nr = w.welt.gebaeude.findIndex(g => imPolygon([T.STADEL.x, T.STADEL.z], g.punkte.map(p => w.nachWelt(p as [number, number]))));
const mass = nimmHausAuf(() => w.baueHaus(nr))!;

test('Torwand und Aufmaß decken sich', () => {
  const kante = mass.umriss.slice(0, -1).findIndex((p, i) => { const q = mass.umriss[i + 1]; return Math.hypot(q[0] - T.TORWAND.x, q[1] - T.TORWAND.z) < .03 && Math.hypot(q[0] - p[0], q[1] - p[1]) > 5; });
  assert.ok(kante >= 0, 'die Torwand liegt nicht auf dem Umriss');
  const t = T.inTorwand(mass.tuer!.x, mass.tuer!.z); assert.ok(Math.abs(t[0] - T.TOR.s) < .06 && Math.abs(t[1]) < .06, 'das Tor sitzt neben der Tür des Generators');
  assert.ok(Math.abs(mass.boden - T.DIELE) < .02);
});

test('Wasser steht nur in Senken: waagerecht, flach, ohne Überlauf', () => {
  const p = T.fuellePfuetzen(hoehe); assert.ok(p.length >= 4, `nur ${p.length} Pfützen`);
  for (const q of p) {
    let nass = 0, tief = 0;
    for (let j = 0; j < q.n; j++) for (let i = 0; i < q.n; i++) {
      const d = q.tiefe[j * q.n + i]; if (d <= 0) continue; nass++; tief = Math.max(tief, d);
      assert.ok(i > 0 && j > 0 && i < q.n - 1 && j < q.n - 1, 'eine Pfütze läuft aus ihrem Ausschnitt');
for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = hoehe(q.x0 + (i + a) * q.schritt, q.z0 + (j + b) * q.schritt); assert.ok(q.tiefe[(j + b) * q.n + i + a] > 0 || h >= q.pegel - 1e-3, 'Wasser steht über tieferem Boden'); }
    }
    assert.ok(nass * q.schritt ** 2 > .08 && nass * q.schritt ** 2 < 8 && tief < .13, `Pfütze ${(nass * q.schritt ** 2).toFixed(2)} m², ${(tief * 100).toFixed(1)} cm`);
  }
});

test('das Gelände bleibt außerhalb der Mulden unverändert', () => {
  for (let x = -560; x < -516; x += 1.7) for (let z = 556; z < 598; z += 1.7) if (!T.MULDEN.some(m => Math.hypot(x - m.x, z - m.z) < 2 * m.lang + .8))
    assert.ok(Math.abs(hoeheAufFlaeche(feld, x, z) - hoeheAufFlaeche(w.feld, x, z)) < 1e-9);
  assert.ok(T.muldenversatz(T.MULDEN[0].x, T.MULDEN[0].z) < -.06);
});

test('Netze sind vollständig, endlich und bleiben im Rahmen', () => {
  const b = baueTorfstadel(mass, hoehe), boden = baueTorfboden(hoehe, T.fuellePfuetzen(hoehe)); let dreiecke = 0;
  for (const [name, g] of [...Object.entries(b), ['boden', boden], ...(['pfeifengras', 'wollgras', 'heide'] as const).map(a => [a, horstgeometrie(a, 1)] as const)] as [string, typeof boden][]) {
    for (const a of Object.values(g.attributes)) for (const v of a.array) assert.ok(Number.isFinite(v), name);
    const n = g.getAttribute('position').count; for (const a of Object.values(g.attributes)) assert.equal(a.count, n, name);
    dreiecke += (g.index?.count ?? n) / 3;
  }
  assert.ok(dreiecke < 60000, `${dreiecke} Dreiecke`);
  assert.ok(boden.getAttribute('normal').getY(boden.index!.array[0]) > .8, 'der Torfboden zeigt nach unten');
  assert.deepEqual([...baueTorfstadel(mass, hoehe).holz.getAttribute('position').array.slice(0, 3000)], [...b.holz.getAttribute('position').array.slice(0, 3000)]);
});

test('Horste, Gehölz und Hindernisse halten Haus, Tor und Weg frei', () => {
  const h = T.moorhorste(hoehe); for (const art of ['pfeifengras', 'wollgras', 'heide']) assert.ok(h.filter(q => q.art === art).length > 5, art);
  for (const q of [...h, ...T.GEHOELZ]) { const [s, t] = T.inTorwand(q.x, q.z); assert.ok(!(s > 0 && s < T.TORWAND.lang && t < 0 && t > -T.TORWAND.tief), 'eine Pflanze steht im Stadel'); }
  assert.ok(T.TORFKREISE.length > 0);
  for (const [x, z, r] of T.TORFKREISE) { const [s, t] = T.inTorwand(x, z); assert.ok(s + r < T.TOR.s - T.TOR.breite / 2 || t - r > .9, 'ein Torfstapel versperrt das Tor'); }
});

test('Laterne, Nebel und Abend folgen den genannten Größen', () => {
  assert.ok(Math.abs(laternenstaerke() / himmelslicht() - T.LATERNE.candela / T.LATERNE.himmelLux) < 1e-9);
  assert.ok(sichtweite() > 50 && sichtweite() < 1000, 'Nebel heißt unter einem Kilometer Sicht'); assert.ok(MOORNEBEL.hoehe < 2);
  assert.equal(T.abendstunde(.8), 1); assert.equal(T.abendstunde(.39), 0); assert.equal(T.abendstunde(.95), 0);
  assert.equal(T.laterneBrennt(.5), 0); assert.equal(T.nebelstunde(.5), 0); assert.equal(T.abendnaehe(0, 0), 0);
});
