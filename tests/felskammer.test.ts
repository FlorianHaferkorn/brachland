import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { lageDerKlause, baueKammer } from '../src/world/biberklause.js';
import { lesesteine } from '../src/world/lesesteine.js';
import { baueHoehenfeld, hoeheAufFlaeche } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { baueKollision } from '../src/spieler/kollision.js';

import { baueKlippenGeometrie, findeKlippen } from '../src/world/klippen.js';

const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const roh = baueHoehenfeld(welt),
  lage = lageDerKlause(welt.bbox, roh);
const feld = { ...roh, feinrelief: lage.relief };
const g = baueKammer(lage, feld),
  material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const fels = new THREE.Mesh(g, material);
fels.position.set(lage.x, lage.y, lage.z);
fels.rotation.y = lage.richtung;
fels.updateMatrixWorld(true);
const strahl = new THREE.Raycaster(),
  kollision = baueKollision([], undefined, 0, 0, []);
kollision.ergaenze(lage.sperren);
let frei = Infinity;
for (const v of [0.37, -0.35, -1.3, -2.35]) {
  const [x, z] = lage.welt(0, v);
  assert.deepEqual(kollision.schiebeRaus(x, z), [x, z], 'Mittelgang frei');
  const boden = hoeheAufFlaeche(feld, x, z);
  strahl.set(new THREE.Vector3(x, boden + 0.05, z), new THREE.Vector3(0, 1, 0));
  const decke = strahl.intersectObject(fels)[0];
  assert.ok(decke, 'Echte Decke über dem Mittelgang');
  frei = Math.min(frei, decke.distance + 0.05);
}
assert.ok(frei > 1.82, 'Aufrechter Gang zur Felskammer, kleinste lichte Höhe ' + frei);
const [a, b] = lage.welt(0, -3.65);
assert.notDeepEqual(kollision.schiebeRaus(a, b), [a, b], 'Rückwand schließt die Kammer');
const lageFern = lage.welt(14, 12);
assert.equal(lage.relief.versatz(...lageFern), 0, 'Gelände außerhalb der Kammer');
const prop = {
  art: 'findling' as const,
  position: [lage.x, lage.y, lage.z] as [number, number, number],
  skalierung: 1,
  variante: 1,
  drehung: 0,
};
const saaten = Array.from({ length: 36 }, (_, i) => ({
  ...prop,
  position: [lage.x + i * 0.37, lage.y, lage.z + i * 0.22] as [number, number, number],
}));
const steine = [...lesesteine(saaten, feld).values()].flat();
assert.ok(steine.length > 0);
for (const s of steine) {
  assert.ok(s.breite > 0.05 && s.breite < 0.42 && s.hoehe < s.breite);
  assert.ok(s.y <= hoeheAufFlaeche(feld, s.x, s.z) && feld.wasserTiefe(s.x, s.z) <= 0.14);
}
assert.deepEqual(lesesteine(saaten, feld), lesesteine(saaten, feld));
g.dispose();
material.dispose();
console.log(
  'Biberklause: freier Mittelgang, feste Wände, ' +
    frei.toFixed(2) +
    ' m lichte Höhe, ' +
    steine.length +
    ' bodenschlüssige Geröllproben.',
);

// Abtastung am tatsächlichen, zufällig versetzten Fußpunkt eines gekrümmten Hangs.
// Bei einer waagrechten Instanz oder der Höhe vom Rastermittel scheint hier Himmel durch.
const hang = (x: number, z: number) => 0.94 * x + 0.18 * z + 1.8 * Math.sin(x * 0.23);
const waende = findeKlippen({ ...roh, breiteMeter: 160, tiefeMeter: 160 }, hang);
assert.ok(waende.length > 10);
for (const k of waende) {
  const [a, y, b] = k.position;
  const [nx, ny, nz] = k.bodennormale;
  assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-8 && ny > 0);
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4,
      u = Math.cos(t) * k.breite * 0.5,
      v = Math.sin(t) * k.breite * 0.22;
    const dx = Math.cos(k.drehung) * u + Math.sin(k.drehung) * v,
      dz = -Math.sin(k.drehung) * u + Math.cos(k.drehung) * v;
    assert.ok(y - (nx * dx + nz * dz) / ny < hang(a + dx, b + dz), 'Felsfuß liegt am Auflager im Hang');
  }
}

for (const variante of [1, 4]) {
  const rund = baueKlippenGeometrie(variante), achse = rund.getAttribute('aFelsFlaeche');
  for (let i=0; i<achse.count; i+=3) {
    const n = new THREE.Vector3().fromBufferAttribute(achse, i);
    assert.ok(n.equals(new THREE.Vector3().fromBufferAttribute(achse,i+1)));
    assert.ok(n.equals(new THREE.Vector3().fromBufferAttribute(achse,i+2)));
  }
  rund.dispose();
}
