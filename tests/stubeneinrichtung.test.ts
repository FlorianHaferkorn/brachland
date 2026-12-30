/** D1745. Einrichtung der einfachen Stuben, ohne Browser: Vorgabe aus, alles im Raum, Person frei, nur vorhandene Modelle, Freigabe. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { EINGERICHTET, EINRICHTUNG, hatEinrichtung, hatStubenbild } from '../src/ui/oberflaeche.js';
import { baueStube, RAUM, type InnenArt } from '../src/world/stube.js';
import { baueEinrichtung, RAEUME } from '../src/world/stubeneinrichtung.js';

test('Vorgabe aus, jeder Raum gehört zu einem Ort mit einfacher Stube', () => {
  assert.equal(EINRICHTUNG, false);
  assert.deepEqual([...EINGERICHTET].sort(), Object.keys(RAEUME).sort());
  for (const id of EINGERICHTET) {
    assert.equal(hatEinrichtung(id), false);
    assert.equal(hatStubenbild(id), false);
    assert.ok(JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')).innen in RAUM, id);
  }
});

for (const id of EINGERICHTET) test(id + ' · im Raum, Person frei, begrenzt, Freigabe', () => {
  const art = JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')).innen as InnenArt, stube = baueStube(art, id);
  const { bau, plaetze } = baueEinrichtung(art, id, stube.fenster), { b, t, h } = RAUM[art];
  bau.gruppe.updateMatrixWorld(true);
  // Wände sind 12 cm stark, das Fensterbrett und die Dielen gehören dazu.
  const raum = new THREE.Box3(new THREE.Vector3(-b / 2 - .13, -.05, -t / 2 - .13), new THREE.Vector3(b / 2 + .13, h + .07, t / 2 + .13));
  let dreiecke = 0;
  bau.gruppe.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const kasten = new THREE.Box3().setFromObject(o), g = o.geometry as THREE.BufferGeometry;
    assert.ok(raum.containsBox(kasten), `${o.name || g.type} ragt hinaus: ${kasten.min.toArray().map(v => v.toFixed(2))} bis ${kasten.max.toArray().map(v => v.toFixed(2))}`);
    dreiecke += (g.index?.count ?? g.attributes.position.count) / 3 * (o instanceof THREE.InstancedMesh ? o.count : 1);
  });
  assert.ok(dreiecke > 10_000 && dreiecke < 80_000, `${dreiecke} Dreiecke`);
  // Zwischen Tür und Person steht nichts: Strahlen vom Auge auf Kopf, Brust und Knie, über die Schulterbreite.
  const [x, , z] = stube.figur.ort, auge = new THREE.Vector3(...stube.kamera.ort), strahl = new THREE.Raycaster();
  for (const y of [.5, 1.1, 1.65]) for (const s of [-.24, 0, .24]) {
    const ziel = new THREE.Vector3(x + s, y, z), weg = ziel.clone().sub(auge);
    strahl.set(auge, weg.clone().normalize()); strahl.far = weg.length();
    assert.equal(strahl.intersectObject(bau.gruppe).length, 0, `verdeckt bei ${ziel.toArray()}`);
  }
  // Auf ihrem Platz steht nichts: Zylinder von 25 cm Halbmesser über dem Boden.
  bau.gruppe.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const p = o.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y > .02 && v.y < 1.8) assert.ok(Math.hypot(v.x - x, v.z - z) > .25, `${o.name || o.geometry.type} steht in der Person`);
  });
  for (const [name, a, y, c] of plaetze) {
    assert.ok(existsSync(`public/stuben/${name}.glb`), name);
    assert.ok(raum.containsPoint(new THREE.Vector3(a, y, c)) && Math.hypot(a - x, c - z) > .45, name);
  }
  bau.buendeln(); bau.loese();
  assert.equal(bau.gruppe.children.length, 0);
  stube.geometrie.dispose();
});
