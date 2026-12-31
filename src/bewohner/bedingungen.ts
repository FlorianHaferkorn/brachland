/** BRACHLAND — Bedingungen der Bewohner gegen Welt, Gedächtnis und Augenblick (D862). Rein. */
import type { Bewohnerbedingung, Bewohnergedaechtnis, Gespraech, Taetigkeit } from '../data/schema.js';
import { direktGereinigt, type Lage as Auftragslage } from '../spiel/auftraege.js';
import type { Wasserlage } from '../spiel/eimer.js';
import type { Weltstand } from '../spiel/wanderfiguren.js';
import { ausgangVon, zaehleTaten } from './gedaechtnis.js';

/** Alles, was ein Bewohner im Augenblick wissen kann. */
export interface Augenblick {
  welt: Weltstand;
  auftrag: (id: string) => Auftragslage;
  /** D1106: Ist das Ziel schon erreicht, ob angenommen oder nicht? Fehlt es, gilt `erreicht` nie. */
  erreicht?: (id: string) => boolean;
  /** D1110: Ist dieses Wegelager schon einmal geschlagen? Fehlt es, gilt `lager` nie. */
  lager?: (id: string) => boolean;
  gedaechtnis: Bewohnergedaechtnis;
  /** Spieltage (`uhr.ts`), der Bruchteil ist die Tageszeit. */
  tag: number;
  /** Echte Zeit in ms, wie `Begegnung.zeit`. */
  jetztMs: number;
  waffe: boolean;
  tut: Taetigkeit;
  platz?: string;
  /** Gedächtnis eines anderen Bewohners. */
  andere?: (id: string) => Bewohnergedaechtnis;
  /** D867: das Wasser aus der Mulde. Fehlt außerhalb des Stücks. */
  wasser?: { lage: Wasserlage; getrunken: readonly string[] };
  /** D872: Der gereinigte Wolf ist noch auf dem Weg hierher. */
  wolfUnterwegs?: boolean;
  /** Namen des Gesprächs für fremde IDs; `gespraech.ts` setzt sie ein. */
  bezuege?: Gespraech['bezuege'];
}

/** Name aus `bezuege` → ID; `null` = noch nicht geliefert. Ohne Eintrag ist der Name selbst die ID. */
export function loese(a: Pick<Augenblick, 'bezuege'>, art: keyof Gespraech['bezuege'], name: string): string | null {
  const id = a.bezuege?.[art][name];
  return id === undefined ? name : id;
}
/**
 * Derselbe Augenblick, wie er um Mitternacht war: Für den Tageslauf zählt nur, was an früheren Tagen gesagt wurde.
 * Damit springt niemand mitten am Tag an einen anderen Ort, und eine Folge zeigt sich am nächsten Morgen.
 */
export function zuTagesbeginn(a: Augenblick): Augenblick {
  const heute = Math.floor(a.tag);
  const merker = Object.fromEntries(Object.entries(a.gedaechtnis.merker).filter(([, t]) => t < heute));
  return { ...a, tag: heute, gedaechtnis: { ...a.gedaechtnis, merker } };
}

const zwischen = (n: number, b: { min?: number; max?: number }) =>
  n >= (b.min ?? -Infinity) && n <= (b.max ?? Infinity);
/** Zyklisch: von 0,9 bis 0,2 geht über Mitternacht. */
export const imZeitraum = (t: number, von: number, bis: number) =>
  von <= bis ? t >= von && t < bis : t >= von || t < bis;

export function gilt(b: Bewohnerbedingung, a: Augenblick): boolean {
  const g = a.gedaechtnis;
  switch (b.art) {
    case 'nicht': return !gilt(b.b, a);
    case 'finde': return a.welt.fragmente.includes(loese(a, 'fragmente', b.fragment) ?? '');
    case 'regent': return a.welt.regenten.includes(b.regent);
    case 'heile': return b.direkt ? direktGereinigt(b.regent, a.welt) : a.welt.geheilt.includes(b.regent);
    case 'auftrag': {
      const id = loese(a, 'auftraege', b.auftrag);
      return id !== null && a.auftrag(id) === b.lage;
    }
    case 'erreicht': {
      const id = loese(a, 'auftraege', b.auftrag);
      return id !== null && !!a.erreicht?.(id);
    }
    case 'merker': {
      const t = (b.bei ? a.andere?.(b.bei) : g)?.merker[b.merker];
      return t !== undefined && (!b.vorHeute || Math.floor(t) < Math.floor(a.tag));
    }
    case 'gespraeche': return zwischen(g.gespraeche, b);
    case 'pause': return g.zuletzt !== undefined && a.tag - g.zuletzt >= b.minTage;
    case 'tageszeit': return imZeitraum(((a.tag % 1) + 1) % 1, b.von, b.bis);
    case 'taetigkeit': return b.eine.includes(a.tut);
    case 'platz': return a.platz === b.platz;
    case 'waffe': return a.waffe;
    case 'blut': return (a.welt.begegnungen ?? []).some(e => e.art === 'getoetet'
      && a.jetztMs - e.zeit >= 0 && a.jetztMs - e.zeit < b.minuten * 60_000);
    case 'taten': {
      const n = zaehleTaten(a.welt)[b.was];
      return zwischen(b.seit === 'gespraech' ? n - g.taten[b.was] : n, b);
    }
    case 'ausgang': {
      const id = loese(a, 'begegnungen', b.begegnung);
      return id !== null && ausgangVon(a.welt, id) === b.was;
    }
    case 'lager': return !!a.lager?.(b.lager);
    case 'wolfUnterwegs': return !!a.wolfUnterwegs;
    case 'wasser': return (a.wasser?.lage ?? 'keins') === b.lage;
    case 'getrunken': return !!a.wasser?.getrunken.includes(b.wer);
    case 'anteilGereinigt': {
      const t = zaehleTaten(a.welt), alle = t.getoetet + t.gereinigt;
      return alle >= b.abTaten && zwischen(t.gereinigt / alle, b);
    }
  }
}

export const alleGelten = (wenn: readonly Bewohnerbedingung[] | undefined, a: Augenblick): boolean =>
  !wenn || wenn.every(b => gilt(b, a));
