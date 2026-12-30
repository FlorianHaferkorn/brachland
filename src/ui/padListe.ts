import { ortsFokus } from './ortsEingabe.js';
import { padNachrang } from './regentenPad.js';

/** Galerie und einzelne Auswege bei Ladefehlern. Tastatur und Galerievorführung bleiben frei. */
export function bindePadListe(fenster: EventTarget, rahmen: HTMLElement): () => void {
  const fokus = ortsFokus(() => Array.from(rahmen.querySelectorAll<HTMLElement>('button, a[href]')),
    () => rahmen.ownerDocument.activeElement);
  fokus.anfang();
  const druck = (e: Event) => {
    const { code, repeat } = e as KeyboardEvent;
    if (!code.startsWith('Pad:')) return;
    e.stopImmediatePropagation();
    if (repeat || padNachrang(code)) return;
    if (code === 'Pad:Hoch' || code === 'Pad:Links') fokus.wechsle(-1);
    if (code === 'Pad:Runter' || code === 'Pad:Rechts') fokus.wechsle(1);
    if (code === 'Pad:A') fokus.bestaetige();
    if (code === 'Pad:B:tippen') rahmen.querySelector<HTMLElement>('[data-zurueck]')?.click();
  };
  const capture = { capture: true };
  fenster.addEventListener('keydown', druck, capture);
  return () => fenster.removeEventListener('keydown', druck, capture);
}
