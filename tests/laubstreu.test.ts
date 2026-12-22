import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { BREITE, FLAECHEN, blatt } from '../tools/laubstreu.js';

test('Ein Blatt behält Mitte und Länge des Splitters, liegt mit der Oberseite nach oben und ist geknickt', () => {
  const splitter = [new Vector3(0, 0, 0), new Vector3(.08, .01, 0), new Vector3(.04, 0, -.03)];
  const { punkte, normalen } = blatt(splitter), stiel = punkte[1]!, spitze = punkte[4]!;
  assert.ok(Math.abs(stiel.distanceTo(spitze) - splitter[0]!.distanceTo(splitter[1]!)) < 1e-6);
  assert.ok(stiel.clone().lerp(spitze, .5).distanceTo(new Vector3(.04, .01 / 3, -.01)) < 1e-6);
  assert.ok(normalen.every(n => n.y > .8));
  const breite = punkte[0]!.distanceTo(punkte[2]!), laenge = stiel.distanceTo(spitze);
  assert.ok(Math.abs(breite / laenge - BREITE) < 1e-6);
  assert.ok(punkte[0]!.y > stiel.y && punkte[2]!.y > stiel.y, 'Ränder stehen über der Mittelrippe');
  for (let i = 0; i < FLAECHEN.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(j => punkte[FLAECHEN[i + j]!]!) as [Vector3, Vector3, Vector3];
    assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).y > 0, 'alle Flächen zeigen nach oben');
  }
});

test('Auch ein zur Linie entarteter Splitter ergibt eine Fläche', () => {
  const { punkte } = blatt([new Vector3(), new Vector3(.05, 0, 0), new Vector3(.1, 0, 0)]);
  assert.ok(punkte.every(p => p.toArray().every(Number.isFinite)) && punkte[0]!.distanceTo(punkte[2]!) > .05);
});
