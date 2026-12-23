/** D759: Läden sitzen beidseits des Fensters, klappen nach außen auf und zeigen ihre Vorderseite; Dächer sind nicht rosa. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fensterGeometrie, fluegeltiefe, ladenGeometrie, ladenMatrix, ziegelfarbe, FENSTER_BREITE, FENSTER_HOEHE, type Fensterplatz } from '../src/world/hausausbau.js';

for (const w of [0, 1, 2.4, 4]) {
  const n = [Math.sin(w), Math.cos(w)] as const, rechts = [n[1], -n[0]];
  const f: Fensterplatz = { ort: [10, 5, -3], normal: n, breite: FENSTER_BREITE, hoehe: FENSTER_HOEHE, angel: .59, vorstand: .05,
    laeden: [], ladenfarbe: new THREE.Color(), rahmenfarbe: new THREE.Color() };
  for (const seite of [-1, 1] as const) {
    const m = ladenMatrix(f, { seite, breite: .4, winkel: .3 }, new THREE.Matrix4());
    const ende = new THREE.Vector3(seite, 0, 0).applyMatrix4(m).sub(new THREE.Vector3(...f.ort));
    const quer = ende.x * rechts[0] + ende.z * rechts[1], vor = ende.x * n[0] + ende.z * n[1];
    assert.ok(Math.abs(quer - seite * (.59 + .4 * Math.cos(.3))) < 1e-6, 'Flügel liegt neben dem Fenster');
    assert.ok(Math.abs(vor - (.05 + .4 * Math.sin(.3))) < 1e-6, 'Flügel klappt von der Wand weg');
  }
}
for (const g of [fensterGeometrie(), ladenGeometrie(-1), ladenGeometrie(1)]) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), v = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => new THREE.Vector3().fromBufferAttribute(a, i);
  for (let i = 0; i < p.count; i += 3) {
    const kreuz = v(p, i + 1).sub(v(p, i)).cross(v(p, i + 2).sub(v(p, i)));
    assert.ok(kreuz.dot(v(n, i)) > 0, 'Umlaufsinn und Normale stimmen überein');
  }
  assert.ok(p.count / 3 < 420, `Nahteil bleibt klein: ${p.count / 3} Dreiecke`);
}
// Farben aus dem Luftbild von Brannenburg: überall Rot über Grün über Blau, nirgends Violett.
for (const c of ['#e7aca5', '#a89aa4', '#a5a3aa', '#91a9cc', '#cc8b8e']) {
  const f = ziegelfarbe(c, .5);
  assert.ok(f.r >= f.g && f.g >= f.b, `${c} ergibt ${f.getHexString()}`);
}
assert.ok(ziegelfarbe('#cc8b8e', .5).r / ziegelfarbe('#cc8b8e', .5).b > 1.5 * ziegelfarbe('#a5a3aa', .5).r / ziegelfarbe('#a5a3aa', .5).b, 'Tonziegel bleibt röter als graue Deckung');
console.log('hausausbau: Läden, Fenster und Dachfarben stimmen');
assert.ok(Math.abs(fluegeltiefe([[0, 0], [30, 0], [30, 10], [0, 10]]) - 10) < 1e-6, 'Rechteck behält seine Tiefe');
assert.ok(fluegeltiefe([[0, 0], [40, 0], [40, 12], [12, 12], [12, 39], [0, 39]]) < 13, 'Winkelhaus zählt nach Flügel, nicht nach Hülle');
