import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { hash, pruefeGlbReferenzen, validiereSpielSoll } from '../tools/mess/figurenspiel.mjs';

const cli = fileURLToPath(new URL('../tools/mess/figurenvergleich.mjs', import.meta.url));

test('Spielvergleich meldet konkrete Fehler ohne den positiven Fall zu verlieren', async t => {
  const d = await mkdtemp(join(tmpdir(), 'brachland-figurenspiel-'));
  t.after(() => rm(d, { recursive: true, force: true }));
  const dokument = new Document();
  const buffer = dokument.createBuffer();
  const ecken = dokument.createAccessor().setBuffer(buffer).setType('VEC3')
    .setArray(new Float32Array([0, 0, 0, 1, 0, 1, 0, 1, 0]));
  const uv = dokument.createAccessor().setBuffer(buffer).setType('VEC2')
    .setArray(new Float32Array([0, 0, 1, 0, 0, 1]));
  const png = await sharp(Buffer.from([40, 20, 70, 40, 100, 70]), { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
  const textur = dokument.createTexture().setImage(png).setMimeType('image/png');
  const material = dokument.createMaterial('Körper').setMetallicRoughnessTexture(textur).setMetallicFactor(1);
  const dreieck = dokument.createPrimitive().setAttribute('POSITION', ecken).setAttribute('TEXCOORD_0', uv).setMaterial(material);
  const netz = dokument.createMesh().addPrimitive(dreieck);
  dokument.createScene('Szene').addChild(dokument.createNode('Koerper').setMesh(netz));
  const bytes = await new NodeIO().writeBinary(dokument);
  await writeFile(join(d, 'test.glb'), bytes);
  await writeFile(join(d, 'quelle.glb'), bytes);
  const basis = { datei: 'test.glb', sha256: hash(bytes), massstab: 1, ausdehnungM: [1, 1, 1],
    toleranzM: .001, gelenke: 0, sichtbareNetze: 1, sichtbareDreiecke: 1, sichtpflicht: ['Koerper'], clips: [],
    quellen: [{ datei: 'quelle.glb', sha256: hash(bytes), identisch: true }],
    material: { materialien: { Körper: { variierendeKarten: ['rauheit'], uv: [0] } } },
  };
  const manifest = join(d, 'soll.json');
  await writeFile(manifest, JSON.stringify({ modelle: [
    { ...basis, id: 'positiv' },
    { ...basis, id: 'maße', massstab: 3.8, sichtpflicht: ['Unmoeglich'] },
    { ...basis, id: 'quelle', quellen: [{ datei: 'fehlt.glb', sha256: hash(bytes) }] },
    { ...basis, id: 'fremde-quelle', quellen: [{ datei: 'quelle.glb', sha256: '0'.repeat(64), identisch: true }] },
    { ...basis, id: 'vertauscht', sha256: '0'.repeat(64) },
    { ...basis, id: 'blau-konstant', material: { variierendeKarten: ['metall'] } },
    { ...basis, id: 'fehlende-datei', datei: 'fehlt.glb' },
    { ...basis, id: 'falscher-clipzustand', clipsGenau: true, clips: ['Atmung'] },
  ] }));
  let bericht;
  try { execFileSync(process.execPath, [cli, '--spiel-soll', manifest], { encoding: 'utf8' }); }
  catch (e) { assert.equal(e.status, 1); bericht = JSON.parse(e.stdout); }
  assert(bericht, 'Negative Fälle setzen einen Fehlerstatus');
  const befunde = Object.fromEntries(bericht.map(m => [m.id, [...m.spielbefunde, ...m.materialSollBefunde ?? []].map(b => b.art)]));
  assert.deepEqual(befunde, { positiv: [], maße: ['spielmass', 'sichtnetz-fehlt'], quelle: ['quelle-fehlt'],
    'fremde-quelle': ['quell-hash'], vertauscht: ['modell-hash'], 'blau-konstant': ['bildkanal-konstant'],
    'fehlende-datei': ['modell-fehlt'], 'falscher-clipzustand': ['clipbestand', 'clip-fehlt'] });
});

test('Defekte Knotenziele und externe Ressourcen stoppen vor dem Import', () => {
  const daten = { nodes: [{ mesh: 4 }], images: [{ uri: 'extern.png' }],
    skins: [{ joints: [3] }], animations: [{ channels: [{ target: { node: 5 }, sampler: 3 }] }] };
  assert.deepEqual(pruefeGlbReferenzen(daten).map(b => b.art),
    ['referenz-fehlt', 'referenz-fehlt', 'referenz-fehlt', 'referenz-fehlt', 'externe-referenz']);
  assert.throws(() => validiereSpielSoll({ modelle: [] }), /Spiel-Soll/);
  assert.throws(() => validiereSpielSoll({ modelle: [{
    id: 'probe', datei: 'probe.glb', sha256: 'a'.repeat(64), massstab: 1, ausdehnungM: [1, 1, 1], toleranzM: .01,
    gelenke: 0, sichtbareNetze: 1, sichtbareDreiecke: 1, clipsGenau: true, clips: [],
    clipQuelle: { datei: 'bank.glb', sha256: 'b'.repeat(64) },
  }] }), /eingebettete Clips/);
});
