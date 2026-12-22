import assert from 'node:assert/strict';
import test from 'node:test';
import { pruefeWeg, schnitt } from '../tools/spiegelland-weg.js';

function eingabe() {
  const bbox = [47.8245, 12.363, 47.8415, 12.3895] as const;
  const [s, w, n, o] = bbox;
  const breite = (o - w) * 111320 * Math.cos((s + n) / 2 * Math.PI / 180), tiefe = (n - s) * 111320;
  const knoten: Record<string, readonly [number, number]> = {
    75181044: [47.827, 12.369], 75181030: [47.827, 12.372], 75181023: [47.827, 12.3768],
    75181020: [47.827, 12.377], 75181012: [47.827, 12.381],
    1: [47.826, 12.3769], 2: [47.828, 12.3769],
    3: [47.826, 12.371], 4: [47.828, 12.371],
  };
  const kachelSha256 = Object.fromEntries([751, 752, 753].flatMap(e => [5302, 5303, 5304]
    .map(n => [`${e}_${n}`, 'c'.repeat(64)])));
  const terrain = { format: 'brachland-dgm1-terrain-v1', bbox, ersteRasterecke: 'Nordwest', aufloesung: 384,
    spielmeterOstNord: [breite, tiefe] as const, spielmeterJeGrundmeter: 1,
    hoehen: Array.from({ length: 384 }, () => Array.from({ length: 384 }, (_, x) => 518 + x * .02)),
    hoeheMin: 518, hoeheMax: 518 + 383 * .02, kachelSha256,
    hoehenquelle: { horizontalEpsg: 25832, hoehenbezug: 'Meter über NHN (DHHN2016)', attribution: 'synthetisch' } };
  const referenz = (id: string, knotenId: number) => ({
    id, lat: knoten[knotenId][0], lon: knoten[knotenId][1], hoeheNHN: 519, geotiffHoehe: 519, url: 'Test',
  });
  const befund = { bbox, aufloesung: 384, stichpunkte: { gesamt: 384 ** 2, luecken: 0 },
    kacheln: { sha256: kachelSha256 }, referenzen: [
      referenz('achbruecke-west', 75181023), referenz('achbruecke-ost', 75181020),
    ] };
  const osm = { bbox, knoten, attribution: 'synthetisch ODbL 1.0',
    see: { id: 32246, version: 82, mitglieder: [
      { role: 'outer', geometry: [{ lat: 47.836, lon: 12.366 }, { lat: 47.836, lon: 12.387 },
        { lat: 47.840, lon: 12.387 }] },
      { role: 'outer', geometry: [{ lat: 47.836, lon: 12.366 }, { lat: 47.840, lon: 12.366 },
        { lat: 47.840, lon: 12.387 }] },
    ] },
    wege: [
      weg(228260150, [75181030, 75181044], { highway: 'track', surface: 'fine_gravel' }),
      weg(226292646, [75181030, 75181023], { highway: 'track', surface: 'fine_gravel' }),
      weg(9630901, [75181023, 75181020], { highway: 'track', bridge: 'yes', layer: '1', surface: 'wood' }),
      weg(9630902, [75181020, 75181012], { highway: 'track', surface: 'fine_gravel' }),
      weg(9544746, [1, 2], { waterway: 'stream', name: 'Bernauer Achen' }),
      weg(229724343, [3, 4], { waterway: 'ditch', tunnel: 'yes' }),
    ] };
  return { terrain, osm, befund };
}

function weg(id: number, knoten: number[], tags: Record<string, string>) {
  return { id, knoten, tags };
}

test('Kartierte Wegkette im Spielmaß, rückwärts abgelegte OSM-Kante und Geländesteigung', () => {
  const { terrain, osm, befund } = eingabe();
  const r = pruefeWeg(terrain, osm, befund);
  assert.deepEqual(r.teile.map(w => w.weg), [228260150, 226292646, 9630901, 9630902]);
  assert.deepEqual(r.teile[0].knoten, [75181044, 75181030]);
  assert.ok(Math.abs(r.streckeMeter - terrain.spielmeterOstNord[0] * .012 / .0265) < .001);
  assert.ok(Math.abs(r.teile[0].steigungenSpielProzent!.netto - .445) < .002);
  assert.equal(r.wasser.landpunkteImChiemsee, 0);
  assert.equal(r.wasser.seeSchnitte, 0);
  assert.equal(r.wasser.trockenheitHydrologischBestaetigt, false);
  for (const z of r.zugaenge) {
    assert.ok(Math.abs(z.stationVonBis[1] - z.stationVonBis[0] - 25) < .0011);
    assert.ok(z.abstandAchenAchseMeter > 7);
    assert.equal(z.punkteImChiemsee, 0);
  }
  assert.equal(r.profil[0].xz.length, 2);
  assert.ok(Math.abs(r.profil[0].gelaendeNHN - (518 + .02 * 383 * .006 / .0265)) < .001);
  assert.notEqual(r.profil[0].gelaendeNHN, r.profil[0].hoeheAnNHN);
});

test('Achenquerung liegt im Brückeninneren, tunnellierter Graben bleibt getrennt', () => {
  const { terrain, osm, befund } = eingabe();
  const r = pruefeWeg(terrain, osm, befund);
  assert.equal(schnitt([0, 0], [4, 0], [1, -3], [1, 1]), .25);
  assert.equal(schnitt([0, 0], [4, 0], [5, -3], [5, 1]), undefined);
  assert.deepEqual(r.wasser.kreuzungen.map(q => q.trennung), ['Gewässertunnel', 'Brücke']);
  assert.ok(Math.abs(r.achbruecke.achenSchnittMeterAbWest - r.teile[2].laengeMeter / 2) < .001);
});

test('Keine Deckhöhe aus DGM, gleichen Endpunkthöhen oder OSM-Layer ableiten', () => {
  const { terrain, osm, befund } = eingabe();
  const r = pruefeWeg(terrain, osm, befund);
  assert.deepEqual(r.fehler, ['BRUECKENDECK_NHN_FEHLT']);
  assert.equal(r.achbruecke.deckNHN, null);
  assert.equal(r.achbruecke.decksteigung, null);
  assert.equal(r.teile[2].steigungenSpielProzent, null);
  assert.ok(r.profil.filter(p => p.weg === 9630901).every(p => p.deckNHN === null));
});

test('Brückentag, Wegverbindung und tatsächliche Flusskreuzung sind Pflicht', () => {
  const { terrain, osm, befund } = eingabe();
  delete osm.wege[2].tags.bridge;
  assert.throws(() => pruefeWeg(terrain, osm, befund), /Achbrücke/);
  osm.wege[2].tags.bridge = 'yes';
  osm.wege[3].knoten[0] = 75181023;
  assert.throws(() => pruefeWeg(terrain, osm, befund), /Unterbrochene OSM-Wegkette/);
  osm.wege[3].knoten[0] = 75181020;
  osm.knoten[1] = [47.826, 12.3771];
  osm.knoten[2] = [47.828, 12.3771];
  assert.throws(() => pruefeWeg(terrain, osm, befund), /Achenachse muss genau einmal/);
});

test('Verfälschtes Terrain, abweichender Quellhash und fehlender Bankbeleg scheitern', () => {
  const { terrain, osm, befund } = eingabe();
  const h = terrain.hoehen[1][1];
  terrain.hoehen[1][1] = Number.NaN;
  assert.throws(() => pruefeWeg(terrain, osm, befund), /Höhenexport ist unvollständig/);
  terrain.hoehen[1][1] = h;
  const falsch = { ...befund, kacheln: { sha256: { ...befund.kacheln.sha256, '751_5302': 'a'.repeat(64) } } };
  assert.throws(() => pruefeWeg(terrain, osm, falsch), /Kachelbelege/);
  befund.referenzen[0].lon += .0001;
  assert.throws(() => pruefeWeg(terrain, osm, befund), /Bodenreferenz/);
});

test('Unterbrochene Seegeometrie scheitert, Querung der Kartenuferlinie wird erfasst', () => {
  const { terrain, osm, befund } = eingabe();
  osm.see.mitglieder.forEach(m => m.geometry.forEach(p => {
    p.lat -= .010;
    p.lon = Math.min(p.lon, 12.380);
  }));
  const r = pruefeWeg(terrain, osm, befund);
  assert.ok(r.wasser.landpunkteImChiemsee > 0);
  assert.equal(r.wasser.seeSchnitte, 1);
  osm.see.mitglieder.pop();
  assert.throws(() => pruefeWeg(terrain, osm, befund), /Offene OSM-Ringkante/);
});
