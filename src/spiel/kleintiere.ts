/**
 * BRACHLAND — Kleintiere reinigen, ohne Kampf (D901)
 *
 * Vögel und Kleintiere kämpfen nicht (ADR-0007 §3). Damit blieben 170 der 290 befallenen Tiere im Œntal ohne jede
 * Handlung, und Hase und Murmeltier brauchten für ihre Aufträge den alten Rundenkampf (D804). Hier legt die Figur die
 * Marke auf: langsam herangehen, stillhalten, eine Ladung. Wer angerannt kommt, schreckt das Tier auf und wartet.
 *
 * Reichweite und Ladung sind die der Marke (`content/reinigen.json`), Arten und Zeiten stehen in
 * `content/kleintiere.json`. Gebucht wird wie nach einem Kampf (`folgenDerBegegnung`): Läuterung, Revier, Zähler und
 * Aufträge zählen das Tier wie jedes andere. So hatte D393 gerechnet (280 befallene Tiere im Œntal).
 *
 * D1802: Ein Kleintier, das nur noch zu erlösen ist (`erloesen`), nimmt die Marke genauso an und stirbt daran.
 *
 * D904: Will ein angenommener Auftrag das Tier nur los sein (`besiege`), genügt es, darauf zuzurennen: Es läuft weg und
 * zählt. Das ist keine Tötung und keine Reinigung, deshalb ein eigenes Feld (`vertrieben`) ohne Läuterung und Revier.
 *
 * Vorgabe seit D1363, `?kleintiere=0` zeigt den alten Stand. Ohne three.js und React.
 */
import KLEINTIERE_ROH from '../../content/kleintiere.json';
import REINIGEN_ROH from '../../content/reinigen.json';
import { Kleintiere, ReinigenDaten } from '../data/schema.js';
import { wildbegegnungsArt } from '../kampf/gegnerregister.js';
import { folgenDerBegegnung } from './begegnungen.js';
import { markenLadung } from './marke.js';
import type { Zaehlweise } from './erloesung.js';
import type { Begegnung } from './reviere.js';
import { vorgabeAn } from './region.js';
import type { Spielstand } from './spielstand.js';

export const KLEINTIERE_AN = vorgabeAn('kleintiere');
export const KLEINTIERE = Kleintiere.parse(KLEINTIERE_ROH);
const REINIGEN = ReinigenDaten.parse(REINIGEN_ROH);
export const GRIFFWEITE = REINIGEN.reichweite;

const ARTEN: ReadonlySet<string> = new Set(KLEINTIERE.arten);

/** Nimmt dieses befallene Tier die Marke ohne Kampf an? Wer in dieser Region kämpft (Molch im Fahlmoos), nicht. */
export const istKleintier = (kreatur: string, region: string): boolean =>
  ARTEN.has(kreatur) && wildbegegnungsArt(kreatur, region, true, false, false) === null;

export interface Nahtier { id: string; kreatur: string; x: number; z: number; abstand: number;
  /** Ein laufender Auftrag will es los sein. */ jagd?: boolean;
  /** Ohne Befall nimmt es die Marke nicht an. */ gesund?: boolean;
  /** Befallstufe, von 0 gezählt (`mutationBei`). */ mutation?: number }

/**
 * Lage der Annäherung. `scheu`: noch aufgeschreckt; `leer`: keine Ladung; `bereit`: Marke auflegen geht; `jagbar`: ein
 * Auftrag will es los sein, Losrennen genügt.
 */
export type Kleintierlage = 'fern' | 'jagbar' | 'vertrieben' | 'scheu' | 'leer' | 'bereit' | 'haelt' | 'fertig';
export interface Annaeherung { lage: Kleintierlage; tier: Nahtier | null; /** Sekunden, bis es sich beruhigt hat. */ schreck: number; /** 0…1 */ fortschritt: number }
export const KEINE_ANNAEHERUNG: Annaeherung = { lage: 'fern', tier: null, schreck: 0, fortschritt: 0 };

/**
 * Ein Zeitschritt. `tier` ist das nächste Kleintier im Blickfeld der Begegnung (4,5 m), `tempo` das der Figur in m/s,
 * `greift` der frische Druck auf die Aktionstaste.
 */
export function naehere(a: Annaeherung, tier: Nahtier | null, tempo: number, dt: number, ladung: number, greift: boolean): Annaeherung {
  if (!tier) return KEINE_ANNAEHERUNG;
  const dasselbe = a.tier?.id === tier.id;
  if (tier.jagd && tempo > KLEINTIERE.schrecktempo) return { lage: 'vertrieben', tier, schreck: 0, fortschritt: 0 };
  const schreck = tempo > KLEINTIERE.schrecktempo ? KLEINTIERE.beruhigungS : Math.max(0, (dasselbe ? a.schreck : 0) - dt);
  const ruht = { tier, schreck, fortschritt: 0 };
  if (schreck > 0) return { ...ruht, lage: 'scheu' };
  const sonst = tier.jagd ? 'jagbar' as const : null;
  if (tier.gesund || tier.abstand > GRIFFWEITE) return { ...ruht, lage: sonst ?? 'fern' };
  if (ladung < REINIGEN.ladung) return { ...ruht, lage: sonst ?? 'leer' };
  if (dasselbe && a.lage === 'haelt') {
    const fortschritt = Math.min(1, a.fortschritt + dt / KLEINTIERE.dauerS);
    return { tier, schreck, fortschritt, lage: fortschritt >= 1 ? 'fertig' : 'haelt' };
  }
  return { ...ruht, lage: greift ? 'haelt' : 'bereit' };
}

/** Das gereinigte oder erlöste Tier in den Stand buchen, wie nach einem Kampf. `null`, wenn die Ladung fehlt oder es schon erledigt ist. */
export function reinigeKleintier(s: Spielstand, tier: Nahtier, region: string, zeit: number, erloesen = false, als?: Zaehlweise):
  { stand: Pick<Spielstand, 'gereinigt' | 'marke' | 'gesehen'> & Partial<Pick<Spielstand, 'besiegt' | 'erloest' | 'liegende' | 'buendel'>>; ereignisse: Begegnung[] } | null {
  const ladung = markenLadung(s);
  if (ladung < REINIGEN.ladung || s.gereinigt.includes(tier.id) || s.erloest?.includes(tier.id)) return null;
  const { stand, ereignisse } = folgenDerBegegnung(s, {
    sieg: true, markenLadung: ladung - REINIGEN.ladung,
    gegner: [{ id: tier.id, art: tier.kreatur, kreatur: tier.kreatur, mensch: false, platz: 1, ausgang: erloesen ? 'erloest' : 'gereinigt', aufgegeben: false, x: tier.x, z: tier.z }],
  }, { begegnung: tier.id, vorkommen: tier.id, region, zeit }, als);
  return { stand: { ...(erloesen && { erloest: stand.erloest, besiegt: stand.besiegt }), ...(stand.liegende !== s.liegende && { liegende: stand.liegende, buendel: stand.buendel }), gereinigt: stand.gereinigt, marke: stand.marke, gesehen: [...new Set([...s.gesehen, tier.kreatur])] }, ereignisse };
}

/** Das verscheuchte Tier in den Stand buchen. `null`, wenn es schon fort, gereinigt oder nicht gemeint ist. */
export function vertreibeKleintier(s: Pick<Spielstand, 'vertrieben' | 'gereinigt' | 'gesehen'>, tier: Nahtier): Pick<Spielstand, 'vertrieben' | 'gesehen'> | null {
  if (!tier.jagd || s.vertrieben?.includes(tier.id) || s.gereinigt.includes(tier.id)) return null;
  return { vertrieben: [...s.vertrieben ?? [], tier.id], gesehen: [...new Set([...s.gesehen, tier.kreatur])] };
}
