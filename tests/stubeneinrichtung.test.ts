/** D1745, D1762. Einrichtung der einfachen Stuben und Zufluchten, ohne Browser: Vorgabe aus, alles im Raum, Person und Eingang frei, nur vorhandene Modelle, Freigabe. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { EINGERICHTET, EINRICHTUNG_VORGABE, eingerichteteRaeume, hatEinrichtung, hatStubenbild } from '../src/ui/oberflaeche.js';
import { ANSICHT, baueStube, RAUM, type InnenArt } from '../src/world/stube.js';
import { baueEinrichtung, einrichtungsschritte, RAEUME } from '../src/world/stubeneinrichtung.js';

test('Vorgabe aus, jeder Raum gehört zu einem Ort mit einfacher Stube', () => {
  assert.deepEqual(EINRICHTUNG_VORGABE, []);
  assert.deepEqual(eingerichteteRaeume('1'), EINGERICHTET);
  assert.deepEqual(eingerichteteRaeume('0'), []);
  // Ein Raum allein nimmt keinen anderen mit, Unbekanntes schaltet nichts.
  assert.deepEqual(eingerichteteRaeume('remise-am-steig'), ['remise-am-steig']);
  assert.deepEqual(eingerichteteRaeume('terrasse-saal,nirgendwo'), ['terrasse-saal']);
  assert.deepEqual([...EINGERICHTET].sort(), Object.keys(RAEUME).sort());
  for (const id of EINGERICHTET) {
    assert.equal(hatEinrichtung(id), false);
    assert.equal(hatStubenbild(id), false);
    assert.ok(JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')).innen in RAUM, id);
  }
});

test('Jeder Raum entsteht in Häppchen, auch Papier und Bündeln, und wird derselbe wie am Stück', () => {
  for (const id of EINGERICHTET) {
    const art = JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')).innen as InnenArt, fenster = baueStube(art, id).fenster;
    let n = 0; const s = einrichtungsschritte(art, id, fenster); let r = s.next(); for (; !r.done; r = s.next()) n++;
    const { bau } = r.value, alt = baueEinrichtung(art, id, fenster).bau; assert.ok(n > 200, `${id}: nur ${n} Schritte`);
    for (const a of bau.nachher) { let k = 0; for (const _ of a) k++; assert.ok(k > 30, `${id}: Papier in ${k} Schritten`); }
    let b = 0; for (const _ of bau.buendelschritte()) b++; assert.ok(b > 10, `${id}: ${b} Schritte beim Bündeln`); alt.buendeln();
    const summe = (g: THREE.Group) => g.children.map(o => o instanceof THREE.Mesh ? (o.geometry.attributes.position!.array as Float32Array).reduce((a, x) => a + x, 0) : 0);
    assert.deepEqual(summe(bau.gruppe), summe(alt.gruppe), id); bau.loese(); alt.loese();
  }
});

test('Tücher zählen ins Raumpaket von 8 MB (D1655)', () => {
  const groesse = (o: string): number => readdirSync(o, { withFileTypes: true }).reduce((n, d) => n + (d.isDirectory() ? groesse(`${o}/${d.name}`) : statSync(`${o}/${d.name}`).size), 0);
  assert.ok(groesse('public/stuben') <= 8_000_000);
});

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
// Im Schuppen am Nordufer hängt der Spind am Spielstand, beide Fälle müssen passen.
for (const [id, offen] of EINGERICHTET.flatMap((id): [string, boolean?][] => id === 'schuppen-nordufer' ? [[id, false], [id, true]] : [[id]])) test(`${id}${offen ? ' · Spind offen' : ''} · im Raum, Person und Eingang frei, begrenzt, Freigabe`, async () => {
  const ort = JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')), art = ort.innen as InnenArt, stube = baueStube(art, id), bewohnt = ort.art === 'bewohner';
  const { bau, plaetze, fensterstand } = baueEinrichtung(art, id, stube.fenster, offen), { b, t } = RAUM[art], h = ANSICHT[id]?.hoch ?? RAUM[art].h;
  bau.gruppe.updateMatrixWorld(true);
  // Wände sind 12 cm stark, das Fensterbrett und die Dielen gehören dazu.
  // Die Remise ist links breiter als ihr Grundmaß (`anbau`), der Saal höher (`hoch`), überall sonst gilt `RAUM`.
  const raum = new THREE.Box3(new THREE.Vector3(-b / 2 - (ANSICHT[id]?.anbau ?? 0) - .13, -.05, -t / 2 - .13), new THREE.Vector3(b / 2 + .13, h + .07, t / 2 + .13));
  let dreiecke = 0;
  bau.gruppe.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const kasten = new THREE.Box3().setFromObject(o), g = o.geometry as THREE.BufferGeometry;
    assert.ok(raum.containsBox(kasten), `${o.name || g.type} ragt hinaus: ${kasten.min.toArray().map(v => v.toFixed(2))} bis ${kasten.max.toArray().map(v => v.toFixed(2))}`);
    dreiecke += (g.index?.count ?? g.attributes.position.count) / 3 * (o instanceof THREE.InstancedMesh ? o.count : 1);
  });
  // Gezählt wird, was gezeichnet wird: auch die gefallenen Tücher und alle geladenen festen Stücke.
  for (const [name] of plaetze) for (const m of (await io.read(`public/stuben/${name}.glb`)).getRoot().listMeshes()) for (const p of m.listPrimitives()) dreiecke += p.getIndices()!.getCount() / 3;
  assert.ok(dreiecke > 10_000 && dreiecke < 80_000, `${dreiecke} Dreiecke`);
  // Zwischen Tür und Person steht nichts: Strahlen vom Auge auf Kopf, Brust und Knie, über die Schulterbreite.
  const [x, , z] = stube.figur.ort, auge = new THREE.Vector3(...stube.kamera.ort), strahl = new THREE.Raycaster();
  if (bewohnt) for (const y of [.5, 1.1, 1.65]) for (const s of [-.24, 0, .24]) {
    const ziel = new THREE.Vector3(x + s, y, z), weg = ziel.clone().sub(auge);
    strahl.set(auge, weg.clone().normalize()); strahl.far = weg.length();
    assert.equal(strahl.intersectObject(bau.gruppe).length, 0, `verdeckt bei ${ziel.toArray()}`);
  }
  // Auf ihrem Platz steht nichts: Zylinder von 25 cm Halbmesser über dem Boden.
  bau.gruppe.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const p = o.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y > .02 && v.y < 1.8) {
      if (bewohnt) assert.ok(Math.hypot(v.x - x, v.z - z) > .25, `${o.name || o.geometry.type} steht in der Person`);
      // Der Eingang: 60 cm tief, 1,2 m breit vor der Kamera in der Tür.
      assert.ok(v.z < t / 2 - .6 || Math.abs(v.x - auge.x) > .6, `${o.name || o.geometry.type} steht im Eingang`);
    }
  });
  // Rostfahnen und Schmutzfilm nimmt `tools/mess/stubendurchdringung.ts` aus. Das gilt nur, solange beide flach aufliegen: höchstens 3 mm dick, höchstens 5 mm von ihrer Fläche.
  const flach = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.z - g.boundingBox!.min.z; }, hart = bau.gruppe.children.filter(o => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.name !== 'Scheibenschmutz');
  const film = bau.gruppe.children.find(o => o.name === 'Scheibenschmutz') as THREE.Mesh, amFenster = fensterstand.clone().invert(), v = new THREE.Vector3();
  assert.ok(flach(film.geometry.clone().applyMatrix4(film.matrixWorld).applyMatrix4(amFenster)) <= .003, 'Schmutzfilm zu dick');
  for (let i = 0; i < film.geometry.attributes.position!.count; i++) {
    const vor = v.fromBufferAttribute(film.geometry.attributes.position!, i).applyMatrix4(film.matrixWorld).applyMatrix4(amFenster).z - (stube.fenster.mitte[2] - .02);
    assert.ok(vor > 0 && vor <= .005, `Schmutzfilm ${(vor * 1000).toFixed(1)} mm vor der Scheibe`);
  }
  const fahnen = bau.gruppe.children.filter((o): o is THREE.InstancedMesh => o.name === 'Naegel' && o instanceof THREE.InstancedMesh), lage = new THREE.Matrix4(), aus = new THREE.Vector3();
  for (const n of fahnen) {
    assert.ok(flach(n.geometry) <= .003, 'Rostfahne zu dick');
    for (let i = 0; i < n.count; i++) {
      n.getMatrixAt(i, lage); aus.setFromMatrixColumn(lage, 2).normalize();
      // Nagelkopf und Spitze der Fahne.
      for (const y of [0, -.155]) {
        v.set(0, y, 0).applyMatrix4(lage); strahl.set(v.clone().addScaledVector(aus, .005), aus.clone().negate()); strahl.far = .01;
        assert.ok(strahl.intersectObjects(hart, false).length, `Rostfahne ${i} liegt bei ${v.toArray().map(c => c.toFixed(3))} nicht auf`);
      }
    }
  }
  for (const [name, a, y, c] of plaetze) {
    assert.ok(existsSync(`public/stuben/${name}.glb`), name);
    assert.ok(raum.containsPoint(new THREE.Vector3(a, y, c)) && (!bewohnt || Math.hypot(a - x, c - z) > .45), name);
  }
  bau.buendeln(); bau.loese();
  assert.equal(bau.gruppe.children.length, 0);
  stube.geometrie.dispose();
});
