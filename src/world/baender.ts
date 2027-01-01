import { DORFHEUTE_AN } from './dorfheute.js';
import dorf from '../../content/dorfheute.json';
/**
 * BRACHLAND — Wege und Gewässer als Bänder auf den Kacheln
 *
 * Warum eigenes Modul, warum je Kachel?
 *
 * Ein Band, das einmal für die ganze Region gebaut wird, muss sich für **eine**
 * Höhe entscheiden. Das Gelände hat aber je nach Kameraabstand fünf: 2 m
 * Vertexabstand in der Nähe, 32 m in der Ferne. Gemessen hing das Wegband auf der
 * gröbsten Stufe zu 26 % über einem halben Meter in der Luft, das Gewässerband im
 * Mittel 2,5 m (`npm run aufsatz`, G-70). Eine Böschung konnte das zudecken —
 * beheben konnte sie es nicht, und sie kostete 112.000 Dreiecke auf Meshes, die
 * nie gecullt werden.
 *
 * Lose Wege werden an den Bodendreiecken und Kachelgrenzen geteilt. Dadurch
 * folgt die Deckschicht quer und längs dem Gelände, auf jeder LOD-Stufe.
 * Gebaute Straßen und Gewässer nutzen bei hohen Nahtsprüngen eine Schürze.
 *
 * Nebenwirkung, die genauso wichtig ist: Bänder werden jetzt wie das Gelände
 * nach Entfernung ausgeblendet.
 */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { REGENBILD_AN } from '../spiel/region.js';
import { BACHFEIN } from '../spiel/bachfein.js';
import { wildbachband } from './wildbach.js';
import { fliessTempo } from '../engine/wasserphysik.js';
import * as THREE from 'three';
import { BACHPLATZ_AN, BANDSCHMIEGE_AN, UFERSCHLUSS_AN, GARTENVERFALL_AN, GEWAESSER_ECHT, WEHRUFER_AN, WELTLOOK_AN, HAUSFRONT_AN, KOLLAPS_AN, STRASSENPROFIL_AN, STRASSENVERFALL_AN, WOHNWEGQUERSCHNITT_AN } from './echt.js';
import type { Strassenkulisse, WohnwegQuerschnitt } from '../data/schema.js';
import { gewaesserTiefe, randAbstand, TEICH_UFER } from './wasserfeld.js';
import { PALETTE } from './palette.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import { MASSSTAB, WEG_TEILUNG, orientierteHuelle } from './terrain.js';
import { istHofZielhaus } from './hofplatz.js';
import { bachmitte, type Bachstueck } from './bachbett.js';
import { baueBruchholz } from './bruchholz.js';
import { schneideAsphaltbruch } from './asphaltbruch.js';
import { mulberry } from './props.js';
import { querschnittGrenzen, querschnittKanten, schneideEcke, teileAmBodenraster, WEG_UEBER_GRUND } from './strassenquerschnitt.js';
import { KACHEL, LOD_STUFEN, FELDWEG_TEILE, hoeheAufFlaeche, spiegelAufFlaeche,
         type HoehenFeld, type Kachel } from './lod.js';

/** Wie hoch die Wasserfläche über dem Gelände liegt. */
export const WASSER_UEBER_GRUND = 0.06;
export { WEG_UEBER_GRUND };

/**
 * Ab diesem Gefälle je Teilstück wird aus dem liegenden Band eine stehende Fläche.
 *
 * Ein Bach, der 40 Höhenmeter auf 60 Metern Lauflänge verliert, ist im echten
 * Œntal kein Bach mehr, sondern eine Kaskade. Entschieden wird das **einmal** auf
 * der feinen Fläche und im Stück gespeichert — würde jede LOD-Stufe neu urteilen,
 * verwandelten sich Wasserfälle beim Weggehen in Bäche.
 */
const WASSERFALL_AB = 0.22;

/** Nahtsprung unter dieser Höhe braucht keine Schürze. */
const NAHT_AB = 0.3;
/** Und über dieser sieht man sie ohnehin nicht mehr. */
const NAHT_MAX = 2.5;

/** Ein fertig zerlegtes Teilstück eines Bandes, in Weltkoordinaten. */
export interface Bandstueck {
  ax: number; az: number; bx: number; bz: number;
  /** Ursprung der Straße, auch wenn am Knoten mehrere OSM-Wege dieselben Weltkoordinaten haben. */
  osmWeg?: number;
  /** Halbe Breite quer zur Laufrichtung. */
  nx: number; nz: number;
  /** Gemeinsamer Querschnitt zweier Wegstücke am OSM-Knick. */
  anfangsQuer?: readonly [number, number]; endQuer?: readonly [number, number];
  /** Lauflänge in Metern an beiden Enden — wird zu `uv.y`. */
  v1: number; v2: number;
  /** Steht dieses Stück als Wasserfall? Einmal entschieden, nie neu. */
  fall: boolean;
  /** Für Flächenfreihaltung erhalten, durch die Querschnittprobe gezeichnet. */
  querschnitt?: true;
  /** D1721. Am Vorplatz liegen die Platten auf den einzelnen Geländedreiecken. */
  vorplatz?: readonly [boolean, boolean];
  /** Fließachse mal Geschwindigkeit, Tiefenmaß und Wasserklasse (0 klar, 1 humos, 2 Moorgraben). */
  wasserlauf?: readonly [number, number, number, number];
  /** Kartierter Entwässerungsgraben. Bäche behalten ihr eigenes Ufer. */
  graben?: true;
  /** Belag des Wegs — Farbe und Oberfläche. Bei Gewässern undefiniert. */
  belag?: Wegbelag;
  /** Kartierter Belag, soweit ein passendes Material zur Verfügung steht. */
  weltbelag?: Wegbelag;
}

/**
 * Wie ein Weg aussieht, je OSM-Klasse.
 *
 * In den Weltdaten stehen neun Klassen über 170,5 km — von `secondary` (8 m
 * Asphalt) bis `path` (1,6 m Trampelpfad). Gezeichnet wurden sie bis jetzt alle
 * mit **einer** Farbe und demselben Spurrinnenmuster; unterscheidbar waren sie nur
 * an der Breite. Eine Landstraße, die aussieht wie ein Trampelpfad, kostet mehr
 * Glaubwürdigkeit als jedes fehlende Modell.
 *
 * Alle drei Werte gehen als Vertexattribut ins Band, nicht als Material: Ein
 * zweites Material wäre ein zweiter Draw Call je Kachel, und das Wegnetz ist der
 * Teil der Szene mit den meisten Kacheln.
 */
export interface Wegbelag {
  /** Grundfarbe in sRGB-Hex. */
  farbe: string;
  /** Stärke der Spurrinnen, 0 = keine. Nur ausgefahrene Wege haben welche. */
  rinne: number;
  /** Wie stark der Rand ausfranst. Asphalt hat eine Kante, ein Pfad nicht. */
  franse: number;
  /** Straßenverfall des gewählten OSM-Abschnitts. */
  verfall?: number;
  /** Böschung zwischen Fahrbahndecke und angrenzender Wiese. */
  bodensaum?: boolean;
  /** Loser Belag. Ohne Quellenangabe gilt die Wegklasse. */
  erdpfad?: boolean;
  /** Kartierter Asphalt oder gebundene Straßenklasse ohne genauere Belagsangabe. */
  asphalt?: boolean;
  /** Nur die Darstellung. Breite Zufahrt ohne Angabe zum Belag. */
  alteZufahrt?: boolean;
  /** Halbe Wegbreite und freie Endstationen in Metern, -1 an angeschlossenen Enden. */
  pfadprofil?: [number, number, number];
}

export const WEGBELAG: Record<string, Wegbelag> = {
  // Asphalt: dunkel, geschlossen, scharfe Kante. Keine Rinnen — die entstehen
  // durch Räder auf losem Grund, nicht auf gebundener Decke.
  secondary:    { farbe: PALETTE.weg.secondary, rinne: 0,    franse: 0.15 },
  tertiary:     { farbe: PALETTE.weg.tertiary, rinne: 0,    franse: 0.18 },
  residential:  { farbe: PALETTE.weg.residential, rinne: 0,    franse: 0.25 },
  unclassified: { farbe: PALETTE.weg.unclassified, rinne: 0.1,  franse: 0.35 },
  cycleway:     { farbe: PALETTE.weg.cycleway, rinne: 0,    franse: 0.2 },
  // Hofzufahrt: Beton oder verdichteter Schotter, heller, zwei schwache Spuren.
  service:      { farbe: PALETTE.weg.service, rinne: 0.25, franse: 0.5 },
  // Feldweg: der Normalfall im Œntal, 71 km. Zwei ausgefahrene Spuren mit
  // Grasstreifen dazwischen, Rand völlig unscharf.
  track:        { farbe: PALETTE.weg.track, rinne: 0.55, franse: 1.0 },
  // Trampelpfad: zu schmal für Spuren, dafür kaum ein Rand.
  path:         { farbe: PALETTE.weg.path, rinne: 0,    franse: 1.2 },
  footway:      { farbe: PALETTE.weg.footway, rinne: 0,    franse: 1.1 },
};

/** Für eine Klasse, die in WEGBELAG fehlt — sichtbar neutral, nicht heimlich. */
const BELAG_STANDARD: Wegbelag = { farbe: PALETTE.weg.standard, rinne: 0.2, franse: 0.6 };

const KIESBELAEGE = new Set(['gravel', 'fine_gravel', 'compacted']);
const ERDBELAEGE = new Set(['ground', 'dirt', 'unpaved', 'mud', 'grass']);
const GEBUNDENE_BELAEGE = new Set(['asphalt', 'concrete', 'paved', 'paving_stones', 'sett', 'cobblestone', 'wood']);

function belagNachQuelle(belag: Wegbelag, oberflaeche?: string): Wegbelag {
  if (!oberflaeche) return belag;
  if (KIESBELAEGE.has(oberflaeche)) {
    return { ...belag, farbe: PALETTE.weg.service, franse: .72, erdpfad: true };
  }
  if (ERDBELAEGE.has(oberflaeche)) {
    return { ...belag, farbe: belag.franse >= .8 ? belag.farbe : PALETTE.weg.track,
      franse: Math.max(1, belag.franse), erdpfad: true };
  }
  if (GEBUNDENE_BELAEGE.has(oberflaeche)) {
    // Ein befestigter Fußweg bleibt schmal. Der Belag darf keine Erdspur zeichnen.
    return { ...belag, farbe: belag.franse >= .3 ? PALETTE.weg.cycleway : belag.farbe,
      rinne: 0, franse: Math.min(.25, belag.franse), erdpfad: false };
  }
  return belag;
}

function istErdpfad(belag?: Wegbelag): boolean {
  return !!belag && !belag.bodensaum && (belag.erdpfad ?? belag.franse >= .8);
}

/** Welche Klassen in den Weltdaten keinen Eintrag haben. Für Werkzeuge. */
export const belagFehlt = new Set<string>();

function belagFuer(art: string): Wegbelag {
  const b = WEGBELAG[art];
  if (b) return b;
  belagFehlt.add(art);
  return BELAG_STANDARD;
}

/** Das Wuchsfeld und der Belag lesen dieselbe Gewichtung der losen Deckschicht. */
export function wegoberflaeche(weg: Weltdaten['wege'][number], zustand?: Strassenkulisse['wege'][number]): Wegbelag {
  const basis = belagFuer(weg.art);
  const oberflaeche = weg.quelle?.oberflaeche;
  const belag = zustand ? { ...basis, verfall: zustand.verfall, bodensaum: zustand.bodensaum }
    : belagNachQuelle(basis, oberflaeche);
  const asphalt = oberflaeche ? oberflaeche === 'asphalt' : basis.franse < .3;
  // Wie wegTest in props.ts ab 3,8 m eine befestigte Zufahrt annehmen.
  // Die Quelle und die Abfrage für den geometrischen Asphaltbruch bleiben unverändert.
  if (DORFHEUTE_AN && !zustand && !oberflaeche && weg.art === 'service' && fahrbahnbreite(weg) >= 3.8) {
    return { ...belag, asphalt, alteZufahrt: true };
  }
  return { ...belag, asphalt };
}

/**
 * Ein Hausgarten: eine eingezäunte Parzelle mit Beeten an der Rückseite des Hauses.
 *
 * Warum überhaupt: Ein Dorf ohne Gärten ist eine Ansammlung von Häusern. Der
 * Garten ist das, was einen Grundriss zu einem bewohnten Grundstück macht — und
 * er kostet weniger als ein einziger Baum, weil er aus Kästen besteht.
 */
export interface Garten {
  /** Vier Ecken der Parzelle in Weltkoordinaten, im Umlaufsinn. */
  ecken: [number, number][];
  /** Richtung der Beetreihen — dieselbe Achse wie der First des Hauses. */
  achse: number;
  /** Das Vorfeld der Einsturzspur hat seinen eigenen, aufgelassenen Garten. */
  verwildert?: true;
  /** Weltposition des Hauses bestimmt die fehlenden Latten und Zaunfelder. */
  zerfallssaat?: number;
}

/** Alles, was auf dem Gelände aufliegt, nach Kachel sortiert. */
export interface Bandsatz {
  /** Halbbreite und freie Enden der unbefestigten Regionalwege. */
  pfadsaum?: true;
  wege: Map<string, Bandstueck[]>;
  /** Lose Wege, deren Korridor über die eigene Kachel hinausragt. */
  erdpfadeUeberhang?: Map<string, Bandstueck[]>;
  baeche: Map<string, Bandstueck[]>;
  faelle: Map<string, Bandstueck[]>;
  teiche: Map<string, { spiegel: number; tiefe: number; humus: number; ecken: number[] }[]>;
  /** Indizes in `welt.gebaeude` je Kachel — Häuser fallen mit der Entfernung weg. */
  gebaeude: Map<string, number[]>;
  gaerten: Map<string, Garten[]>;
}

const schluessel = (ix: number, iz: number) => `${ix}:${iz}`;

/** In welcher Kachel liegt dieser Punkt? */
function kachelAn(feld: HoehenFeld, x: number, z: number): [number, number] {
  const nx = Math.ceil(feld.breiteMeter / KACHEL);
  const nz = Math.ceil(feld.tiefeMeter / KACHEL);
  return [
    Math.max(0, Math.min(nx - 1, Math.floor((x + feld.breiteMeter / 2) / KACHEL))),
    Math.max(0, Math.min(nz - 1, Math.floor((z + feld.tiefeMeter / 2) / KACHEL))),
  ];
}

function einsortieren<T>(karte: Map<string, T[]>, ix: number, iz: number, wert: T): void {
  const k = schluessel(ix, iz);
  const liste = karte.get(k);
  if (liste) liste.push(wert); else karte.set(k, [wert]);
}

function querEcken(st: Bandstueck): readonly [number, number, number, number] {
  return [st.anfangsQuer?.[0] ?? st.nx, st.anfangsQuer?.[1] ?? st.nz,
    st.endQuer?.[0] ?? st.nx, st.endQuer?.[1] ?? st.nz];
}

/** Rechnet mit den fertig verbundenen Wegknicken. Die Gehrung kann überstehen. */
function erdpfadeAnKachelraendern(feld: HoehenFeld, wege: Bandsatz['wege']): Map<string, Bandstueck[]> {
  const ueberhaenge = new Map<string, Bandstueck[]>();
  for (const [k, stuecke] of wege) for (const st of stuecke) {
    if (!istErdpfad(st.weltbelag ?? st.belag) || st.querschnitt) continue;
    const [anx, anz, bnx, bnz] = querEcken(st);
    const [x0, z0] = kachelAn(feld, Math.min(st.ax - Math.abs(anx), st.bx - Math.abs(bnx)),
      Math.min(st.az - Math.abs(anz), st.bz - Math.abs(bnz)));
    const [x1, z1] = kachelAn(feld, Math.max(st.ax + Math.abs(anx), st.bx + Math.abs(bnx)),
      Math.max(st.az + Math.abs(anz), st.bz + Math.abs(bnz)));
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      if (schluessel(ix, iz) !== k) einsortieren(ueberhaenge, ix, iz, st);
    }
  }
  return ueberhaenge;
}

/**
 * Linien und Wege einmal in Teilstücke zerlegen und den Kacheln zuordnen.
 *
 * Die Zerlegung auf `WEG_TEILUNG` ist dieselbe wie früher und aus demselben Grund:
 * OSM-Stützpunkte liegen oft dutzende Meter auseinander, und ein Band, das nur an
 * den Enden aufs Gelände gelegt wird, schneidet dazwischen durch Kuppen.
 *
 * Zugeordnet wird nach der Mitte des Teilstücks. Bei losen Wegen zeichnet jede
 * Nachbarkachel ihren Überhang auf der jeweils sichtbaren Geländestufe.
 */
export function zerlegeBaender(
  welt: Weltdaten, feld: HoehenFeld, strassen?: ReadonlyMap<number, Strassenkulisse['wege'][number]>,
  bewohnteOrte?: readonly (readonly [number, number])[], moor = false, talwege = false,
  hausmodelle?: ReadonlyMap<number, unknown>,
): Bandsatz {
  const [sued, west, nord, ost] = welt.bbox;
  const zuWelt = (lat: number, lon: number): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
  ];
  const satz: Bandsatz = {
    wege: new Map(), baeche: new Map(), faelle: new Map(), teiche: new Map(),
    gebaeude: new Map(), gaerten: new Map(),
  };

  // Auch eine Einmündung in der Mitte eines zweiten OSM-Wegs ist kein freies Ende.
  const anschluesse = new Set<string>();
  if (moor || talwege) {
    satz.pfadsaum = true;
    const gesehen = new Set<string>();
    for (const weg of welt.wege) for (const [i, punkt] of weg.punkte.entries()) {
      const key = punkt.join(',');
      if (gesehen.has(key) || (i > 0 && i < weg.punkte.length - 1)) anschluesse.add(key);
      gesehen.add(key);
    }
  }

  // Die Profilierung darf die Auswahl der Wasserfall-Ketten nicht verändern.
  const fallfeld = feld.bachbett?.grundfeld ?? feld;
  const zerlegen = (
    punkte: readonly [number, number][], breite: number,
    ziel: Map<string, Bandstueck[]>, fallZiel: Map<string, Bandstueck[]> | null,
    belag?: Wegbelag, versatz = 0, profil?: WohnwegQuerschnitt, weltbelag?: Wegbelag, wasserart?: string, osmWeg?: number,
  ) => {
    const halbe = breite / (2 * MASSSTAB.stauchung);
    const halbeFall = Math.max(0.8, halbe);
    const grenzen = profil && querschnittGrenzen(profil);
    const querKanten = profil && querschnittKanten(profil, breite);
    const pfadprofil = weltbelag?.pfadprofil;
    let laengs = 0;
    let voriges: Bandstueck | undefined;
    let vorFrei = 0;
    for (let k = 0; k < punkte.length - 1; k++) {
      const [ax, az] = zuWelt(...punkte[k]);
      const [bx, bz] = zuWelt(...punkte[k + 1]);
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (!len) continue;
      const querX = -dz / len * versatz, querZ = dx / len * versatz;
      const teile = Math.max(1, Math.ceil(len / WEG_TEILUNG));
      const schnitte = grenzen && Array.from({ length: teile + 1 }, (_, i) => i / teile);
      if (schnitte && grenzen) {
        for (const s of grenzen) {
          const t = (s - laengs) / len;
          if (t > 0 && t < 1 && !schnitte.some(a => Math.abs(a - t) < 1e-8)) schnitte.push(t);
        }
        schnitte.sort((a, b) => a - b);
      }
      const stuecke = schnitte ? schnitte.length - 1 : teile;
      for (let i = 0; i < stuecke; i++) {
        const t1 = schnitte?.[i] ?? i / teile, t2 = schnitte?.[i + 1] ?? (i + 1) / teile;
        const x1 = ax + dx * t1 + querX, z1 = az + dz * t1 + querZ;
        const x2 = ax + dx * t2 + querX, z2 = az + dz * t2 + querZ;
        // Der Wasserfall wird auf der feinen Fläche entschieden — der einen, die
        // sich mit der Kameraentfernung nicht ändert.
        const gefaelle = fallZiel ? (hoeheAufFlaeche(fallfeld, x1, z1) - hoeheAufFlaeche(fallfeld, x2, z2))
          / Math.max(1, len / teile) : 0;
        const fall = fallZiel !== null && gefaelle >= WASSERFALL_AB
          && !feld.wehrbett?.profil((x1+x2)/2,(z1+z2)/2) && !feld.bachbett?.folge?.(x1,z1,x2,z2);
        const b = halbe === 0 ? halbeFall : (fall ? halbeFall : halbe);
        const stueck: Bandstueck = {
          ax: x1, az: z1, bx: x2, bz: z2,
          nx: (-dz / len) * b, nz: (dx / len) * b,
          v1: laengs + len * t1, v2: laengs + len * t2, fall, belag, weltbelag, osmWeg,
        };
        if (wasserart) {
          const graben = wasserart === 'ditch' || wasserart === 'drain';
          if (graben) stueck.graben = true;
          const tempo = PHYSIK_AKTIV
            ? fliessTempo((spiegelAufFlaeche(feld,x1,z1)-spiegelAufFlaeche(feld,x2,z2))/(len/teile),
                2*b, gewaesserTiefe(wasserart), len/teile)
            : (graben ? .16 : .44) + Math.min(.95, Math.max(0, gefaelle)*5.5);
          const humus = feld.biom(x1 + 3*stueck.nx,z1 + 3*stueck.nz) === 'moor'
            || feld.biom(x1 - 3*stueck.nx,z1 - 3*stueck.nz) === 'moor';
          stueck.wasserlauf = [dx/len*tempo, dz/len*tempo, gewaesserTiefe(wasserart), moor && graben ? 2 : humus ? 1 : 0];
        }
        const station = (stueck.v1 + stueck.v2) / 2;
        if (grenzen && querKanten && profil && station >= grenzen[0] && station <= grenzen[1]) {
          stueck.querschnitt = true;
          // Der Gartenabgleich behält einen konservativen Korridor.
          const ausladung = Math.max(...[querKanten(stueck.v1), querKanten(stueck.v2)].flat().map(Math.abs))
            + Math.max(0, ...[...profil.gehwege, ...profil.zufahrten]
              .filter(r => r.von <= stueck.v2 && r.bis >= stueck.v1).map(r => 'breite' in r ? r.breite : r.tiefe));
          stueck.nx = -dz/len * ausladung;
          stueck.nz = dx/len * ausladung;
        }
        // Die innere Kurvenkante überlappt, wenn beide Stücke ihren eigenen
        // Rechteckabschluss behalten. Beide bekommen denselben Rand in Weltmetern.
        const frei = (stueck.v2 - stueck.v1) * (stuecke === 1 ? .49 : .98);
        if (i === 0 && voriges && belag && !voriges.querschnitt && !stueck.querschnitt) {
          verbindeWegknick(voriges, stueck, ax, az, halbe, versatz, Math.min(vorFrei, frei));
        }
        voriges = stueck;
        vorFrei = frei;
        const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
        /**
         * **Was ausserhalb der Region liegt, wird nicht gebaut** (D162).
         *
         * `kachelAn` **klemmt** den Index auf `[0, n-1]`, statt zu verwerfen —
         * ein Stück 500 m östlich der Region landete damit in der Randkachel.
         * 224 von 1.696 OSM-Stützpunkten (13,2 %) liegen ausserhalb der bbox,
         * und das Ergebnis war entsprechend: **1.373 von 7.743 Bachstücken
         * (17,7 %)** und **4.211 von 46.713 Wegstücken** ragten hinaus, Wege bis
         * **962 m**. Drei Schäden auf einmal — die Hüllkugel der Randkacheln
         * wuchs mit (sie wurden gezeichnet, sobald die Region im Bild war), die
         * Geometrie stand auf **extrapoliertem** Gelände (`lod.ts` klemmt `i,j`
         * ebenfalls, ausserhalb ist alles eine Extrusion der Randspalte, quer
         * bis 220 % Neigung), und das Geometrie-Tor mass dort gegen diese
         * Fiktion: 479 der gemeldeten „schwebenden" Wasservertices, darunter
         * das Maximum von 4,89 m.
         *
         * Geprüft wird die **Mitte**, wie bei der Kachelzuordnung zwei Zeilen
         * weiter: Ein Stück ragt damit höchstens eine halbe Teilung plus die
         * halbe Bandbreite über die Kante, also wenige Meter — und die Kante
         * ist ohnehin die Wand, an der die Figur stehenbleibt.
         */
        if (Math.abs(mx) > feld.breiteMeter / 2 || Math.abs(mz) > feld.tiefeMeter / 2) continue;
        const [ix, iz] = kachelAn(feld, mx, mz);
        einsortieren(fall ? fallZiel! : ziel, ix, iz, stueck);
      }
      laengs += len;
    }
    if (pfadprofil && pfadprofil[2] === 0) pfadprofil[2] = laengs;
  };

  for (const linie of welt.linien) zerlegen(linie.punkte, linie.breite, satz.baeche, satz.faelle,
    undefined, 0, undefined, undefined, linie.art);
  for (const weg of welt.wege) {
    const basis = belagFuer(weg.art);
    const zustand = weg.quelle && strassen?.get(weg.quelle.osmId);
    const profil = STRASSENPROFIL_AN ? zustand?.profil : undefined;
    const weltbelag = wegoberflaeche(weg, zustand);
    // Ein unbekannter Zusatz wie asphalt:lanes darf einen Track nicht zum Erdweg machen.
    const quelle = weg.quelle?.oberflaeche;
    const loseQuelle = !quelle || KIESBELAEGE.has(quelle) || ERDBELAEGE.has(quelle);
    const talpfad = talwege && loseQuelle && !zustand?.querschnitt;
    if ((talpfad || (moor && weltbelag.franse >= .8)) && weg.punkte.length >= 2 && istErdpfad(weltbelag)) {
      if (talpfad && weg.art !== 'path' && weg.art !== 'footway' && weg.art !== 'cycleway') {
        weltbelag.rinne = Math.max(.45, weltbelag.rinne);
      }
      weltbelag.pfadprofil = [(profil?.breite ?? fahrbahnbreite(weg)) / (2 * MASSSTAB.stauchung),
        anschluesse.has(weg.punkte[0].join(',')) ? -1 : 0,
        anschluesse.has(weg.punkte[weg.punkte.length-1].join(',')) ? -1 : 0];
    }
    const belag = zustand ? weltbelag : basis;
    zerlegen(weg.punkte, profil?.breite ?? fahrbahnbreite(weg), satz.wege, null, belag, profil?.versatz,
      WOHNWEGQUERSCHNITT_AN ? zustand?.querschnitt : undefined,
      weltbelag, undefined, weg.quelle?.osmId);
  }
  if (feld.hausweg) schliesseVorplatz(satz.wege, feld.hausweg);
  satz.erdpfadeUeberhang = erdpfadeAnKachelraendern(feld, satz.wege);

  // Nach den Wegen, weil die Gartenprüfung sie braucht: Ein Beet auf der
  // Dorfstraße ist schlimmer als kein Beet.
  gebaeudeUndGaerten(welt, feld, zuWelt, satz, bewohnteOrte, hausmodelle);

  for (const teich of feld.teiche) verteileStillwasser(feld, satz, teich);
  return satz;
}

/** Kartierte Stillgewässer überspannen im Fahlmoos bis zu sieben Kacheln.
 * Ein gemeinsamer, LOD-unabhängiger Spiegel, echte Innenpunkte für die Tiefe
 * und getrennte Kachelteile verhindern unsichtbares Wasser und Pegelsprünge. */
function verteileStillwasser(feld: HoehenFeld, satz: Bandsatz, teich: HoehenFeld['teiche'][number]): void {
  const ring = teich.punkte;
  if (ring.length < 3) return;
  const spiegel = teich.spiegel ?? Math.min(...ring.map(([x,z]) => spiegelAufFlaeche(feld,x,z)));
  if (!Number.isFinite(spiegel)) return;
  const moorrand = ring.filter(([x,z]) => feld.biom(x+6,z) === 'moor' || feld.biom(x-6,z) === 'moor'
    || feld.biom(x,z+6) === 'moor' || feld.biom(x,z-6) === 'moor').length;
  const humus = Math.min(1, moorrand * 2 / ring.length);
  const x0 = -feld.breiteMeter/2, z0 = -feld.tiefeMeter/2;
  const raster = { ursprung: [x0,z0] as [number,number], schritt: KACHEL/4 };
  const teile = new Map<string, number[]>();
  const abstaende = new Map<string, number>();
  const ufer = (x: number,z: number) => {
    const id = Math.round(x*1000)+':'+Math.round(z*1000);
    let u = abstaende.get(id);
    if (u === undefined) {
      u = 1 - Math.min(1,randAbstand(x,z,ring)/TEICH_UFER);
      abstaende.set(id,u);
    }
    return u;
  };
  const umriss = ring.map(([x,z]) => new THREE.Vector2(x,z));
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(umriss,[])) {
    teileAmBodenraster([c,b,a].map(i=>[umriss[i].x,umriss[i].y]), raster, poly => {
      if (poly.length < 3) return;
      const x = poly.reduce((v,p)=>v+p[0],0)/poly.length, z = poly.reduce((v,p)=>v+p[1],0)/poly.length;
      if (Math.abs(x)>-x0 || Math.abs(z)>-z0) return;
      const [ix,iz] = kachelAn(feld,x,z), id = schluessel(ix,iz);
      let ecken = teile.get(id);
      if (!ecken) {
        ecken = []; teile.set(id,ecken);
        einsortieren(satz.teiche,ix,iz,{spiegel,tiefe:teich.tiefe,humus,ecken});
      }
      const punkte = poly.map(([px,pz])=>[px,pz,ufer(px,pz)]);
      const mitte = ufer(x,z);
      const rand: number[][] = [];
      let randWechselt = false;
      for (let i=0; i<punkte.length; i++) {
        const a = punkte[i], b = punkte[(i+1)%punkte.length];
        const mx = (a[0]+b[0])/2, mz = (a[1]+b[1])/2, m = ufer(mx,mz);
        rand.push(a);
        // Die gemeinsame Diagonale zwischen zwei Uferpunkten ist innen nass.
        // Im tiefen Wasser genügt die Originalfläche mit wenigen Dreiecken.
        if (Math.abs(m - (a[2]+b[2])/2) > .035) rand.push([mx,mz,m]);
        if (Math.abs(mitte-a[2]) > .035 || Math.abs(mitte-m) > .035) randWechselt = true;
      }
      const ursprung = randWechselt ? [x,z,mitte] : rand[0];
      const von = randWechselt ? 0 : 1, bis = randWechselt ? rand.length : rand.length-1;
      for (let i=von;i<bis;i++) {
        const a = rand[i], b = rand[(i+1)%rand.length];
        if (Math.abs((a[0]-ursprung[0])*(b[1]-ursprung[1])-(a[1]-ursprung[1])*(b[0]-ursprung[0])) > 1e-8)
          ecken.push(...ursprung,...a,...b);
      }
    });
  }
}

/**
 * Welche OSM-Gebäudearten bewohnt sind.
 *
 * `yes` ist mit 1.685 von 2.033 der Normalfall und muss dabei sein, sonst hätte
 * das Œntal fünf Gärten. Garagen, Kirchen, Ställe und Hallen bekommen keinen —
 * ein Gemüsebeet an einer Werkshalle wäre schlechter als gar keins.
 */
const WOHNT: ReadonlySet<string> = new Set([
  'yes', 'house', 'detached', 'semidetached_house', 'apartments', 'farm', 'hut',
  'residential', 'bungalow', 'terrace',
]);

/**
 * Tiefen, die für die Parzelle nacheinander versucht werden.
 *
 * Mit nur 7 m bekam der Dorfkern fünf Gärten auf 63 Häuser: Dort steht das
 * nächste Haus keine sieben Meter weiter, und die Parzelle fiel jedes Mal an der
 * Nachbarbebauung durch — also genau dort, wo Gärten am dichtesten sind. Ein
 * Reihenhausgarten ist eben schmal; die Staffelung bildet das ab, statt die
 * Prüfung zu lockern.
 */
const GARTEN_TIEFEN = [7, 5, 3.5, 2.4];
/** Breiter als das wird kein Garten, auch nicht hinter einem langen Hof. */
const GARTEN_BREITE_MAX = 13;
/** Über diesen Höhenunterschied auf der Parzelle steht kein Beet mehr. */
const GARTEN_STEIGUNG = 2.0;
const GARTEN_PFLEGE_RADIUS = 25;

/**
 * Gebäude den Kacheln zuordnen und dahinter Gärten setzen.
 *
 * Die Parzelle liegt auf der vom Balkon abgewandten Seite. Ein Raster
 * beschränkt die Überlappungsprüfung auf benachbarte Grundrisse. Für die
 * Weltfassung prüft die Platzierung Wege, Gefälle und Wasser vor der Pflege.
 */
function gebaeudeUndGaerten(
  welt: Weltdaten, feld: HoehenFeld,
  zuWelt: (lat: number, lon: number) => [number, number], satz: Bandsatz,
  bewohnteOrte?: readonly (readonly [number, number])[], hausmodelle?: ReadonlyMap<number, unknown>,
): void {
  const huellen = welt.gebaeude.map(g => {
    const p = g.punkte.map(([lat, lon]) => zuWelt(lat, lon));
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    return { p, minX: Math.min(...xs), maxX: Math.max(...xs),
             minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  });

  // Raster über die Grundrisse: 32 m Zellen, damit die Überlappungsprüfung nicht
  // quadratisch wird.
  const RASTER = 32;
  const eimer = new Map<string, number[]>();
  huellen.forEach((h, i) => {
    for (let cx = Math.floor(h.minX / RASTER); cx <= Math.floor(h.maxX / RASTER); cx++)
      for (let cz = Math.floor(h.minZ / RASTER); cz <= Math.floor(h.maxZ / RASTER); cz++) {
        const k = `${cx}:${cz}`;
        const l = eimer.get(k); if (l) l.push(i); else eimer.set(k, [i]);
      }
  });
  const stoerer = (minX: number, maxX: number, minZ: number, maxZ: number, selbst: number) => {
    for (let cx = Math.floor(minX / RASTER); cx <= Math.floor(maxX / RASTER); cx++)
      for (let cz = Math.floor(minZ / RASTER); cz <= Math.floor(maxZ / RASTER); cz++)
        for (const i of eimer.get(`${cx}:${cz}`) ?? []) {
          if (i === selbst) continue;
          const h = huellen[i];
          if (h.minX < maxX && h.maxX > minX && h.minZ < maxZ && h.maxZ > minZ) return true;
        }
    return false;
  };

  /**
   * Liegt die Parzelle auf einem Weg?
   *
   * Geprüft wird gegen die schon zerlegten Wegstücke der umliegenden Kacheln, mit
   * der halben Bandbreite als Aufschlag. Grob genug, um konservativ zu sein: Im
   * Zweifel fällt ein Garten weg, statt auf der Straße zu liegen.
   */
  const aufBand = (karte: Map<string, Bandstueck[]>, minX: number, maxX: number, minZ: number, maxZ: number) => {
    const [kx0, kz0] = kachelAn(feld, minX, minZ);
    const [kx1, kz1] = kachelAn(feld, maxX, maxZ);
    for (let cx = kx0 - 1; cx <= kx1 + 1; cx++)
      for (let cz = kz0 - 1; cz <= kz1 + 1; cz++)
        for (const st of karte.get(schluessel(cx, cz)) ?? []) {
          const halbe = Math.hypot(st.nx, st.nz) + 0.6;
          if (Math.min(st.ax, st.bx) - halbe < maxX && Math.max(st.ax, st.bx) + halbe > minX
           && Math.min(st.az, st.bz) - halbe < maxZ && Math.max(st.az, st.bz) + halbe > minZ)
            return true;
        }
    return false;
  };

  welt.gebaeude.forEach((g, i) => {
    // Der Umriss bleibt für Nachbargärten gesperrt. Eigenes Zubehör kommt aus dem Modell.
    if (hausmodelle?.has(i)) return;
    const h = huellen[i];
    const mx = (h.minX + h.maxX) / 2, mz = (h.minZ + h.maxZ) / 2;
    const [kx, kz] = kachelAn(feld, mx, mz);
    einsortieren(satz.gebaeude, kx, kz, i);

    if (!WOHNT.has(g.art) || g.ebenen > 2 || h.p.length < 4) return;
    const hu = orientierteHuelle(h.p);
    const flaeche = (hu.maxU - hu.minU) * (hu.maxV - hu.minV);
    if (flaeche < 45) return;

    const mitte = (hu.minU + hu.maxU) / 2;
    const halb = Math.min(GARTEN_BREITE_MAX, hu.maxU - hu.minU) / 2;
    for (const tiefe of GARTEN_TIEFEN) {
      const v0 = hu.minV - 1.0, v1 = v0 - tiefe;
      const ecken: [number, number][] = [
        hu.welt(mitte - halb, v0), hu.welt(mitte + halb, v0),
        hu.welt(mitte + halb, v1), hu.welt(mitte - halb, v1),
      ];
      const xs = ecken.map(e => e[0]), zs = ecken.map(e => e[1]);
      const bx0 = Math.min(...xs), bx1 = Math.max(...xs);
      const bz0 = Math.min(...zs), bz1 = Math.max(...zs);
      if (stoerer(bx0, bx1, bz0, bz1, i)) continue;
      if (aufBand(satz.wege, bx0, bx1, bz0, bz1)) continue;

      let hoch = -Infinity, tief = Infinity;
      for (const [x, z] of [...ecken, [(xs[0] + xs[2]) / 2, (zs[0] + zs[2]) / 2] as [number, number]]) {
        const y = hoeheAufFlaeche(feld, x, z);
        hoch = Math.max(hoch, y); tief = Math.min(tief, y);
      }
      if (hoch - tief > GARTEN_STEIGUNG) continue;

      {
        // Auch außerhalb bewohnter Orte dürfen keine Beetstreifen im Bach entstehen.
        // Bäche und Fallsäume können schmaler als ein Meter sein. Das Band
        // prüft auch den Zwischenraum des Probenrasters für stehende Gewässer.
        if (aufBand(satz.baeche, bx0, bx1, bz0, bz1) || aufBand(satz.faelle, bx0, bx1, bz0, bz1)) continue;
        const uStufen = Math.ceil(halb * 2), vStufen = Math.ceil(tiefe);
        let nass = false;
        for (let v = 0; v <= vStufen && !nass; v++) for (let u = 0; u <= uStufen; u++) {
          if (feld.wasserTiefe(...hu.welt(mitte - halb + 2 * halb * u / uStufen, v0 - tiefe * v / vStufen)) > 0) {
            nass = true;
            break;
          }
        }
        if (nass) continue;

      }

      const garten: Garten = { ecken, achse: hu.achse };
      if (istHofZielhaus(i, h.p)) {
        garten.verwildert = true;
      } else if (bewohnteOrte) {
        const gepflegt = g.hausnutzung ? g.hausnutzung.zustand === 'instandgesetzt'
          : g.fassade?.stufe !== undefined ? g.fassade.stufe === 0
          : bewohnteOrte.some(([x, z]) => (x - mx)**2 + (z - mz)**2 <= GARTEN_PFLEGE_RADIUS**2);
        if (!gepflegt) {
          garten.verwildert = true;
          garten.zerfallssaat = (Math.imul(Math.floor(mx * 32), 73856093) ^ Math.imul(Math.floor(mz * 32), 19349663)) >>> 0;
        }
      }
      einsortieren(satz.gaerten, kx, kz, garten);
      return;
    }
  });
}

/** Wie tief die Naht zur nächstgröberen Kachel fallen kann. */
function naht(feld: HoehenFeld, x: number, z: number, y: number, lod: number,
              hoehe: (f: HoehenFeld, x: number, z: number, s: number) => number): number {
  if (lod >= LOD_STUFEN.length - 1) return 0;
  const luft = y - hoehe(feld, x, z, LOD_STUFEN[lod + 1].schritt);
  return luft < NAHT_AB ? 0 : Math.min(luft, NAHT_MAX);
}

/** Schnitt der parallelen Randgeraden; sehr enge Kehren auf die vorhandene Stücklänge begrenzen. */
function verbindeWegknick(vor: Bandstueck, nach: Bandstueck, x: number, z: number,
  halbe: number, versatz: number, frei: number): void {
  if (!(halbe > 0)) return;
  const nx = (vor.nx + nach.nx) / halbe, nz = (vor.nz + nach.nz) / halbe;
  const norm = Math.hypot(nx, nz);
  if (norm < 1e-6) return; // Eine genau umkehrende Mittelachse hat keine gemeinsame Außenseite.
  const cosHalb = Math.min(1, norm * .5), sinHalb = Math.sqrt(1 - cosHalb * cosHalb);
  // Kurze OSM-Abschnitte können an beiden Enden abknicken. Bis zur Mitte
  // reicht höchstens die halbe Länge. Bei längeren Abschnitten mit mehreren
  // Teilstücken genügt es, die jeweils nächste Unterteilung freizuhalten.
  const faktor = Math.min(1 / cosHalb, 2, frei / (Math.max(sinHalb, 1e-6) * (halbe + Math.abs(versatz))));
  const kx = nx / norm * faktor, kz = nz / norm * faktor;
  const quer = [kx * halbe, kz * halbe] as const;
  vor.endQuer = nach.anfangsQuer = quer;
  vor.bx = nach.ax = x + kx * versatz;
  vor.bz = nach.az = z + kz * versatz;
}

/** D1721. Ein Knick am Wechsel der OSM-Nummer braucht dieselbe Gehrung
 * wie innerhalb eines Wegs. Nur Zweierknoten mit passender Breite verbinden. */
function schliesseVorplatz(wege: Bandsatz['wege'], amHaus: (x: number,z: number)=>boolean) {
  const knoten = new Map<string, Bandstueck[]>();
  for (const stuecke of wege.values()) for (const st of stuecke) {
    const a = amHaus(st.ax,st.az), b = amHaus(st.bx,st.bz);
    if (!a && !b) continue;
    if (!st.querschnitt && st.weltbelag?.asphalt && !st.weltbelag.bodensaum) st.vorplatz = [a,b];
    for (const [x,z] of [[st.ax,st.az],[st.bx,st.bz]]) {
      const key = x.toFixed(5)+','+z.toFixed(5);
      const gruppe = knoten.get(key);
      if (gruppe) gruppe.push(st); else knoten.set(key,[st]);
    }
  }
  for (const gruppe of knoten.values()) {
    if (gruppe.length !== 2) continue;
    const [a,b] = gruppe;
    if (!a.vorplatz || !b.vorplatz || a.osmWeg === b.osmWeg) continue;
    const [vor,nach] = Math.hypot(a.bx-b.ax,a.bz-b.az)<.0001 ? [a,b] : [b,a];
    const halb = Math.hypot(vor.nx,vor.nz);
    if (Math.hypot(vor.bx-nach.ax,vor.bz-nach.az)>.0001 || Math.abs(halb-Math.hypot(nach.nx,nach.nz))>.0001) continue;
    verbindeWegknick(vor,nach,vor.bx,vor.bz,halb,0,.49*Math.min(vor.v2-vor.v1,nach.v2-nach.v1));
  }
}

/** Schließt die letzten 28 Prozent jeder Fahrbahnhälfte auf dem jeweiligen
 * Geländedreieck an. Die volle Deckung in der Mitte behält die bisherige Ebene. */
function schliesseWegsaum(feld: HoehenFeld, schritt: number, positionen: number[], uvs: number[], st?: Bandstueck): number {
  const ecken: number[][] = [];
  const pos = positionen.splice(-18), uv = uvs.splice(-12);
  for (let i = 0; i < 6; i++) ecken.push([pos[3*i], pos[3*i+2], pos[3*i+1], uv[2*i], uv[2*i+1]]);
  // Am Haus trifft die geglättete Böschung direkt auf die Platten.
  const fein = st?.vorplatz && feld.feldwegrelief && schritt===LOD_STUFEN[0].schritt;
  const raster = { ursprung: [-feld.breiteMeter/2, -feld.tiefeMeter/2] as [number,number],
    schritt: fein ? schritt/FELDWEG_TEILE : schritt };
  // Am äußeren Anschluss bleibt die Kante des Bestands ungeteilt.
  // Sonst erzeugen zusätzliche Float32-Punkte einen Spalt im Trittlot.
  const aussen = st?.vorplatz && !st.vorplatz.every(Boolean)
    ? (st.vorplatz[0] ? st.v2 : st.v1) : undefined;
  // Setzung 1 cm. Bei kürzeren Abschnitten höchstens die halbe Länge.
  const anschluss = st ? Math.min(.01,(st.v2-st.v1)/2) : 0;
  const naht: number[][] = [];
  let anzahl = 0;
  const schreibe = (polygon: number[][], seite: number) => {
    for (let i = 1; i + 1 < polygon.length; i++) {
      const [a,b,c] = [polygon[0], polygon[i], polygon[i+1]];
      if ((b[1]-a[1])*(c[0]-a[0]) - (b[0]-a[0])*(c[1]-a[1]) <= 1e-8) continue;
      for (const [x,z,y,u,v] of [a,b,c]) {
        const rand = THREE.MathUtils.clamp((u*seite-.72)/.28, 0, 1);
        let h = y;
        if (st?.vorplatz) {
          const [an,aus] = st.vorplatz;
          const t = (v-st.v1)/(st.v2-st.v1);
          const gewicht = (an ? 1-t : 0)+(aus ? t : 0);
          const auftrag = THREE.MathUtils.lerp(WEG_UEBER_GRUND,.009,rand);
          h = THREE.MathUtils.lerp(y,hoeheAufFlaeche(feld,x,z,schritt)+auftrag,gewicht);
        } else if (rand) h = THREE.MathUtils.lerp(y, hoeheAufFlaeche(feld,x,z,schritt) + .009, rand);
        if (aussen !== undefined && Math.abs(Math.abs(v-aussen)-anschluss)<1e-6) naht.push([x,z,h,u,v]);
        positionen.push(x,h,z);
        uvs.push(u,v);
      }
      anzahl += 3;
    }
  };
  for (const i of [0,3]) {
    const dreieck = aussen === undefined ? ecken.slice(i,i+3)
      : schneideEcke(ecken.slice(i,i+3),e=>Math.abs(e[4]-aussen)-anschluss);
    const mitte = schneideEcke(schneideEcke(dreieck, e => e[3]+.72), e => .72-e[3]);
    if (st) teileAmBodenraster(mitte,raster,stueck=>schreibe(stueck,0));
    else schreibe(mitte,0);
    for (const seite of [-1,1]) {
      const rand = schneideEcke(dreieck, e => seite*e[3]-.72);
      if (rand.length >= 3) teileAmBodenraster(rand, raster, stueck => schreibe(stueck, seite));
    }
  }
  if (aussen !== undefined && naht.length) {
    const links = ecken.find(e=>e[4]===aussen && e[3]===-1)!;
    const rechts = ecken.find(e=>e[4]===aussen && e[3]===1)!;
    naht.sort((a,b)=>b[3]-a[3]);
    // Ein Fächer über den letzten Zentimeter bis zum ungeteilten Rand.
    const reihe = [rechts,...naht];
    for (let i=1;i<reihe.length;i++) {
      if (i>1 && reihe[i-1][3]-reihe[i][3]<1e-7) continue;
      const dreieck = [links,reihe[i-1],reihe[i]];
      if (aussen===st!.v2) dreieck.reverse();
      for (const [x,z,y,u,v] of dreieck) { positionen.push(x,y,z); uvs.push(u,v); }
      anzahl += 3;
    }
  }
  return anzahl;
}

interface ErdpfadRaster {
  ursprung: [number, number];
  schritt: number;
  links: number;
  oben: number;
  hoeheAn: (x: number, z: number) => number;
  ohneRadspur?: (x: number, z: number) => number;
  normaleAn?: (x:number,z:number) => [number,number,number];
}

function baueErdpfadRaster(feld: HoehenFeld, kachel: Kachel, schritt: number): ErdpfadRaster {
  const ursprung: [number, number] = [-feld.breiteMeter / 2, -feld.tiefeMeter / 2];
  const links = ursprung[0] + kachel.ix * KACHEL, oben = ursprung[1] + kachel.iz * KACHEL;
  // An der Grenzlinie kann die Dreieckssuche einen Stützpunkt außerhalb
  // erreichen. Beide Nachbarreihen sind im Höhenpuffer berücksichtigt.
  const reihe = KACHEL / schritt + 3;
  const stuetzhoehen = new Float64Array(reihe * reihe).fill(NaN);
  const mitPuffer = { ...feld, hoehe(x: number, z: number) {
    const iz = Math.round((z - oben) / schritt) + 1, ix = Math.round((x - links) / schritt) + 1;
    const i = iz * reihe + ix;
    const h = stuetzhoehen[i];
    return Number.isNaN(h) ? (stuetzhoehen[i] = feld.hoehe(x, z)) : h;
  } };
  const ohneSpur = feld.feldwegrelief && { ...mitPuffer, feldwegrelief:undefined };
  return { ursprung, schritt, links, oben, hoeheAn: (x, z) => hoeheAufFlaeche(mitPuffer, x, z, schritt),
    ohneRadspur: ohneSpur && ((x,z)=>hoeheAufFlaeche(ohneSpur,x,z,schritt)) };
}

/** Das gleiche Halbmeter-Dreieck wie die Rinne darunter. Die Eckhöhen werden
 * beim ersten Besuch aus dem groben Boden und dem metrischen Abtrag ermittelt. */
function feldwegraster(raster: ErdpfadRaster, feld: HoehenFeld): ErdpfadRaster {
  const meter = raster.schritt/FELDWEG_TEILE, reihe = KACHEL/meter + 5;
  const ecken = new Float64Array(reihe**2).fill(NaN);
  const puffer = { ...feld, hoehe(x: number,z: number) {
    const ix = Math.round((x-raster.links)/meter)+2, iz = Math.round((z-raster.oben)/meter)+2;
    const i=iz*reihe+ix, h=ecken[i];
    return Number.isNaN(h) ? (ecken[i]=raster.hoeheAn(x,z)) : h;
  } };
  const hoeheAn = (x:number,z:number) => hoeheAufFlaeche(puffer,x,z,meter);
  return { ...raster, schritt:meter, hoeheAn, normaleAn(x,z) {
    // Entlang des Zuschnitts entstehen sehr kleine Dreiecke. Ihre Flächennormale
    // würde dieselbe Böschung in wechselnd helle und dunkle Facetten zerlegen.
    const nx = hoeheAn(x-meter,z)-hoeheAn(x+meter,z);
    const nz = hoeheAn(x,z-meter)-hoeheAn(x,z+meter);
    const laenge = Math.hypot(nx,2*meter,nz);
    return [nx/laenge,2*meter/laenge,nz/laenge];
  } };
}

/** Dünne Schicht auf genau den Bodendreiecken dieser Kachel und Entfernungsstufe. */
function legeErdpfadAn(
  raster: ErdpfadRaster, umrisse: number[][][], positionen: number[], uvs: number[], hub?:number[], radnormalen?: number[],
): number {
  const start = positionen.length;
  for (let umriss of umrisse) {
    // Vorspringende Teile baut die Nachbarkachel mit ihrem eigenen Höhenraster.
    const { links, oben } = raster;
    if (umriss.some(([x]) => x < links)) umriss = schneideEcke(umriss, e => e[0] - links);
    if (umriss.some(([x]) => x > links + KACHEL)) umriss = schneideEcke(umriss, e => links + KACHEL - e[0]);
    if (umriss.some(([, z]) => z < oben)) umriss = schneideEcke(umriss, e => e[1] - oben);
    if (umriss.some(([, z]) => z > oben + KACHEL)) umriss = schneideEcke(umriss, e => oben + KACHEL - e[1]);
    if (umriss.length < 3) continue;
    teileAmBodenraster(umriss, raster, polygon => {
      if (polygon.length < 3) return;
      const hoehen = polygon.map(([x, z]) => raster.hoeheAn(x, z) + .015);
      const radial = hub && raster.ohneRadspur && polygon.map(([x,z],i)=>Math.round(1000*(hoehen[i]-.015-raster.ohneRadspur!(x,z))));
      const normalen = radnormalen && raster.normaleAn && polygon.map(([x,z])=>raster.normaleAn!(x,z));
      for (let i = 1; i + 1 < polygon.length; i++) {
        const [a, b, c] = [polygon[0], polygon[i], polygon[i+1]];
        if ((b[1]-a[1])*(c[0]-a[0]) - (b[0]-a[0])*(c[1]-a[1]) <= 1e-8) continue;
        for (const j of [0, i, i+1]) {
          const [x, z, u, v] = polygon[j];
          if (normalen) {
            const [nx,ny,nz] = normalen[j], k = positionen.length;
            radnormalen![k]=nx; radnormalen![k+1]=ny; radnormalen![k+2]=nz;
          }
          if (radial) hub![positionen.length/3]=radial[j];
          positionen.push(x, hoehen[j], z);
          uvs.push(u, v);
        }
      }
    });
  }
  return (positionen.length - start) / 3;
}

/** D570. Der Spiegel überspannt die Ausbrüche im Ufer. Die Richtung der
 * Oberflächenwellen folgt der gekrümmten Rinne. Flache Kieszungen bremsen
 * die Bewegung und lenken die schnelle Spur zum gegenüberliegenden Ufer. */
function bachstreifen(feld:HoehenFeld, st:Bandstueck, bach:Bachstueck,
  anfang:number,ende:number,positionen:number[],uvs:number[],lauf:number[]) {
  const alt=Math.hypot(st.nx,st.nz);
  const tempo=Math.hypot(st.wasserlauf![0],st.wasserlauf![1]);
  const {a,b,laenge}=bach;
  const mix=(v:number,w:number,t:number)=>v+(w-v)*t;
  /** Von der inneren Randreihe aus nach außen, bis der Boden den Spiegel erreicht; höchstens 1,2 m über das Band hinaus. */
  const uferkante=(t:number,nx:number,nz:number,aussen:number,seite:number,innen:number,y:number)=>{
    const x0=mix(a.x,b.x,t), z0=mix(a.z,b.z,t), weit=Math.abs(aussen-innen)+1.2;
    for(let s=.1;s<weit;s+=.1) if(hoeheAufFlaeche(feld,x0+(innen+seite*s)*nx,z0+(innen+seite*s)*nz)>=y) return innen+seite*s;
    return innen+seite*weit;
  };
  const gefaelle = (mix(anfang,a.y,a.anteil) - mix(ende,b.y,b.anteil)) / laenge;
  function reihe(t:number) {
    const f=mix(a.anteil,b.anteil,t);
    let y=mix(mix(anfang,ende,t),mix(a.y,b.y,t),f);
    const nx=mix(st.nx/alt,mix(a.nx,b.nx,t),f), nz=mix(st.nz/alt,mix(a.nz,b.nz,t),f);
    const breite=mix(a.halb,b.halb,t), halb=mix(alt,breite+.38,f);
    const mitte=bachmitte(bach,t)*f, bogen=mix(a.bogen,b.bogen,t);
    // D1082: Zwischen zwei Stützen knickt das Gefälle; die Sehne stünde dort bis zu einem halben Meter über dem Bach.
    if (UFERSCHLUSS_AN) for (const u of [-.4,0,.4]) {
      const x=mix(a.x,b.x,t)+(mitte+u*halb)*nx, z=mix(a.z,b.z,t)+(mitte+u*halb)*nz;
      if (feld.wasserTiefe(x,z)>.1) y=Math.min(y,spiegelAufFlaeche(feld,x,z)+WASSER_UEBER_GRUND);
    }
    // Ableitung der kubischen Mittellinie in Metern seitlich pro Längsmeter.
    const drift=f*(6*t*(1-t)*(b.mitte-a.mitte)/laenge +
      (1-3*t)*(1-t)*a.drift+(3*t-2)*t*b.drift);
    const dx=nz+drift*nx, dz=-nx+drift*nz;
    const v=tempo/Math.hypot(dx,dz)*mix(1,Math.min(1.34,alt/breite),f);
    return [-1,-.8,-.4,0,.4,.8,1].map(u=>{
      const q=UFERSCHLUSS_AN && Math.abs(u)===1 ? uferkante(t,nx,nz,mitte+u*halb,u,mitte+.8*u*halb,y) : mitte+u*halb;
      const x=mix(a.x,b.x,t)+q*nx,z=mix(a.z,b.z,t)+q*nz;
      const grund=hoeheAufFlaeche(feld,x,z), tiefe=Math.max(.005,y-grund);
      const kern=Math.max(0,1-(u-.25*bogen)**2);
      const fluss=PHYSIK_AKTIV
        ? fliessTempo(gefaelle, 2*breite, tiefe, laenge) / Math.hypot(dx,dz)
        : v*mix(1,(.47+.61*kern)*Math.min(1,.54+tiefe*1.6),f);
      // D1081: Über eine Stufe stürzt das Wasser; ab 2,4 m/s zeichnet das Material Schaum.
      const sturz = PHYSIK_AKTIV || !BACHPLATZ_AN ? 1 : 1+3.4*Math.min(1,Math.max(0,((a.y-b.y)/laenge-.24)/.4));
      const rand=UFERSCHLUSS_AN && Math.abs(u)===1;
      return [x,rand?Math.min(y,grund-.01):y,z,u,mix(a.s,b.s,t),rand?.005:tiefe,dx*fluss*sturz,dz*fluss*sturz];
    });
  }
  let von=reihe(0);
  // Die Uferlinie folgt dem Boden nur so genau, wie sie abgetastet wird.
  const n=Math.ceil(laenge/(UFERSCHLUSS_AN ? .6 : 1.35));
  for(let j=1;j<=n;j++){
    const bis=reihe(j/n);
    for(let i=0;i<von.length-1;i++) for(const e of [von[i],von[i+1],bis[i],von[i+1],bis[i+1],bis[i]]){
      positionen.push(e[0],e[1],e[2]);
      uvs.push(e[3],e[4]);
      lauf.push(e[6],e[7],e[5],-1);
    }
    von=bis;
  }
}

/** D568. Querprofile in Weltkoordinaten schließen auch an OSM-Knicken.
 * Die Randreihe verschwindet im Kies. In der Mitte steht die tatsächliche
 * optische Tiefe im dritten Flussattribut. Die Altbänder behalten ihre UVs. */
function wehrstreifen(feld: HoehenFeld, st: Bandstueck, anfang: number, ende: number,
  positionen: number[], uvs: number[], lauf: number[]) {
  const bett = feld.wehrbett!;
  const dx = st.bx-st.ax, dz = st.bz-st.az;
  const n = Math.ceil(Math.hypot(dx,dz)/.65);
  // D1028: Im Staubecken zeichnet dessen eigene Fläche. Das Band hört genau an ihrem Rand auf.
  const imBecken = (t: number) => !!bett.profil(st.ax+t*dx,st.az+t*dz)?.becken;
  const naht = (aussen: number, innen: number) => {
    for (let k=0;k<12;k++) { const t = (aussen+innen)/2; if (imBecken(t)) innen = t; else aussen = t; }
    return aussen;
  };
  function reihe(t: number) {
    const x = st.ax+t*dx, z = st.az+t*dz;
    const p = bett.profil(x,z), f = p?.einfluss ?? 0;
    const alt = anfang+(ende-anfang)*t;
    const y = alt+((p?.pegel ?? alt)-alt)*f;
    const mitte = (p?.mitte ?? 0)*f, halb = (p?.halb ?? 2)+.32;
    // Die Strömung schwenkt mit der Rinne ein. Das breite Kiesufer bremst
    // die Randströmung, in schmalen Passagen zieht das Wasser schneller ab.
    const versatz = Math.abs(dx)>.01 ? .6*dz/dx : 0;
    const davor = bett.profil(x-.6,z-versatz), danach = bett.profil(x+.6,z+versatz);
    const schwenk = ((danach?.mitte ?? mitte)-(davor?.mitte ?? mitte))/1.2;
    const richtung = Math.atan2(dz+dx*schwenk*f,dx);
    const zug = .45 + .32*(2.3-halb) + .36*Math.min(1,Math.max(0,anfang-ende));
    return Array.from({length:9},(_,j)=>{
      const u = j/4-1;
      const a = x+u*st.nx*(1-f), b = z+mitte+u*(st.nz*(1-f)+halb*f);
      const tiefe = Math.max(.005, y-hoeheAufFlaeche(feld,a,b));
      const tempo = PHYSIK_AKTIV
        ? fliessTempo(davor && danach ? (davor.pegel-danach.pegel)/Math.hypot(1.2,2*versatz)
            : (anfang-ende)/Math.hypot(dx,dz), 2*(p?.halb ?? halb), tiefe, Math.hypot(dx,dz))
        : zug*(.33+.67*Math.min(1,tiefe/.56))*(1-(p?.sturz ?? 0))+3.4*(p?.sturz ?? 0);
      return [a,y,b,u,st.v1+t*(st.v2-st.v1),Math.cos(richtung)*tempo,Math.sin(richtung)*tempo,tiefe,-1];
    });
  }
  let vor = reihe(0), vorIn = imBecken(0);
  for (let i=1;i<=n;i++) {
    const innen = imBecken(i/n), nach = reihe(innen && !vorIn ? naht((i-1)/n,i/n) : i/n);
    if (innen && vorIn) continue;
    if (vorIn) vor = reihe(naht(i/n,(i-1)/n));
    vorIn = innen;
    for (let j=0;j<8;j++) {
      for (const e of [vor[j],vor[j+1],nach[j],vor[j+1],nach[j+1],nach[j]]) {
        positionen.push(e[0],e[1],e[2]);
        uvs.push(e[3],e[4]);
        lauf.push(e[5],e[6],e[7],e[8]);
      }
    }
    vor = nach;
  }
}

/**
 * Ein liegendes Band für eine Kachel bauen.
 *
 * `ueber` ist der Aufschlag über dem Boden, `hoehe` die Quelle: Geländefläche für
 * Wege, Spiegelfläche für Bäche. Beide tasten auf dem Vertexraster **dieser**
 * LOD-Stufe ab — deshalb liegt das Band auf dem Dreieck und nicht daneben.
 */
function liegendesBand(
  feld: HoehenFeld, stuecke: readonly Bandstueck[], lod: number, ueber: number,
  hoehe: (f: HoehenFeld, x: number, z: number, s: number) => number,
  /** true = quer waagerecht halten (Wasser), false = dem Hang folgen (Weg). */
  quer: boolean,
  positionen: number[], uvs: number[],
  /** Nur für Wege: Farbe und Oberfläche je Vertex. */
  farben?: number[], belaege?: number[],
  erdpfadKachel?: Kachel, wasserlauf?: number[],
  aufgabe?: { werte: number[]; schichten: number[]; hof?: number[]; bruchpegel?: number[]; lies: (osmWeg: number | undefined, x: number, z: number, asphaltfarbe?: boolean) => number },
  pfadprofile?: number[], feldweghub?: number[], radnormalen?: number[],
): void {
  const s = LOD_STUFEN[Math.min(lod, LOD_STUFEN.length - 1)].schritt;
  let erdpfadRaster: ErdpfadRaster | undefined;
  let radRaster: ErdpfadRaster | undefined;
  for (const st of stuecke) {
    if (lod===0 && feld.wildbach) {
      const p=feld.wildbach.profil((st.ax+st.bx)/2,(st.az+st.bz)/2);
      if (quer && p) continue;
      // D568: Auch die Furt braucht eine offene Sohle.
      if (!quer && [0,.5,1].some(t => (feld.wildbach!.profil(st.ax+(st.bx-st.ax)*t,st.az+(st.bz-st.az)*t)?.rand ?? Infinity)<.10)) continue;
    }
    // Ausgewaschene Überfahrten. Ein mit der Böschung abgesenktes
    // Straßenviereck würde mitten im Bach als schräger Damm stehen.
    if (!quer && feld.wehrbett?.umfasst((st.ax+st.bx)/2,(st.az+st.bz)/2,6)) {
      let imBett = false;
      for (const t of [0,.5,1]) for (const q of [-1,0,1]) {
        const p = feld.wehrbett.profil(st.ax+(st.bx-st.ax)*t+q*st.nx, st.az+(st.bz-st.az)*t+q*st.nz);
        if (p && p.rand<.18) imBett = true;
      }
      if (imBett) continue;
    }
    const anfang = positionen.length;
    const [anx, anz, bnx, bnz] = querEcken(st);
    // An sehr engen Kehren kann das Viereck konkav werden. Seine Innendiagonale
    // muss auf der Decke bleiben, sonst überlappt sie sich selbst.
    const lx = st.bx - bnx - (st.ax - anx), lz = st.bz - bnz - (st.az - anz);
    const rx = st.bx + bnx - (st.ax + anx), rz = st.bz + bnz - (st.az + anz);
    const gehrung = st.anfangsQuer || st.endQuer;
    const konkav = gehrung && (anz*lx - anx*lz <= 0 || bnz*rx - bnx*rz <= 0);
    const belag = (erdpfadKachel ? st.weltbelag : undefined) ?? st.belag;
    if (erdpfadKachel && istErdpfad(belag) && farben && belaege) {
      const al = [st.ax - anx, st.az - anz, -1, st.v1], ar = [st.ax + anx, st.az + anz, 1, st.v1];
      const bl = [st.bx - bnx, st.bz - bnz, -1, st.v2], br = [st.bx + bnx, st.bz + bnz, 1, st.v2];
      // Das gerade Band hat affine Koordinaten über die volle Breite. Ein
      // gemeinsames Viereck vermeidet doppelte Schnitte im selben Bodendreieck.
      const umrisse = !gehrung ? [[al, ar, br, bl]]
        : konkav ? [[al, ar, br], [al, br, bl]] : [[al, ar, bl], [ar, br, bl]];
      erdpfadRaster ??= baueErdpfadRaster(feld, erdpfadKachel, s);
      const radrelief = lod === 0 && feld.feldwegrelief?.umfasst((st.ax+st.bx)/2,(st.az+st.bz)/2,
        Math.hypot(st.bx-st.ax,st.bz-st.az)/2+Math.hypot(st.nx,st.nz));
      if (radrelief) radRaster ??= feldwegraster(erdpfadRaster,feld);
      const ecken = legeErdpfadAn(radrelief ? radRaster! : erdpfadRaster, umrisse, positionen, uvs, radrelief ? feldweghub : undefined, radrelief ? radnormalen : undefined);
      belagSchreiben(belag, ecken, farben, belaege);
      if (pfadprofile) {
        const profil = belag?.pfadprofil;
        for (let i = 0; i < ecken; i++) pfadprofile.push(profil?.[0] ?? 0, profil?.[1] ?? -1, profil?.[2] ?? -1);
      }
      if (aufgabe) {
        // Pflege ändert sich über Dutzende Meter. Auf der höchstens vier Meter langen Teilung genügen
        // die beiden Enden, auch wenn am Hang viele Bodendreiecke durchs Band laufen.
        const pfad = belag?.pfadprofil;
        const von = pfad ? aufgabe.lies(st.osmWeg, st.ax, st.az) : 0;
        const bis = pfad ? aufgabe.lies(st.osmWeg, st.bx, st.bz) : 0;
        for (let j = anfang; j < positionen.length; j += 3) {
          const t = (uvs[j / 3 * 2 + 1] - st.v1) / (st.v2 - st.v1);
          const verfall = pfad ? von + t * (bis - von)
            : belag && belag.franse < .85 ? aufgabe.lies(st.osmWeg, positionen[j], positionen[j+2]) : 0;
          aufgabe.werte.push(verfall);
          aufgabe.schichten.push(-1);
        }
      }
      continue;
    }

    /**
     * Höhe an **jeder Ecke**, nicht auf der Mittellinie.
     *
     * Ein Band ist bis zu 12 m breit. Wird die Höhe nur in der Mitte bestimmt,
     * liegt es quer zum Hang waagerecht, das Gelände darunter aber nicht: Ein
     * 6-m-Weg auf 30 % Querneigung steht damit 0,9 m schief, eine Seite in der
     * Luft, die andere im Boden. Gemessen blieben nach dem Umbau auf Kacheln
     * genau daraus noch 18 % der Wegvertices über einem halben Meter — die
     * letzte Abweichung, die nicht vom LOD kam.
     *
     * Wasser bekommt beide Ränder auf die **tiefere** Seite: Ein Bach ist quer
     * waagerecht, und die höhere Böschung darf im Hang stecken.
     */
    const yl1 = hoehe(feld, st.ax - anx, st.az - anz, s);
    const yr1 = hoehe(feld, st.ax + anx, st.az + anz, s);
    const yl2 = hoehe(feld, st.bx - bnx, st.bz - bnz, s);
    const yr2 = hoehe(feld, st.bx + bnx, st.bz + bnz, s);
    const [l1, r1, l2, r2] = quer
      ? [Math.min(yl1, yr1), Math.min(yl1, yr1), Math.min(yl2, yr2), Math.min(yl2, yr2)]
      : [yl1, yr1, yl2, yr2];
    const al = l1 + ueber, ar = r1 + ueber, bl = l2 + ueber, br = r2 + ueber;
    if (wasserlauf && lod===0 && st.wasserlauf && !st.graben && feld.bachbett) {
      const folge=feld.bachbett.folge?.(st.ax,st.az,st.bx,st.bz);
      if (folge) {
        for (const b of folge) bachstreifen(feld,st,b,hoehe(feld,b.a.x,b.a.z,s)+ueber,hoehe(feld,b.b.x,b.b.z,s)+ueber,positionen,uvs,wasserlauf);
        continue;
      }
      const bach=feld.bachbett.stueck((st.ax+st.bx)/2,(st.az+st.bz)/2);
      if (bach) {
        bachstreifen(feld,st,bach,al,bl,positionen,uvs,wasserlauf);
        continue;
      }
    }
    if (wasserlauf && feld.wehrbett && (feld.wehrbett.profil(st.ax,st.az) || feld.wehrbett.profil(st.bx,st.bz))) {
      wehrstreifen(feld,st,al,bl,positionen,uvs,wasserlauf);
      continue;
    }
    // D1081: Zwischen zwei Querschnitten liegen vier Meter gerades Band. Ragt dort das Gelände durch, folgt das Band ihm.
    const geschmiegt = BANDSCHMIEGE_AN && !st.vorplatz && !quer && !konkav && lod === 0 && belag?.bodensaum !== true
      ? schmiege(st, [anx, anz, bnx, bnz], [al, ar, bl, br], (x, z) => hoehe(feld, x, z, s), positionen, uvs) : 0;
    if (geschmiegt) { /* schon geschrieben */ } else if (konkav) {
      positionen.push(
        st.ax - anx, al, st.az - anz,  st.ax + anx, ar, st.az + anz,
        st.bx + bnx, br, st.bz + bnz,
        st.ax - anx, al, st.az - anz,  st.bx + bnx, br, st.bz + bnz,
        st.bx - bnx, bl, st.bz - bnz,
      );
      uvs.push(-1, st.v1, 1, st.v1, 1, st.v2, -1, st.v1, 1, st.v2, -1, st.v2);
    } else {
      positionen.push(
        st.ax - anx, al, st.az - anz,  st.ax + anx, ar, st.az + anz,
        st.bx - bnx, bl, st.bz - bnz,
        st.ax + anx, ar, st.az + anz,  st.bx + bnx, br, st.bz + bnz,
        st.bx - bnx, bl, st.bz - bnz,
      );
      uvs.push(-1, st.v1, 1, st.v1, -1, st.v2, 1, st.v1, 1, st.v2, -1, st.v2);
    }
    const bodensaum = belag?.bodensaum === true || !!st.vorplatz;
    const asphalt = st.weltbelag?.asphalt ?? false;
    const altdecke = asphalt || !!st.weltbelag?.alteZufahrt;
    const deckfarbe = st.weltbelag?.alteZufahrt ? WEGBELAG.residential : belag;
    const bruch = aufgabe && asphalt && !geschmiegt && !bodensaum && !konkav && lod < 2
      ? schneideAsphaltbruch(st, feld, s, positionen, uvs, aufgabe.lies, aufgabe.bruchpegel) : undefined;
    const ecken = bodensaum ? schliesseWegsaum(feld, s, positionen, uvs, st.vorplatz ? st : undefined) : geschmiegt || (bruch?.length ?? 6);
    if (st.vorplatz && !lod && feldweghub && feld.feldwegrelief) {
      // Dieselbe Höhenkorrektur wie der Boden beim Ausblenden des Feinreliefs.
      const hub = { ...feld, hoehe:feld.feldwegrelief.versatz };
      for (let j=anfang; j<positionen.length; j+=3) {
        const x=positionen[j], z=positionen[j+2];
        feldweghub[j/3] = Math.round(1000*hoeheAufFlaeche(hub,x,z,s/FELDWEG_TEILE));
      }
    }
    if (farben && belaege) belagSchreiben(deckfarbe, ecken, farben, belaege);

    // Schürze nur gegen die Naht zur nächstgröberen Kachel. Innerhalb der eigenen
    // Kachel gibt es nichts zu decken — dort ist die Abweichung null.
    for (const seite of [-1, 1]) {
      const px = st.ax + anx * seite, pz = st.az + anz * seite;
      const qx = st.bx + bnx * seite, qz = st.bz + bnz * seite;
      const saumAbtrag = bodensaum ? ueber - .009 : 0;
      const y1 = (seite < 0 ? al : ar) - saumAbtrag, y2 = (seite < 0 ? bl : br) - saumAbtrag;
      const s1 = naht(feld, px, pz, y1, lod, hoehe);
      const s2 = naht(feld, qx, qz, y2, lod, hoehe);
      if (s1 <= 0 && s2 <= 0) continue;
      // Nicht u = ±1: Dort setzt der Shader die Deckkraft auf null, die Wand wäre
      // unsichtbar. ±0,72 gibt ihr die Farbe des flachen Randes.
      const u = 0.72 * seite;
      positionen.push(
        px, y1, pz,  px, y1 - s1, pz,  qx, y2, qz,
        px, y1 - s1, pz,  qx, y2 - s2, qz,  qx, y2, qz,
      );
      uvs.push(u, st.v1,  u, st.v1,  u, st.v2,   u, st.v1,  u, st.v2,  u, st.v2);
      if (farben && belaege) belagSchreiben(deckfarbe, 6, farben, belaege);
    }
    // Der Hofradius schneidet eine dritte Zufahrt. Nur die beiden in
    // den Ortsdaten benannten Asphaltbänder erhalten die örtliche Schicht.
    if (aufgabe?.hof && altdecke && dorf.muster.strassen.includes(st.osmWeg ?? 0)) {
      aufgabe.hof.push(anfang / 3, positionen.length / 3);
    }
    if (aufgabe) for (let j = anfang; j < positionen.length; j += 3) {
      // D1621: Die Pflege der Deckschicht ändert keine Trittfläche.
      // schneideAsphaltbruch oben behält dafür den bisherigen Abfragewert.
      aufgabe.werte.push(belag && belag.franse < .85 ? aufgabe.lies(st.osmWeg, positionen[j], positionen[j+2], altdecke) : 0);
      aufgabe.schichten.push(bruch?.[(j - anfang) / 3] ?? (altdecke ? 0 : -1));
    }
    if (pfadprofile) for (let j = anfang; j < positionen.length; j += 3) pfadprofile.push(0, -1, -1);
    if (wasserlauf) {
      const lauf = st.wasserlauf ?? [0,0,.6,0];
      for (let i=anfang; i<positionen.length; i+=3) wasserlauf.push(...lauf);
    }
  }
}

/** Mindestens so weit steht das Band über einer Geländekuppe. */
const KUPPENLUFT = .045;
/** Teilt ein Bandstück in halbe Meter, wenn das Gelände es durchstößt. Liefert die Zahl der Ecken oder 0. */
export function schmiege(st: Pick<Bandstueck, 'ax' | 'az' | 'bx' | 'bz' | 'v1' | 'v2'>, [anx, anz, bnx, bnz]: readonly number[], [al, ar, bl, br]: readonly number[],
  boden: (x: number, z: number) => number, positionen: number[], uvs: number[]): number {
  const laengs = Math.max(2, Math.ceil(Math.hypot(st.bx - st.ax, st.bz - st.az) / .5)), quer = Math.max(2, Math.ceil(2 * Math.hypot(anx, anz) / .5));
  const netz: number[][] = [];
  let taucht = false;
  for (let i = 0; i <= laengs; i++) for (let j = 0; j <= quer; j++) {
    const t = i / laengs, q = 2 * j / quer - 1, nx = anx + (bnx - anx) * t, nz = anz + (bnz - anz) * t;
    const x = st.ax + (st.bx - st.ax) * t + nx * q, z = st.az + (st.bz - st.az) * t + nz * q;
    const links = al + (bl - al) * t, rechts = ar + (br - ar) * t, eben = links + (rechts - links) * (q + 1) / 2, grund = boden(x, z) + KUPPENLUFT;
    if (grund > eben) taucht = true;
    netz.push([x, Math.max(eben, grund), z, q, st.v1 + (st.v2 - st.v1) * t]);
  }
  if (!taucht) return 0;
  for (let i = 0; i < laengs; i++) for (let j = 0; j < quer; j++) {
    const a = i * (quer + 1) + j, b = a + quer + 1;
    for (const k of [a, a + 1, b, a + 1, b + 1, b]) { const [x, y, z, u, v] = netz[k]; positionen.push(x, y, z); uvs.push(u, v); }
  }
  return laengs * quer * 6;
}

/** sRGB-Hex zu linear — three.js rechnet Vertexfarben im linearen Raum. */
function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const k = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return [k((n >> 16) & 255), k((n >> 8) & 255), k(n & 255)];
}

const FARBCACHE = new Map<string, [number, number, number]>();

function belagSchreiben(quellbelag: Wegbelag | undefined, n: number, farben: number[], belaege: number[]): void {
  const b = quellbelag ?? BELAG_STANDARD;
  let f = FARBCACHE.get(b.farbe);
  if (!f) { f = linear(b.farbe); FARBCACHE.set(b.farbe, f); }
  for (let i = 0; i < n; i++) {
    farben.push(f[0], f[1], f[2]);
    belaege.push(b.rinne, b.franse);
    if (STRASSENVERFALL_AN) belaege.push(b.verfall ?? 0);
  }
}

function fertig(positionen: number[], uvs: number[]): THREE.BufferGeometry | null {
  if (!positionen.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positionen, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function baueWegKachel(
  feld: HoehenFeld, satz: Bandsatz, kachel: Kachel, lod: number, erdpfadeAmBoden = true,
  aufgabeFuer?: (osmWeg: number | undefined, x: number, z: number, asphaltfarbe?: boolean) => number,
): THREE.BufferGeometry | null {
  const k = schluessel(kachel.ix, kachel.iz);
  const eigene = satz.wege.get(k);
  const ueberhang = erdpfadeAmBoden ? satz.erdpfadeUeberhang?.get(k) : undefined;
  if (!eigene && !ueberhang) return null;
  const stuecke = ueberhang ? [...(eigene ?? []), ...ueberhang] : eigene!;
  const positionen: number[] = [], uvs: number[] = [];
  const farben: number[] = [], belaege: number[] = [];
  const radnormalen = lod === 0 && feld.feldwegrelief ? [] as number[] : undefined;
  const feldweghub = feld.feldwegrelief ? [] as number[] : undefined;
  const pfadprofile = satz.pfadsaum ? [] as number[] : undefined;
  const aufgabe = aufgabeFuer && { werte: [] as number[], schichten: [] as number[],
    hof: DORFHEUTE_AN ? [] as number[] : undefined, lies: aufgabeFuer,
    bruchpegel: REGENBILD_AN ? [] as number[] : undefined };
  liegendesBand(feld, WOHNWEGQUERSCHNITT_AN ? stuecke.filter(s => !s.querschnitt) : stuecke,
                lod, WEG_UEBER_GRUND, hoeheAufFlaeche, false,
                positionen, uvs, farben, belaege, erdpfadeAmBoden ? kachel : undefined, undefined, aufgabe, pfadprofile, feldweghub, radnormalen);
  const g = fertig(positionen, uvs);
  if (!g) return null;
  if (radnormalen?.length) {
    const n = g.getAttribute('normal');
    for (let k=0;k<radnormalen.length;k+=3)
      if (radnormalen[k] !== undefined) n.setXYZ(k/3,radnormalen[k],radnormalen[k+1],radnormalen[k+2]);
  }
  if (feldweghub) {
    feldweghub.length = positionen.length/3;
    g.setAttribute('aFeldwegHub',new THREE.Int16BufferAttribute(feldweghub,1));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  g.setAttribute('belag', new THREE.Float32BufferAttribute(belaege, STRASSENVERFALL_AN ? 3 : 2));
  if (pfadprofile) g.setAttribute('pfadprofil', new THREE.Float32BufferAttribute(pfadprofile, 3));
  if (aufgabe) {
    g.setAttribute('aufgabe', new THREE.Float32BufferAttribute(aufgabe.werte, 1));
    g.setAttribute('bruchschicht', new THREE.Int8BufferAttribute(aufgabe.schichten, 1));
    if (aufgabe.hof) {
      const hof = new Uint8Array(positionen.length / 3);
      for (let i=0; i<aufgabe.hof.length; i+=2) hof.fill(1,aufgabe.hof[i],aufgabe.hof[i+1]);
      g.setAttribute('hofweg', new THREE.BufferAttribute(hof, 1));
    }
    if (aufgabe.bruchpegel) {
      aufgabe.bruchpegel.length = positionen.length/3*2;
      g.setAttribute('bruchpegel', new THREE.Int16BufferAttribute(aufgabe.bruchpegel, 2));
    }
  }
  return g;
}

export function baueWasserKachel(
  feld: HoehenFeld, satz: Bandsatz, kachel: Kachel, lod: number,
): THREE.BufferGeometry | null {
  const k = schluessel(kachel.ix, kachel.iz);
  const stuecke = satz.baeche.get(k);
  const teiche = satz.teiche.get(k);
  const becken = feld.staubecken?.umfasst(kachel.mitte[0], kachel.mitte[1], KACHEL * .71) ? feld.staubecken : undefined;
  if (!stuecke && !teiche && !becken) return null;
  const positionen: number[] = [], uvs: number[] = [];
  const wasserlauf: number[] = [];
  const wirbel: number[] | undefined = feld.wildbach ? [] : undefined;
  const gang: number[] | undefined = wirbel && (BACHFEIN.pegel || BACHFEIN.schaum) ? [] : undefined;
  const flaeche: number[] | undefined = gang && BACHFEIN.pegel ? [] : undefined;
  if (stuecke) {
    const bach=feld.wildbach;
    if (lod===0 && bach && stuecke.some(st=>Math.hypot(st.bx-bach.ende.x,st.bz-bach.ende.z)<.001))
      wildbachband(bach,positionen,uvs,wasserlauf,wirbel!,gang,flaeche);
    liegendesBand(feld, stuecke, lod, WASSER_UEBER_GRUND, spiegelAufFlaeche, true,
      positionen, uvs, undefined, undefined, undefined, wasserlauf);
  }
  for (const {spiegel, tiefe, humus, ecken} of teiche ?? []) {
    for (let i=0; i<ecken.length; i+=3) {
      positionen.push(ecken[i],spiegel,ecken[i+1]);
      uvs.push(ecken[i+2],0);
      wasserlauf.push(0,0,tiefe,humus);
    }
  }
  // D1028: ein Spiegel für das ganze Becken, die wirkliche Tiefe je Ecke wie im Wehrbett (`-1`).
  if (becken) {
    const [mx, mz] = kachel.mitte, h = KACHEL / 2;
    becken.zellen(mx - h, mz - h, mx + h, mz + h, lod === 0 ? .5 : 2, (x, z) => hoeheAufFlaeche(feld, x, z), (x, z, tiefe, vx, vz, laengs, trueb, stau) => {
      // −1 klares Wasser über Kies, −2 trüb (D1314).
      positionen.push(x, becken.spiegel, z); uvs.push(becken.plan.auslauf ? becken.senkbar(x, z) : 0, laengs); wasserlauf.push(vx, vz, tiefe, -1 - trueb - stau);
    });
  }
  const netz = fertig(positionen, uvs);
  netz?.setAttribute('wasserlauf', new THREE.Float32BufferAttribute(wasserlauf,4));
  // Alle Kacheln einer Wassergruppe müssen dieselben Attribute tragen.
  if (netz && wirbel) {
    const werte = new Float32Array(wasserlauf.length);
    werte.set(wirbel);
    netz.setAttribute('bachwirbel', new THREE.BufferAttribute(werte, 4));
    for (const [name, quelle] of [['bachgang',gang],['bachprofil',flaeche]] as const) {
      if (!quelle) continue;
      const antrieb = new Float32Array(wasserlauf.length);
      antrieb.set(quelle);
      netz.setAttribute(name, new THREE.BufferAttribute(antrieb, 4));
    }
  }
  return netz;
}

/**
 * D1314: Die Oberfläche des trüben, tiefen Beckenwassers für die Bildtiefe. Wasser schreibt sonst keine Tiefe, die Verdeckung in `Kontur.tsx` sah deshalb durch das
 * undurchsichtige Wasser in die Rinne und dunkelte sie mit harter Kante auf der Oberfläche ab. Sie reicht bis ans Ufer: Endete sie im Wasser, stünde dort eine Stufe, und die Verdeckung zeichnete sie nach.
 */
export function baueBeckentiefe(feld: HoehenFeld, /** D1788: auch der Bach hinter dem Wehr; die Verdeckung sah sonst durch den Schaum auf den Grund und zeichnete dort eine graue Fläche mit gerader Kante. */ talab = false): THREE.BufferGeometry | null {
  const g = beckenflaeche(feld, tiefe => tiefe > .05), W = feld.staubecken?.plan.wehr; if (!g || !talab || !W) return g;
  // Unter dem Holz fällt der Boden vom See her ab. Der Spiegel gilt dort so, wie er davor steht (wie `TALFALL` in `bandmaterial.ts`).
  const X = feld.staubecken!.plan.damm.linie[0]![0], ecken: number[] = [], vor = 1.5, schritt = .5, m = (W.nord + W.sued) / 2;
  const punkt = (x: number, z: number) => { const q = Math.max(x, X + vor), t = feld.wasserTiefe(q, z); return t > .05 ? [x, hoeheAufFlaeche(feld, q, z) + t, z] : null; };
  for (let x = X + .5; x < X + 26; x += schritt) for (let z = m - 22; z < m + 22; z += schritt) {
    const a = punkt(x, z), b = punkt(x, z + schritt), c = punkt(x + schritt, z), d = punkt(x + schritt, z + schritt);
    if (a && b && c) ecken.push(...a, ...b, ...c); if (c && b && d) ecken.push(...c, ...b, ...d);
  }
  const ort = [...g.getAttribute('position').array, ...ecken], alt = g.getAttribute('senkbar'), neu = new THREE.BufferGeometry(); neu.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  if (alt) neu.setAttribute('senkbar', new THREE.Float32BufferAttribute([...alt.array, ...new Array(ecken.length / 3).fill(0)], 1)); g.dispose(); neu.computeBoundingSphere(); return neu;
}

/** D1360: Ab dieser Tiefe und Trübung lässt das Beckenwasser im Mittel 0,4 %, in der klarsten Schliere 1,3 % durch (Deckkraft in `bandmaterial.ts`). Flacher sähe man den Grund, der Gewinn wäre klein. */
export const DECKEL = { ab: .6, trueb: .95 } as const;
/** D1360: Der Teil der Wasserfläche, durch den man den Grund nicht sieht. Darunter muss weder Boden noch Fischleib gerechnet werden, siehe `baueDeckelMaterial`. */
export function baueBeckendeckel(feld: HoehenFeld, /** D1367 */ ausgelaufen = false): THREE.BufferGeometry | null { const sinkt = ausgelaufen ? feld.staubecken?.plan.auslauf?.tiefe ?? 0 : 0; return beckenflaeche(feld, (tiefe, trueb, senkbar) => tiefe - Math.min(sinkt, senkbar) > DECKEL.ab && trueb > DECKEL.trueb); }

/** Dreiecke auf dem Beckenspiegel, deren drei Ecken `gilt` erfüllen. */
function beckenflaeche(feld: HoehenFeld, gilt: (tiefe: number, trueb: number, senkbar: number) => boolean): THREE.BufferGeometry | null {
  const becken = feld.staubecken; if (!becken) return null;
  const x = becken.plan.umriss.map(p => p[0]), z = becken.plan.umriss.map(p => p[1]), ecken: number[] = [], senken: number[] = [], faellt = !!becken.plan.auslauf; let zug: number[] = [], mit: number[] = [], deckt = true;
  becken.zellen(Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z), .5, (a, b) => hoeheAufFlaeche(feld, a, b), (a, b, tiefe, _vx, _vz, _laengs, trueb) => {
    const senkbar = faellt ? becken.senkbar(a, b) : 0; zug.push(a, becken.spiegel, b); mit.push(senkbar); deckt &&= gilt(tiefe, trueb, senkbar);
    if (zug.length === 9) { if (deckt) { ecken.push(...zug); senken.push(...mit); } zug = []; mit = []; deckt = true; }
  });
  if (!ecken.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ecken, 3)); if (faellt) g.setAttribute('senkbar', new THREE.Float32BufferAttribute(senken, 1)); g.computeBoundingSphere(); return g;
}

/**
 * Gesunkener Pegel um einen Ort (D241): Nach der Heilung staut der Regent kein Wasser mehr.
 * Der Spiegel sinkt um `tiefe`, nach aussen weich auslaufend bis `radius`. Das Bachbett ist ins
 * Gelände geschnitten (`spiegelAufFlaeche` = Grund + Wassertiefe), also verschwinden die flachen
 * Bandränder unter dem Ufer: Der Bach wird schmaler, der nasse Uferstreifen (D239) bleibt als
 * Spur stehen. Nur das Bild — Waten misst `feld.wasserTiefe` und bleibt unberührt.
 */
export interface Pegelsenke { x: number; z: number; radius: number; tiefe: number; /** D1028: Bis zu diesem Abstand sinkt der Spiegel gleich weit, damit ein Becken eben bleibt. */ kern?: number }

/** Senkt die Wasserfläche einer Kachel in place; gibt `g` zurück. */
export function senkePegel(g: THREE.BufferGeometry, senke: Pegelsenke): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const kern = senke.kern ?? 0, d = Math.max(0, Math.hypot(p.getX(i) - senke.x, p.getZ(i) - senke.z) - kern) / (senke.radius - kern);
    if (d >= 1) continue;
    const w = 1 - d * d * (3 - 2 * d);   // glatter Auslauf, kein Knick am Rand
    p.setY(i, p.getY(i) - senke.tiefe * w);
  }
  p.needsUpdate = true;
  g.computeBoundingSphere();
  return g;
}

/** Zwischenstützen des Fallstreifens auf dem Gelände, in Metern (D133). */
const FALL_STUETZE = 1.5;
/** Hub des Streifens über dem Spiegel: Abrisskante, Lauf, Fuß im Becken (D133). */
const FALL_HUB = { kopf: 0.15, lauf: 0.04, fuss: -0.1 };

/**
 * Welche Fallenden sind echte Köpfe und Füße — kein anderes Stück endet bzw.
 * beginnt dort. Einmal je Bandsatz, über alle Kacheln, sonst bekäme ein Fall,
 * der eine Kachelgrenze kreuzt, an der Grenze einen zweiten Kopf.
 */
const fallEnden = new WeakMap<Bandsatz, { anfaenge: Set<string>; enden: Set<string> }>();
const endeKey = (x: number, z: number) => `${Math.round(x * 1000)}:${Math.round(z * 1000)}`;
function fallEndenVon(satz: Bandsatz) {
  let e = fallEnden.get(satz);
  if (!e) {
    e = { anfaenge: new Set(), enden: new Set() };
    for (const liste of satz.faelle.values()) for (const st of liste) {
      e.anfaenge.add(endeKey(st.ax, st.az)); e.enden.add(endeKey(st.bx, st.bz));
    }
    fallEnden.set(satz, e);
  }
  return e;
}

/**
 * Wasserfälle: ein **verbundener Streifen** vom Kopf bis zum Fuß (D133).
 *
 * Vorher war jedes Stück ein eigenes Viereck, oben 0,15 m über dem Spiegel und
 * unten 0,1 m darunter — an jeder Naht zwischen zwei Stücken also ein Absatz von
 * 0,25 m, und die Strähnen des Shaders fingen an jeder Naht bei `uv.y = 0` neu an.
 * In der Lupe an der Kaskade (907, 660) war das eine Treppe aus Platten. Jetzt
 * werden aufeinanderfolgende Stücke zu einer Kette, die Kette bekommt alle
 * `FALL_STUETZE` eine Stütze auf dem Gelände, an Knicken einen gemittelten
 * Querschnitt, und der Hub gilt nur am echten Kopf und am echten Fuß.
 *
 * `uv.y` läuft kumuliert als Fallhöhe nach unten, damit derselbe Shader die
 * Strömung senkrecht und ohne Sprung laufen lässt — ein Wasserfall braucht kein
 * eigenes Material.
 */
export function baueFallKachel(
  feld: HoehenFeld, satz: Bandsatz, kachel: Kachel, lod: number,
): THREE.BufferGeometry | null {
  const stuecke = satz.faelle.get(schluessel(kachel.ix, kachel.iz));
  if (!stuecke) return null;
  const s = LOD_STUFEN[Math.min(lod, LOD_STUFEN.length - 1)].schritt;
  const enden = fallEndenVon(satz);
  const positionen: number[] = [], uvs: number[] = [], wasserlauf: number[] = [], fallsaum: number[] = [];
  const durchgehend = WELTLOOK_AN && GEWAESSER_ECHT && !WEHRUFER_AN;

  // Ketten: das Ende eines Stücks ist der Anfang des nächsten.
  const ketten: Bandstueck[][] = [];
  for (const st of stuecke) {
    if (lod===0 && feld.wildbach?.profil((st.ax+st.bx)/2,(st.az+st.bz)/2)) continue;
    const k = ketten[ketten.length - 1];
    const letztes = k?.[k.length - 1];
    if (letztes && endeKey(letztes.bx, letztes.bz) === endeKey(st.ax, st.az)) k.push(st);
    else ketten.push([st]);
  }

  for (const kette of ketten) {
    const knoten: { x: number; z: number; nx: number; nz: number; y: number; station: number; lauf: readonly number[] }[] = [];
    for (let i = 0; i < kette.length; i++) {
      const st = kette[i];
      const naechstes = kette[i + 1];
      const len = Math.hypot(st.bx - st.ax, st.bz - st.az);
      const teile = Math.max(1, Math.ceil(len / FALL_STUETZE));
      for (let t = i === 0 ? 0 : 1; t <= teile; t++) {
        const f = t / teile;
        const x = st.ax + (st.bx - st.ax) * f, z = st.az + (st.bz - st.az) * f;
        let nx = st.nx, nz = st.nz;
        if (t === teile && naechstes) {
          // Gemittelter Querschnitt am Knick, auf die halbe Breite zurückgeführt.
          const mx = st.nx + naechstes.nx, mz = st.nz + naechstes.nz;
          const ml = Math.hypot(mx, mz) || 1, halbe = Math.hypot(st.nx, st.nz);
          nx = (mx / ml) * halbe; nz = (mz / ml) * halbe;
        }
        const kopf = t === 0 && !enden.enden.has(endeKey(x, z));
        const fuss = t === teile && !naechstes && !enden.anfaenge.has(endeKey(x, z));
        const hub = durchgehend ? WASSER_UEBER_GRUND : kopf ? FALL_HUB.kopf : fuss ? FALL_HUB.fuss : FALL_HUB.lauf;
        /**
         * Spiegel an **beiden Streifenkanten**, nicht auf der Mittellinie (D162).
         *
         * Derselbe Fehler, den `liegendesBand` oben längst behandelt, und er war
         * hier nie behoben: Der Fallstreifen ist konstant 4 m breit (`halbeFall`
         * gibt überall 2,0 m), und ein Wasserfall steht per Definition im Hang —
         * ab `WASSERFALL_AB` = 22 % Gefälle. Quer dazu liegt das Gelände
         * genauso schief, die Platte aber waagerecht: eine Kante steckte im
         * Berg, die andere hing in der Luft. Gemessen waren das **2.895 von
         * 3.680** Vertices, die das Geometrie-Tor als „schwebendes Wasser"
         * meldete — p50 0,63 m, max 4,27 m über Grund, während die Mittellinie
         * bei 99 % davon sauber unter einem Meter lag.
         *
         * Auf die **tiefere** Seite, aus demselben Grund wie beim Bach: Wasser
         * ist quer waagerecht, und die höhere Böschung darf im Hang stecken.
         */
        const yl = spiegelAufFlaeche(feld, x - nx, z - nz, s);
        const yr = spiegelAufFlaeche(feld, x + nx, z + nz, s);
        knoten.push({ x, z, nx, nz, y: Math.min(yl, yr) + hub, station: st.v1 + (st.v2 - st.v1) * f,
          lauf: st.wasserlauf ?? [0,0,.6,0] });
      }
    }
    if (knoten.length < 2 || (!durchgehend && knoten[0].y - knoten[knoten.length - 1].y < 0.3)) continue;

    const erstes = kette[0], letztes = kette[kette.length-1];
    const beginn = enden.enden.has(endeKey(erstes.ax,erstes.az)) ? -Infinity : erstes.v1;
    const ende = enden.anfaenge.has(endeKey(letztes.bx,letztes.bz)) ? Infinity : letztes.v2;
    let v = 0;
    for (let i = 1; i < knoten.length; i++) {
      const o = knoten[i - 1], u = knoten[i];
      const vo = v;
      v += Math.max(0.05, o.y - u.y);
      positionen.push(
        o.x - o.nx, o.y, o.z - o.nz,  o.x + o.nx, o.y, o.z + o.nz,  u.x - u.nx, u.y, u.z - u.nz,
        o.x + o.nx, o.y, o.z + o.nz,  u.x + u.nx, u.y, u.z + u.nz,  u.x - u.nx, u.y, u.z - u.nz,
      );
      const anfang = durchgehend ? o.station : vo, bis = durchgehend ? u.station : v;
      uvs.push(-1, anfang, 1, anfang, -1, bis, 1, anfang, 1, bis, -1, bis);
      if (durchgehend) for (const punkt of [o,o,u,o,u,u]) {
        wasserlauf.push(...punkt.lauf);
        fallsaum.push(Math.min(1, (punkt.station-beginn)/1.8, (ende-punkt.station)/2.5));
      }
    }
  }
  const netz = fertig(positionen, uvs);
  if (durchgehend && netz) {
    netz.setAttribute('wasserlauf', new THREE.Float32BufferAttribute(wasserlauf,4));
    netz.setAttribute('fallsaum', new THREE.Float32BufferAttribute(fallsaum,1));
  }
  return netz;
}

/**
 * Alle Kacheln auf **einer** Stufe bauen — für Werkzeuge, die die Region als Ganzes
 * zählen oder ausgeben wollen.
 *
 * Die Szene benutzt das ausdrücklich nicht: Sie baut jede Kachel auf der Stufe, die
 * dort gilt. Wer hier `lod = 0` übergibt, bekommt die Region so, wie sie aus der
 * Nähe aussähe, wenn man überall stünde — eine nützliche Obergrenze, aber kein Bild
 * aus dem Spiel.
 */
export function baueBaenderStufe(
  feld: HoehenFeld, satz: Bandsatz, kacheln: readonly Kachel[], lod: number,
): { wege: THREE.BufferGeometry[]; wasser: THREE.BufferGeometry[]; faelle: THREE.BufferGeometry[] } {
  const wege: THREE.BufferGeometry[] = [];
  const wasser: THREE.BufferGeometry[] = [];
  const faelle: THREE.BufferGeometry[] = [];
  for (const k of kacheln) {
    const w = baueWegKachel(feld, satz, k, lod); if (w) wege.push(w);
    const b = baueWasserKachel(feld, satz, k, lod); if (b) wasser.push(b);
    const f = baueFallKachel(feld, satz, k, lod); if (f) faelle.push(f);
  }
  return { wege, wasser, faelle };
}

// ------------------------------------------------------------- Gärten

/** Farben des Gartens — Zaun, Erde, Grün. Aus derselben Palette wie alles andere. */
const ZAUN = [0x4f, 0x44, 0x36], ERDE = [0x54, 0x4c, 0x37], KRAUT = [0x55, 0x70, 0x3a];

function linearAus(rgb: number[]): [number, number, number] {
  const k = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return [k(rgb[0]), k(rgb[1]), k(rgb[2])];
}

type Gartenpunkt = [number, number, number];
type Gartendreieck = (a: Gartenpunkt, b: Gartenpunkt, c: Gartenpunkt, ton: Gartenpunkt) => void;
type Gartenflaeche = (a: Gartenpunkt, b: Gartenpunkt, c: Gartenpunkt, d: Gartenpunkt, ton: Gartenpunkt) => void;
const gartenFarbe = (farbe: THREE.Color): Gartenpunkt => [farbe.r, farbe.g, farbe.b];

const BEETTOENE = [
  new THREE.Color(PALETTE.biom.wasser).multiplyScalar(.92),
  new THREE.Color(PALETTE.haus.sparren).lerp(new THREE.Color(PALETTE.biom.wasser), .38),
  new THREE.Color(PALETTE.biom.wasser).lerp(new THREE.Color(PALETTE.biom.wald), .30),
].map(gartenFarbe);
const WUCHSTOENE = [PALETTE.attrappe.busch, PALETTE.biom.wald, PALETTE.attrappe.farn, PALETTE.biom.acker]
  .map(ton => gartenFarbe(new THREE.Color(ton)));
const VERGRAUTES_HOLZ = [[104, 100, 84], [84, 79, 63], [125, 117, 97]].map(linearAus);
const ROSTSTAHL = [[93, 62, 42], [126, 87, 57], [82, 77, 55]].map(linearAus);
const BROMBEERTON = [[78, 105, 61], [109, 123, 75], [61, 89, 46], [86, 109, 65]].map(linearAus);

function gartenKoordinaten(garten: Garten, boden: (x: number, z: number) => number) {
  const [a, b, , d] = garten.ecken;
  const breite = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tiefe = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const punkt = (u: number, v: number, h: number): Gartenpunkt => {
    const x = a[0] + (b[0] - a[0]) * u / breite + (d[0] - a[0]) * v / tiefe;
    const z = a[1] + (b[1] - a[1]) * u / breite + (d[1] - a[1]) * v / tiefe;
    return [x, boden(x, z) + h, z];
  };
  return { breite, tiefe, punkt };
}

/** Die aufgegebene Parzelle bleibt an Wegekies und Resten ihres Zauns ablesbar.
 * Das höhere Gestrüpp wächst in wenigen Gruppen an diesen Störungen. */
function baueGartenbrache(garten: Garten, saat: number, lod: number, boden: (x: number, z: number) => number,
  dreieck: Gartendreieck, flaeche: Gartenflaeche): void {
  const { breite, tiefe, punkt } = gartenKoordinaten(garten, boden);
  const zufall = mulberry(saat);
  const gruppe = .24 + zufall() * .52;
  const offen = zufall() < .5 ? 1 : -1;
  const faulesHolz = (fuss: Gartenpunkt, kopf: Gartenpunkt, breite: number, dicke: number, muster: number) => {
    const anfang = new THREE.Vector3(...fuss);
    const achse = new THREE.Vector3(...kopf).sub(anfang).normalize();
    const quer = new THREE.Vector3(Math.abs(achse.y) > .9 ? 1 : 0, Math.abs(achse.y) > .9 ? 0 : 1, 0).cross(achse).normalize();
    const hoch = new THREE.Vector3().crossVectors(achse, quer);
    const ende = new THREE.Vector3(...kopf);
    const ring = [[-.5, -.43], [.34, -.5], [.5, -.21], [.38, .5], [-.46, .40]];
    const von = ring.map(([x, y]) => anfang.clone().addScaledVector(quer, x * breite).addScaledVector(hoch, y * dicke).toArray());
    const bis = ring.map(([x, y], i) => ende.clone().addScaledVector(quer, x * breite * .82)
      .addScaledVector(hoch, y * dicke * .84).addScaledVector(achse, -.025 * ((i * 3 + muster) % 4)).toArray());
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      flaeche(von[i], von[j], bis[j], bis[i], VERGRAUTES_HOLZ[(muster + i) % 3]);
      dreieck(kopf, bis[i], bis[j], VERGRAUTES_HOLZ[(muster + i + 2) % 3]);
      dreieck(fuss, von[j], von[i], VERGRAUTES_HOLZ[(muster + i + 1) % 3]);
    }
  };

  // Auf der schadhaftesten Seite bleibt nur ein einseitig ausgebrochener Pfosten.
  const rand = [[.22, tiefe * gruppe], [breite * .26, tiefe - .22], [breite * .72, tiefe - .22],
    [breite - .22, tiefe * (.30 + gruppe * .38)]];
  const hoehen = rand.map(() => .19 + zufall() * .56);
  for (const [i, [u, v]] of rand.entries()) {
    const h = hoehen[i];
    if (i === (saat & 3) || lod >= 3 && i % 2 !== 0) continue;
    if (lod >= 2) {
      flaeche(punkt(u - .045, v, -.032), punkt(u + .043, v, -.032),
        punkt(u + .066, v + .024, h * .90), punkt(u - .018, v + .018, h), VERGRAUTES_HOLZ[i % 3]);
      flaeche(punkt(u + .043, v, -.033), punkt(u - .045, v, -.033),
        punkt(u - .018, v + .018, h), punkt(u + .066, v + .024, h * .90), VERGRAUTES_HOLZ[i % 3]);
      continue;
    }
    faulesHolz(punkt(u, v, -.052), punkt(u + (.034 + i * .011) * offen, v - .082, h),
      .105, .096, saat + i);
  }
  if (lod >= 2) return;

  const uRiegel = breite * (.22 + gruppe * .36);
  // Ein Riegel ist am Pfosten hängengeblieben, ein weiterer liegt im Bodenbewuchs.
  const laenge = Math.min(1.38, breite * .25);
  const vRiegel = tiefe - .24;
  const rechts = uRiegel + laenge;
  const riegelhoehe = .07 + hoehen[1] * .58;
  if ((saat & 3) !== 1) {
    faulesHolz(punkt(breite * .26 + .021 * offen, vRiegel - .014, riegelhoehe),
      punkt(breite * .26 + laenge * .73, vRiegel - .35, .033), .132, .068, saat + 541);
  }
  if (lod === 0) {
    faulesHolz(punkt(uRiegel, vRiegel - .57, .025), punkt(rechts, vRiegel - .88, .021), .15, .052, saat + 771);
  }

  // Die Trittspur ist nur noch in getrennten Kieslinsen auf dem Boden sichtbar.
  const uWeg = breite * (offen > 0 ? .27 : .74);
  for (let l = 0; l < 4; l++) {
    const u = uWeg + (zufall() - .5) * .32, v = tiefe * (.16 + .22 * l);
    const mitte = punkt(u, v, .051);
    const randPunkte = Array.from({ length: 6 }, (_, i) => {
      const phi = i * Math.PI / 3;
      const r = Math.min(.22 + zufall() * .22, u - .06, breite - u - .06, (v - .06) / 1.07, (tiefe - v - .06) / 1.07);
      return punkt(u + Math.cos(phi) * r, v + Math.sin(phi) * r * 1.07, .023);
    });
    for (let i = 0; i < randPunkte.length; i++) {
      dreieck(mitte, randPunkte[i], randPunkte[(i + 1) % randPunkte.length], BEETTOENE[i % BEETTOENE.length]);
    }
  }

  // Die Ruten biegen nach außen. Jede Blattfahne hat eine Mittelrippe mit sichtbarem Knick.
  const nester = offen < 0 ? [[breite * .26, tiefe * .34], [breite * .41, tiefe * .63]]
    : [[breite * .71, tiefe * .30], [breite * .59, tiefe * .70]];
  for (const [u, v] of nester) {
    const phase = zufall() * Math.PI * 2;
    const gross = .70 + zufall() * .41;
    const radius = Math.min(.95, breite * .20, tiefe * .26);
    const anzahl = lod === 0 ? 6 : 4;
    for (let n = 0; n < 6; n++) {
      const phi = phase + n * 2.4 + (zufall() - .5) * .52;
      const cos = Math.cos(phi), sin = Math.sin(phi);
      const l = (.54 + zufall() * .46) * radius, h = (.57 + zufall() * .49) * gross;
      const rute = (s: number, q: number, y: number) => punkt(u + cos * s - sin * q, v + sin * s + cos * q, y);
      if (n >= anzahl) continue;
      const mitte = rute(l * .52, 0, h);
      flaeche(rute(0, -.018, -.012), rute(0, .018, -.012), rute(l * .52, .012, h), rute(l * .52, -.012, h), VERGRAUTES_HOLZ[1]);
      dreieck(mitte, rute(l * .52, .020, h), rute(l, 0, h * .48), VERGRAUTES_HOLZ[1]);
      for (let blatt = 0; blatt < 3; blatt++) {
        const s = l * [.28, .52, .76][blatt], y = h * [.28 / .52, 1, .74][blatt];
        const w = .085 + radius * .15;
        const q = ((n + blatt) % 2 === 0 ? -1 : 1) * w;
        const basis = rute(s, 0, y), spitze = rute(s + .14, q, y - .07);
        const rippe = rute(s + .029, q * .61, y + .044);
        const blattDreieck: Gartendreieck = (p, r, t, ton) => q > 0 ? dreieck(p, r, t, ton) : dreieck(p, t, r, ton);
        const aussen = rute(s - .041, q * .80, y), innen = rute(s + .061, q * .19, y + .009);
        const ton = BROMBEERTON[(n + blatt) % 4], licht = BROMBEERTON[(n + blatt + 1) % 4];
        blattDreieck(basis, rippe, aussen, ton);
        blattDreieck(rippe, spitze, aussen, ton);
        blattDreieck(basis, innen, rippe, licht);
        blattDreieck(rippe, innen, spitze, licht);
      }
    }
  }

  if (lod === 0 && (saat >>> 4) % 6 === 0) {
    // Knapp aus dem Boden ragender, eingedrückter verzinkter Futtertrog.
    const u = breite * (.38 + gruppe * .28), v = tiefe * .42;
    const durchmesser = .37 + zufall() * .11;
    const mitte = punkt(u, v, -.01);
    const ring = Array.from({ length: 9 }, (_, i) => {
      const phi = i / 9 * Math.PI * 2;
      const px = Math.cos(phi) * durchmesser, pz = Math.sin(phi) * durchmesser * .60;
      const hoch = .22 + (i % 3) * .031 + px * .18;
      return [punkt(u + px, v + pz, hoch), punkt(u + px * .96, v + pz * .94, hoch - .027),
        punkt(u + px * .74, v + pz * .74, -.024)];
    });
    for (let i = 0; i < ring.length; i++) {
      const [a0, a1, a2] = ring[i], [b0, b1, b2] = ring[(i + 1) % ring.length];
      flaeche(a0, a2, b2, b0, ROSTSTAHL[i % 3]);
      flaeche(a0, b0, b1, a1, ROSTSTAHL[1]);
      flaeche(a1, b1, b2, a2, ROSTSTAHL[(i + 2) % 3]);
      dreieck(mitte, a2, b2, BEETTOENE[1]);
    }
  }
}

/** Reste der Beetreihen, Austriebe an den Einfassungen und liegendes Bruchholz im Hausbatch. */
function baueGartenverfall(garten: Garten, saat: number, lod: number, boden: (x: number, z: number) => number,
  dreieck: Gartendreieck, flaeche: Gartenflaeche): void {
  if (lod >= 3) return;
  const { breite, tiefe, punkt } = gartenKoordinaten(garten, boden);
  const zufall = mulberry(saat);
  const laenge = breite * (.47 + zufall() * .28), start = (breite - laenge) * (.24 + zufall() * .49);
  const reihen = tiefe > 3.4 && zufall() > .21 ? [tiefe * .34, tiefe * .72] : [tiefe * .58];
  for (const mitte of reihen) {
    const teile = Math.ceil(laenge / 1.15);
    const rippe = Array.from({ length: teile + 1 }, (_, i) => {
      const u = start + i / teile * laenge;
      const v = mitte + (zufall() - .5) * .28;
      const ende = i === 0 || i === teile;
      const halb = ende ? .12 : .27 + zufall() * .22;
      return [punkt(u, v - halb, .026), punkt(u, v, ende ? .03 : .075 + zufall() * .095),
        punkt(u, v + halb * (.78 + zufall() * .44), .028)];
    });
    for (let i = 0; i < teile; i++) {
      const [a0, a1, a2] = rippe[i], [b0, b1, b2] = rippe[i + 1];
      flaeche(a0, b0, b1, a1, BEETTOENE[Math.floor(zufall() * BEETTOENE.length)]);
      flaeche(a1, b1, b2, a2, BEETTOENE[Math.floor(zufall() * BEETTOENE.length)]);
    }
  }
  if (lod >= 2) return;

  // Gleiches Saatmuster für beide Nahstufen. Vier größere Horste am Rand und zwischen den Beeten.
  const seite = zufall() < .5 ? 1 : -1;
  const horste = [[.82, tiefe * .66], [breite - .82, tiefe * .77],
    [breite * (.30 + .16 * zufall()), tiefe - .65], [breite * (.57 + .13 * zufall()), tiefe * .48]];
  for (const [u, v] of horste) {
    const kamm = .23 + zufall() * .39, ausladung = .19 + zufall() * .23;
    const [x, y, z] = punkt(u, v, .016), richtung = zufall() * Math.PI * 2;
    const anzahl = lod === 0 ? 8 : 5;
    for (let i = 0; i < 8; i++) {
      const winkel = richtung + i * 2.4 + (zufall() - .5) * .37;
      const cos = Math.cos(winkel), sin = Math.sin(winkel);
      const h = kamm * (.49 + zufall() * .60), l = ausladung * (.55 + zufall() * .45);
      const halb = .032 + zufall() * .058;
      const ton = WUCHSTOENE[Math.floor(zufall() * WUCHSTOENE.length)];
      if (i >= anzahl) continue;
      const blatt = (s: number, q: number, hoch: number): Gartenpunkt =>
        [x + cos * s - sin * q, y + hoch, z + sin * s + cos * q];
      const fuss = blatt(l * .08, 0, 0), spitze = blatt(l, 0, h * .79);
      const links = blatt(l * .43, -halb, h * .68), mitte = blatt(l * .49, 0, h);
      const rechts = blatt(l * .47, halb, h * .73);
      dreieck(fuss, mitte, links, ton); dreieck(links, mitte, spitze, ton);
      dreieck(fuss, rechts, mitte, ton); dreieck(mitte, rechts, spitze, ton);
      dreieck(fuss, links, rechts, ton); dreieck(links, spitze, rechts, ton);
    }
  }
  if (seite > 0) {
    // Ein abgebrochener Zaunriegel ist zur Parzelle gefallen. Beide Enden haben Bodenkontakt.
    const u = start + laenge * (.26 + zufall() * .27);
    const rand = tiefe - .38;
    const ende = u + Math.min(1.48, laenge * .30);
    if (lod === 0) {
      baueBruchholz((a0, b0, c0, ton) => dreieck(a0, b0, c0, gartenFarbe(ton)),
        punkt(u, rand, .039), punkt(ende, rand - .51, .045), .18, .074, saat, true);
    } else {
      flaeche(punkt(u, rand - .093, .076), punkt(ende, rand - .59, .079),
        punkt(ende - .04, rand - .43, .082), punkt(u + .03, rand + .09, .076), BEETTOENE[1]);
    }
  }
}

/**
 * Ein Garten je Kachel: Zaun aus Pfosten und zwei Riegeln, dahinter drei Beete.
 *
 * Alles steht auf `hoeheAufFlaeche` **dieser** LOD-Stufe, aus demselben Grund wie
 * die Bänder: Ein Zaunpfosten, der auf der feinen Fläche gesetzt wird, hängt in
 * der Ferne über dem gröberen Netz.
 *
 * Kästen ohne Deckel und Boden — 8 Dreiecke je Pfosten statt 12. Von oben sieht
 * man in einen 1,05 m hohen Zaunpfosten nicht hinein.
 */
export function baueGartenKachel(
  feld: HoehenFeld, satz: Bandsatz, kachel: Kachel, lod: number, verfall = GARTENVERFALL_AN, kollaps = KOLLAPS_AN,
): THREE.BufferGeometry | null {
  const gaerten = satz.gaerten.get(schluessel(kachel.ix, kachel.iz));
  if (!gaerten) return null;
  const s = LOD_STUFEN[Math.min(lod, LOD_STUFEN.length - 1)].schritt;
  const positionen: number[] = [], farben: number[] = [];

  const dreieck: Gartendreieck = (a, b, c, f) => {
    positionen.push(...a, ...b, ...c);
    farben.push(...f, ...f, ...f);
  };

  const flaeche = (
    a: [number, number, number], b: [number, number, number],
    c: [number, number, number], d: [number, number, number], f: [number, number, number],
  ) => {
    positionen.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) farben.push(f[0], f[1], f[2]);
  };
  /** Kasten ohne Deckel und Boden, achsparallel zur Gartenachse. */
  const kasten = (
    x: number, z: number, y: number, bx: number, bz: number, hoch: number,
    cos: number, sin: number, f: [number, number, number],
  ) => {
    const e = (du: number, dv: number): [number, number] =>
      [x + du * cos - dv * sin, z + du * sin + dv * cos];
    const p1 = e(-bx, -bz), p2 = e(bx, -bz), p3 = e(bx, bz), p4 = e(-bx, bz);
    const ring = [p1, p2, p3, p4];
    for (let i = 0; i < 4; i++) {
      const a = ring[i], b = ring[(i + 1) % 4];
      flaeche([a[0], y, a[1]], [b[0], y, b[1]],
              [b[0], y + hoch, b[1]], [a[0], y + hoch, a[1]], f);
    }
  };

  const zaunF = linearAus(ZAUN), erdeF = linearAus(ERDE), krautF = linearAus(KRAUT);
  const altholz = [linearAus([99, 96, 84]), linearAus([117, 112, 99]), linearAus([78, 74, 65])];

  for (const garten of gaerten) {
    const cos = Math.cos(garten.achse), sin = Math.sin(garten.achse);
    const e = garten.ecken;
    const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z, s);

    if (garten.verwildert) {
      // Nur ein Teil der Garteneinfassung steht noch. Material und Kachelbatch bleiben dieselben.
      const ortssaat = garten.zerfallssaat;
      if (verfall && kollaps && ortssaat !== undefined) {
        baueGartenbrache(garten, ortssaat, lod, boden, dreieck, flaeche);
        continue;
      }
      const verschiebung = (ortssaat ?? 0) % 53;
      for (let seite = 0; seite < 4; seite++) {
        if (ortssaat !== undefined && (ortssaat >>> (seite * 3) & 7) === 0) continue;
        const [ax, az] = e[seite], [bx, bz] = e[(seite + 1) % 4];
        const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
        const punkt = (u: number, y: number, sperre = 0): [number, number, number] => {
          const x = ax + u * tx - sperre * tz, z = az + u * tz + sperre * tx;
          return [x, boden(x, z) + y, z];
        };
        const zaun = (a: [number, number, number], b: [number, number, number],
          c: [number, number, number], d: [number, number, number], ton: number) => {
          flaeche(a, b, c, d, altholz[ton]);
          flaeche(b, a, d, c, altholz[ton]);
        };
        const felder = Math.ceil(len / 2.35);
        for (let k = 0; k < felder; k++) {
          const u = k / felder * len, v = (k + 1) / felder * len;
          if (ortssaat !== undefined && (k * 17 + seite * 5 + verschiebung) % 10 < 3) continue;
          const [px, py, pz] = punkt(u, -.025);
          kasten(px, pz, py, .048, .055, .47 + ((k + seite * 5) % 7) * .065, cos, sin, altholz[(k + 1) % 3]);
          if ((k * 3 + seite) % 5 !== 3) {
            const ab = .06 + (k + seite * 7) % 3 * .05, bis = v - ((k + seite) % 3 === 1 ? .36 : .05);
            const y1 = .28 + (k + 2 * seite) % 4 * .047, y2 = y1 + ((k * 5 + seite) % 7 - 3) * .049;
            zaun(punkt(u + ab, y1), punkt(bis, y2), punkt(bis - .02, y2 + .11), punkt(u + ab, y1 + .11), (k + 2) % 3);
          }
        }
        const latten = Math.floor(len / (ortssaat === undefined ? .37 : .57));
        for (let k = 1; k < latten; k++) {
          const seed = (k * 37 + seite * 19 + verschiebung) % 53;
          if (seed < 16 || (seite === 1 && k <= 2)) continue;
          if (ortssaat !== undefined && lod >= 2 && seed % 2 === 0) continue;
          const u = k / latten * len + (seed % 11 - 5) * .014;
          const h = .44 + (seed % 23) * .016, breite = .064 + (seed % 7) * .011;
          const neigung = (seed % 17 - 8) * .019;
          const a = punkt(u - breite, .035, -.033), b = punkt(u + breite, .01, -.033);
          const c = punkt(u + neigung + breite * .85, h - .025, seed * .002 - .038);
          const d = punkt(u + neigung - breite, h, seed * .002 - .04);
          zaun(a, b, c, d, seed % 3);
        }
      }
      if (verfall && ortssaat !== undefined) baueGartenverfall(garten, ortssaat, lod, boden, dreieck, flaeche);
      continue;
    }

    // Zaun: Pfosten alle 2,4 m, zwei Riegel dazwischen.
    for (let i = 0; i < 4; i++) {
      const [ax, az] = e[i], [bx, bz] = e[(i + 1) % 4];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.round(len / 3.0));
      for (let k = 0; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
        kasten(x, z, boden(x, z), 0.055, 0.055, 1.05, cos, sin, zaunF);
      }
      // Riegel als flache Bänder auf halber und voller Höhe.
      for (const [hoehe, dick] of [[0.42, 0.05], [0.86, 0.05]] as [number, number][]) {
        const y1 = boden(ax, az) + hoehe, y2 = boden(bx, bz) + hoehe;
        flaeche([ax, y1, az], [bx, y2, bz], [bx, y2 + dick * 2, bz], [ax, y1 + dick * 2, az], zaunF);
      }
    }

    // Beete: drei Streifen quer zur langen Achse, dazwischen Weg.
    const mx = (e[0][0] + e[2][0]) / 2, mz = (e[0][1] + e[2][1]) / 2;
    const laengs = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) / 2 - 0.9;
    const quer = Math.hypot(e[2][0] - e[1][0], e[2][1] - e[1][1]) / 2 - 0.9;
    // Bei einer schmalen Parzelle passt nur ein Beet — drei Streifen auf 2,4 m
    // Tiefe wären übereinander gestapelte Kästen.
    const streifen = quer > 2.2 ? [-1, 0, 1] : quer > 1.2 ? [-0.6, 0.6] : [0];
    for (const b of streifen) {
      const dv = b * quer * 0.6;
      const cx = mx - dv * sin, cz = mz + dv * cos;
      const y = boden(cx, cz);
      kasten(cx, cz, y, laengs, 0.62, 0.22, cos, sin, erdeF);
      // Deckel des Beets, damit man von oben Erde sieht und nicht durch.
      const deck = (du: number, dv2: number): [number, number] =>
        [cx + du * cos - dv2 * sin, cz + du * sin + dv2 * cos];
      const d1 = deck(-laengs, -0.62), d2 = deck(laengs, -0.62),
            d3 = deck(laengs, 0.62), d4 = deck(-laengs, 0.62);
      flaeche([d1[0], y + 0.22, d1[1]], [d4[0], y + 0.22, d4[1]],
              [d3[0], y + 0.22, d3[1]], [d2[0], y + 0.22, d2[1]], erdeF);
      /* Pflanzenreihe als Vierflächner, nicht als Kasten.
       *
       * Ein Kohlkopf braucht vier Dreiecke, kein Kästchen aus acht. Bei drei
       * Beeten je Garten und rund 900 Gärten ist das der Unterschied zwischen
       * 399.000 und 200.000 Dreiecken in der Region — sichtbar wird davon
       * nichts, ein Beet sieht man aus zwei Metern Höhe von schräg oben. */
      const stueck = Math.max(2, Math.round(laengs * 2 / 1.3));
      for (let k = 0; k < stueck; k++) {
        const du = -laengs + (k + 0.5) * (2 * laengs) / stueck;
        const [px, pz] = deck(du, 0);
        const r = 0.19, spitze: [number, number, number] = [px, y + 0.2 + 0.36, pz];
        const ring: [number, number][] = [
          deck(du - r, -r), deck(du + r, -r), deck(du + r, r), deck(du - r, r),
        ];
        for (let i = 0; i < 4; i++) {
          const a = ring[i], b = ring[(i + 1) % 4];
          positionen.push(a[0], y + 0.2, a[1], b[0], y + 0.2, b[1], ...spitze);
          for (let n = 0; n < 3; n++) farben.push(krautF[0], krautF[1], krautF[2]);
        }
      }
    }
  }

  if (!positionen.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positionen, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  // Gärten werden mit den Häusern zu einer Geometrie gefasst (`LodBaender`), und
  // `mergeGeometries` verlangt dieselben Attribute: Ein Beet hat keine Fenster,
  // also Glut 0 (D134). Ohne die Zeile fiel die ganze Hauskachel still aus dem Bild.
  g.setAttribute('glut', new THREE.Float32BufferAttribute(new Float32Array(positionen.length / 3), 1));
  // D284: dieselbe Pflicht für die Materialrolle der Hausscans — Beete sind „keine“ (4).
  g.setAttribute('rolle', new THREE.Float32BufferAttribute(new Float32Array(positionen.length / 3).fill(4), 1));
  g.setAttribute('zustand', new THREE.Float32BufferAttribute(new Float32Array(positionen.length / 3 * 2), 2));
  // D1500: Dieselbe Fassadenebene wie im Hauspuffer. Bei (0,0,0) wird nie eine Ecke ausgeblendet.
  g.setAttribute('laibung', new THREE.BufferAttribute(new Float32Array(positionen.length), 3));
  if (HAUSFRONT_AN || DORFHEUTE_AN) g.setAttribute('raumUv', new THREE.Float32BufferAttribute(new Float32Array(positionen.length), 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
