/**
 * Hausplanum (G-153, D740): Grundstück und Sockel werden gemeinsam geformt.
 *
 * Bis D712 stand jedes Haus auf dem tiefsten Punkt seiner Wandlinie und der Hang blieb unberührt. Am Gefälle lagen
 * Haustür und Erdgeschossfenster dadurch bergseits unter der Erde. Wirklich gebaut wird andersherum: Der Bauplatz
 * wird bergseits abgetragen und talseits aufgefüllt, das Erdgeschoss liegt auf der so entstandenen Fläche.
 *
 * - **Höhe:** Mittel der Wandlinie (Abtrag = Auftrag). Wo ein Weg am Haus liegt, bleibt der Boden unverändert; dort
 *   zählt die vorhandene Höhe stärker, damit der Eingang zur Straße passt.
 * - **Form:** `RAND` Meter eben um die Wand, danach weich in den Hang. Die Breite wächst mit dem Höhenunterschied.
 * - **Unberührt:** Wege, Gewässer, Bauwerke aus Blender-Szenen, vermessenes Nahgelände und gesperrte Häuser.
 *
 * Der Eingriff ist Rekonstruktion, keine Vermessung: Das Höhenmodell hat 25 m Raster und kennt keine Baugruben.
 */
import hofbauten from '../../content/hofbauten.json';
import type { Nahhoehen } from '../data/schema.js';
import type { Bauwerk, Terrasse } from './bauwerke.js';
import { istHochrunst } from './hochrunst.js';
import type { HoehenFeld } from './lod.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import { schieberhausKoerper } from './schieberhaus.js';
import { torfhuettenKoerper } from './torfhuette.js';
import type { Wasserfeld } from './wasserfeld.js';

export type Ring = readonly (readonly [number, number])[];
type Hoehe = (x: number, z: number) => number;

/** Ebener Streifen vor der Wand. Das Geländenetz hat 2 m Eckabstand; darunter zöge die nächste Ecke den Boden schräg. */
const RAND = 2.2;
/** Meter Böschung je Meter Höhenunterschied; an 30 % Hang bleibt die Böschung unter 1 : 1. */
const AUSLAUF = 4.2;
const AUSLAUF_MIN = 3, AUSLAUF_MAX = 14;
/** Ab Fahrbahnrand volle Wirkung nach so vielen Metern. */
const WEG_SAUM = 1.6;
/** Neben dem Weg wächst die Höhenänderung höchstens so steil (37°). Steiler trüge sie keine Figur und kein Erdreich. */
const WEG_NEIGUNG = .75;
/** So weit neben dem Fahrbahnrand gilt diese Grenze. */
const WEG_REICHWEITE = 7;
const ZELLE = 16;

const weich = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

export interface Hausplatz {
  ring: Ring;
  y: number;
  /** Höhe über dem tiefsten natürlichen Punkt der Wandlinie. */
  ueberTiefstem: number;
  /** Reichweite von der Wand bis zum unveränderten Gelände. */
  weite: number;
}

export interface Hausplanum {
  hoehe: Hoehe;
  /** D1721. Derselbe Wegindex für zusätzliche örtliche Auflager. */
  wegabstand?: Hoehe;
  /** Meter bis zur nächsten Hauswand, im Haus 0, ohne Haus in der Nähe unendlich. */
  wandabstand: Hoehe;
  /** Gewachsenes Gelände ohne Bauplätze. */
  natur: Hoehe;
  /** Fussbodenhöhe des Hauses mit diesem Grundriss, falls es ein Planum hat. */
  platz: (punkte: Weltdaten['gebaeude'][number]['punkte']) => Hausplatz | undefined;
  anzahl: number;
}

/** Abstand zum Grundriss, innen 0. */
export function abstandZumRing(x: number, z: number, ring: Ring): number {
  let innen = false, d2 = Infinity;
  for (let k = 0; k < ring.length - 1; k++) {
    const [ax, az] = ring[k], [bx, bz] = ring[k + 1];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) innen = !innen;
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const ex = x - ax - dx * t, ez = z - az - dz * t;
    d2 = Math.min(d2, ex * ex + ez * ez);
  }
  return innen ? 0 : Math.sqrt(d2);
}

/** Bauplatz mit Hüllrechteck. Es schließt ferne Grundrisse aus, bevor `abstandZumRing` jede Wand rechnet (D897). */
interface Eimerplatz extends Hausplatz { x0: number; x1: number; z0: number; z1: number; waende: Float64Array }

/** Je Wand Anfang, Richtung und Längenquadrat hintereinander. Dieselben Zahlen, die `abstandZumRing` sonst jedes Mal neu bildet (D1806). */
function flacheWaende(ring: Ring): Float64Array {
  const w = new Float64Array(Math.max(0, ring.length - 1) * 5);
  for (let k = 0, o = 0; k < ring.length - 1; k++, o += 5) {
    const [ax, az] = ring[k], [bx, bz] = ring[k + 1], dx = bx - ax, dz = bz - az;
    w[o] = ax; w[o + 1] = az; w[o + 2] = dx; w[o + 3] = dz; w[o + 4] = dx * dx + dz * dz;
  }
  return w;
}

/** `abstandZumRing` auf den flachen Wänden, Bit für Bit dasselbe Ergebnis. Die nächste Ecke ist der Anfang der nächsten Wand. */
function abstandZuWaenden(x: number, z: number, w: Float64Array, bzEnde: number): number {
  let innen = false, d2 = Infinity;
  for (let o = 0; o < w.length; o += 5) {
    const ax = w[o], az = w[o + 1], dx = w[o + 2], dz = w[o + 3], l2 = w[o + 4], bz = o + 6 < w.length ? w[o + 6] : bzEnde;
    if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) innen = !innen;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const ex = x - ax - dx * t, ez = z - az - dz * t, q = ex * ex + ez * ez;
    if (q < d2) d2 = q;
  }
  return innen ? 0 : Math.sqrt(d2);
}

/** Sicher weiter weg als `d`: Der Abstand zum Hüllrechteck ist nie größer als der zum Grundriss. */
function weiterAls(p: Eimerplatz, x: number, z: number, d: number): boolean {
  const dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1), r = d + 1e-6;
  return dx * dx + dz * dz > r * r;
}

export function baueHausplanum(
  ringe: readonly { ring: Ring; punkte: Weltdaten['gebaeude'][number]['punkte'] }[],
  natur: Hoehe,
  /** 1 = darf geformt werden, 0 = bleibt (Weg, Wasser, Bauwerk). */
  formbar: Hoehe,
  /** Grösste Höhenänderung an dieser Stelle, neben Wegen begrenzt. */
  grenze: Hoehe = () => Infinity,
): Hausplanum {
  const plaetze = new Map<unknown, Hausplatz>();
  const eimer = new Map<number, Eimerplatz[]>();
  const schluessel = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  for (const { ring, punkte } of ringe) {
    if (ring.length < 4) continue;
    let summe = 0, gewicht = 0, tief = Infinity, hoch = -Infinity;
    for (let k = 0; k < ring.length - 1; k++) {
      const [ax, az] = ring[k], [bx, bz] = ring[k + 1];
      const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 2));
      for (let i = 0; i < n; i++) {
        const x = ax + (bx - ax) * (i + .5) / n, z = az + (bz - az) * (i + .5) / n;
        const h = natur(x, z), g = l / n * (1 + 3 * (1 - formbar(x, z)));
        summe += h * g; gewicht += g;
        tief = Math.min(tief, h); hoch = Math.max(hoch, h);
      }
    }
    if (!(gewicht > 0) || !Number.isFinite(summe)) continue;
    const y = summe / gewicht;
    const xs = ring.map(q => q[0]), zs = ring.map(q => q[1]);
    const platz: Eimerplatz = { ring, waende: flacheWaende(ring), y, ueberTiefstem: y - tief,
      weite: RAND + Math.max(AUSLAUF_MIN, Math.min(AUSLAUF_MAX, AUSLAUF * Math.max(hoch - y, y - tief))),
      x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    plaetze.set(punkte, platz);
    const i1 = Math.floor((platz.x1 + platz.weite) / ZELLE), j1 = Math.floor((platz.z1 + platz.weite) / ZELLE);
    for (let i = Math.floor((platz.x0 - platz.weite) / ZELLE); i <= i1; i++)
      for (let j = Math.floor((platz.z0 - platz.weite) / ZELLE); j <= j1; j++) {
        const s = schluessel(i, j), liste = eimer.get(s);
        if (liste) liste.push(platz); else eimer.set(s, [platz]);
      }
  }
  return {
    anzahl: plaetze.size,
    natur,
    wandabstand: (x, z) => {
      let d = Infinity;
      for (const p of eimer.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE))) ?? [])
        if (!weiterAls(p, x, z, d)) d = Math.min(d, abstandZuWaenden(x, z, p.waende, p.ring[p.ring.length - 1][1]));
      return d;
    },
    platz: punkte => plaetze.get(punkte),
    hoehe: (x, z) => {
      const liste = eimer.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE)));
      if (!liste) return natur(x, z);
      // Nachbarn teilen sich den Übergang nach Nähe. An der eigenen Wand zählt nur das eigene Haus.
      let wirkung = 0, summe = 0, gewicht = 0;
      for (const p of liste) {
        if (weiterAls(p, x, z, p.weite)) continue;
        const d = abstandZuWaenden(x, z, p.waende, p.ring[p.ring.length - 1][1]);
        if (d >= p.weite) continue;
        const w = 1 - weich((d - RAND) / (p.weite - RAND)), g = w / (.02 + d * d);
        wirkung = Math.max(wirkung, w); summe += p.y * g; gewicht += g;
      }
      const h = natur(x, z);
      if (!gewicht) return h;
      const g = grenze(x, z);
      // Auf der Fahrbahn bleibt der Boden, wie er ist (D1806: dort braucht es auch die Formbarkeit nicht).
      if (g === 0) return h;
      const d = (summe / gewicht - h) * wirkung * formbar(x, z);
      return h + (d > g ? g : d < -g ? -g : d);
    },
  };
}

/** Meter bis zum nächsten Fahrbahnrand: auf der Fahrbahn 0, ab `WEG_REICHWEITE` unendlich. Wege liegen dafür in einem Raster. */
export function baueWegabstand(wege: readonly { punkte: Ring; halb: number }[]): Hoehe {
  const gesammelt = new Map<number, number[]>();
  const schluessel = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  for (const { punkte, halb } of wege) for (let k = 0; k < punkte.length - 1; k++) {
    const [ax, az] = punkte[k], [bx, bz] = punkte[k + 1], r = halb + WEG_REICHWEITE;
    for (let i = Math.floor((Math.min(ax, bx) - r) / ZELLE); i <= Math.floor((Math.max(ax, bx) + r) / ZELLE); i++)
      for (let j = Math.floor((Math.min(az, bz) - r) / ZELLE); j <= Math.floor((Math.max(az, bz) + r) / ZELLE); j++) {
        const s = schluessel(i, j), dx = bx - ax, dz = bz - az, liste = gesammelt.get(s);
        if (liste) liste.push(ax, az, dx, dz, halb, dx * dx + dz * dz); else gesammelt.set(s, [ax, az, dx, dz, halb, dx * dx + dz * dz]);
      }
  }
  // Je Stück sechs Zahlen hintereinander: Anfang, Richtung, halbe Breite, Längenquadrat (D1806).
  const eimer = new Map([...gesammelt].map(([s, zahlen]) => [s, Float64Array.from(zahlen)]));
  // `hoehe` fragt dieselbe Stelle zweimal hintereinander (Formbarkeit und Grenze), darum der eine gemerkte Wert (D897).
  let altX = NaN, altZ = NaN, alt = Infinity;
  return (x, z) => {
    if (x === altX && z === altZ) return alt;
    let f = Infinity;
    const w = eimer.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE)));
    if (w) for (let o = 0; o < w.length; o += 6) {
      const ax = w[o], az = w[o + 1], dx = w[o + 2], dz = w[o + 3], halb = w[o + 4], l2 = w[o + 5], t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      // Weiter weg als der bisher nächste Weg oder die Reichweite: ändert das Ergebnis nicht.
      const ex = x - ax - dx * t, ez = z - az - dz * t, r = Math.min(f, WEG_REICHWEITE) + halb + 1e-6;
      if (ex * ex + ez * ez > r * r) continue;
      f = Math.min(f, Math.max(0, Math.hypot(ex, ez) - halb));
      if (!f) break;
    }
    altX = x; altZ = z;
    return alt = f < WEG_REICHWEITE ? f : Infinity;
  };
}

/** Alle Bauplätze einer Region auf dem fertigen Gelände; `feld.hoehe` ist dabei noch der gewachsene Hang. */
export function baueWeltplanum(
  welt: Weltdaten, feld: Pick<HoehenFeld, 'hoehe' | 'breiteMeter' | 'tiefeMeter' | 'nass'>,
  wasser: Pick<Wasserfeld, 'querAn'>, bauwerke: readonly Bauwerk[], terrassen: readonly Terrasse[], nah?: Nahhoehen,
): Hausplanum {
  const [sued, west, nord, ost] = welt.bbox;
  const zuWelt = ([lat, lon]: readonly number[]): [number, number] => [
    ((lon - west) / (ost - west) - .5) * feld.breiteMeter, ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter,
  ];
  const amWeg = baueWegabstand(welt.wege.map(w => ({ punkte: w.punkte.map(zuWelt), halb: fahrbahnbreite(w) / 2 })));
  // Blender-Szenen und ihre Freihaltung sind auf dem gewachsenen Hang gebaut und abgenommen.
  const kreise = [
    ...bauwerke.flatMap(b => b.frei ? [{ x: b.frei.x, z: b.frei.z, r: Math.max(b.frei.props, b.frei.haeuser, b.boden?.radius ?? 0) }] : []),
    ...terrassen.map(t => ({ x: t.x, z: t.z, r: t.rAussen })),
  ];
  const raster = nah && { x0: nah.ursprung[0], z0: nah.ursprung[1],
    x1: nah.ursprung[0] + (nah.breite - 1) * nah.schritt, z1: nah.ursprung[1] + (nah.tiefe - 1) * nah.schritt };
  // Je Kreis Mitte, Radius und das Quadrat der Reichweite hintereinander (D1806).
  const scheiben = Float64Array.from(kreise.flatMap(k => { const r = k.r + 6 + 1e-6; return [k.x, k.z, k.r, r * r]; }));
  const formbar = (x: number, z: number) => {
    let f = 1;
    for (let o = 0; o < scheiben.length; o += 4) {
      // Ab 6 m außerhalb zählt ein Kreis voll mit 1; die Wurzel lohnt erst darunter (D897).
      const dx = x - scheiben[o], dz = z - scheiben[o + 1];
      if (dx * dx + dz * dz < scheiben[o + 3]) f = Math.min(f, weich((Math.hypot(dx, dz) - scheiben[o + 2]) / 6));
    }
    if (raster) f = Math.min(f, weich(Math.max(raster.x0 - x, x - raster.x1, raster.z0 - z, z - raster.z1) / 6));
    if (!f) return 0;
    const q = wasser.querAn(x, z, 5);
    if (q) f = Math.min(f, weich((q.abstand - q.halbe - 1.5) / 3.5));
    return Math.min(f, 1 - weich(feld.nass(x, z) * 3), weich(amWeg(x, z) / WEG_SAUM));
  };
  const hofecken = hofbauten.hofbauten.map(h => h.osmEcke);
  const ringe = welt.gebaeude.flatMap(({ punkte, art }) => {
    if (hofecken.some(([lat, lon]) => punkte[0]?.[0] === lat && punkte[0][1] === lon)
      || schieberhausKoerper(punkte) || istHochrunst(art, punkte) || torfhuettenKoerper(punkte)) return [];
    const ring = punkte.map(zuWelt);
    const x = ring.reduce((s, q) => s + q[0], 0) / ring.length, z = ring.reduce((s, q) => s + q[1], 0) / ring.length;
    if (kreise.some(k => Math.hypot(x - k.x, z - k.z) < k.r)
      || raster && x > raster.x0 && x < raster.x1 && z > raster.z0 && z < raster.z1) return [];
    return [{ ring, punkte }];
  });
  const planum = baueHausplanum(ringe, feld.hoehe, formbar, (x, z) => amWeg(x, z) * WEG_NEIGUNG);
  planum.wegabstand = amWeg;
  return planum;
}
