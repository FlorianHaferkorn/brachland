/**
 * Die Schmiede (D177): Beute aus den Wegelagern gegen eine bessere Waffe.
 *
 * Drei Stufen je Waffe; jede Stufe hebt Schaden und Haltungsschaden um 12 %. Mehr nicht — die
 * Waffe bleibt dieselbe Klasse mit denselben Fenstern (ADR-0008), sie trifft nur härter. Die Kosten
 * steigen, und der Herzfunke (selten) steckt ab Stufe 2 drin: Wer die Axt auf 3 will, muss am
 * Almsteig gewesen sein.
 *
 * D882: Material von Getöteten (`content/oekonomie.json`, A-28 Punkt 1) ist ein zweiter Preis neben Harz und Herzfunke.
 * Ganz ablösen geht erst, wenn es Verhärtete in der Welt gibt: Ohne sie hat der Härtling für Stufe 3 keine Quelle, und
 * der Herzfunke verlöre seinen einzigen Zweck.
 * D1577: In der Ausrüstungsprobe sind Verhärtete dabei, daher gilt dort nur der Materialpreis.
 */
import { AUSRUESTUNG_AN, WAFFENBAU_AN } from './region.js';
import type { Werkstattstand } from '../data/schema.js';
import type { Spielstand } from './spielstand.js';
import type { Tauschzeile } from './tausch.js';
import OEKONOMIE_ROH from '../../content/oekonomie.json';

/** `speer` seit D183 — ältere Stände haben ihn nicht, darum überall `?? 0`. */
export type WaffenStufen = { klinge: number; axt: number; speer?: number;
  /** D1583: getrennt von den alten Stufen, damit die Probe abschaltbar bleibt. */
  werkstatt?: Werkstattstand;
  /** D188: eingesetzter Kernfunke — gilt für jede Waffe (die Marke trägt ihn, nicht der Stahl). */
  funke?: 'wasser' | 'stein' };
export const KEINE_STUFEN: WaffenStufen = { klinge: 0, axt: 0, speer: 0 };
export type Schmiedewaffe = 'klinge' | 'axt' | 'speer';
export const WAFFENNAME: Record<Schmiedewaffe, string> = { klinge: 'Klinge', axt: 'Axt', speer: 'Speer' };
export const MAX_STUFE = 3;
export const JE_STUFE = 0.12;

export interface Angebot { waffe: Schmiedewaffe; stufe: number; preis: Record<string, number>; name: string }

export function angebot(waffe: Schmiedewaffe, jetzt = 0): Angebot | null {
  if (jetzt >= MAX_STUFE) return null;
  const stufe = jetzt + 1;
  const preis: Record<string, number> = stufe === 1 ? { harzverband: 1 }
    : stufe === 2 ? { harzverband: 2, herzfunke: 1 } : { harzverband: 3, herzfunke: 2 };
  const name = `${WAFFENNAME[waffe]} ${['geschärft', 'gehärtet', 'meisterlich'][stufe - 1]}`;
  return { waffe, stufe, preis, name };
}

/** Derselbe Schritt, mit Material von Getöteten bezahlt (D882). */
export function materialangebot(waffe: Schmiedewaffe, jetzt = 0): Angebot | null {
  const a = angebot(waffe, jetzt), m = OEKONOMIE_ROH.schmiede.find(s => s.stufe === a?.stufe);
  if (!a || !m) return null;
  return { ...a, preis: Object.fromEntries(Object.entries(m.preis).filter((e): e is [string, number] => typeof e[1] === 'number')) };
}

/** Was die Schmiedin für diesen Beutel nimmt. Material zuerst: Es taugt zu nichts anderem, Harz heilt auch. */
export function waehleAngebot(waffe: Schmiedewaffe, jetzt: number, beutel: Record<string, number>): Angebot | null {
  const material = materialangebot(waffe, jetzt);
  if (AUSRUESTUNG_AN || WAFFENBAU_AN) return material && bezahlbar(material, beutel) ? material : null;
  return [material, angebot(waffe, jetzt)].find(a => a && bezahlbar(a, beutel)) ?? null;
}

/** D188: Kernfunke einsetzen — erst, wenn der Regent besiegt ist; kostet Harz für die Fassung. */
export const WASSERFUNKE = OEKONOMIE_ROH.wasserfunke;
export const FUNKE_PREIS: Record<string, number> = WASSERFUNKE.preis;
export const FUNKE_REGENT = { wasser: 'flussvater' } as const;

export function bezahlbar(a: Angebot, beutel: Record<string, number>): boolean {
  return Object.entries(a.preis).every(([g, n]) => (beutel[g] ?? 0) >= n);
}

export function bezahle(a: Angebot, beutel: Record<string, number>): Record<string, number> {
  const neu = { ...beutel };
  for (const [g, n] of Object.entries(a.preis)) neu[g] = (neu[g] ?? 0) - n;
  return neu;
}

export function schadenFaktor(stufe: number): number {
  return 1 + JE_STUFE * Math.max(0, Math.min(MAX_STUFE, stufe));
}

type Kernstand = Pick<Spielstand, 'regenten' | 'geheilt' | 'auftraege' | 'waffenStufen' | 'beutel'>;

/** D188 und Rückkehrgespräch D1103: Nach der Heilung bleibt das Glas beim Flussvater. */
export function fassungBei(ort: string, s: Kernstand): Tauschzeile[] {
  const { bei, nach, name, preis } = WASSERFUNKE;
  if (!AUSRUESTUNG_AN || ort !== bei || s.waffenStufen.funke || s.auftraege[nach] !== 'abgeholt'
    || !s.regenten.includes(FUNKE_REGENT.wasser) || s.geheilt.includes(FUNKE_REGENT.wasser)) return [];
  const kann = Object.entries(preis).every(([g, n]) => (s.beutel[g] ?? 0) >= n);
  return [{ id: 'fassung-wasser', bei, name, gibt: {}, nimmt: preis, jeRast: false, ruht: false, kann }];
}

export function fasseKern(id: string, s: Kernstand): Pick<Spielstand, 'beutel' | 'waffenStufen'> | null {
  if (id !== 'fassung-wasser' || !fassungBei(WASSERFUNKE.bei, s)[0]?.kann) return null;
  const beutel = { ...s.beutel };
  for (const [g, n] of Object.entries(FUNKE_PREIS)) beutel[g] -= n;
  return { beutel, waffenStufen: { ...s.waffenStufen, funke: 'wasser' } };
}
