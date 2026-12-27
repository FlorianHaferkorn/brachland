import { OBERFLAECHE } from './oberflaeche.js';
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import React, { type Ref } from 'react';
import { REGENTENAKTIONEN, type Regentenaktion } from './regentenEingabe.js';

const KNOPF = {
  minHeight: 44, padding: '6px 12px', fontSize: 14, outlineOffset: 3,
  color: '#e6d5aa', background: '#ae8b4416', border: '1px solid #82734f',
};

export function RegentenDialog({ ref, name, aktionen, bereit, onAktion, onAbbrechen }: {
  ref: Ref<HTMLDivElement>;
  name: string;
  aktionen: readonly Regentenaktion[];
  bereit: boolean;
  onAktion: (aktion: Regentenaktion) => void;
  onAbbrechen: () => void;
}) {
  const pad = usePadHinweise();
  const titelId = React.useId();
  return (
    <div className="brach-schleier" style={{
      position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center',
      boxSizing: 'border-box', padding: 'clamp(12px, 3vw, 24px)',
    }}>
      <div ref={ref} className={OBERFLAECHE ? 'of-frage' : 'brach-dialog'} role="dialog" aria-modal="true" aria-labelledby={titelId} style={{
        width: 'min(100%, 440px)', boxSizing: 'border-box', maxHeight: 'calc(100dvh - clamp(24px, 6vw, 48px))',
        overflowY: 'auto', padding: 'clamp(16px, 3vw, 28px)', overflowWrap: 'anywhere',
      }}>
        <h2 id={titelId} style={{ color: '#f0e5ca', font: '400 clamp(22px, 3vw, 30px)/1.15 Georgia, serif', margin: '0 0 16px' }}>{name}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {aktionen.map(id => {
            const option = REGENTENAKTIONEN[id];
            return (
              <button key={id} type="button" disabled={!bereit} onClick={() => onAktion(id)}
                style={bereit ? KNOPF : { ...KNOPF, color: '#b3aa95', background: 'transparent', borderColor: '#5e5647' }}>
                {option.text}
                {'zusatz' in option && <span style={{ display: 'block', fontSize: 11 }}>{option.zusatz}</span>}
              </button>
            );
          })}
          <button type="button" data-ort-fokus="anfang" onClick={onAbbrechen}
            style={{ ...KNOPF, background: 'transparent', color: '#e6dfce' }}>Abbrechen</button>
        </div>
        <p style={{ color: '#c5bda9', fontSize: 12, margin: '10px 0 0' }}>
          {pad ? PAD_WAHL + ' · B zurück' : 'Tab / Steuerkreuz wählen · Eingabe / Pad A bestätigen · Esc / Pad B oder Start abbrechen'}
        </p>
      </div>
    </div>
  );
}
