import { OBERFLAECHE } from './oberflaeche.js';
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import React, { type Ref } from 'react';

const KNOPF = {
  minHeight: 44, padding: '6px 14px', fontSize: 14, outlineOffset: 3,
  color: '#e6dfce', background: 'transparent', border: '1px solid #82734f',
};

export function Reisedialog({ ref, ziel, bereit, reist, onAbbrechen, onReisen }: {
  ref: Ref<HTMLDivElement>;
  ziel: string;
  bereit: boolean;
  reist: boolean;
  onAbbrechen: () => void;
  onReisen: () => void;
}) {
  const pad = usePadHinweise();
  const titelId = React.useId();
  return (
    <div className="brach-schleier" style={{
      position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center',
      boxSizing: 'border-box', padding: 'clamp(12px, 3vw, 24px)',
    }}>
      <div ref={ref} className={OBERFLAECHE ? 'of-frage of-reise' : 'brach-dialog'} role="dialog" aria-modal="true" aria-labelledby={titelId} style={{
        width: 'min(100%, 440px)', boxSizing: 'border-box', maxHeight: 'calc(100dvh - clamp(24px, 6vw, 48px))',
        overflowY: 'auto', padding: 'clamp(16px, 3vw, 28px)', overflowWrap: 'anywhere',
      }}>
        <h2 id={titelId} style={{ color: '#f0e5ca', font: '400 clamp(22px, 3vw, 30px)/1.15 Georgia, serif', margin: '0 0 16px' }}>{OBERFLAECHE ? `Ins ${ziel} reisen` : `Ins ${ziel} reisen?`}</h2>
        {OBERFLAECHE && <p>Die Reise setzt einen gespeicherten Spielstand voraus.</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" data-ort-fokus="anfang" onClick={onAbbrechen} disabled={reist} style={KNOPF}>{OBERFLAECHE ? 'Bleiben' : 'Abbrechen'}</button>
          <button type="button" onClick={onReisen} disabled={!bereit || reist}
            style={{ ...KNOPF, background: bereit && !reist ? '#ae8b4424' : 'transparent',
              color: bereit && !reist ? '#e6d5aa' : '#b3aa95' }}>{OBERFLAECHE ? 'Gehen' : 'Reisen'}</button>
        </div>
        <p className={OBERFLAECHE && !reist ? 'of-vorlesen' : undefined} style={{ color: '#c5bda9', fontSize: 12, margin: '10px 0 0' }}>
          {reist ? <span role="status">Reise wird geladen …</span>
            : pad ? PAD_WAHL + ' · B zurück' : 'Tab / Steuerkreuz wählen · Eingabe / Pad A bestätigen · Esc / Start abbrechen'}
        </p>
      </div>
    </div>
  );
}
