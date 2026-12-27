import { OBERFLAECHE } from './oberflaeche.js';
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import { spielstartAdresse } from '../spieler/controller.js';
import React, { type Ref } from 'react';
import { Aufwachwahl } from './aufwachbedienung.js';

const AKTION = {
  display: 'block', minHeight: 44, padding: '10px 14px', boxSizing: 'border-box',
  border: '1px solid #82734f', font: 'inherit', fontSize: 14,
  textAlign: 'center', outlineOffset: 3,
} as const;

export function Aufwachdialog({ ref, meldung, warnung, onErneut, vorFortsetzen }: {
  ref: Ref<HTMLDivElement>;
  meldung: string;
  warnung?: string;
  onErneut: () => void | false;
  vorFortsetzen: () => void | false;
}) {
  const pad = usePadHinweise();
  const titelId = React.useId();
  const textId = React.useId();
  const [wahl] = React.useState(() => new Aufwachwahl());
  React.useEffect(() => {
    const zurueck = (e: PageTransitionEvent) => { if (e.persisted) wahl.zuruecksetzen(); };
    window.addEventListener('pageshow', zurueck);
    return () => window.removeEventListener('pageshow', zurueck);
  }, [wahl]);
  return (
    <div className="brach-schleier" style={{
      position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', overflowY: 'auto',
      boxSizing: 'border-box', color: '#e6dfce', padding: 'clamp(12px, 3vw, 24px)',
    }}>
      <div ref={ref} className={OBERFLAECHE ? 'of-frage' : 'brach-dialog'} role="alertdialog" aria-modal="true" aria-labelledby={titelId} aria-describedby={textId}
        style={{
          width: 'min(100%, 460px)', boxSizing: 'border-box', maxHeight: 'calc(100dvh - clamp(24px, 6vw, 48px))',
          overflowY: 'auto', padding: 'clamp(16px, 3vw, 28px)', overflowWrap: 'anywhere',
        }}>
        <h1 id={titelId} style={{ color: '#f0e5ca', font: '400 clamp(22px, 3vw, 30px)/1.15 Georgia, serif', margin: '0 0 12px' }}>Aufwachen fehlgeschlagen</h1>
        <p id={textId} role="alert" style={{ lineHeight: 1.5, margin: '0 0 12px' }}>{meldung}</p>
        {warnung && <p role="alert" style={{
          color: '#fff3e1', background: '#231b17', borderLeft: '3px solid #e6ad70',
          padding: '8px 10px', margin: '0 0 12px', lineHeight: 1.5,
        }}>{warnung}</p>}
        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" data-ort-fokus="anfang" onClick={() => wahl.ausloesen(onErneut)}
            style={{ ...AKTION, background: '#ae8b4424', color: '#e6d5aa', cursor: 'pointer' }}>
            Aufwachen erneut versuchen
          </button>
          <a data-aufwachaktion href={spielstartAdresse()} onClick={e => { if (!wahl.ausloesen(vorFortsetzen)) e.preventDefault(); }}
            style={{ ...AKTION, color: '#e6dfce', textDecoration: 'none' }}>
            Am letzten gesicherten Ort fortsetzen
          </a>
        </div>
        <p style={{ color: '#c5bda9', fontSize: 12, margin: '12px 0 0' }}>
          {pad ? PAD_WAHL : 'Tab / Steuerkreuz wählen · Eingabe / Pad A bestätigen'}
        </p>
      </div>
    </div>
  );
}
