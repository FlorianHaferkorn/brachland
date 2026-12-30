/** D1500 · Haus und Garten bis zum gemeinsamen Zeichenpuffer des Spiels verfolgen. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Mesh, ShaderLib, Vector3, type BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ladeSpielwelt, type Spielwelt } from '../tools/spielwelt.js';
import { aktualisiereKachelpuffer, sammleKachel, type Kachelsammlung } from '../src/world/kachelgruppen.js';
import { hofbauten } from '../content/hofbauten.json';

type Bestand = { attribute: string; wand: (number | null)[]; hof: string[] };

function merkmale(g: BufferGeometry) {
  const anzahl = g.getAttribute('position').count, ecken = g.index?.count ?? anzahl;
  assert.ok(anzahl > 0 && ecken > 0 && ecken % 3 === 0);
  return [g.index ? 'indiziert' : 'frei', ...Object.entries(g.attributes).map(([name, a]) => {
    assert.equal(a.count, anzahl, name);
    return `${name}/${a.itemSize}/${a.array.constructor.name}/${a.normalized}`;
  }).sort()].join(' ');
}

// Wie tools/hausmessung.ts: senkrechte Putz- und Holzdreiecke, dazu Blockholz und Beton.
// Ruinenmauern und Steinstufen tragen beide Rolle 3. Davon nur Dreiecke in einer
// Grundrissebene zählen (1 mm Float32-Toleranz wie bei der Anschlussprüfung).
function wandflaeche(g: BufferGeometry, ab: number, bis: number, ringe?: ReturnType<Spielwelt['umrisse']>) {
  const kanten = ringe?.flatMap(ring => ring.slice(1).map(([x,z], i) => {
    const dx = x - ring[i][0], dz = z - ring[i][1], l = Math.hypot(dx,dz);
    return (v: Vector3) => Math.abs((v.x-x)*dz - (v.z-z)*dx) < .001*l;
  }));
  const p = g.getAttribute('position'), r = g.getAttribute('rolle');
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let summe = 0;
  for (let i = ab; i < bis; i += 3) {
    const j = g.index?.getX(i) ?? i;
    const rolle = r?.getX(j) ?? 0;
    if (rolle !== 0 && rolle !== 1 && rolle !== 1.25 && rolle !== 3 && Math.abs(rolle - 3.65) > .001) continue;
    a.fromBufferAttribute(p, j);
    b.fromBufferAttribute(p, g.index?.getX(i+1) ?? i+1);
    c.fromBufferAttribute(p, g.index?.getX(i+2) ?? i+2);
    if (rolle === 3 && !kanten?.some(an => an(a) && an(b) && an(c))) continue;
    b.sub(a).cross(c.sub(a));
    const doppelt = b.length();
    if (Math.abs(b.y) < .001 * doppelt) summe += doppelt / 2;
  }
  return summe;
}

// Der Modellhof hat wie im Spiel eigene Netze. Nur die Bilddateien entfallen in Node.
async function modellhof(modell: string, hof: string[]) {
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(parser => ({
    name: 'NurGeometrie',
    beforeRoot: async () => {
      for (const netz of parser.json.meshes) for (const teil of netz.primitives) delete teil.material;
    },
  }));
  const daten = readFileSync(`public/bauten/${modell}.glb`);
  const { scene } = await lader.parseAsync(Uint8Array.from(daten).buffer, '');
  scene.updateMatrixWorld(true);
  let wand = 0;
  scene.traverse(n => {
    if (!(n instanceof Mesh)) return;
    const g = n.geometry.applyMatrix4(n.matrixWorld);
    hof.push(n.name + ' ' + merkmale(g));
    if (/^(putz|holz_block|holz_brett)$/.test(n.name)) wand += wandflaeche(g, 0, g.index?.count ?? g.attributes.position.count);
    g.dispose();
  });
  assert.ok(wand > 0, modell);
  return wand;
}

async function baue(region: string, schalter: string): Promise<Bestand> {
  const spiel = await ladeSpielwelt(region, schalter);
  const { baueGartenKachel } = await import('../src/world/baender.js');
  const { HAUSZUGANG_AN } = await import('../src/world/echt.js');
  assert.equal(HAUSZUGANG_AN, !!schalter);
  const satz = spiel.baender(), wand: (number | null)[] = [], hof: string[] = [];
  // D155: Das Stauwehr hält OSM-Flächen frei. Das Schieberhaus 70 bleibt zwingend im Test.
  const { gesperrt } = await import('../src/world/bauwerke.js');
  const frei = new Set(region === 'oental' ? [66,67,68,69,247,248,249,251,256,258,272,1749] : []);
  for (const i of frei) {
    const p = spiel.welt.gebaeude[i].punkte.map(spiel.nachWelt);
    assert.ok(gesperrt(p.reduce((s,q) => s+q[0],0)/p.length, p.reduce((s,q) => s+q[1],0)/p.length, 'haeuser'));
    wand[i] = null;
  }
  let attribute = '', gemischt = 0;
  for (const i of spiel.ersetzt) {
    const bau = hofbauten.find(h => h.region === region && h.gebaeude === i)!;
    wand[i] = await modellhof(bau.modell, hof);
  }
  // Wie LodBaender, jeweils nur eine 4×4-Gruppe im Speicher. Die Reihenfolge
  // im gemeinsamen Puffer ist die der sortierten Quellen.
  const gruppen = new Map<string, ReturnType<typeof spiel.kacheln>>();
  for (const k of spiel.kacheln()) {
    const id = `${k.ix >> 2}:${k.iz >> 2}`;
    if (!gruppen.has(id)) gruppen.set(id, []);
    gruppen.get(id)!.push(k);
  }
  for (const [id, kacheln] of gruppen) {
    const sammlung: Kachelsammlung = new Map(), haeuser = new Map<BufferGeometry, { nummern: number[]; anfang: number[] }>();
    for (const k of kacheln) {
      const nummern = satz.gebaeude.get(`${k.ix}:${k.iz}`)?.filter(i => !spiel.ersetzt.has(i));
      if (nummern?.length) {
        const anfang: number[] = [];
        const g = spiel.baueHauskachel(nummern, anfang);
        assert.equal(anfang.length, nummern.length);
        anfang.push(g?.attributes.position.count ?? 0);
        for (const [j, i] of nummern.entries()) {
          assert.equal(anfang[j+1] > anfang[j], !frei.has(i), `${region} Haus ${i} in Kachel ${id}`);
        }
        if (g) {
          g.name = `Haus ${nummern} (Kachel ${k.ix}:${k.iz})`;
          attribute ||= merkmale(g);
          assert.equal(merkmale(g), attribute, `Haus ${nummern}`);
          haeuser.set(g, { nummern, anfang });
          sammleKachel(sammlung, k, g, 'haus');
        }
      }
      const garten = baueGartenKachel(spiel.feld, satz, k, 0);
      if (garten) {
        garten.name = `Garten (Kachel ${k.ix}:${k.iz})`;
        sammleKachel(sammlung, k, garten, 'haus');
      }
    }
    if (!sammlung.size) continue;
    const gruppe = aktualisiereKachelpuffer(new Map(), sammlung).get('haus:' + id);
    assert.ok(gruppe, `${region} ${schalter} Gruppe ${id} fehlt, Häuser ${[...haeuser.values()].flatMap(h => h.nummern)}`);
    const { geometrie, quellen } = gruppe;
    if (haeuser.size && haeuser.size < quellen.length) gemischt++;
    assert.equal(merkmale(geometrie), attribute || merkmale(quellen[0]));
    const ebene = geometrie.getAttribute('laibung');
    assert.equal(ebene.itemSize, 3);
    let ab = 0;
    for (const g of quellen) {
      const bis = ab + (g.index?.count ?? g.attributes.position.count);
      const h = haeuser.get(g);
      if (h) for (const [j, i] of h.nummern.entries()) {
        if (frei.has(i)) continue;
        wand[i] = wandflaeche(geometrie, ab + h.anfang[j], ab + h.anfang[j+1], spiel.umrisse(i));
      }
      if (!h) for (let j = ab; j < bis; j++) {
        assert.ok(ebene.getX(j) === 0 && ebene.getY(j) === 0 && ebene.getZ(j) === 0, g.name);
      }
      ab = bis;
      g.dispose();
    }
    assert.equal(ab, geometrie.index?.count ?? geometrie.attributes.position.count);
    geometrie.dispose();
  }
  assert.ok(gemischt > 0);
  const { baueHausMaterial } = await import('../src/world/hausmaterial.js');
  const material = baueHausMaterial(undefined, undefined, region === 'fahlmoos');
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1]);
  assert.match(shader.vertexShader, /dot\(cameraPosition.xz, laibung.xy\) < laibung.z/);
  material.dispose();
  for (const i of spiel.welt.gebaeude.keys()) {
    const flaeche = wand[i];
    if (!frei.has(i)) assert.ok(flaeche !== null && Number.isFinite(flaeche) && flaeche > 0, `${region} Haus ${i} ohne Wand`);
  }
  return { attribute, wand, hof };
}

// Die Adressschalter werden beim Modulimport ausgewertet.
async function lauf(region: string, schalter: string): Promise<Bestand> {
  const { stdout } = await promisify(execFile)(process.execPath,
    [...process.execArgv, fileURLToPath(import.meta.url), region, schalter]);
  return JSON.parse(stdout);
}

if (process.argv[2]) {
  console.log(JSON.stringify(await baue(process.argv[2], process.argv[3])));
} else {
  await Promise.all(['fahlmoos', 'oental'].map(async region => {
    const [aus, an] = await Promise.all([lauf(region, ''), lauf(region, 'hauszugang=1')]);
    assert.equal(an.attribute, aus.attribute);
    assert.deepEqual(an.hof, aus.hof);
    assert.equal(an.wand.length, aus.wand.length);
    for (const [i, vorher] of aus.wand.entries()) {
      const nachher = an.wand[i];
      if (vorher === null) assert.equal(nachher, null);
      else assert.ok(nachher !== null && nachher >= vorher * .95, `${region} Haus ${i}: ${vorher} → ${nachher} m²`);
    }
    console.log(`${region}: ${aus.wand.filter(w => w !== null).length} Häuser mit und ohne Hauszugang geprüft. Wandfläche je Haus mindestens 95 % des Ausgangswerts.`);
  }));
}
