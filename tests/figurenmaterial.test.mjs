import assert from 'node:assert/strict';
import test from 'node:test';
import { liesGlbMaterialdaten, materialInventar, pruefeMaterialSoll, validiereMaterialSoll } from '../tools/mess/figurenmaterial.mjs';

const schulter = 'Feuchte Lamellen · dunkle Rinde und helle Falten';
const sollSchulter = { materialien: { [schulter]: { karten: ['normal', 'rauheit'], farbe: 'vertex' } } };

function glbDaten() {
  const basis = { POSITION: 0, TEXCOORD_0: 1, TEXCOORD_1: 2, COLOR_0: 3 };
  return {
    accessors: ['VEC3', 'VEC2', 'VEC2', 'VEC4'].map(type => ({ type, count: 3 })),
    meshes: [{ primitives: [{ material: 0, attributes: { ...basis } }, { material: 0, attributes: { ...basis } }] }],
    materials: [{
      name: schulter,
      normalTexture: { index: 0, texCoord: 0, extensions: { KHR_texture_transform: { texCoord: 1 } } },
      pbrMetallicRoughness: { roughnessFactor: .31, metallicRoughnessTexture: { index: 1 } },
    }],
    textures: [{ extensions: { KHR_texture_basisu: { source: 0 } } }, { source: 1 }],
    bufferViews: [{ byteLength: 4 }, { byteLength: 8 }],
    images: [{ bufferView: 0 }, { bufferView: 1 }],
  };
}

test('Schulter-Soll erlaubt Vertexfarbe mit Normal- und Metall/Rauheitstextur', () => {
  const inventar = materialInventar(glbDaten());
  assert.deepEqual(pruefeMaterialSoll(inventar, sollSchulter), []);
  assert.equal(inventar.teile[0].rauheitsfaktor, .31);
  assert.equal(inventar.teile[0].karten.normalTexture.uvSatz, 1);
  assert.deepEqual(inventar.teile[0].karten.normalTexture.bilder, [0]);
  assert.deepEqual(inventar.ungebundeneBilder, []);
});

test('Gebundene Normalenkarte verlangt ihren überschriebenen UV-Satz auf jeder Teilfläche', () => {
  const daten = glbDaten();
  delete daten.meshes[0].primitives[1].attributes.TEXCOORD_1;
  const inventar = materialInventar(daten);
  assert.equal(inventar.teile[1].uv.includes(0), true);
  assert.deepEqual(pruefeMaterialSoll(inventar, sollSchulter).map(e => [e.art, e.teil, e.uvSatz]),
    [['uv-satz-fehlt', 1, 1]]);
});

test('Rauheitsfaktor ersetzt keine Karte, lose Bilder werden einzeln erkannt', () => {
  const daten = glbDaten();
  delete daten.materials[0].pbrMetallicRoughness.metallicRoughnessTexture;
  const inventar = materialInventar(daten);
  assert.equal(inventar.teile[0].rauheitsfaktor, .31);
  assert.deepEqual(inventar.ungebundeneBilder.map(b => b.index), [1]);
  assert.equal(pruefeMaterialSoll(inventar, sollSchulter).filter(e => e.karte === 'rauheit').length, 2);
  assert(pruefeMaterialSoll(inventar, { ...sollSchulter, keineUngebundenenBilder: true }).some(e => e.art === 'bild-ungebunden'));
});

test('Vorhandener Texturslot beweist keine Bildbindung, auch Bilder unbenutzter Materialien fallen auf', () => {
  const daten = glbDaten();
  daten.textures[0].extensions.KHR_texture_basisu.source = 4;
  daten.materials.push({ name: 'Nicht auf einer Teilfläche', occlusionTexture: { index: 2 } });
  daten.textures.push({ source: 2 });
  daten.images.push({ bufferView: 0 });
  const inventar = materialInventar(daten);
  assert.equal(inventar.teile[0].karten.normalTexture.verwendbar, false);
  assert.deepEqual(inventar.ungebundeneBilder.map(b => b.index), [0, 2]);
  assert(pruefeMaterialSoll(inventar, sollSchulter).some(e => e.art === 'bildbindung-fehlt' && e.slot === 'normalTexture'));
});

test('Globales Soll greift pro Teilfläche, benanntes Soll nur am Material', () => {
  const daten = glbDaten();
  daten.materials.push({ name: 'Kein Soll' });
  daten.meshes[0].primitives.push({ material: 1, attributes: { POSITION: 0 } });
  const inventar = materialInventar(daten);
  assert.deepEqual(pruefeMaterialSoll(inventar, sollSchulter), []);
  assert.deepEqual(pruefeMaterialSoll(inventar, { karten: ['normal'], uv: [0] }).map(e => [e.art, e.material]),
    [['karte-fehlt', 'Kein Soll'], ['soll-uv-fehlt', 'Kein Soll']]);
  assert.deepEqual(pruefeMaterialSoll(inventar, { materialien: { Umbenannt: { karten: ['normal'] } } }),
    [{ art: 'material-fehlt', material: 'Umbenannt' }]);
  assert.throws(() => validiereMaterialSoll({ kandidat: { materialien: { Schulter: { normals: true } } } }), /Unbekannte Materialvorgabe/);
});

test('Realer Endwirt erfüllt das Vertexsoll, aber keine stillschweigende Kartenannahme', async () => {
  const endwirt = await liesGlbMaterialdaten(new URL('../public/creatures/spuerfuchs-endwirt.glb', import.meta.url));
  const inventar = materialInventar(endwirt);
  // Seit D761 trägt ein Material das ganze Geflecht samt Konsolenpilzen.
  const geflecht = 'Geflecht';
  assert(inventar.teile.some(t => t.material === geflecht));
  assert.deepEqual(pruefeMaterialSoll(inventar, { materialien: { [geflecht]: { farbe: 'vertex' } } }), []);
  const mangel = pruefeMaterialSoll(inventar, { materialien: { [geflecht]: { karten: ['normal', 'rauheit'], farbe: 'vertex' } } });
  assert(mangel.some(e => e.karte === 'normal'));
  assert(mangel.some(e => e.karte === 'rauheit'));
  assert(mangel.every(e => e.material === geflecht));
});

test('Reales Ranger-Material erfüllt UV-, Farb-, Normalen- und Rauheitssoll', async () => {
  const held = await liesGlbMaterialdaten(new URL('../public/figuren/held/w-waldlaeufer.glb', import.meta.url));
  assert.deepEqual(pruefeMaterialSoll(materialInventar(held), {
    materialien: { MI_Ranger: { karten: ['farbe', 'normal', 'rauheit'], uv: [0], farbe: 'textur' } },
  }), []);
});
