/** Lokale Messung der Bernauer Achbrücke aus DOM20, DGM1 und einem LAZ-Ausschnitt. */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { fromFile } from 'geotiff';
import proj4 from 'proj4';

type Punkt = readonly [number, number];
type BBox = readonly [number, number, number, number];
type LasZeile = readonly [number, number, number, number, number, number, number, number, number];
type Laser = {
  schema: string;
  datei: string;
  lasVersion: string;
  erstellungsdatum: string | null;
  gpsZeittyp: string;
  epsgHorizontal: number | null;
  punktformat: number;
  punktanzahlKachel: number;
  ausschnittEpsg25832: BBox;
  quellSha256: string;
  punkte: LasZeile[];
};
type Lot = { s: number; q: number; hoehe: number; klasse: number; quelle: number; gps: number };
type Raster = { abtasten: (e: number, n: number) => number | null; meta: object };
type OSM = {
  knoten: Record<string, Punkt>;
  wege: { id: number; tags: Record<string, string>; knoten: number[] }[];
  attribution: string;
};

const KACHEL: BBox = [752000, 5302000, 753000, 5303000];
const WEST = 75181023, OST = 75181020, BRUECKE = 9630901, ACHEN = 9544746;
const UTM = proj4('EPSG:4326', '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');
const AUSWERTUNG = {
  stationVonBis: [5, 15],
  deckQuerVonBis: [.35, 2.25],
  deckHoehenSucheNHN: [518.9, 519.9],
  gelanderQuerRechts: [-.55, .20],
  gelanderQuerLinks: [2.35, 2.95],
  gelanderRelativZumDeck: [.65, 1.05],
  domAbgleichMaxDelta: .6,
} as const;

const rund = (x: number) => +x.toFixed(3);
const quer = (a: Punkt, b: Punkt) => a[0] * b[1] - a[1] * b[0];
const minus = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
const innerhalb = (v: number, [a, b]: readonly [number, number]) => v >= a && v <= b;

export function stationierung(west: Punkt, ost: Punkt) {
  const [dx, dy] = minus(ost, west);
  const laenge = Math.hypot(dx, dy);
  if (!Number.isFinite(laenge) || !laenge) throw new Error('Ungültige Brückenachse.');
  const ux = dx / laenge, uy = dy / laenge;
  return { laenge, west, ost,
    zuUtm: (s: number, q: number): Punkt => [west[0] + ux * s - uy * q, west[1] + uy * s + ux * q],
    zuProfil: (e: number, n: number): Punkt => [(e - west[0]) * ux + (n - west[1]) * uy,
      -(e - west[0]) * uy + (n - west[1]) * ux],
  };
}

export function bedeutung(klasse: number, jahr: number | null) {
  switch (klasse) {
    case 1: return 'Unklassifiziert';
    case 2: return 'Boden';
    case 6: return 'Gebäude';
    case 9: return 'Gewässer';
    case 20: return 'Objekt';
    case 22: return jahr === null ? 'Jahresabhängig, Aufnahmejahr fehlt' : jahr <= 2020 ? 'Brücke' : 'Kellerabgang';
    case 23: return 'Synthetischer oder abgeleiteter Boden';
    case 24: return 'Synthetischer oder abgeleiteter Boden aus bDOM';
    default: return 'Im LDBV-Schlüssel nicht beschrieben';
  }
}

export function gpsKalender(gps: number, zeittyp: string) {
  // Adjusted Standard GPS Time laut LAS: GPS-Sekunden seit 1980-01-06 minus 10^9.
  // Das Kalenderdatum wird ausdrücklich in GPS-Zeit geführt, ohne UTC-Schaltsekunden-Abzug.
  if (zeittyp !== 'STANDARD' || !Number.isFinite(gps)) return null;
  const zeit = new Date(Date.UTC(1980, 0, 6) + (gps + 1e9) * 1000);
  return Number.isNaN(zeit.getTime()) ? null : zeit.toISOString().replace('Z', '') + ' GPS';
}

function statistik(werte: readonly number[]) {
  if (!werte.length) return null;
  const a = [...werte].sort((a, b) => a - b);
  const q = (f: number) => {
    const i = f * (a.length - 1), lo = Math.floor(i), hi = Math.ceil(i);
    return rund(a[lo] + (i - lo) * (a[hi] - a[lo]));
  };
  return { anzahl: a.length, min: q(0), p10: q(.1), median: q(.5), p90: q(.9), max: q(1) };
}

const hoehen = (punkte: readonly Lot[]) => statistik(punkte.map(p => p.hoehe));

export function lotFenster(punkte: readonly Lot[], von: number, bis: number) {
  const abschnitt = punkte.filter(p => p.s >= von && p.s < bis);
  const objekte = abschnitt.filter(p => p.klasse === 20);
  const deckPunkte = objekte.filter(p => innerhalb(p.q, AUSWERTUNG.deckQuerVonBis)
    && innerhalb(p.hoehe, AUSWERTUNG.deckHoehenSucheNHN));
  const kandidat = hoehen(deckPunkte);
  // Ein dichtes niedriges und höhenstabiles Objektband ist Voraussetzung für die Geometrieprobe.
  const deck = kandidat && kandidat.anzahl >= 5 && kandidat.p90 - kandidat.p10 <= .12 ? kandidat : null;
  const seite = (querband: readonly [number, number]) => deck ? objekte.filter(p => innerhalb(p.q, querband)
    && innerhalb(p.hoehe - deck.median, AUSWERTUNG.gelanderRelativZumDeck)) : [];
  const rechts = seite(AUSWERTUNG.gelanderQuerRechts), links = seite(AUSWERTUNG.gelanderQuerLinks);
  const band = (punkte: readonly Lot[]) => ({ querMeter: statistik(punkte.map(p => p.q)), hoeheNHN: hoehen(punkte),
    relativZumDeckMeter: deck ? statistik(punkte.map(p => p.hoehe - deck.median)) : null });
  const a = band(rechts), b = band(links);
  return { deck, deckPunkte: deck ? deckPunkte : [], rechts, links, zusammenfassung: {
    stationVonBis: [von, bis], deckNHN: deck, allePunkte: abschnitt.length,
    gelanderRechts: a, gelanderLinks: b,
    bandabstandMeter: a.querMeter && b.querMeter ? rund(b.querMeter.median - a.querMeter.median) : null,
  } };
}

function leseOSM(osm: OSM) {
  const linie = osm.wege.find(w => w.id === BRUECKE);
  const fluss = osm.wege.find(w => w.id === ACHEN);
  if (!osm.attribution?.includes('ODbL 1.0') || !linie || linie.tags.bridge !== 'yes' || linie.knoten[0] !== WEST || linie.knoten[1] !== OST
    || linie.knoten.length !== 2 || !fluss?.tags.waterway)
    throw new Error('Kartierte Achbrücke oder Gewässerachse fehlt.');
  function punkt(id: number): Punkt | undefined {
    const p = osm.knoten[id];
    if (!p) return undefined;
    if (p.length !== 2 || !p.every(Number.isFinite)) throw new Error(`Ungültiger OSM-Knoten ${id}.`);
    const [e, n] = UTM.forward([p[1], p[0]]);
    return [e, n];
  }
  const west = punkt(WEST), ost = punkt(OST);
  if (!west || !ost) throw new Error('Brückenköpfe fehlen.');
  const achse = stationierung(west, ost);
  const r = minus(ost, west);
  const schnitte = fluss.knoten.slice(1).flatMap((id, i) => {
    const a = punkt(fluss.knoten[i]), b = punkt(id);
    if (!a || !b) return [];
    const s = minus(b, a), v = minus(a, west), nenner = quer(r, s);
    if (Math.abs(nenner) < 1e-10) return [];
    const f = quer(v, s) / nenner, g = quer(v, r) / nenner;
    return f >= 0 && f <= 1 && g >= 0 && g <= 1 ? [f * achse.laenge] : [];
  });
  if (schnitte.length !== 1) throw new Error('Die Achenachse muss die kartierte Brücke genau einmal schneiden.');
  return { achse, achenMeter: schnitte[0], osmQuelle: osm.attribution };
}

export async function hash(datei: string) {
  const h = createHash('sha256');
  for await (const block of createReadStream(datei)) h.update(block);
  return h.digest('hex');
}

export function rasterIndex(e: number, n: number, bbox: BBox, rasterweite: number): Punkt {
  // Bruchteile binärer Floats an exakten Zellgrenzen liegen sonst knapp in der Vorgängerzelle.
  return [Math.floor((e - bbox[0]) / rasterweite + 1e-7), Math.floor((bbox[3] - n) / rasterweite + 1e-7)];
}

export async function leseRaster(pfad: string, rasterweite: number, grenzen: BBox, sha256: string): Promise<Raster> {
  const datei = await fromFile(pfad);
  try {
    const bild = await datei.getImage();
    const [dx, dy] = bild.getResolution();
    const geo = bild.getGeoKeys();
    if (!geo || dx !== rasterweite || dy !== -rasterweite || geo.ProjectedCSTypeGeoKey !== 25832
      || geo.GTRasterTypeGeoKey !== 1 || (geo.VerticalCSTypeGeoKey !== undefined && geo.VerticalCSTypeGeoKey !== 7837)
      || bild.getBoundingBox().some((v, i) => v !== KACHEL[i]) || bild.getSamplesPerPixel() !== 1
      || bild.getSampleFormat(0) !== 3 || bild.getBitsPerSample(0) !== 32)
      throw new Error(`Unpassendes BVV-Zellraster in ${basename(pfad)}.`);
    const [x0, y0] = rasterIndex(grenzen[0], grenzen[3], KACHEL, rasterweite);
    const [x1, y1] = rasterIndex(grenzen[2], grenzen[1], KACHEL, rasterweite);
    const breite = x1 + 1 - x0;
    const daten = await bild.readRasters({ window: [x0, y0, x1 + 1, y1 + 1], interleave: true });
    const nodata = bild.getGDALNoData();
    if (!(daten instanceof Float32Array) || daten.length !== breite * (y1 + 1 - y0))
      throw new Error('Unvollständiges Rasterfenster.');
    const meta = { datei: basename(pfad), bboxEpsg25832: KACHEL, rasterweite, sha256,
      epsgVertikal: geo.VerticalCSTypeGeoKey ?? null, gdal: await bild.getGDALMetadata(), nodata };
    return { meta, abtasten(e, n) {
      const [x, y] = rasterIndex(e, n, KACHEL, rasterweite);
      if (x < x0 || y < y0 || x > x1 || y > y1) return null;
      const h = daten[(y - y0) * breite + x - x0];
      return Number.isFinite(h) && h !== nodata && h !== -9999 ? h : null;
    } };
  } finally { await datei.close(); }
}

export function laserLots(laser: Laser, achse: ReturnType<typeof stationierung>) {
  if (laser.schema !== 'brachland-laser-ausschnitt-v1' || laser.datei !== '752_5302.laz'
    || (laser.epsgHorizontal !== null && laser.epsgHorizontal !== 25832)
    || !Array.isArray(laser.punkte) || !laser.punkte.length || !/^[0-9a-f]{64}$/.test(laser.quellSha256))
    throw new Error('Ungültiger LAS/LAZ-Ausschnitt.');
  return laser.punkte.flatMap(p => {
    if (p.length !== 9 || !p.every(Number.isFinite)) throw new Error('Ungültiger Laserpunkt.');
    if (p[8] !== 0) return [];
    const [s, q] = achse.zuProfil(p[0], p[1]);
    return [{ s, q, hoehe: p[2], klasse: p[3], quelle: p[4], gps: p[5] }];
  });
}

function messen(osm: OSM, laser: Laser, dom: Raster, dgm: Raster) {
  const { achse, achenMeter, osmQuelle } = leseOSM(osm);
  const punkte = laserLots(laser, achse);
  if (!punkte.length) throw new Error('Keine gültigen Laserpunkte im Ausschnitt.');
  const abtasten = (raster: Raster, s: number, q: number) => raster.abtasten(...achse.zuUtm(s, q));
  const rundOderLeer = (h: number | null) => h === null ? null : rund(h);
  const zeit = statistik(punkte.map(p => p.gps))!;
  const gpsErsterPunkt = gpsKalender(zeit.min, laser.gpsZeittyp), gpsLetzterPunkt = gpsKalender(zeit.max, laser.gpsZeittyp);
  const jahr = gpsErsterPunkt && gpsLetzterPunkt && gpsErsterPunkt.slice(0, 4) === gpsLetzterPunkt.slice(0, 4)
    ? Number(gpsErsterPunkt.slice(0, 4)) : null;
  const klassen = [...new Set(punkte.map(p => p.klasse))].sort((a, b) => a - b).map(klasse => ({
    klasse, bedeutung: bedeutung(klasse, jahr), anzahl: punkte.filter(p => p.klasse === klasse).length,
  }));
  function vergleich(menge: readonly Lot[]) {
    const paare = menge.flatMap(p => {
      const wert = abtasten(dom, p.s, p.q);
      return wert === null ? [] : [{ dom: wert, delta: p.hoehe - wert }];
    });
    return { laserPunkte: menge.length,
      domPaareInnerhalb06m: paare.filter(p => Math.abs(p.delta) <= AUSWERTUNG.domAbgleichMaxDelta).length,
      domAmLaserpunktNHN: statistik(paare.map(p => p.dom)),
      laserMinusDomMeter: statistik(paare.map(p => p.delta)) };
  }
  const [anfang, ende] = AUSWERTUNG.stationVonBis;
  const fenster = Array.from({ length: ende - anfang }, (_, i) => lotFenster(punkte, anfang + i, anfang + i + 1));
  const deck = fenster.flatMap(f => f.deckPunkte), rechts = fenster.flatMap(f => f.rechts), links = fenster.flatMap(f => f.links);
  const paarig = fenster.filter(f => f.zusammenfassung.bandabstandMeter !== null);
  const vergleichDeck = fenster.map(f => vergleich(f.deckPunkte));
  const domDeckFenster = vergleichDeck.filter(v => v.laserPunkte >= 5
    && v.domPaareInnerhalb06m >= Math.ceil(.8 * v.laserPunkte)).length;
  const deckPlausibel = fenster.filter(f => f.deck).length >= 8 && domDeckFenster >= 8;
  const gelanderPlausibel = paarig.length >= 8;
  const profile = (s: number, q: number) => {
    const lots = punkte.filter(p => Math.abs(p.s - s) <= .5 && Math.abs(p.q - q) <= .125);
    return { stationMeter: rund(s), querMeter: rund(q),
      domNHN: rundOderLeer(abtasten(dom, s, q)), dgmNHN: rundOderLeer(abtasten(dgm, s, q)),
      laserBodenNHN: hoehen(lots.filter(p => p.klasse === 2)),
      laserObjektNHN: hoehen(lots.filter(p => p.klasse === 20)),
      laserAlleNHN: hoehen(lots) };
  };
  const domKamm = fenster.map((_, i) => {
    const s = anfang + i + .5;
    const qWerte = Array.from({ length: 19 }, (_, j) => -.6 + .2 * j);
    const lots = qWerte.flatMap(q => {
      const h = abtasten(dom, s, q);
      return h === null ? [] : [{ q, h }];
    });
    const gipfel = lots.reduce<typeof lots[number] | null>((a, b) => !a || b.h > a.h ? b : a, null);
    return { stationMeter: s, domMaxNHN: gipfel ? rund(gipfel.h) : null, domMaxQuerMeter: gipfel ? rund(gipfel.q) : null };
  });
  const n = achse.laenge;
  return {
    status: 'Messbefund ohne Kollisionsfreigabe',
    lage: { osmBruecke: BRUECKE, osmAchen: ACHEN, utmWest: achse.west.map(rund), utmOst: achse.ost.map(rund),
      achsenlaengeUTMMeter: rund(n), achenSchnittMeter: rund(achenMeter), achenSchnittUTM: achse.zuUtm(achenMeter, 0).map(rund),
      profilAusrichtung: 'Station ab OSM-Westknoten; Querwert positiv links in Richtung Ostknoten' },
    quellen: { osm: osmQuelle, dom: dom.meta, dgm: dgm.meta,
      laser: { datei: laser.datei, sha256: laser.quellSha256, lasVersion: laser.lasVersion, punktformat: laser.punktformat,
        kachelPunkte: laser.punktanzahlKachel, ausschnittPunkte: laser.punkte.length, ausgewertet: punkte.length,
        gpsErsterPunkt, gpsLetzterPunkt, erstellungsdatum: laser.erstellungsdatum,
        epsgImLasHeader: laser.epsgHorizontal, punktquellen: [...new Set(punkte.map(p => p.quelle))].sort((a, b) => a - b), klassen } },
    filter: AUSWERTUNG,
    deck: { kandidat: deckPlausibel, laserNHN: hoehen(deck), ...vergleich(deck),
      fensterMitDeck: fenster.filter(f => f.deck).length, domDeckFenster, domKamm,
      domKammNHN: statistik(domKamm.flatMap(p => p.domMaxNHN === null ? [] : [p.domMaxNHN])) },
    gelander: { paarigerKandidat: deckPlausibel && gelanderPlausibel, paarigeFenster: paarig.length,
      bandabstandMeter: statistik(paarig.map(f => f.zusammenfassung.bandabstandMeter!)),
      rechts: { laserNHN: hoehen(rechts), ...vergleich(rechts) },
      links: { laserNHN: hoehen(links), ...vergleich(links) } },
    fenster: fenster.map((f, i) => ({ ...f.zusammenfassung, domDeckVergleich: vergleichDeck[i] })),
    laengsprofile: [0, 1.3, 2.65].map(q => [...Array.from({ length: 25 }, (_, i) => i - 2), n].sort((a, b) => a - b)
      .map(s => profile(s, q))),
    querprofile: [0, 5.5, achenMeter, 10.5, 14.5, n].map(s =>
      Array.from({ length: 33 }, (_, i) => profile(s, (i - 12) * .25))),
    wasserstandNHN: null, freibordMeter: null, kollisionsfreigabe: false,
  };
}

async function haupt() {
  const { values: a } = parseArgs({ options: {
    laser: { type: 'string' }, dom: { type: 'string' }, dgm: { type: 'string' },
    osm: { type: 'string' }, pruefsummen: { type: 'string' },
  } });
  if (!a.laser || !a.dom || !a.dgm || !a.osm || !a.pruefsummen)
    throw new Error('Aufruf mit --laser LASER-JSON --dom DOM20-TIFF --dgm DGM1-TIFF --osm OSM-JSON --pruefsummen SHA256-DATEI');
  const laser: Laser = JSON.parse(await readFile(a.laser, 'utf8'));
  const osm: OSM = JSON.parse(await readFile(a.osm, 'utf8'));
  const soll = new Map((await readFile(a.pruefsummen, 'utf8')).split(/\r?\n/).flatMap(zeile => {
    const m = /^([0-9a-f]{64})\s+[ *]?([^/]+)$/.exec(zeile);
    return m ? [[m[2], m[1]] as const] : [];
  }));
  const [domSha, dgmSha] = await Promise.all([hash(a.dom), hash(a.dgm)]);
  if (soll.get(basename(a.dom)) !== domSha || soll.get(laser.datei) !== laser.quellSha256
    || laser.quellSha256 === undefined) throw new Error('DOM20 oder Original-LAZ passt nicht zur SHA-256-Liste.');
  const grenzen: BBox = [752714, 5302545, 752747, 5302577];
  if (!Array.isArray(laser.ausschnittEpsg25832) || laser.ausschnittEpsg25832.length !== 4
    || laser.ausschnittEpsg25832[0] > grenzen[0] || laser.ausschnittEpsg25832[1] > grenzen[1]
    || laser.ausschnittEpsg25832[2] < grenzen[2] || laser.ausschnittEpsg25832[3] < grenzen[3])
    throw new Error('Der LAS/LAZ-Ausschnitt deckt das Brückenfenster nicht vollständig.');
  const dom = await leseRaster(a.dom, .2, grenzen, domSha);
  const dgm = await leseRaster(a.dgm, 1, grenzen, dgmSha);
  const ergebnis = messen(osm, laser, dom, dgm);
  console.log(JSON.stringify(ergebnis, null, 2));
  if (!ergebnis.deck.kandidat || !ergebnis.gelander.paarigerKandidat) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  haupt().catch(fehler => {
    console.error(fehler instanceof Error ? fehler.message : String(fehler));
    process.exitCode = 1;
  });
}
