/** D1801. Langer Schlafsaal ohne Browser: Vorgabe aus, unter 80.000 Dreiecken, zwanzig Betten mit genau einem freien, Gang breit genug, eine Flamme mit Schatten, Blick bis zur Rückwand frei. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { eingerichteteRaeume, hatSaal, SAAL as SCHALTER, wirksameRaumart } from '../src/ui/oberflaeche.js';
import { Ort } from '../src/data/schema.js';

const stift: unknown = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : stift, set: () => true, apply: () => stift });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => stift }) };
const { BALKEN, baueLangenSaal, bauschritte, BETT, FENSTER, LATERNEN, SAAL, SAALBLICK, SAALDATEIEN, stelleSaalkamera, zuege } = await import('../src/world/saal.js');
const { platzlage } = await import('../src/world/stubeneinrichtung.js');
const e = baueLangenSaal(.79, 0, false); e.bau.gruppe.updateMatrixWorld(true);
const lichter = e.bau.gruppe.children.filter((o): o is THREE.Light => o instanceof THREE.Light);
const akte = JSON.parse(readFileSync('content/orte/terrasse-saal.json', 'utf8')), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const betten = e.plaetze.map((p, i) => ({ p, i })).filter(({ p }) => p[0].startsWith('raum/pritsche'));
/** Grundriss eines Betts nach Verzug und Drehung. */
const ecken = ({ p, i }: (typeof betten)[number]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => new THREE.Vector3(a! * BETT.lang / 2, 0, c! * BETT.breit / 2).applyMatrix4(platzlage(p).premultiply(e.stand[i]!)));

test('Vorgabe aus: ohne Schalter bleibt der kurze Saal', () => {
  assert.equal(SCHALTER, false); assert.equal(hatSaal('terrasse-saal'), false);
  assert.equal(akte.innen, 'stube'); assert.equal(wirksameRaumart(akte), 'stube'); assert.equal(wirksameRaumart(akte, true), 'saal-lang');
  assert.equal(wirksameRaumart({ id: 'dorf-magd', innen: 'stube' }, true), 'stube'); assert.equal(wirksameRaumart({ id: 'terrasse-saal' }, true), undefined);
  assert.ok(eingerichteteRaeume('1').includes('terrasse-saal'), 'der kurze Saal bleibt mit einrichtung=1');
  for (const d of readdirSync('src/ui').filter(d => /\.tsx?$/.test(d))) assert.doesNotMatch(readFileSync(`src/ui/${d}`, 'utf8'), /^import (?!type).*world\/saal\.js/m, `${d}: der Raum darf erst mit dem Schalter laden`);
});

test('das Haus am Ort ist ein geprüftes Feld', () => {
  assert.equal(Ort.parse(akte).gebaeude, 1719);
  assert.equal(Ort.safeParse({ ...akte, gebaeude: -1 }).success, false); assert.equal(Ort.safeParse({ ...akte, gebaeude: 1.5 }).success, false);
});

/** Zählt wie `renderer.info` im Browser: Lichtscheine (Sprites) gehören dazu, und Durchsichtiges mit zwei Seiten zeichnet three.js zweimal. Bis zum 01.01.2027 fehlte beides, der Test sagte 79.642, der Browser 80.350. */
const gezeichnet = (o: THREE.Object3D) => { const { geometry: g, material: m } = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>; return !g ? 0 : (g.index?.count ?? g.attributes.position!.count) / 3 * (o instanceof THREE.InstancedMesh ? o.count : 1) * (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1); };
test('unter 80.000 Dreiecken, gezählt wie im Browser', async () => {
  let n = 0; e.bau.gruppe.traverse(o => { n += gezeichnet(o); }); const je = new Map<string, number>();
  for (const [name] of e.plaetze) { if (!je.has(name)) je.set(name, (await io.read(`public/stuben/${name}.glb`)).getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices()!.getCount() / 3, 0)); n += je.get(name)!; }
  assert.ok(n > 50_000 && n < 80_000, `${n} Dreiecke`); console.log(`${n} Dreiecke`);
});

test('eine Flamme mit Schatten, höchstens sechs Lichter, wenige Züge', () => {
  assert.equal(lichter.filter(l => l.castShadow).length, 1); assert.ok(lichter.length <= 6, `${lichter.length} Lichter`);
  const flammen = lichter.filter(l => l instanceof THREE.PointLight && !l.name); assert.equal(flammen.length, LATERNEN.length);
  assert.ok(zuege(e.plaetze).size <= 26, `${zuege(e.plaetze).size} Züge für Modelle`);
});

test('zwanzig Betten in zwei Reihen, genau eins ist frei und gemacht', () => {
  assert.equal(betten.length, 20); assert.equal(betten.filter(b => b.p[1] < 0).length, 10);
  const hier = (b: (typeof betten)[number], art: RegExp) => e.plaetze.filter(q => art.test(q[0]) && Math.sign(q[1]) === Math.sign(b.p[1]) && Math.abs(q[3] - b.p[3]) < .2).length;
  const frei = betten.filter(b => !hier(b, /tuch\/decke-/)); assert.equal(frei.length, 1);
  assert.equal(hier(frei[0]!, /gefaltet/), 1); assert.equal(hier(frei[0]!, /laken/), 1);
  for (const b of betten) if (b !== frei[0]) { assert.equal(hier(b, /tuch\/decke-/), 1); assert.equal(hier(b, /kissen/), 1); }
});

test('der Gang misst über einen Meter, kein Bett berührt ein anderes oder die Wand', () => {
  const alle = betten.map(ecken), innen = (s: number) => Math.min(...alle.filter((_, i) => Math.sign(betten[i]!.p[1]) === s).flat().map(p => s * p.x));
  assert.ok(innen(1) + innen(-1) > 1.1, `Gang ${(innen(1) + innen(-1)).toFixed(2)} m`);
  for (const p of alle.flat()) assert.ok(Math.abs(p.x) < SAAL.b / 2 && Math.abs(p.z) < SAAL.t / 2, p.toArray().join());
  for (const s of [-1, 1]) { const r = alle.filter((_, i) => Math.sign(betten[i]!.p[1]) === s).map(q => [Math.min(...q.map(p => p.z)), Math.max(...q.map(p => p.z))] as const).sort((a, c) => a[0] - c[0]); for (let i = 1; i < r.length; i++) assert.ok(r[i]![0] - r[i - 1]![1] > .12, `Lücke ${(r[i]![0] - r[i - 1]![1]).toFixed(3)} m`); }
});

test('Balken und Laternen lassen einen Menschen durch', () => {
  assert.ok(SAAL.h - BALKEN.hoch > 2.4); assert.ok(Math.max(...BALKEN.orte) < SAAL.t / 2);
  const gang = Math.min(...betten.flatMap(ecken).map(p => Math.abs(p.x)));
  for (const [x, z] of LATERNEN) { assert.ok(Math.abs(x) - .09 > gang, `Laterne bei ${x} hängt in den Gang`); assert.ok(BALKEN.orte.some(o => Math.abs(o - z) < BALKEN.breit / 2), `Laterne bei ${z} hängt an keinem Balken`); }
});

test('von der Tür aus sieht man Fenster, Liste, Laternen und die Rückwand, in jedem Format', () => {
  for (const format of [16 / 10, 16 / 9, 21 / 9]) {
    const cam = new THREE.PerspectiveCamera(60, format, .05, 60); stelleSaalkamera(cam, format); cam.updateMatrixWorld(true);
    const x = (a: number, b: number, c: number) => (new THREE.Vector3(a, b, c).project(cam).x + 1) / 2;
    for (const z of FENSTER.orte) assert.ok(x(-SAAL.b / 2, 1.6, z) > .05 && x(-SAAL.b / 2, 1.6, z) < .6, `Fenster ${z} bei ${format}`);
    assert.ok(x(-SAAL.b / 2, 1.5, 4.73) > 0, `Liste angeschnitten bei ${format}`);
    // Bis zur Runde 2 galt .4 für die alte Kamera; der Fluchtpunkt liegt jetzt bei 39,9 % statt 58 %.
    assert.ok(x(-1.32, 1, -SAAL.t / 2) > .35 && x(.6, 1, -SAAL.t / 2) < .65, 'Karte und Bilder stehen frei neben dem Ortsfeld');
    // Fluchtpunkt beim selben Anteil der Breite.
    assert.ok(Math.abs(x(SAALBLICK.ort[0], 1.35, -1e4) - .399) < .02);
  }
});

test('der Bau gibt nach jedem Schritt den Raum heraus', () => {
  const s = bauschritte(.5, 0, false); let r = s.next(), n = 0; for (; !r.done && n < 3; n++) { assert.equal(typeof r.value.loese, 'function'); r = s.next(); } assert.equal(n, 3); if (!r.done) r.value.loese();
});

test('jede Datei ist da und bestellt, der Ordner bleibt unter 8 MB', () => {
  for (const d of SAALDATEIEN) assert.ok(existsSync(`public${d}`), d);
  for (const [name] of e.plaetze) assert.ok(SAALDATEIEN.includes(`/stuben/${name}.glb`), `${name} fehlt in der Liste`);
  assert.equal(new Set(SAALDATEIEN).size, SAALDATEIEN.length);
  const gross = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((s, f) => s + (f.isDirectory() ? gross(`${d}/${f.name}`) : statSync(`${d}/${f.name}`).size), 0);
  assert.ok(gross('public/stuben') <= 8_000_000, `${gross('public/stuben')} Bytes`);
});
