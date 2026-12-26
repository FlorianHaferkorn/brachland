/**
 * BRACHLAND — Gespräch mit einem Bewohner (D864, ADR-0022)
 *
 * Unten links und schmal: Die Kamera stellt beide Figuren in die Mitte, dort darf auch bei drei Antworten nichts liegen. Rechts, wenn
 * links im Bild etwas geschieht (D868). Eine Replik nach der anderen, am Ende die Antworten. Tastatur, Maus
 * und Pad laufen über `ortsEingabe.ts`, wie bei jedem Ortsfenster. Kursiv ist, was man sieht.
 */
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import { CONTROLLER } from '../spieler/controller.js';
import { useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { Gespraechsantwort, Replik } from '../data/schema.js';
import { LAGE } from '../bewohner/gang.js';
import type { OffenesGespraech } from '../bewohner/benutzeBewohner.js';

const KNOPF = { width: '100%', textAlign: 'left', boxShadow: 'none', fontSize: 15 } as const;

function Zeile({ zeile }: { zeile: Replik }) {
  return <>
    {zeile.tut && <span style={{ display: 'block', fontStyle: 'italic', color: 'var(--brach-matt)', marginBottom: zeile.sagt ? 6 : 0 }}>{zeile.tut}</span>}
    {zeile.sagt && <span style={{ display: 'block' }}>„{zeile.sagt}“</span>}
  </>;
}

export function Gespraech({ ref, gespraech, onAntwort, onSchliessen }: {
  ref?: Ref<HTMLDivElement>;
  gespraech: OffenesGespraech;
  onAntwort: (a: Gespraechsantwort) => void;
  onSchliessen: () => void;
}) {
  const pad = usePadHinweise();
  const { name, lauf, rechts } = gespraech;
  const [stelle, setStelle] = useState({ lauf, i: 0 });
  // Neuer Knoten: wieder bei der ersten Replik. Im selben Durchgang, damit kein altes Bild aufblitzt.
  const i = stelle.lauf === lauf ? stelle.i : 0;
  const letzte = i >= lauf.fassung.zeilen.length - 1;
  const knoepfe = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { knoepfe.current?.querySelector('button')?.focus({ preventScroll: !CONTROLLER }); }, [lauf, i]);
  useLayoutEffect(() => { const sagt = lauf.fassung.zeilen[i]?.sagt; LAGE.satz = sagt ? { text: sagt } : null; return () => { LAGE.satz = null; }; }, [lauf, i]);
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: rechts ? 'end' : 'end start', boxSizing: 'border-box',
      padding: 'clamp(12px, 3vw, 24px)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 5vh, 56px))' }}>
      <div ref={ref} className="brach-tafel" role="dialog" aria-modal="true" aria-labelledby="gespraech-name" aria-describedby="gespraech-text"
        data-knoten={lauf.knoten} style={{ width: 'min(100%, 420px)', maxHeight: '60dvh', overflowY: 'auto', padding: 'clamp(14px, 2.4vw, 22px)' }}>
        <h2 id="gespraech-name" className="brach-titel">{name}</h2>
        <p id="gespraech-text" aria-live="polite" style={{ font: '400 17px/1.55 Georgia, "Times New Roman", serif', margin: '10px 0 16px', minHeight: '3.1em' }}>
          <Zeile zeile={lauf.fassung.zeilen[i]} />
        </p>
        <div ref={knoepfe} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!letzte
            ? <button type="button" data-ort-fokus="anfang" className="brach-knopf" style={KNOPF} onClick={() => setStelle({ lauf, i: i + 1 })}>Weiter</button>
            : lauf.antworten.map((a, n) => (
              <button key={a.text} type="button" {...(n ? {} : { 'data-ort-fokus': 'anfang' })} className="brach-knopf" style={KNOPF}
                onClick={() => onAntwort(a)}>{a.text}</button>
            ))}
        </div>
        <div className="brach-matt" style={{ fontSize: 12, marginTop: 12, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <span>{pad ? PAD_WAHL : 'Pfeile / Steuerkreuz wählen · Eingabe / Pad A'}</span>
          <button type="button" tabIndex={-1} onClick={onSchliessen} style={{ all: 'unset', cursor: 'pointer' }}>{pad ? 'B weggehen' : 'Weggehen · Esc / Start'}</button>
        </div>
      </div>
    </div>
  );
}

/** Im Vorbeigehen: eine Zeile, die niemanden aufhält. */
export function Bemerkung({ name, zeile }: { name: string; zeile: Replik }) {
  return <div role="status" className="brach-tafel brach-untertitel" style={{ fontSize: 15, padding: '6px 14px', textAlign: 'center' }}>
    <span className="brach-matt" style={{ fontSize: 12 }}>{name}</span><br />
    {zeile.sagt ? `„${zeile.sagt}“` : <em>{zeile.tut}</em>}
  </div>;
}
