/**
 * BRACHLAND — Tausch bei den Bewohnern und Lohn für ruhige Reviere (D899)
 *
 * Beides steht seit D393 in `content/oekonomie.json` und hatte bis D899 keinen Nutzer. Damit fehlte der Nachschub an
 * Reinkulturen: Ein ruhiges Revier gibt einmal Setzling und Reinprobe, zwei Reinproben werden bei der Alten eine
 * Reinkultur, und die braucht man für Verhärtete (D898).
 *
 * Im Spiel erst mit `?tausch=1`. Ohne three.js und React.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import { istRuhig, revierZustaende, type Revierregeln, type Revierwelt } from './reviere.js';
import { AUSRUESTUNG_AN, schalterAn } from './region.js';
import type { Spielstand } from './spielstand.js';

export const TAUSCH_AN = AUSRUESTUNG_AN || schalterAn('tausch');

type Menge = Readonly<Record<string, number>>;
export interface Tausch { id: string; bei: string; gibt: Menge; nimmt: Menge; braucht?: string; /** Auftrag, der ihn ebenso öffnet (D902). */ nach?: string; jeRast: boolean; /** D913: Wer es hat, bekommt es nicht noch einmal. */ einmal?: true }
export interface Tauschzeile extends Tausch { /** Statt der Warenliste, wenn es keine Ware ist (Ausbau, D900). */ name?: string; kann: boolean; /** Bis zur nächsten Rast vergeben. */ ruht: boolean }
type Tauschstand = Pick<Spielstand, 'beutel' | 'reviere' | 'getauscht'> & Partial<Pick<Spielstand, 'auftraege'>>;

const menge = (roh: object): Menge => Object.fromEntries(Object.entries(roh).filter((e): e is [string, number] => typeof e[1] === 'number'));

/** Die ID steht im Spielstand (`getauscht`), sie hängt deshalb an Ort und Ware und nicht an der Reihenfolge der Daten. */
export const TAUSCHE: readonly Tausch[] = OEKONOMIE_ROH.tausch.map(t => ({
  id: `${t.bei}:${Object.keys(t.gibt).join('+')}`, bei: t.bei, gibt: menge(t.gibt), nimmt: menge(t.nimmt),
  ...('braucht' in t && t.braucht ? { braucht: t.braucht } : {}), ...('nach' in t && t.nach ? { nach: t.nach } : {}), jeRast: 'jeRast' in t && t.jeRast === true, ...('einmal' in t && t.einmal ? { einmal: true as const } : {}),
}));

/**
 * Was dieser Bewohner gerade tauscht. Fehlt das nötige Wissen, steht das Angebot nicht da. Wissen kommt aus einem Fund
 * oder, seit D902, vom Bewohner selbst: Wer der Schmiedin oder der Magd geholfen hat, darf auch ohne Fund tauschen.
 * `ohneWirkung` nennt Ware, die im Spiel noch nichts tut (heute die Chitinweste): Dafür nimmt niemand Material.
 */
export function tauscheBei(ort: string, s: Tauschstand, ohneWirkung: (gegenstand: string) => boolean): Tauschzeile[] {
  return TAUSCHE.filter(t => t.bei === ort && (!t.braucht || (s.beutel[t.braucht] ?? 0) > 0 || (!!t.nach && s.auftraege?.[t.nach] === 'abgeholt')) && !Object.keys(t.gibt).some(g => ohneWirkung(g) || t.einmal && (s.beutel[g] ?? 0) > 0))
    .map(t => {
      const ruht = t.jeRast && s.getauscht?.[t.id] === s.reviere.rasten;
      return { ...t, ruht, kann: !ruht && Object.entries(t.nimmt).every(([g, n]) => (s.beutel[g] ?? 0) >= n) };
    });
}

/** Einmal tauschen. `null`, wenn es gerade nicht geht. */
export function tausche(id: string, s: Tauschstand, ohneWirkung: (gegenstand: string) => boolean): Pick<Spielstand, 'beutel' | 'getauscht'> | null {
  const t = tauscheBei(id.split(':')[0], s, ohneWirkung).find(x => x.id === id);
  if (!t?.kann) return null;
  const beutel = { ...s.beutel };
  for (const [g, n] of Object.entries(t.nimmt)) beutel[g] -= n;
  for (const [g, n] of Object.entries(t.gibt)) beutel[g] = (beutel[g] ?? 0) + n;
  return { beutel, getauscht: t.jeRast ? { ...s.getauscht, [t.id]: s.reviere.rasten } : s.getauscht };
}

/**
 * Lohn für jedes Revier, das ruhig geworden ist und noch nichts gegeben hat. `null`, wenn keines offen ist.
 * `ruhelohn` merkt sich die Reviere: Kippt eines später und wird wieder ruhig, zahlt es nicht noch einmal.
 */
export function ruhelohn(welt: Revierwelt, regeln: Revierregeln,
  s: Spielstand): { stand: Pick<Spielstand, 'beutel' | 'ruhelohn'>; reviere: string[]; gibt: Record<string, number> } | null {
  const schon = new Set(s.ruhelohn);
  const reviere = [...revierZustaende(welt, s).values()].filter(z => istRuhig(z, regeln) && !schon.has(z.revier.id)).map(z => z.revier.id).sort();
  if (!reviere.length) return null;
  const gibt: Record<string, number> = {}, beutel = { ...s.beutel };
  for (const [g, n] of Object.entries(menge(OEKONOMIE_ROH.marke.ruhigesRevier))) {
    gibt[g] = n * reviere.length;
    beutel[g] = (beutel[g] ?? 0) + gibt[g];
  }
  return { stand: { beutel, ruhelohn: [...schon, ...reviere] }, reviere, gibt };
}
