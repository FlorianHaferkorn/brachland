import { CONTROLLER } from '../spieler/controller.js';
import { aktionenVon } from '../spieler/eingabe.js';
import { liesRegentenPad } from './regentenPad.js';
import { bindeMenueeingabe, type MenueeingabeEmpfaenger } from './karte.js';

interface MenueWechsel {
  frei: () => boolean;
  setzeOffen: (offen: boolean) => void;
}

const rueckwege = new WeakMap<EventTarget, () => boolean>();
const menueempfaenger = new WeakMap<EventTarget, MenueeingabeEmpfaenger>();

/** Der früh gebundene Spielschalter erhält das sichtbare Feldbuch als Empfänger. */
export function leiteMenueeingabe(ziel: EventTarget, empfange: MenueeingabeEmpfaenger): () => void {
  menueempfaenger.set(ziel, empfange);
  return () => { if (menueempfaenger.get(ziel) === empfange) menueempfaenger.delete(ziel); };
}


/** Die oberste Menüebene bekommt Escape/Start vor dem globalen Schließen. */
export function bindeMenueRueckweg(ziel: EventTarget, zurueck: () => boolean): () => void {
  rueckwege.set(ziel, zurueck);
  return () => { if (rueckwege.get(ziel) === zurueck) rueckwege.delete(ziel); };
}

/** Ein Listener bleibt von der Welt bis ins offene Menü und zurück eingehängt. */
export class MenueSchalter {
  private offen = false;
  private wechselt = false;
  private bAusMenue = false;
  private readonly gedrueckt = new Set<string>();

  constructor(private readonly pad: () => { b: boolean; start?: boolean } = liesRegentenPad) {}

  aktiv(): boolean { return this.offen || this.wechselt; }

  anfordern(offen: boolean, setzeOffen: MenueWechsel['setzeOffen']): void {
    if (this.wechselt || this.offen === offen) return;
    this.wechselt = true;
    if (!offen && this.pad().b) this.bAusMenue = true;
    setzeOffen(offen);
  }

  /** Erst der Commit gibt einen angeforderten Wechsel frei. Liefert den Übergang zurück zur Welt. */
  nachCommit(offen: boolean): boolean {
    const rueckkehr = this.offen && !offen;
    if (rueckkehr && this.pad().b) this.bAusMenue = true;
    this.offen = offen;
    this.wechselt = false;
    return rueckkehr;
  }

  binde(ziel: EventTarget, { frei, setzeOffen }: MenueWechsel): () => void {
    const runter = (ereignis: Event) => {
      const e = ereignis as KeyboardEvent;
      // Der B-Doppelknopf meldet einen kurzen Tipp erst beim Loslassen.
      // Ein im Menü begonnenes B darf in der Welt weder rollen noch Rennen starten.
      if (this.bAusMenue && (e.code === 'Pad:B:tippen' || e.code === 'Pad:B:halten')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const aktionen = aktionenVon(e.code);
      const menueTaste = aktionen.includes('menue') || e.key === 'Escape';
      const code = e.code || e.key;
      // A, RB und Doppelknöpfe können im selben Abfragebild vor Start eintreffen.
      // Wenn Start dem Menü gehört, bleibt dieses Bild frei von Spiel- und Menüfolgedrücken.
      if (!menueTaste && code.startsWith('Pad:') && this.pad().start && frei()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (!menueTaste && !(this.wechselt && (aktionen.length || code.startsWith('Pad:')))) return;
      const frisch = !e.repeat && this.gedrueckt.size === 0;
      // Auch abgetretene Tasten zählen, damit ein gehaltener Dialogabbruch beim Rückweg nicht öffnet.
      if (menueTaste) this.gedrueckt.add(code);
      if (!frei() || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!this.offen && typeof Element !== 'undefined' && e.target instanceof Element
        && e.target.closest('input, select, textarea, [contenteditable]:not([contenteditable="false"])')) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      if (!menueTaste || !frisch || this.wechselt) return;
      if (this.offen && rueckwege.get(ziel)?.()) return;
      this.anfordern(!this.offen, setzeOffen);
    };
    const hoch = (ereignis: Event) => {
      const e = ereignis as KeyboardEvent;
      this.gedrueckt.delete(e.code || e.key);
      if (e.code === 'Pad:B:tippen' || e.code === 'Pad:B:halten') this.bAusMenue = false;
    };
    const verlassen = () => this.gedrueckt.clear();
    const padVerloren = () => {
      this.bAusMenue = false;
      if (frei()) this.anfordern(true, setzeOffen);
    };
    if (CONTROLLER) ziel.addEventListener('padverlust', padVerloren);
    const capture = { capture: true };
    ziel.addEventListener('keydown', runter, capture);
    ziel.addEventListener('keyup', hoch, capture);
    ziel.addEventListener('blur', verlassen);
    // Der Pad-Poller sendet direkt an window. Die Weiterleitung muss vor Welt-Listenern gebunden sein,
    // obwohl das Feldbuch erst später gerendert wird.
    const entferneMenueeingabe = bindeMenueeingabe(ziel, aktionenVon, (art, frisch, e) =>
      menueempfaenger.get(ziel)?.(art, frisch, e), false, () => this.offen && menueempfaenger.has(ziel));
    return () => {
      entferneMenueeingabe();
      if (CONTROLLER) ziel.removeEventListener('padverlust', padVerloren);
      ziel.removeEventListener('keydown', runter, capture);
      ziel.removeEventListener('keyup', hoch, capture);
      ziel.removeEventListener('blur', verlassen);
      verlassen();
    };
  }
}

/** Erst nach Rückkehr und nur ohne anderweitig gesetzten Fokus das Spielfeld fokussieren. */
export function fokussiereSpielfeld(
  dokument: Pick<Document, 'activeElement' | 'body'>,
  spielfeld: Pick<HTMLElement, 'isConnected' | 'focus'> | null,
): void {
  if (dokument.activeElement === dokument.body && spielfeld?.isConnected) spielfeld.focus({ preventScroll: true });
}
