/**
 * BRACHLAND — Terrain-Detail: LOD-Kacheln und prozedurale Mikrorelief
 *
 * Das Problem, das 1:1-Maßstab freigelegt hat: EU-DEM liefert Stützpunkte alle 25 m.
 * Aus 6 m Kameraabstand steht der Spieler damit auf einer einzigen großen Fläche.
 *
 * Zwei Antworten, beide nötig:
 *   1. Zwischen den DEM-Stützpunkten wird bilinear interpoliert und mit
 *      deterministischem Rauschen aufgebrochen — Detail unterhalb der Datenauflösung.
 *   2. Das Terrain wird in Kacheln zerlegt, deren Dichte von der Kameraentfernung
 *      abhängt. Nah fein, fern grob.
 *
 * Das Rauschen erfindet Gelände, das es real nicht gibt. Zulässig, weil es die
 * Großform nicht verändert (Amplitude < 1,2 m) — der Wiedererkennungseffekt hängt
 * an Flusslauf, Kamm und Terrasse, nicht an Bodenwellen.
 */
import { boeschungsmaske } from './boeschung.js';
import { BACHFEIN } from '../spiel/bachfein.js';
import * as THREE from 'three';
import type { Weltdaten, Biom } from './osm.js';
import type { Nahhoehen } from '../data/schema.js';
import { MASSSTAB, BIOM_FARBE } from './terrain.js';
import type { Aufsatzboden } from './terrain.js';
import { TERRASSEN, terrassiere, gesperrt, type Terrasse } from './bauwerke.js';
import { baueWasserfeld } from './wasserfeld.js';
import { baueWiesenrelief } from './wiesenrelief.js';
import { DORFWIESE_AN, dorfwiesenAnteil } from './dorfwiese.js';
import { baueWeltplanum, type Hausplanum } from './hausplanum.js';
import { baueBachbett, type Bachstueck } from './bachbett.js';
import { armpegel, baueWehrbett } from './wehrbett.js';
import { kiesanteil, ufergras } from './wehrumgebung.js';
import { BAUWERKE } from './bauwerke.js';
import { baueStaubecken, mitWehr, type Beckenplan, type Staubecken, type Wehrprofil } from './staubecken.js';
import beckenplan from '../../content/staubecken.json';
import oental from '../../content/regions/oental.json';
import { krautaufgabe, krautbestand, offeneErde } from './hofkraut.js';
import { grasflaeche, halmmittel, grundduerre, talduerre, reliefduerre } from './grasfluss.js';
import { HOFKRAUT_AN, HOFNARBE_AN, WELTLOOK_AN, HOFFERNE_AN, STAUBECKEN_AN, GROSSER_WELS, FLUT_AN, WEHRBAU_AN, WEHRZIEL_AN, WEHRBETT_AN, HAUSPLANUM_AN, UFER_GRUEN, BETT_QUER, FLUR_GRUEN } from './echt.js';

/** Kachelkantenlänge in Metern. */
export const KACHEL = 64;

/** Auflösungsstufen: Abstand bis, Vertexabstand in Metern. */
export const LOD_STUFEN = [
  { bisMeter: 90,   schritt: 2 },
  { bisMeter: 220,  schritt: 4 },
  { bisMeter: 420,  schritt: 8 },
  { bisMeter: 900,  schritt: 16 },
  { bisMeter: Infinity, schritt: 32 },
] as const;

// ------------------------------------------------------------- Rauschen

/** Deterministisches Wertrauschen — gleicher Punkt ergibt immer denselben Wert. */
function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const glaetten = (t: number) => t * t * (3 - 2 * t);

function wertrauschen(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = glaetten(x - xi), yf = glaetten(y - yi);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a * (1 - xf) + b * xf) * (1 - yf) + (c * (1 - xf) + d * xf) * yf;
}

/** Mehrere Oktaven — grobe Wellen plus feine Unebenheit. */
export function mikrorelief(x: number, z: number): number {
  let summe = 0, amplitude = 1, frequenz = 1 / 26, norm = 0;
  for (let o = 0; o < 4; o++) {
    summe += (wertrauschen(x * frequenz, z * frequenz) - 0.5) * amplitude;
    norm += amplitude;
    amplitude *= 0.45;
    frequenz *= 2.3;
  }
  return summe / norm;
}

// -------------------------------------------------- Höhe mit Zwischenwerten

/** Lokaler Bodenabtrag in Metern. Das Feinraster teilt eine 2-m-Nahzelle achtfach. */
export interface Feinrelief {
  umfasst(x: number, z: number, rand: number): boolean;
  versatz(x: number, z: number): number;
}
const RELIEF_TEILE = 8;
export const FELDWEG_TEILE = 4;
export interface HoehenFeld {
  /** D1721. Nur bei vollständigem Vorlagenhaus (`musterhausRunde`). */
  hausboden?: (material: THREE.MeshStandardMaterial) => void;
  haussaum?: (x: number, z: number) => boolean;
  hausweg?: (x: number, z: number) => boolean;
  /** Historische Standortneigung der regionalen Aussaat. Lokale Bodenarbeit
   * darf den gemeinsamen Zufallsstrom späterer Vegetationszellen nicht verschieben. */
  bestandshoehe?: (x: number, z: number) => number;
  /** Zusatzhöhe an den Geländeecken, für den flächengenauen Halmkontakt der Wiese. */
  wiesenrelief?: (x: number, z: number) => number;
  /** Talflur wie bei der Horstwahl im Grasteppich. */
  wiesenTal?: boolean;
  /** Nur für das Fernbild der Wiese. -1 gesperrt, 0 gemäht, 1 aufgegeben. */
  wiesenNutzung?: (x: number, z: number) => number;
  wildbach?: import('./wildbach.js').Wildbach;
  /** `folge` (D1081) liefert feinere Teilstücke für ein Bandstück; leer heißt verrohrt. */
  bachbett?: ReturnType<typeof baueBachbett> & { folge?(ax: number, az: number, bx: number, bz: number): Bachstueck[] | undefined };
  wehrbett?: Omit<NonNullable<ReturnType<typeof baueWehrbett>>, 'profil'> & { profil(x: number, z: number): Wehrprofil | undefined };
  /** D1028 (`?staubecken=0` schaltet es aus): gestautes Becken zwischen den Bacharmen; `hoehe`, `wasserTiefe`, `nass` und `wehrbett` enthalten es schon. */
  staubecken?: Staubecken & { /** Das Feld ohne Becken, wie es beim Einhängen stand. */ ohne: HoehenFeld };
  /** D1847: Die Lage der Holzlücken bezieht sich auf den Stau vor der Kiesablagerung. */
  vorKies?: HoehenFeld;
  uferVersatz?: (x: number, z: number) => number;
  /** D740: Bauplätze, die `hoehe` schon enthält — liefert dem Hausbau die Fussbodenhöhe. */
  hausplanum?: Hausplanum;
  feinrelief?: Feinrelief;
  feldwegrelief?: Feinrelief;
  trittweg?: import('./hoftrittweg.js').Hoftrittweg;
  /**
   * Höhe der **Geländeoberfläche** an beliebiger Weltposition, inkl. Interpolation,
   * Mikrorelief und **ausgeschnittenem Gewässerbett**.
   *
   * Das Bett ist neu und war der eigentliche Grund, warum Wasser sich nicht wie
   * Wasser anfühlte: Das Wasserband lag 30 cm **über** dem Gelände. Es gab keine
   * Mulde, also konnte man auch nicht einsinken — man lief über eine blaue Platte.
   *
   * Weil alles, was aufsitzt, aus dieser einen Funktion liest (D20), sinkt die
   * Figur jetzt von selbst ein: Sie folgt dem Boden, und der Boden geht hinunter.
   */
  hoehe: (x: number, z: number) => number;
  /**
   * Wassertiefe an einer Position, 0 heißt trocken.
   *
   * Der Wasserspiegel ist `hoehe(x,z) + wasserTiefe(x,z)` — also die Höhe, die das
   * Gelände ohne Bett hätte. Eine zweite gespeicherte Höhe wäre Drift; abgeleitet
   * kann sie nicht auseinanderlaufen.
   */
  wasserTiefe: (x: number, z: number) => number;
  /** Nässe des Uferbodens 0–1 (D239), als Vertex-Attribut `nass` an den Kacheln. */
  nass: (x: number, z: number) => number;
  /** D1788: Hier steht das Gras am See ungemäht, 0–1, und so hoch. Fehlt überall sonst. */
  hochgras?: { an: (x: number, z: number) => number; hoch: number };
  /** Stehende Gewässer als Polygone in Weltkoordinaten — für die Wasserfläche. */
  teiche: ReturnType<typeof baueWasserfeld>['teiche'];
  biom: (x: number, z: number) => Biom;
  /**
   * Bodenfarbe an beliebiger Stelle — die vier Nachbarzellen des Biomrasters
   * **weich gemischt**, nicht die nächstgelegene genommen (D162).
   *
   * `biom()` rundet auf die nächste Rasterzelle. Das reicht, um zu wissen, was
   * dort wächst; als Farbquelle erzeugt es ein Schachbrett: Das Biomraster ist
   * 10,4 m grob, die Geländekachel tastet es je Zelle **einmal in der Mitte** ab,
   * und die Kachelzelle ist je nach LOD 2 bis 32 m gross — die Biomkante wird
   * also zweimal auf ein Raster gequantelt und liegt am Ende als Treppe auf dem
   * Hang. Gemessen: der Farbsprung an einer Kante **mit** Biomwechsel ist mit
   * 0,067 in Leuchtdichte **zehnmal** so gross wie ohne (0,0065), und solche
   * Kanten machen je nach Stufe 2 bis 20 % aus.
   *
   * Die Gewichte laufen durch `glaetten`: innen bleibt das Biom rein, der
   * Übergang liegt in der Mitte zwischen zwei Zellen. Eine Wiese sieht damit
   * weiter wie eine Wiese aus, nur ihr Rand ist ein Saum statt einer Treppe.
   */
  bodenfarbe: (x: number, z: number, ziel: THREE.Color) => THREE.Color;
  breiteMeter: number;
  tiefeMeter: number;
}

/**
 * Biompalette einmal als `THREE.Color`. `farbe.set('#73865d')` parst bei jedem
 * Aufruf eine Zeichenkette — pro Kachel sind das seit D162 tausende Aufrufe.
 */
const BIOM_TON: Record<Biom, THREE.Color> = Object.fromEntries(
  Object.entries(BIOM_FARBE).map(([b, f]) => [b, new THREE.Color(f)]),
) as Record<Biom, THREE.Color>;

const METER_JE_GRAD = 111_320;

/**
 * Terrassen (ADR-0006, Stufe 2): Scheiben im Hang, die ein Bauwerk aus der Blender-Szene ebnet.
 * Vorgabe ist das Register — jeder Aufrufer (Szene, Geometrie-Tor, Checks) bekommt denselben Boden,
 * ohne die Liste zu kennen. Die Zielhoehe je Terrasse ist die Gelaendehoehe an ihrer Mitte **ohne**
 * Terrasse, einmal gerechnet — so hat es auch der Szenenbau gemacht (`bodenhoehe` vor `terrasse`).
 */
export function baueHoehenfeld(
  welt: Weltdaten, mikroStaerke = 1.1, terrassen: readonly Terrasse[] = TERRASSEN, nahhoehen?: Nahhoehen, mitWiesenrelief = true,
  /** Die Wehrprobe spielt beide Wasserstände im selben Prozess. */ flutAn = FLUT_AN,
): HoehenFeld {
  const [sued, west, nord, ost] = welt.bbox;
  const n = welt.aufloesung;
  const mittelLat = (sued + nord) / 2;
  const breiteMeter = (ost - west) * METER_JE_GRAD * Math.cos(mittelLat * Math.PI / 180) / MASSSTAB.stauchung;
  const tiefeMeter  = (nord - sued) * METER_JE_GRAD / MASSSTAB.stauchung;

  const gueltig = welt.hoehen.flat().filter(h => !Number.isNaN(h));
  const mittel = gueltig.reduce((a, b) => a + b, 0) / Math.max(1, gueltig.length);
  const H = welt.hoehen.map(z => z.map(x => (Number.isNaN(x) ? mittel : x)));
  const nah = nahhoehen && liesNahhoehen(nahhoehen, welt.hoeheMin);

  const roh = (i: number, j: number) =>
    (H[Math.max(0, Math.min(n - 1, i))][Math.max(0, Math.min(n - 1, j))] - welt.hoeheMin)
    * MASSSTAB.ueberhoehung / MASSSTAB.stauchung;

  // Wasser braucht die Ausdehnung, die hier gerade berechnet wurde — deshalb hier
  // und nicht in der Szene. Ein zweites Wasserfeld an anderer Stelle wäre die Art
  // von Doppelung, an der schon die Höhenquellen einmal auseinandergelaufen sind.
  const wasser = baueWasserfeld(welt, breiteMeter, tiefeMeter);

  const wiesenrelief = mikroStaerke !== 0 && mitWiesenrelief
    ? baueWiesenrelief(welt, breiteMeter, tiefeMeter, LOD_STUFEN[0].schritt, wasser, terrassen, wertrauschen)
    : undefined;

  /** Anstieg der abgestochenen Böschung je Meter vom Ufer weg (D263). */
  const BOESCHUNG = 0.6;
  /** Gelände vor dem Bachbett: DEM bilinear plus Mikrorelief. */
  const flaeche = (x: number, z: number, mitWiese: boolean): number => {
    // Rasterkoordinate mit Nachkommaanteil
    const fj = (x / breiteMeter + 0.5) * (n - 1);
    const fi = (z / tiefeMeter + 0.5) * (n - 1);
    const j0 = Math.floor(fj), i0 = Math.floor(fi);
    /**
     * **Bilinear, und zwar wirklich** — die Gewichte liefen bis D162 durch
     * `glaetten`.
     *
     * Smoothstep hat an beiden Enden **Steigung null**. Auf einem gleichmässigen
     * Hang heisst das: An jeder DEM-Rasterlinie liegt eine waagerechte Terrasse,
     * das ganze Gefälle steckt in der Zellmitte. Gemessen auf 100 m Querschnitt
     * bei z = 268, ohne Mikrorelief: Die Steigung schwankte zwischen **0,003 an
     * der Rasterlinie und 0,54 dazwischen** — Faktor 180 auf einem Hang, der
     * gleichmässig ist. Das war das Karo, das auf jedem Hang der Region lag; der
     * Kommentar an dieser Stelle sagte die ganze Zeit „bilinear", und genau das
     * war es wegen `glaetten` eben nicht.
     *
     * Vier Ursachen wurden vorher einzeln ausgeschlossen, jede mit eigenem Bild:
     * Streuschicht (`?aus=gras`), Umgebungsverdeckung (`?ao=0`), Flat Shading
     * (`?bodenglatt=1`) und die Biomfarben. Keine war es. Auch das Mikrorelief
     * nicht (`?mikro=0`) — die Form kam aus der Interpolation selbst.
     *
     * **Catmull-Rom geprüft und verworfen.** Bikubisch mit Begrenzer entfernt das
     * Karo genauso, kostet aber 454 ns statt 38 ns je Abfrage (14-fach) und im
     * Browser 4,6 s statt 4,1 s Ladezeit. Der Grund, den es hätte — Facetten an
     * den Zellkanten — ist im Bild nicht auffindbar: Mikrorelief und das
     * Pixelrauschen in `bodenmaterial.ts` decken sie. 0,5 s für einen
     * Unterschied, den man nicht sieht, bei 5 s Ladezeitbudget.
     *
     * **Preis:** Die Welt ist eine andere — Höhe im Mittel 0,22 m, im Extrem
     * 4,79 m verschoben, an den Referenzorten 0,23 m (Felsmulde) und 0,29 m
     * (Stauwehr). Deshalb gehören Szenenexport und Bildtor-Grundlegung in
     * denselben Commit; die Blender-Referenzen von ADR-0006 stehen sonst auf
     * einem Gelände, das es nicht mehr gibt.
     */
    const tx = fj - j0, tz = fi - i0;
    const h00 = roh(i0, j0), h10 = roh(i0, j0 + 1);
    const h01 = roh(i0 + 1, j0), h11 = roh(i0 + 1, j0 + 1);
    const basis = (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;

    // Grobe Hangunruhe richtet sich nach der DEM-Neigung. Auf offenem Grasland
    // kommen die kleineren modellierten Rücken und Senken auf demselben Bodennetz hinzu.
    const neigung = Math.min(1, (Math.abs(h10 - h00) + Math.abs(h01 - h00)) / 12);
    const staerke = mikroStaerke * (0.45 + 0.85 * neigung);
    const grob = basis + mikrorelief(x, z) * staerke + (mitWiese && wiesenrelief ? wiesenrelief(x, z) * (mikroStaerke / 1.1) : 0);
    return nah ? nah(x, z, grob) : grob;
  };
  const rohHoehe = (x: number, z: number, mitWiese: boolean): number => {
    // Das Bett wird abgezogen, nicht dazugerechnet: Der Wasserspiegel bleibt dort,
    // wo das Gelände vorher war, und die Sohle geht darunter. Andersherum stünde
    // das Wasser als Wall in der Landschaft.
    const t = wasser.tiefeAn(x, z);
    const oben = flaeche(x, z, mitWiese);
    if (!BETT_QUER) return oben - t;
    /**
     * D263 (`?bett=1` / `?echt=1`): Querbett — die hohe Böschung wird abgestochen.
     *
     * Das Wasserband liegt quer waagerecht auf dem **tieferen** Ufer (`baender.ts`, `liegendesBand`),
     * Gelände und Sohle folgten aber dem Querhang. Am Wehr stand nasser Boden 0,44 m über dem
     * Spiegel (D255) — der dunkle Keil. Eine Absenkung nur im Bett reicht nicht: Das Bett ist 4 m
     * breit, das Netz hat 2 m Eckabstand, die Ecke auf der hohen Uferkante bleibt oben und zieht das
     * Dreieck mit (gemessen 12.11.2026: 0,44 → 0,52 m). Deshalb:
     * - Spiegel wie das Band: tiefere der beiden Uferkanten (Mittellinie ± halbe Breite, quer).
     * - Im Bett: Sohle höchstens Spiegel minus Tiefe.
     * - Ausserhalb bis `BETT_QUER` m: Böschung steigt vom Spiegel mit `BOESCHUNG` (Anstieg je Meter);
     *   wo das Gelände tiefer liegt, bleibt es.
     * Längs des Bachs ändert sich nichts. Waten, Kollision und Kacheln lesen dieselbe Höhe.
     */
    const q = wasser.querAn(x, z, BETT_QUER);
    if (!q) return oben - t;
    const spiegel = Math.min(
      flaeche(q.mx + q.nx * q.halbe, q.mz + q.nz * q.halbe, mitWiese),
      flaeche(q.mx - q.nx * q.halbe, q.mz - q.nz * q.halbe, mitWiese));
    const draussen = Math.max(0, q.abstand - q.halbe);
    return Math.min(oben, spiegel + draussen * BOESCHUNG) - t;
  };
  // Terrassen: erst hier, damit `roh` die Zielhoehe liefert, bevor sie selbst terrassiert wuerde.
  const zielhoehen = terrassen.map(t => rohHoehe(t.x, t.z, false));
  const mitTerrassen = (x: number, z: number, mitWiese: boolean): number => {
    let h = rohHoehe(x, z, mitWiese);
    for (let i = 0; i < terrassen.length; i++) h = terrassiere(h, x, z, terrassen[i], zielhoehen[i]);
    return h;
  };
  const hoehe = (x: number, z: number) => mitTerrassen(x, z, true);
  const bestandshoehe = wiesenrelief ? (x: number, z: number) => mitTerrassen(x, z, false) : undefined;

  const biom = (x: number, z: number): Biom => {
    const j = Math.max(0, Math.min(n - 1, Math.round((x / breiteMeter + 0.5) * (n - 1))));
    const i = Math.max(0, Math.min(n - 1, Math.round((z / tiefeMeter + 0.5) * (n - 1))));
    const b = welt.biome[i][j];
    // `?ufer=1`/`?echt=1` (echt.ts): der Bachstempel macht ~10 m breite `wasser`-Zellen; trocken
    // ist das Ufer, und Ufer ist bewachsen. Wo Wasser steht, bleibt es Wasser.
    if (FLUR_GRUEN && (b === 'industrie' || b === 'siedlung') && gesperrt(x, z, 'haeuser')) return 'wiese';
    return UFER_GRUEN && b === 'wasser' && wasser.tiefeAn(x, z) <= 0.02 ? 'wiese' : b;
  };
  /** Farbe einer Rasterecke; mit `UFER_GRUEN` trägt das gestempelte Ufer Wiesenton statt Schlamm. */
  const ton = (b: Biom) => BIOM_TON[UFER_GRUEN && b === 'wasser' ? 'wiese' : b];

  // Siehe `HoehenFeld.bodenfarbe` — dieselbe Rasterkoordinate wie `rohHoehe`,
  // nur dass hier vier Farben gemischt werden statt vier Höhen.
  const klemm = (v: number) => Math.max(0, Math.min(n - 1, v));
  const bodenfarbe = (x: number, z: number, ziel: THREE.Color): THREE.Color => {
    const fj = klemm((x / breiteMeter + 0.5) * (n - 1));
    const fi = klemm((z / tiefeMeter + 0.5) * (n - 1));
    const j0 = Math.floor(fj), i0 = Math.floor(fi);
    const j1 = Math.min(n - 1, j0 + 1), i1 = Math.min(n - 1, i0 + 1);
    const tx = glaetten(fj - j0), tz = glaetten(fi - i0);
    // D267: Ecken im Freihaltekreis eines Bauwerks — Industrie/Siedlung als Wiese (`FLUR_GRUEN`).
    const eckeX = (j: number) => (j / (n - 1) - 0.5) * breiteMeter, eckeZ = (i: number) => (i / (n - 1) - 0.5) * tiefeMeter;
    const flur = (b: Biom, i: number, j: number): Biom =>
      FLUR_GRUEN && (b === 'industrie' || b === 'siedlung') && gesperrt(eckeX(j), eckeZ(i), 'haeuser') ? 'wiese' : b;
    const a = ton(flur(welt.biome[i0][j0], i0, j0)), b = ton(flur(welt.biome[i0][j1], i0, j1));
    const c = ton(flur(welt.biome[i1][j0], i1, j0)), d = ton(flur(welt.biome[i1][j1], i1, j1));
    return ziel.setRGB(
      (a.r * (1 - tx) + b.r * tx) * (1 - tz) + (c.r * (1 - tx) + d.r * tx) * tz,
      (a.g * (1 - tx) + b.g * tx) * (1 - tz) + (c.g * (1 - tx) + d.g * tx) * tz,
      (a.b * (1 - tx) + b.b * tx) * (1 - tz) + (c.b * (1 - tx) + d.b * tx) * tz,
      THREE.LinearSRGBColorSpace,
    );
  };

  const feld: HoehenFeld = {
    hoehe, biom, bodenfarbe, breiteMeter, tiefeMeter, wiesenrelief, bestandshoehe,
    wasserTiefe: wasser.tiefeAn, nass: wasser.nasseAn, teiche: wasser.teiche,
  };
  // D1635. Der Grünanteil aktiviert im vorhandenen Bodenmaterial die
  // D1461-Streu über dem dunklen Erdscan. Das Biom bleibt Siedlung.
  if (DORFWIESE_AN) feld.bodenfarbe = (x, z, ziel) => {
    bodenfarbe(x, z, ziel);
    const anteil = dorfwiesenAnteil(x, z);
    if (anteil && biom(x, z) === 'siedlung') {
      const frei = THREE.MathUtils.smoothstep(feld.hausplanum?.wandabstand(x, z) ?? Infinity, .7, 2.2);
      ziel.lerp(BIOM_TON.wiese, anteil * frei);
    }
    return ziel;
  };
  for (const teich of feld.teiche) {
    teich.spiegel = Math.min(...teich.punkte.map(([x,z]) => spiegelAufFlaeche(feld,x,z)));
  }
  feld.wasserTiefe = (x,z) => wasser.tiefeAn(x,z,hoehe);
  if (WEHRBETT_AN && BAUWERKE.some(b=>b.name==='stauwehr')) {
    const bett = feld.wehrbett = baueWehrbett(welt,breiteMeter,tiefeMeter);
    if (bett) {
      const tief = feld.wasserTiefe;
      feld.hoehe = (x,z) => {
        const p = bett.profil(x,z), alt = bett.suedbank(x,z,hoehe(x,z));
        return p ? alt+(p.boden-alt)*p.gewicht : alt;
      };
      feld.wasserTiefe = (x,z) => {
        const p = bett.profil(x,z);
        if (!p) return tief(x,z);
        const d = Math.max(0,p.pegel-p.boden);
        return p.gewicht===1 ? d : d*p.gewicht+tief(x,z)*(1-p.gewicht);
      };
      feld.nass = (x,z) => {
        const p = bett.profil(x,z);
        if (!p) return wasser.nasseAn(x,z);
        return (1-p.einfluss)*wasser.nasseAn(x,z)+p.einfluss*(1-glaetten(Math.min(1,Math.max(0,p.rand)/1.32)));
      };
    }
  }
  if (STAUBECKEN_AN && feld.wehrbett) {
    const bett = feld.wehrbett, tiefe = feld.wasserTiefe, nass = feld.nass, flut = (oental.flutlinie - welt.hoeheMin) * MASSSTAB.ueberhoehung / MASSSTAB.stauchung;
    const becken = feld.staubecken = { ...baueStaubecken(mitWehr({ ...beckenplan, ...(GROSSER_WELS && beckenplan.gross), ...(flutAn && beckenplan.flut) } as unknown as Beckenplan, WEHRBAU_AN, WEHRZIEL_AN), flutAn ? beckenplan.flut.spiegel : flut, feld.hoehe, bett.profil, tiefe), ohne: { ...feld } };
    feld.hoehe = becken.hoehe;
    feld.wehrbett = { ...bett, profil: becken.profil, umfasst: (x, z, r) => becken.umfasst(x, z, r) || bett.umfasst(x, z, r) };
    feld.wasserTiefe = (x, z) => {
      const p = becken.umfasst(x, z, 0) ? becken.profil(x, z) : undefined;
      if (!p) return tiefe(x, z);
      const d = Math.max(0, p.pegel - becken.gefallen(x, z) - (p.becken ? becken.hoehe(x, z) : p.boden));
      return p.becken || p.gewicht === 1 ? d : d * p.gewicht + tiefe(x, z) * (1 - p.gewicht);
    };
    feld.nass = (x, z) => {
      const p = becken.umfasst(x, z, 0) ? becken.profil(x, z) : undefined;
      if (!p) return nass(x, z);
      const saum = 1 - glaetten(Math.min(1, Math.max(0, p.rand) / 1.32));
      // D1367: Die Flut steht auf der Wiese, nicht im Kiesbett. Der nasse Boden wird nur feucht dunkel; Schlamm und Schmutzlinie zeichnet `nebel.ts`.
      return flutAn ? Math.max(nass(x, z), .22 * p.einfluss * saum) : (1 - p.einfluss) * nass(x, z) + p.einfluss * saum;
    };
  }
  if (WELTLOOK_AN && (typeof location==='undefined'||new URLSearchParams(location.search).get('bachbett')!=='0')) {
    const grund = feld.hoehe, tiefe = feld.wasserTiefe, nass = feld.nass;
    const bett = baueBachbett(welt,feld,(x,z)=>hoeheAufFlaeche(feld,x,z),(x,z)=>spiegelAufFlaeche(feld,x,z));
    if (bett.meter) {
      feld.bachbett=bett;
      feld.hoehe = (x,z)=>{
        const p=bett.profil(x,z);
        if (!p) return grund(x,z);
        return p.gewicht===1?p.boden:p.gewicht*p.boden+(1-p.gewicht)*grund(x,z);
      };
      feld.wasserTiefe=(x,z)=>{
        const p=bett.profil(x,z);
        if (!p) return tiefe(x,z);
        return p.gewicht*Math.max(0,p.pegel-p.boden)+(1-p.gewicht)*tiefe(x,z);
      };
      feld.nass=(x,z)=>{
        const p=bett.profil(x,z);
        if (!p) return nass(x,z);
        return p.gewicht*(1-glaetten(Math.min(1,Math.max(0,p.rand)/1.2)))+(1-p.gewicht)*nass(x,z);
      };
    }
  }
  if (mikroStaerke !== 0 && HAUSPLANUM_AN) {
    const planum = baueWeltplanum(welt, feld, wasser, BAUWERKE, terrassen, nahhoehen);
    feld.hausplanum = planum;
    feld.hoehe = planum.hoehe;
  }
  const umgebung = WEHRZIEL_AN ? feld.staubecken?.plan.wehr?.ziel?.umgebung : undefined;
  if (umgebung) {
    // D1847. Der Verhau behält seine Auflager. Ab der Schwelle
    // bekommt die Geröllbank ein gemeinsames Querprofil (Talbild).
    const alt = feld.vorKies = { ...feld }, bett = alt.wehrbett!;
    const { rand: [x0,z0,x1,z1], nord, anschluss, film } = umgebung.steine.sohle;
    const flachufer = (x: number,z: number) => glaetten(Math.min(1, Math.max(0,
      // Die 2-m-Rasterkante hinter dem Haussockel gehört zur Bank.
      Math.min((x-x0+1.5)/1.5+glaetten(Math.min(1,Math.max(0,(850-z)/2))),(x1+4-x)/4,(z-z0+6)/6,(z1+2-z)/2))));
    // Modellpegel in m. Den Nordarm erst an der tieferen Station
    // x=1115 wieder anschließen, sonst flösse er hinter der Bank bergauf.
    const gefaelle = (nord-armpegel(anschluss,true))/(anschluss-x0);
    const spiegel = (x: number, oben: boolean) => oben ? nord-gefaelle*(x-x0) : armpegel(x,false);
    const sohle = (x: number,z: number,p?: Wehrprofil) => {
      const quer = Math.max(0, Math.min(1,(861-z-.22*(x-x0))/7));
      const ruecken = spiegel(x,false)*(1-quer)+spiegel(x,true)*quer;
      if (!p) return ruecken;
      const r = Math.abs(p.u-p.mitte)/p.halb;
      const tiefe = film[1]-(film[1]-film[0])*Math.min(.75,r*r);
      const saum = glaetten(Math.min(1,Math.max(0,(r-.85)/.55)));
      return (spiegel(x,p.nord)-tiefe)*(1-saum)+ruecken*saum;
    };
    feld.hoehe = (x,z) => {
      const f = flachufer(x,z), h = alt.hoehe(x,z);
      return f>0 ? h+f*(sohle(x,z,bett.profil(x,z))-h) : h;
    };
    const profil = (x: number, z: number) => {
      const p = bett.profil(x,z);
      if (!p || p.becken || x<=x0-1.5 || x>=anschluss) return p;
      const f = flachufer(x,z), h = spiegel(x,p.nord);
      const delta = p.nord ? Math.min(0,h-p.pegel)*glaetten(Math.min(1,(x-x0+1.5)/1.5)) : 0;
      if (!f && !delta) return p;
      const boden = (p.boden+delta)*(1-f)+sohle(x,z,p)*f;
      return { ...p, pegel: p.pegel+delta, boden };
    };
    feld.wehrbett = { ...bett, profil };
    feld.wasserTiefe = (x,z) => {
      const f = flachufer(x,z);
      if (!f) return alt.wasserTiefe(x,z);
      const p = profil(x,z);
      return p && !p.becken ? Math.max(0,p.pegel-p.boden)*p.gewicht : (1-f)*alt.wasserTiefe(x,z);
    };
    const nass = feld.nass; feld.nass = (x, z) => { const alt = nass(x, z), k = kiesanteil(umgebung, x, z); return k > 0 ? Math.max(alt, k * umgebung.kiesbett.nass) : alt; };
    feld.hochgras = { an: (x, z) => ufergras(umgebung, x, z), hoch: umgebung.ufergras.hoch };
  }
  if (feld.wehrbett && (typeof location === 'undefined' || new URLSearchParams(location.search).get('uferpuffer') !== '0')) {
    // Erst am fertig aufgebauten, unveränderlichen Feld binden. Kollision,
    // Fußkontakt und Wasserkante lesen dieselben Ecken mehrfach pro Schritt.
    feld.hoehe = merkeEcken(feld.hoehe);
    feld.uferVersatz = merkeEcken((x,z) => bodenVersatz(feld,x,z));
  }
  return feld;
}

// D578. Fester Speicher pro Feld, keine gerundeten Höhen oder Ortswerte.
// Bei einer Kollision im Puffer wird die Ecke regulär neu berechnet.
function merkeEcken(berechne: (x: number, z: number) => number) {
  const xWerte = new Float64Array(1024).fill(NaN);
  const zWerte = new Float64Array(1024), werte = new Float64Array(1024);
  return (x: number,z: number) => {
    const i = (Math.floor(2*x) + 37*Math.floor(2*z)) & 1023;
    if (xWerte[i] === x && zWerte[i] === z) return werte[i];
    const wert = berechne(x,z);
    xWerte[i] = x; zWerte[i] = z; werte[i] = wert;
    return wert;
  };
}

// Das Ufer nutzt die 50-cm-Teilung der Wege. Nur der fehlende Anteil zum
// groben Dreieck wird ergänzt, ohne die Absenkung ein zweites Mal anzuwenden.
function bodenVersatz(feld: HoehenFeld, x: number, z: number) {
  const b = feld.wehrbett?.profil(x,z) ?? feld.bachbett?.profil(x,z);
  const weg = feld.feldwegrelief?.versatz(x,z) ?? 0;
  if (!b) return weg;
  const grund = aufNetz(feld.hoehe,feld,x,z,LOD_STUFEN[0].schritt);
  return weg*(1-b.gewicht)+(b.boden-grund)*b.gewicht;
}

function liesNahhoehen(raster: Nahhoehen, weltNull: number) {
  const { ursprung: [x0, z0], breite, tiefe, schritt, auslauf, datum, zeilen } = raster;
  const x1 = x0 + (breite - 1) * schritt, z1 = z0 + (tiefe - 1) * schritt;
  const werte = Int16Array.from(zeilen.flatMap(zeile => {
    const bytes = atob(zeile);
    return Array.from({ length: breite }, (_, i) => bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8));
  }));
  // Ortsniveau bleibt im Welthöhensystem, relative Höhen innerhalb des Messfelds sind 1:1.
  const anker = (datum - weltNull) * MASSSTAB.ueberhoehung / MASSSTAB.stauchung;
  return (x: number, z: number, grob: number): number => {
    const rand = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    if (rand <= 0) return grob;
    const u = (x - x0) / schritt, v = (z - z0) / schritt;
    const ix = Math.min(breite - 2, Math.floor(u)), iz = Math.min(tiefe - 2, Math.floor(v));
    const fx = u - ix, fz = v - iz, i = iz * breite + ix;
    const oben = werte[i] * (1 - fx) + werte[i + 1] * fx;
    const unten = werte[i + breite] * (1 - fx) + werte[i + breite + 1] * fx;
    const hoehe = anker + (oben * (1 - fz) + unten * fz) / 100;
    return THREE.MathUtils.lerp(grob, hoehe, glaetten(Math.min(1, rand / auslauf)));
  };
}

/**
 * Höhe der **gezeichneten** Oberfläche an einer Weltposition.
 *
 * `feld.hoehe` liefert die stetige Funktion. Gezeichnet wird aber ein Dreiecksnetz
 * mit Vertices im LOD0-Abstand (2 m) — dazwischen ist die Fläche linear interpoliert
 * und liegt auf Kuppen unter der Funktion. Wer eine Figur auf `feld.hoehe` setzt,
 * lässt sie dort schweben.
 *
 * Das Vertexraster beginnt bei `-breiteMeter/2` und läuft in Schritten von `schritt`
 * — nicht bei 0. `breiteMeter` kommt aus der bbox und ist kein Vielfaches von 2,
 * also war ein Raster auf `Math.floor(x/s)*s` gegenüber dem gezeichneten Netz
 * verschoben. Kleiner Fehler, aber einer, der sich nicht wegmitteln lässt.
 *
 * `schritt` ist voreingestellt auf LOD0. Wer wissen will, wie die Fläche in der
 * Ferne liegt, gibt den gröberen Schritt an — dort steht die Aufsatzgeometrie
 * nämlich auf einem anderen Netz (`npm run aufsatz`).
 */
export function hoeheAufFlaeche(
  feld: HoehenFeld, x: number, z: number, schritt: number = LOD_STUFEN[0].schritt,
): number {
  const grund = aufNetz(feld.hoehe, feld, x, z, schritt);
  if (schritt !== LOD_STUFEN[0].schritt) return grund;
  const ort = feld.feinrelief;
  if (ort?.umfasst(x,z,schritt / RELIEF_TEILE)) return grund + aufNetz(ort.versatz,feld,x,z,schritt / RELIEF_TEILE);
  const weg = feld.feldwegrelief;
  if (feld.wehrbett?.umfasst(x,z,Math.SQRT2*schritt/FELDWEG_TEILE) || feld.bachbett?.umfasst(x,z,Math.SQRT2*schritt/FELDWEG_TEILE))
    return grund+aufNetz(feld.uferVersatz ?? ((a,b)=>bodenVersatz(feld,a,b)),feld,x,z,schritt/FELDWEG_TEILE);
  return weg?.umfasst(x,z,Math.SQRT2 * schritt / FELDWEG_TEILE) ? grund + aufNetz(weg.versatz,feld,x,z,schritt / FELDWEG_TEILE) : grund;
}

/**
 * Der **Wasserspiegel** auf der gezeichneten Fläche.
 *
 * Nicht `hoeheAufFlaeche + wasserTiefe`. Das Bett ist 4 m breit; ein Netz mit 32 m
 * Vertexabstand hat es schlicht nicht. Rechnete man die volle Bettiefe auf eine
 * Fläche, in der gar keine Mulde steckt, stünde das Band in der Ferne 85 cm über
 * dem Boden — der Fehler, den man vorher mit einer Böschung zudecken musste.
 *
 * Richtig ist, die **Fläche ohne Bett** auf demselben Netz abzutasten. Dann
 * verschwindet die Tiefe von selbst, sobald das Netz sie nicht mehr auflöst.
 */
export function spiegelAufFlaeche(
  feld: HoehenFeld, x: number, z: number, schritt: number = LOD_STUFEN[0].schritt,
): number {
  if (feld.wildbach) feld = feld.wildbach.grundfeld;
  return aufNetz((px, pz) => feld.hoehe(px, pz) + feld.wasserTiefe(px, pz), feld, x, z, schritt);
}

/**
 * Eine Höhenfunktion auf dem Vertexraster der Kacheln abtasten und **auf dem
 * Dreieck** interpolieren.
 *
 * `baueKachelGeometrie` teilt jede Zelle entlang der Nebendiagonale p01–p10. Eine
 * bilineare Fläche liegt dazwischen und weicht um bis zu |h00+h11-h01-h10|/4 ab —
 * auf 32 m Zellweite ist das ein Meter. Gegen die wirklich gebaute Geometrie
 * gemessen liegt diese Fassung bei 0,0000 m, die bilineare lag darüber.
 */
function aufNetz(
  f: (x: number, z: number) => number,
  feld: HoehenFeld, x: number, z: number, s: number,
): number {
  const ux = -feld.breiteMeter / 2, uz = -feld.tiefeMeter / 2;
  const x0 = Math.floor((x - ux) / s) * s + ux, z0 = Math.floor((z - uz) / s) * s + uz;
  const fx = (x - x0) / s, fz = (z - z0) / s;
  // Genau auf einer Netzecke zählen die beiden anderen mit Gewicht 0 (D1806, die Klippensuche liegt ganz darauf).
  if (fx === 0 && fz === 0) return f(x0, z0);
  if (fx + fz <= 1) {
    const h = f(x0, z0);
    return h + (f(x0 + s, z0) - h) * fx + (f(x0, z0 + s) - h) * fz;
  }
  const h = f(x0 + s, z0 + s);
  return h + (f(x0, z0 + s) - h) * (1 - fx) + (f(x0 + s, z0) - h) * (1 - fz);
}

/**
 * Die eine Höhenquelle für alles, was auf dem Gelände aufsitzt.
 *
 * Vorher hat sich jeder Aufrufer sein eigenes Objekt zusammengebaut — die Szene
 * `{...terrain, hoeheAn: feld.hoehe}`, die Werkzeuge das rohe `terrain` mit dem
 * groben Raster. Zwei Aufrufer, zwei Höhen, und die Messung prüfte die falsche.
 * Wer jetzt ein Band bauen will, muss hier durch.
 *
 * `spiegel: true` liefert die Wasseroberfläche statt der Geländeoberfläche: Seit
 * D63 ist `feld.hoehe` im Bach die **Sohle**, der Spiegel liegt eine Bettiefe
 * darüber — genau dort, wo das Gelände ohne Bett läge.
 */
/**
 * Bis zu welcher LOD-Stufe die Schürze das Wegfallen des Bodens auffängt.
 *
 * LOD4 bewusst nicht. Es gilt erst ab 900 m Kameraabstand, und dort ist ein Meter
 * Lücke rund einen Pixel hoch — dafür würde die Schürze fast an **jedem** Segment
 * gebaut, weil auf 32 m Vertexabstand irgendwo immer Gelände wegfällt. Gemessen:
 * mit LOD4 wachsen die Wege von 93.000 auf 239.000 Dreiecke, und das Wegband ist
 * ein einziges Mesh — es wird komplett gezeichnet, sobald ein Zipfel im Bild ist.
 */
const SCHUERZE_BIS_LOD = 3;

/**
 * Zwischen zwei Dreieckskanten ist die Geländehöhe auf einer geraden Wand linear.
 * Es genügen daher die Enden und die Schnitte mit X-, Z- und Nebendiagonalen
 * (X + Z). Auch das feinere Relief teilt diese Dreiecke ganzzahlig.
 */
function tiefsteWand(feld: HoehenFeld, ax: number, az: number, bx: number, bz: number, hub = 0) {
  const dx = bx - ax, dz = bz - az, x = ax + feld.breiteMeter / 2, z = az + feld.tiefeMeter / 2;
  const mx = ax + dx / 2, mz = az + dz / 2, radius = Math.hypot(dx, dz) / 2 + LOD_STUFEN[0].schritt;
  const teilung = feld.feinrelief?.umfasst(mx, mz, radius) ? RELIEF_TEILE
    : feld.feldwegrelief?.umfasst(mx, mz, radius) || feld.wehrbett?.umfasst(mx, mz, radius)
      || feld.bachbett?.umfasst(mx, mz, radius) ? FELDWEG_TEILE : 1;
  let min = Infinity;
  for (let lod = 0; lod <= SCHUERZE_BIS_LOD; lod++) {
    const schritt = LOD_STUFEN[lod].schritt, raster = lod ? schritt : schritt / teilung;
    const pruefe = (t: number) => {
      // Bei geneigtem Fundament den Höhenversatz der Unterkante abziehen.
      min = Math.min(min, hoeheAufFlaeche(feld, ax + t * dx, az + t * dz, schritt) - t * hub);
    };
    const schneide = (a: number, d: number) => {
      const bis = Math.max(a, a + d);
      for (let k = Math.floor(Math.min(a, a + d) / raster) + 1; k * raster < bis; k++) pruefe((k * raster - a) / d);
    };
    pruefe(0); pruefe(1);
    schneide(x, dx); schneide(z, dz); schneide(x + z, dx + dz);
  }
  return min;
}

export function aufsatzboden(feld: HoehenFeld, spiegel = false): Aufsatzboden {
  return {
    breiteMeter: feld.breiteMeter,
    tiefeMeter: feld.tiefeMeter,
    hausplatz: feld.hausplanum?.platz,
    oberflaeche: (x, z) => hoeheAufFlaeche(feld, x, z),
    tiefsteWand: (ax, az, bx, bz, hub) => tiefsteWand(feld, ax, az, bx, bz, hub),
    hoeheAn: spiegel
      ? (x, z) => feld.hoehe(x, z) + feld.wasserTiefe(x, z)
      : (x, z) => feld.hoehe(x, z),
    tiefsteFlaeche: (x, z) => {
      let tiefste = Infinity;
      for (let i = 0; i <= SCHUERZE_BIS_LOD; i++)
        tiefste = Math.min(tiefste, hoeheAufFlaeche(feld, x, z, LOD_STUFEN[i].schritt));
      return tiefste;
    },
  };
}

// ------------------------------------------------------------- Kacheln

export interface Kachel {
  /** Kachelindex im Raster. */
  ix: number; iz: number;
  mitte: [number, number];
  radius: number;
}

export function baueKachelraster(feld: HoehenFeld): Kachel[] {
  const nx = Math.ceil(feld.breiteMeter / KACHEL);
  const nz = Math.ceil(feld.tiefeMeter / KACHEL);
  const kacheln: Kachel[] = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      kacheln.push({
        ix, iz,
        mitte: [
          -feld.breiteMeter / 2 + (ix + 0.5) * KACHEL,
          -feld.tiefeMeter / 2 + (iz + 0.5) * KACHEL,
        ],
        radius: KACHEL * 0.71,
      });
    }
  }
  return kacheln;
}

export function lodFuerAbstand(abstand: number): number {
  for (let i = 0; i < LOD_STUFEN.length; i++)
    if (abstand <= LOD_STUFEN[i].bisMeter) return i;
  return LOD_STUFEN.length - 1;
}

/**
 * Geometrie einer Kachel in einer LOD-Stufe.
 *
 * Mit Schürze: An den Rändern werden die Vertices nach unten gezogen. Ohne das
 * klaffen zwischen benachbarten LOD-Stufen sichtbare Risse, weil die feinere
 * Kachel Zwischenpunkte hat, die der gröberen fehlen.
 *
 * **Die Tiefe hängt an der LOD-Stufe, nicht an einer festen Zahl.** Gemessene
 * Risse (16.08.2026):
 *
 * ```
 *   LOD0/1 ( 2→ 4 m):  Mittel 0,03 m   Maximum 0,20 m
 *   LOD1/2 ( 4→ 8 m):  Mittel 0,12 m   Maximum 0,77 m
 *   LOD2/3 ( 8→16 m):  Mittel 0,38 m   Maximum 2,54 m
 *   LOD3/4 (16→32 m):  Mittel 1,01 m   Maximum 6,97 m
 * ```
 *
 * Eine feste Schürze von 3 m war im Nahbereich 15-fach überdimensioniert und in
 * der Ferne zu klein. Das ist keine Kosmetik: Die überschüssige Tiefe erzeugt am
 * Kachelrand eine senkrechte Wand, die mit Flat Shading fast kein Licht abbekommt
 * und bei flachem Blickwinkel als dunkles Rechteckraster im Boden erscheint —
 * genau der Fehler, der als G-8 zwei Fehldiagnosen überstanden hat.
 */
export function baueKachelGeometrie(
  feld: HoehenFeld, kachel: Kachel, lod: number, schuerzeTiefeFest?: number, indexiert = false, boeschung = false,
): THREE.BufferGeometry {
  const schritt = LOD_STUFEN[Math.min(lod, LOD_STUFEN.length - 1)].schritt;
  // 0,45 × Schritt deckt den gemessenen Maximalriss jeder Stufe mit Reserve.
  const schuerzeTiefe = schuerzeTiefeFest ?? schritt * 0.45;
  const relief = lod === 0 && feld.feinrelief?.umfasst(kachel.mitte[0], kachel.mitte[1], KACHEL)
    ? feld.feinrelief : undefined;
  const bach = lod===0 && feld.wehrbett?.umfasst(kachel.mitte[0], kachel.mitte[1], KACHEL) ? feld.wehrbett
    : lod===0 && feld.bachbett?.umfasst(kachel.mitte[0], kachel.mitte[1], KACHEL) ? feld.bachbett : undefined;
  const feldweg = bach ? {
    umfasst: (x:number,z:number,r:number) => bach.umfasst(x,z,r)||!!feld.feldwegrelief?.umfasst(x,z,r),
    versatz: (x:number,z:number) => bodenVersatz(feld,x,z),
  } : lod === 0 && feld.feldwegrelief?.umfasst(kachel.mitte[0], kachel.mitte[1], KACHEL)
    ? feld.feldwegrelief : undefined;
  if ((relief || feldweg || feld.wiesenNutzung) && !indexiert) {
    const netz = baueKachelGeometrie(feld, kachel, lod, schuerzeTiefeFest, true, boeschung);
    const flach = netz.toNonIndexed();
    netz.dispose();
    flach.computeBoundingSphere();
    return flach;
  }
  const teile = Math.max(1, Math.round(KACHEL / schritt));
  const x0 = kachel.mitte[0] - KACHEL / 2;
  const z0 = kachel.mitte[1] - KACHEL / 2;

  // Der sichtbare Rand verwendet dieselben Zwischenpunkte wie der verfeinerte Boden.
  const reliefRand = new Map<number, number[]>();
  const feldwegHub: number[] = [];
  const positionen: number[] = [];
  const farben: number[] = [];
  const normalen: number[] = [];
  const nass: number[] = [];
  const hang: number[] = [];
  const indizes: number[] = [];
  const farbe = new THREE.Color();
  /**
   * D201: Normale aus dem **Höhenfeld**, damit benachbarte Kacheln dieselbe Normale verwenden.
   * Auf der bisher nicht indizierten Geometrie lieferte `computeVertexNormals()` nur Flächennormalen,
   * und das Gelände las sich als Facetten, auch mit `?bodenglatt=1` (darum maß D160 „kein
   * Unterschied“). Zentraler Gradient über die Schrittweite der Stufe: An Kachelgrenzen sehen beide
   * Seiten dieselbe Normale, und sie passt zur Auflösung der Geometrie.
   */
  const normale = (x: number, z: number) => {
    const dx = feld.hoehe(x + schritt, z) - feld.hoehe(x - schritt, z);
    const dz = feld.hoehe(x, z + schritt) - feld.hoehe(x, z - schritt);
    const nx = -dx, ny = 2 * schritt, nz = -dz;
    const l = Math.hypot(nx, ny, nz);
    normalen.push(nx / l, ny / l, nz / l);
  };

  const punkt = (a: number, b: number): [number, number, number] => {
    const x = x0 + (a / teile) * KACHEL;
    const z = z0 + (b / teile) * KACHEL;
    return [x, feld.hoehe(x, z), z];
  };

  /**
   * **Farbe je Vertex aus der Weltlage** — nicht je Zelle aus deren Mitte (D162).
   *
   * Vorher bekam ein Dreieck **eine** Farbe, geholt an der Zellmitte, und darauf
   * lag ein Jitter `0,93 + hash2(round(x), round(z)) · 0,14`. Beides hing am
   * Zellraster, und das Zellraster hängt an der LOD-Stufe — dieselbe Wiese trug
   * bei 2 m Zellweite ein feines und bei 32 m ein grobes Karo. Das war das
   * Schachbrett auf dem Hang.
   *
   * Der Jitter **fällt ersatzlos weg**. `bodenmaterial.ts` variiert die Helligkeit
   * ohnehin schon zweimal je Pixel (±13 % bei 1,4 m, ±10 % bei 8,7 m) und tut das
   * in **Weltkoordinaten**, also ortsfest über alle Stufen. Der Vertex-Jitter war
   * das dritte Rauschen an derselben Fläche und das einzige, das das Raster trug.
   */
  const ecke = (x: number, y: number, z: number): void => {
    positionen.push(x, y, z);
    feld.bodenfarbe(x, z, farbe);
    // D750: Unter der Traufe ist der Boden feucht und ausgewaschen. Nur im feinen Raster, sonst färbte ein Haus ganze Felder.
    if (HOFFERNE_AN && schritt <= 2 && feld.hausplanum) {
      const saum = 1 - THREE.MathUtils.smoothstep(feld.hausplanum.wandabstand(x, z), .3, 2.6);
      if (saum > 0) farbe.setRGB(farbe.r * (1 - .40 * saum), farbe.g * (1 - .42 * saum), farbe.b * (1 - .50 * saum), THREE.LinearSRGBColorSpace);
    }
    farben.push(farbe.r, farbe.g, farbe.b);
    normale(x, z);
    nass.push(feld.nass(x, z));
    if (boeschung) hang.push(...boeschungsmaske(feld, x, z));
  };

  // Schürze rundherum
  const rand: [number, number][] = [];
  for (let a = 0; a <= teile; a++) rand.push([a, 0]);
  for (let b = 1; b <= teile; b++) rand.push([teile, b]);
  for (let a = teile - 1; a >= 0; a--) rand.push([a, teile]);
  for (let b = teile - 1; b >= 1; b--) rand.push([0, b]);
  // D282: Beide Pfade wickeln die Schürze nach außen. Dadurch deckt sie die Lücke
  // auch vom tieferen Nachbarboden aus ab (Stauwehr, x = 1152).
  if (indexiert) {
    // D326: Jeder Rasterpunkt und jeder untere Schürzenpunkt erhält genau eine
    // Höhen-, Farb-, Normalen- und Nässeprobe. Diagonalen und Dreieckfolge bleiben gleich.
    const reihe = teile + 1;
    for (let b = 0; b <= teile; b++) {
      for (let a = 0; a <= teile; a++) ecke(...punkt(a, b));
    }
    // Die Radspuren treffen viele benachbarte Zellen. Ein halber Meter dient
    // dort sowohl der Form als auch der Normalen. Jeden Höhenwert nur einmal abfragen.
    const reiheFein = teile * FELDWEG_TEILE + 3;
    const hoehenFein = feldweg && new Float32Array(reiheFein**2).fill(NaN);
    const feldwegHoehe = (px: number, pz: number) => {
      const meter = schritt/FELDWEG_TEILE;
      const i = (Math.round((pz-z0)/meter)+1)*reiheFein + Math.round((px-x0)/meter)+1;
      const h = hoehenFein![i];
      return Number.isNaN(h) ? (hoehenFein![i] = feldweg!.versatz(px,pz)) : h;
    };
    for (let b = 0; b < teile; b++) {
      for (let a = 0; a < teile; a++) {
        const p00 = b * reihe + a;
        const p10 = p00 + 1, p01 = p00 + reihe, p11 = p01 + 1;
        const x = positionen[p00*3], z = positionen[p00*3+2];
        const ortsrelief = relief?.umfasst(x+schritt/2, z+schritt/2, schritt*.71);
        const feldrelief = !ortsrelief && feldweg?.umfasst(x+schritt/2, z+schritt/2, schritt*.71);
        if (ortsrelief || feldrelief) {
          const unterteilung = ortsrelief ? RELIEF_TEILE : FELDWEG_TEILE;
          // D1083: Eine Zelle am Rand des Ortsreliefs enthält auch Boden daneben. Dort gelten weiter die Radspuren, wie in
          // `hoeheAufFlaeche`; ohne sie lag das Netz bis 2,8 cm über dem Wegband.
          const versatz = !ortsrelief ? feldwegHoehe : !feldweg ? relief!.versatz : (px: number, pz: number) =>
            relief!.umfasst(px, pz, schritt/RELIEF_TEILE) ? relief!.versatz(px, pz) : feldweg.versatz(px, pz);
          // Innerhalb der beiden ursprünglichen Dreiecke linear interpolieren. Die
          // zusätzlichen Randpunkte bleiben auf der gemeinsamen Kante der Nachbarzelle.
          const start = positionen.length / 3, fein = schritt / unterteilung;
          for (let iz=0; iz<=unterteilung; iz++) for (let ix=0; ix<=unterteilung; ix++) {
            const px=x+ix*fein, pz=z+iz*fein;
            const u=ix/unterteilung, v=iz/unterteilung, oben=u+v<=1;
            const i0=oben?p00:p11, i1=oben?p10:p01, i2=oben?p01:p10;
            const w1=oben?u:1-u, w2=oben?v:1-v;
            const wert=(daten: number[], n: number, k: number) =>
              (1-w1-w2)*daten[i0*n+k]+w1*daten[i1*n+k]+w2*daten[i2*n+k];
            const hub = versatz(px,pz);
            if (feldrelief) feldwegHub[positionen.length/3] = bach?.profil(px,pz) ? 0 : Math.round(hub*1000);
            positionen.push(px,wert(positionen,3,1)+hub,pz);
            farben.push(wert(farben,3,0),wert(farben,3,1),wert(farben,3,2));
            nass.push(bach ? feld.nass(px,pz) : wert(nass,1,0));
            if (boeschung) {
              if (ortsrelief) hang.push(...boeschungsmaske(feld, px, pz));
              else hang.push(wert(hang,4,0),wert(hang,4,1),wert(hang,4,2),wert(hang,4,3));
            }
            const ny=wert(normalen,3,1);
            const nx=wert(normalen,3,0)-ny*(versatz(px+fein,pz)-versatz(px-fein,pz))/(2*fein);
            const nz=wert(normalen,3,2)-ny*(versatz(px,pz+fein)-versatz(px,pz-fein))/(2*fein);
            const l=Math.hypot(nx,ny,nz);
            normalen.push(nx/l,ny/l,nz/l);
          }
          const streifen = (oben: number, erster: number, richtung: number) => {
            reliefRand.set(oben, Array.from({length:unterteilung}, (_, i) => start+erster+i*richtung));
          };
          const letzte = unterteilung*(unterteilung+2);
          if (b === 0) streifen(p00,0,1);
          if (a === teile-1) streifen(p10,unterteilung,unterteilung+1);
          if (b === teile-1) streifen(p11,letzte,-1);
          if (a === 0) streifen(p01,letzte-unterteilung,-unterteilung-1);
          for (let iz=0; iz<unterteilung; iz++) for (let ix=0; ix<unterteilung; ix++) {
            const links=start+iz*(unterteilung+1)+ix, unten=links+unterteilung+1;
            indizes.push(links,unten,links+1,links+1,unten,unten+1);
          }
        } else indizes.push(p00, p01, p10, p10, p01, p11);
      }
    }
    const schuerzenStart = positionen.length / 3;
    const obererRand = rand.flatMap(([a,b]) => {
      const i = b*reihe + a;
      return reliefRand.get(i) ?? [i];
    });
    for (const oben of obererRand) {
      const i = oben * 3;
      if (feldwegHub[oben]) feldwegHub[positionen.length/3] = feldwegHub[oben];
      ecke(positionen[i], positionen[i + 1] - schuerzeTiefe, positionen[i + 2]);
    }
    for (let k = 0; k < obererRand.length; k++) {
      const naechster = (k + 1) % obererRand.length;
      const p1 = obererRand[k], p2 = obererRand[naechster];
      const u1 = schuerzenStart + k, u2 = schuerzenStart + naechster;
      indizes.push(p1, p2, u1, p2, u2, u1);
    }
  } else {
    for (let b = 0; b < teile; b++) {
      for (let a = 0; a < teile; a++) {
        const p00 = punkt(a, b), p10 = punkt(a + 1, b);
        const p01 = punkt(a, b + 1), p11 = punkt(a + 1, b + 1);
        ecke(...p00); ecke(...p01); ecke(...p10);
        ecke(...p10); ecke(...p01); ecke(...p11);
      }
    }
    for (let k = 0; k < rand.length; k++) {
      const p1 = punkt(...rand[k]);
      const p2 = punkt(...rand[(k + 1) % rand.length]);
      const u1: [number, number, number] = [p1[0], p1[1] - schuerzeTiefe, p1[2]];
      const u2: [number, number, number] = [p2[0], p2[1] - schuerzeTiefe, p2[2]];
      ecke(...p1); ecke(...p2); ecke(...u1);
      ecke(...p2); ecke(...u2); ecke(...u1);
    }
  }

  const g = new THREE.BufferGeometry();
  if (feld.feldwegrelief) {
    feldwegHub.length = positionen.length/3;
    g.setAttribute('aFeldwegHub', new THREE.Int16BufferAttribute(feldwegHub,1));
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(positionen, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normalen, 3));
  g.setAttribute('nass', new THREE.Float32BufferAttribute(nass, 1));
  if (feld.wiesenNutzung) {
    // Je drei Bytes für Standort und mittlere Blattfarbe. Auf
    // dem Rücken trocknet die Narbe aus, in der Senke sammelt sich Wasser.
    // ±22 cm bis zum vollen Ausschlag wie beim Halmteppich (Setzung).
    const stand = new Uint8Array(positionen.length);
    const ton = new Uint8Array(positionen.length), mittel = new Float32Array(3);
    for (let i = 0; i < stand.length; i += 3) {
      const x = positionen[i], z = positionen[i + 2];
      const biom = feld.biom(x, z);
      if (!grasflaeche(biom) || feld.wasserTiefe(x, z) > .02) continue;
      const aufgabe = feld.wiesenNutzung(x, z);
      if (aufgabe < 0) continue;
      stand[i] = 255;
      stand[i + 1] = Math.round(255 * aufgabe);
      const hub = feld.wiesenrelief?.(x, z) ?? 0;
      stand[i + 2] = Math.round(255 * THREE.MathUtils.smoothstep(-hub, -.22, .22));
      // Die Geländestufe liefert die mittlere Neigung, ohne weitere
      // Höhenproben. Dichte hier als Näherung für offene bzw. volle Narbe.
      const tal = !!feld.wiesenTal, hof = biom === 'siedlung';
      const gx = normalen[i] / normalen[i+1], gz = normalen[i+2] / normalen[i+1];
      const feuchte = nass[i/3], wuchs = THREE.MathUtils.clamp(.53 + 1.75 * mikrorelief(x * 3.2 + 157, z * 3.2 - 421), 0, 1);
      let duerre = 0;
      if (hof && HOFNARBE_AN && HOFKRAUT_AN) {
        const wand = feld.hausplanum?.wandabstand(x, z) ?? Infinity;
        const kraut = krautbestand(x, z, wand) * krautaufgabe(aufgabe, wand);
        const erde = offeneErde(x, z) * aufgabe * (1 - kraut);
        duerre = aufgabe * (.45 + .45 * erde) * (1 - .8 * kraut);
      }
      let trocken = grundduerre(wuchs, duerre, feuchte);
      if (tal && !hof) {
        trocken = talduerre(trocken, THREE.MathUtils.smoothstep(gz, .06, .48), feuchte);
        if (feld.bestandshoehe) trocken = reliefduerre(trocken,
          aufgabe * THREE.MathUtils.smoothstep(-hub, .015, .22),
          aufgabe * THREE.MathUtils.smoothstep(hub, .015, .24), feuchte);
      }
      farbe.setRGB(farben[i], farben[i+1], farben[i+2]);
      halmmittel(mittel, 0, farbe, feuchte > .22 ? -feuchte : trocken,
        hof ? (HOFNARBE_AN ? .70 + .22 * aufgabe : .4) : .94, Math.hypot(gx, gz), tal);
      for (let j = 0; j < 3; j++) ton[i+j] = Math.min(255, Math.round(mittel[j] * 255));
    }
    g.setAttribute('wiesenton', new THREE.BufferAttribute(ton, 3, true));
    g.setAttribute('wiesenstand', new THREE.BufferAttribute(stand, 3, true));
  }
  if (feld.bachbett) {
    const kies = new Float32Array(positionen.length/3);
    // Zwei Bytes je Ecke. Gleiche Attribute in allen Kacheln des Sammelpuffers.
    // ±0,5 m über dem Grundpegel (knapp 4 mm je Schritt), Anteil am Pegelhub.
    const saum = BACHFEIN.rand ? new Uint8Array(2 * kies.length) : undefined;
    if (feld.bachbett.umfasst(kachel.mitte[0], kachel.mitte[1], KACHEL/2)) {
      for (let i=0; i<kies.length; i++) {
        const profil = feld.bachbett.profil(positionen[i*3],positionen[i*3+2]);
        // Negatives Vorzeichen markiert nur das örtliche Wildbachbett.
        if (profil) kies[i] = feld.wildbach && lod === 0 && 'watpegel' in profil ? -profil.gewicht : profil.gewicht;
        if (saum && kies[i] < 0 && profil && 'anteil' in profil && typeof profil.anteil === 'number') {
          saum[2*i] = Math.round(255 * THREE.MathUtils.clamp(.5 + profil.pegel - positionen[i*3+1], 0, 1));
          saum[2*i+1] = Math.round(255 * profil.anteil);
        }
      }
    }
    g.setAttribute('bachkies', new THREE.BufferAttribute(kies,1));
    if (saum) g.setAttribute('bachsaum', new THREE.BufferAttribute(saum, 2, true));
  }
  if (boeschung) g.setAttribute('aBoeschung', new THREE.Float32BufferAttribute(hang, 4));
  if (indexiert) g.setIndex(indizes);
  g.computeBoundingSphere();
  return g;
}

/** Dreieckszahl einer Kachel je LOD — für Budgetrechnungen. */
export function dreieckeJeKachel(lod: number): number {
  const schritt = LOD_STUFEN[Math.min(lod, LOD_STUFEN.length - 1)].schritt;
  const teile = Math.max(1, Math.round(KACHEL / schritt));
  return teile * teile * 2 + teile * 4 * 2;
}
