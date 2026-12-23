/**
 * BRACHLAND — Anzeigen im Spiel einzeln abschaltbar (D573, D574: „jede Anzeige einzeln abschaltbar“)
 *
 * Jede Anzeige, die es heute gibt, ist eine Einstellung `anzeige-…` in `content/einstellungen.json` (Gruppe
 * `anzeige`, Schalter, Standard an — also ohne sichtbare Änderung für den, der nichts verstellt). Angeboten werden
 * sie im Menü unter System → Anzeigen (`ui/Pausenbildschirm.tsx`).
 *
 * **Nur Anzeigen, die es gibt:** `tests/anzeigen.test.ts` vergleicht `ANZEIGE_EINSTELLUNGEN` mit den Daten und mit
 * jedem `wert('anzeige-…')` unter `src/` — eine Zeile ohne Leser wäre eine Lüge im Menü, ein Leser ohne Zeile eine
 * Anzeige, die man nicht loswird. Darum stehen die Lesestellen hier und in `Kampfanzeige.tsx`/`Kampfplatz.tsx`
 * wörtlich da, nicht über eine zusammengesetzte id.
 *
 * Bewusst **nicht** abschaltbar: der Griff-Hinweis und der Ring der Marke (das Reinigen-Fenster ist ohne sie nicht
 * lesbar, Doc §5), die Knöpfe „Rasten/Ansprechen“ und der Menüknopf (Bedienung, keine Anzeige auf dem Tastbildschirm).
 */
import { useSyncExternalStore } from 'react';
import { einstellungen, type EinstellungsSpeicher } from './einstellungen.js';

/** Reihenfolge wie im Menü: erst der Kampf, dann das Gehen, zuletzt die Werkzeuge. */
export const ANZEIGE_EINSTELLUNGEN = [
  'anzeige-leben', 'anzeige-leben-warnung', 'anzeige-trefferrand', 'anzeige-gegner', 'anzeige-zielmarke',
  'anzeige-linien', 'anzeige-kampfmeldung', 'anzeige-marke', 'anzeige-funke', 'anzeige-tastenhilfe',
  'anzeige-ausdauer', 'anzeige-witterung', 'anzeige-hinweise', 'anzeige-beutel', 'anzeige-gleitflug',
  'anzeige-daumen', 'anzeige-tageszeit', 'anzeige-bildrate', 'anzeige-messung',
] as const;

/** Was `main.tsx` zeigt. Die Kampfanzeige und die Zielmarke lesen ihre Schalter je Bild selbst. */
export interface Anzeigen {
  ausdauer: boolean; witterung: boolean; hinweise: boolean; beutel: boolean; gleitflug: boolean;
  daumen: boolean; tageszeit: boolean; bildrate: boolean; messung: boolean; tastenhilfe: boolean;
}

/** Ein Schalter gilt als an, solange er nicht ausdrücklich aus ist. */
const an = (w: unknown) => w !== false;

export function leseAnzeigen(e: EinstellungsSpeicher): Anzeigen {
  return {
    ausdauer: an(e.wert('anzeige-ausdauer')),
    witterung: an(e.wert('anzeige-witterung')),
    hinweise: an(e.wert('anzeige-hinweise')),
    beutel: an(e.wert('anzeige-beutel')),
    gleitflug: an(e.wert('anzeige-gleitflug')),
    daumen: an(e.wert('anzeige-daumen')),
    tageszeit: an(e.wert('anzeige-tageszeit')),
    bildrate: an(e.wert('anzeige-bildrate')),
    messung: an(e.wert('anzeige-messung')),
    tastenhilfe: an(e.wert('anzeige-tastenhilfe')),
  };
}

/** Schalter der Kampfanzeige — gelesen je Bild in `ui/Kampfanzeige.tsx`. */
export function leseKampfanzeigen(e: EinstellungsSpeicher) {
  return {
    leben: an(e.wert('anzeige-leben')),
    warnung: an(e.wert('anzeige-leben-warnung')),
    rand: an(e.wert('anzeige-trefferrand')),
    gegner: an(e.wert('anzeige-gegner')),
    linien: an(e.wert('anzeige-linien')),
    meldung: an(e.wert('anzeige-kampfmeldung')),
    marke: an(e.wert('anzeige-marke')),
    funke: an(e.wert('anzeige-funke')),
    tasten: an(e.wert('anzeige-tastenhilfe')),
  };
}

let fassung = 0;
let zuletzt: { fassung: number; wert: Anzeigen } | null = null;
const abonniere = (fn: () => void) => einstellungen().abonniere('*', id => { if (id.startsWith('anzeige-')) { fassung++; fn(); } });
const lies = () => {
  if (!zuletzt || zuletzt.fassung !== fassung) zuletzt = { fassung, wert: leseAnzeigen(einstellungen()) };
  return zuletzt.wert;
};

/** Die Schalter für React, neu bei jeder Änderung einer `anzeige-…`-Einstellung. */
export function benutzeAnzeigen(): Anzeigen {
  return useSyncExternalStore(abonniere, lies, lies);
}
