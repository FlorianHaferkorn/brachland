/**
 * BRACHLAND — Lebensvorrat der Spielfigur über Begegnungen hinweg (D780)
 *
 * Bis D712 baute jede Kampfwelt die Figur mit vollem Leben neu auf: Wer mit 10 % aus einem Kampf ging, stand
 * im nächsten wieder ganz da, und ein Sturz hatte nur dann Folgen, wenn er tödlich war. Jetzt gibt es **einen**
 * Vorrat als Anteil 0…1 des Höchstwerts (ein Anteil überlebt eine spätere Änderung von `lebenMax`):
 *
 * - Der Kampf und die freie Welt lesen und schreiben ihn (`gleicheAb`/`merke`).
 * - Ein Sturz zieht ab (`sturz`), die Zuflucht und das Aufwachen nach einer Niederlage füllen ihn (`VOLL`).
 * - Er steht im Spielstand (`leben`); fehlt er, ist er voll.
 *
 * Kein Nachwachsen ausserhalb der Zuflucht: Wunden schliessen sich nicht in Sekunden (D398). Heilmittel
 * ausserhalb des Kampfs gibt es noch nicht.
 *
 * Renderfrei und ohne DOM (`tests/lebensvorrat.test.ts`).
 */
export const VOLL = 1;

/** Aus dem Spielstand gelesen: fehlend, unsinnig oder leer heisst voll — niemand lädt tot. */
export function ausStand(wert: unknown): number {
  return typeof wert === 'number' && Number.isFinite(wert) && wert > 0 ? Math.min(VOLL, wert) : VOLL;
}

/**
 * Den Vorrat in einen Spielstand schreiben. Voll heisst: das Feld fehlt — so bleiben ältere Stände und
 * unverwundete Figuren unverändert, und „fehlt“ hat überall dieselbe Bedeutung.
 */
export function mitVorrat<T extends { leben?: number }>(stand: T, vorrat: number | undefined): T {
  const neu = { ...stand };
  if (vorrat !== undefined && vorrat < VOLL && vorrat > 0) neu.leben = vorrat;
  else delete neu.leben;
  return neu;
}

/** Schaden ausserhalb der Kampfrechnung (Sturz). `anteil` ist der Verlust, bezogen auf den Höchstwert. */
export function sturz(vorrat: number, anteil: number): number {
  return Math.max(0, vorrat - Math.max(0, anteil));
}

export interface Koerper { leben: number; werte: { lebenMax: number } }

/** Vorrat und Kämpfer, die denselben Körper meinen. */
export interface Abgleich {
  /** Was zuletzt abgeglichen war; weicht der Vorrat davon ab, hat jemand anderes ihn geändert. */
  zuletzt: number | null;
}

/**
 * Vor dem Rechnen: Eine Änderung von aussen (Rast, Sturz, neue Welt) geht in den Kämpfer. Ohne Änderung
 * bleibt der Kämpfer führend — sonst überschriebe der Vorrat den Schaden des laufenden Kampfs.
 */
export function gleicheAb(abgleich: Abgleich, vorrat: number, koerper: Koerper): void {
  if (abgleich.zuletzt !== null && vorrat === abgleich.zuletzt) return;
  koerper.leben = vorrat * koerper.werte.lebenMax;
  abgleich.zuletzt = vorrat;
}

/** Nach dem Rechnen: der Stand des Kämpfers ist der neue Vorrat. */
export function merke(abgleich: Abgleich, koerper: Koerper): number {
  const vorrat = Math.max(0, Math.min(VOLL, koerper.leben / koerper.werte.lebenMax));
  abgleich.zuletzt = vorrat;
  return vorrat;
}
