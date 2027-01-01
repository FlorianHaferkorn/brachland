/**
 * BRACHLAND — Bodenstreu als gebackene Karten (D361): Falllaub, Nadeln, Zapfen, Kies, Moos, Zweige in echter Grösse.
 *
 * Die Bodenscans (D223) tragen die Fläche; aus der Nähe fehlt ihnen das, was obenauf liegt. `tools/streukarten.py`
 * backt in Blender vier Felder 1 × 1 m (Laubstreu Buche, Nadelstreu Fichte mit Zapfen, Kies mit Moos, Zweige mit
 * trockenem Laub; Grössen aus `content/massstab.json`). Hier liegen sie als Karten auf dem Gelände: je Meter-Zelle
 * ein Würfelwurf aus dem Seed der Zelle (Performance-Invariante: erzeugt, nicht gespeichert), Art und Dichte nach
 * Biom, Karte nach der Geländeneigung gekippt und um die Normale gedreht.
 *
 * D366: Unter einer Krone liegt eine **geschlossene** Decke (Befund Foto `.cache/referenz/befunde.md`, Boden:
 * Buchenlaub deckt unter der Krone 95–100 %, Fichtennadelstreu 100 %, scharfer Übergang von 1–2 m am Kronenrand).
 * Dafür ein eigenes, feineres Raster (`DECKE_RASTER`) bis zum Kronenrand, der über `KRONE_UEBERGANG` ausläuft.
 * Ausserhalb der Kronen bleiben die Inseln aus D361; auf Wiese und Acker liegt dort nichts.
 */
import * as THREE from 'three';
import type { Brachensaum } from './brachensaum.js';
import type { Biom } from './osm.js';
import { restlicht, WILDWUCHS_AN } from './wildwuchs.js';
import { LAUB_NUR_AM_BAUM } from './echt.js';
import wild from '../../content/wildwuchs.json';

/** Atlas-Kacheln: 0 Laub, 1 Nadel, 2 Kies/Moos, 3 Zweige. */
const LAUB = 0, NADEL = 1, KIES = 2, ZWEIGE = 3;

/** Wahrscheinlichkeit je Meter-Zelle und Art(en) je Biom. Wasser und Unbekanntes bleiben frei. */
const STREU: Partial<Record<Biom, { p: number; arten: readonly number[]; nurUnterBaum?: boolean }>> = {
  wald: { p: 0.75, arten: [LAUB, LAUB, NADEL, NADEL, ZWEIGE] },
  gebuesch: { p: 0.55, arten: [LAUB, LAUB, ZWEIGE] },
  moor: { p: 0.25, arten: [NADEL, ZWEIGE] },
  fels: { p: 0.35, arten: [KIES, KIES, ZWEIGE] },
  ruine: { p: 0.5, arten: [KIES, ZWEIGE, LAUB] },
  siedlung: { p: 0.3, arten: [KIES, LAUB, ZWEIGE] },
  industrie: { p: 0.35, arten: [KIES, KIES, ZWEIGE] },
  wiese: { p: 0.06, arten: [ZWEIGE, LAUB], nurUnterBaum: true },
  acker: { p: 0.05, arten: [ZWEIGE, KIES], nurUnterBaum: true },
};

/** Weiches Wertrauschen (0…1) auf `zelle` Metern — Streu liegt in Inseln, nicht gleichmässig (D361, Tupfenmuster). */
export function haeufung(x: number, z: number, zelle: number): number {
  const gx = x / zelle, gz = z / zelle, ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const w = (a: number, b: number) => zellHash(a, b, 977) / 0xffffffff;
  const o = w(ix, iz) + (w(ix + 1, iz) - w(ix, iz)) * sx;
  const u = w(ix, iz + 1) + (w(ix + 1, iz + 1) - w(ix, iz + 1)) * sx;
  return o + (u - o) * sz;
}

/** Ganzzahl-Hash einer Zelle — dieselbe Zelle gibt immer dieselbe Streu. */
function zellHash(ix: number, iz: number, salz: number): number {
  let h = (ix * 73856093) ^ (iz * 19349663) ^ (salz * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Ein Baum für die Streu: Ort, ob Nadelbaum (D362) und Kronenradius in Metern (D366). */
export interface StreuBaum { x: number; z: number; nadel: boolean; krone: number }

/**
 * D366: Kronenradius der Blender-Bäume bei Skalierung 1, gemessen an `public/props/baum-*-nah.glb` (95. Perzentil des
 * waagerechten Abstands der Kronenpunkte über einem Viertel der Höhe, mit Knotenmaßstab; Buche 4,3–5,4 m, Fichte
 * 1,9–2,6 m). Die Szene multipliziert mit der Instanzskalierung — die Decke folgt der Krone, die man sieht.
 */
export const KRONE_RADIUS = { laub: 4.9, nadel: 2.3 } as const;
/** Breite des Übergangs am Kronenrand (Befund: 1–2 m). */
export const KRONE_UEBERGANG = 1.5;
const streuBreite = (brache?: Brachensaum) =>
  WILDWUCHS_AN && brache ? wild.streu4.uebergangM : KRONE_UEBERGANG;
/** Kartenabstand der geschlossenen Decke: rund 5 Karten je m², damit die ausfransenden Felder lückenlos überlappen. */
export const DECKE_RASTER = 0.45;

/** D366: Bäume aus der Prop-Liste mit ihrem sichtbaren Kronenradius (Grundradius × Instanzskalierung). */
export function streuBaeume(props: readonly { art: string; position: readonly number[]; skalierung: number }[]): StreuBaum[] {
  return props.filter(p => p.art === 'laubbaum' || p.art === 'nadelbaum').map(p => ({
    x: p.position[0], z: p.position[2], nadel: p.art === 'nadelbaum',
    krone: KRONE_RADIUS[p.art === 'nadelbaum' ? 'nadel' : 'laub'] * p.skalierung,
  }));
}

/** Bäume aus der eigenen 8-m-Zelle und ihren acht Nachbarzellen. */
export type BaumRaster = Map<number, Map<number, StreuBaum[]>> & {
  /** Nur die Wildwuchsprobe hat neben der Streu auch getretene Pfade. */
  hauswiese?: (x:number,z:number) => boolean;
  wechsel?: (x:number,z:number) => boolean;
  brache?: Brachensaum;
  saatBereit?: boolean;
  dickicht?: (x:number,z:number) => boolean;
};

export function kronenlicht(raster: BaumRaster,x:number,z:number) {
  const nachbarn=raster.get(Math.floor(x/8))?.get(Math.floor(z/8));
  return nachbarn ? restlicht(nachbarn,x,z) : 1;
}

export function baumRaster(baeume: readonly StreuBaum[], raster: BaumRaster = new Map()): BaumRaster {
  // Die Schleifenreihenfolge bewahrt bei gleichem Kronenrand die bisherige Baumwahl.
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    for (const b of baeume) {
      const ix = Math.floor(b.x / 8) - dx, iz = Math.floor(b.z / 8) - dz;
      let spalte = raster.get(ix);
      if (!spalte) { spalte = new Map(); raster.set(ix, spalte); }
      const liste = spalte.get(iz);
      if (liste) liste.push(b); else spalte.set(iz, [b]);
    }
  }
  return raster;
}

/** Nächster Kronenrand in derselben Nachbarschaft wie bei der Aussaat. Für die
 * Streudecke zählen nur Kronen innerhalb ihres weichen Übergangs. */
export function naechsteKrone(raster: BaumRaster, x: number, z: number, nurDeckung = false): { rand: number; nadel: boolean } | null {
  const liste = raster.get(Math.floor(x / 8))?.get(Math.floor(z / 8));
  if (!liste) return null;
  const breite = streuBreite(raster.brache);
  const suche = WILDWUCHS_AN ? breite / 2 : KRONE_UEBERGANG;
  let besterRand = nurDeckung ? breite / 2 : Infinity;
  let baum: StreuBaum | undefined;
  for (const b of liste) {
    const dx = b.x - x, dz = b.z - z;
    // Ein Quadrat um die Krone genügt zum Ausschluss. Der genaue Abstand
    // verwendet weiterhin hypot, auch bei überlappenden Kronen.
    if (nurDeckung && (Math.abs(dx) > b.krone + suche || Math.abs(dz) > b.krone + suche)) continue;
    const rand = Math.hypot(dx, dz) - b.krone;
    if (rand < besterRand) { besterRand = rand; baum = b; }
  }
  return baum ? { rand: besterRand, nadel: baum.nadel } : null;
}

/** Deckung der Kronendecke an einem Punkt: 1 unter der Krone, über `KRONE_UEBERGANG` am Rand auf 0 (geglättet). */
export function kronenDeckung(rand: number): number {
  const t = Math.min(1, Math.max(0, (KRONE_UEBERGANG / 2 - rand) / KRONE_UEBERGANG));
  return t * t * (3 - 2 * t);
}

/** Wind und Bodentaschen verteilen das Falllaub im Übergang ungleichmäßig.
 * Im Kronenkern bleibt die ganze Decke, am Außenrand läuft der Versatz aus.
 * Inseln und Decke teilen dieselbe ortsfeste Grenze. */
export function streuDeckung(rand: number, x: number, z: number, brache?: Brachensaum): number {
  const breite = streuBreite(brache);
  if (!brache || Math.abs(rand) >= breite / 2) return kronenDeckung(rand);
  const u = 2 * rand / breite;
  const versatz = .65 * haeufung(x, z, 1.9) + .35 * haeufung(x, z, .65);
  const ort = rand + (2 * versatz - 1) * (1 - u * u) * wild.farbe3.verwehungM;
  return kronenDeckung(ort * (KRONE_UEBERGANG / breite));
}

type StreuKarte = { art: number; matrix: THREE.Matrix4 };
type StreuFeld = { x0: number; x1: number; z0: number; z1: number; zellen: (StreuKarte | null | undefined)[] };
export interface StreuCache { inseln?: StreuFeld; kronen?: StreuFeld }

function neuesStreufeld(x0: number, x1: number, z0: number, z1: number): StreuFeld {
  return { x0, x1, z0, z1, zellen: new Array((x1 - x0 + 1) * (z1 - z0 + 1)) };
}

/** Beim Abgehen der Zelle gleich den Treffer des Vorfensters übernehmen.
 * null = geprüft und leer, undefined = erstmals erreicht. */
function alteStreuzelle(feld: StreuFeld | undefined, x: number, z: number) {
  if (!feld || x < feld.x0 || x > feld.x1 || z < feld.z0 || z > feld.z1) return undefined;
  return feld.zellen[(x - feld.x0) * (feld.z1 - feld.z0 + 1) + z - feld.z0];
}

/** Unter Kronen neben dem Weg bleibt Streu liegen, am betretenen Rand vereinzelt sie.
 * Die Karten reichen bis 0,85 m über ihren Mittelpunkt hinaus. Zentrum, Wegende
 * und Lage der Büschel beziehen sich auf denselben Streckenindex wie das Gras. */
export function wegstreuStandort(
  wegkante: (x: number, z: number) => number, wassertiefe: (x: number, z: number) => number,
  hofrahmen?: THREE.Vector4,
) {
  return (x: number, z: number): boolean => {
    // Der von Hand ausgestattete Hof behält seine Streu im gesamten sichtbaren Ring.
    // In den äußeren fünf Metern mischen sich die Saaten ohne eine neue gerade Kante.
    if (hofrahmen) {
      const rand = Math.max(hofrahmen.x - x, x - hofrahmen.z, hofrahmen.y - z, z - hofrahmen.w);
      if (rand < 45 || (rand < 50 && haeufung(x, z, 2.4) > (rand - 45) / 5)) return true;
    }
    if (wassertiefe(x, z) > .02) return false;
    const rand = wegkante(x, z);
    if (rand >= 2.6) return true;
    if (rand < .18) return false;
    const nest = haeufung(x, z, 1.9);
    const deckung = THREE.MathUtils.smoothstep(rand + (nest - .5) * .68, .18, 2.25);
    return zellHash(Math.floor(x * 31), Math.floor(z * 31), 551) / 0x100000000 < deckung;
  };
}

/** Wanderndes Streufeld. Zwischen zwei Rückgaben werden höchstens 64 Zellen (Wildwuchs 16)
 * besucht. Alte Anzeige und gemeinsamer Cache bleiben bis zum Abschluss gültig. */
export function* streuMatrizenSchritte(
  mx: number, mz: number, radius: number,
  hoeheAn: (x: number, z: number) => number, biomAn: (x: number, z: number) => Biom,
  /** D362/D366: Bäume legen unter ihrer Krone eine geschlossene Decke ihrer Art (Laub oder Nadel). */
  baeume?: BaumRaster, cache?: StreuCache, standort?: (x: number, z: number) => boolean,
): Generator<void, THREE.Matrix4[][]> {
  const kacheln: THREE.Matrix4[][] = [[], [], [], []];
  const schritt = baeume?.brache ? 16 : 64;
  const z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), q = new THREE.Quaternion(), dreh = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3();
  const x0 = Math.floor(mx - radius), x1 = Math.ceil(mx + radius), z0 = Math.floor(mz - radius), z1 = Math.ceil(mz + radius);
  const lege = (x: number, zz: number, art: number, wurf: () => number) => {
    const e = 0.4;
    n.set(hoeheAn(x - e, zz) - hoeheAn(x + e, zz), 2 * e, hoeheAn(x, zz - e) - hoeheAn(x, zz + e)).normalize();
    q.setFromUnitVectors(z, n);
    dreh.setFromAxisAngle(z, wurf() * Math.PI * 2);
    const kante = 0.9 + 0.2 * wurf();          // 0,9–1,1 m: die Grössen im Feld bleiben echt
    p.set(x, hoeheAn(x, zz) + 0.015, zz);
    // D1724 übernimmt das Seitenverhältnis der Karte. Ohne Probe bleibt die alte Streuung je Achse.
    if (baeume?.brache) s.setScalar(kante);
    else s.set(kante * (0.8 + 0.45 * wurf()), kante * (0.75 + 0.3 * wurf()), 1);
    const matrix = new THREE.Matrix4().compose(p, q.multiply(dreh), s);
    kacheln[art].push(matrix);
    return { art, matrix };
  };
  const imKreis = (x: number, zz: number) => (x - mx) ** 2 + (zz - mz) ** 2 <= radius * radius;

  // 1. Inseln (D361) — nur ausserhalb der Kronen; auf Wiese und Acker dort gar nichts (D363/D366).
  const alteInseln = cache?.inseln, alteKronen = cache?.kronen;
  const inseln = cache && neuesStreufeld(x0, x1, z0, z1);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const index = (ix - x0) * (z1 - z0 + 1) + iz - z0;
    if (index && index % schritt === 0) yield;
    const alt = alteStreuzelle(alteInseln, ix, iz);
    if (inseln && alt !== undefined) {
      inseln.zellen[index] = alt;
      if (alt && imKreis(alt.matrix.elements[12], alt.matrix.elements[14])) kacheln[alt.art].push(alt.matrix);
      continue;
    }
    let h = zellHash(ix, iz, 361);
    const wurf = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
    const x = ix + wurf(), zz = iz + wurf();
    if (!imKreis(x, zz)) continue;
    if (inseln) inseln.zellen[index] = null;
    const biom = biomAn(x, zz), regel = STREU[biom];
    if (!regel || (regel.nurUnterBaum && baeume)) continue;
    const krone = baeume ? naechsteKrone(baeume, x, zz, true) : null;
    // Was die Decke trägt, tragen die Inseln nicht noch einmal: nur der Rest neben der Deckung.
    const frei = 1 - (krone ? streuDeckung(krone.rand, x, zz, baeume?.brache) : 0);
    const insel = 0.65 * haeufung(x, zz, 9) + 0.35 * haeufung(x, zz, 3);
    const inselAnteil = Math.min(1, Math.max(0, (insel - 0.32) * 2.6));
    if (wurf() > Math.min(0.95, regel.p * (baeume ? 0.6 : 1)) * inselAnteil * frei) continue;
    if (standort && !standort(x, zz)) continue;
    const art = regel.arten[Math.floor(wurf() * regel.arten.length) % regel.arten.length];
    if (LAUB_NUR_AM_BAUM && baeume && art !== KIES) {
      // D1092: Der Wind trägt Laub und Zweige nur wenige Meter über den Kronenrand. Auf offener Wiese lagen sie als braune
      // Flecken wie Aufkleber. Zwischen Waldbäumen bleibt ein Rest, auf Lichtungen nichts.
      const rand = naechsteKrone(baeume, x, zz)?.rand ?? Infinity;
      if (wurf() >= Math.max(biom === 'wald' && rand < 8 ? .35 : 0, 1 - THREE.MathUtils.smoothstep(rand, .8, 5.5))) continue;
    }
    const karte = lege(x, zz, art, wurf);
    if (inseln) inseln.zellen[index] = karte;
  }

  // 2. Geschlossene Decke unter den Kronen (D366): Laub unter Laubbäumen, Nadeln unter Nadelbäumen, wenige Zweige.
  let kronen: StreuFeld | undefined;
  if (baeume) {
    yield;
    const g0x = Math.floor((mx - radius) / DECKE_RASTER), g1x = Math.ceil((mx + radius) / DECKE_RASTER);
    const g0z = Math.floor((mz - radius) / DECKE_RASTER), g1z = Math.ceil((mz + radius) / DECKE_RASTER);
    kronen = cache && neuesStreufeld(g0x, g1x, g0z, g1z);
    for (let gx = g0x; gx <= g1x; gx++) for (let gz = g0z; gz <= g1z; gz++) {
      const index = (gx - g0x) * (g1z - g0z + 1) + gz - g0z;
      if (index && index % schritt === 0) yield;
      const alt = alteStreuzelle(alteKronen, gx, gz);
      if (kronen && alt !== undefined) {
        kronen.zellen[index] = alt;
        if (alt && imKreis(alt.matrix.elements[12], alt.matrix.elements[14])) kacheln[alt.art].push(alt.matrix);
        continue;
      }
      let h = zellHash(gx, gz, 366);
      const wurf = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
      // Leicht gerüttelt (±0,1 m), sonst liest die Decke als Raster.
      const x = (gx + 0.5) * DECKE_RASTER + (wurf() - 0.5) * 0.2, zz = (gz + 0.5) * DECKE_RASTER + (wurf() - 0.5) * 0.2;
      if (!imKreis(x, zz)) continue;
      if (kronen) kronen.zellen[index] = null;
      const krone = naechsteKrone(baeume, x, zz, true);
      if (!krone || wurf() >= streuDeckung(krone.rand, x, zz, baeume.brache)) continue;
      if (!STREU[biomAn(x, zz)]) continue;
      if (standort && !standort(x, zz)) continue;
      const karte = lege(x, zz, wurf() < 0.08 ? ZWEIGE : krone.nadel ? NADEL : LAUB, wurf);
      if (kronen) kronen.zellen[index] = karte;
    }
  }
  if (cache) {
    cache.inseln = inseln;
    if (kronen) cache.kronen = kronen;
  }
  return kacheln;
}

/** Sofortige Auswertung für den Aufbau am Start und die deterministischen Weltprüfungen. */
export function streuMatrizen(...eingabe: Parameters<typeof streuMatrizenSchritte>): THREE.Matrix4[][] {
  const lauf = streuMatrizenSchritte(...eingabe);
  let stand = lauf.next();
  while (!stand.done) stand = lauf.next();
  return stand.value;
}
