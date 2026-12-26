import assert from 'node:assert/strict';
import test from 'node:test';
import type { Ring } from '../src/world/hausplanum.js';
import { Color } from 'three';
import type { HoehenFeld } from '../src/world/lod.js';

// D750 ist seit D754 nur mit Schalter an; das Raster liest ihn beim Laden.
Object.defineProperty(globalThis, 'location', { value: { search: '?hofferne=1' }, configurable: true });
const { abstandZumRing, baueHausplanum, baueWegabstand } = await import('../src/world/hausplanum.js');
const { AUFTRITT, STEIGUNG, baueFreitreppe, stufenzahl } = await import('../src/world/freitreppe.js');
const { aufsatzboden, baueKachelGeometrie } = await import('../src/world/lod.js');

const haus = (x: number, z: number, b = 10, t = 8): Ring => [[x, z], [x + b, z], [x + b, z + t], [x, z + t], [x, z]];
const eintrag = (ring: Ring) => ({ ring, punkte: ring as [number, number][] });
const hang = (x: number) => x * .3;
const frei = () => 1;

test('ein Fundament erreicht auch die Mulde auf der Dreiecksdiagonale zwischen zwei Wandproben', () => {
  // Rasterursprung (-3, -3), tiefster Punkt der Wand auf x+z=-4, also x=-2,3 m.
  const feld = { breiteMeter: 6, tiefeMeter: 6,
    hoehe: (x: number, z: number) => Math.abs(x + z + 4) } as HoehenFeld;
  const b = aufsatzboden(feld);
  assert.ok(b.tiefsteFlaeche(-2.8, -1.7) > .49 && b.tiefsteFlaeche(-1.5, -1.7) > .79);
  for (const [a, z] of [[-2.8, -1.5], [-1.5, -2.8]]) assert.ok(Math.abs(b.tiefsteWand!(a, -1.7, z, -1.7)) < 1e-9);
});

test('am Hang liegt der Streifen um das Haus eben, Abtrag und Auftrag gleichen sich aus', () => {
  const ring = eintrag(haus(0, 0)), p = baueHausplanum([ring], hang, frei);
  const platz = p.platz(ring.punkte)!;
  assert.ok(Math.abs(platz.y - 1.5) < .05, String(platz.y));
  assert.ok(Math.abs(platz.ueberTiefstem - 1.5) < .3);
  for (const [x, z] of [[-1.5, 4], [11.5, 4], [5, -1.5], [5, 9.5], [5, 4]]) assert.ok(Math.abs(p.hoehe(x, z) - platz.y) < 1e-9);
});

test('ausserhalb der Reichweite bleibt der gewachsene Hang, der Übergang hat keinen Sprung', () => {
  const p = baueHausplanum([eintrag(haus(0, 0))], hang, frei);
  assert.equal(p.hoehe(40, 4), hang(40));
  let steilste = 0;
  for (let x = -20; x < 30; x += .05) steilste = Math.max(steilste, Math.abs(p.hoehe(x + .05, 4) - p.hoehe(x, 4)) / .05);
  assert.ok(steilste < 1, `Böschung ${steilste.toFixed(2)}`);
});

test('ein Weg am Haus bleibt liegen und zieht die Hausnull zu sich', () => {
  const weg = baueWegabstand([{ punkte: [[13, -50], [13, 50]], halb: 2 }]);
  const ring = eintrag(haus(0, 0)), p = baueHausplanum([ring], hang, (x, z) => Math.min(1, weg(x, z) / 1.6), (x, z) => weg(x, z) * .75);
  for (let z = -20; z < 20; z += 1.3) assert.equal(p.hoehe(13, z), hang(13));
  assert.ok(p.platz(ring.punkte)!.y > 1.5);
  assert.equal(weg(20, 0), 5);
  assert.equal(weg(40, 0), Infinity);
  // Direkt neben dem Weg bleibt die Böschung begehbar: höchstens 37° zusätzlich zum Hang.
  for (let d = 0; d < 6; d += .2) assert.ok(Math.abs(p.hoehe(15 + d, 4) - hang(15 + d)) <= .75 * d + 1e-9);
});

test('zwei nahe Häuser behalten jeweils an der eigenen Wand ihre Höhe', () => {
  const a = eintrag(haus(0, 0)), b = eintrag(haus(13, 0)), p = baueHausplanum([a, b], hang, frei);
  assert.ok(Math.abs(p.hoehe(10.05, 4) - p.platz(a.punkte)!.y) < .02);
  assert.ok(Math.abs(p.hoehe(12.95, 4) - p.platz(b.punkte)!.y) < .02);
});

test('Abstand zum Ring ist innen null', () => {
  assert.equal(abstandZumRing(5, 4, haus(0, 0)), 0);
  assert.equal(abstandZumRing(13, 12, haus(0, 0)), 5);
});

test('Wandabstand für den Hofrasen: im Haus null, davor in Metern, ohne Haus unendlich', () => {
  const p = baueHausplanum([eintrag(haus(0, 0))], hang, frei);
  assert.equal(p.wandabstand(5, 4), 0);
  assert.ok(Math.abs(p.wandabstand(11.4, 4) - 1.4) < 1e-9);
  assert.equal(p.wandabstand(400, 4), Infinity);
});

test('Freitreppe: erst über 20 cm, Steigung höchstens 17 cm, letzte Stufe erreicht den Boden', () => {
  assert.equal(stufenzahl(1, .85), 0);
  assert.ok(Math.abs(2 * STEIGUNG + AUFTRITT - .63) < 1e-9);
  const ecken: number[][] = [];
  const zahl = baueFreitreppe((a, b, c, d) => { ecken.push(a, b, c, d); }, [0, 0], [1, 0], [0, 1], .7, 1, () => 0, new Color());
  assert.equal(zahl, 6);
  assert.ok(1 / zahl <= STEIGUNG + 1e-9);
  assert.ok(Math.min(...ecken.map(e => e[1])) < 0);
  assert.equal(Math.max(...ecken.map(e => e[1])), 1);
});

test('D750: Traufstreifen färbt nur den Boden an der Wand und nur im feinen Raster', () => {
  const p = baueHausplanum([eintrag(haus(0, 0))], () => 0, frei);
  const feld = { hoehe: () => 0, nass: () => 0, hausplanum: p,
    bodenfarbe: (_x: number, _z: number, ziel: Color) => ziel.setRGB(.5, .5, .5) } as unknown as HoehenFeld;
  const kachel = { mitte: [0, 0] } as Parameters<typeof baueKachelGeometrie>[1];
  for (const lod of [0, 1]) {
    const g = baueKachelGeometrie(feld, kachel, lod, 1, true), ort = g.getAttribute('position'), f = g.getAttribute('color');
    let hell = 0, dunkel = 0;
    const grund = new Color().setRGB(.5, .5, .5).r;
    for (let i = 0; i < ort.count; i++) {
      const wand = p.wandabstand(ort.getX(i), ort.getZ(i)), gleich = Math.abs(f.getX(i) - grund) < .01;
      if (wand > 2.6 || lod > 0) { assert.ok(gleich, `Boden ${wand} m vor der Wand, Stufe ${lod}`); hell++; }
      else if (wand < 1) { assert.ok(!gleich); dunkel++; }
    }
    assert.ok(hell > 0 && (lod > 0 || dunkel > 0));
  }
});
