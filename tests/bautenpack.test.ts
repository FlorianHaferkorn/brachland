/**
 * Der Transportcodec darf das gezeichnete Bauwerk nicht veraendern.
 * Gegenprobe mit dem GLTFLoader/Decoder der Engine, nicht nur mit dem Encoderpaket:
 * Attribute, Weltmatrix und Material bleiben exakt, Dreiecke behalten Reihenfolge und Winding.
 * Meshopt darf lediglich die drei Eckindizes eines Dreiecks zyklisch drehen.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { entpackeSchattenindizes, nutzeStauwehrSchatten, passendeStauwehrfelder, teileStauwehrnetz } from '../src/world/stauwehrfelder.js';
import STROEMUNG from '../content/stauwehr-stroemung.json';
import REGISTER from '../public/bauten/register.json';
import { packeBauwerk } from '../tools/bautenpack.js';

const ziel = mkdtempSync(join(tmpdir(), 'brachland-bautenpack-'));
const decoder = typeof MeshoptDecoder === 'function' ? MeshoptDecoder() : MeshoptDecoder;
const loader = new GLTFLoader().setMeshoptDecoder(decoder);

async function lade(pfad: string, felderPruefen = false, leser = loader) {
  const daten = readFileSync(pfad);
  const gltf = await leser.parseAsync(daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.byteLength), '');
  gltf.scene.updateMatrixWorld(true);
  const netze: Mesh[] = [];
  gltf.scene.traverse(o => { if (o instanceof Mesh) netze.push(o); });
  if (felderPruefen) {
    assert(await passendeStauwehrfelder(gltf.parser), 'Sichtregister gehört zur geladenen Quelle.');
    const bin = Uint8Array.from(readFileSync('public/bauten/stauwehr-schattenindex.bin')).buffer;
    const indizes = await entpackeSchattenindizes(bin);
    assert.deepEqual([...(indizes?.keys() ?? [])].sort(), ['Schilf', 'WaldHolz']);
    // Historische D500-Netze abzüglich der exakt vermessenen Freistellung von D503.
    const dreiecke = { Schilf: 83200-1897, WaldHolz: 253584-2024, WaldLaub: 242000-8640, WaldNadeln: 163880-3000 };
    for(const [name,anzahl] of Object.entries(dreiecke)){
      assert.equal(netze.find(n=>n.name===name)?.geometry.index?.count,anzahl*3,
        name+' muss alle außerhalb von Gebäude und Zufahrt erhaltenen Dreiecke enthalten.');
    }
    const bytes = [...indizes!.values()].reduce((n, idx) => n + idx.byteLength, 0);
    assert.equal(bytes, 4 * 3 * (dreiecke.WaldHolz + dreiecke.Schilf), 'Ein zusätzlicher 32-Bit-Index je Ecke aller Schattenfelder.');
    assert(bin.byteLength <= bytes * 0.30, 'Gebündelter Download unter 30 % der entpackten Indexbytes.');
    const ecke = new Vector3();
    let gesamt = 0;
    for (const netz of netze) {
      const aufheben = teileStauwehrnetz(netz, 0);
      if (!aufheben) continue;
      let anzahl = 0;
      for (const teil of netz.children) {
        assert(teil instanceof Mesh && teil.material === netz.material);
        const g = teil.geometry;
        assert.equal(g.attributes.position, netz.geometry.attributes.position);
        const { start, count } = g.drawRange;
        anzahl += count;
        for (let i = start; i < start + count; i++) {
          ecke.fromBufferAttribute(g.attributes.position, g.index!.getX(i));
          assert(g.boundingBox!.containsPoint(ecke), 'Sichtfeld muss jede Dreiecksecke einschließen.');
        }
      }
      assert.equal(anzahl, netz.geometry.index!.count);
      const schattenindex = indizes!.get(netz.name);
      if (schattenindex) {
        const farbfelder = netz.children.map(o => o as Mesh);
        netz.castShadow = true;
        for (const f of farbfelder) f.castShadow = true;
        const loese = nutzeStauwehrSchatten(netz, schattenindex, 1);
        assert(loese, netz.name + ' verwendet den gebackenen Schattenindex.');
        const tiefe = netz.children.at(-1) as Mesh;
        assert(!netz.castShadow && farbfelder.every(f => !f.castShadow));
        assert(tiefe.castShadow && tiefe.layers.mask === 2 && netz.layers.mask === 1);
        assert.equal(tiefe.children.length, farbfelder.length);
        assert.equal(tiefe.geometry.index?.array, schattenindex);
        const p = netz.geometry.attributes.position;
        for (let j = 0; j < farbfelder.length; j++) {
          const s = tiefe.children[j] as Mesh, f = farbfelder[j];
          assert(s.castShadow && s.layers.mask === 2);
          assert.deepEqual(Object.keys(s.geometry.attributes), ['position']);
          assert.equal(s.geometry.attributes.position, p);
          assert.equal(s.geometry.index, tiefe.geometry.index);
          assert.deepEqual(s.geometry.boundingBox, f.geometry.boundingBox);
          assert.deepEqual(s.geometry.drawRange, f.geometry.drawRange);
          const { start, count } = f.geometry.drawRange;
          for (let i = start; i < start + count; i++) {
            const a = f.geometry.index!.getX(i), b = s.geometry.index!.getX(i);
            if (p.getX(a) !== p.getX(b) || p.getY(a) !== p.getY(b) || p.getZ(a) !== p.getZ(b))
              assert.fail(netz.name + ' Schattenecke verschieden bei Index ' + i);
          }
        }
        loese();
        assert(netz.castShadow && farbfelder.every(f => f.castShadow));
        assert.equal(netz.children.length, farbfelder.length);
      }
      gesamt += anzahl / 3;
      aufheben();
      assert.equal(netz.children.length, 0);
    }
    assert.equal(gesamt, Object.values(dreiecke).reduce((sum,n)=>sum+n,0));
  }
  return netze;
}

function materialwerte(material: Mesh['material']) {
  assert(!Array.isArray(material));
  assert(material instanceof MeshStandardMaterial);
  return {
    name: material.name, farbe: material.color.toArray(), emissiv: material.emissive.toArray(),
    rauheit: material.roughness, metall: material.metalness, deckkraft: material.opacity,
    alphaTest: material.alphaTest, transparent: material.transparent, seite: material.side,
    vertexfarbe: material.vertexColors, flat: material.flatShading,
  };
}

try {
  // Die Bugwellen sind im Weltraster verankert. Verschiebt ein neuer Export
  // einen der umströmten Blöcke, müssen seine Wasserkoordinaten mitwandern.
  const wehr = REGISTER.bauwerke.find(b => b.name === 'stauwehr')!;
  const geometrieLeser = new GLTFLoader().setMeshoptDecoder(decoder).register(parser => ({
    name: 'NurGeometrie',
    beforeRoot: async () => {
      // Der Strömungstest braucht die originalen Netze und Matrizen, der Node-Prozess
      // hat keinen WebP-Bilddecoder für die Fassadenmaterialien im selben GLB.
      for (const netz of parser.json.meshes) for (const teil of netz.primitives) delete teil.material;
    },
  }));
  const felsnetze = (await lade('public/bauten/stauwehr-bauten.glb', false, geometrieLeser)).filter(n => n.name.startsWith('Wasserbloecke') || n.parent?.name === 'Wasserbloecke');
  const punkt = new Vector3();
  for (const block of STROEMUNG.bloecke) {
    const [x,z] = block.mitte, grenzen = new Box3();
    for (const netz of felsnetze) {
      const pos = netz.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        punkt.fromBufferAttribute(pos,i).applyMatrix4(netz.matrixWorld);
        punkt.x += wehr.ursprung.x; punkt.y += wehr.h0; punkt.z += wehr.ursprung.z;
        if (Math.hypot(punkt.x-x,punkt.z-z) < 2.8) grenzen.expandByPoint(punkt);
      }
    }
    assert.ok(!grenzen.isEmpty(), 'Strömungsanker liegt an einem Wasserblock');
    assert.ok(Math.abs((grenzen.min.x+grenzen.max.x)/2-x)<.03 && Math.abs((grenzen.min.z+grenzen.max.z)/2-z)<.03);
    assert.ok(Math.abs(grenzen.min.y-block.unterkante)<.03 && Math.abs(grenzen.max.y-block.oberkante)<.03);
    assert.ok(Math.abs(Math.hypot(...block.richtung)-1)<.001);
  }
  for (const name of ['stauwehr-gruen', 'felsmulde-gruen']) {
    const quelle = `public/bauten/${name}.glb`;
    const ausgabe = join(ziel, name + '.glb');
    const original = readFileSync(quelle);
    const mass = await packeBauwerk(quelle, ausgabe, true);
    assert.deepEqual(readFileSync(quelle), original, 'Die separate Ausgabe veraendert ihre Quelle nicht.');
    assert(mass.nachher <= mass.vorher, `${name}: Wiederholtes Packen darf die Datei nicht vergroessern.`);
    const glb = readFileSync(ausgabe);
    const kopf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
    assert(kopf.extensionsRequired?.includes('EXT_meshopt_compression'), `${name}: Transportcodec ist erforderlich.`);
    assert(kopf.bufferViews.some((v: { extensions?: Record<string, unknown> }) => v.extensions?.EXT_meshopt_compression), `${name}: Geometrie wird tatsaechlich komprimiert.`);
    const vorher = await lade(quelle, name === 'stauwehr-gruen'), nachher = await lade(ausgabe);
    assert.equal(nachher.length, vorher.length, `${name}: Netzanzahl`);
    for (let i = 0; i < vorher.length; i++) {
      const a = vorher[i], b = nachher[i];
      assert.equal(b.name, a.name, 'Namen steuern Blattloecher im Bauwerk.');
      assert.deepEqual(b.matrixWorld.elements, a.matrixWorld.elements, `${a.name}: Weltmatrix`);
      assert.deepEqual(materialwerte(b.material), materialwerte(a.material), `${a.name}: Material`);
      assert.deepEqual(b.geometry.groups, a.geometry.groups, `${a.name}: Materialgruppen`);
      const semantiken = Object.keys(a.geometry.attributes).sort();
      assert.deepEqual(Object.keys(b.geometry.attributes).sort(), semantiken, `${a.name}: Attributsatz`);
      for (const semantik of semantiken) {
        const alt = a.geometry.getAttribute(semantik), neu = b.geometry.getAttribute(semantik);
        assert.equal(neu.itemSize, alt.itemSize, `${a.name}/${semantik}: Komponenten`);
        assert.equal(neu.normalized, alt.normalized, `${a.name}/${semantik}: Normalisierung`);
        assert.equal(neu.count, alt.count, `${a.name}/${semantik}: Anzahl`);
        // GLTFLoader kann Attribute interleaved liefern: getComponent liest die wirklichen Werte.
        for (let v = 0; v < alt.count; v++) {
          for (let k = 0; k < alt.itemSize; k++) {
            assert.equal(neu.getComponent(v, k), alt.getComponent(v, k), `${a.name}/${semantik}: Ecke ${v}/${k}`);
          }
        }
      }
      const alt = a.geometry.index!, neu = b.geometry.index!;
      assert.equal(neu.count, alt.count, `${a.name}: Indexanzahl`);
      for (let t = 0; t < alt.count; t += 3) {
        const zyklisch = [0, 1, 2].some(k =>
          alt.getX(t) === neu.getX(t + k) &&
          alt.getX(t + 1) === neu.getX(t + (k + 1) % 3) &&
          alt.getX(t + 2) === neu.getX(t + (k + 2) % 3));
        assert(zyklisch, `${a.name}: Dreieck ${t / 3} hat andere Ecken oder Winding.`);
      }
    }
    console.log(`${name}: ${vorher.length} Netze, Attribute/Material/Weltmatrix/Winding erhalten; ${mass.vorher} → ${mass.nachher} Byte.`);
  }
} finally {
  rmSync(ziel, { recursive: true, force: true });
}
