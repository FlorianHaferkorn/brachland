/**
 * BRACHLAND — Wo steht Wasser, und wie tief?
 *
 * Gebraucht für das Waten: Die Figur muss jedes Bild wissen, ob sie im Bach steht.
 *
 * **Warum nicht das Biom-Raster?** Weil es die Frage nicht beantworten kann. Eine
 * Rasterzelle ist 15,6 m breit, ein Bach 4 m. Die Zelle ist entweder ganz Wasser
 * oder gar nicht — im Spiel wäre das ein 15 m breiter Streifen Watgebiet um einen
 * 4 m breiten Bach. Genau an dieser Verwechslung ist der erste Anlauf von
 * `tools/wassercheck.ts` gescheitert.
 *
 * Stattdessen exakt gegen die OSM-Linien, aus denen auch die Wassergeometrie
 * gebaut wird. Damit ist die Wasserlinie im Bild dieselbe wie die im Spiel.
 *
 * Die Kosten trägt ein Bucket-Raster: 9.500 Segmente in 32-m-Zellen, je Abfrage
 * neun Zellen. Ein Ganz-Feld-Raster wäre die naheliegende Alternative gewesen und
 * hätte bei brauchbarer Auflösung mehrere MB gekostet — für eine Information, die
 * auf 39 km Bachlauf verteilt fast überall „nein" lautet.
 */
import { BETT_QUER } from './echt.js';
import type { Weltdaten } from './osm.js';
import { MASSSTAB } from './terrain.js';

/**
 * Wassertiefe in der Bachmitte, je OSM-Art.
 *
 * Hüfthoch, nicht schwimmtief: Das Œntal führt Gebirgsbäche. Die Zahl ist eine
 * Setzung — OSM liefert keine Tiefen — und sie ist so gewählt, dass Waten spürbar
 * ist, ohne dass man ertrinkt.
 */
const TIEFE: Record<string, number> = { river: 1.6, stream: 0.85, ditch: 0.45 };
const TIEFE_STANDARD = 0.6;
export const gewaesserTiefe = (art: string): number => TIEFE[art] ?? TIEFE_STANDARD;

/**
 * Tiefe stehender Gewässer in der Mitte.
 *
 * Ein Weiher von 60 m Durchmesser ist in dieser Landschaft ein Löschteich oder ein
 * aufgestauter Bachabschnitt — zwei bis drei Meter. Tief genug zum Schwimmen, und
 * das ist der Punkt: **Diese Flächen waren bisher gar kein Wasser.**
 */
const TIEFE_STEHEND = 2.4;
/** Uferzone: Über diese Breite steigt die Tiefe von 0 auf voll. */
export const TEICH_UFER = 7;

/**
 * Nasser Uferstreifen (D239): Über diese Breite jenseits der Wasserlinie fällt die
 * Nässe von 1 auf 0. Im Blender-Render des Stauwehrs ist der Uferboden dunkel und
 * glänzt; im Spiel stand die Wiese trocken bis an die Wasserkante (H-156c).
 */
const NASS_BAND = BETT_QUER ? 1.2 : 3;
// D263: Mit dem Querbett (`?bett=1`) steigt die Böschung 0,6 m je Meter — drei Meter nasser Boden
// stünden dort bis 1,8 m über dem Spiegel und läsen wieder als dunkler Keil. 1,2 m ≈ 0,7 m Höhe.

/** Kantenlänge einer Bucket-Zelle. Deutlich größer als jede Gewässerbreite. */
const BUCKET = 32;
const KEINE_TEICHE: readonly number[] = [];

interface Segment { ax: number; az: number; bx: number; bz: number; halbe: number; tiefe: number }

export type Stillgewaesser = { punkte: [number, number][]; tiefe: number; spiegel?: number };

export interface Wasserfeld {
  /**
   * Wassertiefe an einem Punkt in Metern. 0 heißt trocken.
   *
   * Der Verlauf ist quer zum Lauf glockenförmig: am Ufer 0, in der Mitte voll.
   * Eine Stufenkante würde sich beim Hineingehen anfühlen, als fiele man in ein
   * Loch — und sie stimmte auch nicht mit der Färbung der Wassergeometrie überein,
   * die denselben Querverlauf benutzt.
   */
  tiefeAn(x: number, z: number, seegrund?: (x: number, z: number) => number): number;
  /**
   * Nässe des Bodens, 0 trocken bis 1 an und unter der Wasserlinie (D239). Fällt
   * über `NASS_BAND` Meter jenseits des Ufers quadratisch ab — der Boden saugt nahe
   * am Wasser am meisten.
   */
  nasseAn(x: number, z: number): number;
  /**
   * Nächster Bachabschnitt innerhalb `halbe + rand` (D263, Querbett in `lod.ts`): der nächste Punkt
   * auf der Mittellinie, die Querrichtung (Einheitsnormale des Abschnitts) und die halbe Breite.
   * `null` ausserhalb. Nur Linien, keine Teiche — ein Weiher liegt ohnehin waagerecht.
   */
  querAn(x: number, z: number, rand: number): { mx: number; mz: number; nx: number; nz: number; halbe: number; abstand: number } | null;
  /** Nur zur Kontrolle in Werkzeugen. */
  segmente: number;
  /** Stehende Gewässer als Polygonzüge in Weltkoordinaten — für die Wasserfläche. */
  teiche: Stillgewaesser[];
}

/** Liegt ein Punkt in einem Polygon? Strahlverfahren, ungerade Zahl an Schnitten. */
function imPolygon(px: number, pz: number, p: readonly [number, number][]): boolean {
  let drin = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) drin = !drin;
  }
  return drin;
}

/** Kürzester Abstand zum Rand eines Polygons. */
export function randAbstand(px: number, pz: number, p: readonly [number, number][]): number {
  let best = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const s: Segment = { ax: p[j][0], az: p[j][1], bx: p[i][0], bz: p[i][1], halbe: 0, tiefe: 0 };
    best = Math.min(best, abstandQ(px, pz, s));
  }
  return Math.sqrt(best);
}

/** Abstand eines Punktes zu einer Strecke, im Quadrat (spart die Wurzel). */
function abstandQ(px: number, pz: number, s: Segment): number {
  const dx = s.bx - s.ax, dz = s.bz - s.az;
  const lq = dx * dx + dz * dz;
  const t = lq > 0 ? Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / lq)) : 0;
  const qx = s.ax + dx * t - px, qz = s.az + dz * t - pz;
  return qx * qx + qz * qz;
}

export function baueWasserfeld(
  welt: Weltdaten, breiteMeter: number, tiefeMeter: number,
): Wasserfeld {
  const [sued, west, nord, ost] = welt.bbox;
  const zuWelt = (lat: number, lon: number): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * tiefeMeter,
  ];

  const eimer = new Map<number, Segment[]>();
  const schluessel = (cx: number, cz: number) => cx * 100_000 + cz;
  let anzahl = 0;

  /**
   * Stehende Gewässer.
   *
   * **Sie waren bisher gar nicht da.** `baueGewaesser` liest nur `welt.linien`, und
   * die enthalten Bäche. Die elf `natural=water`-Flächen der Region — Weiher bis
   * 62 × 71 m — standen im Biom-Raster, hatten aber keine Wasserfläche, keine
   * Tiefe und keinen Effekt. Sie waren Wiese mit blauer Rastermarkierung.
   *
   * Das ist auch der Grund, warum die erste Aussage „Schwimmen hat hier keinen
   * Ort" falsch war: Sie stützte sich auf eine Messung, die nur Linien kannte.
   */
  const teiche: Stillgewaesser[] = [];
  /** Umriss je Teich, um `NASS_BAND` erweitert — erspart `randAbstand` für fast jeden Punkt. */
  const teichRahmen: [number, number, number, number][] = [];
  // `?? []` statt Pflichtfeld: Eine ältere Weltdatei ohne `flaechen` soll ohne
  // Weiher laufen, nicht abstürzen — dieselbe Haltung wie beim Spielstand.
  const teichEimer = new Map<number, number[]>();
  for (const f of welt.flaechen ?? []) {
    if (f.biom !== 'wasser') continue;
    const punkte = f.punkte.map(p => zuWelt(p[0], p[1]));
    if (punkte.length < 4) continue;
    teiche.push({ punkte, tiefe: TIEFE_STEHEND });
    const xs = punkte.map(p => p[0]), zs = punkte.map(p => p[1]);
    teichRahmen.push([Math.min(...xs) - NASS_BAND, Math.min(...zs) - NASS_BAND,
                      Math.max(...xs) + NASS_BAND, Math.max(...zs) + NASS_BAND]);
    const i = teiche.length-1, r = teichRahmen[i];
    for (let cx=Math.floor(r[0]/BUCKET); cx<=Math.floor(r[2]/BUCKET); cx++)
      for (let cz=Math.floor(r[1]/BUCKET); cz<=Math.floor(r[3]/BUCKET); cz++) {
        const id = schluessel(cx,cz), liste = teichEimer.get(id);
        if (liste) liste.push(i); else teichEimer.set(id,[i]);
      }
  }

  for (const linie of welt.linien) {
    // Dieselbe halbe Breite wie in `baueGewaesser` — sonst liegt die Wasserlinie
    // im Bild woanders als die im Spiel.
    const halbe = linie.breite / (2 * MASSSTAB.stauchung);
    const tiefe = gewaesserTiefe(linie.art);
    for (let k = 0; k < linie.punkte.length - 1; k++) {
      const [ax, az] = zuWelt(...linie.punkte[k]);
      const [bx, bz] = zuWelt(...linie.punkte[k + 1]);
      const s: Segment = { ax, az, bx, bz, halbe, tiefe };
      anzahl++;
      // In alle Zellen eintragen, die das Segment berührt — die Abfrage schaut
      // nur in die Zelle des Punktes und ihre acht Nachbarn.
      const cx0 = Math.floor(Math.min(ax, bx) / BUCKET), cx1 = Math.floor(Math.max(ax, bx) / BUCKET);
      const cz0 = Math.floor(Math.min(az, bz) / BUCKET), cz1 = Math.floor(Math.max(az, bz) / BUCKET);
      for (let cx = cx0; cx <= cx1; cx++)
        for (let cz = cz0; cz <= cz1; cz++) {
          const k2 = schluessel(cx, cz);
          const liste = eimer.get(k2);
          if (liste) liste.push(s); else eimer.set(k2, [s]);
        }
    }
  }

  // Höhenfeld, Gras und Fußkontakt fragen dieselbe Rasterzelle oft unmittelbar
  // nacheinander ab. Bei Gleichstand zählt die bisherige Nachbarreihenfolge.
  let letztesX = NaN, letztesZ = NaN;
  const umfeld: Segment[] = [];
  const gesehen = new Set<Segment>();
  function segmenteBei(cx: number, cz: number): readonly Segment[] {
    if (cx === letztesX && cz === letztesZ) return umfeld;
    letztesX = cx; letztesZ = cz;
    umfeld.length = 0;
    gesehen.clear();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const liste = eimer.get(schluessel(cx + a, cz + b));
      if (!liste) continue;
      for (const s of liste) if (!gesehen.has(s)) { gesehen.add(s); umfeld.push(s); }
    }
    return umfeld;
  }

  return {
    segmente: anzahl,
    teiche,
    tiefeAn(x: number, z: number, seegrund?: (x: number, z: number) => number): number {
      const cx = Math.floor(x / BUCKET), cz = Math.floor(z / BUCKET);
      let beste = 0;

      // Das vorhandene, um das Nässeband erweiterte Rechteck ist ein sicherer
      // Vorfilter: ausserhalb kann kein Punkt im Teichpolygon liegen. Das spart
      // teure Polygonpruefungen bei den vielen Geländehöhen-Abfragen.
      for (const i of teichEimer.get(schluessel(Math.floor(x/BUCKET), Math.floor(z/BUCKET))) ?? KEINE_TEICHE) {
        const r = teichRahmen[i];
        if (x < r[0] || z < r[1] || x > r[2] || z > r[3]) continue;
        const t = teiche[i];
        if (!imPolygon(x, z, t.punkte)) continue;
        // Mit gebautem Seegrund ist die Wassertiefe der Abstand zum gemeinsamen Pegel.
        // Der erste Geländeaufbau nutzt zunächst den weichen Querschnitt zum Aushöhlen.
        const tiefe = seegrund && t.spiegel !== undefined ? t.spiegel - seegrund(x,z)
          : t.tiefe * Math.sqrt(Math.min(1, randAbstand(x,z,t.punkte) / TEICH_UFER));
        beste = Math.max(beste,tiefe);
      }
      for (const s of segmenteBei(cx, cz)) {
        const dq = abstandQ(x, z, s);
        if (dq >= s.halbe * s.halbe) continue;
        const t = 1 - Math.sqrt(dq) / s.halbe;
        beste = Math.max(beste, s.tiefe * Math.sqrt(t));
      }
      return beste;
    },
    querAn(x: number, z: number, rand: number) {
      const cx = Math.floor(x / BUCKET), cz = Math.floor(z / BUCKET);
      let best: Segment | null = null, bestQ = Infinity;
      for (const s of segmenteBei(cx, cz)) {
        const dq = abstandQ(x, z, s);
        const grenze = s.halbe + rand;
        if (dq < grenze * grenze && dq < bestQ) { best = s; bestQ = dq; }
      }
      if (!best) return null;
      const dx = best.bx - best.ax, dz = best.bz - best.az;
      const lq = dx * dx + dz * dz;
      if (lq <= 0) return null;
      const t = Math.max(0, Math.min(1, ((x - best.ax) * dx + (z - best.az) * dz) / lq));
      const l = Math.sqrt(lq);
      return { mx: best.ax + dx * t, mz: best.az + dz * t, nx: -dz / l, nz: dx / l, halbe: best.halbe, abstand: Math.sqrt(bestQ) };
    },
    nasseAn(x: number, z: number): number {
      // Kürzester Abstand jenseits der Wasserlinie; <= 0 heisst im Wasser.
      let abstand = NASS_BAND;
      for (const i of teichEimer.get(schluessel(Math.floor(x/BUCKET), Math.floor(z/BUCKET))) ?? KEINE_TEICHE) {
        const r = teichRahmen[i];
        if (x < r[0] || z < r[1] || x > r[2] || z > r[3]) continue;
        const p = teiche[i].punkte;
        abstand = Math.min(abstand, imPolygon(x, z, p) ? 0 : randAbstand(x, z, p));
      }
      const cx = Math.floor(x / BUCKET), cz = Math.floor(z / BUCKET);
      if (abstand > 0) for (const s of segmenteBei(cx, cz)) {
        abstand = Math.min(abstand, Math.sqrt(abstandQ(x, z, s)) - s.halbe);
      }
      if (abstand >= NASS_BAND) return 0;
      const t = 1 - Math.max(0, abstand) / NASS_BAND;
      return t * t;
    },
  };
}
