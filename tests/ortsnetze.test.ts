/** D566. Die Ortsakte bestimmt die Region im eigenen Exportprozess.
 * Alle fünf Beispiele müssen wieder lesbare Schattenwerfer im lokalen Bezugssystem liefern. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { Box3, Matrix4, Vector3 } from 'three';
import { dekodiereOrtlicht, packeLichtfelder } from '../src/world/regionslicht.js';
import lichtregister from '../public/ortlicht/register.json';
import { Akte } from '../tools/ortlogik.js';
import { ortsnetze } from '../tools/ortsnetze.js';

// D567. Das Spiel muss auch ohne lokalen Backordner die richtigen Lichtfelder laden.
const register = JSON.parse(readFileSync('public/ortlicht/register.json', 'utf8'));
const ids: string[] = register.felder.map((f: { id: string }) => f.id);
assert.deepEqual(ids, [...new Set(ids)].sort());
assert.ok(!ids.includes('felsmulde'), 'Felsmulde lädt weiterhin über das Bauregister');
for (const id of ['fahlmoos', 'hochrunst', 'milbinger', 'stauwehr', 'hof708']) assert.ok(ids.includes(id), id);
// Je Region alle Zeilen einschließlich der ersten und letzten Schicht prüfen.
for (const region of new Set(lichtregister.felder.map(f => f.region))) {
  const daten = lichtregister.felder.filter(f => f.region === region).map(lage => ({
    lage, feld: dekodiereOrtlicht(Uint8Array.from(readFileSync('public/ortlicht/'+lage.id+'.bin')).buffer),
  }));
  const {karte,felder} = packeLichtfelder(daten);
  const {width,height,data} = karte.image;
  let z = 0;
  for (const [i,{lage,feld}] of daten.entries()) {
    assert.equal(felder[i].raster.w,z);
    assert.deepEqual(felder[i].start,feld.start.clone().add(new Vector3(lage.x,lage.y,lage.z)));
    const {x:nx,y:ny,z:nz} = feld.masse;
    for (const [ebene,teil] of [feld.himmel,feld.reflex].entries()) {
      for (let k=0;k<nz;k++) for (let j=0;j<ny;j++) {
        const a = 4*nx*(j+ny*k);
        const b = 4*width*(j+ebene*ny+(z+k)*height);
        assert.deepEqual(data!.subarray(b,b+4*nx),teil.image.data!.subarray(a,a+4*nx));
      }
    }
    z += nz;
  }
  assert.equal(z,karte.image.depth);
}
const ziel = mkdtempSync(join(tmpdir(), 'brachland-ortsnetze-'));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
try {
  for (const [i, id] of ids.entries()) {
    assert.match(id, /^[a-z0-9-]+$/);
    const a = Akte.parse(JSON.parse(readFileSync('tools/ort/' + id + '.json', 'utf8')));
    const daten = readFileSync(join('public/ortlicht', id + '.bin'));
    const version = createHash('sha256').update(daten).digest('hex').slice(0, 16);
    assert.deepEqual(register.felder[i], { id: a.id, region: a.region, x: a.ursprung.x, y: a.h0, z: a.ursprung.z, version });
    const [format, nx, ny, nz] = new Float32Array(daten.buffer, daten.byteOffset, 11);
    const groesse = nx * ny * nz * 4;
    assert.equal(format, 565);
    assert.equal(daten.length, 44 + 2 * groesse);
    const himmel = daten.subarray(44, 44 + groesse);
    assert.ok(himmel.some((v, k) => k % 4 === 3 && v < 100), id + ' hat Schatten');
    assert.ok(himmel.some((v, k) => k % 4 === 3 && v === 255), id + ' hat freien Himmel');
    assert.ok(daten.subarray(44 + groesse).some((v, k) => k % 4 !== 3 && v > 0), id + ' hat reflektiertes Licht');
    const pfad = join(ziel, id, 'ortsnetze');
    assert.equal(ortsnetze(a, true, ziel), 'geplant');
    assert.ok(!existsSync(pfad));
    assert.equal(ortsnetze(a, false, ziel), 'gebaut');
    assert.equal(ortsnetze(a, false, ziel), 'aktuell');
    for (const teil of ['boden', 'bauten']) {
      const glb = join(pfad, id + '-' + teil + '.glb');
      const doc = await io.read(glb);
      const box = new Box3(),
        punkt = new Vector3();
      const p: number[] = [];
      for (const knoten of doc.getRoot().listNodes()) {
        const welt = new Matrix4().fromArray(knoten.getWorldMatrix());
        for (const prim of knoten.getMesh()?.listPrimitives() ?? []) {
          const xyz = prim.getAttribute('POSITION')!;
          for (let i = 0; i < xyz.getCount(); i++)
            box.expandByPoint(punkt.fromArray(xyz.getElement(i, p)).applyMatrix4(welt));
        }
      }
      assert.ok(!box.isEmpty() && [...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite));
      assert.ok(box.distanceToPoint(new Vector3()) < 20, id + ' ' + teil + ' liegt am Aktenursprung');
      if (teil === 'boden') assert.ok(box.min.x <= -48 && box.max.x >= 48 && box.min.z <= -48 && box.max.z >= 48);
      const bestand = readFileSync(glb);
      writeFileSync(glb, 'defekt');
      assert.equal(ortsnetze(a, true, ziel), 'geplant');
      writeFileSync(glb, bestand);
    }
  }
} finally {
  rmSync(ziel, { recursive: true, force: true });
}
