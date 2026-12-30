import { CONTROLLER } from '../spieler/controller.js';
import { blaettereDialog } from './karte.js';
import { padNachrang } from './regentenPad.js';
import { verwerfePadTipp } from '../spieler/gamepad.js';

const SCHLIESSTASTEN = new Set(['Escape', 'Enter', 'NumpadEnter', 'Space', 'Pad:A']);

/** Ein Fund beansprucht seine Schliesstasten bis zum Loslassen. Andere Eingaben laufen weiter. */
export class FundtextEingabe {
  private id: string | null = null;
  private phase: 'welt' | 'oeffnet' | 'lesbar' | 'schliesst' = 'welt';
  private gedrueckt = new Set<string>();
  private verbraucht = new Set<string>();

  istAktiv(): boolean { return this.phase !== 'welt'; }

  oeffne(id: string): void {
    if (this.id === id) return;
    if (CONTROLLER) verwerfePadTipp('Pad:B:tippen');
    this.id = id;
    this.phase = 'oeffnet';
  }

  /** Erst nach einer Gelegenheit zum Zeichnen reagieren, auch wenn Pad-Abfrage und Fund im selben Bild liegen. */
  nachSichtbaremBild(id: string, fenster: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>): () => void {
    let bild = fenster.requestAnimationFrame(() => {
      bild = fenster.requestAnimationFrame(() => {
        if (this.id === id && this.phase === 'oeffnet') this.phase = 'lesbar';
      });
    });
    return () => fenster.cancelAnimationFrame(bild);
  }

  schliesse(): void {
    if (this.phase === 'welt') return;
    this.phase = 'schliesst';
    verwerfePadTipp('Pad:B:tippen');
  }

  verborgen(): void {
    this.id = null;
    this.phase = 'welt';
  }

  binde(ziel: EventTarget, schliessen: () => void, abfangen = () => true): () => void {
    const runter = (ereignis: Event) => {
      const e = ereignis as KeyboardEvent;
      const pad = CONTROLLER && e.code.startsWith('Pad:');
      const schluss = SCHLIESSTASTEN.has(e.code) || (pad && (e.code === 'Pad:B:tippen' || e.code === 'Pad:Start'));
      if (!schluss && !pad) return;
      const frisch = !e.repeat && !this.gedrueckt.has(e.code);
      this.gedrueckt.add(e.code);
      if (!abfangen()) return;
      if (this.phase === 'welt' && !this.verbraucht.has(e.code)) return;
      this.verbraucht.add(e.code);
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!frisch || this.phase !== 'lesbar' || padNachrang(e.code) || blaettereDialog(e.code)) return;
      if (schluss) {
        this.schliesse();
        schliessen();
      }
    };
    const hoch = (ereignis: Event) => {
      const e = ereignis as KeyboardEvent;
      this.gedrueckt.delete(e.code);
      // Bewegung/Kampf müssen gehaltene Aktionen auch im Fundfenster loslassen können.
      if (this.verbraucht.delete(e.code)) e.preventDefault();
    };
    const verlassen = () => {
      this.gedrueckt.clear();
      this.verbraucht.clear();
    };
    const capture = { capture: true };
    ziel.addEventListener('keydown', runter, capture);
    ziel.addEventListener('keyup', hoch, capture);
    ziel.addEventListener('blur', verlassen);
    return () => {
      ziel.removeEventListener('keydown', runter, capture);
      ziel.removeEventListener('keyup', hoch, capture);
      ziel.removeEventListener('blur', verlassen);
      verlassen();
    };
  }
}
