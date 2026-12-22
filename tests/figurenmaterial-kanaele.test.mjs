import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { kanalAuftraege, materialInventar, pruefeMaterialSoll, validiereMaterialSoll } from '../tools/mess/figurenmaterial.mjs';
import { pruefeMaterialKanaele } from '../tools/mess/figurenmaterial-kanaele.mjs';

const material = 'Feuchte Lamellen · dunkle Rinde und helle Falten';
const soll = { materialien: { [material]: { variierendeKarten: ['normal', 'rauheit'] } } };

async function bild(punkte) {
  const b = await sharp(Buffer.from(punkte), { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
  return { uri: 'data:image/png;base64,' + b.toString('base64') };
}

async function probe(rauh, normal, faktor = 1) {
  return {
    accessors: [{ type: 'VEC3', count: 3 }, { type: 'VEC2', count: 3 }],
    meshes: [{ primitives: [{ material: 0, attributes: { POSITION: 0, TEXCOORD_0: 1 } }] }],
    materials: [{ name: material, normalTexture: { index: 0 },
      pbrMetallicRoughness: { roughnessFactor: faktor, metallicRoughnessTexture: { index: 1 } } }],
    textures: [{ source: 0 }, { source: 1 }],
    images: [await bild(normal), await bild(rauh)],
  };
}

test('G- und XY-konstante Karten passieren die Bindungsprüfung und scheitern in der Kanalmessung', async () => {
  const daten = await probe([0, 100, 0, 200, 100, 255], [128, 128, 200, 128, 128, 255]);
  const inventar = materialInventar(daten);
  assert.deepEqual(pruefeMaterialSoll(inventar, soll), []);
  const ergebnis = await pruefeMaterialKanaele(Buffer.alloc(0), daten, kanalAuftraege(inventar, soll));
  assert.deepEqual(ergebnis.befund.map(x => [x.karte, x.art, x.kanaele]), [
    ['normal', 'bildkanal-konstant', ['R', 'G']],
    ['rauheit', 'bildkanal-konstant', ['G']],
  ]);
});

test('Variierendes G bei konstantem R und B ist eine gültige Rauheitskarte', async () => {
  const daten = await probe([255, 110, 0, 255, 140, 0], [120, 128, 255, 133, 128, 255]);
  const auftraege = kanalAuftraege(materialInventar(daten), soll);
  const ergebnis = await pruefeMaterialKanaele(Buffer.alloc(0), daten, auftraege);
  assert.deepEqual(ergebnis.befund, []);
  assert(ergebnis.messwerte.every(m => m.variiert));
  daten.materials[0].pbrMetallicRoughness.roughnessFactor = 0;
  const mitNull = await pruefeMaterialKanaele(Buffer.alloc(0), daten, auftraege);
  assert(mitNull.befund.some(b => b.karte === 'rauheit' && b.art === 'textur-durch-faktor-null'));
});

test('Variations-Soll verlangt eine Karte und greift nur bei benanntem Material', async () => {
  const daten = await probe([255, 110, 0, 255, 140, 0], [120, 128, 255, 133, 128, 255]);
  daten.materials.push({ name: 'Ungeprüft' });
  daten.meshes[0].primitives.push({ material: 1, attributes: { POSITION: 0 } });
  delete daten.materials[0].normalTexture;
  const inventar = materialInventar(daten);
  assert.deepEqual(pruefeMaterialSoll(inventar, soll), [
    { art: 'karte-fehlt', karte: 'normal', material, netz: 0, teil: 0 },
  ]);
  assert.deepEqual(kanalAuftraege(inventar, soll).map(a => a.material), [material]);
  assert.throws(() => validiereMaterialSoll({ kandidat: { variierendeKarten: ['emission'] } }), /Nur Farb-, Normalen-, Rauheits- und Metallkanäle/);
});
