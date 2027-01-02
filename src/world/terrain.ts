import { hebungAmHaussitz, trockenerHausrand, ueberdeckung } from './haussitz.js';
import { baueKollision } from '../spieler/kollision.js';
import { baueWasserfeld } from './wasserfeld.js';
import { ablaufquelle, kalkfelder, eckriss, type Putzstelle } from './dorfkalk.js';
import dorf from '../../content/dorfheute.json';
import wild from '../../content/wildwuchs.json';
import { meldeWildwand } from './efeukarten.js';
import { WILDWUCHS_AN } from './wildwuchs.js';
import type { Efeuwand } from './wildefeu.js';
import { DACHFEIN_AN, aufgegebenerBlock, balkonfugen, bauzeit, dorfstufe, dorfmessAus, DORFHEUTE_AN, DORF_SCHATTEN, DORFEFEU_AN } from './dorfheute.js';
import { blockgruen, dorfRanke, dorfGehoelz, giebelefeu } from './dorfwuchs.js';
import { halbrinne, dachaufbau, dachwetter, zeichneDeckung, type Deckfeld } from './dorfdeckung.js';
import { blockdach, blockwand, blocklaibung, haustuer, bankkontakt, werklicht, sturzriss, fluegelfenster, fensterbruch, innenraum, sektionaltor, betonbalkon } from './dorfwand.js';
import { amtlichesZubehoer, dachzubehoer, regenfass, werkstatthof, nutzbeet } from './dorfzubehoer.js';
import type { Blockhaut, Dorfaufnahme, Dorfteil, Giebelwuchs } from './dorfteil.js';
import { HAUSFUSS_AN, HAUSZUGANG_AN } from './echt.js';
import { HAUSFUSS, planeHausfuss } from './hausfuss.js';
import { baueSockelkante, baueStufe, baueVordach, sicherePodest, vordachfolge } from './eingangsbau.js';
import { baueFreitreppe, baueSteinzugang, vorfeld } from './freitreppe.js';
import type { Hausplanum } from './hausplanum.js';
import { bessererTuereingang, freieTuerwand } from './haustuerstandort.js';
/**
 * BRACHLAND — Terrain aus Weltdaten
 *
 * Baut aus Heightmap + Biom-Raster eine three.js-Geometrie. Bewusst ohne Texturen:
 * Vertex-Farben plus Flat-Shading tragen den Low-Poly-Stil, sparen Ladezeit und
 * kommen ohne zusätzliche Dateien im Offline-Cache aus.
 *
 * Weltkoordinaten: X = Ost, Y = Höhe, Z = Süd. Ursprung in der Mitte des Ausschnitts.
 */
import * as THREE from 'three';
import type { Weltdaten, Biom, LoD2Koerper } from './osm.js';
import { imPolygon } from './osm.js';
import { PALETTE } from './palette.js';
import { efeuEcke, baueSchaulaube, laubentiefe, fluegeltiefe, ladenanstrich, meldeFenster, naechsteStrasse, vergraut, ziegelfarbe, type Ladenfluegel } from './hausausbau.js';
import { REIHENDACH_AN, DACHFARBE_AN, HAUS_ECHT, HAUS_HEIL, HAUSEFEU_AN, HAUSAUSBAU_AN, HAUSPLANUM_AN, KIRCHEN_AN, WINKELDACH_AN, WINKELDETAIL_AN, WELTLOOK_AN, WELTVERFALL_AN, KOLLAPS_AN, BAUWELT_AN, LOD2_AN, FENSTERTIEFE_AN, HAUSFRONT_AN, HOF_LAUBEN_AN, HOF_BODEN_AN, HOF_VERFALL_AN, HOF_RANKE_AN, HOF_RUINE_AN, HOF_EINSTURZ_AN, HOF_ZIEL_AN, HOF_DACHBRUCH_AN, HOF_ZIELTREUE_AN, HOF_VERFALLVERLAUF_AN, HOF_ORTSALTERUNG_AN, HOF_SILHOUETTE_AN, WESTVERFALL_AN, WESTDETAIL_AN, WESTDACH_AN, WESTFASSADE_AN, WESTANSCHLUSS_AN, MILBINGERMASSE_AN, MILBINGERDETAIL_AN, MILBINGERBODEN_AN } from './echt.js';
import { baueBetontor, baueBlockwand, type HausReferenz, type HausQuad } from './hausbauteil.js';
import { baueTraufspur, type Traufmaske } from './traufspur.js';
import { dachteile, baueHausfluegel, wandprofil, DACH_REICHWEITE, ueberhang, wandrichtung, zerlegeGrundriss, anNachbarwand, nebenhaeuser, traufhoehe, STOSS } from './winkeldach.js';
import type { Winkeldach } from './winkeldach.js';
import { baueWinkeldetails } from './winkeldetail.js';
import { AUFNAHME, meldeDach, type Oeffnung, type Zugang } from './hausaufnahme.js';
import { baueKirche, kirchendaten, plausiblesDach } from './kirche.js';
import { baueSchieberhaus, schieberhausKoerper, SCHIEBERHAUS_BETON, BRUCHBETON } from './schieberhaus.js';
import { baueHochrunst, istHochrunst, hochrunstTraufe, HOCHRUNST_MATERIAL } from './hochrunst.js';
import { baueTorfhuette, torfhuettenKoerper, TORFHUETTE_MATERIAL } from './torfhuette.js';
import { baueHausabfluss } from './hausabfluss.js';
import { baueProfilfirst, baueProfilgiebel } from './hausprofil.js';
import { baueLoD2Dach, waehleLoD2Dachbruch } from './lod2dach.js';
import { istMilbingerRegion, milbingerAbflusshaus, milbingerNebenbauTraufspur, milbingerProfilhaeuser, milbingerHausverfall, milbingerQuerabstand, milbingerStrassennormale } from './milbingersubstanz.js';
import { MILBINGERSUBSTANZ_AN } from './echt.js';
import { baueFeldsteinsockel, baueHofsockel } from './hofsockel.js';
import { baueHoftrittplatten } from './hoftrittplatten.js';
import { baueHausbewuchs, baueRankenkurve } from './hausbewuchs.js';
import type { BlattKoordinaten, Rankenpunkt } from './hausbewuchs.js';
import { baueDachschindeln, baueSchalungsriss, baueTruemmerkeil, bruchKantenabtrag } from './hoftruemmer.js';
import { baueRuinenschutt } from './ruinenschutt.js';
import { baueBruchholz } from './bruchholz.js';
import { baueLaubenkasten } from './laubenkasten.js';
import { baueFassadenbank, baueFassadenFallrohr, fassadenKasten, vereinfacheHauswand } from './hausbauteil.js';
import { gesperrt } from './bauwerke.js';
import { altereNachNutzung, bestimmeBaualterung, packeBaualterung } from './baualterung.js';

/** Meter je Breitengrad; für Längengrad mit cos(lat) skaliert. */
const METER_JE_GRAD = 111_320;

/** Maximale Länge eines Wege-Teilstücks in Metern, bevor neu aufs Gelände gelegt wird. */
export const WEG_TEILUNG = 4;

export const MASSSTAB = {
  /**
   * 1 Spieleinheit = 1 realer Meter.
   *
   * Die frühere Stauchung 1:4 war ein Fehler: Sie macht den Spieler 0,45 Einheiten
   * hoch und zwingt entweder zu winzigen Zahlen (schlecht für Kollision und Physik)
   * oder zu einer Bewegungsgeschwindigkeit, die gegenüber Bäumen und Häusern
   * viermal zu schnell wirkt. Größenverhältnisse waren der Grund für 3D — die
   * gibt man dafür nicht auf.
   *
   * Der Preis: 4 km Region sind zu Fuß ~13 Minuten im Laufen. Das wird nicht über
   * Stauchung gelöst, sondern über Traversal (Reitkreatur, Pfade, Schnellreise zu
   * geheilten Orten) — also über Spielinhalt statt über verzerrte Maßstäbe.
   */
  stauchung: 1,
  /** Höhenüberhöhung. Über ~1,5 wirkt es falsch, wenn man die Gegend kennt. */
  ueberhoehung: 1.15,
} as const;

/** Reale Maße als eine Quelle — verhindert, dass Größen auseinanderlaufen. */
export const GROESSE = {
  spieler: 1.8,
  kameraHoehe: 3.4,      // über dem Spielerfuß
  kameraAbstand: 6.0,    // hinter dem Spieler
  kameraBlickHoehe: 1.5, // Blickpunkt etwa auf Brusthöhe
} as const;

/** Biomfarben — die Werte stehen in `palette.ts`, mit ihren Gründen. */
export const BIOM_FARBE: Record<Biom, THREE.ColorRepresentation> = PALETTE.biom;

export interface TerrainErgebnis {
  /** Ganzes Gelände in Rasterauflösung, nur für Werkzeuge und Tests; entsteht beim ersten Zugriff. */
  readonly geometrie: THREE.BufferGeometry;
  breiteMeter: number;
  tiefeMeter: number;
  /** Höhe an Weltposition — für Spielerbewegung und Objektplatzierung. */
  hoeheAn: (x: number, z: number) => number;
  /** Biom an Weltposition — für Encounter-Auswahl. */
  biomAn: (x: number, z: number) => Biom;
  weltZuRaster: (x: number, z: number) => [number, number];
  rasterZuWelt: (i: number, j: number) => [number, number];
}

/**
 * Höhenquelle für alles, was auf dem Gelände **aufsitzt** — Wasserbänder, Wege,
 * Hauswände.
 *
 * Warum ein eigener Typ und nicht einfach `TerrainErgebnis`? Weil die Szene dort
 * bisher ein zurechtgebasteltes `{...terrain, hoeheAn: feld.hoehe}` durchgereicht
 * hat und die Werkzeuge das rohe `terrain`. Zwei Aufrufer, zwei Höhen, und die
 * Messung prüfte die falsche davon (G-73). Ein Typ, den nur `aufsatzboden()`
 * erfüllt, zwingt beide auf denselben Weg.
 */
export interface Aufsatzboden {
  breiteMeter: number;
  tiefeMeter: number;
  /** Höhe der Oberkante — stetige Funktion, feinste Auflösung. */
  hoeheAn: (x: number, z: number) => number;
  /**
   * Tiefste Höhe, die die **gezeichnete** Fläche hier über alle LOD-Stufen annehmen
   * kann.
   *
   * Das Gelände wird in der Ferne auf 32-m-Vertices ausgedünnt und schneidet dann
   * durch jede Mulde. Für Bänder ist das seit D73 kein Thema mehr — die werden je
   * Kachel auf ihrer eigenen Stufe gebaut. Ein Haus dagegen ist ein Körper und
   * wird einmal gebaut; die Differenz zu `hoeheAn` sagt ihm, wie tief sein
   * Fundament reichen muss, damit unter der Wand auch aus 800 m keine Lücke
   * klafft.
   */
  tiefsteFlaeche: (x: number, z: number) => number;
  /** Gezeichnete Nahfläche und tiefster Schnitt einer Wand mit den Geländedreiecken (m). */
  oberflaeche?: (x: number, z: number) => number;
  tiefsteWand?: (ax: number, az: number, bx: number, bz: number, hub?: number) => number;
  /** D740: geformter Bauplatz zu diesem Grundriss. Ohne Eintrag gilt der tiefste Punkt der Wandlinie. */
  hausplatz?: Hausplanum['platz'];
}

/**
 * Wie tief ein Fundament höchstens unter den Sockel reicht.
 *
 * Ein Haus, dessen Wand 15 m in den Berg gebaut wird, kostet Dreiecke für einen
 * Keller, den niemand sieht. Zwei Meter fünfzig decken jede Lücke, die auf einer
 * Entfernung auffällt, an der man Häuser überhaupt einzeln wahrnimmt.
 */
export const FUNDAMENT_MAX = 2.5;

/** Fussboden über dem geebneten Bauplatz: eine flache Schwelle, die Wasser vom Haus fernhält. */
export const SCHWELLE_UEBER_PLANUM = .08;

export function baueTerrain(welt: Weltdaten): TerrainErgebnis {
  const [sued, west, nord, ost] = welt.bbox;
  const n = welt.aufloesung;
  const mittelLat = (sued + nord) / 2;

  const breiteMeter = (ost - west) * METER_JE_GRAD * Math.cos(mittelLat * Math.PI / 180) / MASSSTAB.stauchung;
  const tiefeMeter  = (nord - sued) * METER_JE_GRAD / MASSSTAB.stauchung;

  // Lücken im DEM auffüllen, sonst reißt die Geometrie Löcher
  const gueltig = welt.hoehen.flat().filter(h => !Number.isNaN(h));
  const mittel = gueltig.reduce((a, b) => a + b, 0) / Math.max(1, gueltig.length);
  const h = welt.hoehen.map(z => z.map(x => (Number.isNaN(x) ? mittel : x)));

  const rasterZuWelt = (i: number, j: number): [number, number] => [
    (j / (n - 1) - 0.5) * breiteMeter,
    (i / (n - 1) - 0.5) * tiefeMeter,
  ];
  const weltZuRaster = (x: number, z: number): [number, number] => [
    Math.max(0, Math.min(n - 1, Math.round((z / tiefeMeter + 0.5) * (n - 1)))),
    Math.max(0, Math.min(n - 1, Math.round((x / breiteMeter + 0.5) * (n - 1)))),
  ];

  const hoeheRoh = (i: number, j: number) =>
    (h[Math.max(0, Math.min(n - 1, i))][Math.max(0, Math.min(n - 1, j))] - welt.hoeheMin)
    * MASSSTAB.ueberhoehung / MASSSTAB.stauchung;

  // D1109: Das Spiel zeichnet Kacheln (`lod.ts`) und braucht dieses Netz nie, nur Werkzeuge und Tests lesen es.
  // Es entsteht deshalb erst auf Zugriff. Fest gebaut hielt es je Region 48 MiB Zahlenlisten und 30 MiB Puffer.
  const baueGeometrie = () => {
    // Nicht-indizierte Geometrie: jedes Dreieck bekommt eigene Vertices, damit
    // Flat-Shading und harte Biom-Kanten funktionieren (kein Farbverlauf über die Naht).
    const positionen: number[] = [];
    const farben: number[] = [];
    const farbe = new THREE.Color();

    const dreieck = (a: [number, number], b: [number, number], c: [number, number]) => {
      for (const [i, j] of [a, b, c]) {
        const [x, z] = rasterZuWelt(i, j);
        positionen.push(x, hoeheRoh(i, j), z);
      }
      // Farbe aus dem häufigsten Biom der drei Ecken — kein Mischen, sonst Matsch
      const kandidaten = [a, b, c].map(([i, j]) => welt.biome[i][j]);
      const zaehler: Partial<Record<Biom, number>> = {};
      for (const k of kandidaten) zaehler[k] = (zaehler[k] ?? 0) + 1;
      const gewinner = (Object.entries(zaehler).sort((x, y) => y[1]! - x[1]!)[0][0]) as Biom;
      farbe.set(BIOM_FARBE[gewinner]);
      // leichte Streuung je Dreieck, damit Flächen nicht wie Plastik wirken
      const jitter = 0.94 + ((a[0] * 73 + a[1] * 149) % 13) / 100;
      for (let k = 0; k < 3; k++) farben.push(farbe.r * jitter, farbe.g * jitter, farbe.b * jitter);
    };

    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        dreieck([i, j], [i + 1, j], [i, j + 1]);
        dreieck([i + 1, j], [i + 1, j + 1], [i, j + 1]);
      }
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(positionen, 3));
    geometrie.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
    geometrie.computeVertexNormals();
    geometrie.computeBoundingBox();
    return geometrie;
  };

  const hoeheAn = (x: number, z: number) => {
    const [i, j] = weltZuRaster(x, z);
    return hoeheRoh(i, j);
  };
  const biomAn = (x: number, z: number) => {
    const [i, j] = weltZuRaster(x, z);
    return welt.biome[i][j];
  };

  let netz: THREE.BufferGeometry | undefined;
  return { get geometrie() { return netz ??= baueGeometrie(); }, breiteMeter, tiefeMeter, hoeheAn, biomAn, weltZuRaster, rasterZuWelt };
}

/**
 * Wege, Gewässer und Wasserfälle stehen **nicht mehr hier**.
 *
 * Sie sind nach `baender.ts` gewandert und werden dort je Kachel gebaut, auf der
 * LOD-Stufe, die an dieser Stelle auch gezeichnet wird. Ein Band für die ganze
 * Region muss sich für eine Höhe entscheiden; das Gelände hat aber fünf. Die
 * Böschung, die hier eine Woche lang stand, hat das zugedeckt statt behoben und
 * 112.000 Dreiecke auf ungecullten Meshes gekostet (D73).
 *
 * Gebäude bleiben hier: Sie sind Körper, keine Auflagen, und ihre Höhe hängt
 * nicht davon ab, wie fein das Netz unter ihnen ist.
 */


/**
 * Die orientierte Hülle eines Grundrisses.
 *
 * Achse ist die **längste Kante**; ist der Grundriss quer dazu ausgedehnter, wird
 * um 90° gedreht, damit `u` immer die lange Seite ist. Exportiert, weil Dach,
 * Balkon und Garten dieselbe Achse brauchen — zwei Berechnungen davon wären zwei
 * Häuser, die nicht zueinander passen.
 */
export interface Huelle {
  achse: number; cos: number; sin: number;
  minU: number; maxU: number; minV: number; maxV: number;
  /** Punkt im Hüllensystem zurück nach Welt. */
  welt: (u: number, v: number) => [number, number];
}

export function orientierteHuelle(p: readonly [number, number][], achseVorgabe?: number): Huelle {
  let achse = 0, laengste = 0;
  for (let k = 0; k < p.length - 1; k++) {
    const dx = p[k + 1][0] - p[k][0], dz = p[k + 1][1] - p[k][1];
    const l = Math.hypot(dx, dz);
    if (l > laengste) { laengste = l; achse = Math.atan2(dz, dx); }
  }
  const messen = (a: number) => {
    const c = Math.cos(a), si = Math.sin(a);
    const us = p.map(([x, z]) => x * c + z * si);
    const vs = p.map(([x, z]) => -x * si + z * c);
    return { c, si, minU: Math.min(...us), maxU: Math.max(...us),
             minV: Math.min(...vs), maxV: Math.max(...vs) };
  };
  // D290: Firstrichtung aus LoD2 vorgegeben — u liegt dann entlang des echten Firsts, auch quer zur langen Seite.
  if (achseVorgabe !== undefined) achse = achseVorgabe;
  let m = messen(achse);
  if (achseVorgabe === undefined && m.maxV - m.minV > m.maxU - m.minU) { achse += Math.PI / 2; m = messen(achse); }
  return {
    achse, cos: m.c, sin: m.si,
    minU: m.minU, maxU: m.maxU, minV: m.minV, maxV: m.maxV,
    welt: (u, v) => [u * m.c - v * m.si, u * m.si + v * m.c],
  };
}

// Je Welt einmal. Hauskacheln verwenden dieselben Grundrisse und Gewässer.
const haussitzUmfeld = new WeakMap<Weltdaten, {
  kollision: ReturnType<typeof baueKollision>;
  wasser: ReturnType<typeof baueWasserfeld>;
}>();

/** Nur für `tools/haussitzcheck.ts`: Türen und Erdgeschossfenster so, wie sie wirklich gebaut werden. */
export interface Haussitzprobe {
  haus: Weltdaten['gebaeude'][number];
  art: 'haus' | 'tuer' | 'fenster';
  /** Wandpunkt, Wandnormale nach aussen und halbe Breite der Öffnung. */
  x: number; z: number; nx: number; nz: number; halb: number;
  /** Unterkante der Öffnung bzw. Fussbodenhöhe des Erdgeschosses. */
  y: number; traufe?: number; ebenen?: number; geschoss?: number;
  fuss?: number; stufen?: number;
}
export const HAUSSITZPROBE: { liste: Haussitzprobe[] | null } = { liste: null };

/** OSM-`building`-Werte, die kein Wohnhaus sind — und deshalb keine Läden, Geranien, Vordächer bekommen. */
const NUTZBAU = new Set([
  'industrial', 'warehouse', 'commercial', 'retail', 'barn', 'farm_auxiliary', 'shed', 'hut',
  'roof', 'service', 'greenhouse', 'garages', 'garage', 'carport', 'silo', 'transformer_tower',
]);

/**
 * Gebäude aus OSM-Grundrissen. Höhe aus `building:levels` (3 m je Ebene), plus
 * einfaches Satteldach — ohne Dach wirkt jede Siedlung wie ein Industriegebiet.
 */
export function baueGebaeude(
  welt: Weltdaten, terrain: Aufsatzboden,
  /**
   * Welche Gebäude gebaut werden. Ohne Angabe alle — die Szene reicht die einer
   * Kachel durch, damit Häuser wie das Gelände nach Entfernung wegfallen. Vorher
   * lagen 214.000 Dreiecke in einem Mesh, das gezeichnet wurde, sobald ein Zipfel
   * der Region im Bild war.
   */
  auswahl: readonly Weltdaten['gebaeude'][number][] = welt.gebaeude,
  /**
   * D289 Verfallsstufen (Bauwelt D287): bewohnte Orte in Weltmetern (Dorf, Höfe, Zufluchten aus `content/orte`).
   * Im Umkreis von 150 m Stufe 0 (bewohnt, geflickt, Vorhänge, Licht), sonst 1 (verlassen) oder 2 (verfallen).
   */
  bewohnt: readonly (readonly [number, number])[] = [],
  referenz?: HausReferenz | readonly HausReferenz[],
  moor = false,
  /** Optional für die Prüfung der fertigen Kachel, eine Startecke pro Haus vor der LoD2-Aufteilung. */
  hausanfaenge?: number[],
  aufnahme?: Dorfaufnahme,
): THREE.BufferGeometry | null {
  const [sued, west, nord, ost] = welt.bbox;
  const positionen: number[] = [];
  const farben: number[] = [];
  /**
   * Glut je Ecke (D134): 1 an einer Fensterscheibe, hinter der Licht brennt,
   * sonst 0. Das Hausmaterial hebt solche Ecken je Stimmung als Emissiv an —
   * nachts brennen Fenster, ohne dass eine zweite Geometrie oder ein zweiter
   * Draw Call entsteht. Welche Scheibe brennt, entscheidet ein Hash aus ihrer
   * Lage, nicht der Hauswuerfel: Der wuerde jede Bretterfarbe danach verschieben.
   */
  const glut: number[] = [];
  const rollen: number[] = [];
  const raumUv: number[] = [];
  let raumFenster: { x: number; z: number; dx: number; dz: number; unten: number; breite: number; hoehe: number; seed: number } | null = null;
  let regenlauf: { x: number; z: number; dx: number; dz: number; oben: number } | null = null;
  /** Verfallsstufe (0–2), Weltverfall (+.5), Zielhaus (4), Ortsalterung (8), Nutzungsprobe (+16) und Bodenabstand. */
  const zustand: number[] = [];
  let stufeJetzt = 0;
  let alterungJetzt = 0;
  let bewuchsWandJetzt = false;
  let dorfkalkJetzt = false, dorfrankenJetzt = false;
  let westDetailJetzt = false;
  let westAnschlussJetzt = false;
  let zielHausJetzt = false;
  let glutWert = 0;
  const glutHash = (x: number, y: number, z: number) => {
    const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  const zuWelt = (lat: number, lon: number): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * terrain.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * terrain.tiefeMeter,
  ];
  const ladeUmfeld = () => {
    let umfeld = haussitzUmfeld.get(welt);
    if (!umfeld) {
      const { breiteMeter, tiefeMeter } = terrain;
      umfeld = {
        kollision: baueKollision([], welt, breiteMeter, tiefeMeter),
        wasser: baueWasserfeld(welt, breiteMeter, tiefeMeter),
      };
      haussitzUmfeld.set(welt, umfeld);
    }
    return umfeld;
  };
  const METER_JE_EBENE = 3;

  /**
   * Farben eines Alpenhauses.
   *
   * Fünf Rollen: verputzte Wand, Bretterschalung, Dachhaut, Kanten und
   * Zimmermannsholz, fast schwarze Fenster. Es waren vier — `HOLZ` (#3b3229) ist
   * weggefallen, weil es in derselben Rolle wie `TUER` stand und für eine ganze
   * Wandfläche zu dunkel war, siehe `SCHALUNG`.
   */
  const WAND = new THREE.Color(PALETTE.haus.wand);
  const dorfAn = DORFHEUTE_AN && !moor && !AUFNAHME.laeuft?.altbau;
  /**
   * Bretterschalung des Obergeschosses — **nicht** dasselbe Holz wie Dach und
   * Balkon.
   *
   * Der erste Anlauf nahm dafür `HOLZ`. Nebeneinander gerendert sah das Haus
   * dann verrußt aus: Ein ganzes Geschoss in `#3b3229` liest sich als schwarze
   * Fläche, nicht als Holz, und es stand zu nah am Dachton (`#4a4038`) — Dach
   * und Wand verschmolzen zu einem dunklen Klumpen. Verwitterte Lärchenschalung
   * ist ein warmes Mittelbraun; sie muss heller sein als das Dach, sonst hat das
   * Haus keine Waagerechte mehr.
   */
  const SCHALUNG = new THREE.Color(PALETTE.haus.schalung);
  const DACH = new THREE.Color(PALETTE.haus.dach);
  // Behauene, liegende Blockhölzer des Wohnteils. 1.25 nutzt denselben Holzscan mit gedrehter Faserrichtung.
  const BLOCKHOLZ = SCHALUNG.clone().multiplyScalar(.79);
  const KOPFHOLZ = new THREE.Color('#94806a');
  const SICHTBETON = new THREE.Color('#939084');
  const werkraum = new THREE.Color('#968370'), werkbank = new THREE.Color('#b28858');
  const tuerblatt = new THREE.Color('#947f67'), tuerrahmen = new THREE.Color('#b5a68e');
  const bankSchatten = new THREE.Color(), innenputz = new THREE.Color('#827965');
  const wellrost = new THREE.Color('#ae8060');
  const TORBLECH = new THREE.Color('#686759');
  let markroehre: { x: number; z: number; y: number; qx: number; qz: number } | undefined;
  const FENSTER = new THREE.Color(PALETTE.haus.fenster);
  /** Sockel: nasser Kalkputz oder Bruchstein, dunkler als die Wand darüber. */
  const SOCKEL = new THREE.Color(PALETTE.haus.sockel);
  /** Gesims und Türblatt: dasselbe Holz wie Dach und Balkon. */
  const TUER = new THREE.Color(PALETTE.haus.tuer);
  /**
   * Kaminschaft: heller Kalkputz.
   *
   * Bis zum 27.08.2026 stand der Schornstein in `SOCKEL` (#585349), einen Hauch
   * neben dem Dachton (#4a4038). Auf der Dachfläche war er dadurch unsichtbar
   * und nur dort zu erkennen, wo er zufällig gegen den Himmel stand. Ein Kamin
   * ist im Bestand fast immer verputzt und damit das **hellste** Teil des
   * Daches — der Kontrast ist hier kein Effekt, sondern die Wirklichkeit.
   */
  const KAMIN = new THREE.Color(PALETTE.haus.kamin);
  /**
   * Phase 2 (D119): Fensterläden, helle Rahmen und Bänke, Geranien mit
   * Kasten, Sparren- und Pfettenköpfe, Rinne, Brennholz. Alles aus der
   * Palette, keine Farbe entsteht hier — nur **Töne** derselben Farbe, für
   * Bretter und Dachreihen, als Faktor auf der Palettenfarbe.
   */
  const LADEN = new THREE.Color(PALETTE.haus.laden);
  const RAHMEN = new THREE.Color(PALETTE.haus.rahmen);
  const WANDRANKE = {
    blaetter: ['#354727', '#435632', '#4f6034', '#5c6e3e', '#667548'].map(ton => new THREE.Color(ton)),
    trieb: new THREE.Color('#554633'),
  };
  const GERANIE = new THREE.Color(PALETTE.haus.geranie);
  const KASTEN = new THREE.Color(PALETTE.haus.kasten);
  const BRENNHOLZ = new THREE.Color(PALETTE.haus.holz);
  const SPARREN = new THREE.Color(PALETTE.haus.sparren);
  // Alte Zinkrinnen sind stumpf graubraun; der helle Ton der Palette spiegelt im Schatten als blauer Strich.
  const RINNE = new THREE.Color(HAUSAUSBAU_AN || dorfAn ? '#5f5c55' : PALETTE.haus.rinne);
  /**
   * Fünf Töne der Schalung, ±16 %. Ein Brett neben einem gleichfarbigen Brett
   * ist keins — erst der Tonwechsel macht aus der Fläche eine Schalung. Die
   * Spanne ist aus der Stilreferenz abgelesen: Dort liegen benachbarte
   * Bretter etwa 10–20 % auseinander, nie mehr, sonst liest es sich als
   * Streifenmuster.
   */
  const SCHALUNG_TOENE = [0.84, 0.92, 1, 1.08, 1.16].map(f => SCHALUNG.clone().multiplyScalar(f));
  const BRENNHOLZ_TOENE = [0.5, 0.72, 1].map(f => BRENNHOLZ.clone().multiplyScalar(f));
  /** Laub der Geranien zwischen den Blüten: Buschgrün der Attrappen, kein eigener Ton. */
  const LAUB = new THREE.Color(PALETTE.attrappe.busch);
  /** Ziegelreihen und First: dieselbe Dachfarbe, eine Kante heller. */
  const DACH_KANTE = DACH.clone().multiplyScalar(1.3);
  /** D289: Vorhang hinter der Scheibe — gebrochenes Leinen, dunkler als der Rahmen, damit er hinter Glas liegt. */
  const VORHANG = RAHMEN.clone().multiplyScalar(0.72);
  /**
   * D284: Materialrolle je Farbe für die Hausscans (`hausmaterial.ts`): 0 Putz, 1 Schalung, 2 Dach, 3 Sockel,
   * 4 = keine (Läden, Geranien … bleiben glatt), 5 = Glas (D285: spiegelt den Himmel statt schwarzem Loch). Zuordnung über die Farbobjekte selbst — alle Farben
   * des Generators stehen oben als Konstanten, Varianten (Schalungstöne, Dachkante) sind deren Klone.
   */
  const ROLLE = new Map<THREE.Color, number>([
    [WAND, 0], [KAMIN, 0], [SCHALUNG, 1], [BLOCKHOLZ, 1.25], ...SCHALUNG_TOENE.map(c => [c, 1] as [THREE.Color, number]),
    [DACH, 2], [DACH_KANTE, 2], [SOCKEL, 3], [FENSTER, 5],
  ]);
  if (dorfAn) {
    ROLLE.set(tuerblatt,4.05);
    ROLLE.set(bankSchatten,.14);
    ROLLE.set(werkraum,4.11);
    ROLLE.set(werkbank,4.22);
    ROLLE.set(werklicht,4.33);
    ROLLE.set(wellrost,4.44);
  }
  if (WELTLOOK_AN && BAUWELT_AN) {
    ROLLE.set(KOPFHOLZ, 3.80);
    ROLLE.set(SICHTBETON, 3.65);
    ROLLE.set(TORBLECH, 3.72);
    ROLLE.set(BRUCHBETON, 3.59);
    for (const ton of SCHIEBERHAUS_BETON) ROLLE.set(ton, 3.65);
  }
  if (moor) for (const [farbe, rolle] of [...TORFHUETTE_MATERIAL, ...HOCHRUNST_MATERIAL]) ROLLE.set(farbe, rolle);
  const FELDSTEIN = MILBINGERBODEN_AN ? new THREE.Color('#8b8476') : SOCKEL;
  if (MILBINGERBODEN_AN) ROLLE.set(FELDSTEIN, 3);
  const TRAUFHOLZ = MILBINGERDETAIL_AN ? SCHALUNG.clone().multiplyScalar(.58) : DACH_KANTE;
  const TRAUFUNTERSICHT = MILBINGERDETAIL_AN ? SCHALUNG.clone().multiplyScalar(.37) : SCHALUNG_TOENE[1];
  if (MILBINGERDETAIL_AN) {
    ROLLE.set(TRAUFHOLZ, 1);
    ROLLE.set(TRAUFUNTERSICHT, 1);
  }

  const REFERENZ_HOLZ = TUER.clone();
  ROLLE.set(REFERENZ_HOLZ, 1);
  const RUINEN_INNEN = TUER.clone().multiplyScalar(.42);
  const RUINEN_MAUER = KOLLAPS_AN ? new THREE.Color('#a49a87') : SOCKEL;
  const RUINEN_FUELLUNG = KOLLAPS_AN ? new THREE.Color('#786e5e') : SOCKEL;
  if (KOLLAPS_AN) {
    ROLLE.set(RUINEN_MAUER, 3);
    ROLLE.set(RUINEN_FUELLUNG, 3);
  }
  const ALTE_SCHINDEL = new THREE.Color('#5c5850');
  ROLLE.set(ALTE_SCHINDEL, 2);
  const SCHINDELTOENE = HOF_ZIELTREUE_AN || WESTVERFALL_AN || WELTVERFALL_AN
    ? ['#695d51','#71675b','#766f62','#625c53','#81776b'].map(ton => new THREE.Color(ton)) : [];
  for (const ton of SCHINDELTOENE) ROLLE.set(ton, 2);
  const ALTES_BLECH = new THREE.Color('#51463c');
  const REPARATUR_BLECH = new THREE.Color('#67737a');
  const BLECHFALZ = new THREE.Color('#8a9290');
  /** D1859: gestrichener Guss und Stahl, Moos in der Fuge zwischen Stufe und Wand. */
  const GUSSEISEN = new THREE.Color('#4b4a46'), MOOSFUGE = new THREE.Color('#4f5632');
  const ERSATZHOLZ = new THREE.Color('#a2835d');
  const FASSADEN_ERSATZHOLZ = new THREE.Color('#786957');
  const TUERLACK = new THREE.Color('#394d48');
  ROLLE.set(ERSATZHOLZ, 1);

  /**
   * Kontaktabdunklung je Ecke — das gebackene AO des Hausgenerators (Phase 1).
   *
   * Kein Strahlenwurf: Der Generator **weiss**, wo Kontakt ist. Zwei Baender,
   * beide aus der Stilreferenz abgelesen (G-126): am **Boden** wird jede Wand
   * ueber die unterste Handbreit dunkler — das ist der Schatten, der ein Haus
   * auf dem Gelaende stehen laesst statt darauf zu schweben —, und **unter der
   * Traufe** noch einmal, weil der Ueberstand die Wand beschattet. Beides sind
   * Faktoren auf der Vertexfarbe, also null Laufzeitkosten und ein Draw Call
   * wie bisher. `aoBoden`/`aoTraufe` setzt die Schleife je Gebaeude.
   */
  let aoBoden = -Infinity, aoTraufe = -Infinity;
  let lokalerBodenkontakt = false;
  // Benachbarte Wanddreiecke teilen Bodenkoordinaten, auch über mehrere Geschosse.
  // Die letzten acht exakten Höhen bleiben für diesen Bauaufruf verfügbar.
  const bodenX = new Float64Array(8).fill(NaN), bodenZ = new Float64Array(8), bodenH = new Float64Array(8);
  let naechsteHoehe = 0;
  const grundrissHoehen = new Map<number, Map<number, number>>();
  const kontaktBoden = (v: readonly number[]) => {
    if (!lokalerBodenkontakt) return aoBoden;
    const x = v[0], z = v[2];
    for (let i = 0; i < bodenX.length; i++)
      if (bodenX[i] === x && bodenZ[i] === z) return bodenH[i];
    let spalte = grundrissHoehen.get(x);
    if (!spalte) grundrissHoehen.set(x, spalte = new Map());
    let h = spalte.get(z);
    if (h === undefined) { h = terrain.hoeheAn(x, z); spalte.set(z, h); }
    bodenX[naechsteHoehe] = x; bodenZ[naechsteHoehe] = z; bodenH[naechsteHoehe] = h;
    naechsteHoehe = (naechsteHoehe + 1) % bodenX.length;
    return h;
  };
  const ao = (y: number, ueber: number): number => {
    let f = 1;
    if (ueber < 0.9) f *= 0.68 + 0.32 * Math.max(0, ueber) / 0.9;
    const unter = aoTraufe - y;
    if (unter >= -0.02 && unter < 0.75) f *= 0.76 + 0.24 * unter / 0.75;
    return f;
  };

  // Winkel ab wandparallel. Ein loser Flügel dreht um die senkrechte Bandachse.
  const ladenOeffnung = (saat: number, stufe: number) =>
    .08 + .19 * saat + stufe * 1.05 * Math.pow(saat, 3);

  const eckfarbe = (v: readonly number[], f: THREE.Color, toenung: number, bauzustand: number) => {
    const abstand = v[1] - kontaktBoden(v), k = ao(v[1], abstand) * toenung;
    farben.push(f.r * k, f.g * k, f.b * k);
    zustand.push(bauzustand, abstand);
  };

  /** D759: Faschen und Sprossen. Die Szene zeichnet diese nur in der Nähe (`trenneFeinteile`). Laibungen gehören zur dauerhaften Hülle. */
  let feinteil = false;
  const meldeZugang = (ab: number, art: Zugang['art']) => {
    if (positionen.length > ab) AUFNAHME.laeuft?.zugaenge?.push({ ab: ab/3, bis: positionen.length/3, art });
  };
  // Je Laibung eine gemeinsame Fassadenebene. Von innen ist auch die Wand selbst unsichtbar.
  const laibungen: { ab: number; bis: number; nx: number; nz: number; d: number }[] = [];
  // Auf Kalkfeldern ist die Sichtprüfung der Laibungen unbenutzt.
  // Stattdessen trägt der Kanal dort die Projektion der Wasserquelle
  // auf die Wandachse, ihre Höhe in Weltmetern und ihre Kennung.
  const ablaeufe: { ab: number; bis: number; u: number; y: number; art: number }[] | undefined =
    WILDWUCHS_AN && dorfAn && BAUWELT_AN && HAUS_ECHT ? [] : undefined;
  const feinteile: number[] = [];
  /** Ein Dreieck mit Farbe. */
  const tri = (
    a: [number, number, number], b: [number, number, number], c: [number, number, number],
    f: THREE.Color, blatt?: BlattKoordinaten,
  ) => {
    if (feinteil) feinteile.push(positionen.length / 9);
    positionen.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]);
    const toenung = zielHausJetzt ? (f === RAHMEN ? .69 : f === LADEN ? .80 : 1) : 1;
    const bauzustand = alterungJetzt + stufeJetzt + (zielHausJetzt ? 4 : 0) + (bewuchsWandJetzt ? 32 : 0);
    eckfarbe(a, f, toenung, bauzustand);
    eckfarbe(b, f, toenung, bauzustand);
    eckfarbe(c, f, toenung, bauzustand);
    glut.push(glutWert, glutWert, glutWert);
    const detailRolle = zielHausJetzt || westDetailJetzt;
    const r = blatt ? 7 : detailRolle && (f === RAHMEN || f === LADEN || f === TUERLACK || f === FASSADEN_ERSATZHOLZ) ? 6
      : detailRolle && f === SPARREN ? 1
      : westDetailJetzt && f === ERSATZHOLZ ? 4 : ROLLE.get(f) ?? 4;
    rollen.push(r, r, r);
    // Blätter teilen den vorhandenen UV-Kanal mit den Raumkoordinaten der Fenster.
    if (blatt) for (const [u,v] of blatt) raumUv.push(u, v, 0);
    else if (HAUSFRONT_AN || DORFHEUTE_AN) for (const v of [a, b, c]) {
      if (f === KOPFHOLZ && markroehre) {
        const q = markroehre;
        raumUv.push((v[0]-q.x)*q.qx + (v[2]-q.z)*q.qz, v[1]-q.y, 0);
      } else if (f === FENSTER && raumFenster) {
        const q = raumFenster;
        raumUv.push(((v[0]-q.x)*q.dx+(v[2]-q.z)*q.dz)/q.breite+0.5, (v[1]-q.unten)/q.hoehe, q.seed);
      } else if (f===bankSchatten && raumFenster) {
        raumUv.push(0,raumFenster.unten-v[1],0);
      } else if (dorfrankenJetzt && (r===1 || r===1.25)) {
        raumUv.push(0,0,6); // Efeu am Holz kommt aus dem Rankenpuffer.
      } else if (r === 0 && regenlauf) {
        const q = regenlauf;
        raumUv.push((v[0]-q.x)*q.dx+(v[2]-q.z)*q.dz, v[1]-q.oben, westAnschlussJetzt ? 3 : 1);
      } else if (dorfkalkJetzt && f===WAND) raumUv.push(0,0,8);
      else raumUv.push(0, 0, (r === 0 || r === 3) && westAnschlussJetzt ? 2 : 0);
    }
  };

  /**
   * Ein Viereck als zwei Dreiecke. Die Punkte stehen **im Uhrzeigersinn, von
   * aussen gesehen** — so sind alle Aufrufe in diesem Generator geschrieben.
   *
   * ## Warum das hier ausdrücklich steht (G-128)
   *
   * Bis zum 07.09.2026 hiess der Kommentar „gegen den Uhrzeigersinn", und
   * `quad` hat die Punkte in dieser Reihenfolge an `tri` gereicht. Gemessen an
   * 291 Gebäuden: **70 % der Wanddreiecke zeigten mit der Normale ins Haus,
   * 100 % der Dachflächen nach unten.** Das Hausmaterial ist einseitig
   * (`FrontSide`), also wurden genau die Flächen weggeschnitten, die man sehen
   * soll — man sah die Innenseite der Rückwände, und Fenster, Sockel und Tür
   * lagen dahinter. Aufgefallen ist es nie, weil `flatShading` die Normale aus
   * den Bildschirmableitungen nimmt: Eine Innenseite ist genauso beleuchtet
   * wie eine Aussenseite, nur steht sie am falschen Ort.
   *
   * Die Reihenfolge wird deshalb hier gedreht, an einer Stelle, und der
   * Umlaufsinn des Grundrisses wird oben je Gebäude vereinheitlicht. Teile,
   * deren Richtung nicht aus dem Grundriss folgt (Dachuntersicht, Ortgang,
   * Balkon, alle Anbauten aus Phase 2), gehen über `quadNach`, das die Seite
   * aus einer Richtung bestimmt statt aus einer Konvention.
   */
  const quad = (
    a: [number, number, number], b: [number, number, number],
    c: [number, number, number], d: [number, number, number], f: THREE.Color,
  ) => { tri(a, c, b, f); tri(a, d, c, f); };

  /**
   * Ein Viereck, das seine sichtbare Seite nach `aussen` richtet — die
   * Punktreihenfolge ist egal, nur die Fläche zählt. Für alles, was nicht
   * an einer Grundrisskante hängt.
   */
  const quadNach = (
    a: [number, number, number], b: [number, number, number],
    c: [number, number, number], d: [number, number, number], f: THREE.Color,
    aussen: readonly [number, number, number],
  ) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const s = (uy * vz - uz * vy) * aussen[0] + (uz * vx - ux * vz) * aussen[1] + (ux * vy - uy * vx) * aussen[2];
    // Dreieckige Spitzen (Kies, Halme, Glasscherben) belegen drei verschiedene Ecken.
    if (s > 0) {
      tri(a, b, c, f);
      if (d !== a && d !== c) tri(a, c, d, f);
    } else {
      tri(a, c, b, f);
      if (d !== a && d !== c) tri(a, d, c, f);
    }
  };

  /**
   * Ein deterministischer Würfel je Gebäude, gesät aus seiner ersten Ecke.
   *
   * Kein `Math.random`: Eine Kachel wird beim Näherkommen neu gebaut und muss
   * dann genauso aussehen wie beim letzten Mal — sonst wechseln die Bretter
   * eines Hauses den Ton, während man davorsteht.
   */
  const wuerfelAus = (x: number, z: number) => {
    let s = (Math.imul(Math.round(x * 10), 0x9e3779b1) ^ Math.imul(Math.round(z * 10), 0x85ebca77)) >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /**
   * D291: Farben nach dem Fassaden-Steckbrief. Die Ecken dieses Hauses werden nach ihrer Rolle umgefärbt: Putz (0)
   * und Holz (1) auf die fotografierte Farbe, Läden auf ihre Farbe — das Verhältnis zur Palettenfarbe (gebackene
   * Kontaktabdunklung, Brett-Töne) bleibt erhalten.
   */
  const faerbeFassade = (fassade: Weltdaten['gebaeude'][number]['fassade'], ersteEcke: number) => {
    if (fassade) {
      const putz = new THREE.Color(fassade.putz), holz = new THREE.Color(fassade.holz);
      const laden = fassade.laeden ? new THREE.Color(fassade.laeden) : null;
      const lum = (c: { r: number; g: number; b: number }) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      for (let e = ersteEcke; e < farben.length / 3; e++) {
        const r = rollen[e];
        const alt = { r: farben[e * 3], g: farben[e * 3 + 1], b: farben[e * 3 + 2] };
        let ziel: THREE.Color | null = null, bezug = 0;
        if (r === 0) { ziel = putz; bezug = lum(WAND); }
        else if (r === 1 || r === 1.25) { ziel = holz; bezug = lum(SCHALUNG); }
        else if (laden && Math.abs(alt.r / Math.max(1e-4, alt.g) - LADEN.r / LADEN.g) < 0.02
                 && Math.abs(alt.b / Math.max(1e-4, alt.g) - LADEN.b / LADEN.g) < 0.02) { ziel = laden; bezug = lum(LADEN); }
        if (!ziel) continue;
        const k = lum(alt) / Math.max(1e-4, bezug);
        farben[e * 3] = ziel.r * k; farben[e * 3 + 1] = ziel.g * k; farben[e * 3 + 2] = ziel.b * k;
      }
    }
  };

  type Haus = Weltdaten['gebaeude'][number];
  const bodenUmrisse = MILBINGERBODEN_AN && auswahl.some(g => g.lod2?.koerper?.length)
    ? auswahl.flatMap(g => (g.lod2?.koerper?.map(k => k.grundriss) ?? [g.punkte])
      .map(quelle => ({ quelle, ring: quelle.map(([lat, lon]) => zuWelt(lat, lon)) }))) : [];
  const profile = istMilbingerRegion(welt) ? milbingerProfilhaeuser : [];
  const milbingerInhalt = MILBINGERSUBSTANZ_AN && istMilbingerRegion(welt);
  function* hausKoerper(): Generator<{ haus: Haus; amtlich?: LoD2Koerper;
    hausverfall?: ReturnType<typeof milbingerHausverfall>; hauptkoerper?: boolean; umriss?: Haus['punkte'] }> {
    for (const haus of auswahl) {
      hausanfaenge?.push(positionen.length / 3);
      if (schieberhausKoerper(haus.punkte)) {
        yield { haus };
        continue;
      }
      const profil = profile.find(e => welt.gebaeude[e.index]?.punkte === haus.punkte);
      const koerper = profil || (MILBINGERMASSE_AN && LOD2_AN && !haus.hausnutzung) ? haus.lod2?.koerper : undefined;
      if (!koerper?.length) {
        yield { haus };
        continue;
      }
      const hausverfall = profil ?? (milbingerInhalt ? milbingerHausverfall(welt.gebaeude.findIndex(g => g.punkte === haus.punkte)) : undefined);
      for (const amtlich of koerper) {
        // OSM-Zuordnung bleibt erhalten, nur die Hülle dieses Teilbaus kommt
        // aus LoD2. Weststraßenhäuser mit eigener Alterung behalten ihr Profil.
        const { t, f, d, w } = amtlich;
        yield { haus: { ...haus, punkte: amtlich.grundriss, lod2: { t, f, d, w, c: haus.lod2?.c, koerper } }, amtlich,
          hausverfall, hauptkoerper: amtlich === koerper[0], umriss: haus.punkte };
      }
    }
  }

  // Die Wand steht vor der Traufe im Puffer. Am Leck erhalten nur vorhandene Putzdreiecke
  // der betroffenen Wandebene lokale Meterkoordinaten. Fenster und Nachbarwände bleiben frei.
  const markierePutz = (ersteEcke: number): Traufmaske => (ursprung, t, n) => {
    if (!HAUSFRONT_AN && !dorfAn) return;
    for (let e = ersteEcke; e < rollen.length; e += 3) {
      if (rollen[e] !== 0) continue;
      const u: number[] = [];
      for (let k = e; k < e+3; k++) {
        const dx = positionen[k*3]-ursprung[0], dz = positionen[k*3+2]-ursprung[2];
        if (Math.abs(dx*n[0]+dz*n[1]) > .04) break;
        u.push(dx*t[0]+dz*t[1]);
      }
      if (u.length !== 3 || Math.min(...u) > 1 || Math.max(...u) < -1) continue;
      for (let j = 0; j < 3; j++) {
        const i = (e+j)*3;
        if (raumUv[i+2]>=16 || raumUv[i+2]===9) continue; // Der Schnitt hat bereits seinen eigenen Wasserlauf.
        raumUv[i] = u[j]; raumUv[i+1] = positionen[i+1]-ursprung[1];
        raumUv[i+2] = raumUv[i+2]===8 || (WILDWUCHS_AN && raumUv[i+2]===10) ? 10 : 4;
      }
    }
  };

  const referenzen: readonly HausReferenz[] = !referenz ? [] : Array.isArray(referenz) ? referenz : [referenz as HausReferenz];
  for (const { haus: g, amtlich, hausverfall, hauptkoerper, umriss } of hausKoerper()) {
    grundrissHoehen.clear();
    if (dorfAn) { WAND.set(PALETTE.haus.wand); dorfkalkJetzt=dorfrankenJetzt=false; }
    const profil = hauptkoerper ? hausverfall?.profil : undefined;
    const milbingerHaus = (MILBINGERDETAIL_AN || !!hausverfall?.profil) && !!amtlich;
    const milbingerBoden = (MILBINGERBODEN_AN || !!hausverfall?.profil) && !!amtlich;
    /** D291: erste Ecke dieses Hauses — für die Umfärbung nach dem Fassaden-Steckbrief am Ende. */
    const ersteEcke = farben.length / 3;
    const schieberhaus = schieberhausKoerper(g.punkte);
    const hochrunst = moor && istHochrunst(g.art, g.punkte);
    const torfhuette = moor && g.art === 'hut' ? torfhuettenKoerper(g.punkte) : undefined;
    let p = (schieberhaus?.grundriss ?? g.punkte).map(([lat, lon]) => zuWelt(lat, lon));
    const hProbe = referenzen.length && p.length >= 4 ? orientierteHuelle(p) : null;
    const mitteProbe = hProbe?.welt((hProbe.minU+hProbe.maxU)/2,(hProbe.minV+hProbe.maxV)/2);
    const hausReferenz = mitteProbe ? referenzen.find(r => Math.hypot(mitteProbe[0]-r.mitte[0],mitteProbe[1]-r.mitte[1]) < 0.1) : undefined;
    const referenzHaus = !!hausReferenz;
    const nutzung = WESTVERFALL_AN ? g.hausnutzung : undefined;
    const westDetail = WESTDETAIL_AN && !!nutzung;
    const fassadenbaukasten = WESTFASSADE_AN && nutzung?.fassadenbaukasten === true;
    westDetailJetzt = westDetail;
    westAnschlussJetzt = WESTANSCHLUSS_AN && fassadenbaukasten;
    let dachruine = !HAUS_HEIL && nutzung?.zustand === 'ruine';
    let verwachsen = !HAUS_HEIL && nutzung?.zustand === 'verwachsen';
    const reparatur = nutzung?.zustand === 'instandgesetzt';
    lokalerBodenkontakt = WELTLOOK_AN || milbingerBoden || (referenzHaus && HOF_BODEN_AN) || !!nutzung;
    const laubenDetails = referenzHaus && HOF_LAUBEN_AN;
    if (referenzHaus) p = vereinfacheHauswand(p);
    if (p.length < 3) continue;
    // Freihaltung eines Bauwerks (ADR-0006, D155): Die Blender-Szene blendet OSM-Haeuser im Nahbereich
    // aus (`loch_im_fernen`); die Engine muss dasselbe Loch lassen, sonst steht ein Hof vor dem Steg.
    if (!schieberhaus && gesperrt(p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length, 'haeuser')) continue;
    /**
     * Umlaufsinn vereinheitlichen (G-128). OSM schreibt Grundrisse in beiden
     * Richtungen (1.545 gegen 488 in der Region); die Wandnormale `wx, wz`
     * unten und damit die Seite, auf der Fenster, Tür und Bänder liegen,
     * folgt aber dem Umlauf. Nach dem Drehen zeigt sie überall nach aussen.
     */
    let umlauf = 0;
    for (let k = 0; k < p.length - 1; k++) umlauf += p[k][0] * p[k + 1][1] - p[k + 1][0] * p[k][1];
    if (umlauf < 0) p.reverse();
    const wuerfel = wuerfelAus(p[0][0], p[0][1]);
    /**
     * D290: Mit LoD2 kommen Traufhöhe, Firsthöhe, Dachform und Firstrichtung aus den amtlichen 3D-Gebäudemodellen
     * (echte Silhouette); die Geschosszahl folgt aus der Traufe (≈ 2,9 m je Geschoss). Ohne LoD2 wie bisher aus OSM.
     */
    let echt2 = (LOD2_AN || amtlich) && g.lod2 ? g.lod2 : null;
    const kirche = KIRCHEN_AN && echt2 ? kirchendaten(g.art, g.punkte) : undefined;
    const kirchenhoehe = echt2?.f ?? 0;
    if (KIRCHEN_AN && echt2 && !amtlich && echt2.d !== 1000 && echt2.d !== 2100) {
      // D751: Eine Firsthöhe über 50° Dachneigung gehört zu Turm oder Wand, nicht zum Dach.
      const hu = orientierteHuelle(p, echt2.w == null ? undefined : echt2.w * Math.PI / 180);
      echt2 = { ...echt2, ...plausiblesDach(echt2.t, echt2.f, hu.maxV - hu.minV, g.art === 'church' || g.art === 'chapel') };
    }
    const nachbargrundrisse = amtlich && milbingerHaus
      ? echt2?.koerper?.filter(k => k !== amtlich).map(k => k.grundriss) : undefined;
    const sockelNachbarn = milbingerBoden ? (nachbargrundrisse ?? []).map(r => r.map(([lat, lon]) => zuWelt(lat, lon))) : [];
    const tuerUmfeld = milbingerBoden ? bodenUmrisse.filter(u => u.quelle !== amtlich?.grundriss).map(u => u.ring) : [];
    const dachWinkel = WESTDACH_AN && westDetail && echt2?.d === 3100 ? echt2.p : undefined;
    const westDach = dachWinkel !== undefined;
    /**
     * D740: Die amtliche Traufe zählt ab dem **tiefsten** Geländepunkt am Haus. Das Erdgeschoss liegt auf dem Planum
     * darüber, also ist die Wand über dem Fussboden um diesen Betrag niedriger. Unter 2,3 m wird nicht gekürzt.
     */
    const platz = schieberhaus || hochrunst || torfhuette ? undefined : terrain.hausplatz?.(amtlich?.grundriss ?? g.punkte);
    const traufeAbFussboden = echt2 && Math.max(Math.min(echt2.t, 2.3), echt2.t - (platz?.ueberTiefstem ?? 0));
    // Ein Vollgeschoss braucht 2,4 m; was darüber übrig bleibt, ist Kniestock und bekommt keine eigene Fensterreihe.
    const ebenen = echt2 ? Math.max(1, Math.min(4, Math.round(traufeAbFussboden! / 2.9), HAUSPLANUM_AN ? Math.floor(traufeAbFussboden! / 2.4) : 4)) : g.ebenen;
    const h = hochrunst ? hochrunstTraufe : torfhuette ? torfhuette.t
      : traufeAbFussboden ? Math.max(2.2, traufeAbFussboden) / MASSSTAB.stauchung : (ebenen * METER_JE_EBENE) / MASSSTAB.stauchung;
    /** Geschosshöhe: mit LoD2 die echte Traufe gleichmässig geteilt, sonst 3 m. */
    const geschoss = echt2 ? h / ebenen : METER_JE_EBENE;

    /**
     * Sockel auf den tiefsten Punkt der **Wandlinie**, nicht der Ecken.
     *
     * Der Unterschied ist keine Feinheit: Bei 301 von 2.009 Häusern liegt das
     * Gelände zwischen zwei Ecken tiefer als an beiden Ecken, im Extrem 2,23 m
     * (`npm run aufsatz`). Genau dort steht die Wand auf nichts, und man sieht
     * unter dem Haus hindurch. Abgetastet wird alle 1,5 m — feiner als das
     * Mikrorelief Wellen schlägt.
     */
    let boden = Infinity, unterkante = Infinity, bergseits = -Infinity;
    for (let k = 0; k < p.length - 1; k++) {
      const [ax, az] = p[k], [bx, bz] = p[k + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
      for (let i = 0; i <= n; i++) {
        const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
        boden = Math.min(boden, terrain.hoeheAn(x, z));
        unterkante = Math.min(unterkante, terrain.tiefsteFlaeche(x, z));
        bergseits = Math.max(bergseits, terrain.tiefsteFlaeche(x, z));
      }
    }
    if (!Number.isFinite(boden)) continue;
    /**
     * **Ein Haus am Steilhang wird angehoben, bis die Traufe den Berg erreicht** (D162).
     *
     * Der Sockel sitzt auf dem **tiefsten** Punkt der Wandlinie. Das ist auf
     * ebenem Grund richtig und am Steilhang zu wenig: Steigt das Gelände über
     * die Grundrisslänge stärker als das Haus hoch ist, verschwindet es im Berg.
     * Gemessen über die Region ist das ein einziger Fall — ein 9 × 9 m grosses
     * Haus auf 75 % Neigung bei 1841,676, dessen First 1,12 m statt der
     * geforderten 1,5 m über dem bergseitigen Gelände stand. Ein Fall ist kein
     * Grund für eine Ausnahme, aber einer für eine Regel: Die Traufe erreicht
     * bergseits mindestens das Gelände, das Dach steht dann von selbst darüber.
     *
     * Talseitig trägt das eine Stützmauer — `fuss` bekommt die Hebung dazu,
     * sonst schwebt das Haus auf der Talseite genau um diesen Betrag (und W1b
     * meldete es sofort). Im Bestand ist das nichts Erfundenes: Ein Hanghaus
     * steht auf einem gemauerten Sockel, der talseitig aus dem Boden wächst.
     */
    if (schieberhaus) {
      // Eigene, an die beschädigte Rinne gebundene Feuchte. Das flächig
      // wiederholte Efeumuster des verlassenen Wohnhauses entfällt.
      // Der Bruchteil kennzeichnet den unregelmäßig ausgebesserten Industrieputz.
      stufeJetzt = 0; zielHausJetzt = false; alterungJetzt = .25; bewuchsWandJetzt = false;
      lokalerBodenkontakt = true;
      aoBoden = boden; aoTraufe = boden + schieberhaus.t;
      baueSchieberhaus(schieberhaus, zuWelt, boden, terrain.hoeheAn, quadNach, tri, WAND, DACH, markierePutz(ersteEcke), unterkante);
      continue;
    }
    if (platz) boden = platz.y + SCHWELLE_UEBER_PLANUM;
    const hebung = Math.max(0, bergseits - (boden + h));
    boden += hebung;
    // Vor der ersten Wand setzen — die Wände kommen vor dem Dach.
    aoBoden = boden; aoTraufe = boden + h;
    // Fundament: so weit unter den Sockel, wie das gezeichnete Gelände in der
    // Ferne wegfallen kann. Deckelt bei FUNDAMENT_MAX — ein Haus braucht keinen
    // 15 m tiefen Keller, den ohnehin niemand sieht. Plus die Hebung, siehe oben.
    // Auf einem Bauplatz (D740) gilt kein Deckel: der Fussboden liegt über dem tiefsten Punkt, und an Steilhängen blieb bis 4 m Luft.
    let fuss = boden - Math.min(platz ? Infinity : FUNDAMENT_MAX + hebung, Math.max(0, boden - unterkante));
    // Eine Mulde zwischen zwei Proben darf den Sockel nicht unterbrechen.
    // Nur das Fundament folgt dem Netz. Fußboden, Dach und Aufmaß der Sonderbauten bleiben fest.
    const nahboden = AUFNAHME.laeuft?.altbau ? undefined : terrain.oberflaeche;
    if (nahboden && terrain.tiefsteWand) for (let k = 1; k < p.length; k++) {
      const tief = terrain.tiefsteWand(...p[k - 1], ...p[k]);
      if (fuss - tief > .001) fuss = tief; // 1 mm Rechentoleranz wie bei der Kantenbilanz
    }

    /**
     * Orientierte Hülle statt achsparalleler.
     *
     * Bisher folgten die Wände dem Grundriss, Dach und Balkon aber der
     * achsparallelen Bounding Box. Nur 9 % der Grundrisse liegen achsnah, die
     * mittlere Drehung beträgt 27° — die Hülle war im Median **1,9-fach** so groß
     * wie das Haus, im Extremfall 4-fach. Dach und Haus waren buchstäblich zwei
     * verschiedene Körper: Der Deckel stand über, der First zeigte in die falsche
     * Richtung, und an den Ecken klaffte es (G-71).
     */
    const firstWinkel = dachWinkel ?? echt2?.w;
    let hu = orientierteHuelle(p, firstWinkel == null ? undefined : firstWinkel * Math.PI / 180);
    // D1751: Im Reihenhaus endet das Dach an der gemeinsamen Wand, statt über das Nachbarhaus zu ragen.
    const nebenan = REIHENDACH_AN && !amtlich && !hausReferenz
      ? nebenhaeuser(welt.gebaeude, zuWelt, p, traufhoehe(g, echt2)) : [];
    const stoesst = (h: Huelle, seite: number, giebel = true) => {
      if (!nebenan.length) return false;
      const w = seite < 0 ? (giebel ? h.minU : h.minV) : giebel ? h.maxU : h.maxV;
      return giebel ? anNachbarwand(h.welt(w, h.minV), h.welt(w, h.maxV), [h.cos * seite, h.sin * seite], nebenan)
        : anNachbarwand(h.welt(h.minU, w), h.welt(h.maxU, w), [-h.sin * seite, h.cos * seite], nebenan);
    };
    // Ein Walmdach fällt an beiden Enden ab, dort bleibt der einfache Dachkörper, wie er ist.
    const walmform = echt2?.d === 3200 || echt2?.d === 3300;
    // Höfe ab 380 m² behalten ihre Achse, an deren Maßen hängen Wohnteil, Tenne und Tore.
    const drehbar = !walmform && (hu.maxU - hu.minU) * (hu.maxV - hu.minV) < 380;
    // Ohne vermessenen First läuft er in einer Häuserreihe von Haus zu Haus, nicht quer dazu.
    const reihenfirst = drehbar && firstWinkel == null && !NUTZBAU.has(g.art) && hu.maxU - hu.minU <= 16
      && !stoesst(hu, -1) && !stoesst(hu, 1) && (stoesst(hu, -1, false) || stoesst(hu, 1, false));
    if (reihenfirst) hu = orientierteHuelle(p, hu.achse + Math.PI / 2);
    else if (firstWinkel != null && drehbar && (stoesst(hu, -1) || stoesst(hu, 1))) hu = orientierteHuelle(p, wandrichtung(p, hu.achse));
    const stossA = !walmform && stoesst(hu, -1), stossB = !walmform && stoesst(hu, 1);
    const { minU, maxU, minV, maxV } = hu;
    /** Punkt im Hüllensystem zurück nach Welt, mit Höhe. */
    const welt3 = (u: number, y: number, v: number): [number, number, number] => {
      const [x, z] = hu.welt(u, v);
      return [x, y, z];
    };

    const breite = maxU - minU, tiefe = maxV - minV;
    const klein = Math.min(breite, tiefe);
    if (klein < 1.5) continue;

    if (hochrunst) {
      stufeJetzt = 0; zielHausJetzt = false; alterungJetzt = .25; bewuchsWandJetzt = false;
      lokalerBodenkontakt = true;
      aoTraufe = boden + hochrunstTraufe;
      baueHochrunst(p, fuss, terrain.hoeheAn, quadNach);
      continue;
    }
    if (torfhuette) {
      stufeJetzt = 0;
      lokalerBodenkontakt = true;
      baueTorfhuette(torfhuette, p, zuWelt, boden, fuss, terrain.hoeheAn, quadNach, tri);
      continue;
    }

    /**
     * D289 Einfirsthof (Bauwelt D287): grosser, länglicher Grundriss (≈ 400–1.500 m², Länge/Breite 1,3–2,6), kein
     * Gewerbe, keine Garage. Wohnteil an einem Giebelende (≈ 42 % der Länge, Putz-EG, Holz-OG, Läden), daran unter
     * demselben First Tenne und Stall: ganz verbrettert über einem Bruchsteinsockel, Tennentor an der Traufseite.
     * Welches Ende wohnt, entscheidet der Würfel des Hauses — deterministisch, nicht gespeichert.
     */
    const flaeche = breite * tiefe;
    const einfirst = BAUWELT_AN && g.art !== 'garage' && g.art !== 'garages' && g.art !== 'industrial' && g.art !== 'warehouse'
      && flaeche >= 380 && flaeche <= 1600 && breite / tiefe >= 1.3 && breite / tiefe <= 2.6;
    // Eigener Würfel: `wuerfel()` hier zu ziehen, verschöbe die Folge und damit Bretter und Läden aller Häuser.
    const wohnVorn = einfirst ? wuerfelAus(p[0][1] + 7.3, p[0][0])() < 0.5 : true;
    // D289: Verfallsstufe — eigener Würfel (die Hausfolge bleibt unberührt).
    const mx0 = p.reduce((s0, q) => s0 + q[0], 0) / p.length, mz0 = p.reduce((s0, q) => s0 + q[1], 0) / p.length;
    const strasse = nutzung ? zuWelt(...nutzung.strasse) : null;
    const strassenAbstand = strasse ? Math.hypot(strasse[0] - mx0, strasse[1] - mz0) : 0;
    const strassenSeite = (nx: number, nz: number) => strasse && strassenAbstand > 0
      ? (nx * (strasse[0] - mx0) + nz * (strasse[1] - mz0)) / strassenAbstand : 0;
    const pflegeRadius = WELTLOOK_AN ? 25 : 150;
    const gepflegt = bewohnt.some(([bx, bz]) => (bx - mx0) ** 2 + (bz - mz0) ** 2 < pflegeRadius ** 2
      || WELTLOOK_AN && imPolygon([bx, bz], p));
    const alterSaat = wuerfelAus(mz0 + 3.7, mx0 - 1.1)();
    const stufe = !BAUWELT_AN || gepflegt ? 0 : alterSaat < (WELTVERFALL_AN ? .38 : .60) ? 1 : 2;
    stufeJetzt = g.fassade?.stufe !== undefined && BAUWELT_AN ? Math.min(2, g.fassade.stufe) : stufe;
    // Ein naher Enklavenbewohner pflegt nicht automatisch alle Nachbarhäuser.
    const hofVerfall = HOF_VERFALL_AN && referenzHaus;
    const ortsalterung = HOF_ORTSALTERUNG_AN && referenzen.some(({ mitte }) =>
      (mitte[0]-mx0) ** 2 + (mitte[1]-mz0) ** 2 <= 53 ** 2);
    if ((hofVerfall || ortsalterung) && g.fassade?.stufe === undefined) {
      const bewohntHier = bewohnt.some(([x,z]) => imPolygon([x,z], p));
      stufeJetzt = bewohntHier ? 0 : wuerfelAus(mz0 + 3.7, mx0 - 1.1)() < .33 ? 1 : 2;
    }
    if (milbingerHaus && g.fassade?.stufe === undefined) {
      const bewohntHier = bewohnt.some(([x, z]) => imPolygon([x, z], p));
      stufeJetzt = bewohntHier ? 0 : hausverfall?.stufe ?? (wuerfelAus(mz0 + 9.1, mx0 - 3.7)() < .54 ? 1 : 2);
    }
    if (nutzung) stufeJetzt = dachruine ? 2 : verwachsen ? 1 : 0;
    if (WELTVERFALL_AN && gepflegt && !nutzung && g.fassade?.stufe === undefined && !hausverfall?.profil) stufeJetzt = 0;
    if (HAUS_HEIL) stufeJetzt = 0;
    // Eigenständige Aufmaße, das Ortsprofil und alle vier Wände der Halle bleiben erhalten.
    const heute = dorfAn && !kirche && !referenzHaus && !HAUS_HEIL && g.art !== 'church' && g.art !== 'chapel';
    const dorfmass = heute && !g.fassade && !hausverfall?.profil && !schieberhaus
      && !(istMilbingerRegion(welt) && welt.gebaeude[dorf.muster.haus]?.punkte === g.punkte) ? dorf.wohnhaus : undefined;
    const altstufe = stufeJetzt;
    const zeit = heute ? bauzeit({ art: g.art, breite, tiefe, flaeche: Math.abs(umlauf)/2, traufe: echt2?.t ?? h,
      first: echt2?.f, dach: echt2?.d, holzlaube: g.fassade?.hochlaube }, glutHash(mx0, 62.4, mz0)) : undefined;
    const stil = zeit && !g.fassade && !profil ? dorf.epochen[zeit] : undefined;
    const modern = stil && zeit !== 'hof' ? stil : undefined;
    if (stil) WAND.set(stil.putz).multiplyScalar(.89 + .18 * glutHash(mx0, 42.6, mz0));
    const musterblock = !!modern && heute && istMilbingerRegion(welt) && welt.gebaeude[dorf.muster.block]?.punkte === g.punkte;
    // Messlauf ohne Blockdetails. Die Außenhaut bleibt dann im normalen Hausnetz.
    const ohneBlock = musterblock && dorfmessAus('block');
    const block: Blockhaut | undefined = musterblock && !ohneBlock && aufnahme?.blockputz && aufnahme.gruppen
      ? { position:[], uv:[], nass:[], ranken:[], straeucher:[], boden:nahboden??terrain.hoeheAn } : undefined;
    const kalk = !!dorfmass && !musterblock;
    dorfkalkJetzt=kalk;
    // Das Giebelhaus von ort-2 behält sein eigenes Profil. Nur der
    // aufgesetzte Bewuchs wird wie an den übrigen Holzwänden beleuchtet.
    dorfrankenJetzt=kalk || (heute && !!hausverfall?.profil);
    if (kalk) WAND.set(dorf.kalk.warmgrau).lerp(new THREE.Color(dorf.kalk.sand),glutHash(mx0,56.9,mz0))
      .multiplyScalar(.92+.12*glutHash(mx0,42.6,mz0));
    if (musterblock) WAND.set('#918575');
    // Nur die drei Putzbauten hinter der Zufahrt. Amtliche Steckbriefe haben Vorrang.
    if (stil && istMilbingerRegion(welt) && dorf.muster.altputz.haeuser.some(i=>welt.gebaeude[i]?.punkte===g.punkte))
      WAND.set(dorf.muster.altputz.ton).multiplyScalar(.92+.12*glutHash(mx0,42.6,mz0));
    const fensterton = modern ? new THREE.Color(musterblock ? '#786854' : modern.rahmen) : undefined;
    const teile: Dorfteil[] | undefined = heute && !ohneBlock && aufnahme?.gruppen ? [] : undefined;
    const efeu: Giebelwuchs | undefined = DORFEFEU_AN && hausverfall?.index===dorf.wuchs.giebelefeu.haus
      ? {karten:[],nah:new Set(),waende:[]} : undefined;
    const deckung: Deckfeld[] | undefined = teile ? [] : undefined;
    const stellen:Putzstelle[]|undefined=kalk && teile ? [] : undefined;
    if (teile) aufnahme?.gruppen?.push({ x: mx0, z: mz0, radius: Math.hypot(breite,tiefe)/2, teile, deckung, block,
      ...(dorfrankenJetzt ? {ranklaub:true} : {}), ...(stellen ? {putz:stellen} : {}), ...(efeu ? {efeu} : {}) });
    let wohnblock=false, pflegeabstand=0;
    if (heute) {
      const abstand = bewohnt.reduce((d,[x,z]) => Math.min(d, imPolygon([x,z],p) ? 0 : Math.hypot(x-mx0,z-mz0)), Infinity);
      pflegeabstand=abstand;
      stufeJetzt = Math.min(2, dorfstufe(abstand, glutHash(mx0, 64.8, mz0), alterSaat, g.fassade?.stufe));
      wohnblock = !!modern && !nutzung && !einfirst && aufgegebenerBlock(g.art,Math.abs(umlauf)/2,ebenen,abstand);
      if (wohnblock) stufeJetzt=2;
      dachruine &&= stufeJetzt === 2;
      verwachsen &&= stufeJetzt === 1;
    }
    const weltAltert = WELTVERFALL_AN && BAUWELT_AN && stufeJetzt > 0 && !nutzung
      && !referenzHaus && !hausverfall?.profil && !ortsalterung;
    const weltVerfallen = weltAltert && stufeJetzt === 2;
    const kollapsHaus = KOLLAPS_AN && weltVerfallen && !gepflegt && !torfhuette && hauptkoerper !== false
      && !hausverfall && (echt2?.koerper?.length ?? 0) <= 1 && !echt2?.teile?.length;
    // Aufgegebene Nebengebäude, Schuppen und Wohnhäuser altern verschieden.
    // Den Bestand an räumlichem Efeu halten; zusätzliche Verfallsstufen bleiben im selben Material.
    const ortsRuine = WELTLOOK_AN && stufeJetzt === 2 && !nutzung
      && (!weltAltert || alterSaat >= .60 || g.fassade?.stufe === 2)
      && wuerfelAus(mx0 + 24.7, mz0 - 12.1)() < .18;
    const bauSchaden = hofVerfall || ortsRuine ? stufeJetzt : 0;
    // Die gezeichnete Spur gehört zur freiliegenden Nordecke von Haus 308 und dessen Satteldach.
    const kurvenHaus = HOF_RANKE_AN && bauSchaden === 2 && hausReferenz?.gebaeudeIndex === 308 && p.length === 5
      && Math.hypot(p[1][0] - 1425.85, p[1][1] - 408.90) < .15
      && echt2?.d === 3100 && breite >= 6 && echt2.f - echt2.t >= .35;
    const ruinenHaus = HOF_RUINE_AN && kurvenHaus;
    const einsturzspur = HOF_EINSTURZ_AN && ruinenHaus;
    zielHausJetzt = HOF_ZIEL_AN && einsturzspur;
    const zielHaus = zielHausJetzt;
    const dachbruchHaus = HOF_DACHBRUCH_AN && zielHaus;
    const zieltreueHaus = HOF_ZIELTREUE_AN && dachbruchHaus;
    const verlaufHaus = HOF_VERFALLVERLAUF_AN && zieltreueHaus;
    const dachsilhouette = HOF_SILHOUETTE_AN && verlaufHaus;
    const grundalter = ortsalterung || nutzung || heute ? bestimmeBaualterung(stufeJetzt, bergseits - unterkante, klein,
      NUTZBAU.has(g.art) || ebenen === 1, wuerfelAus(mx0 + 21.3,mz0 - 19.5)) : null;
    const ortsprofil = grundalter && nutzung && (!heute || stufeJetzt === altstufe) ? altereNachNutzung(nutzung.zustand, grundalter, klein) : grundalter;
    // Der Weltshader decodiert Stufe + 0,5. Gepackte Feuchte ist dem Hofshader vorbehalten.
    alterungJetzt = heute ? (WELTVERFALL_AN ? .5 : 0) : ortsprofil ? packeBaualterung(ortsprofil) + (nutzung ? 16 : 0) : weltAltert ? .5 : 0;
    const stark = kalk && stufeJetzt===2 && glutHash(mx0,93.71,mz0)<dorf.kalk.stark;
    if(kalk && hauptkoerper!==false) aufnahme?.kalk?.(stark);
    const bewohntHaus = stufeJetzt === 0;
    // D1859: nur die gewöhnlichen Häuser des Generators. Freigegebene Vorlagen bleiben ganz, auch ihr Antritt.
    const bleibt = HAUSFUSS_AN && istMilbingerRegion(welt) && HAUSFUSS.ausgenommen.some(i => welt.gebaeude[i]?.punkte === (umriss ?? g.punkte));
    const wieGebaut = HAUSFUSS_AN && !bleibt && kalk && !!zeit, zugangNeu = HAUSZUGANG_AN && !bleibt;
    const fussluecken: ([number, number] | undefined)[] = [], grasfrei: (readonly [number, number])[][] = [];
    const melde = (e: readonly (readonly [number, number, number])[]) => { aufnahme?.tritt?.(e); grasfrei.push(e.map(q => [q[0], q[2]] as const)); };
    // Das Haus teilt sich das Alter. Erst nach Wahl des Dachkörpers
    // ist klar, welche Triebe die Traufe überschreiten dürfen.
    const wildwaende:Efeuwand[] | undefined = WILDWUCHS_AN && !bewohntHaus && pflegeabstand>=wild.pflegeM &&
      teile && !dorfmessAus('ranken') ? [] : undefined;
    const werkstatt = !!modern && bewohntHaus && g.art === 'garage' && breite >= dorf.werkstatt.breiteAbM && klein >= dorf.werkstatt.tiefeAbM;
    const geflickt = werkstatt || heute && bewohntHaus && glutHash(mx0, 16.8, mz0) < dorf.flicken;
    const grund = nahboden ?? terrain.hoeheAn;
    const frei = (x: number, z: number) => !imPolygon([x,z],p) && !aufnahme?.amWeg?.(x,z)
      && !bewohnt.some(([a,b]) => (x-a)**2+(z-b)**2 < 3**2) && !tuerUmfeld.some(r => imPolygon([x,z],r));
    let beet = false;
    let rankwand: Parameters<typeof dorfRanke>[1] | undefined;
    let rang = 0;
    const balkonranken: Parameters<typeof dorfRanke>[1][] = [];
    const solar = werkstatt || !!stil && glutHash(mx0, 29.8, mz0) < stil.solar;
    const schuessel = wohnblock || !werkstatt && !!stil && glutHash(mx0, 29.9, mz0) < stil.schuessel;
    const meldeStufe = (wert: number) => { if (hauptkoerper !== false) aufnahme?.zustand?.(wert); };
    if (kirche) {
      meldeStufe(stufeJetzt);
      aoTraufe = boden + kirche.schiff.wand;
      baueKirche(kirche, g.punkte.map(([lat, lon]) => zuWelt(lat, lon)), fuss, boden, kirchenhoehe - (platz?.ueberTiefstem ?? 0),
        terrain.hoeheAn, quadNach, { wand: WAND, dach: DACH, helm: ALTE_SCHINDEL, sockel: SOCKEL, glas: FENSTER, holz: TUER, stein: SICHTBETON });
      faerbeFassade(g.fassade, ersteEcke);
      continue;
    }
    const wohnGrenze = wohnVorn ? minU + breite * 0.42 : maxU - breite * 0.42;
    /** Liegt ein Weltpunkt im Wirtschaftsteil (Tenne/Stall)? */
    const imStall = (x: number, z: number) => {
      if (!einfirst) return false;
      const u = x * hu.cos + z * hu.sin;
      return wohnVorn ? u > wohnGrenze : u < wohnGrenze;
    };

    /**
     * Wo die Haustür sitzt: an der längsten Wand, mittig.
     *
     * Kein Zufall und keine Heuristik über den nächsten Weg — die längste Wand ist
     * bei einem Alpenhaus die Traufseite, und dort liegt der Eingang. Eine Garage
     * bekommt statt der Tür ein Tor: 2,6 m breit, weil ein 1,05 m breiter Eingang
     * an einer Garage sofort als Fehler auffällt.
     */
    let tuerWand = referenzHaus ? -1 : 0, tuerEignung = 0;
    // D759: Der Eingang liegt an der Seite, an der man ankommt. Das wiegt 28 m Wandlänge auf, wie bei den instandgesetzten Häusern.
    const ankunft = HAUSAUSBAU_AN && !referenzHaus && !nutzung && !profil ? naechsteStrasse(welt.wege, zuWelt, mx0, mz0) : null;
    const ankunftWeite = ankunft ? Math.hypot(ankunft[0] - mx0, ankunft[1] - mz0) : 0;
    for (let k = 0; k < p.length - 1; k++) {
      const l = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
      const front = referenzHaus ? ((p[k+1][1]-p[k][1])*hausReferenz!.vorne[0] - (p[k+1][0]-p[k][0])*hausReferenz!.vorne[1]) / l : 1;
      const e = hausReferenz?.eingang;
      const aufWand = e === undefined || (e !== null && Math.abs(((e[0]-p[k][0])*(p[k+1][1]-p[k][1])-(e[1]-p[k][1])*(p[k+1][0]-p[k][0]))/l)<.03);
      const eignung = reparatur && l > 2.5
        ? l + 28 * strassenSeite((p[k+1][1]-p[k][1])/l, -(p[k+1][0]-p[k][0])/l)
        : ankunft && ankunftWeite > 1 && l > 3
          ? l + 28 * ((p[k+1][1]-p[k][1]) * (ankunft[0]-mx0) - (p[k+1][0]-p[k][0]) * (ankunft[1]-mz0)) / (l * ankunftWeite) : l;
      if (profil && l > 2.4 && Math.hypot((p[k][0]+p[k+1][0])*.5-profil.zugang[0],(p[k][1]+p[k+1][1])*.5-profil.zugang[1]) < .65) {
        tuerWand = k;
        break;
      }
      if (aufWand && front > 0.9 && eignung > tuerEignung) { tuerEignung = eignung; tuerWand = k; }
    }
    const garage = g.art === 'garage' || g.art === 'carport';
    // Flache geschlossene Einzelgaragen können als Betonfertigteile gealtert sein.
    // Ohne Werkstoffaufnahme bleibt die Auswahl eine lokale Rekonstruktion.
    const fertigarage = !heute && weltAltert && g.art === 'garage' && ebenen === 1 && !g.fassade
      && (echt2 ? echt2.d === 1000 : klein < 5.2) && glutHash(mx0,15.3,mz0) < .68;
    const halle = werkstatt && istMilbingerRegion(welt) && welt.gebaeude[dorf.muster.haus]?.punkte === g.punkte
      ? dorf.muster.torwand : undefined;
    const tuerBreite = halle?.torBreiteM ?? (garage ? 2.6 : dorfmass?.tuerBreiteM ?? 1.05);
    // Oberkante ab Baukörper, die lichte Höhe beginnt 2 cm darüber.
    const tuerHoehe = halle ? halle.torHoeheM + .02 : garage ? 2.3 : dorfmass ? .02 + dorfmass.tuerHoeheM : 2.1;
    // Annahme für niedrige Nebenbauten: 16 cm tragender Sturz, darüber beginnt die Traufe.
    const sturzM = dorfmass && !garage ? .16 : .30;
    const alteTuerwand = tuerWand;
    if (WELTLOOK_AN && !garage && !referenzHaus && !profil && !g.fassade && !nutzung
      && !torfhuette && !hochrunst && !ruinenHaus && g.art !== 'church' && g.art !== 'chapel'
      && g.art !== 'roof' && g.art !== 'greenhouse') {
      tuerWand = bessererTuereingang(p, tuerWand, tuerBreite, boden+.02, terrain.hoeheAn, imStall, platz ? .32 : undefined);
    }
    // Das 2-m-Dreiecksnetz kann am Türantritt höher sein als das stetige Planum.
    // Bei verschütteten oder über drei Stufen hohen Eingängen eine ebene Seite suchen.
    if (nahboden && platz && !referenzHaus && !profil && !g.fassade && !nutzung && tuerWand >= 0)
      tuerWand = bessererTuereingang(p, tuerWand, tuerBreite, boden + .02, nahboden, imStall,
        garage ? Infinity : .45, garage ? 0 : Math.max(0, h - tuerHoehe - sturzM));

    if (dorfmass && !garage && tuerWand >= 0) {
      // Bei Doppel- und Reihenhäusern kann eine Wand gemeinsam genutzt sein.
      // Nur dann die Hausseite wechseln. Die maßgebliche Sperre ist der Spielgrundriss.
      const { kollision } = ladeUmfeld();
      tuerWand = freieTuerwand(p, tuerWand, tuerBreite, boden+.02, grund, imStall, (x,z) => {
        const [u,v] = kollision.schiebeRaus(x,z);
        return Math.hypot(u-x,v-z) > .001;
      });
    }

    /**
     * Was ein **Wohnhaus** ist — und damit Läden, Geranien, Vordach und
     * Holzstapel bekommt. Nicht die Halle, nicht der Stall, nicht die Garage,
     * und nichts über 16 m Spannweite oder 26 m Länge: Fensterläden an einem
     * 40-m-Werk sind kein Detail, sondern ein Fehler, und sie kosten dort 500
     * Dreiecke. Gemessen: Das 28 × 18 m grosse Dreigeschossige hätte mit
     * Läden 1.514 Dreiecke, über dem Deckel (D111).
     */
    // Und höchstens drei Ebenen: Ein Viergeschossiges mit Läden an 68 Fenstern
    // kam auf 1.502 Dreiecke — zwei über dem Deckel — und ist im Bestand ein
    // Wohnblock, kein Bauernhaus.
    const wohnhaus = (!garage && !NUTZBAU.has(g.art) && klein <= 16 && breite <= 26 && ebenen <= 3) || einfirst;
    // D759: Auch die großen Häuser im Ort (Wirt, Pfarrhof, Geschäftshaus) tragen Läden und Fensterbänke.
    const ortshaus = HAUSAUSBAU_AN && !wohnhaus && !garage && !NUTZBAU.has(g.art) && g.art !== 'church' && g.art !== 'chapel'
      && fluegeltiefe(p) <= 27 && ebenen <= 4;
    // D759: Etwa sechs von zehn mehrgeschossigen Häusern mit genug Dachvorsprung tragen eine Laube an der Eingangsseite.
    const schaulaubeTiefe = !modern && HAUSAUSBAU_AN && (wohnhaus || ortshaus) && !referenzHaus && !ruinenHaus && !profil && ebenen >= 2
      && glutHash(mx0, 7.67, mz0) < .6 ? laubentiefe(Math.min(1.4, .3 + klein * .08)) : 0;
    let schaulaubeSteht = false;
    const ladenton = HAUSAUSBAU_AN && !g.fassade?.laeden ? ladenanstrich(glutHash(mx0, 7.59, mz0)) : LADEN;
    // Nach Jahrzehnten bleibt bei einem Teil der aufgegebenen Mauerwerksbauten
    // nur die tragende Hülle. Fenster, Innenkante und Schutt liegen im selben Netz.
    const schale = !wohnblock && ((heute && g.fassade?.stufe === 3) || (kollapsHaus && (!heute || (altstufe === 2 && !g.fassade)) && !garage && g.art !== 'roof' && g.art !== 'greenhouse' && ebenen <= 3 && p.length <= 18
      && klein >= 3.8 && breite <= 25 && glutHash(mx0 + 41.1, 21.3, mz0 - .2) < .16));
    if (schale) {
      const punkte = p.slice(0, -1).filter(([x, z], i) => Math.hypot(x - p[i+1][0], z - p[i+1][1]) >= .15);
      if (punkte.length >= 3) {
        const kanten = punkte.map(([x, z], i) => {
          const [px, pz] = punkte[(i + 1) % punkte.length];
          const l = Math.hypot(px - x, pz - z);
          return [(pz - z) / l, (x - px) / l, l] as const;
        });
        const innen = punkte.map(([x, z], i): [number, number] => {
          const [nx, nz] = kanten[i], [vx, vz] = kanten[(i + kanten.length - 1) % kanten.length];
          const d = .38 / Math.max(.65, 1 + nx * vx + nz * vz);
          return [x - d * (nx + vx), z - d * (nz + vz)];
        });
        const innenRing = [...innen, innen[0]];
        if (innen.every(([x, z], i) => (x === punkte[i][0] && z === punkte[i][1]) || imPolygon([x,z], p))
          && innenRing.slice(1).every(([x,z], i) => imPolygon([(x+innen[i][0])*.5, (z+innen[i][1])*.5], p))) {
          const resthoehe = Math.min(h, Math.max(2.4, geschoss * (ebenen >= 3 ? 1.64 : 1.13)));
          const bruch = punkte.map(([x,z]) => resthoehe * (.46 + .50 * glutHash(x, 19.7, z)));
          stufeJetzt = 2;
          aoTraufe = Infinity;
          for (let k = 0; k < punkte.length; k++) {
            const j = (k + 1) % punkte.length;
            const [nx,nz,l] = kanten[k], aussen = [nx,0,nz] as const, innenNormal = [-nx,0,-nz] as const;
            const P = (ring: [number,number][], t: number, y: number): [number,number,number] => [
              THREE.MathUtils.lerp(ring[k][0], ring[j][0], t), y, THREE.MathUtils.lerp(ring[k][1], ring[j][1], t),
            ];
            const oben = (t: number) => boden + THREE.MathUtils.lerp(bruch[k],bruch[j],t)
              - (t === 0 || t === 1 ? 0 : .18 + .52 * glutHash(punkte[k][0] + t*l, 29.7, punkte[k][1]));
            const y0 = boden + .84, y1 = boden + 1.95;
            const seitenteile = Math.min(7, Math.ceil(l / 1.35));
            const teilung = Array.from({length: seitenteile + 1}, (_, i) => i / seitenteile);
            const von = .43 - .45/l, bis = .43 + .45/l;
            const oeffnung = wohnhaus && l > 4.5
              && [von,bis,...teilung.filter(t => t > von && t < bis)].every(t => oben(t) > y1 + .12)
              && glutHash(punkte[k][0],3.7,punkte[k][1]) < .79;
            if (oeffnung) teilung.push(von,bis);
            teilung.sort((a,b) => a-b);
            const stein = (a: number,b: number,ay: number,by: number,ah: number,bh: number) => {
              quadNach(P(punkte,a,ay),P(punkte,b,by),P(punkte,b,bh),P(punkte,a,ah),RUINEN_MAUER,aussen);
              quadNach(P(innen,a,ay),P(innen,b,by),P(innen,b,bh),P(innen,a,ah),RUINEN_FUELLUNG,innenNormal);
            };
            for (let i=0; i+1<teilung.length; i++) {
              const a=teilung[i], b=teilung[i+1], ha=oben(a), hb=oben(b);
              if (oeffnung && a >= von && b <= bis) {
                stein(a,b,fuss,fuss,y0,y0);
                stein(a,b,y1,y1,ha,hb);
                quadNach(P(punkte,a,y0),P(punkte,b,y0),P(innen,b,y0),P(innen,a,y0),RUINEN_FUELLUNG,[0,1,0]);
                quadNach(P(punkte,a,y1),P(punkte,b,y1),P(innen,b,y1),P(innen,a,y1),RUINEN_FUELLUNG,[0,-1,0]);
              } else stein(a,b,fuss,fuss,ha,hb);
              quadNach(P(punkte,a,ha),P(punkte,b,hb),P(innen,b,hb),P(innen,a,ha),RUINEN_FUELLUNG,[0,1,0]);
              const block = glutHash(punkte[k][0]+i,ha,punkte[k][1]);
              if (WELTLOOK_AN && (b-a)*l > .63 && block > .36) {
                // In der letzten Schar sind nur einzelne Binder stehen geblieben.
                // Ihre Lagerfläche folgt der schon gebauten Bruchkante.
                const t = a+(b-a)*(.10+.26*block);
                const u = Math.min(b-(b-a)*.06,t+(.26+.21*block)/l);
                const y = (v: number) => ha+(hb-ha)*(v-a)/(b-a);
                const hub = .095+.14*block;
                const f0 = P(punkte,t,y(t)-.014), f1 = P(punkte,u,y(u)-.014);
                const k0 = P(punkte,t+.027/l,y(t)+hub), k1 = P(punkte,u-.046/l,y(u)+hub*.68);
                const r0 = P(innen,t+.06/l,y(t)+hub*.65), r1 = P(innen,u-.008/l,y(u)+hub*.74);
                const b0 = P(innen,t,y(t)-.014), b1 = P(innen,u,y(u)-.014);
                quadNach(f0,f1,k1,k0,RUINEN_MAUER,aussen);
                quadNach(k0,k1,r1,r0,RUINEN_FUELLUNG,[0,1,0]);
                quadNach(b0,b1,r1,r0,RUINEN_MAUER,innenNormal);
                quadNach(f0,k0,r0,b0,RUINEN_FUELLUNG,[nz,0,-nx]);
                quadNach(f1,k1,r1,b1,RUINEN_FUELLUNG,[-nz,0,nx]);
              }
            }
            if (oeffnung) for (const [t, s] of [[von,1],[bis,-1]] as const) {
              quadNach(P(punkte,t,y0),P(punkte,t,y1),P(innen,t,y1),P(innen,t,y0),RUINEN_FUELLUNG,[-nz*s,0,nx*s]);
            }
            if (k === tuerWand && l > 3.2) {
              baueHausbewuchs(tri,punkte[k],punkte[j],[nx,nz],terrain.hoeheAn,
                boden + Math.max(.47, Math.min(bruch[k],bruch[j]) - .8),1,
                Math.floor(glutHash(punkte[k][0],boden,punkte[k][1])*0x7fffffff),null,WANDRANKE);
            }
          }
          const flaeche = innen.map(([x,z]): [number,number,number] => [x, Math.max(boden-.12,terrain.hoeheAn(x,z)+.08), z]);
          const trianguliert = THREE.ShapeUtils.triangulateShape(innen.map(([x,z]) => new THREE.Vector2(x,z)), []);
          for (const [a,b,c] of trianguliert) quadNach(flaeche[a],flaeche[b],flaeche[c],flaeche[a],RUINEN_FUELLUNG,[0,1,0]);
          const ablage = trianguliert.find(([a,b,c]) => Math.hypot(flaeche[a][0]-flaeche[b][0],flaeche[a][2]-flaeche[b][2]) >= 2.4
            && Math.hypot(flaeche[a][0]-flaeche[c][0],flaeche[a][2]-flaeche[c][2]) >= 2.4);
          if (ablage) {
            const [a,b,c] = ablage.map(i => flaeche[i]);
            const P = (u: number,v: number,h: number): [number,number,number] => [
              a[0]+(b[0]-a[0])*u+(c[0]-a[0])*v, a[1]+(b[1]-a[1])*u+(c[1]-a[1])*v+h, a[2]+(b[2]-a[2])*u+(c[2]-a[2])*v,
            ];
            const saat = Math.floor(glutHash(mx0,15.7,mz0)*0x7fffffff);
            if (teile) dorfGehoelz(teile, { wurzel: P(.32,.33,0), frei: 0, saat, feuchte: ortsprofil!.feuchte });
            baueBruchholz(tri,P(.13,.14,.15),P(.55,.27,.25),.15,.18,saat,true,true);
            baueBruchholz(tri,P(.29,.10,.27),P(.18,.61,.12),.12,.15,saat+13,true,true);
          }
          meldeStufe(3);
          continue;
        }
      }
    }
    meldeStufe(stufeJetzt);
    // Nur prozedurale Einzelhäuser mit bestehendem Eingang. Freiliegende
    // Fenster und eine passende Schwelle müssen zum selben Geschoss gehören.
    if (WELTLOOK_AN && wohnhaus && !einfirst && !milbingerHaus && !amtlich
      && !referenzHaus && !nutzung && !g.fassade && !ruinenHaus && !schale
      && g.art !== 'church' && g.art !== 'chapel' && tuerWand >= 0) {
      const spielraum = FUNDAMENT_MAX + hebung - (boden - fuss);
      const versatz = hebungAmHaussitz(p[tuerWand], p[tuerWand + 1], tuerBreite, boden + .02, spielraum,
        terrain.hoeheAn, terrain.tiefsteFlaeche, (x, z, abstand) => {
          const { kollision, wasser } = ladeUmfeld();
          if (wasser.tiefeAn(x, z) > 0 || imPolygon([x, z], p)) return false;
          // Der Türanschlag liegt näher an der Wand als der Spielerradius.
          if (abstand < .42) return true;
          const [fx, fz] = kollision.schiebeRaus(x, z);
          return Math.hypot(fx - x, fz - z) < .001;
        });
      if (versatz > 0 && trockenerHausrand(p, ladeUmfeld().wasser.tiefeAn)) {
        boden += versatz;
        aoBoden = boden;
        aoTraufe = boden + h;
      }
    }
    HAUSSITZPROBE.liste?.push({ haus: g, art: 'haus', x: mx0, z: mz0, nx: 0, nz: 0, halb: 0, y: boden, traufe: h, ebenen, geschoss, fuss });
    /** Umfang des Grundrisses — die Brettbreite wächst damit, siehe `bretterwand`. */
    let umfang = 0;
    for (let k = 0; k < p.length - 1; k++) umfang += Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);

    /**
     * Bretterschalung: senkrechte Bretter, 0,5 m breit, jedes in einem eigenen
     * Ton — das Obergeschoss war bisher **eine** Fläche in `SCHALUNG`, und eine
     * Fläche in einer Farbe ist genau das, was die Stilreferenz nie zeigt
     * (D112). Nachbarbretter bekommen nie denselben Ton. **Budget je Haus,
     * nicht je Wand:** Die Brettbreite ist 0,5 m, wächst aber so, dass ein
     * Haus höchstens 60 Bretter trägt — ein 30-Ecken-Werk mit 270 m Umfang
     * hätte sonst 540 Bretter und 2.188 Dreiecke, über dem Deckel (D111).
     * Nur an Wohnhäusern; eine Halle ist im Bestand Blech, nicht Lärche.
     */
    // D296: Rechteckige Wandfelder nur an realen Fensteröffnungen unterteilen.
    // Gilt auch für einzelne Bretter; die vorhandenen Farbtöne bleiben erhalten.
    let wandLoch: { u0: number; u1: number; y0: number; y1: number }[] = [];
    let wandStart: [number, number] = [0, 0], wandRichtung: [number, number] = [1, 0];
    const wandFeld = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, farbe: THREE.Color, versatz = 0, aussparungen = wandLoch, zeichne = quad) => {
      if (!aussparungen.length && !versatz) { zeichne([ax,y0,az], [bx,y0,bz], [bx,y1,bz], [ax,y1,az], farbe); return; }
      const uA = (ax - wandStart[0]) * wandRichtung[0] + (az - wandStart[1]) * wandRichtung[1];
      const uB = (bx - wandStart[0]) * wandRichtung[0] + (bz - wandStart[1]) * wandRichtung[1];
      const relevant = aussparungen.filter(l => l.u1 > uA && l.u0 < uB && l.y1 > y0 && l.y0 < y1);
      const ys = [...new Set([y0, y1, ...relevant.flatMap(l => [Math.max(y0,l.y0), Math.min(y1,l.y1)])])].sort((a,b) => a-b);
      const P = (u: number, y: number): [number, number, number] => [wandStart[0] + wandRichtung[0]*u + wandRichtung[1]*versatz, y, wandStart[1] + wandRichtung[1]*u - wandRichtung[0]*versatz];
      // Pro Höhenband nur die geschlossenen Abschnitte bauen. Ein kartesisches
      // Raster würde Fensterkanten durch die gesamte Wand fortsetzen und viel
      // unnötige Geometrie erzeugen, besonders zwischen den Geschossen.
      for (let j = 0; j < ys.length - 1; j++) {
        const y = (ys[j] + ys[j + 1]) * 0.5;
        const loecher = relevant.filter(l => y > l.y0 && y < l.y1).sort((a, b) => a.u0 - b.u0);
        const streifen = (von: number, bis: number) => {
          if (bis - von < 1e-6 || ys[j + 1] - ys[j] < 1e-6) return;
          zeichne(P(von, ys[j]), P(bis, ys[j]), P(bis, ys[j + 1]), P(von, ys[j + 1]), farbe);
        };
        let rand = uA;
        for (const loch of loecher) {
          streifen(rand, Math.min(uB, loch.u0));
          rand = Math.max(rand, Math.min(uB, loch.u1));
        }
        streifen(rand, uB);
      }
    };
    // Der Wohntrakt einiger alter Höfe ist ein liegender Blockbau. Der Stall bleibt verschalt.
    const blockhaus = weltAltert && wohnhaus && ebenen >= 2 && !amtlich && !g.fassade
      && (einfirst || (klein > 5.5 && glutHash(mx0 + 2.8, 77.3, mz0) < .57));
    const brettBreite = Math.max(0.5, umfang / 60);
    const bretterwand = (x1: number, z1: number, x2: number, z2: number, y0: number, y1: number, eingebrochen = false,
      putzbruch?: (t: number) => number, spalt?: { von: number; bis: number; saat: number }) => {
      const l = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(1, Math.round(l / brettBreite));
      const nx = (z2-z1)/l, nz = -(x2-x1)/l;
      let ton = Math.floor(wuerfel() * 5);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        ton = (ton + 1 + Math.floor(wuerfel() * 4)) % 5;
        const ax=x1+(x2-x1)*t0, az=z1+(z2-z1)*t0, bx=x1+(x2-x1)*t1, bz=z1+(z2-z1)*t1;
        const mitte = (t0+t1)*.5;
        if (spalt && t1 > spalt.von && t0 < spalt.bis && (putzbruch || 'eckbruch' in spalt)) {
          const a = Math.max(t0,spalt.von), b = Math.min(t1,spalt.bis);
          const breite = spalt.bis-spalt.von;
          const P = (t: number,y: number,v: number): [number,number,number] => {
            const q = spalt.von+t*breite;
            return [x1+(x2-x1)*q+nx*v,y,z1+(z2-z1)*q+nz*v];
          };
          if (a-t0 > 1e-5) wandFeld(ax,az,x1+(x2-x1)*a,z1+(z2-z1)*a,y0,y1,SCHALUNG_TOENE[ton]);
          if (t1-b > 1e-5) wandFeld(x1+(x2-x1)*b,z1+(z2-z1)*b,bx,bz,y0,y1,SCHALUNG_TOENE[ton]);
          if ((b-a)*l > .02) baueSchalungsriss(tri,quadNach,P,(a-spalt.von)/breite,(b-spalt.von)/breite,
            y0,y1,[(x2-x1)/l,0,(z2-z1)/l],[nx,0,nz],SCHALUNG_TOENE[ton],spalt.saat+i,(t)=>putzbruch?.(spalt.von+t*breite) ?? 0);
        } else if (!spalt && putzbruch && mitte > .14 && mitte < .86) {
          const P = (t: number, y: number, v: number): [number, number, number] => [x1+(x2-x1)*t+nx*v,y,z1+(z2-z1)*t+nz*v];
          baueSchalungsriss(tri,quadNach,P,t0,t1,y0,y1,[(x2-x1)/l,0,(z2-z1)/l],[nx,0,nz],SCHALUNG_TOENE[ton],i,putzbruch);
        } else if (eingebrochen && mitte > .19 && mitte < .74) {
          // Gebrochene Brettenden tragen noch die Stärke der verwitterten Schalung.
          const h0 = y0 + (dachbruchHaus ? .23 + [0,.15,.08,.31,.23,.46,.32][i%7]
            : .39 + [0,.43,.12,.61,.26,.96,.57][i%7]);
          const h1 = h0 + (i%2 ? .12 : -.19);
          const a: [number, number, number] = [ax,h0,az], b: [number, number, number] = [bx,h1,bz];
          const innen = ([x,y,z]: [number, number, number]): [number, number, number] => [x-nx*.11,y,z-nz*.11];
          quad([ax,y0,az],[bx,y0,bz],b,a,SCHALUNG_TOENE[ton]);
          quadNach(a,b,innen(b),innen(a),RAHMEN,[0,1,0]);
          quadNach(a,innen(a),innen([ax,y0,az]),[ax,y0,az],TUER,[-(x2-x1),0,-(z2-z1)]);
          quadNach(b,[bx,y0,bz],innen([bx,y0,bz]),innen(b),TUER,[x2-x1,0,z2-z1]);
        } else if (weltAltert && i%4 === ton%4 && l/n < 1.4 && y1-y0 > .7 && !wandLoch.some(
          loch => loch.u1 > t0*l && loch.u0 < t1*l && loch.y1 > y0 && loch.y0 < y1)) {
          // Ein verzogenes Brett in der geschlossenen Schalung. Nur der äußere
          // Halbstreifen wölbt sich, beide Anschlüsse bleiben am gemeinsamen Holz.
          const lage=.23+.08*(ton%3), hub=.012+.007*ton;
          const qx=ax+(bx-ax)*lage, qz=az+(bz-az)*lage;
          const q0:[number,number,number]=[qx+nx*hub*.31,y0,qz+nz*hub*.31];
          const q1:[number,number,number]=[qx+nx*hub,y1,qz+nz*hub];
          quad([ax,y0,az],q0,q1,[ax,y1,az],SCHALUNG_TOENE[ton]);
          quad(q0,[bx,y0,bz],[bx,y1,bz],q1,SCHALUNG_TOENE[ton]);
        } else wandFeld(ax,az,bx,bz,y0,y1,SCHALUNG_TOENE[ton]);
      }
    };

    /**
     * Ab welcher Höhe die Wand **Holz** ist.
     *
     * Der oberbayerische Baubestand ist zweiteilig: gemauerter, verputzter Sockel
     * und Wohngeschoss, darüber Bretterschalung und ein hölzerner Giebel. Bis
     * heute war jede Wand von unten bis oben derselbe Putzton — und damit war
     * jedes Haus ein Quader in einer Farbe, egal wie viele Bänder darauf lagen.
     *
     * Das kostet **null zusätzliche Dreiecke**: Die Wand wird ohnehin gezeichnet,
     * sie wird nur an einer Kante geteilt. Von allen Änderungen an dieser Datei
     * ist es die billigste und die sichtbarste (G-104).
     *
     * Nur ab zwei Ebenen und nicht an Garagen — ein Holzobergeschoss auf einem
     * Flachbau ist kein Alpenhaus, sondern ein Fehler.
     */
    const holzAb = !modern && ebenen >= 2 && !garage
      ? boden + (ebenen - 1) * geschoss
      : Infinity;

    const [ux, uz] = hu.welt(1, 0), [vx, vz] = hu.welt(0, 1);
    const wetterseite = wuerfelAus(mx0 + 51.9, mz0 - 32.8);
    const tragwerk = weltVerfallen && wetterseite() < (heute ? dorf.dachbruch :
      NUTZBAU.has(g.art) ? (kollapsHaus ? .59 : .37) : (kollapsHaus ? .44 : .26))
      ? bestimmeBaualterung(2, bergseits - unterkante, klein, NUTZBAU.has(g.art), wetterseite) : null;
    const kollapsDach = kollapsHaus && !!tragwerk;
    const dachalter = HAUS_HEIL ? null : (heute && !nutzung ? null : ortsprofil) ?? (tragwerk && { ...tragwerk,
      dachschaden: kollapsDach ? .63 + .83 * tragwerk.dachschaden : .34 + .67 * tragwerk.dachschaden });
    const sackdach = dachalter && !zielHaus && (!echt2 || echt2.d === 3100 || (kollapsDach && echt2.d === 1000)) && breite >= 5.5
      && dachalter.dachschaden > .30 ? dachalter : null;
    // Der Straßenpunkt liegt teils fast in Firstverlängerung. Die gemessene
    // Achse darf dort den bereits gestalteten Schaden auf die Gegenseite kippen.
    const alteAchse = westDach && echt2?.w != null ? echt2.w * Math.PI / 180 : undefined;
    const seitenWert = alteAchse === undefined ? strassenSeite(vx,vz)
      : strassenSeite(-Math.sin(alteAchse),Math.cos(alteAchse)) * Math.sign(Math.cos(hu.achse-alteAchse));
    const strassenTraufe = seitenWert > 0 ? 1 : -1;
    const schadSeite = dachruine ? strassenTraufe
      : sackdach && sackdach.lage > .53 ? (vz > 0 ? 1 : -1) : (vz > 0 ? -1 : 1);
    const schadSaat = glutHash(mx0, 31.4, mz0);
    const schadBreite = ruinenHaus ? Math.min(7.4, breite * (dachsilhouette ? .60 : .51))
      : sackdach ? (kollapsDach ? Math.min(8.7, breite * (.44 + .13 * sackdach.lage))
        : Math.min(dachruine ? 8.2 : 5.0, breite * (.20 + sackdach.dachschaden * .28))) : Math.min(5.8, breite * .34);
    const schadStart = minU + (sackdach ? (breite - schadBreite) * (.14 + sackdach.lage * .72) : breite * (.21 + schadSaat * .19))
      - (dachsilhouette ? .29 : 0);

    // Am ungeschützten Giebel kann der Eckverband aus der verzahnten Wand ausfaulen.
    // Auf einem Teil der aufgegebenen Satteldächer versagt dort ein Sparrenfeld.
    const hausEckbruch = weltVerfallen && wohnhaus && !amtlich && bauSchaden !== 2 && !sackdach
      && breite >= 7 && klein >= 4.8 && (!echt2 || (echt2.d === 3100 && echt2.f-echt2.t > .8))
      && glutHash(mx0+12.9,82.1,mz0) < .55;
    const amAnfang = schadSaat < .5;
    const eckbreite = Math.min(7.5, Math.max(3.5,breite*(.30+.13*schadSaat)));
    let hauptWand = -1, hauptWert = .30;
    if (westDetail && verwachsen) for (let k = 0; k < p.length-1; k++) {
      const dx = p[k+1][0]-p[k][0], dz = p[k+1][1]-p[k][1], l = Math.hypot(dx,dz);
      if (l >= 4) {
        const wert = strassenSeite(dz/l,-dx/l);
        if (wert > hauptWert) { hauptWand = k; hauptWert = wert; }
      }
    }

    let verfallWand = -1;
    if (hausverfall && hauptkoerper && stufeJetzt > 0) {
      const qSeite = Math.sign(milbingerQuerabstand(mx0, mz0));
      const [qx, qz] = milbingerStrassennormale;
      let beste = 0;
      for (let k = 0; k < p.length - 1; k++) {
        const [ax, az] = p[k], [bx, bz] = p[k + 1];
        const dx = bx - ax, dz = bz - az, laenge = Math.hypot(dx, dz);
        if (laenge < 3.4) continue;
        const nx = dz / laenge, nz = -dx / laenge;
        const q: [number, number] = [(ax + bx) * .5 + nx * .72, (az + bz) * .5 + nz * .72];
        if (imPolygon(q, p) || tuerUmfeld.some(grundriss => imPolygon(q, grundriss))) continue;
        const wert = laenge * (.33 + Math.max(0, -(nx * qx + nz * qz) * qSeite));
        if (wert > beste) { beste = wert; verfallWand = k; }
      }
    }

    let weltSchadWand = -1;
    if (weltVerfallen && !milbingerHaus && (tragwerk || glutHash(mx0 + 5.1, 15.7, mz0) < (kollapsHaus ? .91 : .64))) {
      let besterWert = 0;
      for (let k = 0; k < p.length - 1; k++) {
        const [ax, az] = p[k], [bx, bz] = p[k + 1];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 3.2 || imStall((ax + bx) / 2, (az + bz) / 2)) continue;
        const wetter = 1 - .38 * (ax - bx) / l;
        const unterDerTraufe = kollapsDach && sackdach ? Math.max(0, ((bz - az) * vx - (bx - ax) * vz) / l * schadSeite) : 0;
        const wert = Math.min(7, l) * wetter * (.55 + .45 * glutHash(ax, 9.6, az)) * (1 + unterDerTraufe);
        if (wert > besterWert) { besterWert = wert; weltSchadWand = k; }
      }
    }

    // Am verwitterten Außeneck liegt der Mauerverband frei. Kurze und lange Binder
    // wechseln die Wandseite; die gebrochene Stirn läuft in die Putzebene zurück.
    if (weltVerfallen && wohnhaus && !amtlich && weltSchadWand >= 0) {
      const k = weltSchadWand, a = p[k], b = p[k+1], c = p[(k+p.length-2) % (p.length-1)];
      const l = Math.hypot(b[0]-a[0], b[1]-a[1]), m = Math.hypot(c[0]-a[0], c[1]-a[1]);
      if (l > 4 && m > 4) {
        const tx = (b[0]-a[0])/l, tz = (b[1]-a[1])/l;
        const vx = (c[0]-a[0])/m, vz = (c[1]-a[1])/m;
        const cos = tx*vx+tz*vz;
        if (tx*vz-tz*vx > .53 && Math.abs(cos) < .75) {
          const steinwurf = wuerfelAus(a[0]+37.1,a[1]+3.7);
          const fugenfuss = Math.max(boden+.32,terrain.hoeheAn(a[0],a[1])+.18);
          let y = fugenfuss;
          for (let lage=0; lage<7; lage++) {
            const dicke = .14 + .14*steinwurf(), vorsprung = .026+.058*steinwurf();
            if (y+dicke > Math.min(boden+h, holzAb)-.08) break;
            const lang = .38+.24*steinwurf(), kurz = .17+.12*steinwurf();
            const mx = (tz-vz)*vorsprung/(1-cos), mz = (vx-tx)*vorsprung/(1-cos);
            // Oben ist ein Stück der Ecke abgeplatzt. Zwei verschiedene Höhen je
            // Seite legen die Felsporen in eine andere Richtung als den Grundputz.
            const e0: [number,number,number] = [a[0]+mx,y,a[1]+mz];
            const e1: [number,number,number] = [a[0]+mx*.73,y+dicke-.016,a[1]+mz*.73];
            const kern: [number,number,number] = [a[0],y+dicke+.012,a[1]];
            for (const [j, [dx,dz,richtung]] of [[tx,tz,1],[vx,vz,-1]].entries()) {
              const u = (lage+j)%2 ? kurz : lang, nx = dz*richtung, nz = -dx*richtung;
              const aussen: [number,number,number] = [nx,0,nz];
              const unten: [number,number,number] = [a[0]+dx*u+nx*.014,y+.015,a[1]+dz*u+nz*.014];
              const hoch: [number,number,number] = [a[0]+dx*(u-.036)+nx*.012,y+dicke-.032,a[1]+dz*(u-.036)+nz*.012];
              const anschluss: [number,number,number] = [a[0]+dx*(u+.045)-nx*.009,y+dicke*.55,a[1]+dz*(u+.045)-nz*.009];
              quadNach(e0,unten,hoch,e1,SOCKEL,aussen);
              quadNach(e1,hoch,anschluss,kern,SOCKEL,[0,1,0]);
              if (richtung > 0) tri(unten,hoch,anschluss,SOCKEL);
              else tri(unten,anschluss,hoch,SOCKEL);
            }
            y += dicke+.009;
          }
        }
      }
    }

    if (blockhaus && Number.isFinite(holzAb)) {
      // An einer konvexen Ecke treten die verzahnten Köpfe der liegenden Hölzer abwechselnd hervor.
      // Die zweite Ansicht der Ecke zeigt Stirnholz, unter dem Kopf fällt ein wirklicher Schatten.
      for (let k=0; k<p.length-1; k++) {
        const a=p[k], b=p[k+1], c=p[(k+p.length-2)%(p.length-1)];
        const l=Math.hypot(b[0]-a[0],b[1]-a[1]), m=Math.hypot(c[0]-a[0],c[1]-a[1]);
        if (l < 3.2 || m < 3.2 || imStall(...a)) continue;
        const t=[(b[0]-a[0])/l,(b[1]-a[1])/l], v=[(c[0]-a[0])/m,(c[1]-a[1])/m];
        if (t[0]*v[1]-t[1]*v[0] < .85) continue;
        const wurf=wuerfelAus(a[1]-8.6,a[0]+3.4);
        for (let j=Math.ceil(holzAb/.22); (j+1)*.22<boden+h; j++) {
          const [tx,tz]=j%2?t:v, [ix,iz]=j%2?v:t;
          const unten=j*.22, ende=.077+.178*wurf(), dicke=.166+.034*wurf();
          const kern=.065+.048*wurf(), ausbruch=.017+.031*wurf(), hoehe=.195+.014*wurf();
          const P=(u:number,d:number,y:number):[number,number,number]=>[a[0]+tx*u+ix*d,unten+y,a[1]+tz*u+iz*d];
          // Behauene Flanken und erhaltene Waldkanten. Die verwitterte Stirn
          // läuft über die Ecke in dieselbe Balkenlage der Wand hinein.
          const profil = [
            [-.027,.023+ausbruch], [.004,.013], [dicke-.03,.01], [dicke,.037],
            [dicke-.005,hoehe-.030], [dicke-.038,hoehe], [.012,hoehe-.004],
            [-.018-ausbruch*.41,hoehe-.035],
          ];
          const neigung=(wurf()-.5)*.10, rissig=wurf()<.45;
          const knick= Math.floor(wurf()*profil.length);
          const stirn=profil.map(([d,y],i)=>P(-ende+(y/hoehe-.5)*neigung+
            (i===knick && rissig ? ausbruch : 0),d,y));
          const wurzel=profil.map(([d,y])=>P(d<.02 ? .46+.35*kern : .035,d<0 ? -.002 : d,y));
          const mark=P(-ende+.004,kern,hoehe*(.36+.24*wurf()));
          markroehre={x:mark[0],z:mark[2],y:mark[1],qx:ix,qz:iz};
          for (let i=0;i<profil.length;i++) {
            const k=(i+1)%profil.length, [d0,y0]=profil[i], [d1,y1]=profil[k];
            const normal:[number,number,number]=[ix*(y1-y0),d0-d1,iz*(y1-y0)];
            quadNach(stirn[i],stirn[k],wurzel[k],wurzel[i],BLOCKHOLZ,normal);
            if (tx*iz-tz*ix>0) tri(mark,stirn[i],stirn[k],KOPFHOLZ);
            else tri(mark,stirn[k],stirn[i],KOPFHOLZ);
          }
          markroehre=undefined;
        }
        break;
      }
    }

    // D1088: Efeu über eine Hausecke, zwei Wände aus derselben Wurzel.
    const efeuecke = HAUSEFEU_AN && (wohnhaus || ortshaus) && !referenzHaus && !ruinenHaus && !verwachsen && !profil && p.length <= 18
      && glutHash(mx0, 7.71, mz0) < .22 ? efeuEcke(p, strassenSeite, tuerWand, glutHash(mx0, 7.73, mz0)) : -1;
    // Wände
    for (let k = 0; k < p.length - 1; k++) {
      const [x1, z1] = p[k], [x2, z2] = p[k + 1];
      const oben = boden + h;
      const einsturz = ruinenHaus && k === 1;
      const stallWand = imStall((x1 + x2) / 2, (z1 + z2) / 2);
      const giebelProfil = profil && ((z2-z1)*profil.giebelseite[0]-(x2-x1)*profil.giebelseite[1]) > .95*Math.hypot(x2-x1,z2-z1);
      // Nur die freie Rasterbreite nutzen. Die Tür darf keine Nachbarachse kosten.
      const front = k === tuerWand ? halle : undefined;
      const breiteF = dorfmass ? dorfmass.fensterBreiteM : front ? front.fensterBreiteM : giebelProfil ? 1.08 : modern && !stallWand && k !== tuerWand
        ? Math.min(modern.fenster, Math.max(.9, Math.hypot(x2-x1,z2-z1)-.6)) : .9;
      const hoeheF = dorfmass ? dorfmass.fensterHoeheM : front ? front.fensterHoeheM : giebelProfil ? 1.37 : 1.15;
      wandLoch = [];
      const lochLaenge = Math.hypot(x2-x1,z2-z1);
      const wx = (z2-z1)/Math.max(lochLaenge,1e-6), wz = -(x2-x1)/Math.max(lochLaenge,1e-6);
      const strassenWand = strassenSeite(wx, wz);
      const rankenWand = verwachsen && (strassenWand > .53 || (wz < -.40 && strassenWand > -.46));
      bewuchsWandJetzt = !heute && rankenWand;
      const traufseitig = Math.abs((x2-x1)*hu.cos + (z2-z1)*hu.sin) > lochLaenge*0.7;
      const tiefeDetails = westDetail && strassenWand > -.22;
      const fassadenWand = fassadenbaukasten && tiefeDetails && !stallWand;
      const milbingerWand = milbingerHaus && wohnhaus && !stallWand;
      const betontor = fertigarage && k===tuerWand && lochLaenge >= tuerBreite+.6;
      const bruchRand = Math.min(.49, (lochLaenge-tuerBreite)*.42);
      const tuerAusgebaut = betontor || referenzHaus || ((fassadenbaukasten || milbingerWand || (HAUSAUSBAU_AN && (wohnhaus || ortshaus) && !ruinenHaus)) && !stallWand && lochLaenge >= tuerBreite + .6);
      const durchfeuchtet = k === weltSchadWand;
      const weltSchalung = !!tragwerk && durchfeuchtet && !amtlich && !stallWand && wohnhaus
        && klein >= 4.5 && lochLaenge >= 5.2 && glutHash(mx0 + 21.3, h, mz0 - .2) < (kollapsHaus ? .76 : .57);
      const spalt = (() => {
        if (hausEckbruch && traufseitig && !stallWand && Number.isFinite(holzAb) && oben-holzAb > 1.65
          && schadSeite*(wx*vx+wz*vz) > .78 && lochLaenge >= 4.3) {
          const u0 = x1*ux+z1*uz, du = (x2-x1)*ux+(z2-z1)*uz;
          const nahe = amAnfang ? minU+.13 : maxU-.13;
          const fern = nahe + (amAnfang ? 1 : -1)*Math.min(eckbreite*.59,3.8);
          const a=(nahe-u0)/du, b=(fern-u0)/du;
          const von=Math.max(.025,Math.min(a,b)), bis=Math.min(.975,Math.max(a,b));
          if ((bis-von)*lochLaenge > 1.45) return {von,bis,eckbruch:true,saat:Math.floor(schadSaat*0x7fffffff)};
        }
        if (weltSchalung && Number.isFinite(holzAb) && holzAb - boden > 2.65 && oben - holzAb > 1.7) {
          if (kollapsDach && sackdach && traufseitig && schadSeite * (wx * vx + wz * vz) > .84) {
            const u0 = x1 * ux + z1 * uz, du = (x2-x1)*ux + (z2-z1)*uz;
            const a = (schadStart + schadBreite * .13 - u0)/du, b = (schadStart + schadBreite * .87 - u0)/du;
            const von = Math.max(.07, Math.min(a,b)), bis = Math.min(.93, Math.max(a,b));
            if ((bis-von)*lochLaenge > 2.2) return { von, bis, saat: Math.floor(glutHash(x1,oben,z1)*0x7fffffff) };
          }
          const breite = kollapsHaus ? Math.min(.54, 4.7 / lochLaenge) : Math.min(.50, 3.2 / lochLaenge);
          const von = .16 + .28 * glutHash(x1, h, z1);
          return { von, bis: von + breite, saat: Math.floor(glutHash(x1, oben, z1) * 0x7fffffff) };
        }
        if (!westDetail || !dachruine || !sackdach || !traufseitig || !Number.isFinite(holzAb)
          || oben-holzAb < 1.7 || schadSeite*(wx*vx+wz*vz) < .84) return undefined;
        const u0 = x1*ux + z1*uz, du = (x2-x1)*ux + (z2-z1)*uz;
        const a = (schadStart+schadBreite*.06-u0)/du, b = (schadStart+schadBreite*.93-u0)/du;
        const von = Math.max(.035, Math.min(a,b)), bis = Math.min(.965, Math.max(a,b));
        if ((bis-von)*lochLaenge < 2.0) return undefined;
        return { von, bis, saat: Math.floor(glutHash(x1,oben,z1)*0x7fffffff) };
      })();
      const anzahl = giebelProfil && lochLaenge >= 4.5 ? 2 : g.fassade ? (traufseitig ? g.fassade.fensterachsen.traufe : g.fassade.fensterachsen.giebel)
        : Math.max(1, Math.floor(lochLaenge / 3.2));
      const eingangU = profil && k === tuerWand ? Math.max(.85, Math.min(lochLaenge-.85, ((profil.zugang[0]-x1)*(x2-x1)+(profil.zugang[1]-z1)*(z2-z1))/lochLaenge)) : hausReferenz?.eingang
        ? ((hausReferenz.eingang[0]-x1)*(x2-x1)+(hausReferenz.eingang[1]-z1)*(z2-z1))/lochLaenge : lochLaenge/2;
      const eingangX=x1+(x2-x1)*eingangU/lochLaenge, eingangZ=z1+(z2-z1)*eingangU/lochLaenge;
      const lokaleSchwelle = (() => {
        if (!milbingerBoden || k !== tuerWand || !tuerAusgebaut || lochLaenge < tuerBreite + .60) return;
        const halb = tuerBreite / 2 + .19;
        const vorfeld = [-halb, 0, halb].flatMap(u => [.08, .30, .51].map(v => [
          eingangX - wz * u + wx * v, eingangZ + wx * u + wz * v,
        ] as [number, number]));
        if (vorfeld.some(q => imPolygon(q, p) || tuerUmfeld.some(r => imPolygon(q, r)))) return;
        const gelaende = vorfeld.map(q => terrain.hoeheAn(...q));
        const y = Math.max(boden, Math.max(...gelaende) + .075);
        const min = Math.min(...gelaende);
        if (y - min > .20 || y + tuerHoehe > oben - .35) return;
        return { y, grund: Math.min(fuss - .07, min - .13) };
      })();
      let eingangBoden = lokaleSchwelle?.y ?? ((referenzHaus || reparatur) && k === tuerWand
        ? Math.max(boden, terrain.hoeheAn(eingangX+(z2-z1)/lochLaenge*.35,eingangZ-(x2-x1)/lochLaenge*.35)) : boden);
      if (front) eingangBoden = boden - front.absenkungM;
      const hatTuer = k === tuerWand && lochLaenge >= tuerBreite + .6;
      if (hatTuer && nahboden && !betontor && !lokaleSchwelle && !referenzHaus) {
        const deckung = ueberdeckung({ art: 'tuer', x: eingangX, z: eingangZ, nx: wx, nz: wz, halb: tuerBreite / 2, y: eingangBoden + .02 }, nahboden);
        if (deckung > .25 && eingangBoden + deckung + tuerHoehe <= oben - sturzM) eingangBoden += deckung;
      }
      const antritt = zugangNeu && hatTuer ? vorfeld({ x: eingangX, z: eingangZ, nx: wx, nz: wz,
        unten: eingangBoden + .02, oben, breite: tuerBreite }, nahboden ?? terrain.hoeheAn) : undefined;
      if (antritt?.noetig && !betontor && !referenzHaus && !lokaleSchwelle)
        eingangBoden = Math.max(eingangBoden, Math.min(antritt.schwelle - .02, oben - sturzM - tuerHoehe));
      const sturz = Math.min(eingangBoden + tuerHoehe, oben - sturzM);
      // Das Spiel hat echte Öffnungen. Die historischen Vergleichsstufen ohne Weltlook
      // (D111, D341) und das Aufmaß der Altbauten behalten ihre bisherigen Achsen.
      const tuerEingelassen = WELTLOOK_AN || FENSTERTIEFE_AN || tuerAusgebaut || !!dorfmass;
      const tuerFreihalten = AUFNAHME.laeuft?.altbau || !tuerEingelassen
        ? tuerAusgebaut || reparatur || tuerWand !== alteTuerwand : hatTuer;
      const fensterUnterkante = (ebene: number) => boden + ebene * geschoss + (dorfmass ? dorfmass.bankM : front ? .02 + front.bankM : giebelProfil ? .92 : 1.05);
      // Bergseitig bleibt die erdberührte Wand geschlossen. Das gilt auch für das Loch in der Wand.
      const fensterEntfaellt = (ebene: number, u: number) =>
        (tuerFreihalten && k === tuerWand && (ebene === 0 || (dorfmass && fensterUnterkante(ebene) < sturz+.25))
          && Math.abs(u-eingangU) < (tuerBreite+breiteF)/2+(betontor ? bruchRand : hausReferenz?.eingang ? .65 : dorfmass && !garage ? .46 : .18))
        || (ebene === 0 && nahboden && ueberdeckung({ art: 'fenster', x: x1 - wz * u, z: z1 + wx * u,
          nx: wx, nz: wz, halb: breiteF / 2, y: fensterUnterkante(0) }, nahboden) > .25)
        || (einsturz && ebene > 0 && u / lochLaenge > .13 && u / lochLaenge < .83)
        || (spalt !== undefined && ebene > 0 && u+breiteF*.82 > spalt.von*lochLaenge
          && u-breiteF*.82 < spalt.bis*lochLaenge);
      // Unpassende Fotoachsen erzeugen keine überlappenden Löcher oder offene Hausecken.
      const mitFenstern = !stallWand && lochLaenge >= 2.2 && anzahl > 0 && lochLaenge / anzahl >= 1.2;
      const fensterDetails = FENSTERTIEFE_AN || referenzHaus || fassadenWand || milbingerWand || durchfeuchtet;
      const fensterEingelassen = WELTLOOK_AN || fensterDetails || !!dorfmass;
      wandStart = [x1,z1]; wandRichtung = [(x2-x1)/Math.max(lochLaenge,1e-6),(z2-z1)/Math.max(lochLaenge,1e-6)];
      const fensterReihen: number[][] = [];
      if (mitFenstern) for (let e = 0; e < ebenen; e++) {
        const y = fensterUnterkante(e);
        if (y + hoeheF > oben - .25 || (dorfmass && geschoss < dorfmass.bankM+hoeheF+.18)) break;
        // Die Wand läuft vom rechten zum linken Ortgang, im Nahmodell ist +x rechts.
        if (front) {
          const reihe = [-front.fensterAchseM,front.brettAchseM,front.fensterAchseM].map(x => eingangU + x);
          for (const [i,u] of reihe.entries()) {
            const b = i === 1 ? front.brettBreiteM : breiteF, h = i === 1 ? front.brettHoeheM : hoeheF;
            wandLoch.push({u0:u-b/2,u1:u+b/2,y0:y+hoeheF-h,y1:y+hoeheF});
          }
          fensterReihen.push(reihe.map(u => u/lochLaenge));
          continue;
        }
        const reihe: number[] = [];
        for (let i = 0; i < anzahl; i++) {
          let t = (i + .5) / anzahl;
          const achse = lochLaenge * t;
          // Bei nur einer Achse steht die Tür im Weg. Das Fenster auf den
          // breiteren Pfeiler versetzen, mit Raum für das Vordach und die Bank.
          if (dorfmass && anzahl === 1 && e === 0 && hatTuer && !garage) {
            const ab = (tuerBreite+breiteF)/2 + .47;
            if (eingangU + ab + breiteF/2 + .30 <= lochLaenge) t = (eingangU + ab)/lochLaenge;
          }
          // Bei vorgegebener Fensterzahl passt die verdeckte Mittelachse oft neben die Tür.
          // Mit Platz für Fasche und Laden bis zur nächsten Achse und zum Wandende.
          if (g.fassade && e === 0 && !tuerAusgebaut && hatTuer && tuerFreihalten && Math.abs(achse-eingangU) < .001) {
            const ab = (tuerBreite + breiteF) / 2 + .65;
            if (ab + 2 * (breiteF + .14) < lochLaenge / anzahl && achse + ab + breiteF + .14 < lochLaenge) t += ab / lochLaenge;
          }
          const u = lochLaenge * t;
          if (fensterEntfaellt(e, u)) continue;
          reihe.push(t);
          if (fensterEingelassen) wandLoch.push({ u0: u-breiteF/2, u1: u+breiteF/2, y0: y, y1: y+hoeheF });
        }
        // Die schmale Öffnung neben der Werkstatttür ist mit Brettern gesichert.
        if (werkstatt && hatTuer && e===0 && reihe.length) {
          const u = eingangU + tuerBreite/2 + .75;
          if (u+breiteF/2+.24 < lochLaenge && !fensterEntfaellt(e,u) &&
              reihe.every(t=>Math.abs(t*lochLaenge-u)>breiteF+.22)) {
            reihe.push(u/lochLaenge);
            wandLoch.push({u0:u-breiteF/2,u1:u+breiteF/2,y0:y,y1:y+hoeheF});
          }
        }
        fensterReihen.push(reihe);
      }
      const fensterZahl=wandLoch.length;
      const tuerLoch = hatTuer && tuerEingelassen ? {
        u0: eingangU - tuerBreite / 2 - (betontor ? bruchRand : 0), u1: eingangU + tuerBreite / 2 + (betontor ? bruchRand : 0), y0: betontor ? boden : eingangBoden + (tuerAusgebaut ? 0 : .02),
        y1: referenzHaus ? eingangBoden + tuerHoehe + .02 : sturz + (betontor ? .15 : 0),
      } : undefined;
      // D289: Tennentor im Stallteil. Wo beide Achsen zusammenfallen, sitzt die Schlupftür im Tor.
      const tennentor = stallWand && lochLaenge >= 5 && traufseitig
        ? { u0: lochLaenge/2 - 1.8, u1: lochLaenge/2 + 1.8, y0: boden, y1: Math.min(boden + 3.4, oben - .10) }
        : undefined;
      const torprobe = zugangNeu && tennentor && !hatTuer ? vorfeld({ x: (x1+x2)/2, z: (z1+z2)/2,
        nx: wx, nz: wz, unten: boden, oben, breite: 3.6 }, nahboden ?? terrain.hoeheAn) : undefined;
      if (tennentor && torprobe?.noetig) {
        tennentor.y0 = torprobe.schwelle;
        tennentor.y1 = Math.min(tennentor.y0 + 3.4, oben - .10);
      }
      const zugang = tennentor ?? tuerLoch;
      if (zugang) wandLoch.push(zugang);
      if (wieGebaut && zugang) fussluecken[k] = [zugang.u0 - .16, zugang.u1 + .16];
      // Kapillarfeuchte löst Kalkschollen unter der Fensterbank. Das Mauerwerk sitzt
      // im ausgesparten Wandfeld zurück. Die dünne Bruchkante wirft eigenen Schatten.
      const anzahlOeffnungen = wandLoch.length;
      const abplatzung = durchfeuchtet && weltVerfallen && !milbingerHaus && !stallWand && wohnhaus && lochLaenge > 4.8
        || fertigarage && (betontor || k%2===0) && lochLaenge > 3.8;
      if (abplatzung && !kalk) {
        const wurf = wuerfelAus(x1+11.7,z1-4.8);
        const u0 = betontor ? .16 : .39+.40*wurf();
        const u1 = Math.min(betontor ? eingangU-tuerBreite*.5-bruchRand-.02 : lochLaenge*.48, u0+1.25+1.42*wurf());
        const y0 = boden+.30, y1 = boden+1.025;
        const tuerFrei = k !== tuerWand || u1 < eingangU-tuerBreite*.5-.16;
        const mitte = (u0+u1)/2;
        if (tuerFrei && u1-u0 > 1.0 && terrain.hoeheAn(x1+wandRichtung[0]*mitte,z1+wandRichtung[1]*mitte)<y1-.28) {
          const ausschnitt = {u0,u1,y0,y1};
          wandLoch.push(ausschnitt);
          const wandP=(u:number,y:number,d=0):[number,number,number]=>[x1+wandRichtung[0]*u+wx*d,y,z1+wandRichtung[1]*u+wz*d];
          const tiefe = fertigarage ? .032+.023*wurf() : .018+.015*wurf();
          const haut = fertigarage ? SICHTBETON : WAND;
          const grund = fertigarage ? BRUCHBETON : RUINEN_MAUER;
          const flanke = fertigarage ? BRUCHBETON : RUINEN_FUELLUNG;
          const kanten=Array.from({length:10},(_,i)=>{
            const t=i/9, kurve=Math.sin(Math.PI*t), kantig = i === 0 || i === 9 ? 0 : (wurf()-.5)*.062;
            const mitte=y0+.25+.11*t+.07*wurf();
            return {u:u0+(u1-u0)*(t+kantig), lo:mitte-kurve*(.14+.09*wurf()), hi:mitte+kurve*(.14+.16*wurf())};
          });
          for (let i=0; i+1<kanten.length; i++) {
            const a=kanten[i], b=kanten[i+1];
            const A=wandP(a.u,a.lo), B=wandP(b.u,b.lo), C=wandP(b.u,b.hi), D=wandP(a.u,a.hi);
            const innenA=wandP(a.u,a.lo,-tiefe), innenB=wandP(b.u,b.lo,-tiefe);
            const innenC=wandP(b.u,b.hi,-tiefe), innenD=wandP(a.u,a.hi,-tiefe);
            quadNach(wandP(a.u,y0),wandP(b.u,y0),B,A,haut,[wx,0,wz]);
            quadNach(D,C,wandP(b.u,y1),wandP(a.u,y1),haut,[wx,0,wz]);
            quadNach(innenA,innenB,innenC,innenD,grund,[wx,0,wz]);
            quadNach(A,B,innenB,innenA,flanke,[0,1,0]);
            quadNach(D,C,innenC,innenD,flanke,[0,-1,0]);
          }
        }
      }
      const bruchGrenze = Math.max(boden+(dorfmass?.bankM ?? 1.05)+hoeheF+.065,k === tuerWand ? eingangBoden+tuerHoehe+.095 : -Infinity);
      const putzbruch = holzAb > bruchGrenze && (spalt || (verlaufHaus && einsturz))
        ? (t: number) => Math.min(holzAb-bruchGrenze,bruchKantenabtrag(spalt ? (t-spalt.von)/(spalt.bis-spalt.von) : t))
        : undefined;
      if (fassadenbaukasten && spalt) {
        const t = spalt.von + .33*(spalt.bis - spalt.von);
        regenlauf = { x: x1 + (x2-x1)*t, z: z1 + (z2-z1)*t,
          dx: wandRichtung[0], dz: wandRichtung[1], oben: holzAb - (putzbruch?.(t) ?? 0) };
      }
      // Jeder Bruch gehört genau einem bereits ausgeschnittenen Wandfeld.
      // raumUv.xy misst dort den Abstand in Halbachsen, z die Kartenzeile.
      const kalkwand=kalk && (modern || !stallWand) ? {x:x1,z:z1,nx:wx,nz:wz,boden,
        oben:modern?oben:Math.min(oben,holzAb),laenge:lochLaenge,stufe:stufeJetzt,stark,
        traufe:traufseitig,loecher:wandLoch,saat:Math.floor(glutHash(x1,oben+.71,z1)*0x7fffffff)} : undefined;
      const bestimme=kalkwand && kalkfelder(kalkwand);
      const putzfeld:typeof quad=bestimme ? (a,b,c,d,farbe)=>{
        const sockel=farbe===SICHTBETON;
        const u=(v:typeof a)=>(v[2]-z1)*wx-(v[0]-x1)*wz;
        const f=sockel ? undefined : bestimme(u(a),u(b),a[1],c[1]);
        if(f) stellen?.push(f);
        // Auch um eine Scholle herum bleibt der Putz unter der Bank nass.
        // Scholle und Leckstelle der Rinne behalten ihre eigenen raumUv.
        const spur=ablaeufe && kalkwand && ablaufquelle(kalkwand,fensterZahl,u(a),u(b),c[1],oben);
        const ab=raumUv.length;
        quad(a,b,c,d,sockel?WAND:farbe);
        if(spur) ablaeufe?.push({...spur,ab,bis:raumUv.length,u:spur.u+z1*wx-x1*wz});
        for(let i=ab;i<raumUv.length;i+=3) {
          raumUv[i]=f?((positionen[i]-f.x)*wz-(positionen[i+2]-f.z)*wx)/f.halb:0;
          raumUv[i+1]=f?(positionen[i+1]-f.y)/f.hoch:0;
          raumUv[i+2]=f?16+f.form:sockel?9:8;
        }
      } : quad;
      // Am alten Hof reicht der Kalk nur bis zum Holzgeschoss.
      // Auch hier liegt der Sockel waagerecht und spart die Tür aus.
      const putzAb=kalkwand && !modern ? boden+dorf.epochen.hof.sockel : fuss;
      if(putzAb>fuss) wandFeld(x1,z1,x2,z2,fuss,putzAb,SICHTBETON,0,wandLoch,putzfeld);
      if (modern) {
        // Durchgehende Wand mit Materialwechsel, auch neben der Toröffnung.
        wandFeld(x1,z1,x2,z2,fuss,boden+modern.sockel,SICHTBETON,0,wandLoch,
          block ? blockwand(block,x1,z1,wx,wz,boden,oben,wandLoch,true) : putzfeld);
        wandFeld(x1,z1,x2,z2,boden+modern.sockel,oben,WAND,0,wandLoch,
          block ? blockwand(block,x1,z1,wx,wz,boden,oben,wandLoch) : putzfeld);
      } else if (stallWand) {
        // D289: Tenne/Stall — Bruchsteinsockel bis 0,9 m, darüber Bretter bis zur Traufe.
        wandFeld(x1, z1, x2, z2, fuss, boden + .9, milbingerBoden ? WAND : SOCKEL);
        bretterwand(x1, z1, x2, z2, boden + 0.9, oben);
      } else if (holzAb < oben && holzAb > fuss) {
        if (putzbruch) {
          // Die Oberkante der Mauer bröckelt entlang der eingebrochenen Lastspur ab. Die Aussparungen bleiben gleich.
          wandFeld(x1,z1,x2,z2,putzAb,bruchGrenze,WAND,0,wandLoch,putzfeld);
          const nx = wandRichtung[1], nz = -wandRichtung[0];
          const P = (t: number, y: number, v = 0): [number, number, number] => [x1+(x2-x1)*t+nx*v,y,z1+(z2-z1)*t+nz*v];
          const teilung = [0,.18,.21,.24,.27,.30,.33,.36,.39,.42,.45,.48,.51,.54,.57,.60,.63,.66,.69,.72,.75,.79,.82,1];
          const reihe = spalt ? [0,...teilung.map(t => spalt.von+t*(spalt.bis-spalt.von)),1] : teilung;
          for (let i = 0; i < reihe.length - 1; i++) {
            const a = reihe[i], b = reihe[i+1], ya = holzAb-putzbruch(a), yb = holzAb-putzbruch(b);
            if (ya > bruchGrenze && yb > bruchGrenze) quad(P(a,bruchGrenze),P(b,bruchGrenze),P(b,yb),P(a,ya),WAND);
            else if (ya > bruchGrenze) tri(P(a,bruchGrenze),P(a,ya),P(b,bruchGrenze),WAND);
            else if (yb > bruchGrenze) tri(P(a,bruchGrenze),P(b,yb),P(b,bruchGrenze),WAND);
            if (ya < holzAb-.015 || yb < holzAb-.015) {
              quadNach(P(a,ya),P(b,yb),P(b,yb+.027,-.16),P(a,ya+.027,-.16),SOCKEL,[0,1,0]);
            }
          }
        } else wandFeld(x1,z1,x2,z2,putzAb,holzAb,WAND,0,wandLoch,putzfeld);
        if (blockhaus && !spalt && !einsturz && !putzbruch) {
          // Derselbe Würfelstand erhält die Gestaltung von Türen und Läden.
          const bretter = Math.max(1, Math.round(lochLaenge / brettBreite));
          for (let zug = 0; zug <= bretter; zug++) wuerfel();
          baueBlockwand(quadNach,[x1,z1],wandRichtung,lochLaenge,holzAb,oben,wandLoch,BLOCKHOLZ,
            x1*.43+z1*.55);
        } else if (wohnhaus) bretterwand(x1, z1, x2, z2, holzAb, oben, einsturz, putzbruch, spalt);
        else wandFeld(x1,z1,x2,z2,holzAb,oben,SCHALUNG);
      } else {
        wandFeld(x1,z1,x2,z2,putzAb,oben,fertigarage ? SICHTBETON : WAND,0,wandLoch,putzfeld);
      }
      if (kalkwand) {
        const riss=eckriss(kalkwand);
        if (riss) {
          const rand=([u,y]:number[],b:number):[number,number,number]=>
            [x1-wz*(u+b)+.001*wx,y,z1+wx*(u+b)+.001*wz];
          const ton=new THREE.Color('#514336');
          feinteil=true;
          for(let j=1;j<riss.length;j++) {
            const l=riss[j-1],r=riss[j],b=.003-.00032*j;
            quad(rand(l,-b-.00032),rand(l,b+.00032),rand(r,b),rand(r,-b),ton);
          }
          feinteil=false;
        }
      }
      wandLoch.length = anzahlOeffnungen;
      regenlauf = null;
      if (wieGebaut && modern && lochLaenge >= .5)
        baueSockelkante(quadNach, [x1,z1], [wandRichtung[0],wandRichtung[1]], [wx,wz], lochLaenge, zugang && [zugang.u0 - .03, zugang.u1 + .03], fuss, boden + modern.sockel, zeit === 'neu', SICHTBETON, RINNE);

      const wandLaenge = Math.hypot(x2 - x1, z2 - z1);
      if (milbingerBoden && !modern) baueFeldsteinsockel(quadNach, p, k, fuss, terrain.hoeheAn, FELDSTEIN, sockelNachbarn,
        zugang ? [zugang.u0 - .12, zugang.u1 + .12] : undefined);
      if (wandLaenge < 0.5) continue;
      if (spalt) {
        const u = (t: number) => (spalt.von+(spalt.bis-spalt.von)*t)*wandLaenge;
        const K = fassadenKasten(quadNach,[x1,z1],wandRichtung,[wx,wz]);
        const P = (t: number,y: number,v: number): [number,number,number] =>
          [x1+wandRichtung[0]*u(t)+wx*v,y,z1+wandRichtung[1]*u(t)+wz*v];
        K(u(0),u(1),holzAb-.16,oben+.35,-2.05,-1.96,RUINEN_INNEN);
        K(u(0),u(.025),holzAb-.12,oben,-1.96,-.16,RUINEN_INNEN);
        K(u(.975),u(1),holzAb-.12,oben,-1.96,-.16,RUINEN_INNEN);
        K(u(0),u(1),holzAb-.10,holzAb,-2.00,-.13,REFERENZ_HOLZ);
        if ('eckbruch' in spalt) {
          K(u(.12),u(.12)+.13,holzAb+.06,oben-.16,-.77,-.59,SPARREN);
          baueBruchholz(tri,P(.70,oben-.30,-.45),P(.55,holzAb+.33,.067),.16,.19,spalt.saat+19,true);
          baueBruchholz(tri,P(.08,holzAb+.10,-.04),P(.47,holzAb-.16,.18),.18,.15,spalt.saat+21,true);
        } else {
          for (const [i,t] of [.19,.41,.66,.89].entries()) {
            const y = oben - .34 - Math.sin(t*Math.PI)*.64;
            baueBruchholz(tri,P(t,y,-1.30),P(t+.05,y-.74,.23),.19,.22,spalt.saat+i,true,true);
          }
          baueBruchholz(tri,P(.79,oben-.21,-.49),P(.45,holzAb+.28,.13),.21,.24,spalt.saat+37,true,true);
          baueBruchholz(tri,P(.13,holzAb+.04,.05),P(.48,holzAb-.18,.06),.18,.21,spalt.saat+21,true,true);
        }
      }
      if (einsturz) {
        // Im Einsturz sind Deckenansatz, hintere Wand und abgescherte Ständer sichtbar.
        const K = fassadenKasten(quadNach,[x1,z1],wandRichtung,[wx,wz]);
        const u = (t: number) => t * wandLaenge;
        if (putzbruch) {
          K(u(.16),u(.36),holzAb-.12,holzAb+.06,-1.55,-.12,TUER);
          K(u(.39),u(.62),holzAb-.22,holzAb-.09,-1.55,-.48,RUINEN_INNEN);
          K(u(.63),u(.78),holzAb-.10,holzAb+.06,-1.55,-.19,TUER);
        } else K(u(.17),u(.77),holzAb-.04,holzAb+.12,-1.55,-.09,TUER);
        const rueckwand = dachbruchHaus ? -2.62 : -1.6;
        if (dachbruchHaus) K(u(.14),u(.81),holzAb+.12,oben+.38,rueckwand,rueckwand+.07,RUINEN_INNEN);
        else K(u(.17),u(.77),holzAb+.12,oben+.05,-1.6,-1.53,RUINEN_INNEN);
        const staender = zielHaus ? [[.22,.40],[.43,1.43],[.72,.49]] : [[.22,.35],[.41,.59],[.63,.80],[.72,.45]];
        for (const [t, rest] of staender) {
          K(u(t)-.065,u(t)+.065,holzAb,oben-rest,-.31,-.13,SPARREN);
        }
        const P = (t: number, y: number, v: number): [number, number, number] => [x1+u(t)*wandRichtung[0]+wx*v,y,z1+u(t)*wandRichtung[1]+wz*v];
        if (dachbruchHaus) {
          // Das Feld hinter dem Bruch bleibt auch beim Blick quer zur Wand räumlich geschlossen.
          for (const t of [.145,.80]) K(u(t)-.045,u(t)+.045,holzAb+.12,oben+.25,rueckwand+.06,-.39,RUINEN_INNEN);
          K(u(.17),u(.77),holzAb+.12,holzAb+.19,rueckwand+.06,-.35,TUER);
          K(u(.18),u(.76),oben-.36,oben-.19,rueckwand+.12,-.50,SPARREN);
          for (const t of [.26,.42,.57,.71]) {
            const endHoehe = oben - .15 - (t - .23) * .92;
            K(u(t)-.07,u(t)+.073,endHoehe-.16,endHoehe,rueckwand+.13,-.34,SPARREN);
          }
          const eckscheibe = u(.41), y = holzAb+1.21, tiefe = rueckwand+.087;
          K(eckscheibe-.33,eckscheibe+.33,y,y+.75,tiefe,tiefe+.04,RUINEN_INNEN);
          for (const x of [-.31,0,.31]) K(eckscheibe+x-.028,eckscheibe+x+.028,y,y+.75,tiefe+.04,tiefe+.08,REFERENZ_HOLZ);
          for (const hoehe of [y,y+.36,y+.71]) K(eckscheibe-.31,eckscheibe+.31,hoehe,hoehe+.04,tiefe+.04,tiefe+.08,REFERENZ_HOLZ);
          baueTruemmerkeil(tri,quadNach,P,wandLaenge,holzAb,oben,ALTE_SCHINDEL,[wx,0,wz],zieltreueHaus,verlaufHaus);
          baueRankenkurve(tri, [
            { ort: P(.55,holzAb+.17,.16), aussen: [wx,.24,wz] },
            { ort: P(.61,holzAb+.38,.19), aussen: [wx,.28,wz] },
            { ort: P(.707,holzAb+.57,.20), aussen: [wx,0,wz] },
            { ort: P(.735,oben-.98,.12), aussen: [wx,0,wz] },
            { ort: P(.723,oben-.47,.17), aussen: [wx,.30,wz] },
          ], 318312, WANDRANKE);
          if (zieltreueHaus) {
            // Der abgerissene Trieb hängt vom linken Bruchrand zurück auf die alte Schalung.
            baueRankenkurve(tri, [
              { ort: P(.168,oben-.11,.30), aussen: [wx,.28,wz] },
              { ort: P(.154,oben-.44,.29), aussen: [wx,0,wz] },
              { ort: P(.164,oben-.78,.20), aussen: [wx,0,wz] },
              { ort: P(.186,oben-1.15,.15), aussen: [wx,0,wz] },
              { ort: P(.180,holzAb+.34,.14), aussen: [wx,0,wz] },
            ], 320831, WANDRANKE, true);
          }
        } else if (zielHaus) {
          // Der lange Riss im Zielbild läuft durch die obere Öffnung bis zum Efeu an der Ecke.
          baueBruchholz(tri,P(.60,holzAb+.26,-.10),P(.225,oben-.38,.08),.21,.19,317308);
          baueBruchholz(tri,P(.57,holzAb+.20,-.03),P(.369,holzAb+1.18,.18),.105,.093,317311);
          baueBruchholz(tri,P(.71,holzAb+.58,-.27),P(.40,holzAb+.22,.12),.19,.12,317309);
          baueBruchholz(tri,P(.47,holzAb+.42,-.25),P(.30,holzAb+.57,.21),.22,.11,317310);
          // Dachschindeln stauen sich auf dem abgesackten Deckenrand der Öffnung.
          for (const [t,y,v,kipp] of [[.27,.18,-.04,.30],[.34,.23,.04,-.22],[.44,.28,.09,.36],[.54,.17,-.11,-.17],[.62,.23,.09,.45]]) {
            quadNach(P(t-.026,holzAb+y,v+.28),P(t+.022,holzAb+y+.11,v+.22),
              P(t+.029,holzAb+y+.23+kipp,v-.24),P(t-.028,holzAb+y+.19+kipp,v-.24),ALTE_SCHINDEL,[0,1,0]);
          }
          const fensterTiefe = -1.49, fensterU = u(.42), fensterY = holzAb+1.24;
          K(fensterU-.29,fensterU+.29,fensterY,fensterY+.62,fensterTiefe,fensterTiefe+.04,TUER);
          for(const seite of [-1,1]){
            K(fensterU+seite*.22-.024,fensterU+seite*.22+.024,fensterY,fensterY+.62,fensterTiefe+.04,fensterTiefe+.075,REFERENZ_HOLZ);
          }
          K(fensterU-.22,fensterU+.22,fensterY+.28,fensterY+.32,fensterTiefe+.04,fensterTiefe+.075,REFERENZ_HOLZ);
          K(fensterU-.024,fensterU+.024,fensterY,fensterY+.62,fensterTiefe+.04,fensterTiefe+.075,REFERENZ_HOLZ);
          baueRankenkurve(tri, [
            { ort: P(.66,holzAb+.12,.19), aussen: [wx,0,wz] },
            { ort: P(.70,holzAb+.47,.23), aussen: [wx,0,wz] },
            { ort: P(.73,holzAb+.88,.17), aussen: [wx,0,wz] },
            { ort: P(.739,oben-.72,.16), aussen: [wx,.24,wz] },
          ], 317312, WANDRANKE);
        } else quadNach(P(.22,oben-.55,-.16),P(.66,holzAb+.34,-.08),P(.68,holzAb+.59,-.08),P(.24,oben-.34,-.16),SPARREN,[wx,0,wz]);
        const [tx,tz] = wandRichtung;
        const [sx,,sz] = P(.19,boden,0);
        baueRuinenschutt(tri,[sx,sz],wandRichtung,[wx,wz],terrain.hoeheAn,417,(x,z) => {
          const ort = (x-x1)*tx + (z-z1)*tz;
          const grenze = k === tuerWand ? eingangU - .92 : u(.41);
          return ort < .03 || ort > grenze;
        }, zielHaus);
        if (einsturzspur && !zielHaus) {
          // Auflage zwischen Trümmern und dem gebrochenen unteren Wandriegel.
          const fuss = P(.105,boden,1.74);
          fuss[1] = terrain.hoeheAn(fuss[0],fuss[2]) + .065;
          baueBruchholz(tri,fuss,P(.295,holzAb+.87,.085),.29,.25,316308);
        }
      }
      const feuchteWand = !heute && ortsprofil && !referenzHaus && stufeJetzt === 2 && ortsprofil.feuchte > .59 && wz < -.38;
      // D359: Efeu hält alle echten Öffnungen frei.
      const efeuLoecher = wandLoch;
      const efeuLoecherAb = (ab: number) => efeuLoecher.map(o => ({ ...o, u0: o.u0 - ab, u1: o.u1 - ab }));
      if (!dorfrankenJetzt && (bauSchaden === 1 || bauSchaden === 2 || feuchteWand || rankenWand) && wandLaenge >= 2.2 && !(kurvenHaus && k < 2)) {
        const saat = Math.floor(glutHash(x1, boden, z1) * 4294967295);
        const zurGasse = hausReferenz && wx * hausReferenz.vorne[0] + wz * hausReferenz.vorne[1] > -.2;
        if (zurGasse || bauSchaden === 2 || feuchteWand || rankenWand) baueHausbewuchs(tri, [x1,z1], [x2,z2], [wx,wz],
          terrain.hoeheAn, oben, bauSchaden === 2 || (rankenWand && strassenWand > .53) ? 2 : 1,
          saat, k === tuerWand && !verwachsen ? eingangU : null, WANDRANKE, rankenWand && strassenWand > .53 && k !== hauptWand,
          efeuLoecher);
      }
      if (k === verfallWand && hausverfall) {
        // Dachnahe Ranken stehen in Wasserspuren. Dachüberstände und der Zugang bleiben frei.
        const saat = Math.floor(glutHash(x1 + .24, boden + .7, z1) * 4294967295);
        if (!dorfrankenJetzt) baueHausbewuchs(tri, [x1, z1], [x2, z2], [wx, wz], terrain.hoeheAn,
          oben - .16, stufeJetzt >= 2 ? 2 : 1, saat, k === tuerWand ? eingangU : null, WANDRANKE, stufeJetzt >= 2, efeuLoecher);
        if (stufeJetzt >= 2) {
          const u = wandLaenge * .25;
          const [tx, tz] = wandRichtung;
          baueRuinenschutt(tri, [x1 + u * tx, z1 + u * tz], wandRichtung, [wx, wz], terrain.hoeheAn, saat,
            (x, z) => Math.abs(milbingerQuerabstand(x, z)) < 7.6
              || (k === tuerWand && Math.abs((x - eingangX) * tx + (z - eingangZ) * tz) < 1.06)
              || imPolygon([x,z], p) || tuerUmfeld.some(ring => imPolygon([x,z], ring)));
        }
      } else if (!dorfrankenJetzt && milbingerWand && stufeJetzt > 0 && wz < -.56 && wandLaenge > 4.2 && !feuchteWand) {
        // Der Wurzelfuß liegt in der kühleren Ecke. Die Eingangsschwelle bleibt frei.
        const ende = k !== tuerWand || eingangU > wandLaenge * .37 ? .32 : .98;
        const anfang = ende < .5 ? .02 : .68;
        baueHausbewuchs(tri, [x1+(x2-x1)*anfang,z1+(z2-z1)*anfang],
          [x1+(x2-x1)*ende,z1+(z2-z1)*ende], [wx,wz], terrain.hoeheAn, oben-.15, 1,
          Math.floor(glutHash(x1,boden+.37,z1)*0x7fffffff), null, WANDRANKE, false, efeuLoecherAb(anfang * lochLaenge));
      }
      const giebelwuchs = efeu && giebelProfil &&
        wandLaenge>=4 && !spalt && !einsturz;
      if (teile && dorfrankenJetzt && !spalt && !einsturz && wandLaenge>=1.5 &&
          (giebelwuchs || rankenWand || bauSchaden===2 || k===verfallWand || k===efeuecke ||
            (milbingerWand && stufeJetzt>0 && wz<-.56))) {
        const wand: Parameters<typeof dorfRanke>[1] = {start:[x1,z1],normal:[wx,wz],laenge:wandLaenge,boden:grund,
          oeffnungen:wandLoch,traufe:oben-.15,feuchte:Math.min(1,(ortsprofil?.feuchte??0)+.46),
          saat:Math.floor(glutHash(x1,boden+.41,z1)*0x7fffffff)};
        if (giebelwuchs) {
          const [x3,z3]=p[(k+2)%(p.length-1)];
          giebelefeu(teile,efeu,wand,holzAb,(x3-x2)*wx+(z3-z2)*wz>.1);
        } else if(!wildwaende) dorfRanke(teile,wand);
      }
      if (!dorfrankenJetzt && efeuecke >= 0 && (k === efeuecke || k === (efeuecke + p.length - 2) % (p.length - 1)) && !stallWand && !einsturz && !spalt) {
        const vorn = k === efeuecke, lage = glutHash(mx0 + k, 7.79, mz0);
        const breit = Math.min(vorn ? 3.2 + 2.0 * lage : 2.3 + 1.5 * lage, wandLaenge * .55) / wandLaenge;
        const anfang = vorn ? 0 : 1 - breit, ende = vorn ? breit : 1;
        // Läden schlagen neben dem Fenster auf, unter der Laube bleibt der Balkonboden frei.
        const frei = efeuLoecherAb(anfang * lochLaenge).map(o => o.y0 > boden + .5 ? { ...o, u0: o.u0 - .42, u1: o.u1 + .42 } : { ...o, u0: o.u0 - .35, u1: o.u1 + .35 });
        const dach = schaulaubeTiefe && k === tuerWand ? boden + (ebenen - 1) * geschoss - .25 : oben - .15;
        feinteil = true;
        baueHausbewuchs(tri, [x1 + (x2 - x1) * anfang, z1 + (z2 - z1) * anfang], [x1 + (x2 - x1) * ende, z1 + (z2 - z1) * ende],
          [wx, wz], terrain.hoeheAn, dach, 2, Math.floor(glutHash(x1, boden + .41, z1) * 0x7fffffff),
          k === tuerWand ? eingangU - anfang * lochLaenge : null, WANDRANKE, true, frei, { seite: vorn ? -1 : 1, stock: geschoss * (.95 + .25 * lage) });
        feinteil = false;
      }
      if (!dorfrankenJetzt && (k === hauptWand || (spalt && westDetail))) {
        const saat = Math.floor(glutHash(x1,oben,z1)*0x7fffffff);
        // In der kühleren Ecke am nördlichen Wandende bleibt der Wurzelfuß feucht.
        const drehe = z2 > z1 ? 1 : -1;
        const anker = spalt ? Math.min(.92,spalt.bis+.04) : drehe > 0 ? .09 : .88;
        const abstand = Math.min(.22,1.35/wandLaenge);
        const P = (t: number,y: number,v: number): Rankenpunkt => {
          const k = Math.min(.99,Math.max(.01,t));
          return { ort: [x1+(x2-x1)*k+wx*v,y,z1+(z2-z1)*k+wz*v], aussen:[wx,0,wz] };
        };
        const wurzel = P(anker,0,.22);
        wurzel.ort[1] = terrain.hoeheAn(wurzel.ort[0],wurzel.ort[2])-.04;
        const bodenWurzel = wurzel.ort[1], hoch = oben-bodenWurzel;
        if (hoch > 1.2) baueRankenkurve(tri,[wurzel,
          P(anker-drehe*abstand*.18,bodenWurzel+hoch*.15,.22),
          P(anker+drehe*abstand*.13,bodenWurzel+hoch*.33,.20),
          P(anker+drehe*abstand*.47,bodenWurzel+hoch*.55,.19),
          P(anker+drehe*abstand*.15,bodenWurzel+hoch*.79,.21),
          P(anker+drehe*abstand*.69,oben-.21,.27),
        ],saat,WANDRANKE,true,!spalt);
      }

      /**
       * Sockel und Gesimse — die zwei waagerechten Linien, an denen man ein Haus
       * als Haus liest.
       *
       * Ohne sie ist eine Wand eine Fläche von der Traufe bis zum Boden, und ein
       * zweistöckiges Haus unterscheidet sich von einem einstöckigen nur durch die
       * Zahl der Fensterreihen. 1.820 der 2.033 Gebäude haben zwei Ebenen — die
       * Geschossteilung ist damit das häufigste Merkmal der Region und war das
       * einzige, das gar nicht gezeigt wurde.
       *
       * Beides sind aufgesetzte Bänder wie die Fenster, keine Rücksprünge in der
       * Wand: zwei Dreiecke statt einer Triangulierung mit Aussparung.
       */
      const band = (yUnten: number, hoch: number, vor: number, farbe: THREE.Color) => {
        const abschnitt = (a: number, b: number) => {
          const P = (u: number, y: number): [number, number, number] =>
            [x1 + wandRichtung[0]*u + wx*vor, y, z1 + wandRichtung[1]*u + wz*vor];
          quad(P(a,yUnten), P(b,yUnten), P(b,yUnten+hoch), P(a,yUnten+hoch), farbe);
        };
        if (zugang && yUnten < zugang.y1 && yUnten + hoch > zugang.y0) {
          abschnitt(0, zugang.u0);
          abschnitt(zugang.u1, wandLaenge);
        } else abschnitt(0, wandLaenge);
      };
      if (wandLaenge >= 2.5) {
        if (!modern && (referenzHaus || tiefeDetails)) {
          const K=fassadenKasten(quadNach,[x1,z1],[(x2-x1)/wandLaenge,(z2-z1)/wandLaenge],[wx,wz]);
          const abschnitte = zugang ? [[0,zugang.u0-.12],[zugang.u1+.12,wandLaenge]] : [[0,wandLaenge]];
          if (HOF_BODEN_AN || tiefeDetails) baueHofsockel(quadNach,[x1,z1],[(x2-x1)/wandLaenge,(z2-z1)/wandLaenge],
            [wx,wz],abschnitte.filter(([a,b]) => b > a) as [number,number][],fuss-.06,boden+.34,terrain.hoeheAn,SOCKEL,
            dachbruchHaus || tiefeDetails ? SOCKEL : RAHMEN, westAnschlussJetzt ? nutzung?.zustand : undefined);
          else for(const [a,b] of abschnitte) {
            K(a,b,fuss-0.06,boden+0.34,0.015,0.13,SOCKEL);
            K(a,b,boden+0.34,boden+0.41,0.01,0.17,RAHMEN);
          }
          if (spalt) {
            const a = wandLaenge*spalt.von, b = wandLaenge*spalt.bis;
            K(0,a,holzAb-.15,holzAb+.02,.02,.13,REFERENZ_HOLZ);
            K(b,wandLaenge,holzAb-.15,holzAb+.02,.02,.13,REFERENZ_HOLZ);
          } else if (putzbruch) {
            K(0,wandLaenge*.192,holzAb-.15,holzAb+.02,.02,.13,TUER);
            K(wandLaenge*.795,wandLaenge,holzAb-.15,holzAb+.02,.02,.13,TUER);
            const P = (t: number, y: number, v: number): [number, number, number] =>
              [x1+(x2-x1)*t+wx*v,y,z1+(z2-z1)*t+wz*v];
            baueBruchholz(tri,P(.187,holzAb-.064,.071),P(.383,holzAb-.19,.28),.129,.161,321320,true,true);
            baueBruchholz(tri,P(.806,holzAb-.062,.07),P(.623,holzAb-.27,.18),.13,.14,321321,true,true);
          } else if(Number.isFinite(holzAb)) K(0,wandLaenge,holzAb-0.15,Math.min(oben,holzAb)+0.02,0.02,0.13,TUER);
        } else if (!modern && !milbingerBoden && !fertigarage) band(boden, 0.34, 0.05, SOCKEL);
        for (let e = 1; e < ebenen; e++) {
          if (fassadenWand && e === ebenen - 1 && Number.isFinite(holzAb)) continue;
          // D759: Das Band trug die Dachfarbe und damit das Ziegelbild, von nahem ein grün gestreifter Streifen.
          // Wo das Holz beginnt, liegt der Schwellbalken; zwischen zwei Putzgeschossen läuft der Putz durch.
          if (HAUSAUSBAU_AN || heute) { if (Math.abs(boden + e * geschoss - holzAb) < .3 && !putzbruch) band(holzAb - .10, .19, .07, SPARREN); continue; }
          if (!putzbruch || e < ebenen - 1) band(boden + e * geschoss - .07, .14, .07, DACH);
        }
      }

      if (teile && werkstatt && hatTuer) werkstatthof(teile,{x:x1,z:z1,nx:wx,nz:wz,
        laenge:wandLaenge,eingangU,tuerBreite,grund,frei});
      const blockfront = wohnblock && wz>.25 && wandLaenge>=dorf.wohnblock.wandAbM && !zugang;
      if (wildwaende && !giebelwuchs && !stallWand && !spalt && !einsturz && !blockfront && wandLaenge>=1.5) {
        // Reihenhäuser teilen Brandwände. Wo vor der ganzen Wand
        // schon das Nachbarhaus steht, gibt es weder Bodenlicht noch
        // Platz für Wurzeln. Prüfabstand 0,6 m (Setzung).
        const {kollision}=ladeUmfeld();
        const aussen=[.12,.5,.88].some(t=>{
          const x=x1+(x2-x1)*t+wx*.6, z=z1+(z2-z1)*t+wz*.6;
          const [u,v]=kollision.schiebeRaus(x,z);
          return Math.hypot(u-x,v-z)<.001;
        });
        wildwaende.push({brandwand:!aussen,start:[x1,z1],normal:[wx,wz],laenge:wandLaenge,boden:grund,
          oeffnungen:wandLoch,traufe:oben,hausprobe:glutHash(mx0,17.24,mz0),
          saat:Math.floor(glutHash(x1,oben+.41,z1)*0x7fffffff)});
      }
      if (!wildwaende && teile && !giebelwuchs && !stallWand && !bewohntHaus && wandLaenge>=4 && !spalt && !einsturz && !rankenWand &&
          !blockfront && (zugang || (stufeJetzt===2 && wz<-.2))) {
        // Feuchte Wandstreifen neben den Öffnungen. Die Kellerfeuchte allein
        // entscheidet nicht über den Wuchs an einem defekten Dachablauf.
        const feuchte = Math.min(1,ortsprofil!.feuchte+(stufeJetzt===2?.37:.16));
        const streifen = 2;
        for (let j=0;j<streifen;j++) {
          const u=j*wandLaenge/streifen;
          dorfRanke(teile,{start:[x1-wz*u,z1+wx*u],normal:[wx,wz],laenge:wandLaenge/streifen,
            boden:grund,oeffnungen:wandLoch.map(o=>({...o,u0:o.u0-u,u1:o.u1-u})),traufe:oben,
            feuchte,saat:Math.floor(glutHash(x1+u,oben,z1)*0x7fffffff)});
        }
      }
      if (teile && !stallWand && !zugang && wandLaenge >= 4) {
        if (!beet && bewohntHaus && wohnhaus && wz > .36 && traufseitig) {
          beet = nutzbeet(teile, { x:(x1+x2)/2, z:(z1+z2)/2, nx:wx, nz:wz, grund, frei });
        }
        // Sonne und Feuchte entscheiden über den Standort. Erst nach Wahl des
        // tatsächlichen Dachkörpers darf die Pflanze über die Traufe greifen.
        if (!wildwaende && !giebelwuchs && !blockfront && !bewohntHaus && !spalt && !einsturz && k !== verfallWand && !rankenWand && !bauSchaden) {
          const feuchte = Math.min(1, ortsprofil!.feuchte + (durchfeuchtet ? .23 : 0) - .07*wz);
          const wert = feuchte + (traufseitig ? .23 : 0) + .19*glutHash(x1,oben,z1);
          if (wert > rang && feuchte >= dorf.wuchs.feuchteMin) {
            rang = wert;
            rankwand = { start: [x1,z1], normal: [wx,wz], laenge: wandLaenge, boden: grund,
              oeffnungen: wandLoch, traufe: oben, saat: Math.floor(glutHash(x1,oben,z1)*0x7fffffff), feuchte };
          }
        }
      }
      if (modern && ebenen >= 2 && !garage && !stallWand && !NUTZBAU.has(g.art) && (blockfront || k === tuerWand) &&
          wandLaenge >= 6.5 && geschoss >= 2.55 && (blockfront || glutHash(mx0,7.67,mz0) < modern.balkon)) {
        const y = boden+geschoss, halb = blockfront ? wandLaenge/2-1.6 : Math.min(5.4, wandLaenge*.39);
        const links = wandLaenge/2-halb, rechts = wandLaenge/2+halb;
        const felder=blockfront ? Math.ceil((rechts-links)/4.3) : 1;
        const fugen=dorfmass ? balkonfugen(links,rechts,felder,fensterReihen[1]??[],wandLaenge) : undefined;
        const von=fugen?.[0] ?? links, bis=fugen?.[felder] ?? rechts;
        // Betonplatte nur an einer Wand mit freiem Vorfeld und Fensterachse im Obergeschoss.
        if ((!dorfmass || !hatTuer || sturz+.16 <= y-.18) &&
            fensterReihen[1]?.some(t => t*wandLaenge > von+.7 && t*wandLaenge < bis-.7) &&
            [von,wandLaenge/2,bis].every(u => {
              const x=x1-wz*u+wx*1.08, z=z1+wx*u+wz*1.08;
              return grund(x,z) < y-2.4 && !imPolygon([x,z],p) && !tuerUmfeld.some(r=>imPolygon([x,z],r));
            })) {
          for(let j=0;j<felder;j++) {
            const a=fugen?.[j] ?? von+j*(bis-von)/felder, b=fugen?.[j+1] ?? von+(j+1)*(bis-von)/felder;
            betonbalkon(quadNach,[x1,z1],[wx,wz],a,b-.05,y,SICHTBETON,RINNE,musterblock);
            if (teile && blockfront) balkonranken.push({
              start:[x1-wz*a,z1+wx*a],normal:[wx,wz],laenge:b-.05-a,balkon:y,
              boden:grund,oeffnungen:wandLoch.map(o=>({...o,u0:o.u0-a,u1:o.u1-a})),traufe:oben,
              feuchte:Math.min(1,ortsprofil!.feuchte+.54),saat:Math.floor(glutHash(x1+a,oben,z1)*0x7fffffff),
            });
          }
          schaulaubeSteht = true;
          if (teile && stufeJetzt === 2 && wz > -.45) {
            const u = von+.49;
            dorfGehoelz(teile,{ wurzel:[x1-wz*u+wx*.59,y,z1+wx*u+wz*.59], balkon:true,
              saat:Math.floor(schadSaat*0x7fffffff), feuchte:ortsprofil!.feuchte+(blockfront?.5:0), frei:oben-y-.45 });
          }
        }
      }
      // D759: Laube über dem Eingang. Sie nimmt der alten Laube an der Traufe und dem Vordach den Platz.
      if (schaulaubeTiefe && k === tuerWand && wandLaenge >= 6.5 && !spalt && !putzbruch && !einsturz && !stallWand &&
          (!dorfmass || (geschoss >= 2.6 && sturz+.16 <= boden + (ebenen-1)*geschoss - .25))) {
        const weit = wandLaenge <= 13 ? wandLaenge - .7 : Math.max(6, wandLaenge * .52);
        const links = Math.max(.35, Math.min(wandLaenge - .35 - weit, eingangU - weit / 2));
        const [von,bis] = dorfmass ? balkonfugen(links,links+weit,1,fensterReihen[ebenen-1]??[],wandLaenge) : [links,links+weit];
        // Balkontür: das Fenster, das der Laubenmitte am nächsten liegt, bekommt unten eine Füllung.
        const achsen = (fensterReihen[ebenen - 1] ?? []).map(t => t * wandLaenge);
        const u = achsen.sort((a, b) => Math.abs(a - (von + bis) / 2) - Math.abs(b - (von + bis) / 2))[0];
        baueSchaulaube(fassadenKasten(quadNach, [x1, z1], [(x2 - x1) / wandLaenge, (z2 - z1) / wandLaenge], [wx, wz]), {
          von, bis, y: boden + (ebenen - 1) * geschoss + .02, tiefe: schaulaubeTiefe, stufe: stufeJetzt, saat: glutHash(mx0, 7.61, mz0),
          tuer: u === undefined ? undefined : { u, bis: fensterUnterkante(ebenen - 1), breite: breiteF },
        }, SCHALUNG_TOENE);
        schaulaubeSteht = true;
      }

      // Der Rahmen bleibt vor der Wand. Die vier Laibungsflächen reichen ohne Spalt
      // bis zum Blatt bzw. Glas. Die Seiten zeigen ins Lichtmaß, auch bei gedrehten Wänden.
      const fasche = block ? blockwand(block,x1,z1,wx,wz,boden,oben,wandLoch) : quad;
      const laibung = (x: number, z: number, a: number, y0: number, y1: number, hinten: number,
        vorne: number, rand: number, ton: THREE.Color, tuer: boolean) => {
        const [dx,dz] = wandRichtung;
        const P = (u: number, y: number, v: number): [number, number, number] => [x+dx*u+wx*v, y, z+dz*u+wz*v];
        // An 1709 läuft derselbe Putz über die Vorderkante bis zum Rahmen.
        if(musterblock) ton=WAND;
        // D1724: Die Sockelrolle projiziert Efeu über die Welthöhe.
        // Auf der ebenen Schwelle wird daraus eine einzige gestreckte
        // Texturzeile. Die gesamte Türlaibung ist mineralischer Beton.
        else if(WILDWUCHS_AN && tuer && heute && ton===SOCKEL) ton=SICHTBETON;
        const streifen = (l: number, r: number, lo: number, hi: number) =>
          fasche(P(l,lo,vorne), P(r,lo,vorne), P(r,hi,vorne), P(l,hi,vorne), ton);
        const unten = tuer ? y0 : y0-rand, oben = y1 + (tuer ? .09 : rand);
        if (hinten > vorne) { streifen(-a-rand, a+rand, unten, oben); return; } // flache Vergleichsstufe
        feinteil = !tuer && HAUSAUSBAU_AN;
        streifen(-a-rand,-a,unten,oben);
        streifen(a,a+rand,unten,oben);
        if (!tuer) streifen(-a,a,unten,y0);
        streifen(-a,a,y1,oben);
        feinteil = false;
        const innen=block ? blocklaibung(block,x1,z1,wx,wz,boden,vorne) : quadNach;
        const ab = positionen.length;
        innen(P(-a,y0,hinten),P(-a,y0,vorne),P(-a,y1,vorne),P(-a,y1,hinten),ton,[dx,0,dz]);
        innen(P(a,y0,vorne),P(a,y0,hinten),P(a,y1,hinten),P(a,y1,vorne),ton,[-dx,0,-dz]);
        innen(P(-a,y0,vorne),P(-a,y0,hinten),P(a,y0,hinten),P(a,y0,vorne),ton,[0,1,0]);
        innen(P(-a,y1,hinten),P(-a,y1,vorne),P(a,y1,vorne),P(a,y1,hinten),ton,[0,-1,0]);
        if(block) return;
        laibungen.push({ ab, bis: positionen.length, nx: wx, nz: wz, d: wx*x + wz*z });
      };

      // Podest und Schlupftür im Tennentor teilen denselben Antritt.
      const steinzugang = (tuer: Oeffnung, zufahrt: boolean, probe: ReturnType<typeof vorfeld>) => {
        const hoehe = nahboden ?? terrain.hoeheAn;
        const ab = positionen.length;
        const zahl = baueSteinzugang(!wieGebaut ? quadNach : (a,b,c,d,f,aussen) => { quadNach(a,b,c,d,f,aussen); if (aussen[1] === 1) melde([a,b,c,d]); }, tuer, probe, terrain.tiefsteWand ??
          ((ax,az,bx,bz,hub = 0) => Math.min(hoehe(ax,az), hoehe(bx,bz)-hub)), wieGebaut ? SICHTBETON : SOCKEL, zufahrt); // Der Sockelstoff zieht auf Trittflächen Streifen.
        meldeZugang(ab, zahl === 1 ? 'podest' : zufahrt ? 'rampe' : 'treppe');
        return zahl;
      };
      // Haustür
      if (hatTuer) {
        const t = eingangU/wandLaenge;
        const cx = x1 + (x2 - x1) * t, cz = z1 + (z2 - z1) * t;
        const ex = (x2 - x1) / wandLaenge * tuerBreite / 2;
        const ez = (z2 - z1) / wandLaenge * tuerBreite / 2;
        const o = dorfmass && !garage ? -dorfmass.laibungM : tuerEingelassen ? -.14 : .06;
        const y0 = eingangBoden + .02, y1 = sturz;
        const tuer = { x: cx, z: cz, nx: wx, nz: wz, breite: tuerBreite, unten: y0, oben: y1 };
        if (AUFNAHME.laeuft) AUFNAHME.laeuft.tuer = tuer;
        aufnahme?.eingang?.(tuer);
        const altTreppe = platz && !lokaleSchwelle && !(reparatur && tuerAusgebaut);
        // Auch die niedrigen D740-Stufen erhalten dieselbe Gründung.
        const podest = antritt && (antritt.noetig || (altTreppe &&
          [-1,0,1].some(s => [.12,.72].some(v => y0-antritt.grund(s*(tuerBreite/2 + (garage ? 0 : .22)),v) > .20))))
          ? steinzugang(tuer, garage, antritt) : 0;
        const platten = (ort: readonly number[]) => {
          if (podest) return;
          const ab = positionen.length;
          baueHoftrittplatten(quadNach, zugangNeu ? [cx,cz] : ort, [wx,wz],
            zugangNeu && nahboden ? nahboden : terrain.hoeheAn, Math.floor(glutHash(cx,y0,cz)*4294967295), SOCKEL);
          meldeZugang(ab, 'platten');
        };
        const rolltor = heute && garage && !g.fassade && !tuerAusgebaut;
        if (rolltor) {
          sektionaltor(quadNach,tuer,bewohntHaus && klein >= 3.4,TORBLECH,werkraum,werkbank,!!front);
          if (!kalk && oben-y1>.48) sturzriss(quadNach,tuer,-1,Math.min(1.34,oben-y1-.14),schadSaat);
        }
        if (!tuerAusgebaut && !rolltor) quad(
          [cx - ex + wx * o, y0, cz - ez + wz * o],
          [cx + ex + wx * o, y0, cz + ez + wz * o],
          [cx + ex + wx * o, y1, cz + ez + wz * o],
          [cx - ex + wx * o, y1, cz - ez + wz * o],
          heute && !g.fassade ? tuerblatt : reparatur ? TUERLACK : TUER,
        );
        if (heute && !rolltor && !g.fassade && !tuerAusgebaut && !tennentor && !reparatur)
          haustuer(quadNach,tuer,o,tuerrahmen,RINNE);
        const r = .09;
        if (!tuerAusgebaut) laibung(cx,cz,tuerBreite/2,y0,y1,o,front ? .004 : tennentor ? -.06 : .04,front ? .038 : tuerBreite*.07,front ? RINNE : SOCKEL,true);
        if (betontor) {
          baueBetontor(quadNach,[x1,z1],wandRichtung,eingangU,tuerBreite/2,boden,y1,bruchRand,
            glutHash(cx,boden,cz),SICHTBETON,BRUCHBETON,TORBLECH);
        } else if (tuerAusgebaut) {
          const K=fassadenKasten(quadNach,[cx,cz],[(x2-x1)/wandLaenge,(z2-z1)/wandLaenge],[wx,wz]);
          const a=tuerBreite/2, versatz = dorfmass && !garage ? .14 - dorfmass.laibungM : 0;
          const tuerholz = heute && !g.fassade ? tuerblatt : fassadenbaukasten && reparatur ? TUERLACK : REFERENZ_HOLZ;
          const tuerstock = fassadenbaukasten && reparatur ? FASSADEN_ERSATZHOLZ : RAHMEN;
          // Aufgedoppelte Füllungen und Querfriese statt einer aufgeklebten Türfläche.
          for(let b=0;b<4;b++) K(-a+.055+b*(tuerBreite-.11)/4,-a+.055+(b+1)*(tuerBreite-.11)/4-.008,y0+.12,y1-.12,-.135+versatz,-.115+versatz,tuerholz);
          for(const y of [y0+.12,y0+.92,y1-.15]) K(-a+.03,a-.03,y,y+.075,-.115+versatz,-.075+versatz,heute && !g.fassade ? tuerrahmen : TUER);
          K(-a-.13,-a,y0,y1+.13,-.16+versatz,.08,tuerstock);
          K(a,a+.13,y0,y1+.13,-.16+versatz,.08,tuerstock);
          K(-a,a,y1,y1+.13,-.16+versatz,.08,tuerstock);
          if (!referenzHaus) {
            K(-a,-a+.04,y0,y1,-.14+versatz,.005,tuerstock);
            K(a-.04,a,y0,y1,-.14+versatz,.005,tuerstock);
          }
          // Zurückgesetzte Brettertür, Füllungen, Schloss und Drücker.
          K(-a,a,y0,y1,-.18+versatz,-.14+versatz,TUER);
          K(a-.16,a-.10,y0+.92,y0+1.16,-.10+versatz,-.06+versatz,RINNE);
          K(a-.22,a-.08,y0+1.08,y0+1.12,-.06+versatz,.015+versatz,RINNE);
          const grund = Math.min(...[-a-.18,a+.18].flatMap(u=>[-.14,.38].map(v=>
            terrain.hoeheAn(cx+(x2-x1)/wandLaenge*u+wx*v,cz+(z2-z1)/wandLaenge*u+wz*v))))-.12;
          if (lokaleSchwelle) K(-a-.17,a+.17,lokaleSchwelle.grund,y0+.015,-.14+versatz,.50,FELDSTEIN);
          else K(-a-.18,a+.18,Math.min(grund,y0-.06),y0+.015,-.14+versatz,.38,SOCKEL);
          if (HOF_BODEN_AN && hausReferenz?.eingang) platten(hausReferenz.eingang);
        }
        if (reparatur && !rolltor && (!fassadenbaukasten || !tuerAusgebaut)) {
          const K = fassadenKasten(quadNach, [cx,cz], [wandRichtung[0], wandRichtung[1]], [wx,wz]);
          const a = tuerBreite / 2;
          K(-a-.15,-a-.025,y0,y1+.13,.04,.155,ERSATZHOLZ);
          K(a+.025,a+.15,y0,y1+.13,.04,.155,ERSATZHOLZ);
          K(-a-.025,a+.025,y1+.035,y1+.13,.04,.155,ERSATZHOLZ);
          K(-a+.06,a-.06,y0+.24,y0+.35,.061,.092,TUERLACK);
          K(-a+.06,a-.06,y1-.38,y1-.27,.061,.092,TUERLACK);
          K(a-.22,a-.10,y0+1.0,y0+1.06,.072,.125,RINNE);
          K(-a-.15,a+.15,Math.min(terrain.hoeheAn(cx+wx*.40,cz+wz*.40)-.17,y0-.06),y0+.045,.015,.425,SOCKEL);
          platten([cx,cz]);
        }
        if (reparatur && tuerAusgebaut && !referenzHaus) platten([cx,cz]);
        // D740: Freitreppe, wo das Gelände vor der Schwelle tiefer liegt (meist an der Straßenseite, die unverändert bleibt).
        const abTreppe = positionen.length;
        const stufen = podest || (!zugangNeu && altTreppe
          ? baueFreitreppe(quadNach, [cx, cz], [wandRichtung[0], wandRichtung[1]],
            [wx, wz], tuerBreite / 2 + (garage ? 0 : .22), y0, nahboden ?? terrain.hoeheAn, SOCKEL, garage) : 0);
        meldeZugang(abTreppe, garage ? 'rampe' : 'treppe');
        if (wieGebaut && !garage && !tennentor) {
          if (podest && antritt && antritt.luft > HAUSFUSS.gelaender.abM) sicherePodest(quadNach, [cx,cz], [wandRichtung[0],wandRichtung[1]], [wx,wz], .6, y0, podest, antritt.grund, GUSSEISEN,
            Math.floor(glutHash(cx, 18.61, cz) * 4294967295));
          grasfrei.push([[-.7,-.6],[.7,-.6],[.7,.1],[-.7,.1]].map(([u,v]) => [cx + wandRichtung[0]*u + wx*v, cz + wandRichtung[1]*u + wz*v] as const));
          const auftritt = podest ? undefined : baueStufe(quadNach, [cx,cz], [wandRichtung[0],wandRichtung[1]], [wx,wz], tuerBreite, y0, grund, SICHTBETON, MOOSFUGE);
          if (auftritt) melde(auftritt);
        }
        HAUSSITZPROBE.liste?.push({ haus: g, art: 'tuer', x: cx, z: cz, nx: wx, nz: wz, halb: tuerBreite / 2, y: y0, stufen });
        /**
         * Vordach über der Haustür — ein kleines Pultdach auf zwei Kopfbändern.
         *
         * Es ist das Bauteil, das die Tür als Eingang liest und nicht als
         * dunkles Rechteck: Ein Dach über einer Öffnung heisst, hier geht man
         * hinein. 0,95 m vor die Wand, je 0,35 m breiter als die Tür. Oberseite
         * in Dachfarbe, Untersicht und Stirn in Zimmermannsholz, die
         * Kopfbänder heller — sie stehen im Licht, das die Untersicht nicht
         * bekommt. Zehn Dreiecke.
         */
        // Reicht die Wandhöhe für die gewählte Bauart nicht, kommt eine flachere derselben Bauzeit, sonst keine.
        if (wieGebaut && wohnhaus && !schaulaubeSteht && !tennentor) vordachfolge(zeit, glutHash(cx, 18.59, cz)).some(art => baueVordach(quadNach, [cx,cz], [wandRichtung[0],wandRichtung[1]], [wx,wz],
          art, tuerBreite, y1, oben,
          { dach: reparatur ? REPARATUR_BLECH : DACH, holz: SPARREN, schalung: SPARREN, beton: SICHTBETON, blech: RINNE, stahl: GUSSEISEN }));
        if (!wieGebaut && wohnhaus && !schaulaubeSteht && (!dorfmass || y1+.74 < oben)) {
          const dx = (x2 - x1) / wandLaenge, dz = (z2 - z1) / wandLaenge;
          const P = (a: number, y: number, vor: number): [number, number, number] =>
            [cx + dx * a + wx * vor, y, cz + dz * a + wz * vor];
          const vb = tuerBreite / 2 + 0.35, vt = 0.95, yV0 = y1 + r + 0.22, yV1 = yV0 + 0.40;
          const nachVorn: [number, number, number] = [wx, 0, wz];
          quadNach(P(-vb, yV0, vt), P(vb, yV0, vt), P(vb, yV1, 0.02), P(-vb, yV1, 0.02),
            reparatur ? REPARATUR_BLECH : DACH, [wx, 1, wz]);
          quadNach(P(-vb, yV0 - 0.08, vt), P(vb, yV0 - 0.08, vt), P(vb, yV1 - 0.08, 0.02), P(-vb, yV1 - 0.08, 0.02),
                   TUER, [0, -1, 0]);
          quadNach(P(-vb, yV0 - 0.08, vt), P(vb, yV0 - 0.08, vt), P(vb, yV0, vt), P(-vb, yV0, vt),
            reparatur ? BLECHFALZ : TUER, nachVorn);
          for (const s of [-1, 1]) {
            const a = s * (vb - 0.15);
            quadNach(P(a - 0.05, yV0 - 0.95, 0.02), P(a + 0.05, yV0 - 0.95, 0.02),
                     P(a + 0.05, yV0 - 0.12, vt - 0.2), P(a - 0.05, yV0 - 0.12, vt - 0.2), SPARREN, nachVorn);
          }
        }
      }

      /**
       * Fenster: Scheibentiefe 18 cm wie D296, auch ohne Detailausbau.
       * In der Probe ist das Wandfeld bereits ausgespart. Fasche und Laibung
       * umschliessen die Öffnung, die opake Scheibe schliesst die Gebäudehülle.
       */
      const laenge = wandLaenge;
      if (laenge < 2.2) continue;
      const nx = wx, nz = wz;
      if (tennentor) {
        const { y0, y1 } = tennentor, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
        const tor = { x: cx, z: cz, nx, nz, breite: 3.6, unten: y0, oben: y1 };
        if (AUFNAHME.laeuft && !AUFNAHME.laeuft.altbau) AUFNAHME.laeuft.tuer = tor;
        if (!hatTuer) aufnahme?.eingang?.(tor);
        if (torprobe?.noetig) steinzugang(tor, false, torprobe);
        // Zwei Flügel mit Schlagleiste. 10 cm Rücksprung als Setzung zwischen Wand und Türblatt (14 cm).
        const feld = (a: number, v: number, ton: THREE.Color) => wandFeld(cx+nz*a,cz-nx*a,cx-nz*a,cz+nx*a,
          y0,y1,ton,v,tuerLoch ? [tuerLoch] : []);
        feld(1.8,-.10,TUER);
        feld(.04,-.08,SPARREN);
        laibung(cx,cz,1.8,y0,y1,-.10,.05,.04,TUER,true);
        continue;
      }
      // D296: dieselben Achsen, Masse und Unterkanten wie die Wandaussparungen oben.
      for (const [ebene, reihe] of fensterReihen.entries()) {
        const reihenY = fensterUnterkante(ebene), regelB = breiteF, regelH = hoeheF;
        for (const [nr, t] of reihe.entries()) {
          const brett = front && nr === 1 ? front : undefined;
          const breiteF = brett?.brettBreiteM ?? regelB, hoeheF = brett?.brettHoeheM ?? regelH;
          const yUnten = reihenY + (brett ? regelH - hoeheF : 0);
          const cx = x1 + (x2 - x1) * t, cz = z1 + (z2 - z1) * t;
          if (ebene === 0) HAUSSITZPROBE.liste?.push({ haus: g, art: 'fenster', x: cx, z: cz, nx, nz, halb: breiteF / 2, y: yUnten });
          AUFNAHME.laeuft?.fenster.push({ x: cx, z: cz, nx, nz, breite: breiteF, unten: yUnten, oben: yUnten + hoeheF });
          const verbrettert = werkstatt && hatTuer ? Math.abs(t*wandLaenge-eingangU-(front?.brettAchseM ?? (tuerBreite/2+.75)))<.001 : heute && !g.fassade && bewohntHaus && ebene === 0 && glutHash(cx+14.2,yUnten,cz) < dorf.bretter;
          const zerbrochen = musterblock || (heute && (verbrettert || glutHash(cx+5.7,yUnten,cz) < dorf.scheibenverlust[stufeJetzt]))
            || (einsturz && !zielHaus && ebene === 0 && t < .4)
            || (dachruine && strassenWand > .36 && fensterDetails && glutHash(cx,yUnten,cz) < .64)
            || (durchfeuchtet && fensterDetails && glutHash(cx + 13.6, yUnten, cz) < (kollapsHaus ? .91 : .62))
            || (milbingerWand && !(giebelProfil && (ebene === 1 || k === tuerWand)) && stufeJetzt === 2 && fensterDetails && glutHash(cx+4.8,yUnten,cz)
              < (hausverfall ? k === verfallWand ? .77 : .41 : .23));
          const ex = (x2 - x1) / laenge * breiteF / 2, ez = (z2 - z1) / laenge * breiteF / 2;
          const o = dorfmass ? -dorfmass.laibungM : modern ? -dorf.werkstatt.laibungM : !fensterEingelassen ? .04 : fassadenWand ? -.23 : kollapsHaus && zerbrochen ? -.29 : -.18;
          const r = fassadenWand ? .08 : .11;
          const rx = (x2 - x1) / laenge * (breiteF / 2 + r);
          const rz = (z2 - z1) / laenge * (breiteF / 2 + r);
          const rahmen = fensterton ?? (fassadenWand || milbingerWand
            ? (yUnten >= holzAb ? REFERENZ_HOLZ : reparatur ? RAHMEN : SOCKEL)
            : HAUSAUSBAU_AN && yUnten >= holzAb ? SPARREN : wohnhaus || ortshaus ? RAHMEN : SOCKEL);
          laibung(cx,cz,breiteF/2,yUnten,yUnten+hoeheF,o,modern ? .009 : .025,modern ? .036 : r,modern ? SICHTBETON : rahmen,false);
          if (HAUSFRONT_AN || heute) raumFenster = { x: cx, z: cz, dx: (x2-x1)/laenge, dz: (z2-z1)/laenge,
            unten: yUnten, breite: breiteF, hoehe: hoeheF, seed: glutHash(cx + 17.7, yUnten, cz) };
          if (dorfmass && !modern && (zerbrochen || !(fassadenWand || milbingerWand))) {
            baueFassadenbank(quadNach,(u,y,v)=>[cx-nz*u+nx*v,y,cz+nx*u+nz*v],breiteF/2+.072,yUnten,o,.15,wandRichtung,[nx,nz],SICHTBETON);
          }
          if (modern) {
            const ab = positionen.length;
            const fenster={x:cx,z:cz,nx,nz,unten:yUnten,oben:yUnten+hoeheF,breite:breiteF};
            bankkontakt(quadNach,fenster,bankSchatten.copy(WAND));
            // Am verfallenen Block bleibt die Einfassung in der Mittelfassung.
            feinteil=!musterblock;
            fluegelfenster(quadNach,fenster,o,rahmen,!zerbrochen);
            feinteil=false;
            baueFassadenbank(quadNach,(u,y,v)=>[cx-nz*u+nx*v,y,cz+nx*u+nz*v],breiteF/2+.072,yUnten,o,.15,wandRichtung,[nx,nz],SICHTBETON);
            laibungen.push({ ab, bis:positionen.length, nx, nz, d:nx*cx+nz*cz });
            if (!kalk && verbrettert && oben-fenster.oben>.58) sturzriss(quadNach,fenster,1,.48,schadSaat);
          }
          // Hinter knapp der Haelfte der Wohnhausfenster brennt nachts Licht,
          // in Staellen und Hallen hinter jedem achten (D134).
          glutWert = (!BAUWELT_AN || bewohntHaus) && glutHash(cx, yUnten, cz) < (wohnhaus ? 0.45 : 0.12) ? 1 : 0;
          if (heute && zerbrochen) {
            const ab = positionen.length;
            glutWert = 0;
            const oeffnung = { x:cx, z:cz, nx,nz, unten:yUnten, oben:yUnten+hoeheF, breite:breiteF };
            let tiefe = 1.15;
            while (tiefe > (dorfmass ? -o+.04 : .38) && [-1,0,1].some(s => !imPolygon([cx-nx*tiefe+s*(ex-.14*nz),cz-nz*tiefe+s*(ez+.14*nx)],p))) tiefe -= .16;
            tiefe = Math.max(-o+.04,tiefe);
            if (musterblock) {
              const fuss=boden+ebene*geschoss;
              // Setzung: 18 cm Deckenstärke wie die auskragende Balkonplatte.
              innenraum(quadNach,oeffnung,o,tiefe,innenputz,fuss,{
                decke:fuss+geschoss-.18, licht:.72+.46*glutHash(cx+8.9,yUnten,cz),
              });
              fensterbruch(quadNach,oeffnung,o,tiefe,rahmen,FENSTER,
                glutHash(cx+5.7,yUnten,cz),glutHash(cx+2.6,yUnten,cz));
            } else innenraum(quadNach,oeffnung,o,tiefe,innenputz);
            laibungen.push({ ab, bis:positionen.length, nx, nz, d:nx*cx+nz*cz });
            if (verbrettert) {
              const kasten = fassadenKasten(quadNach,[cx,cz],wandRichtung,[nx,nz]);
              if (front) for (const x of [-breiteF/2,breiteF/2-front.anschlagM])
                kasten(x,x+front.anschlagM,yUnten,yUnten+hoeheF,-.21,.004,ERSATZHOLZ,true);
              for (let j=0; j<5; j++) {
                const y = yUnten+(front ? .10+j*.24 : j*hoeheF/5);
                const a = breiteF/2+(front ? front.ueberstandM*.75 : .09);
                kasten(-a,a,y,y+(front ? .18 : hoeheF*.176),.004,.062,j%2 ? ERSATZHOLZ : SCHALUNG_TOENE[2],!!front);
              }
            }
          } else if (zerbrochen) {
            // Ein Rest Glas sitzt in den unteren Ecken, der Raum dahinter bleibt offen sichtbar.
            const links: [number, number, number] = [cx-ex+nx*o,yUnten,cz-ez+nz*o];
            const rechts: [number, number, number] = [cx+ex+nx*o,yUnten,cz+ez+nz*o];
            const mitte: [number, number, number] = [cx+nx*o,yUnten+.02,cz+nz*o];
            tri(links,[links[0],yUnten+.31,links[2]],mitte,FENSTER);
            tri(mitte,[rechts[0],yUnten+.19,rechts[2]],rechts,FENSTER);
            if (dachruine && !tiefeDetails || durchfeuchtet) {
              const innen = fassadenKasten(quadNach, [cx,cz], wandRichtung, [nx,nz]);
              if (!durchfeuchtet) innen(-breiteF*.65,breiteF*.65,yUnten-.10,yUnten+hoeheF+.10,-.82,-.76,RUINEN_INNEN);
              else {
                const mauer = kollapsHaus ? -.62 : -.37;
                // Ein dunkler Innenabschluss lässt die Laibung tief lesen, ohne die Hülle zu öffnen.
                quadNach([cx-ex+nx*mauer,yUnten-.035,cz-ez+nz*mauer],[cx+ex+nx*mauer,yUnten-.035,cz+ez+nz*mauer],
                  [cx+ex+nx*mauer,yUnten+hoeheF+.035,cz+ez+nz*mauer],[cx-ex+nx*mauer,yUnten+hoeheF+.035,cz-ez+nz*mauer],RUINEN_INNEN,[nx,0,nz]);
              }
            }
          } else quad(
            [cx - ex + nx * o, yUnten, cz - ez + nz * o],
            [cx + ex + nx * o, yUnten, cz + ez + nz * o],
            [cx + ex + nx * o, yUnten + hoeheF, cz + ez + nz * o],
            [cx - ex + nx * o, yUnten + hoeheF, cz - ez + nz * o],
            FENSTER,
          );
          raumFenster = null;
          glutWert = 0;
          if (heute && zerbrochen) continue;
          if (modern) continue;
          // Eine offene Ladenhälfte braucht Platz bis zur nächsten Türzarge.
          const ladenFrei = (seite: number) => !dorfmass || !hatTuer || yUnten > sturz+.16 ||
            seite*(eingangU-t*laenge) <= 0 || Math.abs(eingangU-t*laenge) > breiteF + tuerBreite/2 + .40;
          if (referenzHaus || ((tiefeDetails || milbingerWand) && fensterDetails)) {
            const dx=(x2-x1)/laenge,dz=(z2-z1)/laenge;
            const K=fassadenKasten(quadNach,[cx,cz],[dx,dz],[nx,nz]);
            const a=breiteF/2, y0=yUnten, y1=yUnten+hoeheF;
            const rahmen = fassadenWand && reparatur ? FASSADEN_ERSATZHOLZ : RAHMEN;
            // D1700. Nur aufgesetzte 4–5,5 cm breite Leisten. Glas, Bank und die
            // vier Flächen der tragenden Laibung bleiben immer im Sonnenpass.
            feinteil = DORF_SCHATTEN && heute && !zerbrochen;
            K(-a,-a+.055,y0,y1,o+.006,o+.08,rahmen);
            K(a-.055,a,y0,y1,o+.006,o+.08,rahmen);
            K(-a+.055,a-.055,y0,y0+.055,o+.006,o+.08,rahmen);
            K(-a+.055,a-.055,y1-.055,y1,o+.006,o+.08,rahmen);
            if (!zerbrochen) {
              K(-.025,.025,y0+.055,y1-.055,o+.006,o+.065,rahmen);
              const sprossen = zieltreueHaus ? [.327,.674] : [.60];
              for (const t of sprossen) {
                const y = y0 + hoeheF*t;
                K(-a+.055,a-.055,y-.02,y+.02,o+.006,o+.065,rahmen);
              }
            }
            feinteil = false;
            if (fassadenWand || milbingerWand) {
              const punkt = (u: number, y: number, v: number): [number, number, number] =>
                [cx + dx*u + nx*v, y, cz + dz*u + nz*v];
              const steinbank = y0 < holzAb;
              baueFassadenbank(quadNach, punkt, a + .095, y0 - .012, o + .025, steinbank ? .19 : .13,
                [dx, dz], [nx, nz], steinbank ? SOCKEL : rahmen);
            } else K(-a-.16,a+.16,y0-.16,y0-.08,-.18,.28,RAHMEN);
            if (zerbrochen) {
              K(-a-.28,a+.28,y0-.18,y1+.25,-.93,-.84,RUINEN_INNEN);
              if (hausverfall && k === verfallWand && glutHash(cx+.4,y0,cz) < .63) {
                // Einzelne ausgerissene Ladenleiste hängt noch am oberen Beschlag.
                baueBruchholz(tri, [cx-dx*(a+.12)+nx*.11, y1-.10, cz-dz*(a+.12)+nz*.11],
                  [cx-dx*(a+.29)+nx*.23, y0+.20, cz-dz*(a+.29)+nz*.23],
                  .155, .063, Math.floor(glutHash(cx,y1,cz)*0x7fffffff), true, true);
              }
              continue;
            }
            const fensterSchaden = tiefeDetails || milbingerWand ? stufeJetzt : bauSchaden;
            if (fensterSchaden > 0 && (!zielHaus || !einsturz || t >= .4) && glutHash(cx - 1.7, y0, cz) < .33 + fensterSchaden * .1) {
              K(-a-.07,a+.07,y0+hoeheF*.27,y0+hoeheF*.40,-.035,.035,REFERENZ_HOLZ);
            }
            // An engen Achsen und bei einem Steckbrief ohne Läden bleibt der Rahmen frei.
            if ((fassadenWand || milbingerWand) && (g.fassade?.laeden === null || laenge / anzahl < 2.10)) continue;
            for(const seite of [-1,1]) {
              if (!ladenFrei(seite)) continue;
              const zustandLaden = glutHash(cx + seite * 1.7, y0, cz);
              if (fensterSchaden > 0 && zustandLaden < fensterSchaden * .26) continue;
              const winkel = seite * ladenOeffnung(zustandLaden, fensterSchaden);
              const c = Math.cos(winkel), s = Math.sin(winkel);
              const richtung=[dx*c+nx*s,dz*c+nz*s];
              const n=[nx*c-dx*s,nz*c-dz*s];
              const ursprung=[cx+dx*seite*(a+.15)+nx*.06,cz+dz*seite*(a+.15)+nz*.06];
              const L=fassadenKasten(quadNach,ursprung,richtung,n);
              const breite = Math.min(breiteF / 2, (laenge / anzahl - breiteF) / 2 - .16);
              if (breite < .18) continue;
              const lo = seite < 0 ? -breite : 0, hi = lo + breite;
              const ton = reparatur && glutHash(cx+seite,y0,cz)<.42
                ? (fassadenWand ? FASSADEN_ERSATZHOLZ : ERSATZHOLZ) : LADEN;
              for(let b=0;b<3;b++) L(lo+b*breite/3,lo+(b+1)*breite/3-.006,y0-.02,y1+.02,-.025,.025,ton);
              for(const y of [y0+.14,y1-.18]) L(lo,hi,y,y+.065,.025,.055,TUER);
              for(const y of [y0+.18,y1-.22]) L(seite<0 ? -.07 : 0,seite<0 ? 0 : .07,y,y+.045,.055,.075,RINNE);
            }
            continue;
          }
          if (BAUWELT_AN && !(zerbrochen && (dachruine || durchfeuchtet))) {
            /**
             * D289: Fensterkreuz und Vorhang. Ohne sie ist eine Scheibe eine schwarze Fläche; mit ihnen ein Fenster.
             * Kreuz in Rahmenfarbe 5 cm breit, Vorhang (helles Leinen) hinter jeder zweiten Wohnhausscheibe als
             * oberes Drittel — ein bewohntes Haus liest sich am Vorhang.
             */
            feinteil = HAUSAUSBAU_AN;
            const kx = (x2 - x1) / laenge * 0.025, kz = (z2 - z1) / laenge * 0.025, ov = o + 0.006;
            quad([cx - kx + nx * ov, yUnten, cz - kz + nz * ov], [cx + kx + nx * ov, yUnten, cz + kz + nz * ov],
                 [cx + kx + nx * ov, yUnten + hoeheF, cz + kz + nz * ov], [cx - kx + nx * ov, yUnten + hoeheF, cz - kz + nz * ov], RAHMEN);
            const qy = yUnten + hoeheF * 0.6;
            quad([cx - ex + nx * ov, qy - 0.025, cz - ez + nz * ov], [cx + ex + nx * ov, qy - 0.025, cz + ez + nz * ov],
                 [cx + ex + nx * ov, qy + 0.025, cz + ez + nz * ov], [cx - ex + nx * ov, qy + 0.025, cz - ez + nz * ov], RAHMEN);
            feinteil = false;
            if (!HAUSFRONT_AN && wohnhaus && bewohntHaus && glutHash(cx + 3.1, yUnten, cz) < 0.5) {
              const vo = o + 0.003;
              quad([cx - ex + nx * vo, yUnten + hoeheF * 0.68, cz - ez + nz * vo], [cx + ex + nx * vo, yUnten + hoeheF * 0.68, cz + ez + nz * vo],
                   [cx + ex + nx * vo, yUnten + hoeheF, cz + ez + nz * vo], [cx - ex + nx * vo, yUnten + hoeheF, cz - ez + nz * vo], VORHANG);
            }
          }
          if (!wohnhaus && !ortshaus) continue;

          /**
           * Fensterbank, Läden, Geranien — die drei Dinge, an denen ein
           * oberbayerisches Fenster von jedem anderen zu unterscheiden ist.
           *
           * Die **Bank** ist ein helles Brett 10 cm vor der Wand; sie gibt dem
           * Fenster eine Unterkante, die Schatten wirft. Die **Läden** sind je
           * ein Flügel links und rechts, 0,40 m breit, in Grün — im Bestand
           * die häufigste Ladenfarbe, und gegen den Putz die eine gesättigte
           * Fläche an der Wand. **Geranien** nur an der Traufseite mit der Tür
           * und nur ab dem ersten Obergeschoss: Dort hängen sie im Bestand,
           * und an allen Fenstern wären es an einem 12-m-Haus 40 Kästen. Sie
           * sind der eine rote Fleck, den die Palette hat, und der trägt auf
           * 60 m noch.
           */
          const dx = (x2 - x1) / laenge, dz = (z2 - z1) / laenge;
          const bankY = yUnten - r - 0.07;
          if (!dorfmass) quad([cx - rx + nx * 0.10, bankY, cz - rz + nz * 0.10], [cx + rx + nx * 0.10, bankY, cz + rz + nz * 0.10],
               [cx + rx + nx * 0.10, yUnten - r, cz + rz + nz * 0.10], [cx - rx + nx * 0.10, yUnten - r, cz - rz + nz * 0.10],
               RAHMEN);
          const lb = Math.min(breiteF / 2, (laenge / anzahl - breiteF) / 2 - r - .03), o2 = 0.05;
          const fluegel: Ladenfluegel[] = [];
          for (const s of [-1, 1] as const) {
            // D289: Verlassene Häuser haben Läden verloren — 30 % (Stufe 1) bzw. 60 % (Stufe 2) fehlen.
            if (BAUWELT_AN && stufeJetzt > 0 && glutHash(cx + s * 1.7, yUnten + 0.3, cz) < stufeJetzt * 0.3) continue;
            if (lb < .18 || g.fassade?.laeden === null || !ladenFrei(s)) continue;
            // Der vereinfachte Flügel hat nur eine Schauseite. Er bleibt vor dem Totpunkt.
            const winkel = Math.min(1.48, (HAUSAUSBAU_AN ? .45 : 1) * ladenOeffnung(glutHash(cx + s * 1.7, yUnten, cz), stufeJetzt));
            const angel = s * (breiteF / 2 + r + .03);
            const frei = angel + s * lb * Math.cos(winkel);
            const ausladung = o2 + lb * Math.sin(winkel);
            const lo = Math.min(angel, frei), hi = Math.max(angel, frei);
            const vLo = s < 0 ? ausladung : o2, vHi = s < 0 ? o2 : ausladung;
            quad([cx + dx * lo + nx * vLo, yUnten - .02, cz + dz * lo + nz * vLo],
                 [cx + dx * hi + nx * vHi, yUnten - .02, cz + dz * hi + nz * vHi],
                 [cx + dx * hi + nx * vHi, yUnten + hoeheF + .02, cz + dz * hi + nz * vHi],
                 [cx + dx * lo + nx * vLo, yUnten + hoeheF + .02, cz + dz * lo + nz * vLo],
                 reparatur && strassenWand > .55 && glutHash(cx + s, yUnten, cz) < .42 ? ERSATZHOLZ : ladenton);
            fluegel.push({ seite: s < 0 ? 1 : -1, breite: lb, winkel });
          }
          if (HAUSAUSBAU_AN && fensterDetails && !zerbrochen) meldeFenster({ ort: [cx, yUnten, cz], normal: [nx, nz], breite: breiteF, hoehe: hoeheF,
            angel: breiteF / 2 + r + .03, vorstand: o2, laeden: fluegel, ladenfarbe: vergraut(ladenton, stufeJetzt, weltAltert),
            rahmenfarbe: vergraut(RAHMEN, stufeJetzt, weltAltert) });
          if (ebene >= 1 && wohnhaus && k === tuerWand && (!BAUWELT_AN || bewohntHaus)) {
            const kv = 0.28, ky0 = bankY - 0.18, ky1 = bankY;
            quad([cx - ex + nx * kv, ky0, cz - ez + nz * kv], [cx + ex + nx * kv, ky0, cz + ez + nz * kv],
                 [cx + ex + nx * kv, ky1, cz + ez + nz * kv], [cx - ex + nx * kv, ky1, cz - ez + nz * kv], KASTEN);
            const gv = kv + 0.03, gx = ex * 1.12, gz = ez * 1.12;
            for (let t = 0; t < 3; t++) {
              const f0 = -1 + t * 2 / 3, f1 = f0 + 2 / 3;
              quad([cx + gx * f0 + nx * gv, ky1 - 0.03, cz + gz * f0 + nz * gv], [cx + gx * f1 + nx * gv, ky1 - 0.03, cz + gz * f1 + nz * gv],
                   [cx + gx * f1 + nx * gv, ky1 + (t === 1 ? 0.14 : 0.22), cz + gz * f1 + nz * gv],
              [cx + gx * f0 + nx * gv, ky1 + (t === 1 ? 0.14 : 0.22), cz + gz * f0 + nz * gv],
                   reparatur || t === 1 ? LAUB : GERANIE);
            }
            quadNach([cx - gx + nx * 0.10, ky1 + 0.12, cz - gz + nz * 0.10],
                     [cx + gx + nx * 0.10, ky1 + 0.12, cz + gz + nz * 0.10],
                     [cx + gx + nx * gv, ky1 + 0.22, cz + gz + nz * gv],
                     [cx - gx + nx * gv, ky1 + 0.22, cz - gz + nz * gv], reparatur ? LAUB : GERANIE, [0, 1, 0]);
          }
        }
      }
    }
    // D1859: Spritzschutz vor allen Wänden, unabhängig von der Dachform.
    if (wieGebaut && teile) {
      const fussplan = planeHausfuss(p, fussluecken, zeit, stufeJetzt, glutHash(mx0, 18.59, mz0), grund, frei);
      const gruppe = aufnahme?.gruppen?.find(q => q.teile === teile);
      if (gruppe && grasfrei.length) gruppe.grasfrei = grasfrei;
      if (fussplan && gruppe) { gruppe.hausfuss = fussplan; aufnahme?.streifen?.(fussplan); }
    }

    bewuchsWandJetzt = false;
    /**
     * D290 Dachfarbe aus dem Luftbild (DOP20): Farbton des echten Dachs, die Helligkeit zur Hälfte von der Palette
     * (Art Direction bleibt), leicht entsättigt (Luftbilder sind sonnig und kräftig). Eigene Farbobjekte je Haus,
     * in `ROLLE` als Dach (2) angemeldet, damit der Dachscan sie trägt.
     */
    let dachFarbe = DACH, dachKante = DACH_KANTE;
    if (echt2?.c) {
      // D1091: Dunst macht Ziegel im Luftbild rosa und violett; die Farbe des Bilds stand so auf den Dächern. `?dachfarbe=0` zeigt es.
      const luft = DACHFARBE_AN ? ziegelfarbe(echt2.c, glutHash(mx0, 5.9, mz0)) : new THREE.Color(echt2.c);
      const hell = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      const ziel = (hell(DACH) + hell(luft)) / 2;
      const grau = hell(luft);
      if (!DACHFARBE_AN) luft.lerp(new THREE.Color(grau, grau, grau), 0.25).multiplyScalar(ziel / Math.max(0.005, grau));
      dachFarbe = luft; dachKante = luft.clone().multiplyScalar(1.3);
      ROLLE.set(dachFarbe, 2); ROLLE.set(dachKante, 2);
    }

    if (modern && (!echt2 || echt2.d !== 1000 && echt2.d !== 2100)) {
      dachFarbe = new THREE.Color(modern.pfanne).lerp(dachFarbe, echt2?.c ? .48 : .12);
      dachKante = dachFarbe.clone().multiplyScalar(1.23);
      ROLLE.set(dachFarbe,2); ROLLE.set(dachKante,2);
    }
    const traufe = boden + h;
    if (amtlich) {
      // Die amtliche Dachhaut ersetzt Überstand, rechteckige Abdeckung und
      // Einheitsgiebel. Die Fassade darunter behält Sockel, Fenster und Material.
      const materialrollen = {
        deckung: dachFarbe, untersicht: TRAUFUNTERSICHT, stirn: MILBINGERDETAIL_AN ? TRAUFHOLZ : dachKante,
        rinne: RINNE, wand: Number.isFinite(holzAb) ? SCHALUNG : WAND, sparren: SPARREN, hohlraum: RUINEN_INNEN,
      };
      const dachbruch = hauptkoerper && stufeJetzt >= 2 ? hausverfall?.dach ?? (tragwerk
        ? waehleLoD2Dachbruch(amtlich, zuWelt, tragwerk.dachschaden, Math.floor(schadSaat * 0x7fffffff), kollapsDach) : undefined) : undefined;
      if (wildwaende) for(const wand of wildwaende) meldeWildwand(wand);
      if (teile && rankwand) dorfRanke(teile,rankwand);
      if (teile && !dachbruch && (solar || schuessel)) amtlichesZubehoer(teile,amtlich,zuWelt,boden,solar,schuessel);
      baueLoD2Dach(amtlich, zuWelt, boden, traufe, (a, b, c, rolle, farbe) => {
        tri(a, b, c, farbe ?? materialrollen[rolle]);
      }, nachbargrundrisse, dachbruch,
      hausverfall?.index === milbingerNebenbauTraufspur.haus ? (a, b, aussen, ausladung, absenkung) => {
        const [x, z] = milbingerNebenbauTraufspur.kantenmitte;
        if (Math.hypot((a[0] + b[0]) / 2 - x, (a[2] + b[2]) / 2 - z) > .75) return false;
        return baueTraufspur(quadNach, a, b, aussen, milbingerNebenbauTraufspur.saat, terrain.hoeheAn, ausladung, absenkung, markierePutz(ersteEcke));
      } : undefined);
      if (hausverfall?.profil) {
        baueProfilfirst(amtlich, zuWelt, boden, quadNach, dachFarbe);
        if (profil) {
          const bretter = ['#655647','#776958','#6d6556','#817461','#695b4d'].map(hex => new THREE.Color(hex));
          for (const brett of bretter) ROLLE.set(brett, 1);
          baueProfilgiebel(amtlich, zuWelt, boden, profil.giebelseite, quadNach, bretter, SPARREN, RINNE);
          if (hausverfall.index === milbingerAbflusshaus) baueHausabfluss(quadNach, boden, terrain.hoeheAn);
        }
      }
      faerbeFassade(g.fassade, ersteEcke);
      continue;
    }
    /**
     * Dach mit Überstand.
     *
     * Der Überstand ist das Merkmal, an dem man ein Alpenhaus erkennt — bis zu
     * anderthalb Meter weit, damit der Schnee vom Balkon bleibt. Ohne ihn sitzt das
     * Dach bündig auf dem Quader, und genau das sah aus wie ein Karton mit Deckel.
     */
    const ueber = werkstatt ? .47 : westDach ? .65 : BAUWELT_AN ? Math.min(1.4, 0.3 + klein * 0.08) : Math.min(1.4, klein * 0.16);
    /** D289: Giebelüberstand — im Inntal grösser als an der Traufe, er deckt die Lauben (Bauwelt: 1,5–2,5 m). */
    const ueberGiebel = westDach ? .85 : BAUWELT_AN && !garage ? Math.min(2.2, ueber + 0.6 + klein * 0.03) : ueber;
    /**
     * Dachneigung nach Spannweite — nicht ein fester Faktor.
     *
     * `klein * 0.42` sind 40° Neigung. Für ein Bauernhaus mit 12 m Spannweite ist
     * das genau richtig; für eine Werkshalle mit 54 m ergibt es **22,7 m First
     * über 6 m Wand** — ein Dach, das dreimal so hoch ist wie das Gebäude
     * darunter. Im Spiel war das ein schwarzer Keil in der Landschaft, und Flo
     * hat am 26.08.2026 genau danach gefragt. Gemessen über die Region: 851 von
     * 2.033 Gebäuden über 5 m First, 151 über 8 m, **30 über 12 m**.
     *
     * Echte Dächer machen es anders herum: Je größer die Spannweite, desto
     * flacher die Neigung. Oberbayerischer Bestand — Bauernhaus 38–45° bei 12–18 m,
     * Werkshalle 8–15° bei 30–60 m. Genau das steht hier: bis 14 m bleibt es bei
     * 0,42 (40°), ab 34 m 0,11 (12°), dazwischen linear. Der Median der Region
     * (4,6 m First bei 11 m Spannweite) ändert sich dadurch nicht.
     */
    // D289 (Bauwelt D287): Flachsatteldach 18–25° — 0,20 entspricht 22° (tan 22° / 2); Hallen bleiben bei 0,11.
    const steil = BAUWELT_AN ? 0.20 : 0.42;
    const neigungsFaktor = klein <= 14 ? steil
      : klein >= 34 ? 0.11
      : steil + (0.11 - steil) * (klein - 14) / 20;
    // D290: Firsthöhe aus LoD2 — Flachdach (1000) und Pultdach (2100) als flaches Dach, sonst die echte Dachhöhe.
    const firstH = echt2 ? traufe + (echt2.d === 1000 || echt2.d === 2100 ? 0.15 : Math.max(0.3, echt2.f - echt2.t))
      : traufe + klein * neigungsFaktor;
    if (WINKELDACH_AN && !hausReferenz && !westDach) {
      const inHuelle = (huelle: Huelle) => p.map(([x, z]): [number, number] => [x * huelle.cos + z * huelle.sin, -x * huelle.sin + z * huelle.cos]);
      if (ueberhang({ u0: minU - ueber, u1: maxU + ueber, v0: minV - ueber, v1: maxV + ueber }, inHuelle(hu)) > DACH_REICHWEITE + 1) {
        // Die amtliche Firstrichtung weicht um einige Grad von den Wänden ab; zerlegt wird entlang der Wände.
        const wand = orientierteHuelle(p, wandrichtung(p, hu.achse)), ring = inHuelle(wand);
        const fluegel = zerlegeGrundriss(ring, firstWinkel == null && !reihenfirst ? undefined : true, reihenfirst);
        if (nebenan.length) for (const f of fluegel) for (const s of [-1, 1] as const) {
          const a = f.laengsU ? (s < 0 ? f.u0 : f.u1) : s < 0 ? f.v0 : f.v1;
          const stoss = f.laengsU ? anNachbarwand(wand.welt(a, f.v0), wand.welt(a, f.v1), [wand.cos * s, wand.sin * s], nebenan)
            : anNachbarwand(wand.welt(f.u0, a), wand.welt(f.u1, a), [-wand.sin * s, wand.cos * s], nebenan);
          if (s < 0) f.stossA = stoss; else f.stossB = stoss;
        }
        if (fluegel.length > 0) {
          const haupt = fluegel[0], spanne = haupt.laengsU ? haupt.v1 - haupt.v0 : haupt.u1 - haupt.u0;
          // Gemessene Dachhöhe auf den Hauptflügel bezogen, höchstens 40°: Der höchste Punkt kann ein Aufbau sein.
          const gemessen = Math.min(.84, (firstH - traufe) / (spanne / 2 + ueber));
          const dachform: Winkeldach = { traufe, first: firstH, ueber, ueberGiebel, dick: .22,
            neigung: s => echt2 ? gemessen : 2 * (s <= 14 ? steil : s >= 34 ? .11 : steil + (.11 - steil) * (s - 14) / 20),
            flach: !!echt2 && (echt2.d === 1000 || echt2.d === 2100), walm: !!echt2 && (echt2.d === 3200 || echt2.d === 3300) };
          const feindach = DACHFEIN_AN && istMilbingerRegion(welt) &&
            dorf.dachfein.haeuser.some(i=>welt.gebaeude[i]?.punkte===g.punkte);
          if (modern && !dachform.flach && !dachform.walm) {
            const felder=dachteile(fluegel,dachform);
            for(const fl of felder) {
              const ax=fl.f.laengsU;
              const ort=(a:number,q:number)=>ax ? wand.welt(a,q) : wand.welt(q,a);
              const [tx,tz]=ort(1,0), sign=ort(0,1)[1]>=0?1:-1;
              const lauf=fl.m-fl.q0, laenge=fl.a1-fl.a0;
              const [qx,qz]=ort(0,1);
              for(const r of balkonranken) {
                const [x,z]=r.start,[nx,nz]=r.normal, q=x*qx+z*qz, a=x*tx+z*tz;
                const seite=nx*qx+nz*qz;
                const ausladung=((seite>0?fl.q1:fl.q0)-q)*seite;
                if(Math.abs(seite)>.999 && a>fl.a0 && a<fl.a1 && Math.abs(ausladung-ueber)<.08)
                  r.dach={ueber:ausladung,neigung:fl.steigung,dick:dachform.dick};
              }
              const P=(a:number,q:number,h=0):[number,number,number]=>{
                const [x,z]=ort(a,q);
                return [x,fl.first-Math.abs(q-fl.m)*fl.steigung+h,z];
              };
              for(const seite of [-1,1]) {
                const rand=seite<0 ? fl.q0 : fl.q1;
                const sattel:Deckfeld={first:P(fl.a0,fl.m,dachform.dick),laenge,lauf,fall:lauf*fl.steigung,
                  ux:tx,uz:tz,seite:ax?seite:-seite,saat:Math.floor(schadSaat*2147483647)+seite,ton:'#'+dachFarbe.getHexString()};
                // Der Bruch liegt im freien äußeren Drittel, abseits der Kehle.
                const nebenbruch = musterblock && fl===felder[1] && lauf>4;
                if (wohnblock && (fl===felder[0] && lauf>5 || nebenbruch) && seite===sign && laenge>18) {
                  const a=fl.a0+laenge*((nebenbruch ? .37 : .62)+.09*schadSaat), b=a+Math.min(6,laenge*.18);
                  const nah=lauf*(nebenbruch ? .19 : .36), fern=lauf*(nebenbruch ? .67 : .81);
                  const von=fl.m+seite*fern, bis=fl.m+seite*nah;
                  const frei=[a,(a+b)/2,b].every(u=>[von,bis].every(q=>{
                    const [x,z]=ort(u,q);
                    return imPolygon([x,z],p);
                  }));
                  if (frei) {
                    if(nebenbruch) dachform.nebenschaden={a,b,von,bis,rand};
                    else dachform.schaden={a,b,von,bis,rand};
                    sattel.luecke={von:a-fl.a0,bis:b-fl.a0,nah,fern};
                    // Offene Schnittkanten. Die Sparren binden beidseits ins
                    // gesunde Feld ein, gebrochene Enden hängen zum Boden.
                    for(const q of [von,bis]) {
                      const [x,z]=ort(0,q===von?-seite:seite);
                      quadNach(P(a,q),P(b,q),P(b,q,.22),P(a,q,.22),SPARREN,[x,0,z]);
                    }
                    for(const u of [a,b]) {
                      const s=u===a?1:-1;
                      quadNach(P(u,von),P(u,bis),P(u,bis,.22),P(u,von,.22),SPARREN,[tx*s,0,tz*s]);
                    }
                    for(let j=1;j<=7;j++) {
                      const u=a+(b-a)*j/8;
                      const heil=j%3===1;
                      const ende=heil?von+seite*.42:bis+(von-bis)*(.43+.12*Math.sin(j));
                      // Oberkante der 16-cm-Sparren unter Schalung und Latte.
                      const lager=feindach ? dachform.dick-(.035+.032)*Math.hypot(1,fl.steigung)-.08 : .054;
                      baueBruchholz(tri,P(u,bis-seite*.44,lager),P(u,ende,heil?lager:-.45),.13,.16,781+j,true,!heil);
                    }
                    if(teile && !nebenbruch) {
                      const q=(von+bis)/2, u=a+(b-a)*.4375, [x,y,z]=P(u,q,.22);
                      dorfGehoelz(teile,{wurzel:[x,grund(x,z),z],frei:y-grund(x,z),saat:Math.floor(schadSaat*1e7),feuchte:.79});
                    }
                  }
                }
                deckung?.push(sattel);
              }
              if (teile && wohnblock && fl===felder[0]) dachzubehoer(teile,{
                minU:fl.a0,maxU:fl.a1,minV:fl.q0,maxV:fl.q1,mv:fl.m,welt:ort,
                haut:(a,q)=>P(a,q,.22)[1],solar:false,schuessel:true});
            }
          }
          if (teile) for(const r of balkonranken) {
            if (block) blockgruen(block,teile,r,frei);
            else dorfRanke(teile,r);
          }
          meldeDach({ umriss: p, boden, fuss, dach: dachform, fluegel, ring, welt: wand.welt });
          const dachAb = positionen.length;
          const huelle=block ? blockdach(block,dachFarbe,traufe+dachform.dick,quadNach) : quadNach;
          const hoeheAuf = baueHausfluegel(ring, fluegel, dachform, wand.welt, huelle, { deckung: dachFarbe, untersicht: SCHALUNG_TOENE[1], stirn: HAUSAUSBAU_AN ? SPARREN : TUER, wand: Number.isFinite(holzAb) ? SCHALUNG : WAND });
          if (feindach && deckung?.length) {
            for(const f of deckung) f.fein={stufe:stufeJetzt,licht:aufnahme?.lichtAmDach};
            dachwetter(deckung,dorf.dachfein.haeuser.findIndex(i=>welt.gebaeude[i]?.punkte===g.punkte),
              Math.floor(schadSaat*2147483647));
            for(const f of deckung) {
              dachaufbau(f,quadNach,dachFarbe,(a,b,saat)=>baueBruchholz(tri,a,b,.052,.032,saat,true),{positionen,raumUv});
              if(!f.luecke) continue;
              // D314. Unter der Öffnung bleiben unbrauchbare Splitter liegen.
              const u=(f.luecke.von+f.luecke.bis)/2, v=(f.luecke.nah+f.luecke.fern)/2-1;
              const nx=-f.seite*f.uz,nz=f.seite*f.ux;
              baueRuinenschutt(tri,[f.first[0]+u*f.ux+v*nx,f.first[2]+u*f.uz+v*nz],
                [f.ux,f.uz],[nx,nz],grund,f.saat,(x,z)=>!imPolygon([x,z],p));
            }
            zeichneDeckung(deckung,dachAb,positionen,raumUv,rollen,quadNach,dachFarbe.clone());
          }
          if (wildwaende) for(const wand of wildwaende) meldeWildwand(wand);
          if (teile && rankwand) dorfRanke(teile,rankwand);
          if (teile && !wohnblock && (solar || schuessel) && haupt.laengsU && !dachform.flach && !dachform.walm) {
            dachzubehoer(teile, { minU:haupt.u0, maxU:haupt.u1, minV:haupt.v0, maxV:haupt.v1,
              mv:(haupt.v0+haupt.v1)/2, welt:wand.welt, haut:hoeheAuf, solar, schuessel });
          }
          const wohnwinkel = !NUTZBAU.has(g.art) && spanne <= 16 && ebenen <= 3;
          if ((WINKELDETAIL_AN || heute) && !garage && spanne >= 4) baueWinkeldetails(ring, fluegel, dachform, wand.welt, quadNach, {
            wohnhaus: wohnwinkel, heute,
            // Eine Laube an jedem zweiten Wohnhaus: Winklige Häuser sind oft Ortsblöcke, und die haben selten eine.
            laube: !modern && ebenen >= 2 && wohnwinkel && g.fassade?.laube !== 'keine' && glutHash(p[0][0], 7.53, p[0][1]) < .5 ? boden + (ebenen - 1) * geschoss + .6 : undefined,
            grund: (x, z) => terrain.hoeheAn(x, z), sparren: SPARREN, blech: RINNE, dunkel: SCHALUNG_TOENE[0], bretter: SCHALUNG_TOENE });
          if (!garage && spanne >= 4) {
            const sb = Math.min(.55, Math.max(.30, spanne * .035)), lage = haupt.laengsU ? haupt.u0 + (haupt.u1 - haupt.u0) * .32 : haupt.v0 + (haupt.v1 - haupt.v0) * .32;
            const quer = (haupt.laengsU ? haupt.v0 + haupt.v1 : haupt.u0 + haupt.u1) / 2 - Math.max(sb + .25, spanne * .1);
            const [cu, cv] = haupt.laengsU ? [lage, quer] : [quer, lage];
            const fussY = hoeheAuf(cu, cv) - 1.2, kopfY = hoeheAuf(cu, cv) + 1 + Math.min(.9, spanne * .03);
            const K = (a: number, b: number, y: number): [number, number, number] => { const [x, z] = wand.welt(cu + a, cv + b); return [x, y, z]; };
            for (const [s, y0, y1, f] of [[sb, fussY, kopfY, KAMIN], [sb + .11, kopfY, kopfY + .12, TUER]] as const) {
              const e = [[-s, -s], [s, -s], [s, s], [-s, s]] as const;
              for (let i = 0; i < 4; i++) {
                const [a, b] = e[i], [c, d] = e[(i + 1) % 4], n = wand.welt(a + c, b + d);
                quadNach(K(a, b, y0), K(c, d, y0), K(c, d, y1), K(a, b, y1), f, [n[0], 0, n[1]]);
              }
              if (f === TUER) quadNach(K(-s, -s, y1), K(s, -s, y1), K(s, s, y1), K(-s, s, y1), f, [0, 1, 0]);
            }
          }
          faerbeFassade(g.fassade, ersteEcke);
          continue;
        }
      }
    }
    // Haus 346 schließt hier am Giebel von Haus 308 an. Beide freien
    // Überstände würden ineinander ragen. Die Stoßseite erhält einen kurzen
    // Überstand für Dachhaut, Ortgang, Pfetten und Rinne.
    const giebelfuge = HOF_SILHOUETTE_AN && hausReferenz?.gebaeudeIndex === 346 && echt2?.d === 3100
      && p.some(([x,z]) => Math.hypot(x - 1429.17, z - 415.179) < .15)
      && p.some(([x,z]) => Math.hypot(x - 1418.905, z - 420.634) < .15);
    const aU0 = minU - (stossA ? STOSS : giebelfuge ? .32 : ueberGiebel), aU1 = maxU + (stossB ? STOSS : ueberGiebel);
    const aV0 = minV - ueber, aV1 = maxV + ueber;
    const sattel = westDach ? echt2?.teile?.filter(teil => teil[0] === 3100) : undefined;
    const [ersterTeil, zweiterTeil] = sattel?.length === 2 ? sattel : [];
    const dachfuge = ersterTeil && zweiterTeil ? minU + (ersterTeil[2] + zweiterTeil[1]) / 2 : undefined;
    const mv = ersterTeil && zweiterTeil
      ? minV + (ersterTeil[5] + zweiterTeil[5]) / 2
      : (minV + maxV) / 2;
    const dachfelder = dachfuge !== undefined && ersterTeil && zweiterTeil ? [
      { u0: aU0, u1: dachfuge, traufe: boden + ersterTeil[6], first: boden + ersterTeil[7] },
      { u0: dachfuge, u1: aU1, traufe: boden + zweiterTeil[6], first: boden + zweiterTeil[7] },
    ] : [{ u0: aU0, u1: aU1, traufe, first: firstH }];
    if (AUFNAHME.laeuft && dachfelder.length === 1) meldeDach({ umriss: p, boden, fuss, welt: hu.welt,
      ring: p.map(([x, z]): [number, number] => [x * hu.cos + z * hu.sin, -x * hu.sin + z * hu.cos]),
      fluegel: [{ u0: minU, u1: maxU, v0: minV, v1: maxV, laengsU: true, innenA: false, innenB: false, stossA, stossB }],
      dach: { traufe, first: firstH, ueber, ueberGiebel, dick: .22, neigung: () => (firstH - traufe) / ((maxV - minV) / 2 + ueber),
        flach: !!echt2 && (echt2.d === 1000 || echt2.d === 2100), walm: !!echt2 && (echt2.d === 3200 || echt2.d === 3300) } });
    const dachfeld = (u: number) => dachfuge !== undefined && u >= dachfuge ? dachfelder[1] : dachfelder[0];
    // Der geschädigte Ortgang zieht sich zur vorderen Traufe ein. Dieselbe
    // Verjüngung tragen Dachhaut, Ortgangbrett und Pfettenköpfe.
    const dachpunkt = dachsilhouette ? (u: number, y: number, v: number): [number, number, number] => {
      if (u >= minU || y < traufe - .39) return welt3(u,y,v);
      const anteil = Math.min(1, Math.max(0, (v - aV0) / (aV1 - aV0)));
      const abtrag = (.68 - .58 * anteil) * Math.min(1, (minU - u) / ueberGiebel);
      return welt3(u + abtrag,y,v);
    } : welt3;

    /**
     * Das Dach ist ein **Körper**, keine Fläche.
     *
     * Bis heute waren es zwei Vierecke ohne Dicke: An der Traufe endete das Haus
     * an einer Papierkante, von unten sah man auf die Rückseite eines Dreiecks,
     * und der Ortgang — die Schrägkante über dem Giebel, an der man ein Alpendach
     * von jedem anderen unterscheidet — existierte nicht. Sechs Dreiecke für die
     * Oberseite, sechs für die Untersicht, acht für die Kanten: **20 Dreiecke**,
     * und das Dach hört auf, ein Deckel zu sein.
     *
     * `dick` steht senkrecht, nicht rechtwinklig zur Dachfläche. Der Unterschied
     * ist bei 30° Neigung 4 cm und niemandem sichtbar; rechtwinklig gerechnet
     * bräuchte es die Dachnormale an vier Stellen.
     */
    const traufVerlust = weltVerfallen && wohnhaus && !amtlich && bauSchaden !== 2 && !sackdach
      && breite >= 6 && firstH - traufe > .55 && (!echt2 || echt2.d === 3100) && dachfelder.length === 1;
    const dick = traufVerlust ? .095 : dachbruchHaus ? .11 : .22;
    /** Weltrichtungen der Hüllenachsen, für `quadNach`. */
    const richtU = (s: number): [number, number, number] => [s * ux, 0, s * uz];
    const richtV = (s: number): [number, number, number] => [s * vx, 0, s * vz];
    const OBEN: [number, number, number] = [0, 1, 0], UNTEN: [number, number, number] = [0, -1, 0];
    /**
     * D290 Walm- und Krüppelwalmdach (LoD2-Dachform 3200/3300): der First ist an beiden Enden um `walmEinzug`
     * eingerückt, die Giebelenden werden zu Walmflächen (Grundriss-Neigung 45° wie die Traufseiten). Krüppelwalm
     * vereinfacht mit halbem Einzug. Ohne Walm ist `walmEinzug` 0 und alles bleibt Satteldach.
     */
    const walm = !!echt2 && (echt2.d === 3200 || echt2.d === 3300);
    const walmEinzug = walm ? Math.min((aU1 - aU0) / 2 - 0.1, (mv - aV0) * (echt2!.d === 3300 ? 0.5 : 1)) : 0;
    /** u-Rand der Dachfläche in der Tiefe v (bei Walm von der Traufe zum First eingezogen). */
    const uRand = (v: number, seite: -1 | 1) => {
      const anteil = walm ? 1 - Math.min(1, Math.abs(v - mv) / Math.max(0.01, mv - aV0)) : 0;
      return seite < 0 ? aU0 + walmEinzug * anteil : aU1 - walmEinzug * anteil;
    };
    const feldHoehe = (v: number, feld: typeof dachfelder[number]) => {
      // Die gemessene Traufe sitzt an der Wand. Der Überstand verlängert
      // dieselbe Ebene, damit Sparren und Dachhaut die Neigung behalten.
      const halb = westDach ? Math.abs((v < mv ? minV : maxV) - mv) : mv - aV0;
      if (halb <= 0) return feld.traufe;
      const abstand = Math.abs(v - mv) / halb;
      return feld.first - (feld.first - feld.traufe) * (westDach ? abstand : Math.min(1, abstand));
    };
    const dachY = (v: number, u = aU0) => feldHoehe(v, dachfeld(u));
    const schadTraufe = schadSeite === -1 ? aV0 : aV1;
    const eckbruch = traufVerlust && hausEckbruch;
    const ausfallBreite = eckbruch ? eckbreite + ((amAnfang ? stossA : stossB) ? STOSS : ueberGiebel) : schadBreite;
    const ausfallVon = eckbruch ? (amAnfang ? aU0 : aU1-ausfallBreite) : schadStart;
    const ausfallBis = ausfallVon + ausfallBreite;
    const bruchDachY = (u: number, v: number) => {
      const y = dachY(v, u);
      if (eckbruch) {
        const ort = amAnfang ? u-aU0 : aU1-u;
        const naehe = 1-THREE.MathUtils.smoothstep(ort,ausfallBreite*.22,ausfallBreite*1.04);
        const zumRand = Math.max(0,(v-mv)/(schadTraufe-mv));
        return y-(.41+.36*schadSaat)*naehe*zumRand*zumRand;
      }
      if (sackdach) {
        const phase = (u - schadStart) / schadBreite;
        const mulde = THREE.MathUtils.smoothstep(phase,-.24,.47) * (1 - THREE.MathUtils.smoothstep(phase,.53,1.24));
        const zurTraufe = Math.max(0, (v-mv) / (schadTraufe-mv));
        const falte = dachruine || kollapsDach ? .14 * Math.sin(phase * 10.7 + sackdach.lage * 5.4) : 0;
        return y - (sackdach.dachschaden + falte) * mulde * zurTraufe ** (dachruine || kollapsDach ? 1.32 : 2.3);
      }
      if (!einsturzspur) return y;
      // Die erhaltene Gegenseite, der First und die äußeren Giebel bleiben Anschlüsse.
      if (zieltreueHaus) {
        const phase = (u - schadStart) / schadBreite;
        const zurTraufe = Math.min(1, Math.max(0, (v - mv) / (schadTraufe - mv)));
        if (dachsilhouette) {
          const mulde = THREE.MathUtils.smoothstep(phase,-.38,.48) * (1 - THREE.MathUtils.smoothstep(phase,.53,1.39));
          const falte = .18 * Math.sin(phase * 8.9 + .4);
          return y - (1.71 + falte) * mulde * zurTraufe ** (1.95 + .55 * phase);
        }
        const durchhang = verlaufHaus
          ? THREE.MathUtils.smoothstep(phase,ortsalterung ? -.43 : -.20,.44)
            * (1 - THREE.MathUtils.smoothstep(phase,.64,ortsalterung ? 1.49 : 1.34))
          : Math.max(0, 1 - ((phase - .64) / .67) ** 2);
        if (verlaufHaus) return y - ((ortsalterung ? 1.53 : 1.49) + .20 * Math.sin(phase * 11.4))
          * durchhang * zurTraufe ** (ortsalterung ? 2.74 : 3.4);
        return y - 1.57 * durchhang * zurTraufe ** 4.8;
      }
      const laengs = (u - schadStart) / schadBreite - .46;
      const laengsGewicht = Math.max(0, 1 - (laengs / .70) ** 2);
      const vomFirst = Math.min(1, Math.max(0, (v-mv) / (schadTraufe-mv) * 3.15));
      return y - (dachbruchHaus ? 1.44 : 1.14) * laengsGewicht * vomFirst;
    };
    const bruch = (bauSchaden === 2 || sackdach || traufVerlust) && !walm && breite >= 6 && (firstH - traufe >= .35 || (kollapsDach && sackdach))
      ? [0, .24, .56, .79, 1].map((u, i) => ({
        u: schadStart + u * schadBreite,
        v: schadTraufe + (mv - schadTraufe) * (sackdach
          ? (dachruine
            ? [0,.26+sackdach.lage*.19,.42+sackdach.feuchte*.22,.21+(1-sackdach.lage)*.17,0]
            : kollapsDach ? [0,.42+sackdach.lage*.14,.55+sackdach.feuchte*.25,.32+(1-sackdach.lage)*.24,0]
            : [0,.09+sackdach.lage*.17,.16+sackdach.feuchte*.21,.06+(1-sackdach.lage)*.13,0])
          : dachsilhouette ? [0,.098,.185,.223,0] : verlaufHaus ? [0,.127,.208,.127,0] : zieltreueHaus ? [0,.21,.104,.041,0] : dachbruchHaus ? [0,.16,.26,.23,0]
          : zielHaus ? [0,.66,.40,.29,0] : ruinenHaus ? [0,.73,.45,.88,0] : [0,.48,.35,.62,0])[i],
      })) : null;
    // Deckung fällt pfannenweise aus. Der Bruch überspringt ein bis vier Latten
    // und bleibt dadurch im Profil aus Spielerhöhe gestuft. Der First bleibt tragfähig.
    const fehlreihen = traufVerlust && bruch ? (() => {
      const anzahl = Math.max(5,Math.round(ausfallBreite/(eckbruch ? .65 : .43)));
      const schritt = ausfallBreite/anzahl, muster = wuerfelAus(mx0+12.9,mz0-24.1);
      const neigung = (firstH-traufe)/Math.max(.5,Math.abs(mv-schadTraufe));
      const reihenmass = .312/Math.sqrt(1+neigung*neigung);
      return Array.from({length:anzahl},(_,i) => {
        const u = ausfallVon+i*schritt, t=(i+.5)/anzahl;
        const bauch = Math.sin(Math.PI*t), zurEcke=amAnfang ? 1-t : t;
        const reihen = eckbruch ? (1.0+zurEcke*7.7+bauch*2.7+1.4*muster()) : .3+bauch*(1.7+1.6*muster());
        const tiefe = Math.min(Math.abs(mv-schadTraufe)*.78, reihenmass*Math.max(1,Math.round(reihen)));
        return {u, ende:u+schritt, v:schadTraufe-schadSeite*tiefe, tiefe};
      });
    })() : undefined;
    const splitterRand = fehlreihen ? [...(eckbruch && amAnfang ? [] : [{u:ausfallVon-.015,v:schadTraufe}]),
      ...fehlreihen.flatMap(r=>[{u:r.u,v:r.v},{u:r.ende-(eckbruch && r.ende >= aU1-.01 ? 0 : .012),v:r.v}]),
      ...(eckbruch && !amAnfang ? [] : [{u:ausfallBis+.015,v:schadTraufe}])] : bruch && (zielHaus || dachruine || kollapsDach) ? bruch.flatMap((a, i) => {
      const b = bruch[i + 1];
      if (!b) return [a];
      return [a, ...(dachruine ? [.31,.63,.86] : kollapsDach ? [.41,.71] : [.27,.48,.71,.88]).map((t,k) => ({
        u: a.u + (b.u - a.u) * t,
        v: a.v + (b.v - a.v) * t + schadSeite * (verlaufHaus ? [.13,-.25,.16,-.09] : zieltreueHaus ? [.18,-.225,.32,-.16]
          : dachruine ? [.085,-.13,.17,-.16] : dachbruchHaus ? [.17,-.12,.31,-.21] : [.10,-.24,.15,-.20])[(i + k) % 4],
      }))];
    }) : bruch;
    const traufenRand = splitterRand && (() => {
      const start = {u:aU0,v:schadTraufe}, ende = {u:aU1,v:schadTraufe};
      if (eckbruch) return amAnfang ? [...splitterRand,ende] : [start,...splitterRand];
      if (!dachbruchHaus && !sackdach) return [start,...splitterRand,ende];
      // Sparren und gebogene Dachhaut folgen derselben Absenkung. Auch neben
      // der Öffnung braucht die Haut Stützstellen, sonst ragen Sparren heraus.
      const strecke = (von: number, bis: number) => {
        const abschnitte = Math.max(1,Math.ceil((bis-von)/(sackdach ? .7 : .32)));
        return Array.from({length:abschnitte-1},(_,i) => ({u:von+(bis-von)*(i+1)/abschnitte,v:schadTraufe}));
      };
      return [start,...strecke(aU0,splitterRand[0].u),...splitterRand,
        ...strecke(splitterRand[splitterRand.length-1].u,aU1),ende];
    })();
    if (kurvenHaus && bruch) {
      // Kontrollpunkte entlang der beiden ausgefalteten Wände; die Knickzone wird außen gerundet.
      const wand = (k: number, anteil: number, hoehe: number, abstand = .17): Rankenpunkt => {
        const a = p[k], b = p[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        const nx = dz / l, nz = -dx / l;
        return { ort: [a[0] + dx * anteil + nx * abstand, traufe - hoehe, a[1] + dz * anteil + nz * abstand], aussen: [nx, 0, nz] };
      };
      const wurzel = wand(0, dachbruchHaus ? .91 : zielHaus ? .94 : .74, 0, dachbruchHaus ? .17 : .08);
      wurzel.ort[1] = terrain.hoeheAn(wurzel.ort[0], wurzel.ort[2]) - .035;
      const eckeA = wand(0, 1, h * .48), eckeB = wand(1, 0, h * .48);
      const [nx, , nz] = richtV(schadSeite);
      const abstandZurEcke = ({ u, v }: { u: number; v: number }) => {
        const [x, z] = hu.welt(u, v);
        return Math.hypot(x - p[1][0], z - p[1][1]);
      };
      const nahAnfang = abstandZurEcke(bruch[0]) < abstandZurEcke(bruch[4]);
      const ende = bruch[nahAnfang ? 0 : 4], innen = bruch[nahAnfang ? 1 : 3];
      const spitzeU = ende.u + (innen.u - ende.u) * .08;
      const spitzeV = ende.v + (innen.v - ende.v) * .08;
      const knick: Rankenpunkt = {
        ort: [p[1][0] + (eckeA.aussen[0] + eckeB.aussen[0]) * .23, eckeA.ort[1], p[1][1] + (eckeA.aussen[2] + eckeB.aussen[2]) * .23],
        aussen: [eckeA.aussen[0] + eckeB.aussen[0], 0, eckeA.aussen[2] + eckeB.aussen[2]],
      };
      const haupttrieb = dachbruchHaus
        ? [wand(0,.917,h*.83,.20),wand(0,.947,h*.69,.16),wand(0,.966,h*.57,.18),wand(0,.988,h*.52,.20),knick,
            wand(1,.032,h*.40,.21),wand(1,.035,h*.24,.21),wand(1,.058,.34,.17)]
        : [wand(0,zielHaus ? .94 : .74,h*.74),wand(0,zielHaus ? .97 : .84,h*.57),wand(0,zielHaus ? .98 : .95,h*.53),
            knick,wand(1,zielHaus ? .045 : .10,h*.40),wand(1,zielHaus ? .065 : .15,h*.22),wand(1,zielHaus ? .06 : .10,.37)];
      const punkte: Rankenpunkt[] = [wurzel, ...haupttrieb, {
        ort: dachpunkt(ende.u, bruchDachY(ende.u, schadTraufe) - .23, schadTraufe + schadSeite * .13), aussen: [nx, .25, nz],
      }, {
        ort: dachpunkt(spitzeU, bruchDachY(spitzeU, spitzeV) + .15, spitzeV + schadSeite * .18), aussen: [nx, .52, nz],
      }];
      baueRankenkurve(tri, punkte, 308, WANDRANKE, zielHaus, dachbruchHaus);
    }

    const gebrocheneSeite = (versatz: number, farbe: THREE.Color, normal: [number, number, number]) => {
      if (!traufenRand) return;
      const E = (u: number, v: number) => dachpunkt(u, bruchDachY(u,v) + versatz, v);
      for (let i = 0; i + 1 < traufenRand.length; i++) {
        const a = traufenRand[i], b = traufenRand[i+1];
        if (zieltreueHaus || (westDetail && dachruine)) {
          // An der abgerissenen Traufe krümmt sich das Feld stärker als oben am First.
          const schnitte = [.075,.17,.29,.45,.68,1];
          let vorher = 0;
          for (const anteil of schnitte) {
            quadNach(E(a.u,a.v+(mv-a.v)*vorher),E(b.u,b.v+(mv-b.v)*vorher),
              E(b.u,b.v+(mv-b.v)*anteil),E(a.u,a.v+(mv-a.v)*anteil),farbe,normal);
            vorher = anteil;
          }
          continue;
        }
        const querA = a.v + (mv-a.v)*.45, querB = b.v + (mv-b.v)*.45;
        if (einsturzspur || sackdach || eckbruch) {
          quadNach(E(a.u,a.v),E(b.u,b.v),E(b.u,querB),E(a.u,querA),farbe,normal);
          quadNach(E(a.u,querA),E(b.u,querB),E(b.u,mv),E(a.u,mv),farbe,normal);
        } else quadNach(E(a.u,a.v), E(b.u,b.v), E(b.u,mv), E(a.u,mv), farbe, normal);
      }
    };
    const dachHaut = (versatz: number, farbe: THREE.Color, seite: [number, number, number]) => {
      for (const feld of dachfelder) {
        const f0 = feld.u0 + walmEinzug, f1 = feld.u1 - walmEinzug;
        const y0 = westDach ? feldHoehe(aV0, feld) : traufe;
        const y1 = westDach ? feldHoehe(aV1, feld) : traufe;
        if (bruch && schadSeite === -1) gebrocheneSeite(versatz, farbe, seite);
        else quadNach(dachpunkt(feld.u0, y0 + versatz, aV0), dachpunkt(feld.u1, y0 + versatz, aV0),
                 dachpunkt(f1, feld.first + versatz, mv), dachpunkt(f0, feld.first + versatz, mv), farbe, seite);
        if (bruch && schadSeite === 1) gebrocheneSeite(versatz, farbe, seite);
        else quadNach(dachpunkt(feld.u1, y1 + versatz, aV1), dachpunkt(feld.u0, y1 + versatz, aV1),
                 dachpunkt(f0, feld.first + versatz, mv), dachpunkt(f1, feld.first + versatz, mv), farbe, seite);
      }
      if (walm) {
        const f0 = aU0 + walmEinzug, f1 = aU1 - walmEinzug;
        // Walmflächen an den Enden. Dieselbe Ecke signalisiert quadNach ein Dreieck.
        const links = dachpunkt(f0, firstH + versatz, mv), rechts = dachpunkt(f1, firstH + versatz, mv);
        quadNach(dachpunkt(aU0, traufe + versatz, aV1), dachpunkt(aU0, traufe + versatz, aV0),
                 links, links, farbe, seite);
        quadNach(dachpunkt(aU1, traufe + versatz, aV0), dachpunkt(aU1, traufe + versatz, aV1),
                 rechts, rechts, farbe, seite);
      }
    };
    // First läuft über u, die lange Achse. Die Fallunterscheidung von früher ist
    // weg — die Drehung erledigt, was vorher zwei Zweige tun mussten.
    dachHaut(dick, dachFarbe, OBEN);
    if (teile) for(const r of balkonranken) dorfRanke(teile,r);
    const pfannendach = !!modern && !walm && !westDach && firstH-traufe>.45;
    if (deckung && pfannendach) for (const s of [-1,1]) {
      if (bruch && schadSeite===s) continue;
      deckung.push({ first:dachpunkt(aU0,firstH+dick,mv), laenge:aU1-aU0, lauf:mv-aV0, fall:firstH-traufe,
        ux,uz,seite:s,saat:Math.floor(schadSaat*2147483647)+s,ton:'#'+dachFarbe.getHexString() });
    }
    if(wildwaende) for(const wand of wildwaende) {
      const [nx,nz]=wand.normal, seite=nx*vx+nz*vz;
      // Die LoD2-Firstachse läuft oft schräg zur Grundrisskante.
      // Abstand zur wirklichen Traufkante in Richtung der Dachnormalen
      // am Wandanfang, danach längs der Wand linear fortschreiben.
      const [x,z]=wand.start, vorzeichen=Math.sign(seite);
      if(!walm && !westDach && !garage && Math.abs(seite)>.98 && (!bruch || seite*schadSeite<0)) {
        wand.dach={ueber:vorzeichen*((seite>0?aV1:aV0)-x*vx-z*vz),dick,
          normal:[vx*vorzeichen,vz*vorzeichen],neigung:(firstH-traufe)/(mv-aV0),laufM:mv-aV0};
      }
      meldeWildwand(wand);
    }
    if (teile && rankwand) {
      const [nx,nz] = rankwand.normal, seite = nx*vx+nz*vz;
      const [x,z] = rankwand.start;
      const v = x*vx+z*vz, rand = seite > 0 ? maxV : minV;
      // Am schrägen oder zurückspringenden Mauerstück endet der Trieb
      // an der Wand. Die intakte Pfannenseite hat dieselbe Steigung wie die Haut.
      if (!walm && !westDach && !garage && Math.abs(seite) > .99999 &&
          Math.abs(v-rand) < .02 && (!bruch || seite*schadSeite < 0)) {
        rankwand.dach = { ueber, dick, neigung:(firstH-traufe)/(mv-aV0) };
      }
      dorfRanke(teile,rankwand);
    }
    if (teile && (solar || schuessel) && !bruch && !walm && !westDach && firstH-traufe > .45) {
      dachzubehoer(teile,{ minU,maxU,minV,maxV,mv,welt:hu.welt,haut:(u,v)=>dachY(v,u)+dick+(pfannendach ? .07 : 0),solar,schuessel, mitte:werkstatt?minU+breite*.68:undefined });
    }
    if (teile && splitterRand && sackdach && kollapsDach && schadBreite > 3.6 && geschoss <= 4 && ebenen <= 3) {
      // Zwischen dem zweiten und dritten Restsparren, mindestens 35 cm
      // innerhalb der Wand. Den engsten Rand des echten Lochs prüfen.
      const u = schadStart+schadBreite*.67, v = (schadSeite > 0 ? maxV : minV)-schadSeite*.42;
      const [x,z] = hu.welt(u,v);
      const offen = splitterRand.slice(1).some((b,i) => {
        const a = splitterRand[i];
        return a.u <= u && b.u >= u && Math.min((v-a.v)*schadSeite,(v-b.v)*schadSeite) > .24;
      });
      if (offen && imPolygon([x,z],p) && imPolygon(hu.welt(u,v+schadSeite*.28),p)) {
        const fuss = grund(x,z);
        dorfGehoelz(teile,{ wurzel:[x,fuss,z], frei:dachY(v,u)+dick-fuss,
          saat:Math.floor(schadSaat*0x7fffffff),feuchte:sackdach.feuchte });
      }
    }
    if ((heute ? geflickt && !bruch : reparatur) && !walm && firstH - traufe > .45 && ortsprofil) {
      // Gefalztes Ersatzblech deckt den unteren Teil einer Dachseite.
      const flickSeite = heute && !strasse ? (vz > 0 ? 1 : -1) : strassenTraufe;
      const v0 = (flickSeite < 0 ? aV0 : aV1)+flickSeite*(heute ? .052 : -.12);
      const v1 = v0+(mv-v0)*(.55+.15*ortsprofil.lage);
      const u0 = minU+breite*(werkstatt ? .19 : .11+ortsprofil.lage*.19);
      const breiteFlicken = Math.min(werkstatt?1.82:4.65,breite*.35,dachfeld(u0).u1-u0-.18);
      const E = (u: number, v: number, hub = heute ? 0 : .045) => dachpunkt(u,dachY(v,u)+dick+hub+(pfannendach ? .072 : 0),v);
      const felder = Math.max(3, Math.ceil(breiteFlicken/(heute ? .18 : .82)));
      // Die Pfannen unter den drei Tragleisten sind ausgebaut. Eine
      // Deckbreite seitlich und eine Reihe oben bleiben als Übergriff.
      const feld = pfannendach && deckung?.find(f=>f.seite===flickSeite);
      if (feld && breiteFlicken>.94 && Math.abs(v1-v0)>.74) {
        feld.luecke={von:u0-aU0+.33,bis:u0-aU0+breiteFlicken-.33,nah:Math.abs(v1-mv)+.45,fern:feld.lauf+.01};
        const a=u0+.36, b=u0+breiteFlicken-.36;
        const start=v0-.16*flickSeite, ende=v1+.48*flickSeite;
        for (const v of [start,(start+ende)/2,ende]) {
          for (const s of [-1,1]) {
            const r=v+s*.021, u=s<0?a:b;
            quadNach(E(a,r,-.072),E(b,r,-.072),E(b,r),E(a,r),SPARREN,[s*vx,0,s*vz]);
            quadNach(E(u,v-.021,-.072),E(u,v+.021,-.072),E(u,v+.021),E(u,v-.021),SPARREN,[s*ux,0,s*uz]);
          }
          quadNach(E(a,v-.021),E(b,v-.021),E(b,v+.021),E(a,v+.021),SPARREN,OBEN);
        }
      }
      for (let i=0; i<felder; i++) {
        const a = u0+breiteFlicken*i/felder, b = u0+breiteFlicken*(i+1)/felder;
        if (heute) {
          const sinus=(j:number)=>.019*(1-Math.cos(j*Math.PI/3));
          for (let j=0;j<6;j++) {
            const l=a+(b-a)*j/6, r=a+(b-a)*(j+1)/6;
            const ton=glutHash(a,7.4+j*.002,v0)<.31 ? wellrost : BLECHFALZ;
            quadNach(E(l,v0,sinus(j)),E(r,v0,sinus(j+1)),E(r,v1,sinus(j+1)),E(l,v1,sinus(j)),ton,OBEN);
          }
          continue;
        }
        quadNach(E(a,v0),E(b,v0),E(b,v1),E(a,v1),REPARATUR_BLECH,OBEN);
        // Stehfalz mit zwei Flanken; eine einzelne lag nur aus einer Richtung im Licht.
        for (const seite of [-.022,.022]) quadNach(E(a+seite,v0),E(a,v0,.083),E(a,v1,.083),E(a+seite,v1),BLECHFALZ,OBEN);
      }
    }
    // Untersicht: dieselbe Fläche tiefer. Wer unter dem Überstand steht, sieht
    // sonst durch das Dach hindurch. Seit D119 in Schalungston statt in
    // `TUER`: Die Sparren darunter sind dunkel, und dunkel vor dunkel ist
    // nichts — im Bestand ist die Untersicht ohnehin verschalt, hell, und die
    // Kontaktabdunklung unter der Traufe (D116) nimmt ihr das Grelle.
    dachHaut(0, SCHALUNG_TOENE[1], UNTEN);
    // Die gerissene Dachkante hat weiterhin eine Materialstärke.
    for (const seite of [-1, 1] as const) {
      const v = seite === -1 ? aV0 : aV1;
      for (const feld of dachfelder) {
        const riss = traufenRand && schadSeite === seite;
        const rand = riss ? [...traufenRand] : [{u:feld.u0,v},{u:feld.u1,v}];
        if (seite === 1) rand.reverse();
        for (let i = 0; i + 1 < rand.length; i++) {
          const a=rand[i], b=rand[i+1];
          const yA=riss ? bruchDachY(a.u,a.v) : feldHoehe(a.v,feld);
          const yB=riss ? bruchDachY(b.u,b.v) : feldHoehe(b.v,feld);
          quadNach(dachpunkt(a.u,yA,a.v), dachpunkt(b.u,yB,b.v),
            dachpunkt(b.u,yB+dick,b.v), dachpunkt(a.u,yA+dick,a.v), zielHaus ? ALTE_SCHINDEL : TUER,richtV(seite));
        }
      }
    }
    if (splitterRand && (zieltreueHaus || sackdach)) {
      const deckung = verlaufHaus ? [{u:Math.max(aU0+.06,splitterRand[0].u-(dachsilhouette ? 1.35 : .90)),v:schadTraufe},...splitterRand,
        {u:Math.min(aU1-.06,splitterRand[splitterRand.length-1].u+(dachsilhouette ? 1.22 : .94)),v:schadTraufe}] : splitterRand;
      baueDachschindeln(tri,quadNach,(u,v,hub) => dachpunkt(u,bruchDachY(u,v)+dick+hub,v),
        deckung,schadSeite,richtV(schadSeite),SCHINDELTOENE,verlaufHaus || !!sackdach,
        dachsilhouette || (westDetail && dachruine), westDetail || tragwerk ? Math.floor(schadSaat*0x7fffffff) : undefined,
        tragwerk && !ortsprofil ? (kollapsDach ? 1 : 2) : undefined);
    } else if (splitterRand && zielHaus) {
      // Überlappende, nach außen gewölbte Schindeln über der Bruchkante.
      for (let i = 0; i < splitterRand.length - 1; i++) {
        const a = splitterRand[i], b = splitterRand[i + 1];
        for (let lage = 0; lage < (dachbruchHaus ? 5 : 3); lage++) {
          const f = glutHash(a.u,lage,a.v);
          if (lage === 0 && f < .25) continue;
          const breit = b.u - a.u;
          const u0 = a.u + breit * .05, u1 = b.u + breit * .08;
          const rueck = lage * (dachbruchHaus ? .24 : .29);
          const ueberhang = dachbruchHaus ? .24 + .23 * Math.sin(Math.PI * i / (splitterRand.length - 1)) : 0;
          const v0 = a.v + schadSeite * (.13 + f * .29 - rueck + ueberhang);
          const v1 = b.v + schadSeite * (.23 - rueck + ueberhang);
          const E = (u: number, v: number, hub: number) => dachpunkt(u,bruchDachY(u,v)+dick+hub,v);
          const senkung = dachbruchHaus ? Math.max(0,1-lage*.65) * (.08 + f*.22) : 0;
          const A = E(u0,v0,.067+f*.09-senkung), B = E(u1,v1,.048+f*.045-senkung);
          const C = E(u1,v1-schadSeite*.46,.038), D = E(u0,v0-schadSeite*.46,.042);
          quadNach(A,B,C,D,ALTE_SCHINDEL,OBEN);
          if (lage === 0 || (dachbruchHaus && lage === 1)) quadNach(A,D,C,B,ALTE_SCHINDEL,UNTEN);
        }
      }
    }
    // Ortgang — die vier schrägen Kanten über den Giebeln (beim Walmdach gibt es keine Giebel).
    if (walm) for (const u of [aU0, aU1]) {
      quadNach(dachpunkt(u,traufe,aV0), dachpunkt(u,traufe,aV1), dachpunkt(u,traufe+dick,aV1),
        dachpunkt(u,traufe+dick,aV0), TUER, richtU(u === aU0 ? -1 : 1));
    }
    for (const u of walm ? [] : [aU0, aU1]) {
      if (dachsilhouette && u === aU0) continue;
      for (const v of [aV0, aV1]) {
        const beschaedigt = eckbruch && fehlreihen && v === schadTraufe && (amAnfang ? u === aU0 : u === aU1);
        const randV = beschaedigt && fehlreihen ? fehlreihen[amAnfang ? 0 : fehlreihen.length-1].v : v;
        const schnitte = beschaedigt ? [randV,randV+(mv-randV)*.45,mv] : [v,mv];
        for (let i=1;i<schnitte.length;i++) {
          const a=schnitte[i-1], b=schnitte[i];
          const ya=beschaedigt ? bruchDachY(u,a) : dachY(a,u), yb=beschaedigt ? bruchDachY(u,b) : dachY(b,u);
          quadNach(dachpunkt(u,ya,a),dachpunkt(u,ya+dick,a),dachpunkt(u,yb+dick,b),dachpunkt(u,yb,b),TUER,richtU(u===aU0?-1:1));
        }
      }
    }
    if (dachfuge !== undefined) {
      // Die beiden Dachschalen stoßen aneinander. Das Brett schließt die
      // Höhenstufe an der Unterseite und deckt die Fuge bis zur Dachhaut ab.
      const lo = dachfelder[0], hi = dachfelder[1];
      for (const [v0,v1] of [[aV0,mv],[mv,aV1]]) {
        const links0=feldHoehe(v0,lo), links1=feldHoehe(v1,lo);
        const rechts0=feldHoehe(v0,hi), rechts1=feldHoehe(v1,hi);
        for (const [u,feld,seite] of [[dachfuge-.09,lo,-1],[dachfuge+.09,hi,1]] as const) {
          const y0 = feldHoehe(v0,feld)+dick+.07, y1 = feldHoehe(v1,feld)+dick+.07;
          quadNach(dachpunkt(u,Math.min(links0,rechts0),v0), dachpunkt(u,Math.min(links1,rechts1),v1),
            dachpunkt(u,y1,v1), dachpunkt(u,y0,v0), TUER,richtU(seite));
        }
        quadNach(dachpunkt(dachfuge-.09,links0+dick+.07,v0),dachpunkt(dachfuge+.09,rechts0+dick+.07,v0),
          dachpunkt(dachfuge+.09,rechts1+dick+.07,v1),dachpunkt(dachfuge-.09,links1+dick+.07,v1),dachKante,OBEN);
      }
    }
    /**
     * Giebelfelder — **je Grundrisskante eine**, nicht zwei feste an den Enden.
     *
     * ## Das Loch, das hier war
     *
     * Bis zum 26.08.2026 standen hier genau zwei Dreiecke, an `minU` und `maxU`.
     * Das stimmt für ein Rechteck und für nichts sonst. Die Wände enden alle auf
     * **Traufhöhe**; das Dach steigt von der Traufe zum First. Jede Kante, die
     * weder auf einer Traufseite noch an einem Hüllenende liegt — also jede Kante
     * eines L-, T- oder Winkelgrundrisses —, endete damit unter einem Dach, das
     * dort schon höher war. Dazwischen war **nichts**. Von aussen sah man in den
     * Dachraum, von innen durch das Haus. Bei 2.033 Gebäuden mit im Mittel mehr
     * als vier Ecken ist das keine Ausnahme, sondern der Normalfall.
     *
     * ## Was jetzt passiert
     *
     * Über **jeder** Kante des Grundrisses steht ein Feld von der Traufe bis zur
     * Dachunterseite an genau dieser Stelle. `dachY(v)` ist die Umkehrung
     * derselben Formel, aus der `dachHaut` die Fläche baut — beide können also
     * nicht auseinanderlaufen. An den Traufseiten wird das Feld von selbst
     * flach (dort ist `dachY` gleich der Traufe) und kostet nichts; an den
     * Hüllenenden ergibt es das Giebeldreieck, das vorher von Hand dastand.
     *
     * Kosten: zwei Dreiecke je Kante statt zwei je Haus. Bei sechs Ecken sind das
     * 12 statt 2 — gegen 222 Dreiecke im Median (D84) ein Zuschlag von 4 %.
     */
    // Holz, wenn das Haus ein Holzobergeschoss trägt: Der Giebel ist im Bestand
    // fast immer verschalt, auch wenn das Geschoss darunter verputzt ist.
    const giebel = Number.isFinite(holzAb) ? SCHALUNG : WAND;
    // Auch beim Walm steigt das Dach schon über dem Überstand an. Die
    // Stirnwand reicht bis zur niedrigeren der beiden Ebenen am Grat.
    const walmdach = walm ? [{ f: { u0: minU, u1: maxU, v0: minV, v1: maxV, laengsU: true, innenA: false, innenB: false },
      a0: aU0, a1: aU1, q0: aV0, q1: aV1, m: mv, first: firstH, steigung: (firstH-traufe)/(mv-aV0),
      e0: walmEinzug, e1: walmEinzug }] : undefined;
    for (let k = 0; k < p.length - 1; k++) {
      // `p` liegt bereits in Weltmetern — es wird oben einmal aus lat/lon gerechnet.
      const [ax, az] = p[k];
      const [bx, bz] = p[k + 1];
      // In Hüllenkoordinaten, weil nur `v` über die Dachhöhe entscheidet.
      const vA = -ax * hu.sin + az * hu.cos;
      const vB = -bx * hu.sin + bz * hu.cos;
      /**
       * **An der Firstlinie teilen** (D162).
       *
       * `dachY` ist über `v` ein **Zelt mit Knick bei `mv`**, keine Ebene. Ein
       * einziges Viereck über die ganze Kante zieht dort eine **Sehne unter dem
       * Zelt** — und was zwischen Sehne und Dachunterseite liegt, fehlt.
       *
       * Bei einem rechteckigen Grundriss ist das **der ganze Giebel**: Die
       * Giebelkante läuft von `minV` nach `maxV`, `dachY` steht an beiden Enden
       * knapp über der Traufe (nur der Dachüberstand `ueber` hebt sie an), die
       * Sehne ist also ein flacher Streifen von 40 cm statt eines Dreiecks von
       * 5 m. Gemessen: **2.020 von 2.020 Gebäuden** betroffen, Klaffmass p50
       * 3,23 m, max 5,78 m — von aussen sah man unter dem Dach durch das Haus
       * hindurch, und zwar seit dem 26.08.2026 in jedem Bild.
       *
       * Der Kommentar oben („an den Hüllenenden ergibt es das Giebeldreieck")
       * beschrieb die Absicht; erst die Teilung liefert sie. Kosten: zwei
       * Dreiecke je kreuzender Kante, beim Rechteck vier je Haus.
       */
      const teiler = (vA - mv) * (vB - mv) < 0 ? [0, (mv - vA) / (vB - vA), 1] : [0, 1];
      const giebeleinsturz = ruinenHaus && k === 1;
      const uA = ax * ux + az * uz, uB = bx * ux + bz * uz;
      if (walmdach) {
        for (const { von, bis, h0, h1 } of wandprofil(walmdach, [uA,vA], [uB,vB], traufe)) {
          const P = (s: number, y: number): [number,number,number] => [ax+(bx-ax)*s, y, az+(bz-az)*s];
          quad(P(von,traufe), P(bis,traufe), P(bis,h1), P(von,h0), giebel);
        }
        continue;
      }
      const giebelfehlt = eckbruch && Math.abs(uA-uB)<.22*Math.hypot(ax-bx,az-bz)
        && Math.abs((uA+uB)*.5-(amAnfang ? minU : maxU))<.8;
      if (giebelfehlt) {
        const randV=schadSeite<0 ? minV : maxV;
        for (const tiefe of [.0,.28,.69,1.08,1.65,2.1]) {
          const t=(randV-schadSeite*tiefe-vA)/(vB-vA);
          if(t>.001 && t<.999) teiler.push(t);
        }
      }
      if (dachfuge !== undefined && (uA-dachfuge)*(uB-dachfuge) < 0) teiler.push((dachfuge-uA)/(uB-uA));
      if (giebeleinsturz) teiler.push(.19,.74);
      if (giebeleinsturz || giebelfehlt || dachfuge !== undefined) teiler.sort((a,b) => a-b);
      for (let s = 0; s + 1 < teiler.length; s++) {
        const t0 = teiler[s], t1 = teiler[s + 1];
        if (giebeleinsturz && t0 >= .19 && t1 <= .74) continue;
        const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0;
        const x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const feld = dachfeld(uA+(uB-uA)*(t0+t1)/2);
        const yRand = (t:number) => {
          const v=vA+(vB-vA)*t;
          if (!giebelfehlt) return feldHoehe(v,feld);
          const ab=((schadSeite<0 ? minV : maxV)-v)*schadSeite;
          const ausfall=1-THREE.MathUtils.smoothstep(ab,.76,2.1);
          return Math.max(traufe,bruchDachY(uA+(uB-uA)*t,v)-ausfall*(.38+.32*Math.sin(ab*7.7)**2));
        };
        const y0=yRand(t0), y1=yRand(t1);
        // Liegt das Teilstück an der Traufe, gibt es dort keinen Giebel.
        if (Math.max(y0, y1) <= traufe + 1e-6) continue;
        quad([x0, traufe, z0], [x1, traufe, z1], [x1, y1, z1], [x0, y0, z0], giebel);
      }
    }

    /**
     * Ein Kasten in Hüllenkoordinaten, mit Oberkante, die der Dachunterseite
     * folgt — für Sparren- und Pfettenköpfe, Rinne, Fallrohr, Pfosten. Welche
     * Seiten gezeichnet werden, sagt `seiten`; eine Fläche, die niemand sehen
     * kann (die Oberseite eines Sparrens unter dem Dach), kostet nur.
     */
    const kasten = (
      u0: number, u1: number, v0: number, v1: number,
      yU: (u: number, v: number) => number, yO: (u: number, v: number) => number,
      farbe: THREE.Color, seiten: { oben?: boolean; unten?: boolean; u0?: boolean; u1?: boolean; v0?: boolean; v1?: boolean },
    ) => {
      const E = (u: number, v: number, oben: boolean) => dachpunkt(u, oben ? yO(u, v) : yU(u, v), v);
      if (seiten.unten) quadNach(E(u0, v0, false), E(u1, v0, false), E(u1, v1, false), E(u0, v1, false), farbe, UNTEN);
      if (seiten.oben) quadNach(E(u0, v0, true), E(u1, v0, true), E(u1, v1, true), E(u0, v1, true), farbe, OBEN);
      if (seiten.u0) quadNach(E(u0, v0, false), E(u0, v1, false), E(u0, v1, true), E(u0, v0, true), farbe, richtU(-1));
      if (seiten.u1) quadNach(E(u1, v0, false), E(u1, v1, false), E(u1, v1, true), E(u1, v0, true), farbe, richtU(1));
      if (seiten.v0) quadNach(E(u0, v0, false), E(u1, v0, false), E(u1, v0, true), E(u0, v0, true), farbe, richtV(-1));
      if (seiten.v1) quadNach(E(u0, v1, false), E(u1, v1, false), E(u1, v1, true), E(u0, v1, true), farbe, richtV(1));
    };
    const fest = (y: number) => () => y;
    if (fehlreihen) {
      // Sichtbare Lattung liegt über den Sparren und unter den erhaltenen Pfannen.
      // Je zwei benachbarte Sparren tragen die längeren Latten, kurze Stücke ragen am Rand aus der Deckung.
      const reihenmass = .312/Math.sqrt(1+((firstH-traufe)/Math.max(.5,Math.abs(mv-schadTraufe)))**2);
      const randU = amAnfang ? aU0 : aU1;
      const kluft = randU + (amAnfang ? 1 : -1)*(.43*ausfallBreite);
      for (let lage = 0; lage < (eckbruch ? 12 : 4); lage++) {
        const abstand = .115 + lage*reihenmass;
        const offen = fehlreihen.filter(r => r.tiefe >= abstand);
        if (!offen.length) break;
        const v = schadTraufe-schadSeite*abstand;
        const a = Math.max(aU0,offen[0].u-.065), b = Math.min(aU1,offen[offen.length-1].ende+.055);
        const y = (u:number,v:number) => bruchDachY(u,v)-.018;
        const links = kluft-(.58+.21*Math.sin(lage*2.52+schadSaat)), rechts = kluft+.74+.21*Math.cos(lage*2.39);
        const teile = eckbruch && lage < 7 ? [[a,Math.min(b,links)],[Math.max(a,rechts),b]] : [[a,b]];
        for (const [von,bis] of teile) if (bis-von > .22) kasten(von,bis,v-.029,v+.029,y,(u,v)=>y(u,v)+.048,
          SPARREN,{oben:true,unten:true,v0:true,v1:true,u0:true,u1:true});
      }
      if (eckbruch) {
        // Je Sparren endet die verfault gebrochene Spitze in einer anderen Lage. Die noch
        // tragende Seite greift unter die geschlossene Deckung, bis an die erhaltene Mittelpfette.
        const anzahl=Math.max(3,Math.round(ausfallBreite/.90));
        for (let i=0;i<anzahl;i++) {
          const u=ausfallVon+(i+.50)*ausfallBreite/anzahl;
          const feld=fehlreihen.find(r=>u>=r.u && u<r.ende);
          if (!feld) continue;
          const v0=feld.v-schadSeite*.35;
          const ab=Math.abs(u-kluft)<.7 ? .64*feld.tiefe : .06+.38*glutHash(u,21.7,mz0);
          const v1=schadTraufe-schadSeite*ab;
          const y0=bruchDachY(u,v0)-.12, y1=bruchDachY(u,v1)-.14-.21*Math.sin(i*1.8)**2;
          if (Math.abs(u-kluft)<.9 || i===0) {
            baueBruchholz(tri,dachpunkt(u,y0,v0),dachpunkt(u+.06*Math.sin(i+schadSaat),y1,v1),
              .155,.214,Math.floor(glutHash(u,89.3,mz0)*0x7fffffff),true);
          } else {
            const mitte=(_u:number,v:number)=>y0+(y1-y0)*(v-v0)/(v1-v0);
            kasten(u-.078,u+.078,Math.min(v0,v1),Math.max(v0,v1),
              (u,v)=>mitte(u,v)-.107,(u,v)=>mitte(u,v)+.107,SPARREN,{oben:true,unten:true,u0:true,u1:true,v0:true,v1:true});
          }
        }
      }
    }
    if (bruch && !fehlreihen) {
      // Im Riss bleiben Sparren mit ungleich langen, abgesackten Enden stehen.
      for (let i = 1; i < bruch.length - 1; i++) {
        const { u, v } = bruch[i];
        if (heute || einsturzspur || dachruine || kollapsDach) {
          // Die intakten Enden reichen in die Dachhaut. Die abgesackten Köpfe haben verschiedene Längen.
          // D1621: Auflager am gemeinsamen Stützpunkt der zwei Dachstreifen.
          // 3 cm Einbindung des Endquerschnitts, auch bei starkem Durchhang.
          const ansatz = v + (mv-v)*(heute ? .45 : zieltreueHaus ? .30 : .40);
          const ende = v + (schadTraufe-v)*(dachruine ? [1.03,.62,.82] : [.68,.29,.49])[i-1];
          baueBruchholz(tri,dachpunkt(u,bruchDachY(u,ansatz)+(heute ? .03 : -.09),ansatz),
            dachpunkt(u+[.11,-.16,.24][i-1],bruchDachY(u,v)-(dachruine ? [1.16,.63,1.38] : [.61,.33,.89])[i-1],ende),
            dachruine ? .23 : .16,dachruine ? .26 : .19,
            dachruine ? Math.floor(glutHash(u,traufe,v)*4294967295) : 31630+i,dachbruchHaus,zieltreueHaus);
          continue;
        }
        const ende = schadTraufe + (v - schadTraufe) * (.13 + .13 * i);
        const hoehe = (_u: number, t: number) => dachY(t) - .03 - .32 * Math.abs(v - t) / Math.max(.1,Math.abs(v-ende));
        kasten(u-.07,u+.07, Math.min(v,ende), Math.max(v,ende),
          (u,t) => hoehe(u,t)-.15, hoehe,TUER,{oben:true,unten:true,u0:true,u1:true,v0:true,v1:true});
      }
      if (dachruine && strassenAbstand > 9) {
        const wandV = schadSeite < 0 ? minV : maxV;
        const [x,z] = hu.welt(schadStart+schadBreite*.53,wandV);
        const nx = vx*schadSeite, nz = vz*schadSeite;
        const saat = Math.floor(glutHash(x,boden,z)*4294967295);
        baueRuinenschutt(tri,[x,z],[ux,uz],[nx,nz],terrain.hoeheAn,saat,(wx,wz) => imPolygon([wx,wz],p));
        const fussX = x+nx*1.61, fussZ = z+nz*1.61;
        baueBruchholz(tri,[fussX,terrain.hoeheAn(fussX,fussZ)+.06,fussZ],
          dachpunkt(schadStart+schadBreite*.44,boden+h*.55,wandV+schadSeite*.17),.24,.19,saat,true,true);
      }
    }

    /**
     * Sparrenköpfe unter dem Überstand und Pfettenköpfe am Giebel (D119).
     *
     * Der Überstand war bisher eine glatte Untersicht — und eine glatte
     * Untersicht ist ein Karton mit Deckel, egal wie weit sie übersteht. Was
     * ein Alpendach von unten ausmacht, sind die Hölzer, die ihn tragen:
     * **Sparren** alle 1,1 m entlang der Traufe, von der Dachkante bis unter
     * die Wand, und am Giebel die drei **Pfetten** (First und zwei Mittel-
     * pfetten), die als Balkenköpfe aus der Giebelwand stossen. Beides folgt
     * mit der Oberkante `dachY`, derselben Formel wie die Haut. Gedeckelt bei
     * zehn Sparren je Seite am Wohnhaus, sechs an allem anderen: Bei einer
     * 54-m-Halle wären es sonst 49, und ab zehn liest man den Rhythmus, nicht
     * die Zahl. Sparren nur an Dächern mit
     * mindestens 0,5 m Überstand — an einem Schuppen mit 0,3 m stünden sie
     * als Punkte unter der Kante.
     */
    if (ueber >= 0.5 && !garage) {
      const sparrenY = (u: number, v: number) => bruchDachY(u,v) + (heute ? .012 : -.02);
      const zahl = Math.min(wohnhaus ? 10 : 6, Math.max(2, Math.floor(breite / 1.1)));
      const schritt = breite / zahl;
      for (let i = 0; i < zahl; i++) {
        const u = minU + schritt * (i + 0.5);
        const frei = traufVerlust && u > ausfallVon-.10 && u < ausfallBis+.1;
        const sb = 0.08;
        const fehlt = (eckbruch && frei) || ((einsturzspur || dachruine || (heute && bruch && !fehlreihen)) && u + sb > schadStart && u - sb < schadStart+schadBreite);
        // Traufseite aV0 und aV1: vom Dachrand bis 0,25 m unter die Wand.
        if (!(fehlt && schadSeite === -1)) kasten(u - sb, u + sb, aV0 + 0.02, minV + 0.25, (u, v) => sparrenY(u,v) - 0.22, sparrenY, SPARREN,
               { oben: frei && schadSeite === -1, unten: true, u0: true, u1: true, v0: true });
        if (!(fehlt && schadSeite === 1)) kasten(u - sb, u + sb, maxV - 0.25, aV1 - 0.02, (u, v) => sparrenY(u,v) - 0.22, sparrenY, SPARREN,
               { oben: frei && schadSeite === 1, unten: true, u0: true, u1: true, v1: true });
      }
      const halb = mv - aV0;
      // Pfetten nur am Wohnhaus: Eine Halle hat Binder, keine Balkenköpfe.
      for (const v of wohnhaus ? [mv, mv - halb * 0.55, mv + halb * 0.55] : []) {
        const pb = 0.11;
        const links = dachY(v,aU0)-.02, rechts = dachY(v,aU1)-.02;
        kasten(aU0 + 0.02, minU + 0.25, v - pb, v + pb, fest(links - 0.24), fest(links), SPARREN,
               { unten: true, v0: true, v1: true, u0: true });
        kasten(maxU - 0.25, aU1 - 0.02, v - pb, v + pb, fest(rechts - 0.24), fest(rechts), SPARREN,
               { unten: true, v0: true, v1: true, u1: true });
      }
    }

    if (referenzHaus && !walm) {
      // Geschlossene Ortgangbretter, mit derselben Dachfunktion wie die Haut.
      for(const [u0,u1] of [[aU0-.035,aU0+.09],[aU1-.09,aU1+.035]]) {
        if (dachsilhouette && u0 < aU0) continue;
        for(const [v0,v1] of [[aV0,mv],[mv,aV1]]) kasten(u0,u1,v0,v1,
          (_u,v)=>dachY(v)-.20,(_u,v)=>dachY(v)+.035,REFERENZ_HOLZ,
          {oben:true,unten:true,u0:true,u1:true,v0:true,v1:true});
      }
    }
    if (dachsilhouette) {
      // Ein verwitterter Ortgang schließt den Dachkörper, mit ausgebrochenen
      // Abschnitten an der unteren Brettkante und sichtbarem Stirnholz.
      const abschnitte = [0,.14,.31,.47,.66,.84,1];
      const tiefe = [.13,.09,.19,.12,.18,.145,.16];
      for (const [v0,v1] of [[aV0,mv],[aV1,mv]]) {
        for (let i = 0; i < abschnitte.length - 1; i++) {
          const a = v0 + (v1-v0)*abschnitte[i], b = v0 + (v1-v0)*abschnitte[i+1];
          const yA = dachY(a), yB = dachY(b);
          const A = dachpunkt(aU0,yA-tiefe[i],a), B = dachpunkt(aU0,yB-tiefe[i+1],b);
          const C = dachpunkt(aU0,yB+dick,b), D = dachpunkt(aU0,yA+dick,a);
          quadNach(A,B,C,D,SCHALUNG_TOENE[(i+1)%SCHALUNG_TOENE.length],richtU(-1));
          const innenA = dachpunkt(aU0+.085,yA-tiefe[i],a), innenB = dachpunkt(aU0+.085,yB-tiefe[i+1],b);
          quadNach(A,B,innenB,innenA,SPARREN,UNTEN);
          quadNach(innenA,innenB,dachpunkt(aU0+.085,yB,b),dachpunkt(aU0+.085,yA,a),SPARREN,richtU(1));
        }
      }
    }

    /**
     * Ziegelreihen und First (D119). Die Dachhaut war eine Fläche in einer
     * Farbe — in der Stilreferenz hat jedes Dach Reihen, die als hellere Kante
     * lesen, wo die Ziegelkante das Licht fängt. Hier als schmale Bänder 3 cm
     * über der Haut, alle 1,15 m Dachtiefe, höchstens sechs je Seite; der
     * First als zwei Bänder über dem Grat, ebenfalls hell. Ein Dach mit First
     * ist ein Dach, eines ohne ein Keil.
     */
    // Die Ziegelreihen kommen im Weltprofil im Maßstab des Dachscans. Die
    // Firstenden bekommen gewölbte, überlappende Kappen mit sichtbarer Lippe.
    const ziegelFirst = pfannendach || WELTLOOK_AN && wohnhaus && firstH-traufe > .55;
    for (const feld of dachfelder) {
      const rand = (v: number, seite: -1 | 1) => dachfuge === undefined ? uRand(v,seite) : seite < 0 ? feld.u0 : feld.u1;
      const reihen = ziegelFirst ? 0 : Math.min(6, Math.max(1, Math.floor((mv - aV0) / 1.15)));
      const abstand = (mv - aV0) / (reihen + 0.35);
      for (let i = 1; i <= reihen; i++) {
        for (const s of [-1, 1]) {
          const vA = mv + s * (mv - aV0 - i * abstand), vB = vA + s * 0.07;
          if (bruch && schadSeite === s) continue;
          quadNach(dachpunkt(rand(vA, -1), feldHoehe(vA,feld) + dick + 0.03, vA), dachpunkt(rand(vA, 1), feldHoehe(vA,feld) + dick + 0.03, vA),
                   dachpunkt(rand(vB, 1), feldHoehe(vB,feld) + dick + 0.03, vB), dachpunkt(rand(vB, -1), feldHoehe(vB,feld) + dick + 0.03, vB), dachKante, OBEN);
        }
      }
      if (ziegelFirst) {
        // Eine lockere Traufreihe auf der Wetterseite: Falz, Nase und Bruchkante
        // ragen als kleine Scherben über die Unterkonstruktion. Die vorhandene
        // Einsturzöffnung bleibt frei; dort übernimmt das gebrochene Schindelfeld.
        if (weltVerfallen && !bruch && feld.u1-feld.u0 > 4) {
          const s = schadSeite, v = s < 0 ? aV0 : aV1;
          const zufall = wuerfelAus(mx0+feld.u0,mz0-12.4);
          const zahl = 3+Math.floor(zufall()*4), breit = .192+.045*zufall();
          const start = feld.u0+.32+(feld.u1-feld.u0-zahl*breit-.64)*zufall();
          for (let k=0; k<zahl; k++) {
            const u = start+k*breit;
            const vor = .026+.069*zufall(), schief = (zufall()-.5)*.046;
            const hinten = v-s*.24;
            const P = (x: number,z: number,hub: number) => dachpunkt(x,feldHoehe(z,feld)+dick+hub,z);
            const nase = v+s*vor, A = P(u+schief,nase,.028), B = P(u+breit-.008+schief,nase,.025);
            const C = P(u+breit-.010,hinten,.007), D = P(u,hinten,.009);
            const falz = P(u+schief+.035,nase,.048), grat = P(u+.034,hinten,.023);
            quadNach(A,falz,grat,D,dachFarbe,OBEN);
            quadNach(falz,B,C,grat,dachFarbe,OBEN);
            const untenA = P(u+schief,nase,-.003), untenB = P(u+breit-.008+schief,nase,-.005);
            quadNach(A,B,untenB,untenA,dachKante,richtV(s));
          }
        }
        const u0 = rand(mv,-1), u1 = rand(mv,1);
        const laenge = u1-u0;
        if (laenge < .16) continue;
        const anzahl = Math.max(1,Math.round(laenge/.37));
        const saat = wuerfelAus(mx0+u0,mz0+7.13), breiteKappe = .145;
        // An beiden Enden zeichnen sich die einzelnen Nasen vor dem Himmel ab.
        // Der lange Mittelteil liegt in derselben Hülle und braucht vier Flanken.
        for (let i=0; i<anzahl;) {
          const j = !werkstatt && i===3 && anzahl>7 ? anzahl-3 : i+1;
          const links = u0+laenge*i/anzahl, rechts = u0+laenge*j/anzahl;
          const hebung = .004+.009*saat();
          const querschnitt = (u: number, lippe: number) => [-1,-.48,.46,1].map(q => {
            const v = mv+q*breiteKappe;
            return dachpunkt(u,feldHoehe(v,feld)+dick+.014+(1-Math.abs(q))*.135+lippe,v);
          });
          const start = querschnitt(links,.002), ende = querschnitt(rechts,hebung+.018);
          const stirn = querschnitt(rechts,0);
          for (let n=0; n<3; n++) {
            quadNach(start[n],ende[n],ende[n+1],start[n+1],dachKante,OBEN);
            quadNach(ende[n],stirn[n],stirn[n+1],ende[n+1],dachFarbe,richtU(1));
          }
          i = j;
        }
        continue;
      }
      for (const s of [-1, 1]) {
        const vB = mv + s * 0.20;
        quadNach(dachpunkt(rand(mv, -1), feld.first + dick + 0.06, mv), dachpunkt(rand(mv, 1), feld.first + dick + 0.06, mv),
                 dachpunkt(rand(vB, 1), feldHoehe(vB,feld) + dick + 0.02, vB), dachpunkt(rand(vB, -1), feldHoehe(vB,feld) + dick + 0.02, vB), dachKante, OBEN);
      }
    }

    /**
     * Dachrinne und ein Fallrohr (D119). Die Rinne hängt als Kasten unter der
     * Traufkante, an beiden Traufseiten; das Fallrohr steht an der Hüllenecke,
     * an der der Grundriss tatsächlich eine Ecke hat — bei einem L-Grundriss
     * ist eine Hüllenecke oft Luft, und ein Rohr in der Luft ist schlimmer
     * als keins. Blechgrau, damit es sich vom Holz absetzt: Es ist das eine
     * Bauteil am Haus, das nicht Holz und nicht Putz ist.
     */
    if ((!garage || heute) && breite >= 5) {
      const blech = zielHaus || (fassadenbaukasten && dachruine) ? ALTES_BLECH
        : fassadenbaukasten && reparatur ? REPARATUR_BLECH : RINNE;
      for (const feld of dachfelder) {
        for (const s of [-1,1] as const) {
          if (bruch && schadSeite === s && !fehlreihen) continue;
          const v = s < 0 ? aV0 : aV1;
          const ry = (westDach ? feldHoehe(v,feld) : traufe)+(heute ? .012 : -.02);
          const stuecke = fehlreihen && schadSeite === s
            ? [[feld.u0,ausfallVon-.07],[ausfallBis+.12,feld.u1]].filter(([a,b])=>b-a>.12) : [[feld.u0,feld.u1]];
          if (pfannendach) {
            // Die 36 mm breiten Bandeisen liegen direkt auf dem schattenwerfenden Rinnenprofil.
            const rinne: HausQuad = DORF_SCHATTEN ? (a,b,c,d,ton,n) => {
              feinteil = ton===BLECHFALZ;
              quadNach(a,b,c,d,ton,n);
              feinteil = false;
            } : quadNach;
            for(const [von,bis] of stuecke) halbrinne(rinne,welt3,von,bis,v,ry+dick-.052,s,RINNE,BLECHFALZ);
            continue;
          }
          for (const [von,bis] of stuecke) kasten(von,bis,v-(s<0?.05:.08),v+(s<0?.08:.05),fest(ry-.12),fest(ry),blech,
            {unten:true,v0:true,v1:true});
        }
      }
      // Der Würfelzug bleibt für die nachfolgenden Bauteile erhalten.
      const wahl = Math.floor(wuerfel() * 4);
      if (fassadenbaukasten || heute) {
        // Ein Traufanschluss über einer echten Wand. Die Rohrposition folgt
        // dem Dachfeld, auch wenn das Gebäude aus zwei Dachkörpern besteht.
        let anschluss: { u: number; vWand: number; vRinne: number; y: number; seite: number; tx:number; tz:number } | undefined;
        let besterWert = -Infinity;
        for (let k = 0; k < p.length - 1; k++) {
          const [ax, az] = p[k], [bx, bz] = p[k + 1];
          const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
          if (l < 2.2 || Math.abs(dx*ux + dz*uz) < .92*l || (heute && k === tuerWand && l < tuerBreite+2.2)) continue;
          const seite = (dz*vx - dx*vz) < 0 ? -1 : 1;
          if (bruch && schadSeite === seite) continue;
          const vRinne = seite < 0 ? aV0 : aV1;
          for (const t of [.46/l, 1 - (halle ? .49248 : .46)/l]) {
            const x = ax + dx*t, z = az + dz*t;
            const u = x*ux + z*uz, vWand = x*vx + z*vz;
            const abstand = (vRinne - vWand)*seite;
            if (abstand < .12 || abstand > (heute ? 1.5 : 1.35)) continue;
            const feld = dachfelder.find(f => u > f.u0 + .13 && u < f.u1 - .13);
            if (!feld) continue;
            const wert = (werkstatt && k===tuerWand ? 5+t : 0) + strassenSeite(dz/l,-dx/l) - .35*abstand + .18*glutHash(x,boden,z);
            if (wert <= besterWert) continue;
            besterWert = wert;
            anschluss = { u, vWand, tx:dx/l, tz:dz/l, vRinne:vRinne+(pfannendach?seite*.075:0), y: feldHoehe(vRinne, feld) + (pfannendach?dick-.10:-.10), seite };
          }
        }
        if (anschluss) {
          const { u, vWand, vRinne, y, seite, tx, tz } = anschluss;
          const rohr = vWand + seite*.13;
          const [sx,,sz] = welt3(u, 0, rohr);
          // Die Fernhülle der Musterhalle läuft ohne Zubehörpuffer.
          const zubehoer = teile ?? (halle ? [] : undefined);
          const fass = zubehoer && bewohntHaus ? regenfass(zubehoer,{ ...anschluss, welt:hu.welt, grund, frei },halle) : undefined;
          if (halle && !teile && fass!==undefined && zubehoer) {
            const [x,y,z]=zubehoer[0].ort, r=halle.fassDurchmesserM/2, h=halle.fassHoeheM/2;
            const blau=new THREE.Color(zubehoer[0].farbe);
            const punkt=(i:number,dy:number):[number,number,number] =>
              [x+r*Math.cos(i*Math.PI/4),y+dy,z+r*Math.sin(i*Math.PI/4)];
            for (let i=0;i<8;i++) {
              const t=(i+.5)*Math.PI/4, mitte:[number,number,number]=[x,y+h,z];
              quadNach(punkt(i,-h),punkt(i+1,-h),punkt(i+1,h),punkt(i,h),blau,[Math.cos(t),0,Math.sin(t)]);
              quadNach(mitte,punkt(i,h),punkt(i+1,h),mitte,RINNE,[0,1,0]);
            }
          }
          const standrohr = wieGebaut && fass === undefined && !dachruine && !reparatur;
          const abgerissen = standrohr && glutHash(sx, 7.31, sz) < HAUSFUSS.standrohr.abgerissen[Math.min(2, Math.floor(stufeJetzt))];
          const rohrBoden = terrain.hoeheAn(sx,sz), { hoeheM: standHoch, radiusM: standRadius } = HAUSFUSS.standrohr;
          if (standrohr) {
            baueFassadenFallrohr(quadNach, welt3, u, [[rohrBoden + standHoch, rohr], [rohrBoden - .12, rohr]], GUSSEISEN, standRadius);
            baueFassadenFallrohr(quadNach, welt3, u, [[rohrBoden + standHoch + .02, rohr], [rohrBoden + standHoch - .08, rohr]], GUSSEISEN, standRadius + .012);
          }
          const fussRohr = standrohr ? rohrBoden + (abgerissen ? standHoch + .5 + .9 * glutHash(sz, 3.17, sx) : standHoch - .04) : fass ?? (dachruine ? y - 1.04 : terrain.hoeheAn(sx,sz) + (reparatur ? .14 : .30));
          if (fussRohr < y - .63) {
            const verlauf: [number, number][] = [[y, vRinne], [y-.18, vRinne], [y-.48, rohr], [fussRohr, rohr]];
            if (!dachruine && !standrohr) verlauf.push([fussRohr-.06, rohr+seite*.15]);
            if (fass!==undefined) verlauf.push([fussRohr-.24,rohr+seite*.20]);
            baueFassadenFallrohr(quadNach, welt3, u, verlauf, blech);
            if (heute) markierePutz(ersteEcke)(welt3(u,y,vWand),[tx,tz],[tz,-tx]);
            for (const hoehe of [y-.57, fussRohr+.21]) if (hoehe < y-.5 && hoehe > fussRohr) {
              kasten(u-.067,u+.067,rohr-.061,rohr+.061,fest(hoehe-.025),fest(hoehe+.025),blech,
                { oben: true, unten: true, u0: true, u1: true, v0: true, v1: true });
              kasten(u-.028,u+.028,Math.min(vWand,rohr),Math.max(vWand,rohr),
                fest(hoehe-.018),fest(hoehe+.018),blech,{ oben: true, unten: true, u0: true, u1: true });
            }
          }
        }
      } else {
        const ecken: [number, number][] = [[minU, minV], [maxU, minV], [maxU, maxV], [minU, maxV]];
        for (let e = 0; e < 4; e++) {
          const [eu, ev] = ecken[(wahl + e) % 4];
          let naechste = Infinity;
          for (let k = 0; k < p.length - 1; k++) {
            const uP = p[k][0] * hu.cos + p[k][1] * hu.sin, vP = -p[k][0] * hu.sin + p[k][1] * hu.cos;
            naechste = Math.min(naechste, Math.hypot(uP - eu, vP - ev));
          }
          if (naechste > 0.6) continue;
          const su = eu === minU ? 1 : -1, sv = ev === minV ? -1 : 1;
          const u0 = eu + su * 0.25 - 0.06, v0 = ev + sv * 0.12 - 0.06;
          const ry = (westDach ? dachY(sv < 0 ? aV0 : aV1,eu) : traufe)-.02;
          kasten(u0, u0 + 0.12, v0, v0 + 0.12, fest(boden), fest(ry - 0.12), blech,
                 { u0: true, u1: true, v0: sv < 0, v1: sv > 0 });
          break;
        }
      }
    }

    /**
     * Schornstein — ein Körper mit Kopf, kein Pfosten.
     *
     * Ein Dach ohne Schornstein liest sich als Modell, eines mit als Haus. Er
     * steht auf einem Drittel der Firstlänge, leicht neben dem First — mittig
     * auf dem First sähe er nach Symmetrieübung aus.
     *
     * ## Was am 27.08.2026 daran falsch war
     *
     * Drei Sachen, und keine davon war die Höhe:
     *
     * 1. **Fester Querschnitt.** 0,84 x 0,84 m auf jedem Haus. Gemessen über
     *    1.805 Gebäude: Schlankheit h/b im Median 1,67, an der Halle mit 21,6 m
     *    Spannweite 2,13. Das ist für sich genommen keine Stange — aber neben
     *    einem 22 m breiten Dach ist ein 84-cm-Klotz ein Streichholz, und neben
     *    einem 6-m-Schuppen ein Turm. Echte Kamine wachsen mit dem Haus.
     * 2. **Kein Kopf.** Ein Kamin ohne überstehende Abdeckplatte ist eine
     *    Säule. Die Platte ist das eine Bauteil, an dem man ihn auf 60 m noch
     *    als Kamin liest — sie bricht die senkrechte Silhouette.
     * 3. **Farbe fast wie das Dach.** `SOCKEL` (#585349) neben `DACH` (#4a4038):
     *    Der Schornstein verschwand in der Dachfläche und war nur dort zu
     *    sehen, wo er gegen den Himmel stand. Verputzte Kamine sind hell.
     *
     * ## Und ein echtes Loch
     *
     * Der Fuß hing an `klein / 2`, die Dachfläche seit D94 an
     * `tiefe / 2 + ueber`. Seit die Neigung von der Spannweite abhängt, laufen
     * die beiden auseinander: Bei **405 von 1.805 Gebäuden** stand der Fuß bis
     * zu 9 cm **über** der Dachunterseite, und unter dem Schornstein war ein
     * Schlitz ins Dach. Der Fuß kommt jetzt aus `dachY` selbst — derselben
     * Funktion, aus der die Haut gebaut wird —, genommen an der firstfernen
     * Kante des Querschnitts, also der tiefsten Stelle unter dem Kamin.
     *
     * Kosten: 18 statt 10 Dreiecke, bei 222 im Median (D84) ein Zuschlag von
     * 3,6 %.
     *
     * Nicht an Garagen und nicht an Bauten unter 4 m Breite: Ein Schornstein auf
     * einem Carport ist schlimmer als keiner.
     */
    if (!garage && klein >= 4 && breite >= 5) {
      // Querschnitt nach Spannweite: 0,60 m am Schuppen, 1,10 m an der Halle.
      // Oberbayerischer Bestand liegt zwischen 0,5 und 1,1 m.
      const sb = Math.min(0.55, Math.max(0.30, klein * 0.035));
      const su = minU + breite * 0.32;
      // Abstand vom First: ein Zehntel der Spannweite, aber nie so wenig, dass
      // der Querschnitt über den First greift.
      const sv = mv - Math.max(sb + 0.25, klein * 0.10);
      // Fuß aus derselben Formel wie die Dachhaut, an der firstfernen Kante.
      const fussY = dachY(sv - sb,su) - 0.15;
      // Kopf: über den First, und der Überstand wächst mit dem Haus mit.
      const kopfY = firstH + 0.55 + Math.min(0.9, klein * 0.030);
      const schaft: [number, number][] = [
        [su - sb, sv - sb], [su + sb, sv - sb], [su + sb, sv + sb], [su - sb, sv + sb],
      ];
      for (let i = 0; i < 4; i++) {
        const [u1, v1] = schaft[i], [u2, v2] = schaft[(i + 1) % 4];
        quad(dachpunkt(u1, fussY, v1), dachpunkt(u2, fussY, v2),
             dachpunkt(u2, kopfY, v2), dachpunkt(u1, kopfY, v1), KAMIN);
      }
      // Abdeckplatte: 11 cm Überstand, 12 cm dick, dunkel gegen den hellen
      // Schaft. Vier Stirnflächen und ein Deckel.
      const kb = sb + 0.11, deckelY = kopfY + 0.12;
      const platte: [number, number][] = [
        [su - kb, sv - kb], [su + kb, sv - kb], [su + kb, sv + kb], [su - kb, sv + kb],
      ];
      for (let i = 0; i < 4; i++) {
        const [u1, v1] = platte[i], [u2, v2] = platte[(i + 1) % 4];
        quad(dachpunkt(u1, kopfY, v1), dachpunkt(u2, kopfY, v2),
             dachpunkt(u2, deckelY, v2), dachpunkt(u1, deckelY, v1), TUER);
      }
      quad(dachpunkt(platte[0][0], deckelY, platte[0][1]), dachpunkt(platte[1][0], deckelY, platte[1][1]),
           dachpunkt(platte[2][0], deckelY, platte[2][1]), dachpunkt(platte[3][0], deckelY, platte[3][1]), TUER);
    }

    /**
     * Balkon unter der Traufe — an einer **echten Wand**, nicht an der Hülle.
     *
     * Nur für Häuser ab zwei Ebenen und ab 6 m Länge; ein Balkon an einer Garage
     * wäre komischer als gar keiner.
     *
     * Ein oberbayerischer Balkon ist ein **Brettbalkon**: senkrechte Bretter mit
     * Lücke, oben ein vorstehender Handlauf, unten eine Fußleiste. Diese drei
     * Teile machen ihn von weitem erkennbar (D84).
     *
     * ## Drei Fehler, die am 26.08.2026 herausgekommen sind
     *
     * Alle drei fielen erst auf, als echte Grundrisse gerendert wurden statt eines
     * Rechtecks — und alle drei sind derselbe Denkfehler: mit der **Hülle**
     * gerechnet, wo die **Wand** gemeint war.
     *
     * **1. Der Balkon spannte von `minU` bis `maxU` bei `v = maxV`.** Das ist die
     * Kante der orientierten Hülle, nicht eine Wand. Bei jedem Grundriss, der kein
     * Rechteck ist, hing er über weite Strecken **frei in der Luft**, ohne Haus
     * dahinter. Jetzt wird die Wand gesucht, an die er gehört: die längste Kante,
     * die annähernd längs der Firstachse läuft und deren Aussenseite nach +V zeigt
     * — geprüft mit einem Punkt 0,4 m davor gegen den Grundriss, nicht geraten.
     *
     * **2. Die Stützen waren 2,2 m lang.** Eine feste Länge, unabhängig davon, wo
     * der Boden liegt: An einem Haus mit drei Ebenen endeten sie 4 m über dem
     * Gelände und hingen als Striche in der Luft. Jetzt gehen sie bis `boden`.
     *
     * **3. Er war tiefer als der Dachüberstand.** Der Überstand ist
     * `min(1.4, klein * 0.16)`, an einem 7-m-Haus also 1,12 m; der Balkon maß
     * 1,1 m plus 0,06 m Handlauf. Er stand damit im Regen, obwohl der Kommentar
     * über dem Dach ausdrücklich sagt, der Überstand sei dafür da, den Schnee vom
     * Balkon zu halten. Jetzt wird die Tiefe auf den Überstand begrenzt, und wo
     * weniger als 0,5 m bleiben, gibt es keinen Balkon.
     */
    if (!modern && !schaulaubeSteht && ebenen >= 2 && Math.max(breite, tiefe) >= 6 && g.fassade?.laube !== 'keine') {
      /** Liegt der Punkt im Grundriss? Der Ring ist geschlossen (letzter = erster). */
      const imGrundriss = (x: number, z: number) => {
        let drin = false;
        for (let i = 0, j = p.length - 2; i < p.length - 1; j = i++) {
          const [xi, zi] = p[i], [xj, zj] = p[j];
          if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) drin = !drin;
        }
        return drin;
      };

      let bU0 = 0, bU1 = 0, bV = 0, beste = 0;
      for (let k = 0; k < p.length - 1; k++) {
        const [ax, az] = p[k], [bx, bz] = p[k + 1];
        const uA = ax * hu.cos + az * hu.sin, vA = -ax * hu.sin + az * hu.cos;
        const uB = bx * hu.cos + bz * hu.sin, vB = -bx * hu.sin + bz * hu.cos;
        const laenge = Math.abs(uB - uA);
        // Nur Kanten, die annähernd längs der Firstachse laufen — an einer
        // Giebelwand hängt kein Brettbalkon.
        if (laenge < 6 || Math.abs(vB - vA) > laenge * 0.3) continue;
        // Zeigt +V hier nach aussen? Ein Punkt 0,4 m davor darf nicht im Haus liegen.
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (imGrundriss(mx - 0.4 * hu.sin, mz + 0.4 * hu.cos)) continue;
        if (laenge <= beste) continue;
        beste = laenge;
        bU0 = Math.min(uA, uB) + 0.3; bU1 = Math.max(uA, uB) - 0.3;
        bV = (vA + vB) / 2;
      }

      const platz = maxV + ueber - 0.15 - bV;
      const tiefeB = Math.min(1.1, platz);
      if (beste > 0 && tiefeB >= 0.5) {
        const y = boden + (ebenen - 1) * geschoss + 0.6;
        const bruest = 0.95;
        const v0 = bV, v1 = bV + tiefeB;
        // Der Balkon liegt an einer Wand, deren Aussenseite nach +V zeigt —
        // alles hier richtet sich also nach +V, nach oben oder nach unten.
        const VOR = richtV(1);
        const LAUBE_DUNKEL = BAUWELT_AN ? SCHALUNG_TOENE[0] : TUER;
        const westLaube = WESTANSCHLUSS_AN && fassadenbaukasten && reparatur;
        const laubeKompakt = laubenDetails || westLaube;
        if (laubeKompakt) {
          const alleSeiten = { oben:true, unten:true, u0:true, u1:true, v0:true, v1:true };
          kasten(bU0,bU1,v0,v1,fest(y-.08),fest(y),LAUBE_DUNKEL,alleSeiten);
          kasten(bU0-.04,bU1+.04,v1-.02,v1+.09,fest(y+.04),fest(y+.16),REFERENZ_HOLZ,alleSeiten);
          const bruchA = bU0 + (bU1 - bU0) * .34, bruchB = bU0 + (bU1 - bU0) * .58;
          const handlauf = (a: number, b: number) => kasten(a,b,v1-.015,v1+.135,fest(y+bruest-.10),fest(y+bruest+.025),REFERENZ_HOLZ,alleSeiten);
          if (bauSchaden === 2) { handlauf(bU0-.06,bruchA); handlauf(bruchB,bU1+.06); }
          else handlauf(bU0-.06,bU1+.06);
          const anzahl = Math.min(48,Math.max(3,Math.round((bU1-bU0)/.24)));
          const halb=(bU1-bU0)/anzahl*.43;
          for(let i=0;i<anzahl;i++) {
            const u=bU0+(bU1-bU0)*(i+.5)/anzahl;
            if (bauSchaden === 2 && u + halb > bruchA && u - halb < bruchB) continue;
            kasten(u-halb,u+halb,v1+.015,v1+.07,fest(y+.14),fest(y+bruest-.10),SCHALUNG_TOENE[(i*2)%5],alleSeiten);
          }
        } else {
          // D305-Gegenprobe: alte Flächen und Brettanzahl unverändert.
          quadNach(welt3(bU0,y,v0),welt3(bU1,y,v0),welt3(bU1,y,v1),welt3(bU0,y,v1),SCHALUNG,OBEN);
          quadNach(welt3(bU0,y-.08,v0),welt3(bU1,y-.08,v0),welt3(bU1,y-.08,v1),welt3(bU0,y-.08,v1),LAUBE_DUNKEL,UNTEN);
          quadNach(welt3(bU0,y+.04,v1),welt3(bU1,y+.04,v1),welt3(bU1,y+.22,v1),welt3(bU0,y+.22,v1),SCHALUNG,VOR);
          quadNach(welt3(bU0,y+bruest-.13,v1+.06),welt3(bU1,y+bruest-.13,v1+.06),welt3(bU1,y+bruest,v1+.06),welt3(bU0,y+bruest,v1+.06),LAUBE_DUNKEL,VOR);
          const bretter=Math.min(16,Math.max(3,Math.round((bU1-bU0)/.42)));
          const bb=(bU1-bU0)/bretter*(BAUWELT_AN ? 0.86 : 0.55);
          for(let i=0;i<bretter;i++) {
            const u=bU0+(bU1-bU0)*(i+.5)/bretter;
            quadNach(welt3(u-bb/2,y+.2,v1+.01),welt3(u+bb/2,y+.2,v1+.01),welt3(u+bb/2,y+bruest-.12,v1+.01),welt3(u-bb/2,y+bruest-.12,v1+.01),SCHALUNG_TOENE[(i*2)%5],VOR);
          }
        }
        // Zwei Stützen bis zum Boden — ohne sie schwebt der Balkon, mit fester
        // Länge hängen sie in der Luft.
        if (BAUWELT_AN) {
          /**
           * D292: Die Laube des Inntaler Hofs ruht auf Konsolen — den vorstehenden Köpfen der Deckenbalken des
           * Blockbaus —, nicht auf Stützen bis zum Boden; die standen wie ein Gerüst vor der Wand. Alle ~1,6 m ein
           * Balkenkopf von der Wand bis unter die Vorderkante.
           */
          const koepfe = Math.max(2, Math.round((bU1 - bU0) / 1.6) + 1);
          for (let i = 0; i < koepfe; i++) {
            const u = bU0 + 0.1 + (bU1 - bU0 - 0.2) * i / (koepfe - 1);
            kasten(u - 0.08, u + 0.08, v0 - 0.02, v1 - 0.04, fest(y - 0.3), fest(y - 0.08), SCHALUNG_TOENE[0],
                   { unten: true, u0: true, u1: true, v1: true });
          }
        } else {
          for (const u of [bU0 + 0.35, bU1 - 0.35]) {
            kasten(u - 0.07, u + 0.07, v1 - 0.19, v1 - 0.05, fest(boden), fest(y), TUER,
                   { u0: true, u1: true, v1: true });
          }
        }
        /**
         * Eckpfosten und Geranienkasten (D119). Die Pfosten schliessen die
         * Brüstung an den Enden — ohne sie endet das Brett in der Luft. Der
         * Kasten hängt aussen am Handlauf über die ganze Länge; der Balkon ist
         * im Bestand der Ort, an dem die Geranien hängen, nicht das Fenster.
         */
        for (const u of [bU0, bU1]) {
          kasten(u - 0.06, u + 0.06, v1 - 0.06, v1 + 0.08, fest(y), fest(y + bruest + 0.06), LAUBE_DUNKEL,
                 { oben: true, u0: true, u1: true, v1: true, unten:laubeKompakt, v0:laubeKompakt });
        }
        // D289: Blumen nur an bewohnten Häusern — an verlassenen hingen sonst frische Geranien am morschen Balkon.
        if (wohnhaus && (!BAUWELT_AN || stufeJetzt === 0)) {
          const ky = y + bruest - 0.42;
          if (laubeKompakt) {
            const span=bU1-bU0-.30;
            const anzahl=westLaube ? Math.max(2,Math.min(4,Math.round(span/3.7)))
              : Math.max(3,Math.min(5,Math.floor(span/1.35)));
            const erde=KASTEN.clone().multiplyScalar(.28);
            const ausgabe: HausQuad = (a,b,c,d,farbe,n) => {
              quadNach(welt3(a[0],a[1],a[2]),welt3(b[0],b[1],b[2]),welt3(c[0],c[1],c[2]),welt3(d[0],d[1],d[2]),farbe,
                [n[0]*hu.cos-n[2]*hu.sin,n[1],n[0]*hu.sin+n[2]*hu.cos]);
            };
            const [sx,sz]=hu.welt((bU0+bU1)/2,v1);
            const seed=Math.floor(glutHash(sx,y,sz)*4294967295);
            if (westLaube) {
              const laub=LAUB.clone().lerp(new THREE.Color('#766e45'),.33).multiplyScalar(.82);
              const halter=RINNE.clone().multiplyScalar(.54);
              const feld=span/anzahl;
              for(let i=0;i<anzahl;i++) {
                // Vorgehängte Kästen mit Lücken. Die Rückwand berührt die Brüstung,
                // die Haken tragen den Kasten unterhalb des Handlaufs.
                const mitte=bU0+.15+feld*(i+.5+(glutHash(sx+i*1.9,y,sz)-.5)*.23);
                const breite=Math.min(feld-.32,.62+glutHash(sx,y+i*1.7,sz)*.36);
                baueLaubenkasten(ausgabe,mitte,ky+.22,v1+.302,breite,seed+i*7919,
                  {holz:REFERENZ_HOLZ,laub,erde,halter});
              }
            } else {
              const breite=Math.min(1.05,span/anzahl-.24);
              for(let i=0;i<anzahl;i++) baueLaubenkasten(ausgabe,bU0+.15+span*(i+.5)/anzahl,ky+.22,v1+.32,breite,seed+i*7919,
                {holz:REFERENZ_HOLZ,laub:LAUB,bluete:GERANIE,erde});
            }
            // Gleicher Würfelverbrauch wie das frühere 0,7m-Blütenband: Holzstapel usw. bleiben erhalten.
            const gU0=bU0+.12, gU1=bU1-.12;
            const seg=Math.max(2,Math.round((gU1-gU0)/.7));
            for(let i=0;i<seg;i++)wuerfel();
          } else {
            kasten(bU0 + 0.15, bU1 - 0.15, v1 + 0.08, v1 + 0.30, fest(ky), fest(ky + 0.22), KASTEN,
                 { unten: true, u0: true, u1: true, v1: true });
          // Blüten in Segmenten von 0,7 m, rot und Laub im Wechsel — ein
          // durchgehender roter Balken war das Erste, was im Bild stand, und
          // las sich als Markise, nicht als Blumen.
          const gU0 = bU0 + 0.12, gU1 = bU1 - 0.12;
          const seg = Math.max(2, Math.round((gU1 - gU0) / 0.7));
          kasten(gU0, gU1, v1 + 0.06, v1 + 0.34, fest(ky + 0.18), fest(ky + 0.36), LAUB, { oben: true, u0: true, u1: true });
          for (let i = 0; i < seg; i++) {
            const a0 = gU0 + (gU1 - gU0) * i / seg, a1 = gU0 + (gU1 - gU0) * (i + 1) / seg;
            const rot = wuerfel() < 0.6;
            kasten(a0, a1, v1 + 0.06, v1 + 0.36, fest(ky + 0.18), fest(ky + (rot ? 0.42 : 0.34)),
                   rot ? GERANIE : LAUB, { v1: true, oben: rot });
          }
          }
        }
      }
    }

    /**
     * Holzstapel an der Giebelwand (D119) — an jedem zweiten Wohnhaus ab 7 m.
     *
     * Ein Haus, an dem etwas lehnt, ist bewohnt. Der Stapel steht an einer
     * Giebelwand, die es wirklich gibt: gesucht wird eine Grundrisskante, die
     * auf einem Hüllenende liegt (beide Enden innerhalb 0,3 m von `minU` oder
     * `maxU`); ohne so eine Kante gibt es keinen Stapel. Zwei Meter lang,
     * 0,5 m tief, 1,3 m hoch; die Stirn in fünf Lagen mit wechselndem Ton,
     * denn ein Stapel in einer Farbe ist ein Klotz. Auf dem Gelände am Ort
     * des Stapels, nicht auf `boden` — die Giebelseite kann einen halben
     * Meter höher liegen als der tiefste Punkt der Wandlinie.
     */
    if (wohnhaus && breite >= 7 && wuerfel() < (heute ? dorf.brennholz : .5) && bauSchaden === 0 && (!heute || bewohntHaus)) {
      let beste: { u: number; vm: number; s: number } | null = null;
      for (let k = 0; k < p.length - 1; k++) {
        if ((westDach || heute) && k === tuerWand) continue;
        const uA = p[k][0] * hu.cos + p[k][1] * hu.sin, vA = -p[k][0] * hu.sin + p[k][1] * hu.cos;
        const uB = p[k + 1][0] * hu.cos + p[k + 1][1] * hu.sin, vB = -p[k + 1][0] * hu.sin + p[k + 1][1] * hu.cos;
        if (Math.abs(vB - vA) < 2.6) continue;
        for (const [ende, s] of [[minU, -1], [maxU, 1]] as const) {
          if (Math.abs(uA - ende) < 0.3 && Math.abs(uB - ende) < 0.3) beste = { u: ende, vm: (vA + vB) / 2, s };
        }
      }
      if (beste) {
        const { u, vm, s } = beste;
        const u0 = Math.min(u + s * 0.08, u + s * 0.58), u1 = Math.max(u + s * 0.08, u + s * 0.58);
        const [sx, sz] = hu.welt((u0 + u1) / 2, vm);
        const fussY = (heute ? grund : terrain.hoeheAn)(sx, sz) - 0.08, kopfY = fussY + 1.2;
        if (heute && [u0,u1].some(a => [-1,0,1].some(b => {
          const [x,z] = hu.welt(a,vm+b);
          return !frei(x,z) || Math.abs(grund(x,z)-fussY-.08) > .075;
        }))) { faerbeFassade(g.fassade, ersteEcke); continue; }
        // Die Stirn als Raster aus Scheitholz-Enden: fuenf Lagen, sieben Scheite,
        // jedes Feld in einem der drei Toene, Nachbarn nie gleich. Fuenf
        // durchgehende Lagen (erster Stand) lasen sich als heller Kasten (D119);
        // erst das Raster macht aus dem Kasten einen Stapel. 70 statt 10 Dreiecke.
        const lagen = 5, scheite = 7, lh = (kopfY - fussY) / lagen, sb = 2.0 / scheite;
        const aussenU = s > 0 ? 'u1' : 'u0';
        let ton = 0;
        for (let l = 0; l < lagen; l++) {
          for (let c = 0; c < scheite; c++) {
            ton = (ton + 1 + Math.floor(wuerfel() * 2)) % 3;
            kasten(u0, u1, vm - 1.0 + c * sb, vm - 1.0 + (c + 1) * sb, fest(fussY + l * lh), fest(fussY + (l + 1) * lh),
                   BRENNHOLZ_TOENE[ton], { [aussenU]: true });
          }
        }
        kasten(u0, u1, vm - 1.0, vm + 1.0, fest(fussY), fest(kopfY), BRENNHOLZ_TOENE[0], { oben: true, v0: true, v1: true });
      }
    }

    faerbeFassade(g.fassade, ersteEcke);
  }

  if (!positionen.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positionen, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  geo.setAttribute('glut', new THREE.Float32BufferAttribute(glut, 1));
  geo.setAttribute('rolle', new THREE.Float32BufferAttribute(rollen, 1));
  geo.setAttribute('zustand', new THREE.Float32BufferAttribute(zustand, 2));
  if (HAUSFRONT_AN || DORFHEUTE_AN) geo.setAttribute('raumUv', new THREE.Float32BufferAttribute(raumUv, 3));
  // Die Texturprojektion benutzt die Wandnormale und Weltkoordinaten. Erst die
  // fertig berechnete Normale runden: im Float32-Positionspuffer können schmale
  // koplanare Wandfelder in 2 km Entfernung schon verschiedene Richtungen liefern.
  const normalen = new Float32Array(positionen.length);
  for (let i = 0; i < positionen.length; i += 9) {
    const ax = positionen[i+3] - positionen[i], ay = positionen[i+4] - positionen[i+1], az = positionen[i+5] - positionen[i+2];
    const bx = positionen[i+6] - positionen[i], by = positionen[i+7] - positionen[i+1], bz = positionen[i+8] - positionen[i+2];
    const nx = ay*bz-az*by, ny = az*bx-ax*bz, nz = ax*by-ay*bx;
    const laenge = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1;
    const x = nx/laenge, y = ny/laenge, z = nz/laenge;
    for (let j = i; j < i+9; j += 3) {
      normalen[j] = x;
      normalen[j+1] = y;
      normalen[j+2] = z;
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normalen, 3));
  const ebenen = new Float32Array(positionen.length);
  for (const { ab, bis, nx, nz, d } of laibungen) for (let j = ab; j < bis; j += 3) {
    ebenen[j] = nx; ebenen[j+1] = nz; ebenen[j+2] = d;
  }
  if (ablaeufe) for (const { ab, bis, u, y, art } of ablaeufe) for (let j = ab; j < bis; j += 3) {
    ebenen[j] = u; ebenen[j+1] = y; ebenen[j+2] = art;
  }
  geo.setAttribute('laibung', new THREE.BufferAttribute(ebenen, 3));
  if (feinteile.length) geo.userData.feinteile = feinteile;
  return geo;
}
