import { OBERFLAECHE } from './oberflaeche.js';
import { CONTROLLER } from '../spieler/controller.js';
import { eingabeart } from './eingabeart.js';
import { useEffect, useRef, type RefObject } from 'react';
import { tastenVon } from '../spieler/eingabe.js';
import { TAUCHLUFT_MAX, type Tauchlage, type Tauchluft } from '../spieler/tauchen.js';

/** Wie beim Rennen gelten die tatsächlich belegten Tasten. Halten gilt auch im Umschaltmodus. */
export function tauchhinweis(lage: Tauchlage, liter: number, codes = tastenVon('rennen')): string {
  if (lage === 'land') return liter < TAUCHLUFT_MAX ? 'Rasten füllt die Flasche' : '';
  if (lage === 'aufstieg') return 'Auftauchen';
  if (lage === 'taucht') return 'Zum Auftauchen loslassen';
  if (liter <= 0) return 'An einer Zuflucht auffüllen';
  if (lage === 'loslassen') return 'Loslassen und erneut halten';
  if (CONTROLLER && eingabeart() === 'pad') codes = codes.filter(c => c.startsWith('Pad:'));
  const tasten = codes.map(code => code.replace(/^Key(?=[A-Z]$)|^Digit(?=[0-9]$)/, '')
    .replace(/^Shift(Left|Right)$/, 'Umschalt').replace(/^Pad:/, 'Pad ').replace(/:halten$/, ''));
  const belegung = [...new Set(tasten)].join(' / ');
  return belegung ? 'Tauchen · ' + belegung + ' halten' : 'Zum Tauchen „Rennen“ belegen';
}

export function Tauchanzeige({ luft, lage, rast }: {
  luft: RefObject<Tauchluft>; lage: RefObject<Tauchlage>; rast: boolean;
}) {
  const huelle = useRef<HTMLDivElement>(null);
  const anzeige = useRef<HTMLMeterElement>(null);
  const zahl = useRef<HTMLSpanElement>(null);
  const hinweis = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let letzterText = '', letzteZahl = -1;
    const messen = () => {
      const h = huelle.current, wert = anzeige.current, l = zahl.current, t = hinweis.current;
      if (!h || !wert || !l || !t) return;
      const zeigen = rast || lage.current !== 'land';
      if (h.hidden === zeigen) h.hidden = !zeigen;
      if (!zeigen) return;
      const liter = Math.ceil(luft.current.liter);
      if (letzteZahl !== liter) {
        wert.value = letzteZahl = liter;
        l.textContent = liter + ' l';
      }
      const text = tauchhinweis(lage.current, liter);
      if (letzterText !== text) t.textContent = letzterText = text;
    };
    messen();
    const id = window.setInterval(messen, 200);
    return () => window.clearInterval(id);
  }, [luft, lage, rast]);

  return (
    <div ref={huelle} className={OBERFLAECHE ? 'of-anzeige' : undefined} hidden style={{
      position: 'fixed', bottom: 'calc(env(safe-area-inset-bottom, 8px) + 77px)',
      left: '50%', transform: 'translateX(-50%)', zIndex: 10, pointerEvents: 'none',
      width: 'max-content', maxWidth: '90vw', textAlign: 'center',
      fontSize: 13, lineHeight: 1.5, color: '#edf1ee', background: '#0d1715e0',
      borderRadius: 6, padding: '4px 12px', fontVariantNumeric: 'tabular-nums',
    }}>
      Flaschenluft <meter aria-label="Flaschenluft" ref={anzeige} min={0} max={TAUCHLUFT_MAX} style={{ width: 82, margin: '0 4px' }} />
      <span ref={zahl} />
      <span ref={hinweis} style={{ display: 'block', color: '#c9dbd2' }} />
    </div>
  );
}
