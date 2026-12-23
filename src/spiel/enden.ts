/**
 * BRACHLAND — welche Enden offenstehen (Story-Bibel v2 §5, D801)
 *
 * „Erspielt, nicht gewählt“: Ein Ende steht offen, wenn in genügend Regionen der Faden seiner Fraktion hält. Fäden,
 * Schwelle und Texte stehen in `content/enden.json`; hier steht nur die Rechnung gegen den Spielstand. Nichts davon
 * wird gespeichert, und die Entscheidung verändert den Spielstand nicht: Der Stand davor bleibt spielbar.
 *
 * Reines Modul ohne three.js und React (`tests/enden.test.ts`).
 */
import type { Ende, Enden } from '../data/schema.js';
import { gilt, type Weltstand } from './wanderfiguren.js';

export interface Endenlage {
  ende: Ende;
  faeden: { region: string; haelt: boolean }[];
  offen: boolean;
}

export const fadenHaelt = (faden: Ende['faeden'][number], w: Weltstand): boolean =>
  faden.wege.some(weg => weg.alle.every(b => gilt(b, w)) && !weg.nicht?.some(b => gilt(b, w)));

/** Rundet auf: 0,6 von zwei Regionen sind zwei, von fünf drei. */
export const noetigeFaeden = (enden: Pick<Enden, 'mindestAnteil'>, regionen: number): number =>
  Math.max(1, Math.ceil(enden.mindestAnteil * regionen - 1e-9));

/** Hört das Rohr zu? Vorher gibt es nichts zu entscheiden. */
export const entscheidungReif = (enden: Pick<Enden, 'voraussetzung'>, w: Weltstand): boolean =>
  enden.voraussetzung.every(b => gilt(b, w));

/** `anteil`: unberührte Reviere je Region. Ein Faden im Œntal misst sich am Œntal, auch wenn man im Moor steht. */
export function endenlage(enden: Enden, w: Weltstand, anteil?: (region: string) => number): Endenlage[] {
  const reif = entscheidungReif(enden, w);
  return enden.enden.map(ende => {
    const faeden = ende.faeden.map(f => ({ region: f.region, haelt: fadenHaelt(f, anteil ? { ...w, unberuehrtAnteil: anteil(f.region) } : w) }));
    return { ende, faeden,
      offen: reif && faeden.filter(f => f.haelt).length >= noetigeFaeden(enden, faeden.length) };
  });
}

/** Die Enden mit der Entscheidung am Werksleib statt am Steigrohr (ADR-0023). Ohne den Block bleibt alles, wie es ist. */
export function endenImAschefeld(enden: Enden): Enden {
  const a = enden.aschefeld;
  return a ? { ...enden, ort: a.ort, voraussetzung: [...enden.voraussetzung, ...a.voraussetzung],
    enden: enden.enden.map(e => ({ ...e, faeden: [...e.faeden, { region: a.ort.region, wege: a.faeden[e.id] }] })) } : enden;
}

/** Vorgabe aus den Daten; `?enden=1` und `?enden=0` übersteuern sie für Proben. */
export const endenAktiv = (enden: Pick<Enden, 'aktiv'>, suche: string): boolean => {
  const wahl = new URLSearchParams(suche).get('enden');
  return wahl === null ? enden.aktiv : wahl === '1';
};
