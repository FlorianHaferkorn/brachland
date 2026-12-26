import { aktionenVon } from '../spieler/eingabe.js';
import { bindeMenueeingabe, blaettereDialog, menueFokusindex, menueScrollschritt } from './karte.js';
import { liesRegentenPad } from './regentenPad.js';

export function kampfKnoepfe(rahmen: HTMLElement): HTMLButtonElement[] {
  return Array.from(rahmen.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
}

export function bindeKampfmenue(fenster: EventTarget, rahmen: HTMLElement): () => void {
  let aNachAbbruch = false;
  const entsperre = (e: Event) => {
    if (e.type === 'blur' || (e as KeyboardEvent).code === 'Pad:A') aNachAbbruch = false;
  };
  const loese = bindeMenueeingabe(fenster, aktionenVon, (art, frisch, e) => {
    if (!frisch) return;
    const aktiverKnopf = rahmen.ownerDocument.activeElement;
    if (art === 'abbrechen' || (art === 'schliessen' && e.code !== 'Pad:Start')) {
      if (e.code === 'Pad:B:tippen') {
        const pad = liesRegentenPad();
        // Der Poller meldet das Loslassen von B vor einem neuen A im selben Bild.
        if (pad.a) aNachAbbruch = true;
        if (pad.andere) return;
      }
      rahmen.querySelector<HTMLButtonElement>('button[data-kampf-zurueck]')?.click();
    } else if (art === 'bestaetigen') {
      if (e.code === 'Pad:A') {
        const pad = liesRegentenPad();
        if (aNachAbbruch || pad.b || pad.andere) return;
      }
      kampfKnoepfe(rahmen).find(knopf => knopf === aktiverKnopf)?.click();
    } else if (art === 'vor' || art === 'zurueck' || art === 'hoch' || art === 'runter') {
      if (e.code.startsWith('Pad:')) {
        const { richtung } = liesRegentenPad();
        if (richtung && richtung !== e.code) return;
      }
      const knoepfe = kampfKnoepfe(rahmen);
      const aktuell = knoepfe.findIndex(knopf => knopf === aktiverKnopf);
      const schritt = art === 'zurueck' || art === 'hoch' ? -1 : 1;
      knoepfe[menueFokusindex(aktuell, knoepfe.length, schritt)]?.focus();
    } else if (art === 'anfang' || art === 'ende' || art === 'seiteHoch' || art === 'seiteRunter') {
      // Der aufrufende Kampfrahmen ist der Scrollcontainer.
      const scrollfeld = rahmen.parentElement;
      if (!scrollfeld || blaettereDialog(e.code, scrollfeld)) return;
      if (art === 'anfang') scrollfeld.scrollTop = 0;
      else if (art === 'ende') scrollfeld.scrollTop = scrollfeld.scrollHeight;
      else {
        const schritt = menueScrollschritt(scrollfeld.clientHeight, true);
        scrollfeld.scrollTop += art === 'seiteHoch' ? -schritt : schritt;
      }
    }
  });
  fenster.addEventListener('keyup', entsperre);
  fenster.addEventListener('blur', entsperre);
  return () => {
    loese();
    fenster.removeEventListener('keyup', entsperre);
    fenster.removeEventListener('blur', entsperre);
  };
}
