/**
 * BRACHLAND — Einsicht und Techniken (D909, `?techniken=1`)
 *
 * Entschieden seit D400/D402: Die Figur hat keine Stufen. Sie lernt an der Rast Techniken und zahlt mit Einsicht.
 * Einsicht kommt aus verborgenen Orten, Aufträgen, die auf einen anderen folgen, Figurenlinien und Regenten, nie aus
 * Kämpfen gegen gewöhnliche Tiere. Sie folgt aus dem Spielstand, wie Mark und Abwurf (`dauersude.ts`): Auch alte
 * Stände haben sie. Gespeichert wird nur, was gelernt ist.
 *
 * Angeboten wird nur, was im Spiel schon etwas tut (`WIRKT`). Regeln ohne three.js und React.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import TECHNIKEN_ROH from '../../content/techniken.json';
import { Techniken, type Auftrag, type Region, type Technik } from '../data/schema.js';
import { SCHLEICHEN_AN } from './schleichen.js';
import { schalterAn } from './region.js';
import { istLeergetoetet, istRuhig, revierZustaende, type Revierregeln, type Revierwelt } from './reviere.js';
import { istNachgewachsen, type Stelle } from './kraeuter.js';
import type { Spielstand } from './spielstand.js';
import type { Tauschzeile } from './tausch.js';
import { satzfassung } from './saetze.js';

export const TECHNIKEN_AN = schalterAn('techniken');
export const TECHNIKEN = Techniken.parse(satzfassung('content/techniken.json', TECHNIKEN_ROH));
const JE = OEKONOMIE_ROH.erfahrung;
/** Was heute wirkt. Der Rest wartet auf Messung oder Einbau (Ledger G-206). */
export const WIRKT: ReadonlySet<string> = new Set(['wundblick', 'ruhige-hand', 'zweiter-griff', 'faehrte', 'sammlerblick', 'nachsetzen', 'wechsel-im-fluss', 'zweite-beigabe', 'langer-atem', ...(SCHLEICHEN_AN ? ['leiser-tritt'] : [])]);
/** So heißt die Zeile im Ortsfenster, `lernen:<technik>`. */
const VOR = 'lernen:';

type Lernstand = Pick<Spielstand, 'auftraege' | 'fragmente' | 'regenten' | 'gelernt'>;
export interface Quellen {
  auftraege: Iterable<Pick<Auftrag, 'id' | 'vorher' | 'lohn'>>;
  regionen: Iterable<Pick<Region, 'verborgeneOrte'>>;
}

/** Alle Einsicht, die dieser Stand verdient hat, auch die schon ausgegebene. */
export function verdient(s: Lernstand, q: Quellen): number {
  let n = s.regenten.length * JE.jeRegent;
  // Eine Figurenlinie erkennt man am Lohn `wissen` (D392).
  for (const a of q.auftraege) if (s.auftraege[a.id] === 'abgeholt') n += a.lohn?.includes('wissen') ? JE.jeLinie : a.vorher ? JE.jeFolgeauftrag : 0;
  for (const r of q.regionen) for (const o of r.verborgeneOrte ?? []) if (o.fragment && s.fragmente.includes(o.fragment)) n += JE.jeOrt;
  return n;
}

export const kann = (technik: string, s: Pick<Spielstand, 'gelernt'>): boolean => !!s.gelernt?.includes(technik);

/** Was die gelernten Techniken am Griff der Marke ändern (D910). `undefined`, wenn nichts. */
export function griffwerte(s: Pick<Spielstand, 'gelernt'>): Technik['reinigen'] {
  const w = TECHNIKEN.filter(t => t.reinigen && kann(t.id, s)).map(t => t.reinigen);
  return w.length ? Object.assign({}, ...w) : undefined;
}

/** D914: Was die gelernten Techniken im Kampf ändern. `undefined`, wenn nichts. */
export function kampftechnik(s: Pick<Spielstand, 'gelernt'>): Technik['kampf'] {
  const w = TECHNIKEN.filter(t => t.kampf && kann(t.id, s)).map(t => t.kampf);
  return w.length ? Object.assign({}, ...w) : undefined;
}

/** D914: Plätze für Kräuter in der Flasche. */
export const beigabePlaetze = (s: Pick<Spielstand, 'gelernt'>): number =>
  Math.max(OEKONOMIE_ROH.brauen.beigabePlaetze, ...TECHNIKEN.filter(t => kann(t.id, s)).map(t => t.beigabePlaetze ?? 0));

/** D917: Anteil der laufenden Zehrung beim Klettern, Schwimmen und Waten. */
export const dauerzehrung = (s: Pick<Spielstand, 'gelernt'>): number =>
  Math.min(1, ...TECHNIKEN.filter(t => kann(t.id, s)).map(t => t.dauerzehrung ?? 1));

/** Was noch zum Ausgeben da ist. */
export const freieEinsicht = (s: Lernstand, q: Quellen): number =>
  Math.max(0, verdient(s, q) - TECHNIKEN.filter(t => kann(t.id, s)).reduce((a, t) => a + t.kosten, 0));

/** Was man an der Rast lernen kann. Fehlt die Technik davor, steht sie nicht da. Gibt es die davor im Spiel noch nicht, zählt sie nicht. */
export function lernbar(s: Lernstand, q: Quellen): Tauschzeile[] {
  const frei = freieEinsicht(s, q);
  return TECHNIKEN.filter(t => WIRKT.has(t.id) && !kann(t.id, s) && (!t.vorher || !WIRKT.has(t.vorher) || kann(t.vorher, s))).map(t => ({
    id: VOR + t.id, bei: VOR, gibt: {}, nimmt: { einsicht: t.kosten }, jeRast: false, ruht: false, kann: frei >= t.kosten,
    name: `${t.name}: ${t.wirkung}`,
  }));
}

/** Einmal lernen. `null`, wenn die Einsicht nicht reicht oder die Zeile keine Technik ist. */
export function lerne(zeile: string, s: Lernstand, q: Quellen): Pick<Spielstand, 'gelernt'> | null {
  return lernbar(s, q).find(z => z.id === zeile)?.kann ? { gelernt: [...s.gelernt ?? [], zeile.slice(VOR.length)] } : null;
}

// ------------------------------------------------------------------ Fährte

export type Revierlage = 'befallen' | 'ruhig' | 'leer';
export interface Faehrte { hier: Revierlage; /** Meter bis zum nächsten Revier, falls nah. */ grenze?: number; dahinter?: Revierlage }
const GRENZE_BIS = 160, GRENZE_SCHRITT = 20, RICHTUNGEN = 16;

/** Zustand des Reviers unter den Füßen und die nächste Grenze, auf 20 m genau (das Raster der Reviere ist gröber).
 * `geheilt`: Der Regent der Region ist geheilt, dann ist kein Revier mehr befallen. */
export function faehrte(welt: Revierwelt, regeln: Revierregeln, s: Spielstand, x: number, z: number, geheilt: boolean,
  zustaende = revierZustaende(welt, s)): Faehrte | null {
  const hier = welt.revierAn(s.region, x, z);
  if (!hier) return null;
  const lage = (id: string): Revierlage => {
    const zustand = zustaende.get(id);
    if (zustand && istLeergetoetet(zustand, regeln)) return 'leer';
    return geheilt || zustand && istRuhig(zustand, regeln) ? 'ruhig' : 'befallen';
  };
  for (let d = GRENZE_SCHRITT; d <= GRENZE_BIS; d += GRENZE_SCHRITT) for (let i = 0; i < RICHTUNGEN; i++) {
    const w = i / RICHTUNGEN * 2 * Math.PI, dort = welt.revierAn(s.region, x + Math.cos(w) * d, z + Math.sin(w) * d);
    if (dort && dort.id !== hier.id) return { hier: lage(hier.id), grenze: d, dahinter: lage(dort.id) };
  }
  return { hier: lage(hier.id) };
}

export const faehrtentext = (f: Faehrte): string =>
  `Revier ${f.hier}${f.grenze ? `, Grenze ${f.grenze} m${f.dahinter !== f.hier ? `, dort ${f.dahinter}` : ''}` : ''}`;

// ------------------------------------------------------------------ Sammlerblick

const SAMMELN_BIS = 200;

/** Die nächste Pflanze, die man kennt, also schon einmal gepflückt hat oder bei sich trägt. */
export function bekanntePflanze(stellen: readonly Stelle[], s: Pick<Spielstand, 'beutel' | 'reviere' | 'gepflueckt'>, x: number, z: number):
  { stelle: Stelle; abstand: number } | null {
  const bekannt = new Set(stellen.filter(o => s.gepflueckt?.[o.id] !== undefined).map(o => o.gegenstand));
  let beste: { stelle: Stelle; abstand: number } | null = null;
  for (const o of stellen) {
    if (!bekannt.has(o.gegenstand) && !(s.beutel[o.gegenstand] > 0) || !istNachgewachsen(o, s)) continue;
    const abstand = Math.hypot(o.x - x, o.z - z);
    if (abstand <= (beste?.abstand ?? SAMMELN_BIS)) beste = { stelle: o, abstand };
  }
  return beste;
}
