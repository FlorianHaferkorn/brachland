/** Offline-Profil des kartierten Uferwegs und der Achbrücke bei Bernau-Felden. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

type Punkt = readonly [number, number];
type BBox = readonly [number, number, number, number];
type OSMWeg = { id: number; knoten: number[]; tags: Record<string, string> };
type OSM = {
  bbox: BBox;
  knoten: Record<string, Punkt>;
  wege: OSMWeg[];
  attribution: string;
  see: { id: number; version: number; mitglieder: { role: string; geometry: { lat: number; lon: number }[] }[] };
};
type Terrain = {
  format: string;
  bbox: BBox;
  ersteRasterecke: string;
  aufloesung: number;
  hoehen: number[][];
  hoeheMin: number;
  hoeheMax: number;
  spielmeterOstNord: Punkt;
  spielmeterJeGrundmeter: number;
  hoehenquelle: { horizontalEpsg: number; hoehenbezug: string; attribution: string };
  kachelSha256: Record<string, string>;
};
type Befund = {
  bbox: BBox;
  aufloesung: number;
  stichpunkte: { gesamt: number; luecken: number };
  kacheln: { sha256: Record<string, string> };
  referenzen: { id: string; lat: number; lon: number; hoeheNHN: number; geotiffHoehe: number; url: string }[];
};

type Profilpunkt = {
  weg: number;
  station: number;
  xz: Punkt;
  wgs84LatLon: Punkt;
  gelaendeNHN: number;
  meshY: number;
  hoeheAnNHN: number;
  imChiemsee: boolean;
  feuchtgebiete: number[];
  deckNHN: null;
};

const UFERWEG = [228260150, 226292646, 9630901, 9630902] as const;
const START = 75181044, ENDE = 75181012, BRUECKE = 9630901, ACHEN = 9544746;
const BRUECKE_WEST = 75181023, BRUECKE_OST = 75181020;
const FELDEN: BBox = [47.8245, 12.363, 47.8415, 12.3895];
const UEBERHOEHUNG = 1.15; // src/world/terrain.ts, MASSSTAB
const ZUGANG_METER = 25;
const FEHLER_DECK = 'BRUECKENDECK_NHN_FEHLT';

const gleich = (a: Punkt, b: Punkt) => a[0] === b[0] && a[1] === b[1];
const minus = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
const kreuz = (a: Punkt, b: Punkt) => a[0] * b[1] - a[1] * b[0];
const distanz = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const aufLinie = (a: Punkt, b: Punkt, t: number): Punkt => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
const rund = (wert: number, stellen = 3) => Number(wert.toFixed(stellen));

function projektor(bbox: BBox, [breite, tiefe]: Punkt) {
  const [s, w, n, o] = bbox;
  return ([lat, lon]: Punkt): Punkt => [((lon - w) / (o - w) - .5) * breite, ((n - lat) / (n - s) - .5) * tiefe];
}

function stichprobe(t: Terrain, [x, z]: Punkt) {
  const [breite, tiefe] = t.spielmeterOstNord;
  const max = t.aufloesung - 1;
  const u = (x / breite + .5) * max, v = (z / tiefe + .5) * max;
  if (!(u >= 0 && u <= max && v >= 0 && v <= max)) throw new Error('Wegpunkt liegt außerhalb des Felden-Rasters.');
  const i = Math.min(max - 1, Math.floor(v)), j = Math.min(max - 1, Math.floor(u));
  const du = u - j, dv = v - i;
  const [a, b] = [t.hoehen[i][j], t.hoehen[i][j + 1]];
  const [c, d] = [t.hoehen[i + 1][j], t.hoehen[i + 1][j + 1]];
  // Dieselbe Diagonale von SW nach NE wie in baueTerrain.
  const mesh = du + dv <= 1 ? a + du * (b - a) + dv * (c - a)
    : d + (1 - du) * (c - d) + (1 - dv) * (b - d);
  return { mesh, hoeheAn: t.hoehen[Math.round(v)][Math.round(u)] };
}

export function schnitt(a: Punkt, b: Punkt, c: Punkt, d: Punkt): number | undefined {
  const r = minus(b, a), s = minus(d, c), q = minus(c, a);
  const nenner = kreuz(r, s);
  if (Math.abs(nenner) < 1e-10) return undefined;
  const t = kreuz(q, s) / nenner, u = kreuz(q, r) / nenner;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : undefined;
}

function linienabstand(p: Punkt, a: Punkt, b: Punkt) {
  const [x, z] = minus(b, a), [dx, dz] = minus(p, a);
  const q = x * x + z * z;
  return distanz(p, q ? aufLinie(a, b, Math.min(1, Math.max(0, (x * dx + z * dz) / q))) : a);
}

function kanten(p: readonly Punkt[]) {
  return p.slice(1).map((b, i) => [p[i], b] as const);
}

function imRing([x, z]: Punkt, ring: readonly (readonly [Punkt, Punkt])[]) {
  let innen = false;
  for (const [a, b] of ring) {
    if ((a[1] > z) !== (b[1] > z) && x < a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])) innen = !innen;
  }
  return innen;
}

function verbindeRinge(linien: Punkt[][]): Punkt[][] {
  const offen = [...linien];
  const ringe: Punkt[][] = [];
  while (offen.length) {
    const kette = offen.shift()!;
    if (kette.length < 2) throw new Error('Leere OSM-Ringkante.');
    while (!gleich(kette[0], kette[kette.length - 1])) {
      const ende = kette[kette.length - 1];
      const i = offen.findIndex(p => p.length && (gleich(ende, p[0]) || gleich(ende, p[p.length - 1])));
      if (i < 0) throw new Error('Offene OSM-Ringkante des Chiemsees.');
      const [anschluss] = offen.splice(i, 1);
      kette.push(...(gleich(ende, anschluss[0]) ? anschluss : anschluss.reverse()).slice(1));
    }
    if (kette.length < 4) throw new Error('OSM-Ring hat weniger als drei Stützpunkte.');
    ringe.push(kette);
  }
  return ringe;
}

function validiereTerrain(t: Terrain, b: Befund, osm: OSM) {
  const bboxPassend = (a: BBox) => a?.length === 4 && FELDEN.every((wert, i) => wert === a[i]);
  if (!bboxPassend(t.bbox) || !bboxPassend(b.bbox) || !bboxPassend(osm.bbox))
    throw new Error('OSM, Befund und Terrain müssen dieselbe Felden-BBox verwenden.');
  const [s, w, n, o] = FELDEN;
  const breite = (o - w) * 111320 * Math.cos((s + n) / 2 * Math.PI / 180), tiefe = (n - s) * 111320;
  if (t.format !== 'brachland-dgm1-terrain-v1' || t.ersteRasterecke !== 'Nordwest' || t.spielmeterJeGrundmeter !== 1
    || t.hoehenquelle?.horizontalEpsg !== 25832 || !t.hoehenquelle?.hoehenbezug.includes('DHHN2016')
    || Math.abs(t.spielmeterOstNord[0] - breite) > 1e-5 || Math.abs(t.spielmeterOstNord[1] - tiefe) > 1e-5
    || !t.spielmeterOstNord.every(Number.isFinite) || t.spielmeterOstNord.length !== 2)
    throw new Error('Maßstab, Orientierung oder Höhenbezug des Felden-Rasters passen nicht.');
  const nRaster = t.aufloesung;
  if (nRaster !== 384 || nRaster !== b.aufloesung || b.stichpunkte.gesamt !== nRaster ** 2
    || b.stichpunkte.luecken !== 0 || t.hoehen.length !== nRaster
    || t.hoehen.some(zeile => zeile.length !== nRaster || zeile.some(h => !Number.isFinite(h) || h === -9999)))
    throw new Error('Der Felden-Höhenexport ist unvollständig.');
  let min = Infinity, max = -Infinity;
  for (const zeile of t.hoehen) for (const h of zeile) { min = Math.min(min, h); max = Math.max(max, h); }
  if (min !== t.hoeheMin || max !== t.hoeheMax) throw new Error('Die Höhenextrema des Rasters stimmen nicht.');
  const ids = Object.keys(t.kachelSha256);
  if (ids.length !== 9 || Object.keys(b.kacheln.sha256).length !== ids.length
    || ids.some(id => !/^(751|752|753)_530[234]$/.test(id)
      || !/^[0-9a-f]{64}$/.test(t.kachelSha256[id]) || t.kachelSha256[id] !== b.kacheln.sha256[id]))
    throw new Error('Die DGM1-Kachelbelege des Exports und des Befunds stimmen nicht.');
}

export function pruefeWeg(t: Terrain, osm: OSM, befund: Befund) {
  validiereTerrain(t, befund, osm);
  if (osm.see.id !== 32246 || !osm.attribution.includes('ODbL 1.0'))
    throw new Error('Chiemsee-Relation und OSM-Quellangabe fehlen.');
  const zuWelt = projektor(t.bbox, t.spielmeterOstNord);
  const punkt = (id: number) => {
    const p = osm.knoten[id];
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))
      throw new Error(`Fehlender oder ungültiger OSM-Knoten ${id}.`);
    return p;
  };
  const wege = new Map(osm.wege.map(w => [w.id, w]));
  const strecken = [];
  let naechster = START, station = 0;
  for (const id of UFERWEG) {
    const w = wege.get(id);
    if (!w?.tags.highway || w.tags.foot === 'no' || w.tags.foot === 'private'
      || (!w.tags.foot && (w.tags.access === 'no' || w.tags.access === 'private')))
      throw new Error(`Kartierter Fußzugang fehlt auf OSM-Weg ${id}.`);
    const knoten = w.knoten[0] === naechster ? w.knoten : [...w.knoten].reverse();
    if (knoten[0] !== naechster || knoten.length < 2) throw new Error(`Unterbrochene OSM-Wegkette bei ${id}.`);
    const latlon = knoten.map(punkt);
    const linie = latlon.map(zuWelt);
    const segmente = kanten(linie).map(([a, b], i) => {
      const laenge = distanz(a, b), start = station;
      if (!(laenge > 0)) throw new Error(`Kante ohne Länge in OSM-Weg ${id}.`);
      station += laenge;
      return { a, b, start, laenge, wgs84: [latlon[i], latlon[i + 1]] as const };
    });
    strecken.push({ w, knoten, segmente });
    naechster = knoten[knoten.length - 1];
  }
  if (naechster !== ENDE) throw new Error('Das kartierte Ende des Uferwegs fehlt.');
  const bruecke = strecken.find(s => s.w.id === BRUECKE)!;
  if (bruecke.w.tags.bridge !== 'yes' || !(Number(bruecke.w.tags.layer) > 0)
    || bruecke.knoten[0] !== BRUECKE_WEST || bruecke.knoten[bruecke.knoten.length - 1] !== BRUECKE_OST)
    throw new Error('Die Achbrücke oder ihre beiden kartierten Anschlüsse fehlen.');

  const ringe = (rolle: 'outer' | 'inner') => verbindeRinge(osm.see.mitglieder.filter(m => m.role === rolle)
    .map(m => m.geometry.map(g => zuWelt([g.lat, g.lon])))).map(kanten);
  const aussen = ringe('outer'), innen = ringe('inner');
  if (!aussen.length) throw new Error('Chiemsee-Außenring fehlt.');
  const seeKanten = [...aussen, ...innen].flat();
  const imSee = (p: Punkt) => aussen.some(r => imRing(p, r)) && !innen.some(r => imRing(p, r));

  // Der archivierte Kartenausschnitt kann Gewässerknoten außerhalb seiner BBox auslassen.
  const gewKanten = (w: OSMWeg) => w.knoten.slice(1).flatMap((b, i) => {
    const a = w.knoten[i];
    return osm.knoten[a] && osm.knoten[b] ? [[zuWelt(punkt(a)), zuWelt(punkt(b))] as const] : [];
  });
  const achen = wege.get(ACHEN);
  if (!achen || achen.tags.name !== 'Bernauer Achen' || !achen.tags.waterway) throw new Error('Gewässerachse der Bernauer Achen fehlt.');
  const achenKanten = gewKanten(achen);
  const wasserlinien = osm.wege.filter(w => w.tags.waterway).map(w => ({ w, kanten: gewKanten(w) }));
  const feucht = osm.wege.filter(w => w.tags.natural === 'wetland' && w.knoten[0] === w.knoten[w.knoten.length - 1]
    && w.knoten.every(id => osm.knoten[id])).map(w => ({ w, kanten: kanten(w.knoten.map(id => zuWelt(punkt(id)))) }));

  const startBruecke = bruecke.segmente[0].start;
  const endeBruecke = startBruecke + bruecke.segmente.reduce((summe, s) => summe + s.laenge, 0);
  const bereiche = [
    { seite: 'West', stationVon: startBruecke - ZUGANG_METER, stationBis: startBruecke, referenz: 'achbruecke-west', knoten: BRUECKE_WEST },
    { seite: 'Ost', stationVon: endeBruecke, stationBis: endeBruecke + ZUGANG_METER, referenz: 'achbruecke-ost', knoten: BRUECKE_OST },
  ];
  const beiStation = [bereiche[0].stationVon, bereiche[1].stationBis];
  const kreuzungen = [];
  const profil: Profilpunkt[] = [];
  let seeSchnitte = 0;
  for (const { w, segmente } of strecken) {
    for (const [j, { a, b, start, laenge, wgs84 }] of segmente.entries()) {
      seeSchnitte += seeKanten.filter(([c, d]) => schnitt(a, b, c, d) !== undefined).length;
      for (const linie of wasserlinien) for (const [c, d] of linie.kanten) {
        const f = schnitt(a, b, c, d);
        if (f === undefined) continue;
        kreuzungen.push({ weg: w.id, gewaesser: linie.w.id, name: linie.w.tags.name ?? null,
          station: rund(start + f * laenge), wgs84LatLon: aufLinie(...wgs84, f),
          trennung: w.tags.bridge === 'yes' ? 'Brücke' : linie.w.tags.tunnel === 'yes' ? 'Gewässertunnel' : 'offen' });
      }
      const schritte = Math.ceil(laenge);
      const stuetzstellen = [
        ...Array.from({ length: schritte + 1 }, (_, i) => i / schritte).slice(j === 0 ? 0 : 1),
        ...beiStation.filter(s => s > start && s < start + laenge).map(s => (s - start) / laenge),
      ].sort((a, b) => a - b);
      for (const f of stuetzstellen) {
        const p = aufLinie(a, b, f);
        const h = stichprobe(t, p);
        profil.push({ weg: w.id, station: start + f * laenge, xz: p, wgs84LatLon: aufLinie(...wgs84, f),
          gelaendeNHN: h.mesh, meshY: (h.mesh - t.hoeheMin) * UEBERHOEHUNG, hoeheAnNHN: h.hoeheAn,
          imChiemsee: imSee(p), feuchtgebiete: feucht.filter(r => imRing(p, r.kanten)).map(r => r.w.id),
          deckNHN: null });
      }
    }
  }
  const querung = kreuzungen.filter(q => q.gewaesser === ACHEN);
  if (querung.length !== 1 || querung[0].weg !== BRUECKE || querung[0].trennung !== 'Brücke')
    throw new Error('Die gespeicherte Achenachse muss genau einmal auf der Achbrücke kreuzen.');

  const zugaenge = bereiche.map(z => {
    const p = profil.filter(p => p.weg !== BRUECKE && p.station >= z.stationVon - 1e-7 && p.station <= z.stationBis + 1e-7);
    if (!p.length) throw new Error(`Geländeprofil des Zugangs ${z.seite} fehlt.`);
    const ref = befund.referenzen.find(r => r.id === z.referenz);
    const [lat, lon] = punkt(z.knoten);
    if (!ref || ref.lat !== lat || ref.lon !== lon || !Number.isFinite(ref.hoeheNHN) || !Number.isFinite(ref.geotiffHoehe))
      throw new Error(`Amtliche Bodenreferenz für Brückenzugang ${z.seite} fehlt.`);
    const amt = stichprobe(t, zuWelt([lat, lon]));
    return { seite: z.seite, stationVonBis: [rund(p[0].station), rund(p[p.length - 1].station)],
      terrainNHN: [rund(Math.min(...p.map(a => a.gelaendeNHN))), rund(Math.max(...p.map(a => a.gelaendeNHN)))],
      abstandAchenAchseMeter: rund(Math.min(...p.flatMap(a => achenKanten.map(([c, d]) => linienabstand(a.xz, c, d))))),
      abstandChiemseeUferMeter: rund(Math.min(...p.flatMap(a => seeKanten.map(([c, d]) => linienabstand(a.xz, c, d))))),
      punkteImChiemsee: p.filter(a => a.imChiemsee).length,
      punkteImFeuchtgebiet: p.filter(a => a.feuchtgebiete.length > 0).length,
      amtlicherBodenNHN: ref.hoeheNHN, dgm1VollaufloesungNHN: rund(ref.geotiffHoehe),
      rasterMeshBodenNHN: rund(amt.mesh), quelle: ref.url };
  });
  const land = profil.filter(p => p.weg !== BRUECKE);
  const teile = strecken.map(({ w, knoten, segmente }) => {
    const p = profil.filter(a => a.weg === w.id);
    const laenge = segmente.reduce((summe, s) => summe + s.laenge, 0);
    const netto = p[p.length - 1].gelaendeNHN - p[0].gelaendeNHN;
    // 10-m-Sekanten glätten Quantisierungssprünge. Keine Auswertung über Brückengrenzen.
    const unique = p.filter((a, i) => i === 0 || a.station - p[i - 1].station > 1e-7);
    const steigungen = unique.flatMap((a, i) => {
      const ziel = a.station + 10;
      let j = i + 1;
      while (j < unique.length && unique[j].station < ziel) j++;
      if (j === unique.length) return [];
      const links = unique[j - 1], rechts = unique[j];
      const h = links.gelaendeNHN + (rechts.gelaendeNHN - links.gelaendeNHN)
        * (ziel - links.station) / (rechts.station - links.station);
      return [(h - a.gelaendeNHN) * UEBERHOEHUNG * 10];
    });
    return { weg: w.id, knoten, belag: w.tags.surface ?? null, laengeMeter: rund(laenge),
      gelaendeNHN: [rund(Math.min(...p.map(a => a.gelaendeNHN))), rund(Math.max(...p.map(a => a.gelaendeNHN)))],
      steigungenSpielProzent: w.id === BRUECKE ? null : {
        netto: rund(netto * 100 * UEBERHOEHUNG / laenge),
        sekanten10m: steigungen.length ? [rund(Math.min(...steigungen)), rund(Math.max(...steigungen))] : null,
      } };
  });
  return {
    status: 'Brückendeck unbelegt', fehler: [FEHLER_DECK], bbox: t.bbox,
    masse: { ostNordMeter: t.spielmeterOstNord, ueberhoehung: UEBERHOEHUNG, bezugNHN: t.hoeheMin },
    quellen: { dgm1: t.hoehenquelle.attribution, osm: osm.attribution, chiemseeVersion: osm.see.version },
    streckeMeter: rund(station), landMeter: rund(station - endeBruecke + startBruecke), teile,
    achbruecke: { weg: BRUECKE, stationVonBis: [rund(startBruecke), rund(endeBruecke)],
      achenSchnittMeterAbWest: rund(querung[0].station - startBruecke), achenSchnitt: querung[0],
      deckNHN: null, freieHoehe: null, decksteigung: null },
    wasser: { kreuzungen, offeneAchsenkreuzungen: kreuzungen.filter(q => q.trennung === 'offen').length, seeSchnitte, landpunkteImChiemsee: land.filter(p => p.imChiemsee).length,
      landpunkteImFeuchtgebiet: land.filter(p => p.feuchtgebiete.length > 0).length,
      feuchtgebiete: feucht.filter(r => land.some(p => p.feuchtgebiete.includes(r.w.id)))
        .map(r => ({ id: r.w.id, hinweis: r.w.tags['access:conditional'] ?? null })),
      wasserstandNHN: null, trockenheitHydrologischBestaetigt: false },
    zugaenge,
    profil: profil.map(({ station, gelaendeNHN, meshY, xz, ...p }) => ({
      ...p, station: rund(station), gelaendeNHN: rund(gelaendeNHN), meshY: rund(meshY), xz: xz.map(v => rund(v)),
    })),
  };
}

async function haupt() {
  const { values } = parseArgs({ options: {
    terrain: { type: 'string' }, osm: { type: 'string' }, befund: { type: 'string' },
  } });
  if (!values.terrain || !values.osm || !values.befund)
    throw new Error('Aufruf: spiegelland-weg.ts --terrain FELDEN-TERRAIN --osm OSM-AUSZUG --befund FELDEN-BEFUND');
  const bytes = await Promise.all([values.terrain, values.osm, values.befund].map(p => readFile(p)));
  const [terrain, osm, befund] = bytes.map(x => JSON.parse(x.toString('utf8')));
  const bericht = pruefeWeg(terrain, osm, befund);
  const eingabeSha256 = Object.fromEntries(['terrain', 'osm', 'befund'].map((k, i) => [
    k, createHash('sha256').update(bytes[i]).digest('hex'),
  ]));
  console.log(JSON.stringify({ ...bericht, eingabeSha256 }, null, 2));
  process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  haupt().catch(fehler => {
    console.error(fehler instanceof Error ? fehler.message : String(fehler));
    process.exitCode = 1;
  });
}
