/**
 * BRACHLAND — Ein voller Eimer in der Hand (D867)
 *
 * Wer geht, verliert nichts; wer rennt, verschüttet, bis der Eimer so leer ist, dass bei diesem Tempo nichts mehr
 * überschwappt. Zum Kämpfen muss er am Boden stehen. Am Ende gibt man ihn ab oder schüttet ihn aus, und wer davon
 * getrunken hat, zeigt sich in den Tagen danach. Zahlen in `content/stueck/der-eimer.json`. Rein, ohne three.js.
 *
 * Wirklichkeit: Wasser steht im bewegten Eimer schräg, der freie Rand entscheidet. Darum hängt der Verlust an Tempo
 * **und** Füllstand, und ein halb leerer Eimer schwappt nicht. Abweichung zugunsten des Spiels: Im Laufschritt der Figur
 * (4,2 m/s, Zeitfaktor 3) schwappt nichts, weil das hier das Gehen ist. Die 7,5 kg bremsen nicht.
 */
import type { Eimerstand, Stueck } from '../data/schema.js';
import { stueckausgang, type Stueckstand } from './stueck.js';

export type Eimerregeln = NonNullable<Stueck['eimer']>;
export type Punkt = readonly [number, number];
/** Was ein Gespräch über das Wasser wissen kann. `leer`: in der Hand oder abgestellt, aber zu wenig zum Abgeben. */
export type Wasserlage = 'keins' | 'voll' | 'leer' | 'abgegeben' | 'ausgeschuettet';

const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const imSpiel = (e: Eimerstand | undefined): e is Eimerstand & { wo: 'hand' | 'steht' } => e?.wo === 'hand' || e?.wo === 'steht';

/** Am Becken schöpfen, auch noch einmal nach dem Verschütten. Wer abgegeben oder ausgeschüttet hat, ist fertig. */
export function schoepfe(r: Eimerregeln, e: Eimerstand | undefined, wer: Punkt, becken: Punkt): Eimerstand | undefined {
  if (e && !imSpiel(e)) return e;
  if (abstand(wer, becken) > r.reichweite || (e?.wo === 'steht' && abstand(wer, e.ort!) > r.reichweite)) return e;
  return { wo: 'hand', fuellung: r.fuellung };
}

/** So voll darf der Eimer bei diesem Tempo sein, ohne dass etwas überschwappt. */
export function haelt(r: Eimerregeln, tempo: number): number {
  const { ruhigBis, rennen, restBeimRennen } = r.schwappen;
  return 1 - (1 - restBeimRennen) * Math.min(1, Math.max(0, (tempo - ruhigBis) / (rennen - ruhigBis)));
}

/** Ein Stück Weg mit dem Eimer. Unabhängig von der Bildrate. `verschuettet` in Litern, für Ton und Spritzer. */
export function trage(r: Eimerregeln, e: Eimerstand, tempo: number, dt: number): { stand: Eimerstand; verschuettet: number } {
  const grenze = haelt(r, tempo);
  if (e.wo !== 'hand' || e.fuellung <= grenze) return { stand: e, verschuettet: 0 };
  const fuellung = grenze + (e.fuellung - grenze) * Math.exp(-r.schwappen.jeSekunde * dt);
  return { stand: { ...e, fuellung }, verschuettet: (e.fuellung - fuellung) * r.liter };
}

/** Sprung, Treffer, Sturz: ein Ruck auf einmal. Ein abgestellter Eimer merkt davon nichts. */
export function ruck(r: Eimerregeln, e: Eimerstand, art: keyof Eimerregeln['ruck']): { stand: Eimerstand; verschuettet: number } {
  if (e.wo !== 'hand') return { stand: e, verschuettet: 0 };
  const fuellung = e.fuellung * (1 - r.ruck[art]);
  return { stand: { ...e, fuellung }, verschuettet: (e.fuellung - fuellung) * r.liter };
}

export const stelleAb = (e: Eimerstand, ort: Punkt): Eimerstand =>
  e.wo === 'hand' ? { ...e, wo: 'steht', ort: [ort[0], ort[1]] } : e;
export function nimmAuf(r: Eimerregeln, e: Eimerstand, wer: Punkt): Eimerstand {
  if (e.wo !== 'steht' || abstand(wer, e.ort!) > r.reichweite) return e;
  return { wo: 'hand', fuellung: e.fuellung };
}

/** Tun, das eine freie Hand braucht. Alles andere (gehen, reden, umsehen) geht mit Eimer. */
export const BRAUCHT_HAENDE = ['kampf', 'waffe', 'klettern', 'schwimmen', 'gleiten', 'rolle', 'reiten'] as const;
export type Handtat = typeof BRAUCHT_HAENDE[number];
/**
 * Vor jeder Handtat aufrufen: Der Eimer wird abgestellt, nie verboten — eine Sperre im Angriff eines Wolfs wäre eine Falle.
 * Im tiefen Wasser gibt es keinen Boden zum Abstellen, dort läuft er leer.
 */
export const vorHandtat = (e: Eimerstand | undefined, tat: Handtat, ort: Punkt): Eimerstand | undefined =>
  !e || e.wo !== 'hand' ? e : tat === 'schwimmen' ? { ...e, fuellung: 0 } : stelleAb(e, ort);

export const wasserlage = (r: Eimerregeln, e: Eimerstand | undefined): Wasserlage =>
  !e ? 'keins' : e.wo !== 'hand' && e.wo !== 'steht' ? e.wo : e.fuellung >= r.genug ? 'voll' : 'leer';
/** Abgeben nur aus der Hand oder neben sich abgestellt, und nur, wenn es sich lohnt. */
export const gibAb = (r: Eimerregeln, e: Eimerstand | undefined, tag: number): Eimerstand | undefined =>
  imSpiel(e) && e.fuellung >= r.genug ? { wo: 'abgegeben', fuellung: e.fuellung, tag } : e;
/**
 * Was „Stellen Sie den Eimer hin“ tut (D873): Reicht das Wasser, ist es abgegeben. Ist kaum noch etwas drin, steht der
 * Eimer trotzdem da und nicht mehr in der Hand; trinken kann davon niemand.
 */
export const stelleHin = (r: Eimerregeln, e: Eimerstand, wo: Punkt, tag: number): Eimerstand => {
  const ab = gibAb(r, e, tag)!;
  return ab === e ? stelleAb(e, wo) : ab;
};
export const schuetteAus = (e: Eimerstand | undefined, tag: number): Eimerstand | undefined =>
  imSpiel(e) ? { wo: 'ausgeschuettet', fuellung: 0, tag } : e;

/** Wer bis heute davon getrunken hat. Für wen es nicht mehr reicht, der trinkt nichts: Verschütten hat eine Folge. */
export function getrunken(r: Eimerregeln, e: Eimerstand | undefined, tag: number): string[] {
  if (e?.wo !== 'abgegeben' || e.tag === undefined) return [];
  const tage = Math.floor(tag) - Math.floor(e.tag);
  return r.trinken.filter(t => e.fuellung >= t.abFuellung && tage >= t.nachTagen).map(t => t.wer);
}

/**
 * Vor wem der gereinigte Wolf zurückgeht. Vor der Magd immer, das war schon vorher so; vor den anderen erst, wenn sie
 * getrunken haben. Mehr sagt das Spiel dazu nicht.
 */
export function weichtVor(s: Stueck, stand: Stueckstand & { eimer?: Eimerstand }, tag: number): string[] {
  if (stueckausgang(s, stand) !== 'gereinigt') return [];
  return [...new Set([s.auftrag.geber, ...(s.eimer ? getrunken(s.eimer, stand.eimer, tag) : [])])];
}
