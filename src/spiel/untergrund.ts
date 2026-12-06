/**
 * BRACHLAND — Untergrund an einer Stelle (D579): Gras, Laub, Erde, Schlamm, Kies/Schotter, Asphalt/Beton, Holz,
 * Stein, flaches und tiefes Wasser, Schnee. Renderfrei (kein three.js), damit `tests/bodenwirkung.test.ts` es ohne
 * Szene prüft; die Szene reicht die Weltquellen herein (`Bodenwirkung.tsx`).
 *
 * Woher die Klasse kommt, in dieser Reihenfolge (Zuordnungen in `content/bodenwirkung.json` `untergrund`):
 *  1. **Wasser** — `HoehenFeld.wasserTiefe` (`world/lod.ts`, Bachsegmente und Weiher aus `world/wasserfeld.ts`):
 *     ab `flachAb` flaches Wasser, ab `tiefAb` (= Waten, `WATEN_AB`) tiefes.
 *  2. **Haus** — Grundriss aus `Weltdaten.gebaeude[].punkte`, Klasse nach `hausnutzung.zustand`.
 *  3. **Weg** — `Weltdaten.wege[]`: OSM `surface` (`quelle.oberflaeche`), sonst `highway` (`art`); Breite wie
 *     `world/osm.ts` `fahrbahnbreite`. Aufgebrochener Asphalt (`world/strassenbrache.ts` `strassenaufbruch`, D540/D549)
 *     zeigt das Schotterbett; auf losen Feldwegen die Grasnarbe zwischen den Spuren (`feldwegNarbe`, D554).
 *  4. **Schnee** — Quelle `schnee(x, z)`; die Welt hat heute keine (kein Winter, keine Schneedecke): offen.
 *  5. **Biom** — `HoehenFeld.biom` (`world/osm.ts` `BIOME`).
 *  6. **Nässe** — `HoehenFeld.nass` (Uferboden, D239): weicher Boden wird nass (Abdruck) oder zu Schlamm.
 *
 * Billig genug für jeden Schritt: Wege liegen in einem 32-m-Raster (wie `world/props.ts` `wegTest`), Häuser in
 * einem 32-m-Raster über ihre Hüllrechtecke, und jede Abfrage landet in einem Zwischenspeicher je Zelle
 * (`zelle` m, höchstens `zellenMax` Zellen, dann geleert).
 */
import type { Bodenwirkung, Untergrundklasse } from '../data/schema.js';
import { feldwegNarbe, strassenaufbruch } from '../world/strassenbrache.js';

export type { Untergrundklasse };

/** Ein Weg, wie ihn `Weltdaten.wege` trägt — Punkte in [lat, lon]. */
export interface WegQuelle {
  art: string; punkte: readonly (readonly [number, number])[]; breite: number;
  quelle?: { oberflaeche?: string; gemesseneBreite?: number };
}
export interface HausQuelle {
  punkte: readonly (readonly [number, number])[];
  hausnutzung?: { zustand: 'ruine' | 'verwachsen' | 'instandgesetzt' };
}
/** Was die Welt bereitstellt; alles in Spielmetern (x, z). */
export interface Untergrundquellen {
  biom: (x: number, z: number) => string;
  wasserTiefe: (x: number, z: number) => number;
  nass?: (x: number, z: number) => number;
  /** Wege und Häuser in Weltkoordinaten (lat/lon) mit der Umrechnung der Region. */
  welt?: { bbox: readonly [number, number, number, number]; wege: readonly WegQuelle[]; gebaeude?: readonly HausQuelle[] };
  breiteMeter?: number; tiefeMeter?: number;
  /** Schneedecke 0…1. Heute ohne Quelle. */
  schnee?: (x: number, z: number) => number;
  /** Aufbruch des Asphalts ist nur dort, wo die Welt ihn zeigt (`randbewuchs`/Brache). */
  aufbruch?: boolean;
}
export interface Bodenprobe {
  klasse: Untergrundklasse;
  /** Nasser weicher Boden (Abdruck bleibt). */
  nass: boolean;
  /** Woher die Klasse kam — für Messung und Test. */
  herkunft: 'wasser' | 'haus' | 'weg' | 'schnee' | 'biom';
}

type Werte = Bodenwirkung['untergrund'];
const RASTER = 32;

interface Segment { ax: number; az: number; bx: number; bz: number; halb: number; klasse: Untergrundklasse; asphalt: boolean; locker: boolean }
interface Grundriss { minX: number; maxX: number; minZ: number; maxZ: number; p: Float64Array; klasse: Untergrundklasse }

/** Klasse eines Wegs aus OSM `surface`, sonst `highway`. */
export function wegKlasse(w: Pick<WegQuelle, 'art' | 'quelle'>, d: Werte): Untergrundklasse {
  const o = w.quelle?.oberflaeche;
  return (o && d.wegOberflaeche[o]) || d.wegart[w.art] || d.wegStandard;
}

function zurAchse(s: Segment, x: number, z: number): number {
  const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2)) : 0;
  return Math.hypot(x - s.ax - t * dx, z - s.az - t * dz);
}

function innen(p: Float64Array, x: number, z: number): boolean {
  let drin = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) drin = !drin;
  }
  return drin;
}

/** Die Abfrage selbst; `untergrund(x, z)` liefert die Klasse, `probe(x, z)` auch Nässe und Herkunft. */
export function baueUntergrund(q: Untergrundquellen, d: Werte) {
  const segmente: Segment[] = [];
  const eimer = new Map<number, number[]>();
  const hausEimer = new Map<number, Grundriss[]>();
  const schluessel = (cx: number, cz: number) => (cx + 32768) * 65536 + (cz + 32768);
  if (q.welt && q.breiteMeter && q.tiefeMeter) {
    const [sued, west, nord, ost] = q.welt.bbox, B = q.breiteMeter, T = q.tiefeMeter;
    const xy = ([lat, lon]: readonly [number, number]): [number, number] =>
      [((lon - west) / (ost - west) - 0.5) * B, ((nord - lat) / (nord - sued) - 0.5) * T];
    for (const w of q.welt.wege) {
      const breite = w.quelle?.gemesseneBreite && w.quelle.gemesseneBreite > 0 ? w.quelle.gemesseneBreite : w.breite;
      const klasse = wegKlasse(w, d);
      const p = w.punkte.map(xy);
      for (let k = 0; k < p.length - 1; k++) {
        const s: Segment = { ax: p[k][0], az: p[k][1], bx: p[k + 1][0], bz: p[k + 1][1], halb: breite / 2, klasse,
          asphalt: klasse === 'asphalt', locker: w.art === 'track' && (klasse === 'erde' || klasse === 'kies') };
        const i = segmente.push(s) - 1;
        for (let cx = Math.floor((Math.min(s.ax, s.bx) - s.halb) / RASTER); cx <= Math.floor((Math.max(s.ax, s.bx) + s.halb) / RASTER); cx++)
          for (let cz = Math.floor((Math.min(s.az, s.bz) - s.halb) / RASTER); cz <= Math.floor((Math.max(s.az, s.bz) + s.halb) / RASTER); cz++) {
            const k2 = schluessel(cx, cz);
            let l = eimer.get(k2); if (!l) eimer.set(k2, l = []); l.push(i);
          }
      }
    }
    for (const g of q.welt.gebaeude ?? []) {
      if (g.punkte.length < 3) continue;
      const p = new Float64Array(g.punkte.length * 2);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      g.punkte.forEach((pt, i) => {
        const [x, z] = xy(pt); p[i * 2] = x; p[i * 2 + 1] = z;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      });
      const r: Grundriss = { minX, maxX, minZ, maxZ, p, klasse: d.haus[g.hausnutzung?.zustand ?? 'ohne'] };
      for (let cx = Math.floor(minX / RASTER); cx <= Math.floor(maxX / RASTER); cx++)
        for (let cz = Math.floor(minZ / RASTER); cz <= Math.floor(maxZ / RASTER); cz++) {
          const k2 = schluessel(cx, cz);
          let l = hausEimer.get(k2); if (!l) hausEimer.set(k2, l = []); l.push(r);
        }
    }
  }

  const rechne = (x: number, z: number): Bodenprobe => {
    const tiefe = q.wasserTiefe(x, z);
    if (tiefe >= d.wasser.tiefAb) return { klasse: 'wasser-tief', nass: true, herkunft: 'wasser' };
    if (tiefe >= d.wasser.flachAb) return { klasse: 'wasser-flach', nass: true, herkunft: 'wasser' };
    const zelle = schluessel(Math.floor(x / RASTER), Math.floor(z / RASTER));
    for (const h of hausEimer.get(zelle) ?? [])
      if (x >= h.minX && x <= h.maxX && z >= h.minZ && z <= h.maxZ && innen(h.p, x, z))
        return { klasse: h.klasse, nass: false, herkunft: 'haus' };
    const nass = q.nass?.(x, z) ?? 0;
    let weg: Segment | undefined, quer = 0;
    for (const i of eimer.get(zelle) ?? []) {
      const s = segmente[i], a = zurAchse(s, x, z);
      if (a < s.halb && (!weg || a / s.halb < quer)) { weg = s; quer = a / s.halb; }
    }
    if (weg) {
      let klasse = weg.klasse;
      if (weg.asphalt && q.aufbruch && strassenaufbruch(x, z, quer) > d.aufbruchAb) klasse = d.aufbruchKlasse;
      else if (weg.locker && feldwegNarbe(x, z) > d.narbeAb && quer < 0.35) klasse = 'gras';
      return mitNaesse(klasse, nass, 'weg');
    }
    if ((q.schnee?.(x, z) ?? 0) > 0.5) return { klasse: 'schnee', nass: false, herkunft: 'schnee' };
    return mitNaesse(d.biom[q.biom(x, z)] ?? 'gras', nass, 'biom');
  };
  const mitNaesse = (klasse: Untergrundklasse, nass: number, herkunft: Bodenprobe['herkunft']): Bodenprobe => {
    const weich = d.nass.weich.includes(klasse);
    if (weich && nass >= d.nass.schlammAb) return { klasse: 'schlamm', nass: true, herkunft };
    return { klasse, nass: (weich || klasse === 'schlamm') && nass >= d.nass.nassAb, herkunft };
  };

  const speicher = new Map<number, Bodenprobe>();
  let treffer = 0, fehl = 0;
  const probe = (x: number, z: number): Bodenprobe => {
    const k = schluessel(Math.floor(x / d.zelle), Math.floor(z / d.zelle));
    const alt = speicher.get(k);
    if (alt) { treffer++; return alt; }
    fehl++;
    if (speicher.size >= d.zellenMax) speicher.clear();
    const neu = rechne(x, z);
    speicher.set(k, neu);
    return neu;
  };
  return {
    probe,
    untergrund: (x: number, z: number): Untergrundklasse => probe(x, z).klasse,
    /** Ohne Zwischenspeicher — für Tests. */
    rechne,
    statistik: () => ({ treffer, fehl, zellen: speicher.size, segmente: segmente.length }),
  };
}
export type Untergrund = ReturnType<typeof baueUntergrund>;
