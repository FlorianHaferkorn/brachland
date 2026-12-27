import { OBERFLAECHE } from './oberflaeche.js';
/**
 * BRACHLAND — Entscheidung am Steigrohr und Abspann (Menü v1, Bildschirm 13; D801)
 *
 * Zeigt nur, was `spiel/enden.ts` ausrechnet, und ändert den Spielstand nicht. Nach dem Abspann steht man wieder vor
 * der Entscheidung. Der Rahmen ist derselbe wie beim Ortsfenster: Fokus, Esc und Pad laufen über `ortsEingabe.ts`.
 */
import { useEffect, useRef, useState, type Ref } from 'react';
import { usePadHinweise } from './padHinweise.js';
import type { Ende, Enden } from '../data/schema.js';
import type { Endenlage } from '../spiel/enden.js';

const KNOPF = {
  minHeight: 44, padding: '8px 14px', fontSize: 14, outlineOffset: 3, textAlign: 'left',
  color: '#e6dfce', background: 'transparent', border: '1px solid #82734f', cursor: 'pointer',
} as const;

export function Abspann({ ref, ort, lagen, reif, onSchliessen }: {
  ref?: Ref<HTMLDivElement>;
  ort: Enden['ort'];
  lagen: readonly Endenlage[];
  reif: boolean;
  onSchliessen: () => void;
}) {
  const pad = usePadHinweise();
  const [ende, setEnde] = useState<Ende | null>(null);
  const [bild, setBild] = useState(0);
  const weiter = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (ende) weiter.current?.focus(); }, [ende, bild]);
  const fertig = !!ende && bild >= ende.bilder.length;
  const text = !ende ? (reif ? ort.offen : ort.still)
    : fertig ? 'Der Stand vor der Entscheidung bleibt erhalten. Quellen und Lizenzen stehen im Feldbuch unter „Heft“.'
    : ende.bilder[bild];
  return (
    <div className="brach-schleier" style={{
      position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center', boxSizing: 'border-box',
      padding: 'clamp(12px, 3vw, 24px)', ...(ende && !OBERFLAECHE ? { background: '#080b0af2' } : {}),
    }}>
      <div ref={ref} className={OBERFLAECHE ? 'of-frage' : 'brach-dialog'} role="dialog" aria-modal="true" aria-labelledby="ende-titel" aria-describedby="ende-text"
        data-ende={ende?.id} style={{
          width: 'min(100%, 520px)', boxSizing: 'border-box', maxHeight: 'calc(100dvh - clamp(24px, 6vw, 48px))',
          overflowY: 'auto', padding: 'clamp(16px, 3vw, 28px)', overflowWrap: 'anywhere',
        }}>
        <h2 id="ende-titel" style={{ color: '#f0e5ca', font: '400 clamp(22px, 3vw, 30px)/1.15 Georgia, serif', margin: '0 0 12px' }}>
          {!ende ? ort.name : fertig ? 'BRACHLAND' : ende.name}
        </h2>
        <p id="ende-text" aria-live="polite" style={{ color: '#e6dfce', fontSize: ende ? 17 : 14, lineHeight: 1.6, margin: '0 0 18px' }}>{text}</p>
        {!ende && reif && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {lagen.map(l => l.offen
              ? <button key={l.ende.id} type="button" style={{ ...KNOPF, color: '#dfc58e', background: '#ae8b4416' }}
                  onClick={() => { setEnde(l.ende); setBild(0); }}>{l.ende.knopf}</button>
              : <div key={l.ende.id} style={{ color: '#c5bda9', fontSize: 13, fontStyle: 'italic', padding: '4px 0' }}>{l.ende.verschlossen}</div>)}
          </div>
        )}
        {ende && !fertig
          ? <button ref={weiter} type="button" style={KNOPF} onClick={() => setBild(b => b + 1)}>{OBERFLAECHE ? 'Weiterlesen' : 'Weiter'}</button>
          : <button ref={weiter} type="button" data-ort-fokus="anfang" style={KNOPF} onClick={onSchliessen}>
              {OBERFLAECHE ? (fertig ? 'Zurückkehren' : 'Schließen') : fertig ? 'Zurück vor die Entscheidung' : pad ? 'B schließen' : 'Schließen · Esc / Start'}</button>}
      </div>
    </div>
  );
}
