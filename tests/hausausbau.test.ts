/** D759: Läden sitzen beidseits des Fensters, klappen nach außen auf und zeigen ihre Vorderseite; Dächer sind nicht rosa. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { trenneFeinteile } from '../src/world/hausindex.js';
import { efeuEcke, baueSchaulaube, laubentiefe, fensterGeometrie, fluegeltiefe, naechsteStrasse, ladenGeometrie, ladenMatrix, ziegelfarbe, FENSTER_BREITE, FENSTER_HOEHE, type Fensterplatz } from '../src/world/hausausbau.js';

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
{
  const toene = ['#111111', '#222222', '#333333', '#444444', '#555555'].map(f => new THREE.Color(f));
  const teile: number[][] = [], platz = { von: 1, bis: 9, y: 3, tiefe: 1, saat: .37, tuer: { u: 5, bis: 4.05, breite: .9 } };
  const zahl = baueSchaulaube((...k) => { teile.push(k.slice(0, 6) as number[]); }, { ...platz, stufe: 0 }, toene);
  assert.ok(zahl >= 38 && zahl <= 46, `${zahl} Bretter auf 8 m`);
  for (const [u0, u1, y0, y1, v0, v1] of teile) {
    assert.ok(u1 > u0 && y1 > y0 && v1 > v0, 'Kasten mit Inhalt');
    assert.ok(u0 >= .9 && u1 <= 9.1 && v0 >= 0 && v1 <= 1.06 && y0 >= 2.7 && y1 <= 4.05, 'bleibt am Platz');
  }
  const alt = baueSchaulaube(() => {}, { ...platz, stufe: 2 }, toene);
  assert.ok(alt < zahl * .8, 'an aufgegebenen Häusern fehlen Bretter');
  assert.equal(laubentiefe(.5), 0); assert.ok(laubentiefe(1.1) > .9 && laubentiefe(3) <= 1.05);
}
console.log('hausausbau: Läden, Fenster und Dachfarben stimmen');
{
  const wege = [{ punkte: [[0, 0], [0, 60]] as [number, number][] }], welt = (a: number, b: number): [number, number] => [a, b];
  const p = naechsteStrasse(wege, welt, 12, 30);
  assert.ok(p && p[0] === 0 && Math.abs(p[1] - 30) <= 1.5, 'Eingang schaut zum nächsten Punkt des Wegs');
  assert.equal(naechsteStrasse(wege, welt, 300, 30), null, 'ohne Weg in der Nähe entscheidet die Wandlänge');
}
assert.ok(Math.abs(fluegeltiefe([[0, 0], [30, 0], [30, 10], [0, 10]]) - 10) < 1e-6, 'Rechteck behält seine Tiefe');
assert.ok(fluegeltiefe([[0, 0], [40, 0], [40, 12], [12, 12], [12, 39], [0, 39]]) < 13, 'Winkelhaus zählt nach Flügel, nicht nach Hülle');
{
  // Feinteile (D759): Körper und Feinteile ergeben zusammen genau die Ausgangskachel, in gleicher Reihenfolge.
  const roh = new THREE.BufferGeometry(), eck = Float32Array.from({ length: 5 * 9 }, (_, i) => i);
  roh.setAttribute('position', new THREE.BufferAttribute(eck, 3));
  roh.setAttribute('rolle', new THREE.BufferAttribute(Float32Array.from({ length: 15 }, (_, i) => Math.floor(i / 3)), 1));
  assert.equal(trenneFeinteile(roh).koerper, roh, 'ohne Feinteile bleibt die Kachel dieselbe');
  roh.userData.feinteile = [1, 3];
  const { koerper, fein } = trenneFeinteile(roh);
  const nummern = (g: THREE.BufferGeometry) => [...g.getAttribute('rolle').array].filter((_, i) => i % 3 === 0);
  assert.deepEqual(nummern(koerper), [0, 2, 4]);
  assert.deepEqual(nummern(fein!), [1, 3]);
  assert.deepEqual([...fein!.getAttribute('position').array].slice(0, 9), [...eck.slice(9, 18)]);
}
{
  // D1088: Efeu nimmt eine Außenecke an der Straßenseite, nie die einspringende, und meidet die Türwand bei Gleichstand.
  const winkel = [[0, 0], [20, 0], [20, 8], [8, 8], [8, 20], [0, 20], [0, 0]] as [number, number][];
  const ring = winkel, sued = (_: number, nz: number) => nz;
  for (let i = 0; i < 9; i++) {
    const c = efeuEcke(ring, sued, 0, i / 9), [x, z] = ring[c];
    assert.ok(!(x === 8 && z === 8), 'nicht in den Winkel');
    assert.ok(z === 20 || (x === 20 && z === 8), 'an einer Wand zur Straße');
  }
  assert.equal(efeuEcke([[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]], sued, 0, .3), -1, 'kein Efeu am Schuppen');
}
