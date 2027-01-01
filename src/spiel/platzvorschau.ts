/** Spielzeit in echten ms. Pausen, verdeckte Tabs und vorgespulte Tageszeit zählen nicht. */
export function neueSpielzeit() {
  let ms = 0, seit: number | undefined;
  return {
    lade(stand = 0) { ms = stand; seit = undefined; },
    laeuft(an: boolean, jetzt: number) {
      if (an) seit ??= jetzt;
      else if (seit !== undefined) { ms += Math.max(0, jetzt - seit); seit = undefined; }
    },
    lies(jetzt: number) { return Math.floor(ms + (seit === undefined ? 0 : Math.max(0, jetzt - seit))); },
  };
}

export function zeitangabe(ms: number): string {
  const minuten = Math.floor(ms / 60_000);
  return minuten < 60 ? minuten + ' Min.' : Math.floor(minuten / 60) + ' Std. ' + (minuten % 60) + ' Min.';
}

/** Das Vorschaubild im Menü: drei Spalten, mittiger Ausschnitt, nichts gestaucht. Die Güte sinkt, bis das Bild ins Format passt. */
export const VORSCHAU = { breite: 384, hoehe: 216, gueten: [.78, .5, .3], hoechstens: 40_000, abstandMs: 60_000 } as const;
export function ausschnitt(breite: number, hoehe: number): [number, number, number, number] {
  const faktor = Math.min(breite / VORSCHAU.breite, hoehe / VORSCHAU.hoehe), w = VORSCHAU.breite * faktor, h = VORSCHAU.hoehe * faktor;
  return [(breite - w) / 2, (hoehe - h) / 2, w, h];
}

/**
 * Hält das letzte fertige Vorschaubild bereit (D1806). Aufgenommen wird nebenher im laufenden Spiel, das Speichern wartet nie
 * darauf: Auf dem M1 kostete das Auslesen beim Speichern jedes Mal 94 bis 121 ms. Dafür darf das Bild bis zu einer Minute alt sein.
 * `hier` ist die Region dieser Seite. Ein Bild gilt nur für sie und nur für den Stand, der bei der Aufnahme geladen war.
 */
export function neuesPlatzbild(hier: string) {
  let bild: string | undefined, region: string | undefined, fassung = 0, zuletzt = -Infinity, unterwegs = false, verlangt = false;
  return {
    lade(stand: { region: string; vorschau?: string }) { bild = stand.vorschau; region = stand.region; fassung++; zuletzt = -Infinity; verlangt = false; },
    /** Was jetzt gespeichert wird. Nach einer Rast entsteht beim nächsten laufenden Bild ein neues. */
    lies(standregion: string, rast = false): string | undefined {
      if (standregion !== region) { region = standregion; bild = undefined; fassung++; }
      if (rast) verlangt = true;
      return bild;
    },
    faellig: (jetzt: number) => !unterwegs && region === hier && (verlangt || jetzt - zuletzt >= VORSCHAU.abstandMs),
    /** Misslingt die Aufnahme, bleibt das alte Bild, und es geht nach einer Minute weiter. */
    async nimm(jetzt: number, aufnahme: () => Promise<string | undefined>): Promise<void> {
      const meine = fassung;
      unterwegs = true; verlangt = false; zuletzt = jetzt;
      try { const neu = await aufnahme(); if (neu && meine === fassung) bild = neu; }
      catch { /* Ein nicht lesbares Bild darf den Spielstand nicht kosten. */ }
      finally { unterwegs = false; }
    },
  };
}
