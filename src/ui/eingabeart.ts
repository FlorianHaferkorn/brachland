/**
 * D831: Womit wurde zuletzt bedient? Die Hinweise im Kampf zeigen die Tasten dieses Geräts.
 * Pad-Knöpfe kommen als Tastenereignisse mit `Pad:…`-Code an (`spieler/gamepad.ts`), darum genügt ein Lauscher.
 */
import { useSyncExternalStore } from 'react';
import { KIMODO_EINGABE } from '../kampf/rollenvorrang.js';
import { CONTROLLER } from '../spieler/controller.js';
import { schalterAn, vorgabeAn } from '../spiel/region.js';
import { tastenVon } from '../spieler/eingabe.js';

export type Eingabeart = 'tasten' | 'pad';
let jetzt: Eingabeart = 'tasten';
const hoerer = new Set<() => void>();
export const eingabeart = (): Eingabeart => jetzt;
function merke(art: Eingabeart) {
  if (art === jetzt) return;
  jetzt = art;
  hoerer.forEach(h => h());
}

/** Fängt vor allen anderen ab, damit ein Fenster, das die Taste verschluckt, die Anzeige nicht stehen lässt. */
export function bindeEingabeart(fenster: EventTarget): () => void {
  const taste = (e: Event) => merke((e as KeyboardEvent).code.startsWith('Pad:') ? 'pad' : 'tasten');
  const zeiger = (e: Event) => { if ((e as PointerEvent).pointerType === 'mouse') merke('tasten'); };
  const stick = () => merke('pad');
  if (CONTROLLER) fenster.addEventListener('padbewegung', stick);
  fenster.addEventListener('keydown', taste, { capture: true });
  fenster.addEventListener('pointerdown', zeiger, { capture: true });
  return () => {
    if (CONTROLLER) fenster.removeEventListener('padbewegung', stick);
    fenster.removeEventListener('keydown', taste, { capture: true });
    fenster.removeEventListener('pointerdown', zeiger, { capture: true });
  };
}
if (typeof window !== 'undefined') bindeEingabeart(window);

export const useEingabeart = (): Eingabeart =>
  useSyncExternalStore(h => { hoerer.add(h); return () => { hoerer.delete(h); }; }, eingabeart, eingabeart);

const PADWORT: Record<string, string> = { 'Pad:B:tippen': 'B', 'Pad:RS-Links': 'RS ←', 'Pad:RS-Rechts': 'RS →', 'Pad:Hoch': 'Pad ↑', 'Pad:Links': '←', 'Pad:Rechts': '→' };
/** Die Pad-Taste einer Aktion, wie sie im Hinweis steht. Leer, wenn die Aktion keine hat. */
export function padTaste(aktion: string): string {
  const code = tastenVon(aktion).find(t => t.startsWith('Pad:'));
  return code ? PADWORT[code] ?? code.slice(4) : '';
}

function ausweichtaste(art: Eingabeart): string {
  if (art === 'pad') return padTaste('rolle');
  if (!KIMODO_EINGABE) return 'K';
  return tastenVon('rolle').filter(t => !t.startsWith('Pad:')).map(t => t.replace(/^(Key|Digit)/, '')).join('/');
}

/** `greift` falsch: Regenten nehmen die Marke im Kampf nicht an (D905), dann fehlt der Griff in der Zeile. */
export function kampfhinweis(art: Eingabeart, greift = true): string {
  const ausweichen = ausweichtaste(art) + (KIMODO_EINGABE ? ' kurz für Schritt, geradeaus oder halten für Rolle' : ' Rolle');
  if (art === 'tasten') return `J leicht · I schwer · Shift+J im Lauf · ${ausweichen} · U/RMT Block${greift ? ' · F Reinigen' : ''} · Pfeile/Maus Linie · L Ziel · V nah · C Ansicht · Q/E · 1/2/3 Waffe`;
  const t = padTaste;
  const angriff = `${t('angriff_leicht')} leicht · ${t('angriff_schwer')} schwer · L3 + ${t('angriff_leicht')} im Lauf · ${ausweichen} · ${t('block')} Block · ${t('block')} + rechter Stick Linie`;
  const ziel = ` · ${t('zielen')} Ziel · rechter Stick Zielwechsel · ${t('waffe_tausch')} Waffe`;
  if (!CONTROLLER) return angriff + (greift ? ` · ${t('reinigen')} Reinigen` : '') + ziel;
  return angriff + (greift ? ` · ${t('reinigen')} greifen` : '') + (schalterAn('geraete') ? ` · ${t('geraet')} Gerät` : '')
    + (vorgabeAn('flasche') ? ` · ${t('trinken')} Sud` : '') + ziel + ` · ${t('umschau')} Ansicht · ${t('ansicht')} Nähe`;
}

export function markenhinweis(stufe: string, art: Eingabeart): string {
  if (stufe === 'kanal') return `im Griff — ${ausweichtaste(art)} löst`;
  if (stufe === 'greifbar') return `${art === 'pad' ? padTaste('reinigen') : 'F'} — greifen`;
  return stufe === 'nah' ? 'niedergerungen' : '';
}
