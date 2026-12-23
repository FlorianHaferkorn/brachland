/**
 * BRACHLAND — Weltdaten-Pipeline
 *
 * Holt OSM-Geometrie (Overpass) und Höhendaten (EU-DEM) für einen Kartenausschnitt
 * und baut daraus Terrain-Heightmap, Biom-Raster und Spawn-Zonen.
 *
 * Läuft als Build-Schritt, nicht zur Laufzeit: Ergebnis wird als JSON abgelegt und
 * mit der PWA ausgeliefert, damit das Spiel offline funktioniert.
 *
 * Attribution: OSM-Daten stehen unter ODbL — Namensnennung ist Pflicht.
 */

import type { Hausnutzung } from '../data/schema.js';

export type BBox = [sued: number, west: number, nord: number, ost: number];

export interface OsmWay {
  id: number;
  tags: Record<string, string>;
  geometry: { lat: number; lon: number }[];
  /** Nur bei Flächen aus Relationen (G-143): innere Ringe, also Lichtungen und ausgesparte Moore. */
  loecher?: { lat: number; lon: number }[][];
}

/** Optionaler OSM-Steckbrief. Ältere Weltdaten haben nur die Weggeometrie. */
export interface Wegquelle {
  osmId: number;
  name?: string;
  oberflaeche?: string;
  gemesseneBreite?: number;
  beleuchtung?: 'yes' | 'no';
}

/** Breite zwischen den Belagskanten in Metern. Ältere Karten enthalten nur den Klassenwert. */
export function fahrbahnbreite(weg: Weltdaten['wege'][number]): number {
  const meter = weg.quelle?.gemesseneBreite;
  return meter !== undefined && Number.isFinite(meter) && meter > 0 ? meter : weg.breite;
}

/** Amtliche Dachflächen und Wandabschlüsse in WGS84, Höhe relativ zum LoD2-Gebäudesockel. */
export interface LoD2Koerper {
  t: number; f: number; d: number; w: number | null;
  grundriss: [number, number][];
  dachflaechen: [lat: number, lon: number, hoehe: number][][];
  wandabschluesse: [lat: number, lon: number, hoehe: number][][];
}

export function wegquelle({ id, tags }: OsmWay): Wegquelle {
  const breite = Number(tags.width?.replace(',', '.').replace(/\s*m$/, ''));
  return {
    osmId: id,
    ...(tags.name && { name: tags.name }),
    ...(tags.surface && { oberflaeche: tags.surface }),
    ...(breite > 0 && Number.isFinite(breite) && { gemesseneBreite: breite }),
    ...(tags.lit === 'yes' || tags.lit === 'no' ? { beleuchtung: tags.lit } : {}),
  };
}

/** Biome, auf die OSM-Tags abgebildet werden. Bestimmen Aussehen UND Spawns. */
export const BIOME = [
  'fels', 'wald', 'gebuesch', 'wiese', 'acker', 'wasser',
  'siedlung', 'industrie', 'ruine', 'unbekannt',
  // G-143: hinten angehängt — die Stelle ist der Code in `biomeStr`, alte Weltdateien bleiben lesbar.
  'moor',
] as const;
export type Biom = typeof BIOME[number];

/**
 * Tag → Biom. Reihenfolge zählt: erste Übereinstimmung gewinnt.
 * Erweiterung passiert hier, nicht verstreut im Code.
 */
const TAG_BIOM: [string, string, Biom][] = [
  ['natural',  'cliff',       'fels'],
  ['natural',  'bare_rock',   'fels'],
  ['natural',  'scree',       'fels'],
  ['landuse',  'quarry',      'fels'],
  ['natural',  'wood',        'wald'],
  ['landuse',  'forest',      'wald'],
  ['natural',  'scrub',       'gebuesch'],
  ['natural',  'grassland',   'wiese'],
  ['landuse',  'meadow',      'wiese'],
  ['landuse',  'grass',       'wiese'],
  ['landuse',  'farmland',    'acker'],
  ['landuse',  'orchard',     'acker'],
  ['natural',  'water',       'wasser'],
  // G-143: Feuchtgebiet ist begehbarer Moorboden, kein Weiher. Als `wasser` wurde jede
  // `natural=wetland`-Fläche zum stehenden Gewässer (`wasserfeld.ts`), im Fahlmoos 13 Stück.
  ['natural',  'wetland',     'moor'],
  ['landuse',  'peat_cutting', 'moor'],
  ['landuse',  'residential', 'siedlung'],
  ['landuse',  'farmyard',    'siedlung'],
  ['landuse',  'industrial',  'industrie'],
  ['man_made', 'bunker_silo', 'ruine'],
  ['historic', 'ruins',       'ruine'],
];

export function bestimmeBiom(tags: Record<string, string>): Biom {
  for (const [k, v, b] of TAG_BIOM) if (tags[k] === v) return b;
  if (tags.waterway) return 'wasser';
  if (tags.building) return 'siedlung';
  return 'unbekannt';
}

// ------------------------------------------------------------------ Overpass

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  // Statt overpass.osm.ch: Der Spiegel hält nur die Schweiz und antwortet für Bayern mit
  // leeren `elements` (geprüft 18.10.2026). maps.mail.ru hält den ganzen Planeten.
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const VERSUCHE_JE_HOST = 3;

export function overpassQuery([s, w, n, e]: BBox): string {
  const box = `(${s},${w},${n},${e})`;
  const keys = ['natural', 'landuse', 'waterway', 'building', 'man_made', 'historic', 'highway'];
  // G-143: Flächen als Multipolygon-Relation (die Kollerfilze, grosse Wälder) kamen vorher nicht an.
  const relationen = ['natural', 'landuse'].map(k => `  relation["type"="multipolygon"]["${k}"]${box};`);
  return `[out:json][timeout:180];\n(\n${keys.map(k => `  way["${k}"]${box};`).join('\n')}\n${relationen.join('\n')}\n);\nout geom;`;
}

type Punkt = { lat: number; lon: number };
const gleich = (a: Punkt, b: Punkt) => a.lat === b.lat && a.lon === b.lon;

/** Teilstücke zu geschlossenen Ringen verbinden; offene Reste (Relation ragt aus der Bbox) fallen weg. */
function schliesseRinge(teile: Punkt[][]): Punkt[][] {
  const offen = teile.filter(t => t.length > 1).map(t => [...t]);
  const ringe: Punkt[][] = [];
  while (offen.length) {
    const ring = offen.pop()!;
    let weiter = true;
    while (!gleich(ring[0], ring.at(-1)!) && weiter) {
      weiter = false;
      for (let k = 0; k < offen.length; k++) {
        const t = offen[k], ende = ring.at(-1)!;
        if (gleich(t[0], ende)) ring.push(...t.slice(1));
        else if (gleich(t.at(-1)!, ende)) ring.push(...t.reverse().slice(1));
        else continue;
        offen.splice(k, 1); weiter = true; break;
      }
    }
    if (ring.length > 3 && gleich(ring[0], ring.at(-1)!)) ringe.push(ring);
  }
  return ringe;
}

/**
 * Flächen einer Multipolygon-Relation aus ihren Mitglieds-Ways (G-143): äussere Ringe mit ihren
 * Löchern. Ein Ring ist in OSM oft auf mehrere Ways verteilt, die Ende an Anfang (oder verkehrt
 * herum) anschliessen. Die Löcher zählen: Der Wald um die Kollerfilze (Relation 3560086, 1.910 ha)
 * spart die Moore als innere Ringe aus — ohne sie wurde das halbe Fahlmoos Wald.
 */
export function relationsFlaechen(mitglieder: { role?: string; geometry?: Punkt[] }[]): { aussen: Punkt[]; loecher: Punkt[][] }[] {
  const teile = (rolle: 'outer' | 'inner') => mitglieder
    .filter(m => ((m.role || 'outer') === 'inner') === (rolle === 'inner') && m.geometry)
    .map(m => m.geometry!);
  const flaechen = schliesseRinge(teile('outer')).map(aussen => ({ aussen, loecher: [] as Punkt[][] }));
  for (const loch of schliesseRinge(teile('inner'))) {
    const f = flaechen.find(f => imPolygon([loch[0].lat, loch[0].lon], f.aussen.map(q => [q.lat, q.lon])));
    f?.loecher.push(loch);
  }
  return flaechen;
}

/** Fläche eines Rings in Grad² — nur zum Sortieren, kleinere Relation zuerst. */
const ringFlaeche = (r: Punkt[]) => {
  let a = 0;
  for (let i = 0; i < r.length - 1; i++) a += r[i].lon * r[i + 1].lat - r[i + 1].lon * r[i].lat;
  return Math.abs(a / 2);
};

export async function holeOsm(bbox: BBox, protokoll = console.log): Promise<OsmWay[]> {
  const body = () => new URLSearchParams({ data: overpassQuery(bbox) });
  let letzterFehler: unknown;
  // Overpass-Spiegel sind regelmäßig überlastet (503/504) — Wiederholung ist der Normalfall,
  // nicht die Ausnahme. Leise Fehlschläge wären hier fatal: eine leere Welt sieht wie Erfolg aus.
  for (const host of OVERPASS) {
    for (let versuch = 1; versuch <= VERSUCHE_JE_HOST; versuch++) {
      try {
        const r = await fetch(host, {
          method: 'POST', body: body(),
          headers: { 'User-Agent': 'brachland/0.1 (game world pipeline)' },
        });
        if (!r.ok) {
          letzterFehler = new Error(`${host}: HTTP ${r.status}`);
          protokoll(`  ${host} → HTTP ${r.status}, Versuch ${versuch}/${VERSUCHE_JE_HOST}`);
          await new Promise(res => setTimeout(res, 3000 * versuch));
          continue;
        }
        const j = await r.json() as { elements?: any[] };
        const ways: OsmWay[] = (j.elements ?? [])
          .filter(el => el.type === 'way' && el.geometry)
          .map(el => ({ id: el.id, tags: el.tags ?? {}, geometry: el.geometry }));
        if (!ways.length) throw new Error('Antwort ohne Ways — vermutlich abgeschnitten');
        // Relationen als geschlossene Ways hinten an, die kleinste zuerst: Im Biomraster gewinnt die
        // erste Fläche, also die als Way kartierte Wiese vor dem Wald, das Moor vor dem Forst drumherum.
        // `type=multipolygon` fällt weg, negative id = Relation.
        const aus: OsmWay[] = [];
        for (const el of j.elements ?? []) {
          if (el.type !== 'relation' || !el.members) continue;
          const { type: _t, ...tags } = el.tags ?? {};
          for (const f of relationsFlaechen(el.members))
            aus.push({ id: -el.id, tags, geometry: f.aussen, ...(f.loecher.length ? { loecher: f.loecher } : {}) });
        }
        aus.sort((a, b) => ringFlaeche(a.geometry) - ringFlaeche(b.geometry));
        protokoll(`  ${ways.length} Ways, ${aus.length} Flächen aus Relationen`);
        return [...ways, ...aus];
      } catch (err) {
        letzterFehler = err;
        protokoll(`  ${host} → ${err}, Versuch ${versuch}/${VERSUCHE_JE_HOST}`);
        await new Promise(res => setTimeout(res, 3000 * versuch));
      }
    }
  }
  throw new Error(`Overpass nicht erreichbar: ${letzterFehler}`);
}

// ------------------------------------------------------------ Höhenmodell

/** EU-DEM 25 m über OpenTopoData. 100 Punkte je Anfrage, ~1 s Pause dazwischen. */
export async function holeHoehen(bbox: BBox, aufloesung = 48): Promise<number[][]> {
  const [s, w, n, e] = bbox;
  const punkte: [number, number][] = [];
  for (let i = 0; i < aufloesung; i++) {
    for (let j = 0; j < aufloesung; j++) {
      punkte.push([
        n - (n - s) * (i / (aufloesung - 1)),
        w + (e - w) * (j / (aufloesung - 1)),
      ]);
    }
  }
  const werte: number[] = [];
  for (let i = 0; i < punkte.length; i += 100) {
    const teil = punkte.slice(i, i + 100);
    const url = 'https://api.opentopodata.org/v1/eudem25m?locations='
      + teil.map(([a, b]) => `${a},${b}`).join('|');
    const r = await fetch(url);
    if (!r.ok) throw new Error(`OpenTopoData: HTTP ${r.status}`);
    const j = await r.json() as { results: { elevation: number | null }[] };
    werte.push(...j.results.map(x => x.elevation ?? NaN));
    if (i + 100 < punkte.length) await new Promise(res => setTimeout(res, 1100));
  }
  const raster: number[][] = [];
  for (let i = 0; i < aufloesung; i++)
    raster.push(werte.slice(i * aufloesung, (i + 1) * aufloesung));
  return raster;
}

// ------------------------------------------------------------ Aufbereitung

export interface Weltdaten {
  bbox: BBox;
  aufloesung: number;
  hoehen: number[][];
  hoeheMin: number;
  hoeheMax: number;
  /** Biom je Rasterzelle — bestimmt Textur und Spawn. */
  biome: Biom[][];
  /** Flächen und Linien für die Geometrie-Erzeugung. */
  flaechen: { biom: Biom; punkte: [number, number][]; loecher?: [number, number][][] }[];
  linien: { art: string; punkte: [number, number][]; breite: number }[];
  gebaeude: {
    punkte: [number, number][]; ebenen: number; art: string;
    hausnutzung?: Hausnutzung;
    /** D290: echte Silhouette aus LoD2 (Traufe t, First f über Grund in m, Dachform d nach AdV, Firstrichtung w in Grad). */
    lod2?: {
      t: number; f: number; d: number; w: number | null; c?: string | null;
      /** Aus den Firstendpunkten in Spielachsen projizierte Richtung in Grad. */
      p?: number;
      koerper?: LoD2Koerper[];
      /** Abschnitte in Metern ab Minimum der auf p projizierten OSM-Hülle. Höhen ab LoD2-Grund. */
      teile?: readonly (readonly [
        art: number, u0: number, u1: number, v0: number, v1: number, firstV: number, traufe: number, first: number,
      ])[];
    } | null;
    /** D291: Fassaden-Steckbrief (content/fassaden), falls für dieses Gebäude vorhanden. */
    fassade?: {
      fensterachsen: { traufe: number; giebel: number }; laube: 'keine' | 'traufseite' | 'giebel' | 'umlaufend';
      hochlaube: boolean; putz: string; holz: string; laeden: string | null; malerei: string | null; stufe?: number;
    } | null;
  }[];
  /** Wege und Straßen — strukturieren die Landschaft stark. */
  wege: { art: string; punkte: [number, number][]; breite: number; quelle?: Wegquelle }[];
  /** Feste Positionen für Verwachsene und Uniques. */
  marker: { tag: string; position: [number, number] }[];
  attribution: string;
}

const RINGGESCHLOSSEN = (g: { lat: number; lon: number }[]) =>
  g.length > 3 && g[0].lat === g.at(-1)!.lat && g[0].lon === g.at(-1)!.lon;

export function baueWelt(bbox: BBox, ways: OsmWay[], hoehen: number[][]): Weltdaten {
  const [s, w, n, e] = bbox;
  const aufloesung = hoehen.length;
  const flach = hoehen.flat().filter(x => !Number.isNaN(x));

  const flaechen: Weltdaten['flaechen'] = [];
  const linien: Weltdaten['linien'] = [];
  const gebaeude: Weltdaten['gebaeude'] = [];
  const wege: Weltdaten['wege'] = [];
  const marker: Weltdaten['marker'] = [];

  /** OSM kennt building:levels; sonst nach Nutzung schätzen. */
  const ebenenAus = (t: Record<string, string>): number => {
    const l = parseInt(t['building:levels'] ?? '', 10);
    if (Number.isFinite(l) && l > 0 && l < 30) return l;
    if (t.building === 'garage' || t.building === 'garages' || t.building === 'roof') return 1;
    if (t.building === 'apartments' || t.building === 'commercial') return 3;
    if (t.building === 'industrial' || t.building === 'warehouse') return 2;
    return 2;
  };

  const WEG_BREITE: Record<string, number> = {
    motorway: 14, trunk: 12, primary: 10, secondary: 8, tertiary: 7,
    unclassified: 5, residential: 5, service: 4, track: 3.5,
    path: 1.6, footway: 1.6, cycleway: 2,
  };

  for (const way of ways) {
    const punkte = way.geometry.map(p => [p.lat, p.lon] as [number, number]);
    if (way.tags.building) {
      gebaeude.push({ punkte, ebenen: ebenenAus(way.tags), art: way.tags.building });
      continue;
    }
    if (way.tags.highway) {
      const b = WEG_BREITE[way.tags.highway];
      if (b) wege.push({ art: way.tags.highway, punkte, breite: b, quelle: wegquelle(way) });
      continue;
    }
    if (way.tags.waterway) {
      /**
       * Breite eines Gewässers.
       *
       * **Zuerst aus OSM, dann geschätzt.** Bis hierher war die Breite rein aus
       * der Art abgeleitet — jeder `stream` war exakt 4,0 m, weil es so im Code
       * stand. Das ist kein Maßstab, das ist eine Konstante mit Ortsangabe: Ein
       * Gebirgsbach im Œntal misst zwischen einem und zehn Metern, und OSM weiß
       * das bei manchen Läufen (`width`, seltener `est_width`).
       *
       * Die Schätzung bleibt als Rückfall, weil die meisten Läufe kein `width`
       * tragen. Sie ist dann als Schätzung erkennbar und nicht als Messung.
       */
      const roh = way.tags.width ?? way.tags.est_width ?? '';
      const gemessen = parseFloat(roh.replace(',', '.'));
      const geschaetzt = way.tags.waterway === 'river' ? 12
        : way.tags.waterway === 'stream' ? 4 : 2;
      const breite = Number.isFinite(gemessen) && gemessen > 0.2 && gemessen < 200
        ? gemessen : geschaetzt;
      linien.push({ art: way.tags.waterway, punkte, breite });
      continue;
    }
    if (way.tags.man_made === 'bunker_silo' || way.tags.historic === 'ruins'
        || way.tags.landuse === 'quarry' || way.tags.natural === 'cliff') {
      const mitte = punkte.reduce((a, p) => [a[0] + p[0] / punkte.length, a[1] + p[1] / punkte.length], [0, 0]);
      const tag = Object.entries(way.tags).find(([k]) =>
        ['man_made', 'historic', 'landuse', 'natural'].includes(k));
      if (tag) marker.push({ tag: `${tag[0]}=${tag[1]}`, position: mitte as [number, number] });
    }
    if (RINGGESCHLOSSEN(way.geometry)) flaechen.push({
      biom: bestimmeBiom(way.tags), punkte,
      ...(way.loecher?.length ? { loecher: way.loecher.map(l => l.map(p => [p.lat, p.lon] as [number, number])) } : {}),
    });
  }

  // Linienhafte Biom-Geber: cliff, tree_row etc. sind in OSM Linien, keine Flächen.
  // Ohne diesen Schritt fällt z. B. jeder Fels-Spawn aus.
  const linienBiome: { biom: Biom; punkte: [number, number][] }[] = [];
  for (const way of ways) {
    if (RINGGESCHLOSSEN(way.geometry)) continue;
    const b = bestimmeBiom(way.tags);
    if (b === 'fels' || b === 'wald')
      linienBiome.push({ biom: b, punkte: way.geometry.map(p => [p.lat, p.lon] as [number, number]) });
  }

  // Biom-Raster: für jede Zelle das Biom der ersten Fläche, die sie enthält
  const METER_JE_GRAD = 111_320;
  const mittelLat = (s + n) / 2;
  const zellbreiteMeter =
    ((e - w) * METER_JE_GRAD * Math.cos(mittelLat * Math.PI / 180)) / (aufloesung - 1);

  /**
   * Bäche und Gräben ins Raster stempeln.
   *
   * Vorher standen im Œntal ganze **zwei** Wasserzellen — die beiden einzigen
   * OSM-Wasserflächen. Bäche sind in OSM Linien, keine Flächen, und fielen deshalb
   * durch. Ergebnis: Kiemenbiber (1 Vorkommen) und Moderotter (0) gab es faktisch
   * nicht, obwohl 190 Gewässerläufe in den Daten liegen. Das war kein Inhaltsfehler,
   * sondern ein Rasterungsfehler.
   *
   * Gestempelt wird entlang jedes Laufs in Schritten von einer halben Zellbreite,
   * sonst reißt die Kette bei weit auseinanderliegenden OSM-Stützpunkten.
   */
  const wasserZellen = new Set<number>();
  for (const l of linien) {
    for (let k = 0; k < l.punkte.length - 1; k++) {
      const [alat, alon] = l.punkte[k];
      const [blat, blon] = l.punkte[k + 1];
      const schritte = Math.max(1, Math.ceil(
        Math.max(Math.abs(blat - alat) / ((n - s) / (aufloesung - 1)),
                 Math.abs(blon - alon) / ((e - w) / (aufloesung - 1))) * 2));
      for (let t = 0; t <= schritte; t++) {
        const lat = alat + (blat - alat) * (t / schritte);
        const lon = alon + (blon - alon) * (t / schritte);
        const i = Math.round((n - lat) / (n - s) * (aufloesung - 1));
        const j = Math.round((lon - w) / (e - w) * (aufloesung - 1));
        if (i < 0 || j < 0 || i >= aufloesung || j >= aufloesung) continue;
        wasserZellen.add(i * aufloesung + j);
      }
    }
  }

  const biome: Biom[][] = [];
  for (let i = 0; i < aufloesung; i++) {
    const zeile: Biom[] = [];
    const lat = n - (n - s) * (i / (aufloesung - 1));
    for (let j = 0; j < aufloesung; j++) {
      const lon = w + (e - w) * (j / (aufloesung - 1));
      // Wasser gewinnt: Ein Bach im Wald ist ein Bach, kein Wald.
      if (wasserZellen.has(i * aufloesung + j)) { zeile.push('wasser'); continue; }
      const treffer = flaechen.find(f => f.biom !== 'unbekannt' && imPolygon([lat, lon], f.punkte)
        && !f.loecher?.some(l => imPolygon([lat, lon], l)));
      if (treffer) { zeile.push(treffer.biom); continue; }
      // Linie in der Nähe? (Zellbreite als Radius)
      const zelleGrad = Math.max((n - s), (e - w)) / (aufloesung - 1);
      const nahLinie = linienBiome.find(l =>
        l.punkte.some(([plat, plon]) =>
          Math.abs(plat - lat) < zelleGrad && Math.abs(plon - lon) < zelleGrad));
      if (nahLinie) { zeile.push(nahLinie.biom); continue; }
      // Rückfall aus Gelände: OSM deckt längst nicht alles ab, sonst bleibt die Welt leer.
      zeile.push(biomAusGelaende(hoehen, i, j, aufloesung, zellbreiteMeter));
    }
    biome.push(zeile);
  }

  /**
   * Wo Häuser stehen, ist Siedlung — auch ohne `landuse`-Polygon.
   *
   * Gemessen standen **1.608 von 2.033 Gebäuden im Biom `wiese`** und nur 313 in
   * `siedlung`: Bayerische Dörfer tragen in OSM oft kein `landuse=residential`,
   * also fiel die Zelle auf die umgebende Wiese zurück. Die Folgen waren keine
   * Kosmetik — im Dorf wuchsen Wiesendichten (40 Grasbüschel und 22 Blumen je
   * Hektar gegen 12 und 6), und `landuse=farmyard`-Kreaturen fanden 48 ha statt
   * der bewohnten Fläche.
   *
   * Die Regel ist bewusst **zwei** Gebäude in 20 m und nicht eines: Eine einzelne
   * Almhütte auf der Bergwiese ist keine Siedlung, und genau die soll Wiese
   * bleiben. Gemessen deckt das 92 % der Gebäude ab; die restlichen 163 stehen
   * wirklich allein.
   *
   * Wasser und Industrie gewinnen weiter: Ein Bach zwischen zwei Häusern bleibt
   * ein Bach, eine Halle im Gewerbegebiet bleibt Industrie.
   */
  const SIEDLUNG_RADIUS = 20;
  const SIEDLUNG_AB = 2;
  const hausKasten = gebaeude.map(g => {
    const lats = g.punkte.map(q => q[0]), lons = g.punkte.map(q => q[1]);
    return { minLat: Math.min(...lats), maxLat: Math.max(...lats),
             minLon: Math.min(...lons), maxLon: Math.max(...lons) };
  });
  if (hausKasten.length) {
    const mLat = METER_JE_GRAD;
    const mLon = METER_JE_GRAD * Math.cos(mittelLat * Math.PI / 180);
    // Raster über die Grundrisse, damit aus Zellen × Gebäuden ein Durchlauf wird.
    const gradRadius = SIEDLUNG_RADIUS / mLat;
    const eimer = new Map<string, number[]>();
    const zelleGrad = Math.max(gradRadius * 2, (n - s) / (aufloesung - 1));
    hausKasten.forEach((h, k) => {
      for (let a = Math.floor((h.minLat - gradRadius) / zelleGrad); a <= Math.floor((h.maxLat + gradRadius) / zelleGrad); a++)
        for (let b = Math.floor((h.minLon - gradRadius) / zelleGrad); b <= Math.floor((h.maxLon + gradRadius) / zelleGrad); b++) {
          const key = `${a}:${b}`;
          const l = eimer.get(key); if (l) l.push(k); else eimer.set(key, [k]);
        }
    });
    for (let i = 0; i < aufloesung; i++) {
      const lat = n - (n - s) * (i / (aufloesung - 1));
      for (let j = 0; j < aufloesung; j++) {
        const alt = biome[i][j];
        if (alt === 'wasser' || alt === 'industrie' || alt === 'siedlung') continue;
        const lon = w + (e - w) * (j / (aufloesung - 1));
        const kandidaten = eimer.get(`${Math.floor(lat / zelleGrad)}:${Math.floor(lon / zelleGrad)}`);
        if (!kandidaten) continue;
        let nah = 0;
        for (const k of kandidaten) {
          const h = hausKasten[k];
          const dLat = Math.max(h.minLat - lat, 0, lat - h.maxLat) * mLat;
          const dLon = Math.max(h.minLon - lon, 0, lon - h.maxLon) * mLon;
          if (Math.hypot(dLat, dLon) <= SIEDLUNG_RADIUS && ++nah >= SIEDLUNG_AB) break;
        }
        if (nah >= SIEDLUNG_AB) biome[i][j] = 'siedlung';
      }
    }
  }

  return {
    bbox, aufloesung, hoehen,
    hoeheMin: kleinster(flach), hoeheMax: groesster(flach),
    biome, flaechen, linien, gebaeude, wege, marker,
    attribution: '© OpenStreetMap-Mitwirkende (ODbL) · Höhendaten: Bayerische '
      + 'Vermessungsverwaltung – www.geodaten.bayern.de (DGM1, CC BY 4.0, bearbeitet)',
  };
}

/**
 * Kleinster und größter Wert einer langen Liste — als Schleife, nicht als Spread.
 *
 * Hier stand `Math.min(...flach)`. Das hielt bei Raster 256 (65.536 Werte) gerade
 * noch und ist bei **384 mit `RangeError: Maximum call stack size exceeded`
 * gestorben**: Ein Spread legt jedes Element als eigenes Argument auf den Stack,
 * und dessen Größe ist die Grenze, nicht der Speicher.
 *
 * Der Fehler saß seit dem ersten Weltbau da und war nur deshalb unsichtbar, weil
 * niemand die Auflösung erhöht hat. Wer es tat, bekam keinen Hinweis auf die
 * Ursache, sondern einen Stapelüberlauf in einer Zeile, die nach Statistik aussieht.
 */
function kleinster(werte: readonly number[]): number {
  let m = Infinity;
  for (const w of werte) if (w < m) m = w;
  return m;
}

function groesster(werte: readonly number[]): number {
  let m = -Infinity;
  for (const w of werte) if (w > m) m = w;
  return m;
}

/**
 * Rückfall, wenn OSM für eine Zelle nichts hergibt: Biom aus Höhe und Hangneigung.
 * Ohne das bleiben in ländlichen Ausschnitten über 80 % der Karte ohne Biom.
 */
export function biomAusGelaende(
  h: number[][], i: number, j: number, n: number, zellbreiteMeter: number,
): Biom {
  const at = (a: number, b: number) => h[Math.max(0, Math.min(n - 1, a))][Math.max(0, Math.min(n - 1, b))];
  const hoehe = at(i, j);
  if (Number.isNaN(hoehe)) return 'unbekannt';

  // Neigung in GRAD statt Metern je Zelle — sonst hängt das Ergebnis an der Auflösung.
  // (Bei 32er Raster wären es 125 m/Zelle, bei 96er nur 42 m — dieselbe Schwelle
  //  in Metern hätte völlig verschiedene Bedeutung.)
  const dz = Math.max(
    Math.abs(at(i + 1, j) - at(i - 1, j)),
    Math.abs(at(i, j + 1) - at(i, j - 1)),
  ) / 2;
  const grad = Math.atan(dz / zellbreiteMeter) * 180 / Math.PI;

  if (hoehe > 1000 && grad > 22) return 'fels';
  if (hoehe > 1000) return 'gebuesch';
  if (grad > 32) return 'fels';
  if (hoehe > 650 || grad > 16) return 'wald';
  return 'wiese';
}

/** Punkt-in-Polygon, Ray-Casting. */
export function imPolygon([y, x]: [number, number], poly: [number, number][]): boolean {
  let drin = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}

// ------------------------------------------------------------- Auslieferung

/**
 * Kompaktform für die Auslieferung.
 *
 * Höhen und Biome sind bei 256×256 zusammen **877 KB JSON** — bei einem
 * Offline-Budget von wenigen Megabyte der größte Einzelposten, und beides speichert
 * Zahlen als Text. Gepackt sind es 240 KB, ohne einen Meter Genauigkeit zu verlieren:
 *
 * - **Höhen** als Int16 in Dezimetern, base64. Der Wertebereich −3.276 bis 3.276 m
 *   deckt jede Region ab, die dieses Spiel je haben wird; 10 cm liegen unter der
 *   Sichtbarkeitsschwelle. 378 KB → 175 KB.
 * - **Biome** als eine Zeichenkette, ein Zeichen je Zelle (Basis 36, G-143). 499 KB → 65 KB.
 *
 * Das Spiel arbeitet unverändert mit `Weltdaten`; `entpackeWelt` stellt sie her.
 */
export interface GepackteWelt extends Omit<Weltdaten, 'hoehen' | 'biome'> {
  hoehenB64: string;
  biomeStr: string;
}

const LUECKE = -32768;

export function packeWelt(welt: Weltdaten): GepackteWelt {
  const n = welt.aufloesung;
  const dm = new Int16Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const h = welt.hoehen[i][j];
      dm[i * n + j] = Number.isNaN(h) ? LUECKE : Math.round(h * 10);
    }
  const bytes = new Uint8Array(dm.buffer);
  let roh = '';
  for (let i = 0; i < bytes.length; i++) roh += String.fromCharCode(bytes[i]);

  let biomeStr = '';
  for (let i = 0; i < n; i++)
    // Ein Zeichen je Zelle, Basis 36: 0–9 wie bisher, ab dem elften Biom (`moor`) Buchstaben.
    for (let j = 0; j < n; j++) biomeStr += BIOME.indexOf(welt.biome[i][j]).toString(36);

  const { hoehen: _h, biome: _b, ...rest } = welt;
  return { ...rest, hoehenB64: btoa(roh), biomeStr };
}

export function entpackeWelt(g: GepackteWelt | Weltdaten): Weltdaten {
  if ('hoehen' in g) return g;                       // ungepackt (alte Datei)
  const n = g.aufloesung;
  const roh = atob(g.hoehenB64);
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  const dm = new Int16Array(bytes.buffer);

  const hoehen: number[][] = [];
  const biome: Biom[][] = [];
  for (let i = 0; i < n; i++) {
    const zh: number[] = [], zb: Biom[] = [];
    for (let j = 0; j < n; j++) {
      const v = dm[i * n + j];
      zh.push(v === LUECKE ? NaN : v / 10);
      zb.push(BIOME[parseInt(g.biomeStr[i * n + j], 36)] ?? 'unbekannt');
    }
    hoehen.push(zh); biome.push(zb);
  }
  const { hoehenB64: _a, biomeStr: _b2, ...rest } = g;
  return { ...rest, hoehen, biome };
}

// ------------------------------------------------------------------ Spawns

export interface SpawnZone {
  kreatur: string;
  zellen: [number, number][];
  haeufigkeit: string;
  /** Für 'fest': genaue Position statt Zellenmenge. */
  position?: [number, number];
}

/**
 * Ordnet Kreaturen ihren Zellen zu — der Kern der Idee: Spawns werden nicht
 * platziert, sie folgen aus den Kartendaten.
 */
export function baueSpawns(
  welt: Weltdaten,
  kreaturen: { id: string; spawn: { osmTag?: string; minHoehe?: number; maxHoehe?: number; haeufigkeit: string; position?: [number, number] } }[],
): SpawnZone[] {
  const zonen: SpawnZone[] = [];
  for (const k of kreaturen) {
    // Feste Kreaturen (Verwachsene, Uniques) stehen an einem Ort, nicht in einer Zone.
    if (k.spawn.haeufigkeit === 'fest') {
      zonen.push({ kreatur: k.id, zellen: [], haeufigkeit: 'fest',
                   position: (k.spawn as any).position });
      continue;
    }
    if (!k.spawn.osmTag) continue;
    const [key, val] = k.spawn.osmTag.split('=');
    // Ueber bestimmeBiom, nicht ueber TAG_BIOM direkt: Tags wie `waterway=stream`
    // stehen nicht in der Tabelle, fallen aber auf 'wasser' zurueck. Die Direktsuche
    // lieferte dafuer `undefined` — und damit eine Zone ueber die ganze Karte.
    const zielBiom = bestimmeBiom({ [key]: val });
    const zellen: [number, number][] = [];
    for (let i = 0; i < welt.aufloesung; i++) {
      for (let j = 0; j < welt.aufloesung; j++) {
        const h = welt.hoehen[i][j];
        if (k.spawn.minHoehe != null && !(h >= k.spawn.minHoehe)) continue;
        if (k.spawn.maxHoehe != null && !(h <= k.spawn.maxHoehe)) continue;
        if (zielBiom && welt.biome[i][j] !== zielBiom) continue;
        zellen.push([i, j]);
      }
    }
    zonen.push({ kreatur: k.id, zellen, haeufigkeit: k.spawn.haeufigkeit });
  }
  return zonen;
}
