import { CONTROLLER } from '../spieler/controller.js';
import { blaettereDialog } from './karte.js';
import { aktionenVon, tastenVon } from '../spieler/eingabe.js';
import { verwerfePadTipp } from '../spieler/gamepad.js';
import { liesRegentenPad, padNachrang } from './regentenPad.js';

type Knopf = Pick<HTMLElement, 'click' | 'focus' | 'hidden' | 'tabIndex' | 'dataset'> & { disabled?: boolean };

export function ortsFokus(liste: () => readonly Knopf[], aktiverKnopf: () => unknown) {
  const bedienbar = () => liste().filter(b => !b.disabled && !b.hidden && b.tabIndex >= 0);
  return {
    anfang() {
      const knoepfe = bedienbar();
      (knoepfe.find(b => b.dataset.ortFokus === 'anfang') ?? knoepfe[0])?.focus();
    },
    wechsle(schritt: -1 | 1) {
      const knoepfe = bedienbar();
      const aktuell = knoepfe.findIndex(b => b === aktiverKnopf());
      const neu = aktuell < 0 ? (schritt === 1 ? 0 : knoepfe.length - 1)
        : (aktuell + schritt + knoepfe.length) % knoepfe.length;
      knoepfe[neu]?.focus();
    },
    bestaetige() {
      const knoepfe = bedienbar();
      const aktuell = knoepfe.find(b => b === aktiverKnopf());
      const thema = aktuell?.dataset.ortThema;
      const annahme = thema && knoepfe.find(b => b.dataset.ortAnnahme === thema);
      (annahme || aktuell)?.click();
    },
    blaettere(schritt: -1 | 1) {
      // Die beiden Seitenpfeile bleiben außerhalb der normalen Wahlfolge.
      const pfeil = liste().find(b => b.dataset.ortSeite === String(schritt));
      pfeil?.click();
      return !!pfeil;
    },
  };
}

export function ortsTastenhinweis(): string {
  return tastenVon('interagieren').map(t => t.replace(/^Key(?=[A-Z]$)|^Digit(?=[0-9]$)/, '').replace(/^Pad:/, 'Pad ')).join(' / ');
}

const HOCH = new Set(['ArrowUp', 'ArrowLeft', 'Pad:Hoch', 'Pad:Links']);
const RUNTER = new Set(['ArrowDown', 'ArrowRight', 'Pad:Runter', 'Pad:Rechts']);
const BESTAETIGEN = new Set(['Enter', 'NumpadEnter', 'Space', 'Pad:A']);
/** D1832: Diese Aktionen lenken eine Figur, die im Raum geht. */
const GEHTASTEN = new Set(['vor', 'zurueck', 'links', 'rechts', 'drehen_links', 'drehen_rechts', 'blick_heben', 'blick_senken']);

interface Ortssteuerung {
  fundAktiv: () => boolean;
  oeffne: () => void;
  kannOeffnen: () => boolean;
  schliesse: () => void;
  /** D1782: Vor dem Gesprächsfeld läuft noch die Kamera. `true`, wenn die Taste sie beendet hat und damit verbraucht ist. */
  ueberspringe?: () => boolean;
  /** D1832: Man geht im Raum. Dann bleiben Geh- und Blicktasten bei der Figur, alles andere bleibt beim Ort. */
  geht?: () => boolean;
  /** D1849: Nur ein sichtbares Angebot im begehbaren Raum reagiert auf die Ortstaste. */
  imRaum?: () => void;
  fokus: ReturnType<typeof ortsFokus>;
  regentenPad?: {
    runter: (code: string, bereit: boolean) => 'abbrechen' | 'sperren' | undefined;
    hoch: (code: string) => void;
  };
}

/** Fängt Ortsaktionen vor Welt und Menü ab. Keyup bleibt für schon gehaltene Weltaktionen sichtbar. */
export class OrtsEingabe {
  private phase: 'welt' | 'oeffnet' | 'offen' | 'schliesst' = 'welt';
  private gedrueckt = new Set<string>();
  private verbraucht = new Set<string>();
  /** D1832: Durchgelassene, noch gehaltene Gehtasten. Die Welt hört sie mit und muss sie beim Schließen loslassen. */
  private durchgelassen = new Set<string>();
  private loslassen: (() => void) | null = null;

  aktiv(): boolean { return this.phase !== 'welt'; }
  bereit(): boolean { return this.phase === 'offen'; }
  beginne(): boolean {
    if (this.aktiv()) return false;
    this.phase = 'oeffnet';
    return true;
  }
  schliesst(): void {
    if (!this.aktiv()) return;
    this.phase = 'schliesst';
    verwerfePadTipp('Pad:B:tippen');
    this.loslassen?.();
  }
  verborgen(): void { this.phase = 'welt'; }

  sichtbar(fenster: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>, beiBereit?: () => void): () => void {
    // Kann auch aus einer Testadresse kommen. Ein kompletter sichtbarer Frame trennt Öffnen und Bedienen.
    this.phase = 'oeffnet';
    let bild = fenster.requestAnimationFrame(() => {
      bild = fenster.requestAnimationFrame(() => {
        if (this.phase !== 'oeffnet') return;
        if (CONTROLLER) verwerfePadTipp('Pad:B:tippen');
        this.phase = 'offen';
        beiBereit?.();
      });
    });
    return () => fenster.cancelAnimationFrame(bild);
  }

  binde(ziel: EventTarget, ort: Ortssteuerung): () => void {
    const runter = (ereignis: Event) => {
      const e = ereignis as KeyboardEvent;
      const frisch = !e.repeat && !this.gedrueckt.has(e.code);
      this.gedrueckt.add(e.code);
      const regentenPad = ort.regentenPad?.runter(e.code, this.bereit());
      if (regentenPad) {
        this.verbraucht.add(e.code);
        e.preventDefault();
        e.stopImmediatePropagation();
        if (regentenPad === 'abbrechen' && frisch && !ort.fundAktiv()) ort.schliesse();
        return;
      }
      if (ort.fundAktiv()) return;
      // Nur eine frische Taste: Die noch gehaltene Öffnungstaste überspringt nichts, die überspringende wählt nichts.
      if (frisch && !e.altKey && !e.ctrlKey && !e.metaKey && ort.ueberspringe?.()) {
        this.verbraucht.add(e.code);
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const aktionen = aktionenVon(e.code);
      const menue = e.code === 'Escape' || aktionen.includes('menue')
        || (CONTROLLER && e.code === 'Pad:B:tippen');
      if (this.phase === 'offen' && !menue && !e.altKey && !e.ctrlKey && !e.metaKey && aktionen.some(a => GEHTASTEN.has(a)) && ort.geht?.()) {
        this.verbraucht.delete(e.code);
        this.durchgelassen.add(e.code);
        return;
      }
      const oeffnen = !this.aktiv() && !menue && aktionen.includes('interagieren') && ort.kannOeffnen()
        && !(typeof Element !== 'undefined' && e.target instanceof Element
          && e.target.closest('input, select, textarea, [contenteditable]:not([contenteditable="false"])'));
      // A kommt vor X aus demselben Pad-Bild. Ein frisches X am Ortsangebot hat Vorrang vor dem Sprung.
      const ortStattSprung = !this.aktiv() && e.code === 'Pad:A' && !this.gedrueckt.has('Pad:X')
        && liesRegentenPad().x && ort.kannOeffnen();
      const richtung = HOCH.has(e.code) || (e.code === 'Tab' && e.shiftKey) ? -1
        : RUNTER.has(e.code) || e.code === 'Tab' ? 1 : 0;
      const bestaetigen = BESTAETIGEN.has(e.code);
      const imFenster = this.aktiv() && (menue || richtung !== 0 || bestaetigen || aktionen.length > 0
        || (CONTROLLER && e.code.startsWith('Pad:')));
      if (!this.verbraucht.has(e.code)) {
        if (e.altKey || e.ctrlKey || e.metaKey || (!oeffnen && !imFenster && !ortStattSprung)) return;
        this.verbraucht.add(e.code);
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!frisch || (this.aktiv() && padNachrang(e.code))) return;
      if (oeffnen) ort.oeffne();
      else if (this.phase === 'offen') {
        if (menue) ort.schliesse();
        else if (aktionen.includes('interagieren') && ort.geht?.()) ort.imRaum?.();
        else if ((e.code === 'ArrowRight' || e.code === 'Pad:RT' || e.code === 'Pad:Rechts') && ort.fokus.blaettere(1)) return;
        else if ((e.code === 'ArrowLeft' || e.code === 'Pad:LT' || e.code === 'Pad:Links') && ort.fokus.blaettere(-1)) return;
        else if (blaettereDialog(e.code)) return;
        else if (richtung) ort.fokus.wechsle(richtung);
        else if (bestaetigen) {
          // A wird im selben Pad-Bild vor Start und vor dem Steuerkreuz gemeldet.
          const pad = e.code === 'Pad:A' ? liesRegentenPad() : undefined;
          if (!pad?.b && !pad?.andere) ort.fokus.bestaetige();
        }
      }
    };
    const hoch = (e: Event) => {
      const code = (e as KeyboardEvent).code;
      this.gedrueckt.delete(code);
      this.durchgelassen.delete(code);
      ort.regentenPad?.hoch(code);
      if (this.verbraucht.delete(code)) e.preventDefault();
    };
    const verlassen = () => {
      this.gedrueckt.clear();
      this.verbraucht.clear();
      this.durchgelassen.clear();
    };
    this.loslassen = () => {
      for (const code of [...this.durchgelassen]) {
        // Erst loslassen, dann sperren: Wiederholungen der noch gehaltenen Taste erreichen die Welt danach nicht.
        ziel.dispatchEvent(typeof KeyboardEvent === 'function' ? new KeyboardEvent('keyup', { code }) : Object.assign(new Event('keyup'), { code }));
        this.verbraucht.add(code);
      }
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
      this.loslassen = null;
    };
  }
}
