/** D1410: Altbau-Baukasten und Hof des Dorfwirtshauses. Geprüft an zwei Häusern, damit er kein Einzelstück bleibt. */
import test from 'node:test';
import assert from 'node:assert/strict';
import type * as THREE from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';

const w = await ladeSpielwelt('oental', 'wirtshof=1');
const { nimmHausAuf, AUFNAHME } = await import('../src/world/hausaufnahme.js');
const { baueAltbau, wandfolge } = await import('../src/world/altbau.js');
const W = await import('../src/world/wirtshof.js');
const { baueHofboden, baueHofsachen } = await import('../src/world/hofsachen.js');
const { imPolygon } = await import('../src/world/osm.js');
const hoehe = (x: number, z: number) => w.feld.hoehe(x, z);
const wirtshaus = w.welt.gebaeude.findIndex(g => imPolygon([W.WIRTSHAUS.x, W.WIRTSHAUS.z], g.punkte.map(p => w.nachWelt(p))));
const mass = nimmHausAuf(() => w.baueHaus(wirtshaus))!;

const endlich = (g: THREE.BufferGeometry, name: string) => {
  const a = g.getAttribute('position').array;
  assert.ok(a.length > 0, `${name} ist leer`);
  for (const v of a) assert.ok(Number.isFinite(v), `${name} enthält ungültige Punkte`);
};
/** Fläche der Putzwand, aus den Dreiecken. */
const flaeche = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position').array; let summe = 0;
  for (let i = 0; i < p.length; i += 9) {
    const a = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], b = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    summe += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
  }
  return summe;
};

test('das Aufmaß des Wirtshauses kommt aus dem Hausgenerator und lässt keine Meldung offen', () => {
  assert.equal(wirtshaus, 1716);
  assert.ok(mass && mass.fenster.length > 40 && mass.tuer);
  assert.equal(mass.fluegel.length, 2);
  assert.equal(AUFNAHME.laeuft, null);
});

test('beide Hofwände liegen auf dem Umriss und zeigen in den Hof', () => {
  const waende = wandfolge(mass);
  for (const [a, b] of [[8, 0], [0, 7]] as const) {
    const [x, z] = W.ausHof(a, b), [px, pz] = W.ausHof(4, 4);
    const nah = waende.map(v => ({ v, ab: Math.abs((x - v.a[0]) * v.nx + (z - v.a[1]) * v.nz), u: (x - v.a[0]) * v.dx + (z - v.a[1]) * v.dz })).filter(q => q.u > 0 && q.u < q.v.laenge).sort((p, q) => p.ab - q.ab)[0];
    assert.ok(nah.ab < .05, `Hofwand liegt ${nah.ab.toFixed(2)} m neben dem Haus`);
    assert.ok((px - x) * nah.v.nx + (pz - z) * nah.v.nz > 0);
  }
});

test('der Baukasten stellt auch ein anderes Haus fehlerfrei auf, und gleich bei gleicher Saat', () => {
  const zweites = w.welt.gebaeude.findIndex((g, i) => i !== wirtshaus && g.punkte.length === 5 && (nimmHausAuf(() => w.baueHaus(i))?.fenster.length ?? 0) > 5);
  for (const i of [wirtshaus, zweites]) {
    const m = nimmHausAuf(() => w.baueHaus(i))!, wunsch = { saat: i, grund: hoehe }, b = baueAltbau(m, wunsch);
    for (const name of ['wand', 'holz', 'stein', 'blech', 'glas', 'dach', 'schatten'] as const) endlich(b[name], name);
    const umfang = wandfolge(m).reduce((s, v) => s + v.laenge, 0), loecher = [...m.fenster, ...(m.tuer ? [m.tuer] : [])].reduce((s, o) => s + o.breite * (o.oben - o.unten), 0);
    // Wand bis zur Traufe ohne Öffnungen; Giebel kommen dazu.
    assert.ok(flaeche(b.wand) >= umfang * (m.dach.traufe - m.fuss) - loecher - .5, 'in der Wand fehlt Fläche');
    assert.ok(b.karte.daten.some((v, k) => k % 4 === 0 && v > 140), 'kein Abbruch in der Schadenskarte');
    assert.deepEqual(baueAltbau(m, wunsch).karte.daten, b.karte.daten);
  }
});

test('der Hof hat Erde, Gras und eine Pfütze, und die Sachen stehen vor der Wand', () => {
  assert.ok(W.hoferde(W.BIERBANK.a, 1.8) > .6, 'vor der Bank ist nicht festgetreten');
  assert.ok(W.pfuetze(W.PFUETZE.a, W.PFUETZE.b) > .3);
  assert.equal(W.hofwuchs(...W.ausHof(W.PFUETZE.a, W.PFUETZE.b))?.dichte, 0);
  assert.equal(W.hofwuchs(...W.ausHof(-2, 4)), null);
  let gras = 0, alle = 0;
  for (let a = .5; a < 14; a += .5) for (let b = .5; b < 12; b += .5) { alle++; if ((W.hofwuchs(...W.ausHof(a, b))?.dichte ?? 0) > .6) gras++; }
  assert.ok(gras / alle > .15 && gras / alle < .85, `Grasanteil ${(gras / alle).toFixed(2)}`);
  assert.equal(W.HOFKREISE.length, 9);
  for (const [x, z, r] of W.HOFKREISE) { const [, b] = W.inHof(x, z); assert.ok(b - r > -.05, 'ein Hindernis steckt in der Wand'); }
  const s = baueHofsachen(hoehe); endlich(s.holz, 'holz'); endlich(s.blech, 'blech'); endlich(s.tuch, 'tuch');
  const boden = baueHofboden(hoehe); endlich(boden, 'boden');
  assert.ok(boden.getAttribute('normal').getY(boden.index!.array[0]) > .9);
});
