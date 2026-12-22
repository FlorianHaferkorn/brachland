import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { writeArrayBuffer } from 'geotiff';
import proj4 from 'proj4';
import {
  AUFLOESUNG, FELDEN_BBOX, bauplan, dekodiereDgmKachel, grenzbezug, pruefeTerrain, utm32,
} from '../tools/spiegelland-terrain.js';

test('Felden umfasst den belegten Ausschnitt mit 384 Stützpunkten je Seite und neun DGM1-Kacheln', () => {
  const plan = bauplan();
  assert.deepEqual(plan.bbox, [47.8245, 12.363, 47.8415, 12.3895]);
  assert.equal(plan.punkte.length, AUFLOESUNG ** 2);
  assert.deepEqual(plan.punkte[0], utm32(12.363, 47.8415));
  assert.deepEqual(plan.punkte[AUFLOESUNG - 1], utm32(12.3895, 47.8415));
  assert.deepEqual(plan.punkte.at(-1), utm32(12.3895, 47.8245));
  assert(Math.abs(plan.breite - 1980.3033) < .001);
  assert(Math.abs(plan.tiefe - 1892.44) < .001);
  assert.deepEqual(plan.kacheln.map(k => k.id), [
    '751_5302', '751_5303', '751_5304', '752_5302', '752_5303',
    '752_5304', '753_5302', '753_5303', '753_5304',
  ]);
});

test('Der größte vorhandene Fahlmoos-Rand erreicht die technische Uferprobe nicht', () => {
  const innen = grenzbezug([47.769, 12.027, 47.805, 12.08]);
  const fern = grenzbezug([47.74777894736842, 11.99575789473684, 47.82622105263158, 12.111242105263159]);
  assert.equal(innen.ostBisFeldenWestGrad, .283);
  assert(Math.abs(innen.abstandUtmMeter - 21_311.782) < .01);
  assert(Math.abs(fern.abstandUtmMeter - 18_856.586) < .01);
});

test('GeoTIFF-Layout verlangt Float32, EPSG:25832 und die passende Zellkachel', async () => {
  const e = 752, n = 5303, kachel = { id: '752_5303', ostKm: e, nordKm: n };
  const echt = {
    width: 1000, height: 1000, BitsPerSample: [32], SampleFormat: [3], SamplesPerPixel: [1],
    ModelPixelScale: [1, 1, 0], ModelTiepoint: [0, 0, 0, e * 1000, (n + 1) * 1000, 0],
    GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: 25832,
  };
  const synthetisch = new Float32Array(1_000_000).fill(519.125);
  synthetisch[0] = 518.0625;
  synthetisch[999_999] = 520.25;
  const bytes = writeArrayBuffer(synthetisch, { ...echt });
  const tiff = await dekodiereDgmKachel(bytes, kachel);
  assert.equal(tiff.daten[0], 518.0625);
  assert.equal(tiff.daten[999_999], 520.25);
  assert.equal(tiff.sha256?.length, 64);
  await assert.rejects(() => dekodiereDgmKachel(bytes, { id: '753_5303', ostKm: e + 1, nordKm: n }), /Kachelposition/);
  const verschoben = writeArrayBuffer(synthetisch, {
    ...echt, ModelTiepoint: [0, 0, 0, e * 1000 + .5, (n + 1) * 1000 + .5, 0], GTRasterTypeGeoKey: 2,
  });
  await assert.rejects(() => dekodiereDgmKachel(verschoben, kachel), /Zellraster/);
  await assert.rejects(() => dekodiereDgmKachel(bytes.slice(0, 64), kachel));
});

const UTM = proj4('EPSG:4326', '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');
const [lon, lat] = UTM.inverse([752000, 5303000]);

function kachelkreuz() {
  const plan = bauplan([lat - .000012, lon - .000015, lat + .000012, lon + .000015], 7);
  const funktion = (e: number, n: number) => 519 + .33 * (e - 752000) + .57 * (n - 5303000);
  const netz = new Map(plan.kacheln.map(k => {
    const daten = new Float32Array(1_000_000);
    // Nur eine knappe Ecke je Kachel belegen. Jede Zelle außerhalb bleibt NoData.
    daten.fill(-9999);
    const rand = 5, x0 = k.ostKm < 752 ? 1000 - rand : 0, y0 = k.nordKm >= 5303 ? 1000 - rand : 0;
    for (let j = y0; j < y0 + rand; j++) for (let i = x0; i < x0 + rand; i++) {
      daten[j * 1000 + i] = funktion(k.ostKm * 1000 + i + .5, (k.nordKm + 1) * 1000 - j - .5);
    }
    return [k.id, { daten, nodata: -9999 }] as const;
  }));
  return { plan, netz, funktion };
}

test('Bilineare Abtastung folgt den 1-m-Zellenmitten über die Ost- und Nordnaht hinweg', async () => {
  const { plan, netz, funktion } = kachelkreuz();
  assert.deepEqual(plan.kacheln.map(k => k.id), ['751_5302', '751_5303', '752_5302', '752_5303']);
  const befund = await pruefeTerrain(plan, async k => netz.get(k.id));
  assert(befund.export);
  assert.equal(befund.bericht.stichpunkte.luecken, 0);
  const soll = plan.punkte.map(([x, y]) => Math.round(funktion(x, y) * 10) / 10);
  assert.deepEqual(befund.export.hoehen.flat(), soll);
  assert(befund.export.hoehen[0][0]! > befund.export.hoehen[6][0]!);
  assert(befund.export.hoehen[0][6]! > befund.export.hoehen[0][0]!);
  assert.equal(befund.export.hoeheMin, Math.min(...soll));
  assert.equal(befund.export.hoeheMax, Math.max(...soll));
  assert.equal('wege' in befund.export, false);
  assert.equal('wasser' in befund.export, false);
});

test('Fehlende, fehlerhafte und ungültige Rasterzellen verhindern den Geländeexport getrennt', async () => {
  const { plan, netz } = kachelkreuz();
  const luecke = await pruefeTerrain(plan, async k => k.id === '752_5302' ? undefined : netz.get(k.id));
  assert.equal(luecke.export, null);
  assert.deepEqual(luecke.bericht.kacheln.fehlende, ['752_5302']);
  assert(luecke.bericht.stichpunkte.luecken > 0);
  assert.equal(luecke.bericht.hoehenbereichNHN, null);

  const kaputt = await pruefeTerrain(plan, async k => {
    if (k.id === '752_5302') throw new Error('abgeschnitten');
    return netz.get(k.id);
  });
  assert.equal(kaputt.export, null);
  assert.deepEqual(kaputt.bericht.kacheln.ungueltige, [{ id: '752_5302', grund: 'abgeschnitten' }]);

  const tiff = netz.get('752_5302');
  assert(tiff);
  tiff.daten[0] = NaN;
  const nodata = await pruefeTerrain(plan, async k => netz.get(k.id));
  assert.equal(nodata.export, null);
  assert.deepEqual(nodata.bericht.kacheln.fehlende, []);
  assert(nodata.bericht.stichpunkte.luecken > 0);
});

test('CLI schreibt bei fehlenden Kacheln kein Terrain auf stdout und endet mit Exit 2', () => {
  const datei = fileURLToPath(new URL('../tools/spiegelland-terrain.ts', import.meta.url));
  const aus = spawnSync(process.execPath, ['--import', 'tsx', datei,
    '--kacheln', fileURLToPath(new URL('./nicht-vorhandene-spiegelland-kacheln/', import.meta.url)), '--export'],
    { encoding: 'utf8' });
  assert.equal(aus.status, 2, aus.stderr);
  assert.equal(aus.stdout, '');
  const bescheid = JSON.parse(aus.stderr);
  assert.deepEqual(bescheid.bbox, FELDEN_BBOX);
  assert.equal(bescheid.kacheln.fehlende.length, 9);
  assert.equal(bescheid.stichpunkte.gueltig, 0);
  assert.equal(bescheid.status, 'gesperrt');
});
