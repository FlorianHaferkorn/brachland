/**
 * BRACHLAND — Geräte mit Elementangriffen (D410, Entwurf).
 *
 * Kein zweites Elementsystem: Ein Gerät trägt ein Element aus `ELEMENTE` (`src/data/schema.ts`), und
 * seine Wirkung auf ein Tier folgt demselben Kreis wie Moves und Kernfunke — gedämpft mit der Wurzel,
 * genau wie `funkenFaktor` in `echtzeit.ts` (D189): Ein Gerät ist ein Zuschlag, kein Ersatz für den Hieb.
 *
 * Rein, ohne three.js und React. Seit D1380 liest es `echtzeit.ts`: Ein Einsatz ist ein Schlag mit eigenen Zeiten (`einsatz` in den
 * Daten), danach brennt das Getroffene weiter. Es brennt nur das Getroffene, nie die Fläche (D411).
 */
import { schadensfaktor, type Element, type Geraete } from '../data/schema.js';
import { bodenleitung, nachbrandAnteil, type Bodenwetter } from '../engine/wetterelemente.js';

import type { Schlag } from './echtzeit.js';

export type Geraet = Geraete[number];
export type Aufsatz = Geraet['aufsaetze'][number];

/** D1596–D1600. Die liegende Litze leitet über feuchten Boden. Der Treibstab
 * bleibt ein Kontaktgerät. Die Länge des Drahts selbst ändert sich nie. */
export function geraeteReichweite(g: Geraet, a: Aufsatz, bodenkontakt: boolean, wetter?: Bodenwetter): number {
  return wetter && bodenkontakt && g.id === 'zaungeraet' && a.form === 'linie'
    ? a.reichweite + bodenleitung(wetter) : a.reichweite;
}

/** Faktor eines Elements gegen ein Ziel mit diesen Elementen: √ des Kreisfaktors (1,41 · 1 · 0,71). Ohne Element 1. */
export function elementFaktor(element: Element, ziel: readonly Element[] | undefined): number {
  return ziel?.length ? Math.sqrt(schadensfaktor(element, [...ziel])) : 1;
}

export type Wirkung = 'stark' | 'neutral' | 'schwach';
export function wirkung(element: Element, ziel: readonly Element[] | undefined): Wirkung {
  const f = elementFaktor(element, ziel);
  return f > 1.05 ? 'stark' : f < 0.95 ? 'schwach' : 'neutral';
}

/** Schaden und Haltungsschaden eines Aufsatzes gegen ein Ziel — in Einheiten des leichten Klingenhiebs. */
export function trifft(g: Geraet, a: Aufsatz, ziel: readonly Element[] | undefined): { schaden: number; haltung: number; zustandSek: number } {
  const f = elementFaktor(g.element, ziel);
  return { schaden: a.schaden * f, haltung: a.haltung * f, zustandSek: a.zustand ? a.dauerSek * f : 0 };
}

/** Wie oft ein Aufsatz mit einer vollen Füllung auslöst. */
export function einsaetze(g: Geraet, a: Aufsatz): number {
  return Math.floor(g.betriebsstoff.jeFuellung / a.verbrauch + 1e-9);
}

/** Kann dieser Aufsatz töten? Was nicht tötet, zählt beim Zähler nicht als Tötung — es öffnet nur das Fenster. */
export function toetet(a: Aufsatz): boolean {
  return a.schaden > 0;
}

/** Die Geräte, die gegen ein Ziel am stärksten wirken (für Anzeige und Tests). */
export function staerkste(geraete: Geraete, ziel: readonly Element[]): string[] {
  const max = Math.max(...geraete.map(g => elementFaktor(g.element, ziel)));
  return geraete.filter(g => elementFaktor(g.element, ziel) === max).map(g => g.id);
}

// ------------------------------------------------------------------ Einsatz im Kampf (D1380)

const GRAD = Math.PI / 180;
/** Haltung der Figur dabei: linke Hand vorn, Waffe tief. Der Clip ist für den Blasebalg der Räucherkanne gebaut (D414); den linken Arm führt `abflammgeraet.ts`. */
const CLIP = { name: 'Geraet_Blasebalg', hieb: { scheitel: 0.2, durchzug: 0.45 } };

/**
 * Der Stoss als Schlag. `leicht` ist der leichte Klingenhieb, in dessen Einheiten die Daten zählen. Der Schaden der Daten ist der **ganze**:
 * `nachbrand` davon fällt erst im Brennen an. Eine Klinge hält keine Flamme auf (`durch`), und Gas schiebt niemanden zurück.
 */
export function geraetSchlag(g: Geraet, a: Aufsatz, leicht: Pick<Schlag, 'schaden' | 'haltungsschaden'>, zweihand = false, wechsel = false, regenMmH = 0): Schlag {
  const e = a.einsatz!, h = g.handhabung ?? { wechselSek: 2, zweihandVorlauf: 2 }, grund = { nachdrehen: 0, rueckstoss: 0, durch: true, clip: CLIP.name, hieb: CLIP.hieb };
  if (wechsel) return { ...grund, name: 'Kartusche', vorlauf: h.wechselSek, aktiv: 0, erholung: 0.2, reichweite: 0, halbwinkel: 0, schaden: 0, haltungsschaden: 0, kosten: 0, geraet: { element: g.element, nachbrand: 0, dauer: 0, wechsel: true } };
  const schaden = a.schaden * leicht.schaden;
  // Kürzerer Nachbrand bei gleicher Wärmeabgabe je Sekunde. Der Gasstoß bleibt gleich.
  const glimmt = regenMmH && a.zustand === 'brennt' ? nachbrandAnteil({ regenMmH }) : 1;
  return { ...grund, name: a.name, vorlauf: e.vorlauf * (zweihand ? h.zweihandVorlauf : 1), aktiv: e.stoss, erholung: e.erholung, reichweite: a.reichweite, halbwinkel: e.halbwinkelGrad * GRAD,
    schaden: schaden * (1 - e.nachbrand), haltungsschaden: a.haltung * leicht.haltungsschaden, kosten: e.ausdauer,
    geraet: { element: g.element, nachbrand: schaden * e.nachbrand * glimmt, dauer: a.zustand === 'brennt' ? a.dauerSek * glimmt : 0 } };
}

export interface Brand { rest: number; jeSek: number; offen: number; seit: number }
/** Abstand der Schadenspulse beim Nachbrennen, Sekunden. */
export const BRANDPULS = 0.5;

/** Setzt ein Ziel in Brand. Ein zweiter Stoss frischt auf, er stapelt nicht. Der Faktor des Kreises wirkt auf die Dauer, wie in `trifft`. */
export function entzuende(g: NonNullable<Schlag['geraet']>, faktor: number): Brand | undefined {
  return g.dauer > 0 && g.nachbrand > 0 ? { rest: g.dauer * faktor, jeSek: g.nachbrand / g.dauer, offen: 0, seit: 0 } : undefined;
}

/** Ein Teilschritt Brennen; Rückgabe: fälliger Schaden (0 zwischen den Pulsen). */
export function brenne(b: Brand, dt: number): number {
  const t = Math.min(dt, b.rest);
  b.rest = b.rest - t > 1e-9 ? b.rest - t : 0; b.offen += b.jeSek * t; b.seit += t;
  if (b.seit < BRANDPULS - 1e-9 && b.rest > 0) return 0;
  const s = b.offen; b.offen = 0; b.seit = 0;
  return s;
}
