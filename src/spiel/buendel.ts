/**
 * BRACHLAND — Das Bündel: was beim Tod liegen bleibt (D911, `?buendel=1`)
 *
 * Entschieden seit D399 (A-28 (7)): Wer fällt, wacht in der letzten Zuflucht auf. Loses Material (`liegtBeiTod`) bleibt
 * am Ort liegen. Fällt man noch einmal, bevor man es geholt hat, nimmt der Befall es auf: Ein Tier in der Nähe trägt
 * es, bis es getötet oder gereinigt ist. Endgültig verloren geht nichts. Deshalb liegt ein getragenes Bündel nach
 * einigen Rasten wieder da, auch wenn die Gegend inzwischen leer oder geheilt ist.
 *
 * Reine Regeln, ohne three.js und React. Anschluss: `wacheAuf` in `main.tsx` und `ui/benutzeTechniken.ts`.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import type { Gegenstand } from '../data/schema.js';
import { todesverlust } from './oekonomie.js';
import { schalterAn } from './schalter.js';
import type { Spielstand } from './spielstand.js';

export const BUENDEL_AN = schalterAn('buendel');
const TOD = OEKONOMIE_ROH.tod;

export interface Buendel {
  region: string; x: number; z: number; inhalt: Record<string, number>;
  /** Der Befall hat es: seit wann (ms) und bei welcher Rast. Fehlt es, liegt das Bündel am Boden. */
  getragen?: { seit: number; rast: number };
}
type Todstand = Pick<Spielstand, 'beutel' | 'reviere' | 'buendel' | 'begegnungen' | 'erloest'>;
export type Bestand = Iterable<Pick<Gegenstand, 'id' | 'liegtBeiTod' | 'traglast'>>;
export const anzahl = (inhalt: Record<string, number>): number => Object.values(inhalt).reduce((a, n) => a + n, 0);

/** Wieder am Boden, wenn genug Rasten vergangen sind. */
const liegt = (b: Buendel, s: Pick<Spielstand, 'reviere'>): boolean => !b.getragen || s.reviere.rasten - b.getragen.rast >= TOD.liegtWiederNachRasten;

/** Ein Tod an dieser Stelle. Derselbe Stand, wenn er nichts ändert. */
export function falle<S extends Todstand>(s: S, ort: { region: string; x: number; z: number }, gegenstaende: Bestand, jetzt: number): S {
  const { behalten, buendel } = todesverlust(s.beutel, [...gegenstaende]), alte = s.buendel ?? [];
  if (!alte.length && !anzahl(buendel)) return s;
  const getragen = { seit: jetzt, rast: s.reviere.rasten };
  return { ...s, beutel: anzahl(buendel) ? behalten : s.beutel,
    buendel: [...alte.map(b => liegt(b, s) ? { ...b, getragen } : b), ...(anzahl(buendel) ? [{ ...ort, inhalt: buendel }] : [])] };
}

/** Packt um, was in den Beutel passt. Was nicht passt, bleibt übrig. */
export function packe(inhalt: Record<string, number>, beutel: Record<string, number>, gegenstaende: Bestand) {
  const last = new Map([...gegenstaende].map(g => [g.id, g.traglast ?? Infinity])), neu = { ...beutel }, rest: Record<string, number> = {}, genommen: Record<string, number> = {};
  for (const [g, n] of Object.entries(inhalt)) {
    const passt = Math.max(0, Math.min(n, (last.get(g) ?? Infinity) - (neu[g] ?? 0)));
    if (passt) { neu[g] = (neu[g] ?? 0) + passt; genommen[g] = passt; }
    if (n > passt) rest[g] = n - passt;
  }
  return { beutel: neu, rest, genommen };
}

type Fund = { stand: Pick<Spielstand, 'beutel' | 'buendel'>; genommen: Record<string, number> };

/** Das nächste Bündel am Boden innerhalb von `bis` Metern. */
export function naechstesBuendel(s: Pick<Spielstand, 'buendel' | 'reviere'>, ort: { region: string; x: number; z: number }, bis: number = TOD.aufhebenM):
  { nummer: number; abstand: number; buendel: Buendel } | null {
  let beste: { nummer: number; abstand: number; buendel: Buendel } | null = null;
  for (const [nummer, b] of (s.buendel ?? []).entries()) {
    const abstand = Math.hypot(b.x - ort.x, b.z - ort.z);
    if (b.region === ort.region && liegt(b, s) && abstand <= (beste?.abstand ?? bis)) beste = { nummer, abstand, buendel: b };
  }
  return beste;
}

/** Aufheben. `null`, wenn nichts da ist oder nichts passt. */
export function hebeAuf(s: Todstand, ort: { region: string; x: number; z: number }, gegenstaende: Bestand): Fund | null {
  const n = naechstesBuendel(s, ort);
  if (!n) return null;
  const { beutel, rest, genommen } = packe(n.buendel.inhalt, s.beutel, gegenstaende);
  if (!anzahl(genommen)) return null;
  return { genommen, stand: { beutel, buendel: s.buendel!.flatMap((b, i) => i !== n.nummer ? [b] : anzahl(rest) ? [{ ...b, inhalt: rest }] : []) } };
}

/** Nummer des Bündels, das dieses Tier trägt, sonst −1. Je Tier höchstens eins. */
export const traegtBuendel = (s: Pick<Spielstand, 'buendel' | 'reviere'>, tier: { region: string; x: number; z: number }, zeit: number): number =>
  (s.buendel ?? []).findIndex(b => !liegt(b, s) && b.region === tier.region && zeit > b.getragen!.seit && Math.hypot(tier.x - b.x, tier.z - b.z) <= TOD.traegerM);

/** Hat jemand den Träger getötet oder gereinigt? Je Tier kommt höchstens ein Bündel zurück. Was nicht passt, liegt dort. Ein Erlöster behält es (`liegende.ts`). */
export function vomTraeger(s: Todstand, gegenstaende: Bestand): Fund | null {
  const alte = s.buendel ?? [], benutzt = new Set<unknown>(), genommen: Record<string, number> = {}, bleibt: Buendel[] = [];
  let beutel = s.beutel, gefunden = false;
  for (const b of alte) {
    const e = liegt(b, s) ? undefined : (s.begegnungen ?? []).find(x => !benutzt.has(x) && !x.mensch && (x.art === 'getoetet' || x.art === 'gereinigt') && !s.erloest?.includes(x.gegnerId)
      && x.region === b.region && x.zeit > b.getragen!.seit && Math.hypot(x.x - b.x, x.z - b.z) <= TOD.traegerM);
    if (!e) { bleibt.push(b); continue; }
    benutzt.add(e); gefunden = true;
    const p = packe(b.inhalt, beutel, gegenstaende);
    beutel = p.beutel;
    for (const [g, n] of Object.entries(p.genommen)) genommen[g] = (genommen[g] ?? 0) + n;
    if (anzahl(p.rest)) bleibt.push({ region: b.region, x: e.x, z: e.z, inhalt: p.rest });
  }
  return gefunden ? { stand: { beutel, buendel: bleibt }, genommen } : null;
}
