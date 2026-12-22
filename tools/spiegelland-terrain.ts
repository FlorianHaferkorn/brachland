/** Offline-DGM1-Prüfung für die technische Uferprobe Bernau-Felden. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { fromArrayBuffer } from 'geotiff';
import proj4 from 'proj4';
import fahlmoos from '../content/regions/fahlmoos.json';
import fahlmoosFernring from '../public/world/fahlmoos-fern-ring.json';

type BBox = readonly [sued: number, west: number, nord: number, ost: number];
type Koordinate = readonly [ost: number, nord: number];
type Kachel = { id: string; ostKm: number; nordKm: number };
type KachelLaden = (kachel: Kachel) => Promise<DgmKachel | undefined>;
interface DgmKachel {
  daten: Float32Array;
  nodata: number;
  sha256?: string;
}

export const FELDEN_BBOX: BBox = [47.8245, 12.363, 47.8415, 12.3895];
export const AUFLOESUNG = 384;
const KANTENLAENGE = 1000;
const DGM_ATTRIBUTION = 'Bayerische Vermessungsverwaltung – www.geodaten.bayern.de (DGM1, CC BY 4.0, bearbeitet)';
const DGM_ANGABEN = {
  attribution: DGM_ATTRIBUTION,
  quelle: 'https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1',
  lizenz: 'https://creativecommons.org/licenses/by/4.0/',
  hoehenbezug: 'Meter über NHN (DHHN2016)',
  hoehenbezugQuelle: 'https://ldbv.bayern.de/vermessung/satellitenpositionierung/bezugssysteme.html',
  horizontalEpsg: 25832,
  abtastung: 'Bilinear aus 1-m-Zellenmitten, Ausgabe auf 0,1 m gerundet',
} as const;
const PROJEKTION = proj4('EPSG:4326',
  '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');

export function utm32(lon: number, lat: number): Koordinate {
  const [e, n] = PROJEKTION.forward([lon, lat]);
  return [e, n];
}

function stichpunkte(bbox: BBox, aufloesung: number) {
  const [sued, west, nord, ost] = bbox;
  return Array.from({ length: aufloesung ** 2 }, (_, nr) => {
    const x = nr % aufloesung, y = Math.floor(nr / aufloesung);
    return utm32(x === aufloesung - 1 ? ost : west + x / (aufloesung - 1) * (ost - west),
      y === aufloesung - 1 ? sued : nord - y / (aufloesung - 1) * (nord - sued));
  });
}

/** DGM1 speichert Zellflächen. Ganzzahlige Rasterindizes bezeichnen deren SW-Ecke. */
function kachelAn(ost: number, nord: number): Kachel {
  const ostKm = Math.floor(ost / KANTENLAENGE), nordKm = Math.floor(nord / KANTENLAENGE);
  return { id: `${ostKm}_${nordKm}`, ostKm, nordKm };
}

function nachbarzellen([e, n]: Koordinate) {
  const x = Math.floor(e - .5), y = Math.floor(n - .5);
  const u = e - .5 - x, v = n - .5 - y;
  return [
    { x, y, gewicht: (1 - u) * (1 - v) },
    { x: x + 1, y, gewicht: u * (1 - v) },
    { x, y: y + 1, gewicht: (1 - u) * v },
    { x: x + 1, y: y + 1, gewicht: u * v },
  ];
}

export function bauplan(bbox: BBox = FELDEN_BBOX, aufloesung = AUFLOESUNG) {
  const [s, w, n, o] = bbox;
  if (!bbox.every(Number.isFinite) || !(s < n && w < o && s >= -80 && n <= 84 && w >= -180 && o <= 180))
    throw new Error('Die geografische BBox muss gültig sein und Süd < Nord, West < Ost erfüllen.');
  if (!Number.isInteger(aufloesung) || aufloesung < 2 || aufloesung > 512)
    throw new Error('Die Rasterauflösung muss zwischen 2 und 512 Stützpunkten je Seite liegen.');
  const punkte = stichpunkte(bbox, aufloesung);
  const benoetigt = new Map<string, Kachel>();
  for (const punkt of punkte) for (const { x, y, gewicht } of nachbarzellen(punkt)) {
    if (gewicht === 0) continue;
    const kachel = kachelAn(x, y);
    benoetigt.set(kachel.id, kachel);
  }
  const kacheln = [...benoetigt.values()].sort((a, b) => a.ostKm - b.ostKm || a.nordKm - b.nordKm);
  // Dieselbe Maßformel wie regionsMasse. Rohhöhen bleiben im amtlichen Bezug.
  const breite = (o - w) * 111_320 * Math.cos((s + n) / 2 * Math.PI / 180);
  const tiefe = (n - s) * 111_320;
  return {
    bbox, aufloesung, punkte, kacheln, breite, tiefe,
    stichpunktAbstand: [breite / (aufloesung - 1), tiefe / (aufloesung - 1)] as const,
  };
}

export async function liesDgmKachel(ordner: string, kachel: Kachel): Promise<DgmKachel | undefined> {
  const pfad = join(ordner, `${kachel.id}.tif`);
  let bytes: Buffer;
  try {
    bytes = await readFile(pfad);
  } catch (fehler) {
    if ((fehler as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw fehler;
  }
  return dekodiereDgmKachel(Uint8Array.from(bytes).buffer, kachel);
}

export async function dekodiereDgmKachel(bytes: ArrayBuffer, kachel: Kachel): Promise<DgmKachel> {
  const datei = await fromArrayBuffer(bytes);
  const bild = await datei.getImage();
  const geo = bild.getGeoKeys();
  const bbox = bild.getBoundingBox();
  const minOst = kachel.ostKm * KANTENLAENGE, minNord = kachel.nordKm * KANTENLAENGE;
  const erwartet = [minOst, minNord, minOst + KANTENLAENGE, minNord + KANTENLAENGE];
  const [dx, dy] = bild.getResolution();
  const [ursprungOst, ursprungNord] = bild.getOrigin();
  if (geo?.GTModelTypeGeoKey !== 1 || geo.ProjectedCSTypeGeoKey !== 25832
    || geo.GTRasterTypeGeoKey !== 1 || (geo.VerticalCSTypeGeoKey !== undefined && geo.VerticalCSTypeGeoKey !== 7837)
    || bild.getWidth() !== KANTENLAENGE || bild.getHeight() !== KANTENLAENGE
    || dx !== 1 || dy !== -1 || ursprungOst !== minOst || ursprungNord !== minNord + KANTENLAENGE
    || bbox.length !== 4 || bbox.some((wert, i) => wert !== erwartet[i])
    || bild.getSamplesPerPixel() !== 1 || bild.getSampleFormat(0) !== 3 || bild.getBitsPerSample(0) !== 32) {
    throw new Error('Erwartet wird ein Float32-DGM1 als EPSG:25832-Zellraster mit amtlicher 1-km-Kachelposition.');
  }
  const daten = await bild.readRasters({ interleave: true });
  if (!(daten instanceof Float32Array) || daten.length !== KANTENLAENGE ** 2)
    throw new Error('Das 1-m-Raster ist unvollständig.');
  return { daten, nodata: bild.getGDALNoData() ?? -9999,
    sha256: createHash('sha256').update(new Uint8Array(bytes)).digest('hex') };
}

function rasterhoehe(punkt: Koordinate, kacheln: ReadonlyMap<string, DgmKachel>): number | undefined {
  let hoehe = 0;
  for (const { x, y, gewicht } of nachbarzellen(punkt)) {
    if (gewicht === 0) continue;
    const kachel = kachelAn(x, y);
    const tiff = kacheln.get(kachel.id);
    if (!tiff) return undefined;
    const spalte = x - kachel.ostKm * KANTENLAENGE;
    const zeile = (kachel.nordKm + 1) * KANTENLAENGE - 1 - y;
    const wert = tiff.daten[zeile * KANTENLAENGE + spalte];
    if (!Number.isFinite(wert) || wert === tiff.nodata || wert === -9999) return undefined;
    hoehe += wert * gewicht;
  }
  return hoehe;
}

export async function pruefeTerrain(plan: ReturnType<typeof bauplan>, laden: KachelLaden,
  referenzen: readonly Referenz[] = []) {
  const fehlende: string[] = [], ungueltige: { id: string; grund: string }[] = [];
  const kacheln = new Map<string, DgmKachel>();
  for (const kachel of plan.kacheln) {
    try {
      const tiff = await laden(kachel);
      if (tiff) kacheln.set(kachel.id, tiff);
      else fehlende.push(kachel.id);
    } catch (fehler) {
      ungueltige.push({ id: kachel.id, grund: fehler instanceof Error ? fehler.message : String(fehler) });
    }
  }
  let minimum = Infinity, maximum = -Infinity, luecken = 0;
  const gerundet = plan.punkte.map(punkt => {
    const roh = rasterhoehe(punkt, kacheln);
    if (roh === undefined) { luecken++; return null; }
    const hoehe = Math.round(roh * 10) / 10;
    minimum = Math.min(minimum, hoehe);
    maximum = Math.max(maximum, hoehe);
    return hoehe;
  });
  const raster = {
    bbox: plan.bbox, horizontalesRaster: 'EPSG:4326, Reihenfolge Süd/West/Nord/Ost',
    ersteRasterecke: 'Nordwest', aufloesung: plan.aufloesung,
    spielmeterOstNord: [plan.breite, plan.tiefe],
    stichpunktabstandMeterOstNord: plan.stichpunktAbstand,
    spielmeterJeGrundmeter: 1,
    hoehenquelle: DGM_ANGABEN,
  };
  const sha256 = Object.fromEntries([...kacheln].flatMap(([id, tiff]) => tiff.sha256 ? [[id, tiff.sha256]] : []));
  const bericht = {
    ...raster,
    kacheln: { erwartet: plan.kacheln.map(k => k.id), gelesen: [...kacheln.keys()], fehlende, ungueltige, sha256 },
    stichpunkte: { gesamt: plan.punkte.length, luecken, gueltig: plan.punkte.length - luecken },
    hoehenbereichNHN: luecken === 0 ? [minimum, maximum] : null,
    referenzen: referenzen.map(r => {
      const h = rasterhoehe(utm32(r.lon, r.lat), kacheln);
      return { ...r, geotiffHoehe: h ?? null, differenzMeter: h === undefined ? null : h - r.hoeheNHN };
    }),
  };
  if (luecken || fehlende.length || ungueltige.length) return { bericht, export: null };
  return {
    bericht,
    export: {
      format: 'brachland-dgm1-terrain-v1', ...raster, kachelSha256: sha256,
      hoeheMin: minimum, hoeheMax: maximum,
      hoehen: Array.from({ length: plan.aufloesung }, (_, i) =>
        gerundet.slice(i * plan.aufloesung, (i + 1) * plan.aufloesung)),
    },
  };
}

export interface Referenz {
  id: string;
  hoeheNHN: number;
  lon: number;
  lat: number;
  url: string;
}

const OSM_KNOTEN: Record<string, number> = {
  'uferweg-west': 75181044, 'achbruecke-west': 75181023, 'achbruecke-ost': 75181020,
  'beobachtungsturm-zugang': 4144230148, 'dampfersteg-land': 21699069,
};

function istObjekt(w: unknown): w is Record<string, unknown> {
  return typeof w === 'object' && w !== null && !Array.isArray(w);
}

/** Prüft die lokal archivierten, voneinander unabhängigen Punkt- und OSM-Belege. */
export async function liesBelege(ordner: string) {
  const punkteJson: unknown = JSON.parse(await readFile(join(ordner, 'dgm1-amt-referenzorte.json'), 'utf8'));
  const osm: unknown = JSON.parse(await readFile(join(ordner, 'felden-osm-auszug.json'), 'utf8'));
  if (!istObjekt(osm) || !Array.isArray(osm.bbox) || osm.bbox.length !== 4
    || !FELDEN_BBOX.every((e, i) => e === (osm.bbox as unknown[])[i])
    || !istObjekt(osm.knoten) || !istObjekt(osm.see) || String(osm.see.id) !== '32246'
    || typeof osm.attribution !== 'string' || !osm.attribution.includes('ODbL 1.0')) {
    throw new Error('Der OSM-Beleg passt nicht zum Felden-Ausschnitt, seiner Lizenz und der Chiemsee-Relation.');
  }
  if (!Array.isArray(punkteJson) || punkteJson.length === 0) throw new Error('Es fehlen archivierte BVV-Punktwerte.');
  const [s, w, n, o] = FELDEN_BBOX;
  const ids = new Set<string>();
  const referenzen: Referenz[] = punkteJson.map((eintrag: unknown) => {
    if (!istObjekt(eintrag) || typeof eintrag.id !== 'string' || ids.has(eintrag.id) || typeof eintrag.url !== 'string'
      || !istObjekt(eintrag.antwort) || eintrag.antwort.srid !== 4326
      || !Array.isArray(eintrag.antwort.coords) || eintrag.antwort.coords.length !== 1
      || !Array.isArray(eintrag.antwort.coords[0]) || eintrag.antwort.coords[0].length !== 3) {
      throw new Error('Ungültiger oder wiederholter BVV-Referenzpunkt.');
    }
    const [lon, lat, hoeheNHN] = eintrag.antwort.coords[0] as unknown[];
    if (typeof lon !== 'number' || typeof lat !== 'number' || typeof hoeheNHN !== 'number'
      || !Number.isFinite(hoeheNHN) || !(w <= lon && lon <= o && s <= lat && lat <= n)
      || eintrag.url !== `https://geoservices.bayern.de/bvvapi/od/hoehen/v1/elevation/coord/4326/${lon}/${lat}`) {
      throw new Error(`Quelle oder Koordinaten des Referenzpunkts ${eintrag.id} passen nicht.`);
    }
    ids.add(eintrag.id);
    return { id: eintrag.id, hoeheNHN, lat, lon, url: eintrag.url };
  });
  const knoten = osm.knoten;
  for (const [id, osmId] of Object.entries(OSM_KNOTEN)) {
    const p = referenzen.find(r => r.id === id);
    const o = knoten[String(osmId)];
    if (!p || !Array.isArray(o) || o[0] !== p.lat || o[1] !== p.lon)
      throw new Error(`OSM-Knoten und amtlicher Höhenpunkt stimmen bei ${id} nicht überein.`);
  }
  return {
    referenzen,
    osm: { attribution: osm.attribution, seeRelation: 32246, seeRelationVersion: osm.see.version, knoten: OSM_KNOTEN },
  };
}

export function grenzbezug(a: readonly number[]) {
  // Beide Felden-Eckpunkte liegen östlich der Bestandsgrenze. Bei überlappender
  // Breite (Fernring) ist die nördlichste gemeinsame Breite die kürzere Verbindung.
  const startLat = Math.min(a[2], FELDEN_BBOX[2]);
  const zielLat = Math.max(FELDEN_BBOX[0], startLat);
  const ab = utm32(a[3], startLat), an = utm32(FELDEN_BBOX[1], zielLat);
  return {
    bbox: a, ostBisFeldenWestGrad: +(FELDEN_BBOX[1] - a[3]).toFixed(12),
    nordBisFeldenSuedGrad: +(FELDEN_BBOX[0] - a[2]).toFixed(12),
    grenzpunkteWgs84LatLon: [[startLat, a[3]], [zielLat, FELDEN_BBOX[1]]],
    abstandUtmMeter: Math.hypot(an[0] - ab[0], an[1] - ab[1]),
  };
}

async function haupt() {
  const { values } = parseArgs({
    options: { kacheln: { type: 'string', default: '.cache/dgm1' }, belege: { type: 'string' }, export: { type: 'boolean' } },
  });
  const belege = values.belege ? await liesBelege(values.belege) : undefined;
  const plan = bauplan();
  const pruefung = await pruefeTerrain(plan, kachel => liesDgmKachel(values.kacheln, kachel), belege?.referenzen);
  const bericht = {
    gebiet: 'Bernau-Felden / Irschener Winkel', einsatz: 'technische Uferprobe',
    status: pruefung.export ? 'hoehenraster-verfuegbar' : 'gesperrt',
    ...pruefung.bericht, osm: belege?.osm ?? null,
    grenzbezug: {
      fahlmoos: grenzbezug(fahlmoos.bbox),
      fahlmoosFernring: grenzbezug(fahlmoosFernring.bbox),
    },
  };
  if (!pruefung.export) process.exitCode = 2;
  if (values.export) {
    if (pruefung.export) console.log(JSON.stringify(pruefung.export));
    else console.error(JSON.stringify(bericht, null, 2));
  } else console.log(JSON.stringify(bericht, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  haupt().catch(fehler => {
    console.error(fehler instanceof Error ? fehler.message : String(fehler));
    process.exitCode = 1;
  });
}
