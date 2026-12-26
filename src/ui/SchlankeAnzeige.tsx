/**
 * D1440: Leben und Ausdauer als zwei schmale Striche ohne Kasten und Zahlen (Vorgabe, `?schlank=0` zeigt den alten Kasten).
 * Schreibt je Bild direkt in den DOM wie `Kampfanzeige`. Zahlen stehen nur für Vorleseprogramme bereit.
 */
import React, { useEffect, useRef } from 'react';
import { hoechstwert, type Ausdauer } from '../spieler/ausdauer.js';
import { laufeBalken, type Balkenlauf } from './balkenlauf.js';
import type { KampfStand } from './Kampfanzeige.js';
import { schlankeSicht } from './schlankeSicht.js';
import { vorratProzent, type Vorrat } from './Spielerwerte.js';
import './SchlankeAnzeige.css';

export function SchlankeAnzeige({ ausdauer, kampf, weltleben, children }: {
  ausdauer: React.RefObject<Ausdauer>;
  kampf?: React.RefObject<KampfStand | null>;
  weltleben?: React.RefObject<Vorrat | null>;
  /** Die Sudflasche. */
  children?: React.ReactNode;
}) {
  const huelle = useRef<HTMLElement>(null);
  const leben = useRef<HTMLDivElement>(null);
  const kraft = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let id = 0, vorher = 0, ruhe = 0;
    let lebenslauf: Balkenlauf | undefined, kraftwert: number | undefined;
    const setze = (spur: HTMLDivElement, wert: number, nach: number, text: string) => {
      const [verlust, stand] = spur.children as unknown as [HTMLElement, HTMLElement];
      stand.style.transform = `scaleX(${wert.toFixed(4)})`;
      verlust.style.transform = `scaleX(${nach.toFixed(4)})`;
      const jetzt = String(Math.round(wert * 100));
      if (spur.getAttribute('aria-valuenow') !== jetzt || spur.getAttribute('aria-valuetext') !== text) {
        spur.setAttribute('aria-valuenow', jetzt);
        spur.setAttribute('aria-valuetext', text);
      }
    };
    const schritt = (ms: number) => {
      const dt = vorher ? Math.min(0.1, (ms - vorher) / 1000) : 0;
      vorher = ms;
      const k = kampf?.current, a = ausdauer.current;
      const v = kampf ? (k && { wert: k.leben, maximum: k.lebenMax }) : weltleben?.current;
      const l = vorratProzent(v) === undefined ? undefined : Math.max(0, Math.min(1, v!.wert / v!.maximum));
      const hoechstens = a ? hoechstwert(a) : 0;
      const s = a && hoechstens > 0 ? Math.max(0, Math.min(1, a.wert / hoechstens)) : undefined;
      ruhe = (l !== undefined && lebenslauf && Math.abs(l - lebenslauf.leben) > 1e-4)
        || (s !== undefined && kraftwert !== undefined && Math.abs(s - kraftwert) > 1e-4) ? 0 : ruhe + dt;
      kraftwert = s;
      if (l !== undefined && leben.current) {
        lebenslauf = laufeBalken(lebenslauf, l, dt);
        setze(leben.current, l, lebenslauf.nach, `${Math.round(l * 100)} Prozent`);
        leben.current.dataset.knapp = String(l < 0.3);
      }
      if (s !== undefined && kraft.current) {
        setze(kraft.current, s, s, `${Math.round(s * 100)} Prozent${a.erschoepft ? ', erschöpft' : ''}`);
        kraft.current.dataset.knapp = String(a.erschoepft);
      }
      if (huelle.current) {
        const sicht = schlankeSicht({ leben: l, ausdauer: s, kampf: !!kampf, ruhe });
        huelle.current.style.opacity = String(sicht);
        huelle.current.dataset.fort = String(sicht === 0);
      }
      id = requestAnimationFrame(schritt);
    };
    id = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(id);
  }, [ausdauer, kampf, weltleben]);

  return (
    <section ref={huelle} aria-label="Zustand der Spielfigur" className="schlankwerte">
      <div ref={leben} role="meter" aria-label="Leben" aria-valuemin={0} aria-valuemax={100} className="schlankwerte-leben"><i /><b /></div>
      <div ref={kraft} role="meter" aria-label="Ausdauer" aria-valuemin={0} aria-valuemax={100} className="schlankwerte-kraft"><i /><b /></div>
      {children}
    </section>
  );
}
