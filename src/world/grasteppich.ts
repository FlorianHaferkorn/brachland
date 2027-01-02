/**
 * BRACHLAND — Grasteppich: Einzelhalme im Nahbereich, auf der GPU (D211, ADR-0012)
 *
 * Die Streuschicht (`streuung.ts`) stellt Büschel, die Props stellen Horste. Dazwischen lag der
 * nackte Boden — auf einer Wiese ist das der grösste Abstand zu Soulframe und Elden Ring: Dort steht
 * die Fläche voller Halme, und der Wind läuft als Welle darüber.
 *
 * Bauart, damit es auf dem M1 trägt (ADR-0006):
 * - **Ein** Aufruf. Eine `InstancedBufferGeometry` mit einem Halm (7 Ecken, 5 Dreiecke) und je
 *   Instanz nur der Zellversatz im Halmraster. Lage, Höhe, Drehung, Farbe und Wind rechnet der
 *   Vertex-Shader aus der **Weltzelle** — derselbe Fleck trägt bei jedem Besuch dieselben Halme,
 *   und beim Nachziehen springt nichts (das Raster rastet auf ganze Zellen ein).
 * - Boden und Dichte kommen aus einer kleinen Feldtextur (1 m, `FELD_TEXEL`²), die die CPU beim
 *   Gehen neu füllt: Höhe aus `feld.hoehe`, Dichte aus Biom, Wasser, Hang, Weg und Freihaltung der
 *   Bauwerke. Rund 3.000 Abfragen je Nachziehen statt 60.000 Matrizen.
 * - Zum Rand des Rings werden die Halme kleiner statt zu verschwinden; dahinter übernehmen
 *   Streuschicht und Grasbüschel-Props.
 */
import { mitRegenfilm } from './regenmaterial.js';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { mitWindfeld } from './windfeld.js';
import * as THREE from 'three';
import { mitKameralaub } from './kameralaub.js';
import { hausTest, type WegTest } from './props.js';
import { istHochrunst } from './hochrunst.js';
import { torfhuettenKoerper } from './torfhuette.js';
import { FesteNetzgruppe } from './kachelgruppen.js';
import type { QuerschnittGrasmaske } from './strassenquerschnitt.js';
import { baueHalmsohle, halmsohleGlsl } from './halmsohle.js';
import { BODENRAUSCHEN_GLSL, BODENSCAN_LAGE_GLSL, GRASNARBE_AN, GRASNARBEN_ALBEDO } from './bodenmaterial.js';
import { feldwegNarbe } from './strassenbrache.js';
import type { Strassenwuchsfeld } from './strassenwuchs.js';
import { FUSSMASKE, FUSSMASKE_GLSL } from './fussmaske.js';
import { TUERSPERRE_GLSL, WIESENBEREICH_GLSL, wiesenKontaktGlsl, WIESENWUCHS_GLSL, type Wiesenbereich } from './wiesenbereich.js';
import { gesperrt, wiesenanteil } from './bauwerke.js';
import { krautaufgabe, krautbestand, offeneErde } from './hofkraut.js';
import { PALETTE } from './palette.js';
import { kronenlicht, naechsteKrone, type BaumRaster } from './streukarten.js';
import { hofwuchs } from './wirtshof.js';
import { torfboden, torfwuchs } from './torfstadel.js';
import { WIESE_UNVERAENDERT, WINDRICHTUNG, wuchszug } from './bergwiese.js';
import { DORFWIESE_AN, DORFWIESEN_RAND_GLSL, HOFNARBE_GLSL, RASENWECHSEL, blockanteil, dorfhalm, dorfsaum, dorfwiesenAnteil, dorfwiesenzug, hofflaeche, lagergras } from './dorfwiese.js';
import { einfahrtwuchs } from './hofzufahrt.js';
import wildplan from '../../content/wildwuchs.json';
import { altgras } from './ortsgehoelz.js';
import { graslicht } from './wildwuchs.js';
import { mitLiegegras, grasring, grasprofilGlsl, ufermaske, UFER_GLSL, zonenende, halmmittel, grundduerre, talduerre, reliefduerre,
  ADERMITTEL, WIESENBILD_GLSL, NAHANTEIL, MITTELANTEIL, WURZELANTEIL, NARBENMITTEL, BLATT_GLSL } from './grasfluss.js';
import { ORTSWIESE } from './milbingerlicht.js';
import { wehrdeckung } from './ufersicht.js';
import { spielblick } from './pflanzensicht.js';
import { HAUSFUSS_AN, WEHRZIEL_AN, FOERSTERVORLAGE_AN, ZEICHENFOLGE, BERGWIESE_AN, GRASFLUSS_AN, GRASFERN_AN, LICHTUNGSGRAS_AN, WEGSAUM_AN, WELTLOOK_AN, WELTPROGRAMME_AN, GRAS_ECHT, GRAS_FEIN, GRAS_VIEL, PINSEL_AN, HOF_BILDTAKT_AN, HOF_GRAS_AN, HOFNARBE_AN, HOFKRAUT_AN, HAUSAUSBAU_AN, MILBINGERDETAIL_AN, LOOK_FELS_AN, ORTS_BILDTAKT_AN, WEHRUFER_AN } from './echt.js';
import { dorfatlas, wiesengrasTextur, ladeHorstAtlas, leereHorstTextur, HORST_BLUME, HORST_GRUEN, HORST_HALM, HORST_KRAUT, HORST_SCHWELLE, HORST_STROH, HORST_ZAHL } from './grashorst.js';
import { HOF_UNIFORM } from './hofplatz.js';
import { PINSEL_BAND_GLSL } from './pinsel.js';
import type { Biom, Weltdaten } from './osm.js';
import { hoeheAufFlaeche, mikrorelief, type HoehenFeld } from './lod.js';

/** Halbe Kantenlänge des Halmfelds in Metern. */
export const TEPPICH_HALB = 30;
/** Halmzelle in Metern bei voller Qualität — ein Halm je Zelle, also 25 je m². */
export const TEPPICH_ZELLE = 0.2;
/**
 * D266: Mit `GRAS_ECHT` 0,15 m (44 statt 25 Halme je m² im 30-m-Teppich). Zwischen 12 und 30 m las die
 * Wiese mit 25 je m² als einzelne Sprossen. Kostet ~0,35 Mio Dreiecke mehr; am M1 zu messen (A-16).
 */
export const TEPPICH_ZELLE_ECHT = 0.15;
/** D272 (`?gras=3`): Foto-Büschel statt Halme — Zelle 15 cm im Teppich (44 Büschel je m²), 12 cm im Nahfeld (69 je m²). */
export const TEPPICH_ZELLE_FEIN = 0.15;
export const NAH_ZELLE_FEIN = 0.12;
/** Ab dieser Bewegung wird die Feldtextur neu gefüllt. */
export const TEPPICH_NACHZIEHEN = 4;
/**
 * G-141: So viele Millisekunden je Bild dürfen alle Ringe zusammen nachziehen. 3 ms lassen bei 60 Hz
 * gut 13 ms fürs Bild; die Füllung des 30-m-Teppichs verteilt sich damit auf ~15–20 Bilder.
 */
export const TEPPICH_FRIST_MS = 3;
/**
 * D235: Nahfeld für die dichte Wiese — zweite Halmschicht bis 12 m mit 7-cm-Zelle (~200 Halme je m²
 * bei Dichte 1), über dem 30-m-Teppich. Nur auf voller Qualität (`Qualitaet.gras` ≥ 1).
 */
export const NAH_HALB = 12;
/**
 * D247: Fernring für die Sichtweite „weit“ (`Qualitaet.weite`) — gröbere Zelle, breitere Halme,
 * innen ausgespart und genau dort eingeblendet, wo der 30-m-Teppich ausblendet. Nah- und
 * Mittelfeld bleiben damit Halm für Halm wie bisher; nur dahinter steht jetzt noch Wiese.
 */
export const FERN_ZELLE = 0.45;
export const NAH_ZELLE = 0.07;
/**
 * D268 (`?gras=1` / `?echt=1`): Nahfeld auf 8 m verkürzt und auf 4,5-cm-Zelle verdichtet (~490 statt ~200
 * Halme je m²) bei **gleich vielen Instanzen** (356² gegen 343²) — Wiese wie Rasen, wo man sie anfasst,
 * und dünnere Halme (Faktor `NAH_BREITE_ECHT`). Dahinter übernimmt der 30-m-Teppich mit 15 cm (D266).
 * D747: 8 auf 7,6 m; die gut 9 % weniger Halme zahlen das Hofkraut, der 30-m-Teppich läuft darunter ohnehin durch.
 */
export const NAH_HALB_ECHT = HOFKRAUT_AN ? 7.6 : 8;
export const NAH_ZELLE_ECHT = 0.045;
const NAH_BREITE_ECHT = 0.7;
/** Uferabschnitt um die D531-Fahrt. Kern und Auslauf gelten im Feld und im Shader. */
const WEHR_HALMFELD = { x: 1072, z: 879, rx: 55, rz: 30, kern2: .36 };

/** Wie dicht Gras je Biom steht (0…1). Wald trägt Moos und Farn, kein Rasen. */
const DICHTE: Record<Biom, number> = {
  wiese: 1.0, gebuesch: 0.75, wald: 0.22, acker: 0.45, ruine: 0.55,
  siedlung: 0.4, industrie: 0.25, fels: 0.12, unbekannt: 0.35, wasser: 0,
  // G-143: Hochmoor trägt Wollgras und Pfeifengras in Bulten, dazwischen Torfmoos ohne Halm.
  moor: 0.6,
};
/** Halmhöhe je Biom in Metern (Mittel); ungemähte Wiese steht höher als Hof und Waldrand. */
const HOEHE: Record<Biom, number> = {
  wiese: 0.55, gebuesch: 0.5, wald: 0.3, acker: 0.4, ruine: 0.45,
  siedlung: 0.25, industrie: 0.3, fels: 0.2, unbekannt: 0.35, wasser: 0, moor: 0.4,
};

/** Ein Halm: drei Viereckstufen und eine Spitze, x in Halbbreiten, y von 0 bis 1. */
function baueHalm(faecher = false): THREE.BufferGeometry {
  // Zwei Blätter aus einem Fuß. Z markiert das kürzere Seitenblatt.
  // Die Aufteilung erhält fünf Dreiecke und braucht einen zusätzlichen Vertex.
  const pos = faecher ? [
    0, 0, 0, -.92, .17, 0, .85, .17, 0, -.48, .61, 0, 0, 1, 0,
    -.85, .29, 1, .85, .29, 1, 0, .67, 1,
  ] : [];
  const idx = faecher ? [0, 1, 2, 1, 3, 2, 2, 3, 4, 0, 5, 6, 5, 7, 6]
    : [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6];
  if (!faecher) {
    for (const y of [0, 0.3, 0.62]) { const b = 1 - y * 0.75; pos.push(-b, y, 0, b, y, 0); }
    pos.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Wert egal, der Vertex-Shader setzt `objectNormal` selbst. Ohne das Attribut schaltet three
  // ab r18x auf FLAT_SHADED, dann fehlt `vNormal` und der Teppich kompiliert nicht (ADR-0015).
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

/**
 * D272: Zwei gekreuzte Karten je Instanz (je 2 Höhenstufen für die Biegung), `position.z` kennzeichnet
 * die Karte (0/1) und wählt im Shader die Achse; `uv.y` = 1 − Höhe (Zeile 0 der Textur ist oben).
 */
function baueHorst(fern = false): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let k = 0; k < 2; k++) {
    const o = pos.length / 3;
    for (const y of fern ? [0, 1] : [0, 0.5, 1]) for (const x of [-1, 1]) { pos.push(x, y, k); uv.push((x + 1) / 2, 1 - y); }
    idx.push(o, o + 1, o + 3, o, o + 3, o + 2);
    if (!fern) idx.push(o + 2, o + 3, o + 5, o + 2, o + 5, o + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Auch auslaufende Grasringe respektieren die trockenen Böden der erhaltenen Moorhütten. */
export function mitMoorhuettenboden(weg: WegTest, welt: Weltdaten, feld: HoehenFeld): WegTest {
  const gebaeude = welt.gebaeude.filter(haus => istHochrunst(haus.art, haus.punkte) || torfhuettenKoerper(haus.punkte));
  const innen = hausTest({ ...welt, gebaeude }, feld, .4);
  const feldrain = weg.zumFeldrain;
  return Object.assign((x: number, z: number) => weg(x, z) || innen(x, z), {
    zurWegkante: weg.zurWegkante,
    zumFeldrain: feldrain && ((x: number, z: number) => {
      const probe = feldrain(x, z);
      return probe && !innen(x, z) ? probe : undefined;
    }),
  });
}

export interface Grasteppich {
  mesh: THREE.Object3D;
  vorlauf?: THREE.Mesh;
  /** Je Bild: Zeit und Kamera für Wind und Randausblendung. */
  setzeZeit(t: number): void;
  /**
   * Feld um (mx, mz) neu füllen, wenn weit genug gegangen (G-141). Gefüllt wird zeilenweise in einen
   * Hinterpuffer, bis `frist` (`performance.now()`) erreicht ist — mindestens eine Zeile je Aufruf;
   * erst die volle Füllung wird sichtbar. Ohne `frist` alles in einem Zug (erstes Bild).
   * Gibt true zurück, solange in diesem Aufruf gefüllt wurde.
   */
  ziehNach(mx: number, mz: number, frist?: number): boolean;
  dispose(): void;
}

/** D1093: Dichte und Halmhöhe im Waldraster nach dem Abstand `rand` zum nächsten Kronenrand (negativ: unter der Krone). */
export function lichtungswuchs(dichte: number, hoehe: number, rand: number, horst: number): [dichte: number, hoehe: number] {
  const licht = THREE.MathUtils.smoothstep(rand, -.8, 5);
  return [Math.max(dichte, THREE.MathUtils.lerp(dichte, .78 + .22 * horst, licht)), THREE.MathUtils.lerp(hoehe, .32 + .26 * horst, licht)];
}

/**
 * Grasteppich bauen. `faktor` ist die Qualitätsstufe (`Qualitaet.gras`): Bei 0,5 ist die Zelle
 * √2-mal so gross, also halb so viele Halme.
 */
/** D1367: Wassertiefe in Metern, bis zu der Halme der überfluteten Wiese über den Spiegel reichen. */
const FLUTGRAS = .5;

export function baueGrasteppich(
  feld: HoehenFeld, aufWeg: WegTest, faktor = 1,
  halb = TEPPICH_HALB, grundZelle = GRAS_FEIN ? TEPPICH_ZELLE_FEIN : GRAS_ECHT ? TEPPICH_ZELLE_ECHT : TEPPICH_ZELLE,
  /** Fernring (D247): halbe Kantenlänge des inneren Teppichs, der hier ausgespart wird. 0 = keiner. */
  innen = 0,
  /**
   * Meter je Feldtexel. 1 für die inneren Ringe; der Fernring nimmt 3 — bei 1 m kostete sein
   * Nachziehen gemessen 260–330 ms (23.000 Texel), ein Ruckler alle zehn Meter Lauf (D247).
   */
  texel = 1,
  strassenmaske?: QuerschnittGrasmaske,
  wiesenbereich?: Wiesenbereich,
  nurWiesenbereich = false,
  moor = false,
  strassenwuchs?: Strassenwuchsfeld,
  talflur = false,
  /** D1093: Kronen des Bestands; ohne Raster bleibt die Dichte je Biom. */
  kronen?: BaumRaster | null,
): Grasteppich {
  /** D1367: Die Flut steht auf der Wiese. Bis `FLUTGRAS` Meter ragt das Gras heraus; im alten Bach wuchs vorher schon keines. */
  const flutwiese = feld.staubecken?.plan.auslauf ? feld.staubecken : undefined;
  const grastiefe = (x: number, z: number) => { const t = feld.wasserTiefe(x, z); return flutwiese && t > .02 && t < FLUTGRAS && flutwiese.umfasst(x, z, 0) && flutwiese.ohne.wasserTiefe(x, z) <= .02 ? 0 : t; };
  const foto = GRAS_FEIN || nurWiesenbereich;
  const wildwiese = MILBINGERDETAIL_AN && nurWiesenbereich;
  const kontakt = wildwiese ? wiesenbereich?.kontakt : undefined;
  const tuersperre = wildwiese ? wiesenbereich?.tuersperre : undefined;
  const viel = GRAS_VIEL || foto;
  const echt = GRAS_ECHT || viel;
  // D255: gezielte Vergleichsprobe; ohne Parameter bleibt der bestehende Look.
  // Alle Ringe verwenden denselben ortsfesten Faktor, ohne neue Geometrie.
  // D310: Vergleichsschalter am Hof. Halme ohne Fläche brauchen keine weitere Shaderarbeit.
  const parameter = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const regelwiese = WELTLOOK_AN || ((talflur || WEHRUFER_AN) && !parameter.has('uferhalme') && !parameter.has('grasrand'));
  const wiesenmodus = parameter.get('wiesenbild') ?? (regelwiese ? '5' : null);
  const wiesengras = !viel && wiesenmodus === '5';
  const wiesenbild = !viel && (wiesengras || wiesenmodus === '1' || wiesenmodus === '2' || wiesenmodus === '3' || wiesenmodus === '4');
  const wiesenfaecher = wiesenbild && wiesenmodus !== '1';
  const wiesenhorste = wiesenbild && (wiesenmodus === '4' || wiesengras);
  const wiesenmatt = wiesenbild && (wiesenmodus === '3' || wiesenhorste);
  const moorsaum = moor && wiesengras && parameter.get('moorsaum') !== '0';
  const talsaum = talflur && wiesengras;
  const berg = BERGWIESE_AN && wiesengras && !moor;
  const fluss = GRASFLUSS_AN && berg && halb >= TEPPICH_HALB ? grasring(halb, innen) : null;
  const mittelbild = berg && (GRASFLUSS_AN || GRASFERN_AN) && halb >= TEPPICH_HALB;
  const fernbild = mittelbild && innen > 0;
  const dorfwiese = DORFWIESE_AN && berg && !fernbild;
  const feinufer = fernbild && talsaum && texel === 3;
  const uferFrei = (x: number, z: number) => feld.biom(x, z) === 'wiese' && grastiefe(x, z) <= .02
    && (!feld.wildbach || (feld.wildbach.profil(x, z)?.rand ?? Infinity) > feld.wildbach.plan.kiessaum)
    && !aufWeg(x, z) && !gesperrt(x, z, 'streu') && (strassenwuchs?.probe(x, z)?.gras ?? 1) > 0;
  const narbenkontakt = wiesengras && GRASNARBE_AN && !fernbild;
  const moorhalme = moor && !viel && !wiesenbild;
  const teppichspar = parameter.get('teppichspar') !== '0';
  const freieHalmwiese = !foto && !ORTS_BILDTAKT_AN && !HOF_GRAS_AN && teppichspar;
  const sparsam = (HOF_GRAS_AN || ORTS_BILDTAKT_AN || freieHalmwiese) && teppichspar;
  const grasfensterweit = !viel && sparsam && (parameter.get('grasfensterweit') ?? (WELTLOOK_AN || WEHRUFER_AN || ORTS_BILDTAKT_AN ? '1' : '0')) === '1'
    && parameter.get('halmfenster') !== '0' && parameter.get('schattenart') !== 'variance';
  const schneideAb = (bedingung: string) => sparsam
    ? `if (${bedingung}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }` : '';
  const strukturAn = parameter.get('grasstruktur') === '1';
  // D521: Die Weltzelle bestimmt, welche Halme am Rand ihre volle Höhe behalten.
  const randProbe = freieHalmwiese && halb === TEPPICH_HALB && innen === 0
    && parameter.get('ziel') === 'stauwehr' && parameter.get('grasrand') === '1';
  const uferModus = parameter.get('uferhalme') ?? '3';
  const uferProbe = WEHRUFER_AN && !wiesenbild && !viel && innen === 0 && (uferModus === '1' || uferModus === '2' || uferModus === '3');
  const uferwiese = uferProbe && uferModus !== '1';
  const uferbueschel = uferProbe && uferModus === '3';
  const halmfilter = !foto && !wiesengras && (GRAS_ECHT || uferwiese || wiesenbild || moorhalme);
  const aussen = fluss ? zonenende(fluss.aus) : randProbe ? 26 : Number((halb * 0.98).toFixed(1));
  /** Texel der Feldtextur je Kante, mit Rand über das Halmfeld hinaus. */
  // D1535. Feldrand umfasst den gesamten Laufweg und den bilinearen Filter
  // einschließlich Abrunden des Ursprungs um bis zu einen Texel.
  const reichweite = fluss ? aussen + fluss.reserve : halb;
  const FELD_TEXEL = 2 * Math.ceil((fluss ? reichweite + 1.5 * texel : halb + 4) / texel);
  const bodenOhneWeg = feld.feldwegrelief ? { ...feld, feldwegrelief: undefined } : feld;
  const wegsohle = (talsaum || moorsaum) && feld.feldwegrelief ? baueHalmsohle(feld, FELD_TEXEL * texel, fernbild) : undefined;
  // Das tiefere Blattwerk trägt den Bestand. Die gröbere Verteilung reduziert
  // Nah- und Mittelringlast, während der Fernring die bestehende Auflösung hält.
  const wiesenraster = wiesenbild && innen === 0 ? (HOFKRAUT_AN ? (halb < TEPPICH_HALB ? 1.32 : 1.24) : (halb < TEPPICH_HALB ? 1.24 : 1.15)) : 1;
  // Ein Horst zeichnet Dutzende Blätter. Im Nahfeld schließen kleinere Jungpflanzen die Lücken.
  const pflanzabstand = fluss ? fluss.abstand : innen > 0 ? .81 : halb < TEPPICH_HALB ? (berg ? .265 : .29) : .38;
  const zelle = (wiesengras ? pflanzabstand : grundZelle * wiesenraster) / Math.sqrt(Math.max(0.1, faktor));
  // Der Ursprung liegt bei -n/2. Nur ganze Zellpaare ergänzen, sonst
  // verschiebt ein Paritätswechsel das Raster samt Hash um eine halbe Zelle.
  const grundzahl = Math.ceil(2 * halb / zelle);
  const n = fluss ? grundzahl + 2 * Math.ceil(reichweite / zelle + .5 - grundzahl / 2) : grundzahl;
  // Im Fernring reichen Fuß und Spitze. Der mittlere Knick entfällt,
  // die beiden gekreuzten Karten behalten ihre Wurzel auf dem Hang.
  const halm = foto || wiesengras ? baueHorst(!!fluss?.ein) : baueHalm(wiesenfaecher);
  // Foto-Büschel haben eigene, vom Atlas abhängige Ausdehnungen.
  // D464: auch an der Zielbild-Felsmulde in Kacheln — dort ist der ganze 30-m-Teppich freigehalten (Dichte 0), und
  // ohne Kacheln liefen trotzdem 1,9 Mio. Dreiecke durch den Vertex-Shader (8 ms je Bild am M1, nichts davon sichtbar).
  const kachelnAn = (HOF_BILDTAKT_AN && HOF_GRAS_AN && !foto) || nurWiesenbereich || LOOK_FELS_AN || freieHalmwiese || grasfensterweit;
  // VSM zeichnet auch reine Schattenempfänger zwischen Kameraprüfung und Farbpass.
  const halmfenster = grasfensterweit || (freieHalmwiese && !viel && parameter.get('schattenart') !== 'variance' && parameter.get('halmfenster') !== '0');
  // D574. Größere Fenster im Fernring ändern nur die Aufteilung der
  // ganzzahligen Rasterkoordinaten, die Shader-Saat und Halme bleiben gleich.
  const fernfenster = (WEHRUFER_AN || fluss) && innen > 0 && grasfensterweit && !nurWiesenbereich
    && parameter.get('fernfenster') !== '0';
  // D1491: Nur die Netze einstufen. Ein Rang auf der Gruppe würde auch den
  // Gruppenrang ändern und die Halme hinter Boden und Straße verschieben.
  const rang = innen > 0 ? ZEICHENFOLGE.ferngras : halb < TEPPICH_HALB ? 0 : ZEICHENFOLGE.teppich;
  const deckung=WEHRZIEL_AN ? wehrdeckung(feld) : undefined;
  const kachelZellen = kachelnAn ? Math.ceil((fernfenster ? 16 : 8) / zelle) : n;

  let daten = new Float32Array(FELD_TEXEL * FELD_TEXEL * 4);
  const feldTextur = new THREE.DataTexture(daten, FELD_TEXEL, FELD_TEXEL, THREE.RGBAFormat, THREE.FloatType);
  feldTextur.magFilter = feldTextur.minFilter = THREE.NearestFilter;
  feldTextur.needsUpdate = true;
  // Bodenfarbe am selben Ort (linear): Der Halm wächst aus ihr heraus und geht zum Rand des Rings
  // ganz in sie über — sonst endet der Teppich als Kante (erster Render, Wiese 08.10.2026).
  // Foto-Horste beziehen ihre Farbe vollständig aus dem Atlas.
  let ton = new Float32Array(foto ? 0 : daten.length);
  const tonTextur = foto ? null : new THREE.DataTexture(ton, FELD_TEXEL, FELD_TEXEL, THREE.RGBAFormat, THREE.FloatType);
  if (tonTextur) {
    tonTextur.magFilter = tonTextur.minFilter = THREE.NearestFilter;
    tonTextur.needsUpdate = true;
  }
  const farbe = new THREE.Color();

  const hofkarte = dorfwiese ? {value:null as THREE.Texture|null} : null;
  if (hofkarte && typeof document!=='undefined') void dorfatlas().then(t=>{hofkarte.value=t;})
    .catch(f=>console.warn('Hofwiese verwendet die Bergwiesenkarte',f));
  const uniforms = {
    ...(wegsohle && {
      uHalmsohle: { value: wegsohle.karte }, uSohlenRahmen: { value: wegsohle.rahmen },
      uSohlenUrsprung: { value: wegsohle.ursprung },
    }),
    uZeit: { value: 0 },
    uFeld: { value: feldTextur },
    uTon: { value: tonTextur },
    /** Weltlage von Texel (0,0) und 1/Texelzahl. */
    uFeldUrsprung: { value: new THREE.Vector3(0, 0, 1 / FELD_TEXEL) },
    /** Halmraster: Mitte in ganzen Zellen, Zellgrösse in Metern. */
    uRaster: { value: new THREE.Vector3(0, 0, zelle) },
    uMitte: { value: new THREE.Vector2() },
    uFuss: { value: new THREE.Color(PALETTE.streu.grasFuss) },
    uSpitze: { value: new THREE.Color(PALETTE.streu.grasSpitze) },
    uKarte: { value: wiesengras ? wiesengrasTextur() : foto ? leereHorstTextur() : null },
    /** D272: Rechteck je Kachel im Atlas (x, y, Breite, Höhe) und ihre Kantenlänge in Metern. */
    uKachel: { value: Array.from({ length: HORST_ZAHL }, () => new THREE.Vector4(0, 0, 1, 1)) },
    uKachelGr: { value: new Float32Array(HORST_ZAHL).fill(0.25) },
  };
  if (foto) {
    void ladeHorstAtlas().then((a) => {
      uniforms.uKarte.value = a.textur;
      a.kacheln.slice(0, HORST_ZAHL).forEach((k, i) => { uniforms.uKachel.value[i].set(...k.rect); uniforms.uKachelGr.value[i] = k.groesse; });
    });
  }

  const material = new THREE.MeshStandardMaterial({
    // D266: Mit `echt` matt — bei 0,85 glänzte jede Spitze im Streiflicht grau-weiss.
    vertexColors: false, roughness: echt || uferwiese || wiesenbild || moorhalme ? 1 : 0.85, metalness: 0, side: THREE.DoubleSide,
  });
  // Bei subpixelbreiten Halmen kann die Pixelmitte ausserhalb des Dreiecks liegen.
  // MSAA interpoliert die Halmwerte deshalb an einer gedeckten Probe.
  const halmDaten = `centroid varying vec3 vHalmFarbe;
${halmfilter || wiesengras ? 'centroid varying vec3 vUntergrund;' : ''}
centroid varying float vHalmY;
centroid varying float vQ;
centroid varying vec2 vKartenUv;${dorfwiese ? '\ncentroid varying float vDorfwiese, vHofstroh; centroid varying vec3 vTrieb;' : ''}`;
  material.onBeforeCompile = (shader) => {
    mitWindfeld(shader);
    Object.assign(shader.uniforms, uniforms, feld.trittweg?.uniforms, HAUSFUSS_AN ? FUSSMASKE : undefined);
    if (dorfwiese) shader.uniforms.uRasenwechsel = RASENWECHSEL;
    if (hofkarte) shader.uniforms.uHofkarte = hofkarte;
    if (narbenkontakt) shader.uniforms.uGrasnarbenAlbedo = GRASNARBEN_ALBEDO;
    if (HOF_GRAS_AN) Object.assign(shader.uniforms, {
      uHofMitte: HOF_UNIFORM.mitte, uHofGras: HOF_UNIFORM.gras,
      uHofGrasRahmen: HOF_UNIFORM.grasRahmen,
    });
    if (wiesenbereich) shader.uniforms.uWiesenbereich = { value: wiesenbereich.rahmen };
    if (tuersperre) Object.assign(shader.uniforms, { uTuersperre: { value: tuersperre.textur }, uTuersperreUrsprung: { value: tuersperre.ursprung } });
    if (kontakt) Object.assign(shader.uniforms, {
      uWiesenKontakt: { value: kontakt.textur }, uWiesenKontaktRahmen: { value: kontakt.rahmen },
      uWiesenKontaktTeil: { value: kontakt.wiesenTeil },
    });
    if (strassenmaske) Object.assign(shader.uniforms, {
      uStrassenGras: { value: strassenmaske.textur },
      uStrassenGrasRahmen: { value: strassenmaske.rahmen },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
${HOF_GRAS_AN ? 'uniform vec2 uHofMitte;\nuniform sampler2D uHofGras;\nuniform vec4 uHofGrasRahmen;' : ''}
${fernbild ? BODENRAUSCHEN_GLSL + WIESENBILD_GLSL + BLATT_GLSL : ''}
${narbenkontakt ? `uniform sampler2D uGrasnarbenAlbedo;
${BODENRAUSCHEN_GLSL}
${BODENSCAN_LAGE_GLSL}
vec3 narbeAmHalm(vec2 ort) {
  // Rund 6 cm Boden am Fuß zusammenfassen. Dadurch springen einzelne helle
  // Körner und Blattspitzen beim Filtern zwischen den Halmen nicht hervor.
  vec2 uv = ort * .5;
  float wechsel = scanMischung(ort);
  if (wechsel == 1.) return textureLod(uGrasnarbenAlbedo, scanZweit(uv), 5.).rgb;
  vec3 grund = textureLod(uGrasnarbenAlbedo, uv, 5.).rgb;
  if (wechsel == 0.) return grund;
  return mix(grund, textureLod(uGrasnarbenAlbedo, scanZweit(uv), 5.).rgb, wechsel);
}` : ''}
${feld.trittweg?.glsl ?? ''}
${wegsohle ? halmsohleGlsl(fernbild) : ''}
${strassenmaske ? 'uniform sampler2D uStrassenGras;\nuniform vec4 uStrassenGrasRahmen;' : ''}
${wiesenbereich ? WIESENBEREICH_GLSL : ''}${HAUSFUSS_AN ? FUSSMASKE_GLSL : ''}
${wildwiese ? WIESENWUCHS_GLSL : ''}
${kontakt ? wiesenKontaktGlsl() : ''}${tuersperre ? TUERSPERRE_GLSL : ''}
${halmfenster ? 'attribute vec3 aFenster;' : 'attribute vec2 aZelle;'}
uniform float uZeit;
uniform sampler2D uFeld;${dorfwiese ? '\nuniform sampler2D uRasenwechsel;' : ''}
uniform sampler2D uTon;
uniform vec3 uFeldUrsprung;
uniform vec3 uRaster;
uniform vec2 uMitte;
uniform vec3 uFuss;
uniform vec3 uSpitze;
${halmDaten}
uniform sampler2D uKarte;
uniform vec4 uKachel[${HORST_ZAHL}];
uniform float uKachelGr[${HORST_ZAHL}];
float halmHash(vec2 p) { p = mod(p, 4096.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float halmRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(halmHash(i), halmHash(i + vec2(1.0, 0.0)), f.x),
             mix(halmHash(i + vec2(0.0, 1.0)), halmHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Bilinear von Hand: Float-Texturen filtern nicht überall linear.
${wiesengras ? 'vec2 probengradient;' : ''}
vec4 bilinear(sampler2D tex, vec2 welt${feinufer ? ', bool ufer' : ''}) {
  vec2 t = (welt - uFeldUrsprung.xy) / ${texel.toFixed(1)} - 0.5;
  vec2 i = floor(t), f = t - i;
  float s = uFeldUrsprung.z;
  vec4 a = texture2D(tex, (i + vec2(0.5, 0.5)) * s), b = texture2D(tex, (i + vec2(1.5, 0.5)) * s);
  vec4 c = texture2D(tex, (i + vec2(0.5, 1.5)) * s), d = texture2D(tex, (i + vec2(1.5, 1.5)) * s);
  ${wiesengras ? `probengradient = vec2(mix(b.r-a.r,d.r-c.r,f.y), mix(c.r-a.r,d.r-b.r,f.x)) / ${texel.toFixed(1)};` : ''}${feinufer ? UFER_GLSL : ''}
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`)
      .replace('#include <beginnormal_vertex>', `
${halmfenster ? `  int spalten = int(aFenster.z);
  vec2 aZelle = aFenster.xy + vec2(gl_InstanceID % spalten, gl_InstanceID / spalten);` : ''}
  vec2 zelleW = uRaster.xy + aZelle;
  float h1 = halmHash(zelleW), h2 = halmHash(zelleW + 17.3), h3 = halmHash(zelleW + 41.9);
  float h4 = halmHash(zelleW + 73.1), h5 = halmHash(zelleW + 97.7);
  vec2 ort = (zelleW + vec2(h1, h2)) * uRaster.z;
  float abst = distance(ort, uMitte);
  ${fluss ? grasprofilGlsl(fluss) : `float rand = ${innen > 0
    // Fernring: blendet ein, wo der innere Teppich ausblendet (dieselbe Kurve), und läuft spät aus.
    ? `smoothstep(${(innen * 0.45).toFixed(1)}, ${(innen * 0.98).toFixed(1)}, abst)
      * (1.0 - smoothstep(${(halb * 0.7).toFixed(1)}, ${(halb * 0.98).toFixed(1)}, abst))`
    : `1.0 - smoothstep(${(halb * 0.45).toFixed(1)}, ${aussen.toFixed(1)}, abst)`};`}
  ${schneideAb(randProbe ? 'rand == 0.0 || halmHash(zelleW + 89.4) >= rand' : 'rand == 0.0')}
  ${uferbueschel ? `
  // Das Halmbild bleibt im Weltmaßstab verankert. Jede Gruppe erhält einen
  // versetzten Fuß und eine eigene Bodenbreite. Die Wurzel rückt vor den Maskentests.
  vec2 uferVersatz = (ort - vec2(${WEHR_HALMFELD.x}.0, ${WEHR_HALMFELD.z}.0)) / vec2(${WEHR_HALMFELD.rx}.0, ${WEHR_HALMFELD.rz}.0);
  float uferGebiet = 1.0 - smoothstep(${WEHR_HALMFELD.kern2}, 1.0, dot(uferVersatz, uferVersatz));
  vec2 horstZelle = floor(ort / .82);
  float horstSaat = halmHash(horstZelle + 29.0);
  vec2 horstFuss = (horstZelle + vec2(.5)
    + vec2(horstSaat - .5, halmHash(horstZelle - 21.0) - .5) * .44) * .82;
  vec2 horstAbstand = ort - horstFuss;
  ort = horstFuss + horstAbstand * mix(1.0, mix(.26, .53, horstSaat), uferGebiet);` : ''}
  ${foto && innen === 0 ? `// D272: Die unveränderte Fernmaske zuerst prüfen, vor Boden-, Weg- und Wuchstexturen.
  float spreiz = smoothstep(7.0, 14.0, abst);
  float fernmaske = step(halmHash(zelleW + 23.1), mix(1.0, ${nurWiesenbereich ? '0.45' : '0.25'}, spreiz));
  ${schneideAb('fernmaske == 0.0')}` : ''}
  ${wiesenbereich ? `
  float ortsgewicht = wiesenbereichGewicht(ort);
  if (${nurWiesenbereich ? 'ortsgewicht <= 0.0' : 'ortsgewicht >= 1.0'}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }` : ''}
  ${feld.trittweg ? `if (smoothstep(0.0,.45,hofTritt(ort)) > h4) {
    gl_Position = vec4(2.0,2.0,2.0,1.0); return;
  }` : ''}
  ${strassenmaske ? `
  vec2 uvStrasse = (ort - uStrassenGrasRahmen.xy) * uStrassenGrasRahmen.zw;
  if (all(greaterThanEqual(uvStrasse, vec2(0.0))) && all(lessThan(uvStrasse, vec2(1.0)))
      && texture2D(uStrassenGras, uvStrasse).r > 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }` : ''}
  vec4 boden = bilinear(uFeld, ort${feinufer ? ', true' : ''});
  ${wiesengras ? 'vec2 hanggradient = probengradient;' : ''}
  ${grasfensterweit ? schneideAb('boden.g <= 0.0') : ''}
  // Horst erreicht höchstens 1,8; die nachfolgenden Dichtemasken schwächen nur ab.
  // 1,81 lässt Rundungsspielraum. Die Wildwiese hat einen eigenen Verstärkungsfaktor.
  ${!wildwiese ? schneideAb(wiesenbild ? 'h3 > boden.g' : 'h3 > 1.81 * boden.g') : ''}
  ${wiesenbild ? `
  // Ein zusammenhängendes Blattwerk mit höherem Aufwuchs auf begünstigten
  // Bodenstücken. Die Schutzmaske folgt derselben bilinearen Weltprobe.
  float freiesUfer = smoothstep(.08, .50, boden.a);
  float dicht = boden.g * mix(.65, 1.0, freiesUfer);` : `
  // D225: Wo wenig Gras steht (Wald, Acker), wächst es in Horsten (~5 m) mit kahlen Stellen
  // dazwischen — dort zeigt sich der gescannte Boden (D223). Volle Wiese (Dichte 1) bleibt geschlossen.
  float horst = smoothstep(0.4, 0.75, halmRauschen(ort * 0.18 + 3.7)) * 1.8;
  float dicht = boden.g * mix(1.0, horst, 1.0 - boden.g);`}
  ${uferProbe ? `
  // Zwei Größen von Horsten. Dazwischen bleibt feuchter Kies und Boden sichtbar.
  float uferhorst = smoothstep(.27, .79, halmRauschen(ort * .79 + 13.0));
  ${uferbueschel ? '' : `
  vec2 uferVersatz = (ort - vec2(${WEHR_HALMFELD.x}.0, ${WEHR_HALMFELD.z}.0)) / vec2(${WEHR_HALMFELD.rx}.0, ${WEHR_HALMFELD.rz}.0);
  float uferGebiet = 1.0 - smoothstep(${WEHR_HALMFELD.kern2}, 1.0, dot(uferVersatz, uferVersatz));`}
  float freiesUfer = smoothstep(.06, .48, boden.a);
  float horstFeld = smoothstep(.18, .72, horst / 1.8 * .55 + halmRauschen(ort * .37 - 7.0) * .45);
  float uferWuchs = uferhorst * (.58 + .42 * horstFeld);
  ${uferwiese ? `
  float uferDichte = boden.g * mix(.60, 1.64, mix(uferhorst, horstFeld, .38));
  dicht = mix(dicht, freiesUfer * uferDichte, uferGebiet);`
    : 'dicht *= mix(1.0, freiesUfer * mix(.42, 1.0, uferWuchs), uferGebiet);'}` : ''}
  ${strukturAn && !wiesenbild ? `
  // Besonders volle Wiesen erhalten zusammenhaengende, sanfte Hoehen- und
  // Dichteunterschiede. Die Maske bleibt am Weltort verankert und veraendert
  // keine Weg-, Wasser- oder Bauwerksfreihaltung; null Dichte bleibt null.
  float wiesenAnteil = smoothstep(0.7, 0.95, boden.g);
  float wiesenStruktur = clamp(horst / 1.8, 0.0, 1.0);
  dicht *= mix(1.0, mix(0.82, 1.0, wiesenStruktur), wiesenAnteil);
  ` : ''}
  ${viel ? `
  // D271: Arten in ~10-m-Flecken (Stroh), Kraut in kleineren (~5 m) mit je Halm 35 % Anteil.
  // Büschel: Rauschen auf ~1,2 m lässt 45 % der Dichte zwischen den Horsten stehen — der Boden scheint durch.
  float stroh = smoothstep(${foto ? '0.58, 0.70' : '0.52, 0.66'}, halmRauschen(ort * 0.09 + 19.0));
  float kraut = (1.0 - stroh) * step(0.62, halmRauschen(ort * 0.2 + 51.0)) * step(h2, 0.35);
  dicht *= mix(${foto ? (nurWiesenbereich ? '0.42' : '0.3') : '0.55'}, 1.0, smoothstep(0.3, 0.55, halmRauschen(ort * 0.8 + 71.0)));` : ''}
  ${wildwiese ? `vec2 wuchs = wiesenWuchs(ort);
  dicht *= mix(.23,1.28,smoothstep(.06,.69,wuchs.x - wuchs.y*.16));
  stroh = max(stroh*.56, smoothstep(.26,.76,wuchs.y));
  kraut = max(kraut, step(h2,wuchs.x*.31)*(1.0-stroh));
  float blueten = .010 + wuchs.x*.048*(1.0-stroh);` : ''}
  ${kontakt ? `vec2 haus = wiesenHauskontakt(ort);
  float tritt = smoothstep(.52,.93,haus.r);
  dicht = mix(dicht,max(dicht,boden.g*(.17 + .71*wuchs.x)),tritt);
  dicht *= 1.0 - smoothstep(.13,.55,haus.g);
  stroh = mix(stroh,max(stroh,.50),tritt*.78);` : ''}${tuersperre ? '\n  dicht *= 1.0 - tuersperre(ort);' : ''}
  ${foto ? `
  // D272: Kachel je Weltzelle — grüne Büschel im Normalfall, trockene in den Strohflecken.
  // D272: Kachel je Weltzelle — grüne Büschel im Normalfall, trockene in Strohflecken, Kraut in Krautflecken
  // (35 % der Zellen dort), Blüten als Akzent in 3 % aller Zellen.
  float h6 = halmHash(zelleW + 5.7), h7 = halmHash(zelleW + 11.3);
  int kachel = min(int(h6 * ${HORST_GRUEN}.0), ${HORST_GRUEN - 1});
  if (stroh > 0.5) kachel = ${HORST_GRUEN} + min(int(h6 * ${HORST_STROH}.0), ${HORST_STROH - 1});
  else if (kraut > 0.5) kachel = ${HORST_GRUEN + HORST_STROH} + min(int(h6 * ${HORST_KRAUT}.0), ${HORST_KRAUT - 1});
  if (h7 >= ${wildwiese ? 'blueten' : '0.06'} && h7 < ${wildwiese ? 'blueten + .025 + .08*wuchs.x' : '0.10'}) kachel = ${HORST_GRUEN + HORST_STROH + HORST_KRAUT + HORST_BLUME} + min(int(h6 * ${HORST_HALM}.0), ${HORST_HALM - 1});
  if (h7 < ${wildwiese ? 'blueten' : '0.06'}) kachel = ${HORST_GRUEN + HORST_STROH + HORST_KRAUT} + min(int(h6 * ${HORST_BLUME}.0), ${HORST_BLUME - 1});
  bool strohKachel = kachel >= ${HORST_GRUEN} && kachel < ${HORST_GRUEN + HORST_STROH};
  bool blumeKachel = kachel >= ${HORST_GRUEN + HORST_STROH + HORST_KRAUT};` : ''}
  // Dichte als Schwelle: stabil am Ort, kein Flackern beim Nachziehen.
  ${HAUSFUSS_AN ? 'dicht *= 1.0 - fussmaske(ort);' : ''}
  float da = step(h3, dicht)${randProbe || fluss ? '' : ' * rand'};
  ${wiesenbereich ? `da *= step(halmHash(zelleW + 66.1), ${nurWiesenbereich ? 'ortsgewicht' : '1.0 - ortsgewicht'});` : ''}

  ${foto && innen === 0 && !sparsam ? 'da *= fernmaske;' : ''}
  ${schneideAb('da == 0.0')}
  ${dorfwiese ? `${DORFWIESEN_RAND_GLSL}
  // Am kurzen, trockenen Rand des Blocks gehen die Karten auseinander.
  float lichterHof = vDorfwiese * (1. - smoothstep(.27, .50, boden.b));` : ''}
  ${wiesenbild ? `
  float lang = smoothstep(${wiesenfaecher ? '.26, .95' : '.34, .94'}, h4);
  float hoehe = boden.b * (${wiesenhorste ? '.54 + .84' : wiesenfaecher ? '.42 + .96' : '.28 + .88'} * lang) * da * freiesUfer;
  hoehe *= mix(.54, 1.0, smoothstep(.35, .76, boden.a));` : 'float hoehe = boden.b * (0.55 + h4 * 0.9) * da;'}
  ${strukturAn && !wiesenbild ? 'hoehe *= mix(1.0, mix(0.78, 1.05, wiesenStruktur), wiesenAnteil);' : ''}
  ${echt && !wiesenbild ? `
  // D266: Büschel. Gras wächst in Horsten von Handbreite bis Armlänge, nicht als Teppich gleicher
  // Höhe — zwei Rauschlagen (70 cm, 3 m) heben und senken die Halme.
  float buschel = halmRauschen(ort * 1.4 + 11.0) * 0.65 + halmRauschen(ort * 0.33 + 2.0) * 0.35;
  hoehe *= 0.45 + 1.1 * buschel;` : ''}
  ${viel ? 'hoehe *= mix(1.0, 1.7, stroh) * mix(1.0, 0.6, kraut);' : ''}
  // Im Fernring breiter: Ein 2-cm-Halm ist auf 50 m kleiner als ein Pixel und flimmert nur.
  float breite = ${wiesenhorste ? '(.019 + .014 * h5) * mix(1.57, .81, lang)' : wiesenfaecher ? '(.015 + .012 * h5) * mix(1.57, .81, lang)' : wiesenbild ? '(.009 + .009 * h5) * mix(1.36, .72, lang)' : '(.012 + .012 * h5)'} * ${PINSEL_AN ? '1.9 * ' : ''}${innen > 0 ? (grundZelle / TEPPICH_ZELLE).toFixed(2) : echt && halb === NAH_HALB_ECHT ? NAH_BREITE_ECHT.toFixed(2) : '1.0'};
  ${viel && !foto ? 'breite *= mix(1.0, 0.6, stroh) * mix(1.0, 3.2, kraut);' : ''}
  ${wiesengras ? `
  // Der niedrige Bestand und die hohen, älteren Horste stehen auf unterschiedlichen Weltgittern.
  hoehe = boden.b * mix(${halb < TEPPICH_HALB ? (berg ? '.46, 1.02' : '.38, .82') : '.75, 1.46'}, h4) * da * freiesUfer;
  hoehe *= mix(.48, 1.0, smoothstep(.34, .78, boden.a));
  // In der lückigen Narbe liegen kleinere Tochtertriebe neben einzelnen älteren Halmen.
  // Beide Flanken dürfen unterschiedlich hoch sein. Ihre Wurzeln bleiben auf der Trittfläche.
  float luecke = 1.0 - smoothstep(.18, .88, dicht);
  float jungtrieb = step(fract(h1 * 5.31 + h4 * 17.71), .07 + (.68 + .18 * position.z) * luecke);
  breite = hoehe * mix(.70, .92, h5);
  ${dorfwiese ? 'breite *= 1. - .32 * lichterHof;' + HOFNARBE_GLSL : ''}
  hoehe *= mix(1., mix(.58, .86, h2), jungtrieb * position.z);
  ${fluss ? 'hoehe *= rand; breite *= kartenbreite;' : ''}` : ''}
  ${foto ? `
  // D272: quadratische Karte; Grösse = Kachelmass × Zufall × Bodenhöhe × Büschelhöhe × Zellgrösse/20 cm
  // (grössere Zellen, Fernring, bekommen grössere Büschel, damit sie sich schliessen); Faktor 1,5: Wiese, nicht Rasen.
  float gr = 1.5 * uKachelGr[kachel] * (0.75 + 0.6 * h4) * clamp(boden.b / 0.55, 0.45, 1.4) * (0.6 + 0.8 * buschel)
           * ${(zelle / 0.15).toFixed(3)} * mix(1.0, 1.25, stroh) * boden.a * (blumeKachel ? 1.2 : 1.0)${innen === 0 ? ' * mix(1.0, 2.0, spreiz)' : ''};
  ${wildwiese ? 'gr *= mix(.86,2.37,wuchs.x) + .33*buschel;' : nurWiesenbereich ? 'gr *= 1.57 + .39 * buschel;' : ''}
  ${kontakt ? 'gr *= mix(1.0, .36 + .27 * h5, tritt);' : ''}
  hoehe = gr * da;
  breite = gr * 0.5;` : ''}
  ${HOF_GRAS_AN ? `
  vec2 hofVersatz = ort - uHofMitte;
  float hofAbstand2 = dot(hofVersatz, hofVersatz);
  if (hoehe > 0.0 && uHofGrasRahmen.z > 0.0 && hofAbstand2 < 2304.0) {
    float hof = 1.0 - smoothstep(32.0, 46.0, sqrt(hofAbstand2));
    float polster = smoothstep(0.25, 0.74, halmRauschen(ort * 0.76 + 19.0));
    vec2 uvHof = (ort - uHofGrasRahmen.xy) * uHofGrasRahmen.zw;
    float frei = texture2D(uHofGras, uvHof).r;
    hoehe *= frei * mix(1.0, mix(0.39, 0.81, polster), hof);
    breite *= frei * mix(1.0, 0.68, hof);
  }
  ` : ''}
  ${WEHRUFER_AN && !foto && !wiesenbild ? `
  // Kurze Matten und einzelne höhere Horste. Das Muster bleibt im Weltmaßstab.
  ${uferProbe ? '' : 'float uferhorst = smoothstep(0.27, 0.79, halmRauschen(ort * 0.79 + 13.0));'}
  float kurzesUfer = ${uferProbe ? 'max(0.0, boden.a)' : 'boden.a'} * mix(0.39, 0.94, uferhorst);
  ${uferProbe ? `
  float ueberstaender = smoothstep(.69, .96, h2) * uferWuchs;
  ${uferwiese ? `
  float uferHoehe = mix(.72, 1.65, uferWuchs) + .36 * ueberstaender;
  float langerHalm = mix(hoehe, .55 * (.55 + h4 * .9) * da, .78);
  float trittkante = mix(.42, 1.0, smoothstep(.25, .65, boden.a));
  ${uferbueschel ? `
  float jungblatt = 1.0 - smoothstep(.22, .58, h4);
  uferHoehe *= mix(1.0, mix(.82, 1.21, horstSaat) * mix(1.0, .66, jungblatt), uferGebiet);` : ''}
  hoehe = mix(hoehe * kurzesUfer, langerHalm * uferHoehe * freiesUfer * trittkante, uferGebiet);` : `
  float uferHoehe = mix(.36, 1.22, uferWuchs) + .42 * ueberstaender;
  hoehe *= mix(kurzesUfer, freiesUfer * uferHoehe, uferGebiet);`}` : 'hoehe *= kurzesUfer;'}
  breite *= mix(0.60, 0.91, uferhorst) * mix(0.87, 1.0, h5);
  ${uferwiese ? 'breite *= mix(1.0, mix(.52, 1.15, h5), uferGebiet);'
    : uferProbe ? 'breite *= mix(1.0, mix(.59, .87, h4), uferGebiet);' : ''}` : ''}
  ${uferbueschel ? 'breite *= mix(1.0, 1.03 + .71 * jungblatt, uferGebiet);' : ''}
  ${schneideAb('hoehe == 0.0')}
  ${wiesenbild || moorhalme ? `vec4 wiesenTon = bilinear(uTon, ort${feinufer ? ', false' : ''});` : ''}
  vec3 bodenTon = ${foto ? 'vec3(0.0)' : wiesenbild || moorhalme ? 'wiesenTon.rgb' : 'bilinear(uTon, ort).rgb'};
  ${wiesengras ? `float feuchtwiese = max(0., -wiesenTon.a);
  wiesenTon.a = max(0., wiesenTon.a);${dorfwiese ? `
  // Der kurze, niederliegende Bestand gibt den Kräutern Raum.
  float lager = werkstatt * smoothstep(.40, .90, wiesenTon.a);
  breite *= 1. - (.19 * werkstatt + .16 * lager) * (1. - narbeHof);
  vHofstroh = .16 * lager * smoothstep(.02, .72, position.y);` : ''}
  // Nasshorste, Blütensaum und Lagergras haben je eine eigene Wuchsrichtung.
  float sorte = fract(h4 * 19.713 + h2);
  float k = 0.;
  if (sorte < feuchtwiese*.86) k = 1.;
  else if (sorte < feuchtwiese*.86 + .09*clamp(length(hanggradient)*3. + .28, 0., 1.)) k = 2.;
  else if (sorte > ${talsaum || moorsaum ? (halb < TEPPICH_HALB ? '.995 - .19' : berg ? '.99 - .30' : '.98 - .46') : '.94 - .84'}*wiesenTon.a${dorfwiese && talsaum ? ' - .25 * lager' : ''}) k = 3.;
  ${dorfwiese ? `// Der Filz liegt unter der Narbe. Kein eigener gelber Horst.
  if (k == 3. && h5 < werkstatt) k = 0.;` : ''}
  ${(talsaum || moorsaum) && halb < TEPPICH_HALB ? `// Der geschlossene Unterwuchs breitet sich flach zwischen den älteren Stöcken aus.
  breite *= 1. + .28 * smoothstep(.5,.91,dicht) * (1.-jungtrieb) * smoothstep(.35,.8,boden.a);` : ''}` : ''}
  ${moorhalme ? 'breite *= mix(1.0, mix(1.16, 1.33, h4), wiesenTon.a);' : ''}
  float winkel = h1 * 6.2832;
  ${wiesengras ? 'if (k == 3.) winkel = .48 + .65 * (h1 - .5) + .62 * wiesenTon.a;' : ''}
  vec2 quer = vec2(cos(winkel), sin(winkel));
  vec2 vor = vec2(-quer.y, quer.x);
  ${wiesenfaecher && !wiesengras ? `
  // Das niedrige Seitenblatt fächert um etwa 60° auf. Dieselbe Welle
  // bewegt beide Blätter aus dem gemeinsamen Fuß.
  vor = mix(vor, vor * .5 + quer * mix(-.866, .866, step(.5, h5)), position.z);
  quer = vec2(vor.y, -vor.x);
  breite *= mix(1.0, 1.05, position.z);` : ''}
  ${wiesenmatt ? 'breite *= 1.0 - .28 * smoothstep(.20, .82, position.y);' : ''}
  ${uferbueschel ? `
  // Dünne Überstände folgen der Büschelkontur, kurze Blätter schließen den Fuß.
  vec2 aussenWuchs = horstAbstand / max(.06, length(horstAbstand));
  vor = mix(vor, aussenWuchs, mix(.58, .92, h3) * uferGebiet);
  quer = vec2(vor.y, -vor.x);` : ''}
  vec2 ach = ${foto || wiesengras ? 'position.z > 0.5 ? vor : quer' : 'quer'};   // D272: zweite Karte steht quer zur ersten
  ${wiesenbild ? `
  // Benachbarte Halme folgen derselben Wellenfront, ohne einzeln zu zittern.
  float y = position.y;
  vec2 windRichtung = vec2(${WINDRICHTUNG[0]}, ${WINDRICHTUNG[1]});
  float boe = ${PHYSIK_AKTIV ? 'windlast(ort)' : '.5 + .5 * sin(dot(ort, windRichtung) * .34 - uZeit * 1.4)'};
  vec2 biege = (vor * (${wiesenfaecher ? 'mix(.20, .58, h2) + .43 * position.z' : 'mix(.16, .63, h2)'}) + windRichtung * ${PHYSIK_AKTIV ? '(.31 * boe)' : '(.07 + .24 * boe)'}) * y * y;` : `
  // Wind: eine Welle, die über das Feld läuft, plus Böen aus Rauschen, plus Eigenzittern.
  vec2 windRichtung = normalize(vec2(${WINDRICHTUNG[0]}, ${WINDRICHTUNG[1]}));
  ${PHYSIK_AKTIV ? 'float boe = windlast(ort);' : `float welle = sin(dot(ort, windRichtung) * 0.35 - uZeit * 1.6) * 0.5 + 0.5;
  float boe = halmRauschen(ort * 0.05 - windRichtung * uZeit * 0.4);
  float zittern = sin(uZeit * 3.1 + h2 * 20.0) * 0.08;`}
  float neigung = (0.18 + h3 * 0.35)${viel ? ' * mix(mix(1.0, 1.8, stroh), 0.6, kraut)' : ''};
  ${uferProbe && !uferwiese ? 'neigung = mix(neigung, .21 + h2 * .33 - .08 * uferWuchs, uferGebiet);' : ''}
  float y = position.y;
  vec2 biege = vor * neigung * y * y + windRichtung * ${PHYSIK_AKTIV ? '(.80 * boe)' : '(welle * 0.35 + boe * 0.45 + zittern)'} * y * y;
  ${uferwiese ? `
  // Das letzte Drittel hängt weich über. Im Büschel kommt dieselbe Böe an.
  float bogen = y * y * (.64 + .36 * y);
  float auslage = ${uferbueschel ? 'mix(mix(.28, .75, h2), mix(.34, .82, h2) + .15 * jungblatt, uferGebiet)' : 'mix(.28, .75, h2)'};
  float uferwind = ${PHYSIK_AKTIV ? '.53 * boe' : '.06 + .33 * welle + .14 * boe + .21 * zittern'};
  vec2 uferBiege = (vor * auslage + windRichtung * uferwind) * bogen;
  biege = mix(biege, uferBiege, uferGebiet);` : ''}`}
  ${wiesengras ? `
  // Die Flanken krümmen sich aus der Ebene. Beide Gruppen bleiben am gleichen Wurzelfuß verankert.
  vec2 flankennormale = vec2(-ach.y, ach.x);
  biege = windRichtung * ${PHYSIK_AKTIV ? '(.235 * boe)' : '(.035 + .20 * boe)'} * y*y
    + flankennormale * (mix(-.14,.20,h2) + .25 * abs(position.x)) * y*y;` : ''}
  vec3 halmPos = vec3(ort.x + ach.x * position.x * breite + biege.x * hoehe,
                      boden.r + y * hoehe * (1.0 - 0.25 * length(biege)),
                      ort.y + ach.y * position.x * breite + biege.y * hoehe);
  ${wiesengras ? `float fussY = boden.r + dot(hanggradient, ach * position.x * breite);
  ${wegsohle ? 'fussY = halmSohle(ort + ach * position.x * breite, fussY);' : ''}
  halmPos.y += fussY - boden.r - .014;` : ''}
  // Farbe: aus dem Boden heraus, zur Spitze grüner und heller; trockene Flecken (Rauschen 30 m)
  // gehen ins Strohfarbene. Zum Ringrand hin ganz Bodenfarbe — der Übergang hat keine Kante.
  ${wiesenmatt ? `
  // Junge Blätter bleiben grün. Nur einzelne Halme in trockenen Feldern
  // tragen eine warme Spitze, auch wenn die Wiese im Gegenlicht liegt.
  float trocken = wiesenTon.a * smoothstep(.43, .95, h5);
  vec3 gruen = ${wiesenhorste ? 'mix(vec3(.063,.126,.028), vec3(.152,.231,.054), h5)' : 'mix(vec3(.051,.102,.023), vec3(.128,.194,.051), h5)'};
  gruen = mix(gruen, vec3(.134,.155,.044), wiesenTon.a * .36);
  vec3 spitze = mix(gruen, vec3(.225,.179,.077), trocken * .81);
  vec3 fuss = mix(bodenTon * .48, gruen * .38, .68);
  spitze *= mix(1.0, .86, position.z);` : wiesenbild ? `
  float trocken = wiesenTon.a * (.30 + .55 * h5);
  vec3 gruen = mix(vec3(.076,.135,.041), ${wiesenfaecher ? 'vec3(.205,.270,.085)' : 'vec3(.178,.247,.080)'}, h5);
  vec3 spitze = mix(gruen, vec3(.29,.240,.112), trocken);
  vec3 fuss = ${wiesenfaecher ? 'mix(bodenTon * .56, spitze * .29, .62)' : 'mix(bodenTon * .71, spitze * .45, .55)'};
  ${wiesenfaecher ? 'spitze *= mix(1.04, .82, position.z);' : ''}` : `
  float trocken = smoothstep(0.55, 0.85, halmRauschen(ort * 0.033 + 5.0)) * 0.7 + h4 * 0.15;
  vec3 gruen = mix(bodenTon, uSpitze, 0.55);
  vec3 spitze = mix(gruen, vec3(0.62, 0.55, 0.34), trocken) * (0.9 + h5 * 0.25);
  vec3 fuss = bodenTon * 0.8;`}
  float zumBoden = smoothstep(${(halb * (innen > 0 ? 0.5 : 0.3)).toFixed(1)}, ${(halb * (innen > 0 ? 0.95 : 0.9)).toFixed(1)}, abst);
  ${echt && !wiesenbild ? `
  // D266: Grün statt Grau. Zwei Grüntöne in 4-m-Flecken (sattes Wiesengrün, gelbgrün), je Halm
  // ±15 % Helligkeit; trocken bleibt Stroh. Die Basis tief dunkel: Im Rasen kommt unten kaum Licht an.
  float fleck = halmRauschen(ort * 0.25 + 7.0);
  vec3 sattGruen = mix(vec3(0.075, 0.16, 0.03), vec3(0.17, 0.24, 0.05), fleck);
  spitze = mix(mix(sattGruen, gruen, 0.35), vec3(0.45, 0.40, 0.22), trocken) * (0.85 + h5 * 0.3);
  fuss = bodenTon * 0.35;` : ''}
  ${viel ? `
  // D271: Farbe nach Art, leicht entsättigt. Stroh ist unten nicht dunkel (trockener Halm), Kraut olivgrün.
  vec3 strohF = mix(vec3(0.50, 0.42, 0.22), vec3(0.62, 0.53, 0.30), h5);
  vec3 krautF = mix(vec3(0.20, 0.27, 0.09), vec3(0.30, 0.36, 0.14), h5);
  vec3 graeser = mix(vec3(0.10, 0.17, 0.05), vec3(0.22, 0.28, 0.09), fleck);
  vec3 artFarbe = mix(mix(graeser, strohF, stroh), krautF, kraut);
  artFarbe = mix(vec3(dot(artFarbe, vec3(0.299, 0.587, 0.114))), artFarbe, 0.85);
  spitze = artFarbe * (0.85 + h5 * 0.3);
  fuss = mix(bodenTon * 0.35, strohF * 0.45, stroh);` : ''}
  ${WEHRUFER_AN && !foto && !wiesenbild ? `
  vec3 ufergruen = mix(vec3(.066,.106,.045), vec3(.136,.175,.081), h4);
  spitze = mix(spitze, ufergruen, 0.68);
  fuss = mix(fuss, bodenTon * 0.63, 0.55);
  ${uferProbe ? `
  ${uferwiese ? `
  float strohWiese = smoothstep(.38, .82, .54 * h5 + .46 * ${uferbueschel ? 'mix(horstFeld, horstSaat, .43 * uferGebiet)' : 'horstFeld'});
  vec3 uferSpitze = mix(vec3(.108,.151,.068), vec3(.261,.307,.157), .65*h4 + .35*uferWuchs);
  uferSpitze = mix(uferSpitze, vec3(.43,.354,.203), .78 * strohWiese);
  fuss = mix(fuss, bodenTon * mix(.58, .95, strohWiese), uferGebiet);
  spitze = mix(spitze, uferSpitze, .93 * uferGebiet);` : `
  float trockenesUfer = smoothstep(.73, .97, h5) * (.32 + .55 * horstFeld);
  vec3 uferSpitze = mix(vec3(.071,.121,.043), vec3(.167,.222,.079), .54*h4 + .46*uferWuchs);
  uferSpitze = mix(uferSpitze, vec3(.31,.255,.121), trockenesUfer);
  spitze = mix(spitze, uferSpitze, .85 * uferGebiet);`}` : ''}` : ''}
  ${moorhalme ? `
  float streu = smoothstep(.49, .96, h5);
  vec3 segge = mix(vec3(.079,.116,.044), vec3(.188,.222,.086), h4);
  spitze = mix(spitze, mix(segge, vec3(.37,.279,.125), streu * .64), wiesenTon.a);
  fuss = mix(fuss, bodenTon * .48, wiesenTon.a);
  ` : ''}
  vQ = ${viel || halmfilter ? 'position.x / max(1.0 - 0.75 * y, 0.05)' : '0.0'};
  ${wiesengras ? `
  // Pfeifengras in feuchten Bulten, kurzhalmige Blüten und strohige Altgrasmatten
  // an offenen Böschungen. Beide Seiten eines Horstes zeigen dasselbe Pflanzenprofil.
  vec2 innenUv = vec2(position.x * .5 + .5, 1.0 - y);
  // Ein schmaler Innenrand verhindert Übergriff der gröbsten Mipstufe.
  innenUv = mix(vec2(.008), vec2(.992), innenUv);
  vec2 horstUv = (vec2(mod(k,2.),floor(k*.5)) + innenUv) * vec2(.4,.5);
  vec2 triebUv = vec2(.8, k * .25) + innenUv * vec2(.2,.25);
  vKartenUv = mix(horstUv, triebUv, jungtrieb);
  ${dorfwiese ? `// Vier zusätzliche Bermuda-Ausschnitte. Pro Flanke ein anderer Trieb.
  vec2 teil = vec2(step(.5,fract(3.71*h4+position.z*.5)),step(.5,h2));
  vTrieb = vec3((vec2(772.,518.)+teil*vec2(128.,256.)+innenUv*vec2(120.,244.))/1024.,narbeHof);` : ''}` : foto ? `vec4 kr = uKachel[kachel];
  vKartenUv = vec2(kr.x + uv.x * kr.z, (1.0 - kr.y - kr.w) + uv.y * kr.w);` : 'vKartenUv = vec2(0.0);'}
  vHalmFarbe = mix(mix(fuss, spitze, smoothstep(0.0, 1.0, y)), bodenTon, zumBoden);
  vHalmY = y * (1.0 - zumBoden);
  ${fernbild ? `
  // Über 34 m Weg gehen die Adern in die gemeinsame Zeichnung über.
  vQ = smoothstep(16., 50., abst);
  vUntergrund = sichtbaresBlatt(bodenTon) * mix(1., wiesenBild(ort, -hanggradient, vec2(0.), abst, 2. * boe - 1.), vQ);
  // Erst nach der Interpolation begrenzen, auch bei Karten ohne Mittelknick.
  vHalmY = (.10 + .45 * luecke) * (1. - 2. * y);
  ${fluss ? `// 16/9 Kartenbreite. Zwei Horste tragen das Band, sonst
  // werden auch die Blätter breiter. Die Ableitung bleibt am Umbruch stetig.
  vHalmFarbe = vec3(vKartenUv.x - innenUv.x * mix(.4,.2,jungtrieb), mix(.4,.2,jungtrieb), y);
  vKartenUv.x = position.x + 1.;` : ''}
  ` : wiesengras ? `vHalmFarbe = mix(vec3(1.02,1.10,1.01), vec3(1.20,1.12,.91), wiesenTon.a)
    * mix(.90,1.12,h5) * mix(.90,1.10,smoothstep(0.,.48,y));
  // Mit kleiner werdenden Halmen übernimmt der örtliche Wiesenfarbton.
  // Das glättet auch die Helligkeit zwischen den auslaufenden Ringen.
  vUntergrund = mix(bodenTon, gruen, .31);
  ${berg ? `// D1461: Die Böe legt die Halme und zeigt ihre helle Unterseite, so läuft die Welle sichtbar über den Hang.
  float wehen = (1. + .42 * (boe - .5) * smoothstep(.12, .8, y)) * mix(.66, 1.12, smoothstep(.02, .7, y));
  ${dorfwiese ? `// Der Atlas bringt schon dunkle Blattfüße mit. Auf offeneren
  // Stellen fällt die zusätzliche Verdeckung durch Nachbarhalme geringer aus.
  wehen *= 1. + (.09 * vDorfwiese + .20 * lichterHof) * (1. - smoothstep(.02, .70, y));
  // Ausgeblichene Halme reflektieren auch diffuses Himmelslicht wärmer.
  vHalmFarbe *= 1. + vec3(.52, .16, -.09) * vHofstroh;
  vUntergrund = mix(vUntergrund, vec3(.184,.172,.051), narbeHof);` : ''}
  vHalmFarbe *= wehen; vUntergrund *= wehen;` : ''}
  vQ = smoothstep(${berg ? '2., 15.' : '4., 25.'}, abst);
  ${mittelbild ? `// Nur der Hof behält das stärkere Wurzellicht der Nahprobe.
  float uebergabe = smoothstep(${WIESE_UNVERAENDERT}., 20., abst);
  float wiesenanteil = 1. - smoothstep(.80, .92, bodenTon.r / max(.001, bodenTon.g));
  if (abst > ${WIESE_UNVERAENDERT}.) vQ = mix(mix(vQ, ${NAHANTEIL}, uebergabe), ${MITTELANTEIL}, wiesenanteil);` : ''}
  // Am freiliegenden Wurzelhals fällt Licht zwischen die Halme. Weiter oben
  // bleibt der Blattfarbton erhalten, am Boden nimmt er örtliche Streufarbe an.
  vHalmY = (.10 + .45 * luecke) * (1. - smoothstep(0., .32, y));
  ${narbenkontakt ? `if (y < .32 && abst < 14.) {
    // Wo der offene Torf das Wiesenmaterial ablöst, dominiert wieder der örtliche Biomton.
    float auflage = (1. - smoothstep(8., 14., abst)) * (1. - feuchtwiese);
    vUntergrund = mix(vUntergrund, narbenWurzelton(narbeAmHalm(ort)), .76 * auflage);
  }
  ${mittelbild ? `if (y < .32 && abst > ${WIESE_UNVERAENDERT}.) {
    // Der Scan läuft bis 14 m aus. Nur seinen fehlenden Anteil ersetzen.
    float rest = 1. - smoothstep(8., 14., abst);
    float gewicht = mix(uebergabe, ${WURZELANTEIL} - rest, wiesenanteil);
    vUntergrund += (narbenWurzelton(vec3(${NARBENMITTEL.join(',')})) - mix(bodenTon, gruen, .31) * wehen)
      * (.76 * gewicht * (1. - feuchtwiese));
  }` : ''}` : ''}` : ''}
${fluss && !fernbild ? `  // Wo der Mittelring durchsichtig wird, sind in der Projektion
  // mehr dunkle Halmfüße sichtbar. Max. 15 % Ausgleich beim letzten
  // Streifen (Setzung aus der Schichtrechnung, bis 13,5 m exakt 1).
  float offen = (1. - kartenbreite * rand) * wiesenanteil;
  vHalmFarbe *= 1. + .15 * offen;
  vUntergrund *= 1. + .15 * offen;
` : ''}  ${halmfilter ? (wiesenmatt ? 'vUntergrund = mix(bodenTon * .83, gruen, .30);' : 'vUntergrund = bodenTon;') : ''}
  ${foto ? `// D272: Helligkeit je Büschel; grüne Kacheln saftiger (Grün ×1,3, Blau ×0,85), Stroh ×0,8, Kraut leicht grüner.
  vHalmFarbe = vec3(0.8 + 0.4 * h5) * (strohKachel ? vec3(0.8) : kachel < ${HORST_GRUEN} ? vec3(1.15, 1.3, 0.85) : vec3(1.05, 1.15, 0.9));` : ''}
  ${wildwiese ? 'vHalmFarbe *= mix(vec3(.79,.87,.75), vec3(1.02,.96,.78), wuchs.y);' : ''}
  ${wiesenmatt ? `
  // Im Blattwerk brechen sich flache Lichtwinkel an vielen gekrümmten
  // Flächen. Zur Blattspitze folgt die gemittelte Normale der Krümmung.
  ${fernbild ? `vec2 neigung = blattHang(-hanggradient)
    + (ach * position.x * (.32 + .39 * y) - biege * .22) * (1. - .88 * ${MITTELANTEIL});`
    : wiesengras ? `// Der dichte Horst bildet eine gewölbte Hülle. Seine zwei Flanken nehmen
  // unterschiedlich Licht an. In der Ferne bleibt die mittlere Bodenneigung.
  vec2 neigung = -clamp(hanggradient, vec2(-.8), vec2(.8)) * .64
    + (ach * position.x * (.32 + .39 * y) - biege * .22) * (1.0 - .88 * vQ);`
    : 'vec2 neigung = vor * .084 - biege * .13;'}
  vec3 objectNormal = normalize(vec3(neigung.x, 1.0, neigung.y));` : `
  vec3 objectNormal = normalize(mix(vec3(vor.x, 0.0, vor.y), vec3(0.0, 1.0, 0.0), 0.82));`}
  #ifdef USE_TANGENT
    vec3 objectTangent = vec3(1.0, 0.0, 0.0);
  #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = halmPos;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${halmDaten}\nuniform sampler2D uKarte;${dorfwiese?' uniform sampler2D uHofkarte;':''}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vHalmFarbe;' + (fernbild ? `
  ${fluss ? `vec2 uv = vec2(vHalmFarbe.x + (.008 + .984 * fract(vKartenUv.x)) * vHalmFarbe.y, vKartenUv.y);
  vec2 stetig = vec2(vKartenUv.x * .984 * vHalmFarbe.y, vKartenUv.y);
  vec4 halme = textureGrad(uKarte, uv, dFdx(stetig), dFdy(stetig));` : 'vec4 halme = texture2D(uKarte, vKartenUv);'}
  float blattwert = dot(halme.rgb, vec3(.2126,.7152,.0722)) / max(.002, halme.a);
  float zeichnung = clamp(blattwert / .13 - 1., -.72, .85) - ${ADERMITTEL};
  // Auch ohne Mittelknick trägt die Textur die Adern der Halme.
  diffuseColor.rgb = vUntergrund * (1. + zeichnung * mix(.38,.22,vQ));
  diffuseColor.a = halme.a;` : wiesengras ? `
  ${dorfwiese ? `// Nur am Rand sind beide Atlasproben nötig. Ableitungen
  // außerhalb der Verzweigung für die richtige Bildstufe.
  vec2 du = dFdx(vTrieb.xy), dv = dFdy(vTrieb.xy);
  vec2 dx = dFdx(vKartenUv), dy = dFdy(vKartenUv);
  float hof = textureSize(uHofkarte,0).x>1 ? vTrieb.z : 0.;
  vec4 halme = vec4(0.);
  if (hof<1.) halme = textureGrad(uKarte,vKartenUv,dx,dy);
  if (hof>0.) {
    vec4 trieb = textureGrad(uHofkarte,vTrieb.xy,du,dv);
    // Die vorhandene Wiesenkarte speichert vormultiplizierte Farbe.
    halme = mix(halme,vec4(trieb.rgb*trieb.a*vec3(1.94,1.50,1.53),trieb.a),hof);
  }` : 'vec4 halme = texture2D(uKarte, vKartenUv);'}
  diffuseColor.rgb *= halme.rgb / max(.002,halme.a);
  // Bodenlicht beeinflusst die Farbe lichter Grasfüße. Die fotografierte
  // Hell-Dunkel-Zeichnung bleibt auch zwischen benachbarten Blättern erhalten.
  float blattwert = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
  vec3 streuton = vUntergrund * mix(1., clamp(blattwert / .13, .52, 1.55), .66);
  diffuseColor.rgb = mix(diffuseColor.rgb, streuton, mix(.62 * vQ, 1., vHalmY));
  ${berg ? `// D1461: Halme und Boden lagen im flachen Licht um den Faktor 2,3 auseinander, jede Lücke las sich als heller Fleck.
  diffuseColor.rgb *= mix(vec3(1.08, 1.04, .92), vec3(1.30, 1.27, 1.02), vQ);` : ''}
  diffuseColor.a = halme.a;` : foto ? `
  { vec4 horst = texture2D(uKarte, vKartenUv);   // D272: Foto-Büschel — Farbe, Deckung, Verdeckung am Fuss
    horst.rgb /= max(horst.a, 1e-5);
    diffuseColor.rgb = vHalmFarbe * horst.rgb * 1.9 * mix(0.55, 1.0, smoothstep(0.0, 0.5, vHalmY));   // 1,9: Foto-Albedo (Mittel 0,125 linear) auf die Helligkeit der Szene (alte Spitze ~0,3); 2,4 überbelichtete
    diffuseColor.a = horst.a; }` : '') + (viel && !foto ? `
  { float kante = abs(vQ);   // D271: Kante dunkler, Mittelrippe heller — der Halm hat Körper statt Flachband
    diffuseColor.rgb *= (1.0 - 0.3 * kante * kante) * (1.0 + 0.18 * (1.0 - smoothstep(0.0, 0.12, kante))); }` : '') + (halmfilter ? `
  // Die Halmkoordinate reicht quer von -1 bis +1. Eine Änderung von zwei
  // pro Bildpunkt entspricht einem einzelnen Pixel projizierter Halmbreite.
  float querProPixel = length(vec2(dFdx(vQ), dFdy(vQ)));
  float halmDetail = 1.0 - smoothstep(${wiesenfaecher ? '0.84, 2.65' : wiesenbild ? '0.72, 2.4' : '1.0, 3.0'}, querProPixel);
  diffuseColor.rgb = mix(vUntergrund, diffuseColor.rgb, mix(${wiesenfaecher ? '0.12' : wiesenbild ? '0.08' : '0.20'}, 1.0, halmDetail));` : ''))
      // Beide Seiten mit derselben (nach oben gekippten) Normale: three dreht sie für die
      // Rückseite um, dann zeigte sie in den Boden und der halbe Rasen wäre schwarz.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
      // D269 (`?malerei=1`): drei Farbbänder statt weichem Verlauf, Halme als breite Striche.
      .replace('#include <opaque_fragment>', PINSEL_AN ? PINSEL_BAND_GLSL + '\n#include <opaque_fragment>' : '#include <opaque_fragment>')
      // D266: Durchlicht — steht die Sonne hinter dem Halm, leuchtet die Spitze (Gras ist dünn).
      .replace('#include <lights_fragment_end>', wiesenmatt ? `#include <lights_fragment_end>
  // Der Fresnelglanz glatter Einzelblätter wird in der dichten Wiese
  // überwiegend durch Nachbarblätter verdeckt. Schatten bleiben erhalten.
  reflectedLight.directSpecular *= .18;
  reflectedLight.indirectSpecular *= .19;
  ${wiesengras ? `// Streifendes Sonnenlicht durchdringt die freien Blattenden. Die
  // vorhandene direkte Beleuchtung enthält schon den Schatten der Umgebung.
  #if NUM_DIR_LIGHTS > 0
    float gegenlicht = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
    ${dorfwiese ? `// Nur Sonnenlicht durch echte Lücken in der Krone. Bei
    // flachem Licht durchscheinen auch die abgewandten Halmspitzen.
    float sonnenhoehe = (directionalLights[0].direction * mat3(viewMatrix)).y;
    float streiflicht = 1. - smoothstep(.35, .85, sonnenhoehe);
    reflectedLight.directDiffuse *= 1. + .43 * streiflicht * vDorfwiese * (1. - vHalmY);
    // Das dünne Altgras streut zusätzlich warmes direktes Licht.
    // Im Kernschatten bleibt dieser Beitrag null.
    reflectedLight.directDiffuse *= 1. + vec3(.45, .29, .08) * streiflicht * vHofstroh;` : ''}
    reflectedLight.directDiffuse *= .90 + ${berg ? '.75' : '.16'} * gegenlicht * gegenlicht * (1. - ${fernbild ? 'max(0., vHalmY)' : 'vHalmY'});
  #endif` : 'reflectedLight.directDiffuse *= .88;'}
  reflectedLight.indirectDiffuse *= ${dorfwiese ? 'mix(.92, 1., vDorfwiese)' : '.92'};` : echt && !wiesenbild ? `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  {
    vec3 sonne = directionalLights[ 0 ].direction;
    float gegen = saturate(dot(-normalize(vViewPosition), sonne));
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * 0.55 * pow(gegen, 3.0) * vHalmY;
  }
#endif` : '#include <lights_fragment_end>');
    if (FOERSTERVORLAGE_AN) {
      shader.uniforms.uOrtswiese = ORTSWIESE;
      shader.fragmentShader = 'uniform vec3 uOrtswiese;\n' + shader.fragmentShader
        .replace('#include <lights_physical_fragment>', 'diffuseColor.rgb *= uOrtswiese;\n#include <lights_physical_fragment>');
    }
  };
  material.customProgramCacheKey = () => `brachland-grasteppich-v5-${WEHRUFER_AN ? 'wehrufer-' : ''}${uferProbe ? 'uferhalme' + uferModus + '-' : ''}${wiesenbild ? 'wiesenbild' + wiesenmodus + '-' : ''}${randProbe ? 'randprobe-' : ''}${feld.trittweg ? 'tritt' + feld.trittweg.anzahl : ''}-${halb}-${innen}-${texel}-${strukturAn ? 'struktur' : 'standard'}${echt ? '-echt' : ''}${viel ? '-viel' : ''}${foto ? '-fein' : ''}${PINSEL_AN ? '-pinsel' : ''}${HOF_GRAS_AN ? '-hofgras-raster' : ''}${sparsam ? '-teppichspar' : ''}${halmfenster ? '-fenster' : ''}${grasfensterweit ? '-wuchsgrenze' : ''}${strassenmaske ? '-strassenmaske' : ''}${wiesenbereich ? (nurWiesenbereich ? '-wiesenbereich' : '-wiesenumfeld') : ''}`;
  if (talsaum || moorsaum || moorhalme || wegsohle) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + (talsaum ? '-talflur' : moorsaum ? '-moorsaum' : '-moorhalme') + (wegsohle ? '-wegsohle' : '');
  }

  if (berg) { const basis = material.customProgramCacheKey; material.customProgramCacheKey = () => basis() + '-bergwiese' + (fluss ? '-fluss3' : mittelbild ? '-nahmittel' : '') + (dorfwiese ? '-dorfwiese' : ''); }

  mitKameralaub(material);
  mitRegenfilm(material, 'gras');
  mitLiegegras(material, 'teppich', wiesengras ? .014 : 0);

  // D272: Halmkarten mit Alpha-Test; mit MSAA (Kontur) weiche Kanten über alphaToCoverage.
  if (foto || wiesengras) { material.alphaTest = HORST_SCHWELLE; material.alphaToCoverage = true; }
  if (HAUSFUSS_AN) { const basis = material.customProgramCacheKey; material.customProgramCacheKey = () => basis() + '-hausfuss'; }
  if (wildwiese) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + (kontakt ? '-wildwiese-kontakt' : '-wildwiese') + (tuersperre ? '-tuerfrei' : '');
  }
  const teile: {
    mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; x: number; z: number; breite: number; tiefe: number;
    bewachsen: boolean; halmRadius: number; wuchs?: THREE.Box2;
  }[] = [];
  const gruppe = new FesteNetzgruppe();
  const einheit = new THREE.Matrix4();
  // Höchster möglicher Einzelhalm und maximale horizontale Verbiegung einschließlich Böe,
  // Zitterbewegung und Neigung (siehe Vertexshader). Kleine Reserve für Float32 in Weltkoordinaten.
  const grundHoehe = .55 * 1.45 * (echt ? 1.55 : 1) * (strukturAn ? 1.05 : 1);
  const halmHoehe = (wiesengras ? (talsaum ? .93 : .55 * 1.35) * 1.46 : wiesenfaecher ? .55 * 1.35 * 1.38 : wiesenbild ? .55 * 1.26 * 1.16 : grundHoehe * (uferwiese ? 2.01 : uferProbe ? 1.64 : 1)) + .01;
  const halmBreite = (wiesenfaecher ? (wiesenhorste ? .033 : .027) * 1.57 * 1.05 : wiesenbild ? .018 * 1.36 : .024) * (PINSEL_AN ? 1.9 : 1)
    * Math.max(1, innen > 0 ? Number((grundZelle / TEPPICH_ZELLE).toFixed(2)) : 1);
  // Bis zu 0,87 Höhen seitlich, dazu die Neigung der Wurzelfläche am Hang.
  const halmRand = fluss?.ein ? 2.4 * halmHoehe : wiesengras ? halmHoehe * 1.5 : halmHoehe * (wiesenbild ? 1 : 1.41) + halmBreite * (moorhalme ? 1.33 : uferwiese ? 1.15 : 1) + .01;
  const horstHoehe = grundHoehe * 2.44 + .01;
  // Bei Büscheln kommt zur Blattbiegung der ortsfeste Wurzelversatz je Achse hinzu.
  const horstRand = horstHoehe * 1.52 + halmBreite * 2.01 + .45;
  for (let z = 0; z < n; z += kachelZellen) {
    for (let x = 0; x < n; x += kachelZellen) {
      const breite = Math.min(kachelZellen, n - x);
      const tiefe = Math.min(kachelZellen, n - z);
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = halm.index;
      geo.setAttribute('position', halm.getAttribute('position'));
      geo.setAttribute('normal', halm.getAttribute('normal'));
      if (foto) geo.setAttribute('uv', halm.getAttribute('uv'));
      const fenster = halmfenster ? new THREE.InstancedBufferAttribute(
        new Float32Array([x - n / 2, z - n / 2, breite]), 3, false, breite * tiefe
      ).setUsage(THREE.DynamicDrawUsage) : undefined;
      if (fenster) geo.setAttribute('aFenster', fenster);
      else {
        const versatz = new Float32Array(breite * tiefe * 2);
        for (let i = 0, k = 0; i < tiefe; i++) {
          for (let j = 0; j < breite; j++) {
            versatz[k++] = x + j - n / 2;
            versatz[k++] = z + i - n / 2;
          }
        }
        geo.setAttribute('aZelle', new THREE.InstancedBufferAttribute(versatz, 2));
      }
      geo.instanceCount = breite * tiefe;
      if (kachelnAn) geo.boundingSphere = new THREE.Sphere();
      const teil = new THREE.Mesh(geo, material);
      teil.renderOrder = rang;
      const kachel = { mesh: teil, x: x - n / 2, z: z - n / 2, breite, tiefe, bewachsen: false, halmRadius: halmRand,
        wuchs: grasfensterweit ? new THREE.Box2(new THREE.Vector2(), new THREE.Vector2(breite, tiefe)) : undefined };
      teil.frustumCulled = kachelnAn;
      if (kachelnAn && (ORTS_BILDTAKT_AN || freieHalmwiese || grasfensterweit)) {
        // Die Kachelgrenzen berücksichtigen bereits den maximalen Wind- und Halmüberstand.
        const lokal = geo.boundingBox = new THREE.Box3(), welt = new THREE.Box3();
        teil.intersectsFrustum = sicht => {
          // Die Spiegelvorprüfung hat das kleinere Zellfenster schon gesetzt.
          // Threes zweite Prüfung mit der ganzen Kamera würde es wieder vergrößern.
          if (fenster && teil.userData.halmfensterGesetzt) return true;
          if (!sicht.intersectsObject(teil) || !sicht.intersectsBox(welt.copy(lokal).applyMatrix4(teil.matrixWorld))) return false;
          if (deckung && sicht instanceof THREE.Frustum) {
            const kamera=spielblick(sicht);
            if (kamera && deckung(kamera.position,welt)) return false;
          }
          if (!fenster) return true;
          // drawRange adressiert Dreiecke, nicht Instanzen. Drei Zahlen beschreiben darum das
          // Zellrechteck dieses Aufrufs. Three aktualisiert Attribute nach der Kameraprüfung.
          const raster = uniforms.uRaster.value;
          const x0 = (raster.x + x - n / 2) * zelle, z0 = (raster.y + z - n / 2) * zelle;
          const mitte = uniforms.uMitte.value;
          const dx = Math.max(0, x0 - mitte.x, mitte.x - x0 - breite * zelle);
          const dz = Math.max(0, z0 - mitte.y, mitte.y - z0 - tiefe * zelle);
          const freiX = Math.sqrt(Math.max(0, aussen2 - dz * dz));
          const freiZ = Math.sqrt(Math.max(0, aussen2 - dx * dx));
          const wuchs = kachel.wuchs;
          let links = Math.max(wuchs?.min.x ?? 0, Math.floor((mitte.x - freiX - x0) / zelle));
          let rechts = Math.min(wuchs?.max.x ?? breite, Math.ceil((mitte.x + freiX - x0) / zelle));
          let unten = Math.max(wuchs?.min.y ?? 0, Math.floor((mitte.y - freiZ - z0) / zelle));
          let oben = Math.min(wuchs?.max.y ?? tiefe, Math.ceil((mitte.y + freiZ - z0) / zelle));
          if (links >= rechts || unten >= oben) return false;
          if (sicht instanceof THREE.Frustum && teil.matrixWorld.equals(einheit)) {
            // Für jede Ebene die beiden anderen Achsen an ihrem günstigsten Rand wählen.
            // Ein so ausgeschlossener Zellstreifen liegt selbst mit maximalem Wind ganz draußen.
            for (const ebene of sicht.planes) {
              const { x: a, y: b, z: c } = ebene.normal;
              const d = ebene.constant + a * x0 + c * z0 + b * (b >= 0 ? lokal.max.y : lokal.min.y)
                + (Math.abs(a) + Math.abs(c)) * kachel.halmRadius + .002;
              if (Math.abs(a) > 1e-8) {
                const grenze = (-d / zelle - c * (c >= 0 ? oben : unten)) / a;
                if (a > 0) links = Math.max(links, Math.floor(grenze));
                else rechts = Math.min(rechts, Math.ceil(grenze));
              }
              if (Math.abs(c) > 1e-8) {
                const grenze = (-d / zelle - a * (a >= 0 ? rechts : links)) / c;
                if (c > 0) unten = Math.max(unten, Math.floor(grenze));
                else oben = Math.min(oben, Math.ceil(grenze));
              }
              if (links >= rechts || unten >= oben) return false;
            }
          }
          const fx = x - n / 2 + links, fz = z - n / 2 + unten, spalten = rechts - links;
          if (fenster.getX(0) !== fx || fenster.getY(0) !== fz || fenster.getZ(0) !== spalten) {
            fenster.setXYZ(0, fx, fz, spalten);
            fenster.needsUpdate = true;
          }
          geo.instanceCount = (oben - unten) * spalten;
          return true;
        };
      }
      teil.receiveShadow = true;
      gruppe.add(teil);
      teile.push(kachel);
    }
  }
  const mesh = kachelnAn ? gruppe : gruppe.children[0]!;
  mesh.name = nurWiesenbereich ? 'Grasteppich-Milbinger-Foto' : innen > 0 ? 'Grasteppich-fern' : halb === TEPPICH_HALB ? 'Grasteppich' : 'Grasteppich-nah';
  const vorlauf = nurWiesenbereich || ORTS_BILDTAKT_AN || WELTPROGRAMME_AN ? new THREE.Mesh(teile[0].mesh.geometry.clone(), material) : undefined;
  if (vorlauf) {
    // Three bindet das Shaderprogramm auch bei null Instanzen. Damit landet
    // das erste Warten auf den Treiber beim Szenenstart und keine Karte im Bild.
    vorlauf.geometry.instanceCount = 0;
    vorlauf.receiveShadow = true;
    vorlauf.frustumCulled = false;
  }
  const box = new THREE.Box3();
  // Größtmöglicher Überstand in x/z inklusive Wind, Biegung und breitem Fernhalm.
  const ueberstand = halmfenster || uferProbe || wiesenbild ? halmRand : echt || viel ? 5 : 1.3;

  const ringtest = (ORTS_BILDTAKT_AN || freieHalmwiese || grasfensterweit) && sparsam && kachelnAn;
  // Dieselben gerundeten Grenzen wie im GLSL; Spielraum für Float32 am Weltort.
  const aussen2 = (aussen + 0.01) ** 2;
  const innen2 = Math.max(0, (fluss ? fluss.ein?.[0] ?? 0 : Number((innen * 0.45).toFixed(1))) - 0.01) ** 2;
  function pruefeRing(mx: number, mz: number): void {
    const raster = uniforms.uRaster.value;
    for (const t of teile) {
      if (!t.bewachsen) continue;
      const x0 = (raster.x + t.x) * zelle - mx, x1 = x0 + t.breite * zelle;
      const z0 = (raster.y + t.z) * zelle - mz, z1 = z0 + t.tiefe * zelle;
      const dx = Math.max(0, x0, -x1), dz = Math.max(0, z0, -z1);
      const ax = Math.max(Math.abs(x0), Math.abs(x1)), az = Math.max(Math.abs(z0), Math.abs(z1));
      t.mesh.visible = dx * dx + dz * dz <= aussen2 && ax * ax + az * az >= innen2;
      if (!t.mesh.visible) continue;
      // aZelle ist zeilenweise in aufsteigendem Z gepackt. Vollständig verdeckte
      // Schlusszeilen können vor dem Draw entfallen, ohne einen Halm umzuordnen.
      let bisZ = z1;
      if (z1 > 0 && dx * dx + z1 * z1 > aussen2) bisZ = Math.sqrt(aussen2 - dx * dx);
      if (ax * ax + z1 * z1 < innen2) bisZ = Math.min(bisZ, -Math.sqrt(innen2 - ax * ax));
      const zeilen = Math.max(0, Math.min(t.tiefe, Math.ceil((bisZ - z0) / zelle)));
      t.mesh.geometry.instanceCount = zeilen * t.breite;
    }
  }
  function setzeKachelgrenzen(): void {
    const raster = uniforms.uRaster.value;
    const texelIndex = (wert: number, ursprung: number) =>
      Math.max(0, Math.min(FELD_TEXEL - 1, Math.floor((wert - ursprung) / texel - 0.5)));
    for (const teil of teile) {
      const { mesh, x, z, breite, tiefe } = teil;
      teil.bewachsen = false;
      const x0 = (raster.x + x) * zelle, x1 = x0 + breite * zelle;
      const z0 = (raster.y + z) * zelle, z1 = z0 + tiefe * zelle;
      if (wiesenbereich) {
        const r = wiesenbereich.rahmen;
        mesh.visible = nurWiesenbereich
          ? x0 < r.z && x1 > r.x && z0 < r.w && z1 > r.y
          : wiesenbereich.gewicht(x0, z0) < 1 || wiesenbereich.gewicht(x1, z1) < 1;
        if (!mesh.visible) continue;
      }
      // Bilinearer Fußpunkt liegt zwischen den vier Texeln. Einen zusätzlichen Texel für
      // Rundung und Clamp am Texturrand einbeziehen.
      const i0 = Math.max(0, texelIndex(z0, lauf.z0) - 1);
      const i1 = Math.min(FELD_TEXEL - 1, texelIndex(z1, lauf.z0) + 2);
      const j0 = Math.max(0, texelIndex(x0, lauf.x0) - 1);
      const j1 = Math.min(FELD_TEXEL - 1, texelIndex(x1, lauf.x0) + 2);
      let tief = Infinity, hoch = -Infinity, dicht = 0;
      let wuchsX0 = FELD_TEXEL, wuchsX1 = -1, wuchsZ0 = FELD_TEXEL, wuchsZ1 = -1;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const d = daten[(i * FELD_TEXEL + j) * 4 + 1]!;
        dicht = Math.max(dicht, d);
        if (teil.wuchs && d > 0) {
          wuchsX0 = Math.min(wuchsX0, j); wuchsX1 = Math.max(wuchsX1, j);
          wuchsZ0 = Math.min(wuchsZ0, i); wuchsZ1 = Math.max(wuchsZ1, i);
        }
        const h = daten[(i * FELD_TEXEL + j) * 4]!;
        tief = Math.min(tief, h);
        hoch = Math.max(hoch, h);
      }
      // D464: Kachel ohne einen Halm (Dichte überall 0: Freihaltung, Wasser, Weg, Fels) gar nicht zeichnen
      if (!wiesenbereich) mesh.visible = dicht > 0;
      if (dicht <= 0) { mesh.visible = false; continue; }
      teil.bewachsen = true;
      const { x: ux, z: uz, rx, rz } = WEHR_HALMFELD;
      const horstKachel = uferbueschel
        && (Math.max(0, x0 - ux, ux - x1) / rx) ** 2 + (Math.max(0, z0 - uz, uz - z1) / rz) ** 2 <= 1.001;
      const radius = horstKachel ? horstRand : ueberstand;
      teil.halmRadius = horstKachel ? horstRand : halmRand;
      if (teil.wuchs) {
        // Ein Texel wirkt bilinear bis einen Texelabstand um seine Mitte.
        // Uferbüschel verschieben den Fuß dabei um höchstens 0,45 m je Achse.
        // Randtexel können durch Clamp auch außerhalb des Felds beitragen.
        const reserve = horstKachel ? .47 : .02;
        const wuchs = teil.wuchs;
        const min = (texelNr: number, feldAnfang: number, kachelAnfang: number) => texelNr === 0 ? 0
          : Math.max(0, Math.floor((feldAnfang + (texelNr - .5) * texel - reserve - kachelAnfang) / zelle));
        const max = (texelNr: number, feldAnfang: number, kachelAnfang: number, zellen: number) => texelNr === FELD_TEXEL - 1 ? zellen
          : Math.min(zellen, Math.ceil((feldAnfang + (texelNr + 1.5) * texel + reserve - kachelAnfang) / zelle));
        wuchs.min.set(min(wuchsX0, lauf.x0, x0), min(wuchsZ0, lauf.z0, z0));
        wuchs.max.set(max(wuchsX1, lauf.x0, x0, breite), max(wuchsZ1, lauf.z0, z0, tiefe));
        if (wuchs.min.x >= wuchs.max.x || wuchs.min.y >= wuchs.max.y) {
          teil.bewachsen = mesh.visible = false;
          continue;
        }
      }
      box.min.set(x0 + (teil.wuchs?.min.x ?? 0) * zelle - radius, tief - (wiesengras ? radius : 0.01), z0 + (teil.wuchs?.min.y ?? 0) * zelle - radius);
      box.max.set(x0 + (teil.wuchs?.max.x ?? breite) * zelle + radius,
        hoch + (halmfenster ? (horstKachel ? horstHoehe : wiesengras ? halmHoehe + radius : halmHoehe) : radius), z0 + (teil.wuchs?.max.y ?? tiefe) * zelle + radius);
      box.getBoundingSphere(mesh.geometry.boundingSphere!);
      mesh.geometry.boundingBox?.copy(box);
    }
  }
  // Der Fernring füllt (2·halb+8)² Texel — bei 72 m rund 23.000 statt 4.600. Seltener nachziehen;
  // sein Rand liegt im Auslauf, dort sieht man ein paar Meter Versatz nicht.
  const nachziehen = fluss?.nachziehen ?? TEPPICH_NACHZIEHEN * Math.max(1, halb / TEPPICH_HALB);

  // G-141: Das Füllen kostete gemessen 49–59 ms in einem Bild, alle 4 m Lauf. Jetzt läuft es
  // zeilenweise über mehrere Bilder in diese Hinterpuffer; die Texturen tauschen erst, wenn alles
  // steht. Der Rand von 4 m über das Halmfeld hinaus trägt die Bilder dazwischen.
  let datenNeu = new Float32Array(daten.length), tonNeu = new Float32Array(ton.length);
  const letzte = new THREE.Vector2(NaN, NaN);
  const vorderMitte = fluss ? new THREE.Vector2() : null;
  /** Laufende Füllung: Ursprung, Mitte und nächste Zeile; `zeile < 0` heisst keine. */
  const lauf = { x0: 0, z0: 0, mx: 0, mz: 0, zeile: -1 };

  // Beide Felder haben ein ortsfestes Raster. Gemeinsame Texel ändern sich beim Gehen
  // nicht, ihr alter Wert stammt aus demselben Höhenfeld, Wegtest und Biomeintrag.
  let hatVorderfeld = false, versatzX = 0, versatzZ = 0;

  function fuelleZeile(i: number): void {
    const altI = i + versatzZ;
    const start = Math.max(0, -versatzX), ende = Math.min(FELD_TEXEL, FELD_TEXEL - versatzX);
    const gemeinsam = (ORTS_BILDTAKT_AN || freieHalmwiese) && hatVorderfeld && altI >= 0 && altI < FELD_TEXEL && start < ende;
    if (gemeinsam) {
      const von = 4 * (altI * FELD_TEXEL + start + versatzX), bis = von + 4 * (ende - start);
      const ziel = 4 * (i * FELD_TEXEL + start);
      datenNeu.set(daten.subarray(von, bis), ziel);
      if (!foto) tonNeu.set(ton.subarray(von, bis), ziel);
    }
    for (let j = 0; j < FELD_TEXEL; j++) {
      if (gemeinsam && j === start) { j = ende - 1; continue; }
      const x = lauf.x0 + (j + 0.5) * texel, z = lauf.z0 + (i + 0.5) * texel, k = (i * FELD_TEXEL + j) * 4;
      wegsohle?.fuelle(x, z);
      const biom = feld.biom(x, z);
      const { x: ux, z: uz, rx, rz, kern2 } = WEHR_HALMFELD;
      const uferAbstand = uferProbe ? ((x - ux) / rx) ** 2 + ((z - uz) / rz) ** 2 : 1;
      const ufer = uferAbstand < 1;
      const saum = strassenwuchs?.probe(x, z);
      // Am aufgegebenen Feldweg darf der Bewuchs die alte Fahrspur überqueren.
      // Der übrige Wegtest schützt weiterhin kreuzende Straßen und gepflegte Zugänge.
      const feldrain = (talsaum || moorsaum) && !saum ? aufWeg.zumFeldrain?.(x, z) : undefined;
      const brache = feldrain ? strassenwuchs?.aufgabeFuer(feldrain.osmWeg, x, z) ?? 1 : 0;
      const rain = brache > .02 ? feldrain : undefined;
      const h = nurWiesenbereich ? hoeheAufFlaeche(feld, x, z) : feldrain && wegsohle
        ? hoeheAufFlaeche(bodenOhneWeg, x, z) : feld.hoehe(x, z);
      const schutzmaske = ufer || wiesenbild;
      const frei = (!saum || saum.gras > 0) && (!schutzmaske
        || (biom !== 'wasser' && grastiefe(x, z) <= 0.02 && (rain !== undefined || !aufWeg(x, z))));
      // D285: Mit Foto-Büscheln (`?gras=3`) tragen Siedlungen Hausgärten und Rasen statt kahlem Grund (Dorf-Prüfbild).
      let d = (foto && biom === 'siedlung') ? (nurWiesenbereich ? .86 : .75) : DICHTE[biom] ?? 0;
      let wuchshoehe = HOEHE[biom] ?? 0, hofduerre = 0, lichter = 0, bewachsen = 1;
      if (HOFNARBE_AN && wiesenbild && biom === 'siedlung') {
        // D743: Seit dem Zusammenbruch mäht hier niemand. Gepflegt bleibt nur der Umkreis bewohnter Orte.
        const aufgabe = strassenwuchs?.aufgabeFuer(undefined, x, z) ?? 1;
        d = THREE.MathUtils.lerp(.70, .92, aufgabe);
        wuchshoehe = THREE.MathUtils.lerp(.12, .44, aufgabe);
        if (HAUSAUSBAU_AN) {
          // D759: Am bewohnten Haus ist die Narbe geschlossen, betreten sind nur einzelne Stellen.
          const tritt = offeneErde(x, z);
          d = Math.max(d, .92 - .34 * tritt);
          wuchshoehe = Math.max(wuchshoehe, .25 - .12 * tritt);
        }
        // Unter dem Haus wächst nichts, an der Wand hält der Dachüberstand den Boden trocken.
        const wand = feld.hausplanum?.wandabstand(x, z) ?? Infinity;
        if (wand <= 0) d = 0;
        else if (wand < 1.4) { d *= .45 + .39 * wand; wuchshoehe *= .55 + .32 * wand; }
        if (HOFKRAUT_AN) {
          // D747: Unter Nesseln fehlt dem Gras Licht, auf mageren Stellen liegt Erde offen, dazwischen steht dürres Altgras.
          const kraut = krautbestand(x, z, wand) * krautaufgabe(aufgabe, wand), erde = offeneErde(x, z) * aufgabe * (1 - kraut);
          d *= 1 - .25 * kraut - .28 * erde;
          wuchshoehe *= 1 - .20 * kraut - .30 * erde;
          hofduerre = aufgabe * (.45 + .45 * erde) * (1 - .8 * kraut);
        }
      }
      if (LICHTUNGSGRAS_AN && kronen && (biom === 'wald' || biom === 'gebuesch')) {
        // D1093: Das Raster kennt nur 'Wald', auch wo auf 20 m kein Baum steht. Unter der Krone fehlt dem Gras Licht, ab etwa
        // einer halben Baumhöhe daneben schließt sich die Narbe. Flache Horste wechseln mit höheren.
        const rand = naechsteKrone(kronen, x, z)?.rand ?? Infinity;
        const horst = THREE.MathUtils.clamp(.5 + mikrorelief(x * 2.7 + 41, z * 2.7 - 17) * 2.2, 0, 1);
        [d, wuchshoehe] = lichtungswuchs(d, wuchshoehe, rand, horst);
      } else if (LICHTUNGSGRAS_AN && biom === 'siedlung' && !(HOFNARBE_AN && wiesenbild)) {
        d = Math.max(d, .82);
        wuchshoehe = Math.max(wuchshoehe, .30);
      }
      const imHof = hofwuchs(x, z) ?? einfahrtwuchs(x, z);
      if (imHof) { d = imHof.dichte; wuchshoehe = imHof.hoehe; }
      let trocken = 0, nass = 0, mooranteil = 0, freiWachsend = 1;
      const uebergang = LICHTUNGSGRAS_AN && d > 0 ? wiesenanteil(x, z) : 1;
      if (uebergang < 1) {
        // Ausgefranst statt Kreislinie: einzelne Horste reichen weiter hinein, der Rest bleibt niedriger.
        const horst = THREE.MathUtils.clamp(.5 + mikrorelief(x * 2.1 - 59, z * 2.1 + 23) * 2.4, 0, 1);
        const voll = THREE.MathUtils.smoothstep(uebergang + .5 * (horst - .5), .1, .8);
        d *= voll; wuchshoehe *= .5 + .5 * voll;
      }
      if (d > 0 && (!frei || (uebergang < 1 ? uebergang <= 0 : gesperrt(x, z, 'streu')) || (!schutzmaske && (grastiefe(x, z) > 0.02 || aufWeg(x, z))))) d = 0;
      // D1367: Je tiefer es steht, desto weniger Halme erreichen die Luft.
      if (flutwiese && d > 0) { const t = feld.wasserTiefe(x, z); if (t > .02) d *= 1 - .75 * THREE.MathUtils.smoothstep(t, .12, FLUTGRAS); }
      let hangsaum = 0, wegabstand = 15, sonnhang = 0, hangmass = 0;
      if (d > 0) {
        // Hang: ab ~40° kein Halt mehr (wie die Grasbüschel-Props).
        const gx = feld.hoehe(x + 0.5, z) - feld.hoehe(x - 0.5, z);
        const gz = feld.hoehe(x, z + 0.5) - feld.hoehe(x, z - 0.5);
        const steigung = Math.hypot(gx, gz);
        hangmass = steigung;
        if (WEGSAUM_AN && biom === 'fels') {
          // D1086: Unter rund 25° hält sich über Schutt genug Feinboden für Magerrasen, in Polstern mit steinigen Lücken.
          const mager = (1 - THREE.MathUtils.smoothstep(steigung, .32, .56))
            * THREE.MathUtils.clamp(.62 + mikrorelief(x * 3.1 - 83, z * 3.1 + 211) * 2.1, .15, 1);
          d = Math.max(d, .78 * mager);
          wuchshoehe = Math.max(wuchshoehe, .16 + .16 * mager);
        }
        // +z zeigt nach Süden. Auf südwärts abfallenden Hängen trocknet die Narbe früher aus.
        if (talsaum) sonnhang = THREE.MathUtils.smoothstep(-gz, .06, .48);
        // Das grobe Waldbiom enthält auch offene Straßenböschungen. Am Fuß wächst ein
        // niedriger Saum, darüber folgen Altgrasinseln. Der geschlossene Wald bleibt lichtarm.
        if (wiesengras && aufWeg.zurWegkante && (biom === 'wald' || biom === 'gebuesch')
          && (moorsaum || talsaum || steigung > .14) && steigung < 1.24) {
          const rand = aufWeg.zurWegkante(x, z);
          wegabstand = rand;
          if (rand < 15) {
            const insel = THREE.MathUtils.clamp(.56 + mikrorelief(x * 4.2 + 19, z * 4.2 - 67) * 2.3, 0, 1);
            hangsaum = (1 - THREE.MathUtils.smoothstep(rand, 4 + 3 * insel, 8 + 7 * insel))
              * THREE.MathUtils.smoothstep(steigung, .14, .34) * (1 - THREE.MathUtils.smoothstep(steigung, .88, 1.24));
            // Ein lichter Wegsaum folgt auch auf ebenem Moorboden der Wegachse.
            // In geschlossenem Wald läuft das Untergras nach wenigen Metern aus.
            if (moorsaum) hangsaum = Math.max(hangsaum,
              1 - THREE.MathUtils.smoothstep(rand, 1.4 + insel, 4.2 + 3.8 * insel));
            if (talsaum) {
              // An einem lichten Weg im Bergmischwald läuft der Bestand im Gehölz aus.
              const lichtsaum = 1 - THREE.MathUtils.smoothstep(rand, 1 + insel, 4.5 + 2.8 * insel);
              hangsaum = Math.max(hangsaum, lichtsaum * (.84 - .20 * sonnhang));
            }
            d = THREE.MathUtils.lerp(d, .80 + .20 * insel, hangsaum);
            wuchshoehe = THREE.MathUtils.lerp(wuchshoehe, .47 + .22 * insel, hangsaum);
          }
        }
        if (saum) {
          // Auf der Fahrbahn wurzeln Horste nur im aufgebrochenen Rand. Hinter dem
          // Bankett geht die standortgebundene Belegung in das vorhandene Biom über.
          const kante = 1 - THREE.MathUtils.smoothstep(saum.rand, .75, 4.5);
          d = THREE.MathUtils.lerp(d, saum.gras, kante); bewachsen *= THREE.MathUtils.lerp(1, saum.gras, kante);
          wuchshoehe = THREE.MathUtils.lerp(wuchshoehe, .12 + .38 * saum.gras, kante);
        }
        const boeschung = ufer ? 1 - THREE.MathUtils.smoothstep(uferAbstand, kern2, 1) : 0;
        // Graswurzeln halten auch mittlere Böschungen bedeckt. Felsbiome
        // und steile Rutschflächen behalten ihren bisherigen Auslauf.
        const wiesenhang = wiesenfaecher && (biom === 'wiese' || biom === 'gebuesch' || biom === 'wald') ? .68 : 0;
        const hang = Math.max(boeschung, wiesenhang);
        const halt = 1 - THREE.MathUtils.smoothstep(steigung, 0.6 + .22 * hang, 0.9 + .32 * hang);
        d *= halt; bewachsen *= halt;
        if (uferwiese) d = Math.min(1, d * (1 + .85 * boeschung));
      }
      if (wiesenbild && d > 0) {
        // Mehrere Wuchsskalen entstehen im vorhandenen 1-m-Feld statt je
        // Vertex. Die Koordinaten haben dieselbe Lage in allen Grasringen.
        nass = feld.nass(x, z);
        const wuchs = THREE.MathUtils.clamp(.53 + 1.75 * mikrorelief(x * 3.2 + 157, z * 3.2 - 421), 0, 1);
        const horst = wiesenhorste
          ? THREE.MathUtils.smoothstep(.50 + 2.7 * mikrorelief(x * 6.7 - 401, z * 6.7 + 909), .19, .88)
          : wuchs;
        d = Math.min(1, d * (wiesenhorste ? .87 + .54 * horst : wiesenfaecher ? .96 + .46 * wuchs : .86 + .53 * wuchs));
        wuchshoehe *= wiesenhorste ? .80 + .55 * (.35 * wuchs + .65 * horst) : wiesenfaecher ? .80 + .55 * wuchs : .78 + .48 * wuchs;
        trocken = grundduerre(wuchs, hofduerre, nass);
        if (wiesengras) {
          // Ein Wurzelstock verdrängt benachbarte Halme. Neben seinen hohen Trieben
          // liegen kurze, offene Narben. Beide folgen denselben festen Standortwerten.
          d *= .86 + .14 * horst;
          wuchshoehe *= .84 + .16 * horst;
          if (talsaum && biom === 'wiese' && (!saum || saum.rand > 1.5)) {
            // Auf der Talwiese stehen über der niedrigen Narbe zusammenhängende Altgraszüge.
            // Trockene Kuppen tragen kürzere Halme, die feuchten Ufer höhere Horste.
            freiWachsend = strassenwuchs?.aufgabeFuer(undefined, x, z) ?? 1;
            const bestand = .60 * wuchs + .40 * horst;
            trocken = talduerre(trocken, sonnhang, nass);
            const narbe = .25 + .47 * bestand + .21 * nass - .11 * trocken;
            wuchshoehe = THREE.MathUtils.lerp(.17 + .14 * bestand, narbe, freiWachsend);
            d *= .90 + .10 * bestand - .18 * sonnhang * trocken; lichter = .12 * sonnhang * trocken;
          }
        }
      }
      if ((moorhalme || (wiesengras && moor)) && d > 0) {
        // Im Moor wechseln niedrige Schlenken und bewachsene Bulten. Dieselben
        // zusammenhängenden Streifen laufen schwächer durch die Feuchtwiesen.
        mooranteil = biom === 'moor' ? 1 : biom === 'wiese' ? .48
          : biom === 'wald' || biom === 'gebuesch' ? .22 : 0;
        if (mooranteil > 0) {
          const feuchte = mooranteil >= .48 ? (wiesengras ? nass : feld.nass(x, z)) : 0;
          const horst = mikrorelief(x * 2.5 + z * 1.35 - 401, z * 3.3 + 909);
          const bult = THREE.MathUtils.smoothstep(.48 + 2.65 * horst - .34 * feuchte, .14, .75);
          if (moorsaum && (!saum || saum.rand > 1.5) && (biom === 'wiese' || biom === 'moor')) {
            // Zwischen Pfeifengrasbulten bleibt eine niedrige Grasnarbe, im
            // wassergesättigten Torf offen. Höhe und Belegung folgen demselben Bestand.
            const deckung = THREE.MathUtils.lerp(.64 - .27 * feuchte, .99, bult);
            d = Math.min(d * 1.7, THREE.MathUtils.lerp(d, deckung, .8));
            wuchshoehe = THREE.MathUtils.lerp(wuchshoehe, .23 + .46 * bult, .84);
          } else {
            d = Math.min(1, d * (1 - mooranteil * (.60 - .76 * bult)));
            wuchshoehe *= 1 - mooranteil * (.58 - .58 * bult);
          }
        }
      }
      if ((talsaum || moorsaum) && d > 0 && freiWachsend > 0 && feld.bestandshoehe
        && (biom === 'wiese' || biom === 'moor')) {
        // Der Hub nach Terrassierung und Nahhöhen bestimmt, wo Wasser zusammenläuft.
        // Im Moor tragen die erhöhten Bulten höhere Horste, im Mineralboden die Mulden.
        const rand = feldrain?.rand ?? saum?.rand ?? Infinity;
        const freiAmRand = THREE.MathUtils.smoothstep(rand, 1.5, 4.5) * freiWachsend;
        if (freiAmRand > 0) {
          const hub = ((feldrain && wegsohle) || nurWiesenbereich ? feld.hoehe(x, z) : h) - feld.bestandshoehe(x, z);
          const ruecken = THREE.MathUtils.smoothstep(hub, .015, .24) * freiAmRand;
          const senke = THREE.MathUtils.smoothstep(-hub, .015, .22) * freiAmRand;
          const torf = biom === 'moor';
          const guenstig = torf ? ruecken : senke, karg = torf ? senke : ruecken;
          lichter += .07 * karg;
          d = Math.min(1, d * (1 + .26 * guenstig - (torf ? .53 : .16) * karg));
          wuchshoehe += guenstig * .55 * ((torf ? .73 : .83) - wuchshoehe)
            - karg * (torf ? .65 : .41) * wuchshoehe;
          trocken = reliefduerre(trocken, senke, ruecken, nass);
        }
      }
      // D1086: Zwischen Weg und Bach bleibt oft nur ein Raster breit Boden. Seine Narbe ist geschlossen, sonst mischt das Raster sie weg.
      if (WEGSAUM_AN && saum && d > 0 && saum.rand > .15 && saum.rand < 1.6) {
        d = Math.max(d, .96);
        // Ein Schritt neben der Decke wird kaum noch getreten: 15 bis 25 cm statt weniger Zentimeter.
        wuchshoehe = Math.max(wuchshoehe, .34 * THREE.MathUtils.smoothstep(saum.rand, .2, 1));
      }
      // D272: Alpha = Höhenfaktor. Kürzer (×0,55) wo ein Weg bis 1,5 m, ×0,7 wo Wasser bis 2 m entfernt liegt —
      // Wegrand und Ufer sind betreten bzw. nass, dort steht kein Hochgras.
      // D1086: -.85 zog im 1-m-Raster auch die Halme bis 70 cm neben der Decke unter den Boden, am Bach ebenso vom Wasser her.
      let hf = frei ? 1 : foto ? 0 : WEGSAUM_AN && saum ? (saum.rand > .3 ? .25 : -.10) : -.85;
      if ((foto || WEHRUFER_AN || wiesenbild) && d > 0) {
        if (rain !== undefined) {
          const narbe = feldwegNarbe(x, z);
          const zwischen = THREE.MathUtils.smoothstep(rain.radabstand, .12, .48);
          const insel = THREE.MathUtils.smoothstep(narbe, .17, .71);
          const aussen = THREE.MathUtils.smoothstep(rain.rand, .25, 2.45);
          // Unter den Rädern bleibt örtlich verdichtete Erde offen. Wo sich
          // Feinboden gesammelt hat, greifen Horste über eine oder beide Spuren.
          const siedlung = brache * (rain.kies ? .71 : 1)
            * (.075 + .90 * insel + zwischen * (.69 - .68 * insel));
          const aufwuchs = THREE.MathUtils.lerp(siedlung, 1, aussen);
          d *= aufwuchs; bewachsen *= aufwuchs;
          wuchshoehe = THREE.MathUtils.lerp(.11 + .63 * siedlung * (.72 + .28 * narbe), wuchshoehe, aussen);
          hf = .45 + .55 * aufwuchs;
        } else if (saum && saum.rand <= 1.5) hf = (.42 + .48 * saum.gras) * (WEGSAUM_AN ? .62 + .50 * Math.max(saum.aufgabe, THREE.MathUtils.smoothstep(saum.rand, .1, .9)) : 1);
        else if ((moorsaum || talsaum) && wegabstand < 3) hf = .34 + .66 * THREE.MathUtils.smoothstep(wegabstand, .45, 2.7);
        else if (aufWeg(x + 1.5, z) || aufWeg(x - 1.5, z) || aufWeg(x, z + 1.5) || aufWeg(x, z - 1.5)) hf = schutzmaske ? .34 + .36 * hangsaum : .55;
        else if (wiesenbild ? nass > .12 : feld.wasserTiefe(x + 2, z) > 0.02 || feld.wasserTiefe(x - 2, z) > 0.02
          || feld.wasserTiefe(x, z + 2) > 0.02 || feld.wasserTiefe(x, z - 2) > 0.02) hf = 0.7;
      }
      if (berg && d > 0 && biom === 'wiese' && !imHof) {
        // Ungemäht steht die Narbe geschlossen, auf trockenen Rücken und Südhängen etwas lichter; Radspuren, Steilhänge und Straßenränder behalten ihre Lücken. Hoch und niedrig wechseln in Zügen quer zum Hang.
        d = Math.max(d, (.94 - lichter) * bewachsen);
        wuchshoehe = THREE.MathUtils.lerp(wuchshoehe, Math.min(.92, (wuchshoehe + .10) * (.90 + .75 * wuchszug(x, z))), bewachsen);
      }
      if (DORFWIESE_AN && berg && d > 0 && biom === 'siedlung' && !imHof && !rain && (!saum || saum.rand > 1.5)) {
        const anteil = dorfwiesenAnteil(x, z);
        if (anteil > 0) {
          // Dieselben Wuchszüge wie die Rispen. Wegränder und der trockene Traufsaum bleiben kurz.
          const hof = anteil - blockanteil(x, z);
          const lager = lagergras(x, z, hof) * (1 - nass);
          // In den windgeschützten Lücken bleiben hohe, frische Horste.
          const horst = dorfwiesenzug(x, z, wuchszug(x, z));
          const zug = Math.max(horst, .68 * hof * (1 - lager) * (1 - horst)) * (1 - .73 * lager);
          const frei = dorfsaum(feld.hausplanum?.wandabstand(x, z) ?? Infinity, zug);
          const gewicht = anteil * frei * bewachsen;
          const bedeckung = THREE.MathUtils.lerp(.78 + .19 * Math.min(horst, zug), .99, hof);
          d = THREE.MathUtils.lerp(d, bedeckung, gewicht);
          wuchshoehe = THREE.MathUtils.lerp(wuchshoehe, dorfhalm(zug), gewicht);
          // Vorjährige trockene Blätter überdauern unter dem Überstand
          // und auf kurzen, trockenen Kuppen. Nasse Stellen bleiben grün.
          const rest = anteil * (1 - nass) * (.82 - .68 * frei * zug);
          trocken = Math.max(trocken, .96 * lager, rest * (1 - .50 * hof * frei));
        }
        // Auch die vorherige Siedlungswiese weicht der Trittspur.
        d *= 1 - Math.max(0, hofflaeche(x,z) - anteil);
      }
      // D1436: Am Torfstadel gilt allein sein Bestand. In den Spuren zieht der Höhenfaktor die Halme unter den Boden, das 1-m-Raster trennt sie sonst nicht.
      const torf = torfwuchs(x, z);
      if (torf) { d = torf.dichte; wuchshoehe = torf.hoehe; hf = torfboden(x, z) > .32 ? -.7 : 1; }
      if (feinufer && hf === -.85 && (biom === 'wasser' || (biom === 'wiese' && grastiefe(x,z) > .02))
        && !aufWeg(x,z) && (biom === 'wiese' || feld.biom(x-3,z) === 'wiese' || feld.biom(x+3,z) === 'wiese'
          || feld.biom(x,z-3) === 'wiese' || feld.biom(x,z+3) === 'wiese'))
        hf = ufermaske(x, z, uferFrei);
      // D1636. Auch oberhalb des Geländeeinschnitts wird der Bewuchs bei
      // Hochwasser niedergedrückt. Derselbe Abstand gilt für die Rispen.
      const bach = feld.wildbach, uferprofil = bach?.profil(x, z, bach.reichweiteBank);
      if (bach && uferprofil && uferprofil.rand < uferprofil.hochgrasAb) {
        const { kiessaum } = bach.plan;
        const { rand, hochgrasAb } = uferprofil;
        const wiese = THREE.MathUtils.smoothstep(rand, kiessaum, hochgrasAb);
        // Kurze Narbe schließt sich schon eine Kiessaumbreite oberhalb
        // des Kieses. Volle Höhe erst am trockenen Rand wie beim Altgras.
        d *= THREE.MathUtils.smoothstep(rand, kiessaum, Math.min(2 * kiessaum, hochgrasAb));
        wuchshoehe *= .16 + .84 * wiese ** 3;
        nass = Math.max(nass, 1 - wiese);
        trocken *= wiese;
        // Negative Werte enthalten Sperren oder die 24 Bits der Ufermaske.
        if (hf > 0) hf *= rand <= kiessaum ? 0 : .42 + .58 * wiese;
      }
      if (d > 0 && kronen?.wechsel) {
        const licht=graslicht(kronenlicht(kronen,x,z));
        d *= licht;
        if (kronen.wechsel(x,z)) { d *= wildplan.bewuchs.wechselDichte; wuchshoehe *= wildplan.bewuchs.wechselHoehe; }
        else if (licht>0 && hf>0 && !torf && !imHof && !rain && !uferprofil && (!saum || saum.rand>0)
          && (biom==='siedlung'||biom==='ruine'||biom==='wiese') && kronen.hauswiese?.(x,z)) {
          const hoehe=altgras(x,z,licht);
          wuchshoehe=Math.max(wuchshoehe,hoehe);
          // Vorjährige Halme bleiben örtlich stehen. Bodenfeuchte und
          // Niedertreten haben Vorrang. Kein zusätzliches Halmgitter.
          trocken=Math.max(trocken,hoehe*(1-nass));
        }
      }
      // D1788. Zwischen See und Weg am Wehr mäht und tritt niemand; auf dem Weg selbst und im Wasser bleibt es dabei.
      const hoch = feld.hochgras && (frei || (!!saum && saum.rand > .1)) && feld.wasserTiefe(x, z) < .9 ? feld.hochgras.an(x, z) : 0;
      if (hoch > 0) { d = Math.max(d, .92 * hoch); wuchshoehe = THREE.MathUtils.lerp(wuchshoehe, Math.max(wuchshoehe, feld.hochgras!.hoch * (.72 + .4 * wuchszug(x, z))), hoch); hf = Math.max(hf, hoch); }
      // D1721. Im Kies und am Tritt bleibt nur der gezielt gesetzte Hausbewuchs.
      if (feld.haussaum?.(x,z)) { d = 0; wuchshoehe = 0; if (hf > 0) hf = 0; }
      datenNeu[k] = uferprofil && (uferprofil.gewicht || uferprofil.abtrag) ? hoeheAufFlaeche(feld,x,z) : h;
      datenNeu[k + 1] = d; datenNeu[k + 2] = wuchshoehe; datenNeu[k + 3] = hf;
      if (foto) continue;
      feld.bodenfarbe(x, z, farbe);
      tonNeu[k] = farbe.r; tonNeu[k + 1] = farbe.g; tonNeu[k + 2] = farbe.b;
      const feuchtwiese = wiesengras ? Math.max(mooranteil, nass) : 0;
      tonNeu[k + 3] = feuchtwiese > .22 ? -feuchtwiese : wiesenbild ? trocken : moorhalme ? mooranteil : 1;
      if (fernbild) halmmittel(tonNeu, k, farbe, tonNeu[k + 3], d, hangmass, talsaum);
    }
  }

  let warteAufSaat=kronen?.saatBereit===false;
  function ziehNach(mx: number, mz: number, frist = Infinity): boolean {
    // Nach der ersten Saat unter den neuen Kronen auch bei stillstehender
    // Figur nachziehen. Das alte Feld bleibt bis zum Tausch sichtbar.
    if(warteAufSaat && kronen?.saatBereit) {
      warteAufSaat=false;
      letzte.set(NaN,NaN);
      lauf.zeile=-1;
      hatVorderfeld=false;
    }
    uniforms.uMitte.value.set(mx, mz);
    if (ringtest) pruefeRing(mx, mz);
    // Vor Verbrauch des Puffers den Rest im selben Bild abschließen.
    // Bei Teleport veraltete Teilarbeit verwerfen und das Zielfeld füllen.
    if (fluss && vorderMitte && hatVorderfeld && Math.hypot(mx - vorderMitte.x, mz - vorderMitte.y) >= fluss.reserve) {
      frist = Infinity;
      if (lauf.zeile >= 0 && Math.hypot(mx - lauf.mx, mz - lauf.mz) >= nachziehen) {
        lauf.zeile = -1;
        letzte.set(NaN, NaN);
      }
    }
    if (lauf.zeile < 0) {
      if (Math.hypot(mx - letzte.x, mz - letzte.y) < nachziehen) return false;
      letzte.set(mx, mz);
      lauf.mx = mx; lauf.mz = mz; lauf.zeile = 0;
      lauf.x0 = (Math.floor(mx / texel) - FELD_TEXEL / 2) * texel;
      lauf.z0 = (Math.floor(mz / texel) - FELD_TEXEL / 2) * texel;
      versatzX = Math.round((lauf.x0 - uniforms.uFeldUrsprung.value.x) / texel);
      versatzZ = Math.round((lauf.z0 - uniforms.uFeldUrsprung.value.y) / texel);
    }
    do fuelleZeile(lauf.zeile++);
    while (lauf.zeile < FELD_TEXEL && performance.now() < frist);
    if (lauf.zeile < FELD_TEXEL) return true;
    lauf.zeile = -1;
    [daten, datenNeu] = [datenNeu, daten];
    feldTextur.image.data = daten;
    wegsohle?.uebernehmen();
    if (tonTextur) {
      [ton, tonNeu] = [tonNeu, ton];
      tonTextur.image.data = ton;
      tonTextur.needsUpdate = true;
    }
    hatVorderfeld = true;
    vorderMitte?.set(lauf.mx, lauf.mz);
    uniforms.uFeldUrsprung.value.set(lauf.x0, lauf.z0, 1 / FELD_TEXEL);
    uniforms.uRaster.value.set(Math.round(lauf.mx / zelle), Math.round(lauf.mz / zelle), zelle);
    if (kachelnAn) setzeKachelgrenzen();
    if (ringtest) pruefeRing(mx, mz);
    feldTextur.needsUpdate = true;
    return true;
  }

  return {
    mesh,
    vorlauf,
    setzeZeit: (t) => { uniforms.uZeit.value = t; },
    ziehNach,
    dispose: () => {
      for (const teil of teile) teil.mesh.geometry.dispose();
      vorlauf?.geometry.dispose();
      halm.dispose(); material.dispose(); feldTextur.dispose(); tonTextur?.dispose(); wegsohle?.karte.dispose();
    },
  };
}
