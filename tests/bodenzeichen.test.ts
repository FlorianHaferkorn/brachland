/** D943: Warnfächer und Markenring liegen am Hang auf dem Boden und zeigen weiter dorthin, wo der Schlag trifft. */
import { test } from 'node:test';
import { ok } from 'node:assert/strict';
import * as T from 'three';
import { bodenzeichenNetz, legeBodenzeichen, ZEICHEN_HUB } from '../src/kampf/bodenzeichen.js';
import { trittflaeche, trittnetz } from '../src/world/trittflaeche.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../src/world/lod.js';
import { WACHWOLF, SPIELERIN, imBogen, neuerKaempfer } from '../src/kampf/echtzeit.js';

const hang = (x: number, z: number) => 0.6 * x - 0.35 * z + 0.2 * Math.sin(x * 2);
function lege(blick: number) {
  const s = WACHWOLF.schlag, ort = { x: 3, y: hang(3, -2), z: -2 }, g = bodenzeichenNetz(6, 28);
  legeBodenzeichen(g, 0, s.reichweite + SPIELERIN.radius, -s.halbwinkel, s.halbwinkel, ort, blick, hang);
  const traeger = new T.Object3D(); traeger.position.set(ort.x, ort.y, ort.z); traeger.rotation.y = blick; traeger.updateMatrixWorld();
  const p = g.getAttribute('position'), welt = Array.from({ length: p.count }, (_, i) => new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(traeger.matrixWorld));
  return { g, welt, ort, s };
}
test('Jede Ecke liegt in jeder Blickrichtung knapp über dem Hang', () => {
  for (const blick of [0, 1, 2.5, -2]) for (const v of lege(blick).welt) ok(Math.abs(v.y - hang(v.x, v.z) - ZEICHEN_HUB) < 1e-5);
});
test('Der Fächer zeigt, was der Schlag trifft: innen Treffer, dahinter keiner', () => {
  const { ort } = lege(1), w = neuerKaempfer('w', WACHWOLF, ort.x, ort.z, 1);
  const { welt } = lege(1); let innen = 0;
  for (const v of welt) {
    const n = v.clone().sub(new T.Vector3(ort.x, 0, ort.z)).setY(0); if (n.length() < 0.8) continue;
    const ziel = neuerKaempfer('s', SPIELERIN, ort.x + n.x * 0.97, ort.z + n.z * 0.97, 0); ok(imBogen(w, ziel)); innen++;
    ok(!imBogen(w, neuerKaempfer('h', SPIELERIN, ort.x - n.x, ort.z - n.z, 0)));
  }
  ok(innen > 50);
});
test('Die Vorderseite schaut nach oben', () => {
  const { g } = lege(0), ix = g.getIndex()!, p = g.getAttribute('position'), v = [0, 1, 2].map(() => new T.Vector3());
  for (let i = 0; i < ix.count; i += 3) {
    v.forEach((e, k) => e.fromBufferAttribute(p, ix.getX(i + k)));
    const n = v[1].sub(v[0]).cross(v[2].sub(v[0])); ok(n.y >= -1e-9);
  }
});
test('Ein gepacktes, verschobenes Bodennetz trägt Füsse und Zeichen; abgemeldet zählt wieder das Gelände', () => {
  // Wie der Zielboden der Felsmulde: Ecken als normierte Ganzzahlen, Massstab und Lage erst in der Matrix.
  const g = new T.BufferGeometry(), v = 32767;
  g.setAttribute('position', new T.BufferAttribute(new Int16Array([-v, 0, -v, v, 0, -v, v, 0, v, -v, 0, v]), 3, true)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const m = new T.Matrix4().compose(new T.Vector3(100, 7.2, -50), new T.Quaternion(), new T.Vector3(30, 30, 30));
  const feld = { breiteMeter: 1000, tiefeMeter: 1000, hoehe: () => 7 } as unknown as HoehenFeld, boden = trittflaeche(feld);
  ok(Math.abs(boden.hoehe(110, -45) - hoeheAufFlaeche(feld, 110, -45)) < 1e-9);
  const ab = boden.anmelden([trittnetz(g, m)], true);
  ok(Math.abs(boden.hoehe(110, -45) - 7.2) < 1e-4); ok(Math.abs(boden.hoehe(131, -45) - 7) < 1e-4);
  ab(); ok(Math.abs(boden.hoehe(110, -45) - 7) < 1e-4);
});
