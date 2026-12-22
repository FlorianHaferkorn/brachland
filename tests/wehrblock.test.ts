import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib';
import { betteWehrblockEin } from '../src/world/wehrblock.js';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=oental&weltlook=1'), configurable: true,
});
const { BAUWERKE } = await import('../src/world/bauwerke.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { Region } = await import('../src/data/schema.js');
const { aufsatzboden, baueHoehenfeld, baueKachelGeometrie, baueKachelraster } = await import('../src/world/lod.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { baueWasserlot } = await import('../src/world/trittflaeche.js');
const { baueWasserKachel, zerlegeBaender } = await import('../src/world/baender.js');

const wehr = BAUWERKE.find(b => b.name === 'stauwehr')!;
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const region = Region.parse(JSON.parse(readFileSync('content/regions/oental.json', 'utf8')));
const strassen = new Map(region.strassenkulisse?.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
const roh = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const feld = { ...roh, feldwegrelief: baueFeldwegrelief(welt, roh, new Set(strassen.keys())) };
const boden = aufsatzboden(feld);
const kachel = baueKachelraster(feld).find(k => Math.abs(k.mitte[0]-1119)<32 && Math.abs(k.mitte[1]-843.5)<32)!;
const decoder = typeof MeshoptDecoder === 'function' ? MeshoptDecoder() : MeshoptDecoder;
const leser = new GLTFLoader().setMeshoptDecoder(decoder).register(parser => ({
  name: 'NurGeometrie',
  beforeRoot: async () => {
    for (const netz of parser.json.meshes) for (const teil of netz.primitives) delete teil.material;
  },
}));
const daten = readFileSync('public/bauten/stauwehr-bauten.glb');
const { scene } = await leser.parseAsync(daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.byteLength), '');
scene.updateMatrixWorld(true);
const netz = scene.getObjectByName('Wasserbloecke') as Mesh;
const g = netz.geometry, p = g.getAttribute('position'), vorher = p.array.slice();
const neu = betteWehrblockEin(netz, wehr, boden)!;
const weltmatrix = netz.matrixWorld.clone();
weltmatrix.elements[12] += wehr.ursprung.x;
weltmatrix.elements[13] += wehr.h0;
weltmatrix.elements[14] += wehr.ursprung.z;

test('Nur der eine Uferblock rückt starr, ohne den GLB-Vorrat oder die Strömungsanker anzutasten', () => {
  assert(neu && neu !== g && netz.geometry === g);
  assert.deepEqual(p.array, vorher);
  assert.deepEqual(neu.index?.array, g.index?.array);
  for (const [name, a] of Object.entries(g.attributes)) {
    if (name !== 'position') assert.deepEqual(neu.getAttribute(name).array, a.array);
  }
  let bewegt = 0;
  const delta = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const alt = new Vector3().fromBufferAttribute(p, i).applyMatrix4(weltmatrix);
    const v = new Vector3().fromBufferAttribute(neu.getAttribute('position'), i);
    // Abstand direkt prüfen. Erneutes Quadrieren des Radius rundet zwei Randpunkte nach außen.
    assert(neu.boundingBox!.containsPoint(v) && neu.boundingSphere!.distanceToPoint(v) <= 0);
    v.applyMatrix4(weltmatrix);
    if (alt.x < 1117 || alt.x > 1121) assert.deepEqual(v, alt);
    else {
      v.sub(alt);
      if (!bewegt++) delta.copy(v);
      assert(v.distanceTo(delta) < 1e-6);
    }
  }
  assert(bewegt > 0 && bewegt < p.count);
  assert(Math.abs(delta.x) < .001 && Math.abs(delta.z+.20) < .001 && delta.y < -.60 && delta.y > -.70);
  const klon = netz.clone();
  klon.geometry = neu;
  klon.updateMatrixWorld(true);
  assert.equal(betteWehrblockEin(klon, wehr, boden), undefined);
  assert.equal(betteWehrblockEin(netz, { ...wehr, name: 'felsmulde' }, boden), undefined);
});

test('Gebautes Ufer trägt den Stein in LOD0–3, Vorderseite sitzt und die Wasserfläche bleibt frei', () => {
  const alt = new Mesh(g, new MeshBasicMaterial({ side: DoubleSide }));
  const fels = new Mesh(neu, alt.material);
  for (const m of [alt, fels]) m.matrixWorld.copy(weltmatrix);
  const lot = new Raycaster(new Vector3(), new Vector3(0, 1, 0));
  const grund = [0,1,2,3].map(l => baueWasserlot([baueKachelGeometrie(feld, kachel, l)], () => 0));
  const satz = zerlegeBaender(welt, feld, strassen, undefined, false, true);
  const wasser = baueWasserlot([baueWasserKachel(feld, satz, kachel, 0)!], (x,z) => grund[0](x,z)!.pegelY);
  const kontakt = [0,0,0,0];
  let vorne = 0, ueberWasser = 0;
  for (let i = -10; i <= 10; i++) for (let j = -12; j <= 12; j++) {
    const x = 1119+i*.1, z = 843.3+j*.1;
    lot.ray.origin.set(x, 40, z);
    const treffer = lot.intersectObject(fels);
    if (!treffer.length) continue;
    const unten = treffer[0].point.y, oben = treffer.at(-1)!.point.y;
    grund.forEach((lies, stufe) => {
      const h = lies(x,z)!.pegelY;
      if (unten <= h && h < oben) {
        kontakt[stufe]++;
        if (stufe === 0 && j >= 0) vorne++;
      }
    });
    const w = wasser(x,z);
    if (w && w.tiefe > 0) {
      ueberWasser++;
      assert(unten > w.pegelY+.05);
    }
  }
  assert(kontakt.every(n => n >= 5) && vorne > 40 && ueberWasser > 10);
  lot.ray.origin.set(1119,40,843.5);
  const h = grund[0](1119,843.5)!.pegelY;
  assert(lot.intersectObject(alt)[0].point.y > h+.25);
  assert(lot.intersectObject(fels)[0].point.y < h && lot.intersectObject(fels).at(-1)!.point.y > h);
});
