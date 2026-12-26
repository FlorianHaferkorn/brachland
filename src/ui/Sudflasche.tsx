import type { Flascheninhalt } from '../spiel/sudflasche.js';
import { padTaste, useEingabeart } from './eingabeart.js';

/** Schlucke der Sudflasche unter den Lebenswerten, zugleich der Knopf zum Trinken (D900, Vorgabe seit D1363). */
export function Sudflasche({ inhalt, taste, onTrinken }: { inhalt: Flascheninhalt; taste?: string; onTrinken?: () => void }) {
  const { schlucke, hoechstens, lose } = inhalt;
  const art = useEingabeart();
  return (
    <button type="button" className="weltanzeige-flasche" disabled={!onTrinken} onClick={onTrinken}
      aria-label={`Aus der Sudflasche trinken, ${schlucke} von ${hoechstens} Schlucken${lose ? `, ${lose} im Beutel` : ''}`}
      // Die Leertaste gehört hier dem Knopf. Die Welt würde sie als Sprung lesen.
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); }}>
      <span>Sud{taste ? <> <kbd>{art === 'pad' ? padTaste('trinken') : taste}</kbd></> : null}</span>
      <span>{schlucke}/{hoechstens}{lose > 0 && ` +${lose}`}</span>
    </button>
  );
}
