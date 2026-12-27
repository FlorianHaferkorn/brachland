import { starteAufwachPad } from './aufwachbedienung.js';
import { menueFokusindex } from './karte.js';
import { CONTROLLER } from '../spieler/controller.js';
import { verwerfePadTipp } from '../spieler/gamepad.js';
import { liesRegentenPad, padNachrang } from './regentenPad.js';

const BEDIENBAR = 'button:not(:disabled), input:not(:disabled)';

export function bindeHeldEditor(fenster: Window, editor: HTMLElement, aendereRegler: (schritt: -1 | 1) => void,
  zusatz?: {
    kurzwahl?: (code: string) => boolean;
    drehe: (schritt: -1 | 1) => void;
    name: (art: 'vor' | 'zurueck' | 'schreibe' | 'tilge') => void;
  }): () => void {
  const gehalten = new Set<string>();
  let aFreigabebild = 0;
  const beobachteA = () => {
    // Wird A vor der ersten Pad-Abfrage losgelassen, meldet der Poller kein Keyup.
    if (liesRegentenPad().a) aFreigabebild = fenster.requestAnimationFrame(beobachteA);
    else gehalten.delete('Pad:A');
  };
  const abgleichen = () => {
    gehalten.clear();
    fenster.cancelAnimationFrame(aFreigabebild);
    if (!liesRegentenPad().a) return;
    gehalten.add('Pad:A');
    aFreigabebild = fenster.requestAnimationFrame(beobachteA);
  };
  abgleichen();

  const runter = (e: KeyboardEvent) => {
    const aktiv = editor.ownerDocument.activeElement;
    if (!e.code.startsWith('Pad:')) {
      if (!editor.contains(aktiv) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (zusatz?.kurzwahl) {
        e.stopImmediatePropagation();
        if (e.repeat && (e.code === 'Escape' || e.code === 'PageDown')) {
          e.preventDefault();
          return;
        }
        const schreibt = aktiv?.matches('input[aria-label="Name"]');
        if ((!schreibt || e.code === 'Escape') && zusatz.kurzwahl(e.code)) {
          e.preventDefault();
          return;
        }
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const liste = Array.from(editor.querySelectorAll<HTMLElement>(BEDIENBAR));
        const ziel = menueFokusindex(liste.findIndex(el => el === aktiv), liste.length, e.shiftKey ? -1 : 1);
        liste[ziel]?.focus();
      } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        // Der Weltraum belegt die Leertaste. Die native Aktivierung und Namenseingabe bleiben gültig.
        e.stopImmediatePropagation();
        if (e.repeat && aktiv?.matches('button')) e.preventDefault();
      }
      return;
    }

    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat || gehalten.has(e.code)) return;
    gehalten.add(e.code);
    const pad = liesRegentenPad();
    if ((CONTROLLER || zusatz?.kurzwahl) && zusatz) {
      if (padNachrang(e.code)) return;
      if (zusatz.kurzwahl?.(e.code)) return;
      if (e.code === 'Pad:B:tippen') {
        editor.querySelector<HTMLElement>('[data-aufbrechen]')?.focus();
        return;
      }
      if (e.code === 'Pad:LB' || e.code === 'Pad:RB') {
        zusatz.drehe(e.code === 'Pad:LB' ? -1 : 1);
        return;
      }
      if (editor.contains(aktiv) && aktiv?.matches('input[aria-label="Name"]')) {
        if (e.code === 'Pad:A' && !pad.b) return zusatz.name('schreibe');
        if (e.code === 'Pad:X') return zusatz.name('tilge');
        if (e.code === 'Pad:Links') return zusatz.name('zurueck');
        if (e.code === 'Pad:Rechts') return zusatz.name('vor');
      }
    }
    if (e.code === 'Pad:A') {
      if (!pad.b && !pad.andere && aktiv && editor.contains(aktiv) && aktiv.matches('button:not(:disabled)')) {
        (aktiv as HTMLButtonElement).click();
      }
      return;
    }
    const waagrecht = e.code === 'Pad:Links' || e.code === 'Pad:Rechts';
    const senkrecht = e.code === 'Pad:Hoch' || e.code === 'Pad:Runter';
    if ((!waagrecht && !senkrecht) || (pad.richtung && pad.richtung !== e.code)) return;
    const schritt = e.code === 'Pad:Hoch' || e.code === 'Pad:Links' ? -1 : 1;
    if (waagrecht && aktiv?.matches('input[type="range"]') && editor.contains(aktiv)) {
      aendereRegler(schritt);
      return;
    }
    const liste = Array.from(editor.querySelectorAll<HTMLElement>(
      (CONTROLLER || zusatz?.kurzwahl) && zusatz ? BEDIENBAR : 'button:not(:disabled), input[type="range"]'));
    const ziel = menueFokusindex(liste.findIndex(el => el === aktiv), liste.length, schritt);
    liste[ziel]?.focus();
  };
  const hoch = (e: KeyboardEvent) => gehalten.delete(e.code);

  const capture = { capture: true };
  fenster.addEventListener('keydown', runter, capture);
  fenster.addEventListener('keyup', hoch, capture);
  fenster.addEventListener('blur', abgleichen);
  fenster.addEventListener('gamepaddisconnected', abgleichen);
  // Auch eine bereits sichtbare Verbindung startet den Poller ohne erneutes Einstecken.
  starteAufwachPad(fenster);
  return () => {
    if (CONTROLLER || zusatz?.kurzwahl) verwerfePadTipp('Pad:B:tippen');
    fenster.cancelAnimationFrame(aFreigabebild);
    fenster.removeEventListener('keydown', runter, capture);
    fenster.removeEventListener('keyup', hoch, capture);
    fenster.removeEventListener('blur', abgleichen);
    fenster.removeEventListener('gamepaddisconnected', abgleichen);
  };
}
