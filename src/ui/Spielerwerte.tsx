import React, { useEffect, useState } from 'react';
import { hoechstwert, type Ausdauer } from '../spieler/ausdauer.js';
import type { KampfStand } from './Kampfanzeige.js';

export interface Vorrat { wert: number; maximum: number }

export function vorratProzent(v: Vorrat | null | undefined): number | undefined {
  if (!v || !Number.isFinite(v.wert) || !Number.isFinite(v.maximum) || v.maximum <= 0) return undefined;
  return Math.round(100 * Math.max(0, Math.min(1, v.wert / v.maximum)));
}

export function Spielerwerte({ ausdauer, kampf, weltleben, sprintAktiv, beutel, gegenstaende, children }: {
  ausdauer: React.RefObject<Ausdauer>;
  kampf?: React.RefObject<KampfStand | null>;
  weltleben?: React.RefObject<Vorrat | null>;
  sprintAktiv?: React.RefObject<boolean>;
  beutel?: Readonly<Record<string, number>>;
  gegenstaende?: ReadonlyMap<string, { name: string }>;
  /** Unter den Balken: die Sudflasche (D900). */
  children?: React.ReactNode;
}) {
  const [stand, setStand] = useState<{ leben?: number; ausdauer?: number; erschoepft: boolean; sprint: boolean }>({
    erschoepft: false, sprint: false,
  });
  useEffect(() => {
    const lesen = () => {
      const k = kampf?.current;
      const a = ausdauer.current;
      const vital = kampf ? (k && { wert: k.leben, maximum: k.lebenMax }) : weltleben?.current;
      const neu = { leben: vorratProzent(vital),
        ausdauer: vorratProzent(a && { wert: a.wert, maximum: hoechstwert(a) }),
        erschoepft: a?.erschoepft ?? false, sprint: !kampf && (sprintAktiv?.current ?? false),
      };
      setStand(alt => alt.leben === neu.leben && alt.ausdauer === neu.ausdauer
        && alt.erschoepft === neu.erschoepft && alt.sprint === neu.sprint ? alt : neu);
    };
    lesen();
    const takt = window.setInterval(lesen, 100);
    return () => window.clearInterval(takt);
  }, [ausdauer, kampf, weltleben, sprintAktiv]);
  const ausdauerzustand = [stand.erschoepft ? 'Erschöpft' : undefined, !kampf && stand.sprint ? 'Sprint' : undefined]
    .filter(Boolean).join(' · ');
  return (
    <section aria-label="Zustand der Spielfigur" className="weltanzeige">
      <Spielervorrat name="Leben" stand={stand.leben}
        farbe={stand.leben !== undefined && stand.leben < 30 ? '#dd927c' : '#cda685'} />
      <Spielervorrat name="Ausdauer" stand={stand.ausdauer}
        farbe={stand.erschoepft ? '#dd927c' : '#a9bd9e'} zustand={ausdauerzustand} />
      {children}
      {beutel && <Weltbeutel beutel={beutel} gegenstaende={gegenstaende} />}
    </section>
  );
}

const scrolltasten = new Set([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

export function Weltbeutel({ beutel, gegenstaende }: {
  beutel: Readonly<Record<string, number>>;
  gegenstaende?: ReadonlyMap<string, { name: string }>;
}) {
  const vorrat = Object.entries(beutel).filter(([, n]) => Number.isFinite(n) && n > 0);
  return (
    <details className="weltanzeige-beutel">
      <summary onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        // Space gehört hier dem Beutel. Die Welt würde dieselbe Taste als Sprung lesen.
        e.stopPropagation();
        e.preventDefault();
        const beutel = e.currentTarget.parentElement as HTMLDetailsElement;
        if (!e.repeat) beutel.open = !beutel.open;
      }} onKeyUp={e => {
        if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
      }}>
        Beutel <span>{vorrat.reduce((summe, [, n]) => summe + n, 0)} Stk.</span>
      </summary>
      {vorrat.length > 0
        ? <div className="weltanzeige-beutelinhalt" role="group" aria-label="Beutelinhalt" tabIndex={0}
            onKeyDown={e => { if (scrolltasten.has(e.key)) e.stopPropagation(); }}>
            <ul>{vorrat.map(([id, n]) => <li key={id}><span>{gegenstaende?.get(id)?.name ?? id}</span><span>×{n}</span></li>)}</ul>
          </div>
        : <p>Der Beutel ist leer.</p>}
    </details>
  );
}

function Spielervorrat({ name, stand, zustand, farbe }: {
  name: string; stand?: number; zustand?: string; farbe: string;
}) {
  return (
    <div role={stand === undefined ? undefined : 'meter'} aria-label={stand === undefined ? undefined : name}
      aria-valuemin={stand === undefined ? undefined : 0} aria-valuemax={stand === undefined ? undefined : 100}
      aria-valuenow={stand} aria-valuetext={stand === undefined ? undefined : [`${stand} Prozent`, zustand].filter(Boolean).join(', ')}>
      <div className="weltanzeige-zeile">
        <span>{name}</span><span>{stand === undefined ? '—' : `${stand}%`}</span>
      </div>
      <div className="weltanzeige-spur" aria-hidden="true">
        <div style={{ background: farbe, width: `${stand ?? 0}%`, height: '100%' }} />
      </div>
      {zustand && <div className="weltanzeige-zustand">{zustand}</div>}
    </div>
  );
}
