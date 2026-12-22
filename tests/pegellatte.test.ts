import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { Color, DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Triangle, Vector3 } from 'three';
import { bauePegellatte } from '../src/world/pegellatte.js';
import { distanz, ladeOentalAntritt, type Punkt } from '../tools/mess/oental-antritt-probe.js';
import route from '../tools/mess/oental-antritt-punkte.json';
import fragment from '../content/fragmente/pegellatte.json';
import type { Weltdaten } from '../src/world/osm.js';

const weltprobe = await ladeOentalAntritt();
const { entpackeWelt, imPolygon } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelGeometrie, baueKachelraster, aufsatzboden, KACHEL } = await import('../src/world/lod.js');
const { baueGebaeude, GROESSE } = await import('../src/world/terrain.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { Region } = await import('../src/data/schema.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const welt = entpackeWelt(lies('public/world/oental.json').welt);
const dachdatei = lies('public/world/oental-lod2.json') as (Weltdaten['gebaeude'][number]['lod2'] | null)[];
const region = Region.parse(lies('content/regions/oental.json'));
const anker = weltprobe.anker(fragment.id);
const modell = bauePegellatte(fragment.region, anker, (x, z) => weltprobe.basisHoehe([x, z]));
assert(modell);
const { netz } = modell;
netz.updateMatrixWorld(true);

const nr = Number(Object.keys(route.halte).find(n => route.halte[n as keyof typeof route.halte].id === fragment.id));
assert(Number.isInteger(nr));
const halt = route.punkte[nr] as [number, number], davor = route.punkte[nr - 1] as [number, number];
const stand: Punkt = [netz.position.x, netz.position.z];
const material = new MeshBasicMaterial({ side: DoubleSide });
const roh = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const feld = { ...roh, feldwegrelief: baueFeldwegrelief(welt, roh,
  new Set(region.strassenkulisse?.flatMap(teil => teil.wege.map(w => w.osmWeg))), false) };
const wohnbauten = welt.gebaeude.flatMap((bau, i) => {
  const ring = bau.punkte.map(weltprobe.punkt);
  if (!ring.some(p => distanz(p, stand) < 38)) return [];
  return [{ ...bau, lod2: dachdatei[i] ?? bau.lod2 }];
});
const hausgeo = baueGebaeude(welt, aufsatzboden(feld), wohnbauten);
assert(hausgeo);
const hausnetz = new Mesh(hausgeo, material);
const bodenteile = baueKachelraster(feld)
  .filter(({ mitte: [x, z] }) => Math.abs(x - stand[0]) < KACHEL / 2 + 9 && Math.abs(z - stand[1]) < KACHEL / 2 + 9)
  .map(kachel => baueKachelGeometrie(feld, kachel, 0, undefined, true))
  .map(geo => new Mesh(geo, material));

after(() => {
  modell.entsorge();
  hausgeo.dispose();
  for (const boden of bodenteile) boden.geometry.dispose();
  material.dispose();
});

test('Der Mast steht trocken im zugänglichen Seitenraum des vorhandenen Fundes', () => {
  assert(distanz(stand, anker) < 4);
  assert(distanz(stand, halt) > 2.5);
  assert.equal(weltprobe.istWeg(stand), false);
  assert.equal(weltprobe.wasserTiefe(stand), 0);
  assert.equal(weltprobe.schub(stand), 0);
  const halte = route.halte[String(nr) as keyof typeof route.halte];
  assert(halte && 'ausloeserRadius' in halte && halte.ausloeserRadius === 9);
  assert(distanz(halt, anker) < halte.ausloeserRadius);

  // Trockener Zugang bis auf einen angemessenen Abstand vor dem Mast.
  const meter = distanz(halt, stand);
  for (let d = 0; d < meter - .80; d += .10) {
    const p = halt.map((v, i) => v + (stand[i] - v) * d / meter) as [number, number];
    assert(weltprobe.schub(p) < .02);
    assert(weltprobe.wasserTiefe(p) < .02);
  }

  const ray = new Raycaster();
  const tiefe = (x: number, z: number) => {
    ray.set(new Vector3(x, netz.position.y + 5, z), new Vector3(0, -1, 0));
    const hit = ray.intersectObjects(bodenteile)[0];
    assert(hit);
    return hit.point.y;
  };
  assert(Math.abs(tiefe(...stand) - netz.position.y) < .00004);
  const min = netz.geometry.boundingBox!.min.y + netz.position.y;
  const rand = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8)
    .map(a => tiefe(stand[0] + .129 * Math.cos(a), stand[1] + .129 * Math.sin(a)));
  // Seit D740 steht der Mast am Rand eines Bauplatzes im Gefälle. Bergseitig steckt der Fuß um den Anstieg
  // unter ihm tiefer, freiliegen darf er nirgends.
  const anstieg = Math.max(...rand) - Math.min(...rand);
  assert(anstieg < .35 * .258);
  for (const y of rand) assert(y - min > .02 && y - min < .09 + anstieg);
  assert(netz.geometry.boundingBox!.max.y >= 4 && netz.geometry.boundingBox!.max.y <= 4.12);
});

function ringabstand(p: Punkt, ring: [number, number][]) {
  if (imPolygon([p[0], p[1]], ring)) return 0;
  let min = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length], dx = u - x, dz = v - z;
    const t = Math.max(0, Math.min(1, ((p[0] - x) * dx + (p[1] - z) * dz) / (dx * dx + dz * dz || 1)));
    min = Math.min(min, Math.hypot(p[0] - x - t * dx, p[1] - z - t * dz));
  }
  return min;
}

test('Modell und Kopf halten Abstand zu den wirklichen Nachbarhäusern', () => {
  const ringe = wohnbauten.flatMap(b => [b.punkte, ...(b.lod2?.koerper ?? []).map(k => k.grundriss)])
    .map(ring => ring.map(weltprobe.punkt));
  assert(ringe.length >= 2);
  assert(Math.min(...ringe.map(r => ringabstand(stand, r))) > 1.4);
  const ecken = netz.geometry.getAttribute('position');
  let mindest = Infinity;
  const ecke = new Vector3();
  for (let i = 0; i < ecken.count; i++) {
    netz.localToWorld(ecke.fromBufferAttribute(ecken, i));
    for (const r of ringe) mindest = Math.min(mindest, ringabstand([ecke.x, ecke.z], r));
  }
  assert(mindest > 1.20);
  console.log('Abstand der nächsten Modellkante zum Hausgrundriss', mindest);
});

test('Latte und Laternenkopf sind vom vorhandenen Fundblick aus im Bild und vor der Wand', () => {
  const meter = distanz(halt, davor), dx = (halt[0] - davor[0]) / meter, dz = (halt[1] - davor[1]) / meter;
  const y = weltprobe.basisHoehe(halt);
  const neigung = .32; // NEIGUNG_START, RegionsSzene
  const frei = GROESSE.kameraAbstand * Math.cos(neigung);
  const blickY = y + GROESSE.kameraBlickHoehe;
  const camera = new PerspectiveCamera(55, 960 / 540, .2, 150);
  camera.position.set(halt[0] - dx * frei, blickY + GROESSE.kameraAbstand * Math.sin(neigung), halt[1] - dz * frei);
  camera.lookAt(halt[0], blickY, halt[1]);
  camera.updateMatrixWorld(true);
  const ray = new Raycaster();
  const bildpunkte = [];
  for (const [x, y, z] of [[-.17, 1.64, .135], [0, 1.64, .130], [.17, 1.64, .135],
    [0, .38, .135], [0, 3.99, .80]]) {
    const ziel = netz.localToWorld(new Vector3(x, y, z));
    const bild = ziel.clone().project(camera);
    assert(Math.abs(bild.x) < .85 && Math.abs(bild.y) < .95);
    assert(bild.x < -.055, 'Das Objekt liegt seitlich neben der Figur.');
    bildpunkte.push([Math.round((bild.x + 1) * 480), Math.round((1 - bild.y) * 270)]);
    const richtung = ziel.clone().sub(camera.position);
    ray.set(camera.position, richtung.clone().normalize());
    ray.far = richtung.length() - .02;
    assert.equal(ray.intersectObjects([hausnetz, ...bodenteile]).length, 0);
    ray.far = richtung.length() + .07;
    assert(ray.intersectObject(netz).some(hit => hit.point.distanceTo(ziel) < .10));
  }
  console.log('Rekonstruierte Bildpunkte bei 960 × 540', bildpunkte);
});

test('Eine exakte Dezimeterteilung und 19 versenkte Kerben teilen dieselbe Eisenlatte', () => {
  const farbe = new Color('#c0b9a2');
  const geo = netz.geometry, pos = geo.getAttribute('position'), cols = geo.getAttribute('color');
  const yStriche = new Set<number>();
  const farbePasst = (i: number) => Math.abs(cols.getX(i) - farbe.r) < 1e-6
    && Math.abs(cols.getY(i) - farbe.g) < 1e-6 && Math.abs(cols.getZ(i) - farbe.b) < 1e-6;
  for (let i = 0; i < pos.count; i++) if (farbePasst(i)) yStriche.add(Math.round(pos.getY(i) * 1000));
  const kanten = [...yStriche].sort((a, b) => a - b);
  assert.equal(kanten.length, 34);
  const mitten = Array.from({ length: kanten.length / 2 }, (_, i) => (kanten[i * 2] + kanten[i * 2 + 1]) / 2);
  assert(mitten.slice(1).every((m, i) => m - mitten[i] === 100));

  const lokal = new Mesh(geo, material), ray = new Raycaster();
  let kerben = 0, inKerbe = false, schnitttiefe = 0;
  for (let x = -.193; x <= .193; x += .0005) {
    ray.set(new Vector3(x, 1.64, .25), new Vector3(0, 0, -1));
    const hit = ray.intersectObject(lokal)[0];
    assert(hit);
    const tiefe = .135 - hit.point.z;
    if (tiefe > .001 && !inKerbe) kerben++;
    inKerbe = tiefe > .001;
    schnitttiefe = Math.max(schnitttiefe, tiefe);
  }
  assert.equal(kerben, 19);
  assert(schnitttiefe > .0058 && schnitttiefe < .0062);
  assert(pos.count / 3 < 1100);
  for (const y of [.352, 1.862]) {
    ray.set(new Vector3(0, y, .26), new Vector3(0, 0, -1));
    const bindung = ray.intersectObject(lokal)[0];
    assert(bindung && bindung.point.z > .143);
  }
  console.log('Latte und Mast', { dreiecke: pos.count / 3, striche: mitten.length, kerben, schnitttiefe });

  const norm = geo.getAttribute('normal'), dreieck = new Triangle();
  for (let i = 0; i < pos.count; i += 3) {
    dreieck.a.fromBufferAttribute(pos, i);
    dreieck.b.fromBufferAttribute(pos, i + 1);
    dreieck.c.fromBufferAttribute(pos, i + 2);
    assert(dreieck.getArea() > 0);
    assert(Math.abs(new Vector3().fromBufferAttribute(norm, i).length() - 1) < .00001);
  }
});

test('Fremde Region und ungültiger Boden erzeugen kein Modell', () => {
  assert.equal(bauePegellatte('fahlmoos', anker, () => 1), undefined);
  assert.equal(bauePegellatte('oental', undefined, () => 1), undefined);
  assert.equal(bauePegellatte('oental', anker, () => NaN), undefined);
});
