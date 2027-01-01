/** D1762: Stammstücke bleiben, Merkmale wandeln ab, ein eigener Startwert verschiebt nichts anderes im Raum. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { streicheGlatt } from '../src/world/saal.js';
import { brotlaib, buecher, emailschale, liege, mantel, mitSaat, rucksack, scheitholz, tasse, wolldecke } from '../src/world/hausrat.js';
import { Stubenbau } from '../src/world/stubenbau.js';

const baue = (tu: (b: Stubenbau) => void) => { const b = new Stubenbau(7); tu(b); b.gruppe.updateMatrixWorld(true); return b; };
const orte = (b: Stubenbau, name?: string) => { const p: number[] = [], v = new THREE.Vector3(); b.gruppe.traverse(o => { if (!(o instanceof THREE.Mesh) || name && o.name !== name) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) p.push(...v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).toArray()); }); return p; };
const bett = { von: -.4, bis: .9, halb: .37, quer: 1.02, auf: .428, kante: .426 };

test('Gleicher Startwert ergibt dieselbe Decke, ein anderer eine andere', () => {
  const decke = (saat: number) => orte(baue(b => wolldecke(b, bett, { farbe: 0x6f4f42, saat })));
  assert.deepEqual(decke(1), decke(1));
  const a = decke(1), c = decke(2);
  assert.ok(Math.max(...a.map((x, i) => Math.abs(x - c[i]!))) > .01);
});

test('Keine Decke sinkt unter ihre Auflage, auch zerwühlt', () => {
  for (let saat = 0; saat < 40; saat++) for (const wild of [false, true]) {
    const p = orte(baue(b => wolldecke(b, { ...bett, wild }, { farbe: 0x6f4f42, saat })));
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 2]!) < bett.halb - .001) assert.ok(p[i + 1]! >= bett.kante - 1e-6, `Saat ${saat}: ${p[i + 1]}`);
  }
});

test('Ein eigener Startwert lässt den Zufall des Raums unberührt, auch nach einem Fehler', () => {
  const a = new Stubenbau(7), c = new Stubenbau(7);
  mantel(a, 0, 1.7, .9, 0x6a7356, { saat: 3 }); mitSaat(a, 5, () => { a.zufall(); a.zufall(); });
  assert.throws(() => mitSaat(a, 5, () => { a.zufall(); throw new Error('Probe'); }));
  assert.equal(a.zufall(), c.zufall());
});

test('Rucksack: Teile an oder ab, an anderem Ort aufrecht auf seiner Auflage', () => {
  const stamm = baue(b => rucksack(b)), ohne = baue(b => rucksack(b, { ohne: ['vortasche'] }));
  assert.ok(ohne.gruppe.children.length < stamm.gruppe.children.length);
  const hier = new THREE.Box3().setFromObject(baue(b => rucksack(b, { ort: [1, .5, -1], dreh: 1.2, mass: .8 })).gruppe, true), dort = new THREE.Box3().setFromObject(stamm.gruppe, true);
  assert.ok(Math.abs(hier.min.y - (.5 + .8 * dort.min.y)) < 1e-6 && Math.abs(hier.max.y - (.5 + .8 * dort.max.y)) < 1e-6);
  const mitte = hier.getCenter(new THREE.Vector3()); assert.ok(Math.abs(mitte.x - 1) < .12 && Math.abs(mitte.z + 1) < .12);
});

test('Tasse ohne Henkel, Holzstoß mit verheizten Scheiten, Flicken auf der Decke', () => {
  const teile = (tu: (b: Stubenbau) => void) => baue(tu).gruppe.children.length;
  assert.equal(teile(b => tasse(b, 0, 0, 0, 0xffffff)) - teile(b => tasse(b, 0, 0, 0, 0xffffff, 0, { henkel: false })), 1);
  assert.equal(teile(b => scheitholz(b, 0, 0, .9, 4)) - teile(b => scheitholz(b, 0, 0, .9, 4, .32, { fehlt: 3 })), 6);
  assert.equal(teile(b => liege(b, { farbe: 0x5b5f78, flicken: [[.5, .5, .1, 0x6f6450]] }, 'glatt')) - teile(b => liege(b, { farbe: 0x5b5f78 }, 'glatt')), 1);
});

test('Kein Raum baut Hausrat selbst nach, weder als Funktion noch aus rohen Körpern', () => {
  const quelle = readFileSync('src/world/stubeneinrichtung.ts', 'utf8');
  assert.deepEqual([...quelle.matchAll(/^(?:export )?(?:async )?function\*? (\w+)/gm)].map(x => x[1]), ['wohnraum', 'bretterraum', 'baueEinrichtung', 'einrichtungsschritte', 'ladeEinrichtung']);
  // Roh gebaut wird in den Räumen nur, was zum Haus gehört oder schon anderswo sein Stammstück hat.
  const HAUS = ["norduferboot(", 'b.kasten(b.holz, -.6', 'b.kasten(b.eisen, -1.06, 2.34', 'b.kasten(b.eisen, x, 2.24', 'b.walze(b.eisen, x, 2.34', 'new THREE.PlaneGeometry(bis - von, hoch)'];
  const raeume = quelle.slice(quelle.indexOf('export const RAEUME'), quelle.indexOf('const ZUSTAND'));
  const roh = raeume.split(/;|\{ (?=b\.)|\) (?=b\.)/).filter(x => /(?<!\w)b\.(walze|kasten|teil)\(|(?<!\w)(bogen|bahn|huelle)\(b/.test(x) && !HAUS.some(h => x.includes(h)));
  assert.deepEqual(roh, []);
});

test('D1849: Schnitt zwischen Deckeln, Kruste außen, Suppe waagerecht unter dem Löffelstiel', () => {
  const b = baue(b => buecher(b, 0, 0, 0, [0x49352c], 0, true));
  const grenzen = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true);
  const deckel = b.gruppe.children.filter(o => o.name === 'Buchdeckel').map(grenzen);
  const papier = grenzen(b.gruppe.getObjectByName('Papierschnitt')!);
  assert.equal(deckel.length, 2);
  assert.ok(Math.abs(deckel[0]!.max.y - papier.min.y) < 1e-6 && Math.abs(deckel[1]!.min.y - papier.max.y) < 1e-6);
  const brot = baue(b => brotlaib(b, 0, 0, 0, 0, true, true));
  const laib = brot.gruppe.getObjectByName('Brotlaib') as THREE.Mesh;
  assert.ok(Math.abs(grenzen(laib).min.y - .018) < 1e-6);
  const { position, normal } = laib.geometry.attributes;
  for (let i = 0; i < position!.count; i++) if (position!.getY(i) > .085) assert.ok(normal!.getY(i) > 0);
  const schale = baue(b => emailschale(b, 0, 0, 0, -.7, 1, true));
  const suppe = grenzen(schale.gruppe.getObjectByName('Suppe')!), stiel = grenzen(schale.gruppe.getObjectByName('Löffelstiel')!);
  assert.ok(suppe.max.y - suppe.min.y < 1e-6 && stiel.min.y < suppe.min.y && stiel.max.y > .054);
});

test('D1849: Fransen über den Dielen, flache Falten am Fußende aller vorhandenen Fallmodelle', async () => {
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const art of ['hang', 'wirr', 'mittel', 'fern', 'fern-b']) {
    const daten = readFileSync(`public/stuben/tuch/decke-${art}.glb`);
    const { scene } = await lader.parseAsync(Uint8Array.from(daten).buffer, '');
    streicheGlatt(scene);
    const v = new THREE.Vector3();
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        assert.ok(v.y > 0, art);
        if (v.x > -.32) assert.ok(v.y < .54, art);
      }
    });
  }
});
