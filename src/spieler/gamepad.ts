/**
 * BRACHLAND — Gamepad über die Gamepad API (D415, A-29 (5): vor dem ersten Fremdtest, Grundbelegung fest)
 *
 * **Ein Weg für alle Geräte.** Knöpfe werden zu Codes (`Pad:A`, `Pad:RB` …) und als synthetische
 * `keydown`/`keyup` am `window` gemeldet — denselben Weg, den die Galerie-Vorführung (`Kampfplatz.tsx`)
 * und die Touch-Knöpfe (`main.tsx`) schon gehen. Wer Aktionen über `spieler/eingabe.ts` liest, bekommt das
 * Gamepad damit ohne eigene Verdrahtung. Die Sticks sind Achsen: `padAchsen()` liest `steuerung.ts` je Bild.
 *
 * Reine Teile (`totzone`, `knopfCodes`, `Doppelknopf`, `ruck`) sind ohne Browser getestet
 * (`tests/eingabe.test.ts`); `starteGamepad` ist die dünne Browser-Seite.
 *
 * Nicht erprobt: Verhalten an echten Geräten (Xbox, DualSense, 8BitDo) und in Safari — nur
 * `mapping === 'standard'` wird gelesen, andere Geräte bleiben stumm (MDN „Gamepad.mapping“).
 */
import { CONTROLLER } from './controller.js';
import { BELEGUNG_DATEN, umgeschaltet } from './eingabe.js';

/** Standardzuordnung der Gamepad API: Knopfindex → Name. */
export const PAD_KNOEPFE = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Start', 'L3', 'R3',
  'Hoch', 'Runter', 'Links', 'Rechts', 'Home'] as const;
/** Ab welchem Wert ein analoger Abzug (LT/RT) als gedrückt gilt. */
const ABZUG_SCHWELLE = 0.5;

/**
 * Radiale Totzone mit Neuskalierung: unter `zone` null, darüber linear von 0 bis 1 — sonst springt der
 * Ausschlag an der Kante der Totzone von 0 auf `zone`. Radial statt je Achse, damit Diagonalen nicht
 * einrasten.
 */
export function totzone(x: number, y: number, zone: number): [number, number] {
  const laenge = Math.hypot(x, y);
  if (laenge <= zone || laenge === 0) return [0, 0];
  const neu = Math.min(1, (laenge - zone) / (1 - zone));
  return [x / laenge * neu, y / laenge * neu];
}

/** Gedrückte Knöpfe eines Pads als Codes. */
export function knopfCodes(knoepfe: readonly { pressed: boolean; value: number }[]): Set<string> {
  const aus = new Set<string>();
  knoepfe.forEach((k, i) => {
    const name = PAD_KNOEPFE[i];
    if (!name) return;
    const analog = i === 6 || i === 7;
    if (analog ? k.value >= ABZUG_SCHWELLE : k.pressed) aus.add(`Pad:${name}`);
  });
  return aus;
}

/**
 * Ein Knopf, zwei Aktionen nach Druckdauer (Gattung: B tippen = Rolle, B halten = Rennen). Tippen
 * meldet beim Loslassen, Halten ab der Schwelle — die Rolle kommt also um die Druckdauer später als
 * auf der Tastatur (unter 0,3 s). Gibt die Codes zurück, die jetzt gedrückt/losgelassen werden.
 */
export class Doppelknopf {
  private seit: number | null = null;
  private haelt = false;
  private direkt = false;
  private tippVerworfen = false;
  constructor(readonly tippen: string, readonly halten: string, readonly schwelleS: number) {}
  schritt(gedrueckt: boolean, jetztS: number, direkt = false): { runter: string[]; hoch: string[] } {
    const runter: string[] = [], hoch: string[] = [];
    // D1462: Im Spiel entscheidet die gemeinsame Ausweichtaste über die Dauer.
    // Bis zum Loslassen beim selben Verfahren bleiben, auch über einen Menüwechsel.
    if (gedrueckt && this.seit === null) {
      this.seit = jetztS;
      this.direkt = direkt;
      if (direkt) runter.push(this.tippen);
    }
    if (this.direkt) {
      if (!gedrueckt) {
        hoch.push(this.tippen);
        this.direkt = false; this.seit = null; this.tippVerworfen = false;
      }
      return { runter, hoch };
    }
    if (gedrueckt && !this.haelt && this.seit !== null && jetztS - this.seit >= this.schwelleS) {
      this.haelt = true; runter.push(this.halten);
    }
    if (!gedrueckt && this.seit !== null) {
      if (this.haelt) hoch.push(this.halten);
      // Bei einer langen Lücke zwischen zwei Abfragen darf ein gehaltener Knopf keine Rolle auslösen.
      else if (!this.tippVerworfen && (!CONTROLLER || jetztS - this.seit < this.schwelleS)) {
        runter.push(this.tippen); hoch.push(this.tippen);
      }
      this.seit = null; this.haelt = false; this.tippVerworfen = false;
    }
    return { runter, hoch };
  }

  /** Ein bereits begonnener Druck darf nach einem Wechsel noch zum Halten werden. */
  verwerfeTipp(): void {
    if (this.seit !== null) this.tippVerworfen = true;
  }

  /** Ein Geräteverlust beendet nur eine gemeldete Halteaktion. Er ist kein Tipp. */
  trenne(): string[] {
    const hoch = this.direkt ? [this.tippen] : this.haelt ? [this.halten] : [];
    this.direkt = false;
    this.seit = null;
    this.haelt = false;
    this.tippVerworfen = false;
    return hoch;
  }
}

/**
 * Stickruck für den Zielwechsel (Doc §6.4.1: „rechter Stick rucken“): meldet einmal, wenn der Stick aus
 * der Ruhe über `aus` schlägt, und erst wieder, wenn er unter `ruhe` zurück war.
 */
export function ruck(x: number, bereit: boolean, aus = 0.8, ruhe = 0.3): { richtung: -1 | 0 | 1; bereit: boolean } {
  if (bereit && Math.abs(x) >= aus) return { richtung: x < 0 ? -1 : 1, bereit: false };
  return { richtung: 0, bereit: bereit || Math.abs(x) < ruhe };
}

export type Stickrichtung = 'Oben' | 'Unten' | 'Links' | 'Rechts';

/**
 * D832: Die Deckungslinie bei gehaltenem Block — Vorbild ist der Mauszug (D175). Meldet die Richtung der
 * stärkeren Achse ab `aus`; dazwischen bleibt die alte stehen, unter `ruhe` ist wieder jede frei. Die
 * gewählte Linie selbst behält der Kampf, auch wenn der Stick zurückfedert.
 */
export function linienStick(x: number, y: number, vorher: Stickrichtung | null, aus = 0.6, ruhe = 0.3): Stickrichtung | null {
  const weit = Math.hypot(x, y);
  if (weit < ruhe) return null;
  if (weit < aus) return vorher;
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'Links' : 'Rechts') : (y < 0 ? 'Oben' : 'Unten');
}

/**
 * Was der rechte Stick in diesem Bild bedeutet. Bei Block wählt er die Linie; Kamera und Zielwechsel
 * ruhen, und zwar bis er losgelassen ist — sonst risse das Ende des Blocks mit ausgelenktem Stick beides an.
 */
export class Rechtsstick {
  private gewaehlt: Stickrichtung | null = null;
  private belegt = false;
  schritt(x: number, y: number, block: boolean): { linie: Stickrichtung | null; frei: boolean } {
    const vorher = this.gewaehlt;
    if (block) this.belegt = true;
    else if (Math.hypot(x, y) < 0.3) this.belegt = false;
    this.gewaehlt = block ? linienStick(x, y, vorher) : null;
    return { linie: this.gewaehlt !== vorher ? this.gewaehlt : null, frei: !this.belegt };
  }
}

// ---- Browser-Seite ------------------------------------------------------------------------------

/** Stickstellung nach Totzone, −1…1; y positiv = nach unten gedrückt (Gamepad-API-Richtung). */
export interface PadAchsen { lx: number; ly: number; rx: number; ry: number; verbunden: boolean }
const achsen: PadAchsen = { lx: 0, ly: 0, rx: 0, ry: 0, verbunden: false };
export function padAchsen(): Readonly<PadAchsen> { return achsen; }

export interface PadEinstellung { totzoneLinks: number; totzoneRechts: number }

/** Nur während der Kimodo-Probe im Spiel. Im Menü bleibt B ein Doppelknopf. */
let ausweichenDirekt: (() => boolean) | undefined;
export function bindePadAusweichen(aktiv: () => boolean): () => void {
  ausweichenDirekt = aktiv;
  return () => { if (ausweichenDirekt === aktiv) ausweichenDirekt = undefined; };
}

let eingehaengt = false;
let doppel: { knopf: string; d: Doppelknopf }[] = [];

/** Bei Wechsel des Eingabeempfängers eine schon begonnene Pad-Aktion auslaufen lassen. */
export function verwerfePadTipp(aktion: string): void {
  for (const { d } of doppel) if (d.tippen === aktion) d.verwerfeTipp();
}
/**
 * Gamepad-Abfrage einhängen (einmal je Seite). Die Schleife je Bild läuft nur, solange ein Pad verbunden
 * ist — der Browser meldet es erst nach dem ersten Knopfdruck (`gamepadconnected`). `einstellung` wird je
 * Bild gelesen, damit eine geänderte Totzone sofort wirkt. `getrennt` meldet, wenn das letzte Pad
 * verschwindet (Doc §8.6: dann Pause).
 */
export function starteGamepad(einstellung: () => PadEinstellung, getrennt?: () => void): void {
  if (eingehaengt || typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.getGamepads) return;
  eingehaengt = true;
  let laeuft = false;
  let vorher = new Set<string>();
  let aktivesPad: Gamepad | null = null;
  let padAbgemeldet = false;
  let schonVerbunden = false;
  let linksGesperrt = false, rechtsGesperrt = false, stickAktiv = false;
  const abmelden = () => {
    if (padAbgemeldet) return;
    padAbgemeldet = true;
    if (!CONTROLLER) return;
    achsen.lx = achsen.ly = achsen.rx = achsen.ry = 0;
    achsen.verbunden = false;
    umgeschaltet.rennen = umgeschaltet.blocken = false;
    window.dispatchEvent(new Event('padverlust'));
  };
  let bisLoslassen = new Set<string>();
  doppel = BELEGUNG_DATEN.doppel.map(d => ({ knopf: d.knopf, d: new Doppelknopf(d.tippen, d.halten, d.schwelleS) }));
  const doppelKnoepfe = new Set(doppel.map(d => d.knopf));
  let ruckBereit = true;
  const rechtsstick = new Rechtsstick();
  const blockKnoepfe = BELEGUNG_DATEN.aktionen.find(a => a.id === 'block')?.pad ?? [];
  const melde = (art: 'keydown' | 'keyup', code: string) =>
    window.dispatchEvent(new KeyboardEvent(art, { code, bubbles: true }));
  const istAktivesPad = (pad: Gamepad | null | undefined) =>
    !!pad && !!aktivesPad && pad.index === aktivesPad.index && pad.id === aktivesPad.id;
  window.addEventListener('gamepaddisconnected', e => {
    // Ein erneut verbundenes Gerät kann denselben Slot und dieselbe Kennung haben.
    if (istAktivesPad(e.gamepad)) abmelden();
    if (![...navigator.getGamepads()].some(p => p?.connected)) getrennt?.();
  });
  const anlaufen = () => { if (!laeuft) { laeuft = true; requestAnimationFrame(bild); } };
  window.addEventListener('gamepadconnected', anlaufen);
  const erstesPad = () => [...navigator.getGamepads()].find(p => p?.connected && p.mapping === 'standard') ?? null;
  const bild = () => {
    const pad = erstesPad();
    const gewechselt = !!aktivesPad && (padAbgemeldet || !istAktivesPad(pad));
    if (gewechselt) {
      // Auch beim stillen Verschwinden aus getGamepads und bei Ersatz im selben Bild.
      abmelden();
      for (const c of vorher) if (!doppelKnoepfe.has(c)) melde('keyup', c);
      for (const { d } of doppel) for (const c of d.trenne()) melde('keyup', c);
      vorher.clear();
    }

    achsen.verbunden = !!pad;
    const jetzt = pad ? knopfCodes(pad.buttons) : new Set<string>();
    if (pad) {
      const e = einstellung();
      [achsen.lx, achsen.ly] = totzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, e.totzoneLinks);
      [achsen.rx, achsen.ry] = totzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, e.totzoneRechts);
      if (!aktivesPad || gewechselt) {
        // Ein neuer Anschluss übernimmt keine schon gehaltene Bestätigung.
        if (schonVerbunden) {
          bisLoslassen = new Set(jetzt);
          linksGesperrt = rechtsGesperrt = CONTROLLER;
          ruckBereit = false;
        }
        schonVerbunden = true;
      }
    } else { achsen.lx = achsen.ly = achsen.rx = achsen.ry = 0; }
    if (CONTROLLER && pad) {
      // Beim Wiederanstecken wird jeder Stick erst in der Totzone freigegeben.
      if (!achsen.lx && !achsen.ly) linksGesperrt = false;
      if (!achsen.rx && !achsen.ry) rechtsGesperrt = false;
      if (linksGesperrt) achsen.lx = achsen.ly = 0;
      if (rechtsGesperrt) achsen.rx = achsen.ry = 0;
      const bewegt = !!(achsen.lx || achsen.ly || achsen.rx || achsen.ry);
      if (bewegt && !stickAktiv) window.dispatchEvent(new Event('padbewegung'));
      stickAktiv = bewegt;
    }
    aktivesPad = pad;
    padAbgemeldet = false;
    for (const c of bisLoslassen) {
      if (!jetzt.delete(c)) bisLoslassen.delete(c);
    }
    // Doppelknöpfe melden nicht sich selbst, sondern Tippen/Halten.
    const t = performance.now() / 1000;
    for (const { knopf, d } of doppel) {
      const direkt = !!ausweichenDirekt && d.tippen === 'Pad:B:tippen'
        && jetzt.has(knopf) && !vorher.has(knopf) && ausweichenDirekt();
      const s = d.schritt(jetzt.has(knopf), t, direkt);
      for (const c of s.runter) melde('keydown', c);
      for (const c of s.hoch) melde('keyup', c);
    }
    const stick = rechtsstick.schritt(achsen.rx, achsen.ry, umgeschaltet.blocken || blockKnoepfe.some(c => jetzt.has(c)));
    const r = stick.frei ? ruck(achsen.rx, ruckBereit) : { richtung: 0, bereit: false };
    ruckBereit = r.bereit;
    if (!stick.frei) achsen.rx = achsen.ry = 0;
    if (r.richtung !== 0) {
      const c = r.richtung < 0 ? 'Pad:RS-Links' : 'Pad:RS-Rechts';
      melde('keydown', c); melde('keyup', c);
    }
    for (const c of jetzt) if (!vorher.has(c) && !doppelKnoepfe.has(c)) melde('keydown', c);
    // Nach den Knöpfen: Der Block steht, bevor seine Linie kommt.
    if (stick.linie) { const c = `Pad:LB+RS-${stick.linie}`; melde('keydown', c); melde('keyup', c); }
    for (const c of vorher) if (!jetzt.has(c) && !doppelKnoepfe.has(c)) melde('keyup', c);
    vorher = jetzt;
    // Ohne Pad und ohne gehaltenen Knopf endet die Schleife; `gamepadconnected` startet sie neu.
    if (pad || jetzt.size > 0) requestAnimationFrame(bild); else laeuft = false;
  };
  // Beim Fortsetzen kann der Anschluss schon vor dem Laden der Szene gemeldet
  // worden sein. Nur die jetzt bereits gedrückten Knöpfe bleiben gesperrt.
  try {
    aktivesPad = erstesPad();
    if (aktivesPad) {
      schonVerbunden = true;
      bisLoslassen = knopfCodes(aktivesPad.buttons);
      ruckBereit = false;
      anlaufen();
    }
  } catch { /* Kein Zugriff auf Gamepads. Tastatur und Touch bleiben verfügbar. */ }
}
