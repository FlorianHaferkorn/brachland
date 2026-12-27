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
