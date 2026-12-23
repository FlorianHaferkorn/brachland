/**
 * BRACHLAND — Gespräch als Graph (D862)
 *
 * Ein Knoten ist eine Äußerung des Bewohners, eine Antwort ein Zug des Brachgängers. Zwei Regeln halten es lebendig:
 * Kein Satz kommt vor Ablauf von `RUHE_TAGE` wörtlich wieder (`frisch`), und eine Frage, auf die es gerade nichts Neues
 * zu hören gibt, steht nicht zur Wahl. Rein: Jeder Schritt nimmt einen Zustand und gibt einen neuen zurück; was in der
 * Welt geschehen soll (Auftrag, Gabe), steht als `wirkungen` daneben und wird von `main.tsx` ausgeführt.
 */
import { ENDE, type Bewohnergedaechtnis, type Fassung, type Gespraech, type Gespraechsantwort, type Gespraechsfolge,
         type Gespraechsknoten } from '../data/schema.js';
import { alleGelten, loese, type Augenblick } from './bedingungen.js';
import { frisch, hoere, merke, schliesseGespraech, wortlaut, zaehleTaten } from './gedaechtnis.js';

export type Wirkung = Extract<Gespraechsfolge, { art: 'auftrag' | 'gib' | 'wasser' }>;
export interface Gespraechslauf {
  knoten: string;
  fassung: Fassung;
  antworten: Gespraechsantwort[];
  gedaechtnis: Bewohnergedaechtnis;
}
export interface Schritt { lauf: Gespraechslauf | null; gedaechtnis: Bewohnergedaechtnis; wirkungen: Wirkung[] }

/** Einstiege mit `einmal` hinterlassen diesen Vermerk unter den Merkern. */
const einstiegsmerker = (knoten: string) => `einstieg:${knoten}`;

/** Ungehörtes zuerst, in der Reihenfolge der Daten; sonst das am längsten Zurückliegende. */
export function waehleFassung(fassungen: readonly Fassung[], a: Augenblick, still = false): Fassung | undefined {
  const g = a.gedaechtnis;
  const moeglich = fassungen.filter(f => alleGelten(f.wenn, a) && (still || frisch(g, f, a.tag)));
  let beste: Fassung | undefined, alt = Infinity;
  for (const f of moeglich) {
    const t = g.gehoert[wortlaut(f)] ?? -Infinity;
    if (t < alt) { beste = f; alt = t; }
  }
  return beste;
}

export const antwortenVon = (d: Gespraech, k: Gespraechsknoten): Gespraechsantwort[] =>
  [...k.antworten, ...(k.liste ? d.listen[k.liste] : [])];

function offeneAntworten(d: Gespraech, k: Gespraechsknoten, a: Augenblick): Gespraechsantwort[] {
  const erlaubt = antwortenVon(d, k).filter(x => alleGelten(x.wenn, a));
  const neu = erlaubt.filter(x => {
    if (x.nach === ENDE) return true;
    const ziel = d.knoten[x.nach];
    return !!waehleFassung(ziel.fassungen, a, ziel.still);
  });
  return neu.length ? neu : [{ text: '[Gehen.]', nach: ENDE }];
}

function wende(folgen: readonly Gespraechsfolge[] | undefined, a: Augenblick, wirkungen: Wirkung[]) {
  let g = a.gedaechtnis;
  for (const f of folgen ?? []) {
    if (f.art === 'merke') g = merke(g, f.merker, a.tag);
    else if (f.art === 'auftrag') {
      const id = loese(a, 'auftraege', f.auftrag);
      if (id !== null) wirkungen.push({ ...f, auftrag: id });
    }
    else wirkungen.push(f);
  }
  return g;
}

function betrete(d: Gespraech, id: string, a: Augenblick, wirkungen: Wirkung[]): Schritt {
  const k = d.knoten[id];
  const fassung = waehleFassung(k.fassungen, a, k.still);
  if (!fassung) return beende(a, wirkungen);
  const g = hoere(wende(k.folgen, a, wirkungen), fassung, a.tag);
  return { lauf: { knoten: id, fassung, antworten: offeneAntworten(d, k, { ...a, gedaechtnis: g }), gedaechtnis: g },
    gedaechtnis: g, wirkungen };
}

/** D919: Hat er gerade etwas zu besprechen, oder bliebe es beim letzten, stillen Einstieg? */
export const hatAnliegen = (d: Gespraech, a: Augenblick): boolean => beginne(d, a).lauf?.knoten !== d.einstiege.at(-1)!.knoten;

/** Den Bewohner ansprechen. Er antwortet immer, und sei es mit einer Geste. */
export function beginne(d: Gespraech, augenblick: Augenblick): Schritt {
  const a = { ...augenblick, bezuege: d.bezuege };
  for (const e of d.einstiege) {
    const k = d.knoten[e.knoten];
    if (e.einmal && a.gedaechtnis.merker[einstiegsmerker(e.knoten)] !== undefined) continue;
    if (!alleGelten(e.wenn, a) || !waehleFassung(k.fassungen, a, k.still)) continue;
    const g = e.einmal ? merke(a.gedaechtnis, einstiegsmerker(e.knoten), a.tag) : a.gedaechtnis;
    return betrete(d, e.knoten, { ...a, gedaechtnis: g }, []);
  }
  throw new Error(`Gespräch ${d.id}: kein Einstieg passt`);
}

export function antworte(d: Gespraech, wahl: Gespraechsantwort, augenblick: Augenblick): Schritt {
  const a = { ...augenblick, bezuege: d.bezuege };
  const wirkungen: Wirkung[] = [];
  const g = wende(wahl.folgen, a, wirkungen);
  const danach = { ...a, gedaechtnis: g };
  return wahl.nach === ENDE ? beende(danach, wirkungen) : betrete(d, wahl.nach, danach, wirkungen);
}

/** Auch wer das Fenster schließt, hat gesprochen. */
export const beende = (a: Augenblick, wirkungen: Wirkung[] = []): Schritt =>
  ({ lauf: null, gedaechtnis: schliesseGespraech(a.gedaechtnis, a.tag, zaehleTaten(a.welt)), wirkungen });
