/** D1514: Gemeinsam für den Ortsknopf, die Tastatur und das Pad. Kein Zugriff auf das Bild. */
import A from '../../content/aktionsblick.json';
import { FUND_AB, type Fundstelle } from '../spiel/fundstelle.js';
import { schalterAn } from '../spiel/region.js';
import type { Oeffnung } from '../world/hausaufnahme.js';
import type { Kollisionsfeld } from './kollision.js';

export const AKTIONSBLICK_AN = schalterAn('aktionsblick');
/** D1749: „Ansprechen“ nur bei freier Sicht. Vorgabe aus, Freigabe durch Flo. */
export const SICHTKNOPF_AN = schalterAn('sichtknopf');
/** Eine Tür öffnet den Raum. Die gleichnamige Figur behält ihre eigene Gesprächsaktion. */
export const TUERAKTION = 'tuer/';
/** Orts-ID, Eingang mit Präfix oder ungelesene Fundstelle. */
export type NaheAktion = string | Fundstelle | null;

type Punkt = { x: number; y: number; z: number };
interface Sicht {
  kollision: Pick<Kollisionsfeld, 'trifftKugel'>;
  boden: (x: number, z: number) => number;
}

/** Einige Fundsteine und Rastpfähle stehen laut Ortsdaten im Hausinnern.
 * Die Marke und ihr Ziel gemeinsam vor die Fassade setzen, den Pfahl wenn möglich
 * neben die gebaute Tür. Eine Wand dazwischen bleibt in jedem Fall undurchsichtig.
 * Abstand in m wie beim Herausschieben einer Schulter im Kollisionsfeld. */
export function freieMarke(x: number, z: number, boden: Sicht['boden'],
  feld: Pick<Kollisionsfeld, 'trifftKugel' | 'schiebeRaus'>, schulter: number, tuer?: Oeffnung,
): [number, number, number] {
  const y = boden(x, z);
  if (!feld.trifftKugel(x, y + A.zielhoehe, z, A.probenradius, y)) return [x, y, z];
  if (tuer) {
    const seit = tuer.breite / 2 + schulter;
    x = tuer.x + tuer.nx * schulter - tuer.nz * seit;
    z = tuer.z + tuer.nz * schulter + tuer.nx * seit;
  }
  const [u, v] = feld.schiebeRaus(x, z, boden(x, z));
  return [u, boden(u, v), v];
}

/** Gerader Lichtweg in Weltmetern. Die Kugeln um die Intervallmitten überdecken die
 * ganze Strecke bis an beide Enden. Auch ein dünnes Türblatt zwischen zwei Proben sperrt.
 * An Kanten konservativ bis zum Probenradius, keine pauschale Lücke vor dem Ziel. */
export function freieSicht(sicht: Sicht, von: Punkt, nach: Punkt): boolean {
  const dx = nach.x - von.x, dy = nach.y - von.y, dz = nach.z - von.z;
  const r = A.probenradius;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / (2 * r)));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = von.x + t * dx, y = von.y + t * dy, z = von.z + t * dz;
    const boden = sicht.boden(x, z);
    if (y <= boden || sicht.kollision.trifftKugel(x, y, z, r, boden)) return false;
  }
  return true;
}

/**
 * D1749: Sieht die Spielfigur Kopf oder Brust der Person? Ganz nah gilt der Knopf immer, damit niemand hinter einem Tresen
 * oder Zaun unansprechbar wird. Nicht `kampf/sichtlinie.ts`: Deren Kamerafrage hält Zäune für unendlich hoch.
 */
export function ansprechbar(sicht: Sicht, spieler: Punkt & { tiefer: number }, person: { x: number; z: number }): boolean {
  if (Math.hypot(person.x - spieler.x, person.z - spieler.z) < A.immerAb) return true;
  const auge = { x: spieler.x, y: spieler.y + A.augenhoehe - spieler.tiefer, z: spieler.z }, boden = sicht.boden(person.x, person.z);
  return [A.kopfhoehe, A.brusthoehe].some(hoch => freieSicht(sicht, auge, { ...person, y: boden + hoch }));
}

/**
 * D1749: Ein Stamm im Vorbeigehen soll den Knopf nicht flackern lassen. Wer ihn gerade hat (`gezeigt`), behält ihn, bis die
 * Sicht `nachsichtS` Sekunden durchgehend verdeckt war. Freie Sicht zeigt ihn sofort; verdeckt erscheint er nie neu.
 */
export function neueNachsicht() {
  let wer: string | null = null, zu = 0;
  return (id: string, frei: boolean, gezeigt: NaheAktion, dt: number): boolean => {
    if (frei) { if (wer === id) zu = 0; return true; }
    if (gezeigt !== id) return false;
    if (wer !== id) { wer = id; zu = 0; }
    zu += dt;
    return zu < A.nachsichtS;
  };
}

type Ortsmarke = { id: string; ab?: number; tuer?: readonly [number, number, number]; position: readonly [number, number, number]; tag?: unknown };
interface Blicklage extends Sicht {
  spieler: Punkt;
  augenTiefer: number;
  kamera: Punkt;
  /** Azimute in rad, Null zeigt nach −Z. */
  figurblick: number;
  kamerablick: number;
  orte: readonly Ortsmarke[];
  ortAb: number;
  figuren: ReadonlyMap<string, { x: number; z: number; zu?: boolean }>;
  unterwegs: ReadonlyMap<string, readonly [number, number]>;
  funde: readonly Fundstelle[];
  bodensachen: ReadonlySet<string>;
  gelesen: ReadonlySet<string>;
}

const RAD = Math.PI / 180;
const winkel = (d: number) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));

/** Drehung auf der Standfläche statt Abstand zum Bildmittelpunkt: die Schulterkamera
 * schaut durch die Figur, sonst gewinnt auch ein Ziel hinter ihrem Rücken. Beide
 * Sichtwege müssen frei sein, auch wenn die Kamera seitlich um eine Ecke reicht. */
export function waehleAktion(l: Blicklage, vorher: NaheAktion): NaheAktion {
  const p = l.spieler;
  let wahl: NaheAktion = null, beste = Infinity, abstand = Infinity;
  function pruefe(aktion: string | Fundstelle, x: number, z: number, grund: number | undefined, hoch: number, reichweite: number) {
    const dx = x - p.x, dz = z - p.z, weit = Math.hypot(dx, dz);
    if (weit === 0 || weit > reichweite) return;
    const richtung = Math.atan2(-dx, -dz);
    const abweichung = Math.min(winkel(richtung - l.figurblick), winkel(richtung - l.kamerablick));
    if (abweichung > A.halbwinkelGrad * RAD) return;
    const alt = typeof aktion === 'string' ? aktion === vorher : typeof vorher === 'object' && vorher?.id === aktion.id;
    // Bei dicht stehenden Zielen den Vorsprung halbieren, sobald man genau
    // auf den Nachbarn zielt. Sonst wäre ein Wechsel unter 5° Abstand unmöglich.
    const wert = abweichung - (alt ? Math.min(A.wechselGrad * RAD, abweichung / 2) : 0);
    if (wert > beste) return;
    const boden = grund ?? l.boden(x, z);
    const d = Math.hypot(weit, boden - p.y);
    if (d > reichweite || (typeof aktion === 'string' && d === reichweite) || (wert === beste && d >= abstand)) return;
    const auge = { x: p.x, y: p.y + A.augenhoehe - l.augenTiefer, z: p.z };
    const ziel = { x, y: boden + hoch, z };
    if (!freieSicht(l, auge, ziel) || !freieSicht(l, l.kamera, ziel)) return;
    wahl = aktion;
    beste = wert;
    abstand = d;
  }
  for (const o of l.orte) {
    const f = o.tag ? l.figuren.get(o.id) : undefined;
    if (o.tuer) pruefe(TUERAKTION+o.id, o.tuer[0], o.tuer[2], o.tuer[1], A.tuerhoehe, l.ortAb);
    if (f?.zu) continue;
    const gang = l.unterwegs.get(o.id);
    pruefe(o.id, f?.x ?? gang?.[0] ?? o.position[0], f?.z ?? gang?.[1] ?? o.position[2],
      f || gang ? undefined : o.position[1], A.zielhoehe, o.ab ?? l.ortAb);
  }
  for (const f of l.funde) {
    if (l.gelesen.has(f.id)) continue;
    const hoehe = f.leseabstandAmBauwerk !== undefined ? A.tuerhoehe : l.bodensachen.has(f.id) ? A.bodenfund : A.zielhoehe;
    pruefe(f, f.position[0], f.position[2], f.position[1], hoehe, f.leseabstandAmBauwerk ?? FUND_AB);
  }
  return wahl;
}
