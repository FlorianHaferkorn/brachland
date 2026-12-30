import { OBERFLAECHE } from './oberflaeche.js';
import { CONTROLLER } from '../spieler/controller.js';
/**
 * BRACHLAND — Kampfanzeige (Stufe 1, ADR-0007)
 *
 * Drei Dinge, sonst nichts: eigenes Leben, Leben + Haltung des aufgeschalteten
 * Ziels, eine kurze Meldung („ausgewichen", „Haltung gebrochen"). Die Haltung
 * steht nur beim Ziel, weil sie dort die Entscheidung trägt (jetzt nachsetzen
 * oder zurück); die eigene liest man an der Figur.
 *
 * Wie die Ausdaueranzeige: `Kampfplatz` schreibt einen Stand in eine Ref, diese
 * Komponente liest ihn per requestAnimationFrame und schreibt direkt in den DOM.
 * Kein React-State je Bild.
 */
import { useEffect, useRef } from 'react';
import { PALETTE } from '../world/palette.js';
import { Lebensbalken } from './Lebensbalken.js';
import { LEBENSBALKEN, type Balkengegner } from './balkenlauf.js';
import { eingabeart, kampfhinweis, markenhinweis } from './eingabeart.js';

/** D417: die eine Signalfarbe (ADR-0018) — dieselbe wie die Zielmarke und die Marke am Unterarm (D383). */
const SIGNAL = PALETTE.befall.signal;
const LADUNG = OBERFLAECHE ? 'var(--emaille)' : SIGNAL;
const HALTUNG = OBERFLAECHE ? 'var(--zink)' : '#b89a5a';
/** So viele Rauten zeigt die Ladungsreihe höchstens (Fassung 4 + 2 je Regent + Stufen). */
const RAUTEN = 12;

export interface KampfStand {
  leben: number;
  lebenMax: number;
  phase: string;
  ziel: { leben: number; lebenMax: number; haltung: number; haltungMax: number; phase: string;
    /** D909: Mensch oder Tier. Fehlt es, bleibt der Wundstrich aus. */ mensch?: boolean } | null;
  /** D1245: Lebensbalken je Gegner, fehlt mit `?lebensbalken=0`. */
  gegnerbalken?: Balkengegner[];
  gegnerUebrig: number;
  gegnerGesamt: number;
  /** Phase@Abstand je Gegner — nur für `tools/mess/kampf.mjs`, steht als data-Attribut am Knoten. */
  protokoll: string;
  meldung: string;
  /** Zeitpunkt der Meldung in Sekunden (Uhr des Canvas). */
  meldungSeit: number;
  /** Name der geführten Waffe (ADR-0008). */
  waffe: string;
  /** D188: Ladung des Kernfunkens 0…1, `null` ohne Funken. */
  ladung?: number | null;
  /** Wartet der Platz noch auf die erste Eingabe? Dann steht die Meldung ohne Ausblenden. */
  ruhig: boolean;
  /** Zählt erlittene Treffer — ein neuer Wert lässt den Rand rot aufblitzen (D171). */
  getroffen: number;
  /** Name des laufenden eigenen Schlags oder leer — für `tools/mess/kampf.mjs`. */
  schlag: string;
  /**
   * Linienraute (ADR-0009 Stufe 2, D174): eigene gewählte Linie, gedeckte Linie des Ziels, die
   * kommende Linie seines Schlags und ob gerade das Paradefenster offen ist. `null` ohne Menschenziel.
   */
  linien?: { eigen?: string; deckung?: string; kommt?: string; parade: boolean } | null;
  /**
   * D417: die Marke — Ladungen und Fassung, ob ein Griff möglich ist (`kampf/markengriff.ts` `reinigenLage`:
   * `nah` niedergerungen und in Reichweite, `greifbar` F greift jetzt, `kanal` im Griff) und der Fortschritt
   * am Tier 0…1. `null` ohne Marke.
   */
  marke?: { ladung: number; fassung: number; stufe: 'kanal' | 'greifbar' | 'nah' | 'aus'; fortschritt: number | null } | null;
}

/** So lange glüht der rote Rand nach einem Treffer nach (D171). */
const RAND_DAUER = 0.45;

const MELDUNG_DAUER = 1.6;

const balken = (breite: number, hoehe: number): React.CSSProperties => ({
  width: breite, height: hoehe, background: '#0d1210cc', borderRadius: 2,
  border: '1px solid #2a3632', overflow: 'hidden',
});
const fuellung: React.CSSProperties = { height: '100%', width: '100%' };

/** D189: In der Galerie trägt die Leiste die Bedienung — die Tastenzeile wäre doppelt. */
const OHNE_HILFE = !OBERFLAECHE && typeof location !== 'undefined' && new URLSearchParams(location.search).has('galerie');

export function Kampfanzeige({ stand, eigenesLeben = true, wundAb, greift = true }: {
  stand: React.RefObject<KampfStand | null>; eigenesLeben?: boolean;
  /** D909 „Wundblick“: Anteil am vollen Leben, ab dem die Marke greifen kann. */
  wundAb?: number;
  /** Lässt sich der Gegner mit der Marke reinigen? Beim Regenten nicht. */
  greift?: boolean;
}) {
  const wundstrich = useRef<HTMLDivElement>(null);
  const eigen = useRef<HTMLDivElement>(null);
  const funke = useRef<HTMLDivElement>(null);
  const funkeRahmen = useRef<HTMLDivElement>(null);
  const zielHuelle = useRef<HTMLDivElement>(null);
  const zielLeben = useRef<HTMLDivElement>(null);
  const zielHaltung = useRef<HTMLDivElement>(null);
  const meldung = useRef<HTMLDivElement>(null);
  const zaehler = useRef<HTMLSpanElement>(null);
  const hilfe = useRef<HTMLSpanElement>(null);
  const wurzel = useRef<HTMLDivElement>(null);
  const rand = useRef<HTMLDivElement>(null);
  const raute = useRef<HTMLDivElement>(null);
  const markeReihe = useRef<HTMLDivElement>(null);
  const markeFort = useRef<HTMLDivElement>(null);
  const markeFortRahmen = useRef<HTMLDivElement>(null);
  const markeHinweis = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let laeuft = true;
    let letzteMeldung = -1;
    let meldungAb = 0;
    let getroffen = -1, randAb = -99;
    const schritt = (ms: number) => {
      if (!laeuft) return;
      const s = stand.current;
      if (s) {
        const t = ms / 1000;
        if (eigen.current) {
          const a = Math.max(0, s.leben / s.lebenMax);
          eigen.current.style.width = `${(a * 100).toFixed(1)}%`;
          eigen.current.style.background = a < 0.3 ? '#8d5148' : '#9c7d62';
        }
        if (zielHuelle.current) zielHuelle.current.style.opacity = s.ziel ? '1' : '0';
        if (wundstrich.current && wundAb !== undefined) {
          const zeigt = s.ziel?.mensch === false && !!s.marke;
          wundstrich.current.style.opacity = zeigt ? '1' : '0';
          wundstrich.current.style.background = zeigt && s.ziel!.leben <= wundAb * s.ziel!.lebenMax ? SIGNAL : '#f3f0e6';
        }
        if (s.ziel && zielLeben.current && zielHaltung.current) {
          zielLeben.current.style.width = `${(Math.max(0, s.ziel.leben / s.ziel.lebenMax) * 100).toFixed(1)}%`;
          const h = Math.max(0, s.ziel.haltung / s.ziel.haltungMax);
          zielHaltung.current.style.width = `${(h * 100).toFixed(1)}%`;
          zielHaltung.current.style.background = s.ziel.phase === 'betaeubt' ? '#6f8fb0' : HALTUNG;
        }
        // Roter Rand beim Treffer (D171): Man merkt den Treffer, bevor man auf den Balken schaut.
        if (s.getroffen !== getroffen) { if (getroffen >= 0 && s.getroffen > getroffen) randAb = t; getroffen = s.getroffen; }
        if (rand.current) {
          const alter = t - randAb;
          rand.current.style.opacity = alter < RAND_DAUER ? String((1 - alter / RAND_DAUER) * 0.85) : '0';
        }
        if (wurzel.current) {
          wurzel.current.dataset.ich = `${s.phase}${s.schlag ? `:${s.schlag}` : ''} ${Math.round(s.leben)}`;
          wurzel.current.dataset.gegner = s.protokoll;
        }
        if (raute.current) {
          const l = s.linien;
          raute.current.style.opacity = l ? '1' : '0';
          for (const feld of Array.from(raute.current.children) as HTMLElement[]) {
            const n = feld.dataset.linie;
            feld.style.background = l && l.kommt === n ? (l.parade ? (OBERFLAECHE ? 'var(--emaille)' : '#e0b050') : '#a0452f')
              : l?.deckung === n ? '#5d6a66' : '#0d1210aa';
            feld.style.borderColor = l?.eigen === n ? '#f3f0e6' : '#2a3632';
          }
        }
        if (funke.current && funkeRahmen.current) {
          const l = s.ladung;
          funkeRahmen.current.style.display = l == null ? 'none' : 'block';
          if (l != null) {
            funke.current.style.width = `${(Math.min(1, l) * 100).toFixed(1)}%`;
            funke.current.style.background = l >= 1 ? '#7fd4ff' : '#3f86b8';
            funkeRahmen.current.style.boxShadow = l >= 1 ? '0 0 8px #7fd4ff' : 'none';
          }
        }
        // D417: Marke — Rauten für die Ladungen, ein dünner Balken für den Griff, ein leiser Hinweis.
        const mk = s.marke;
        if (markeReihe.current) {
          markeReihe.current.style.display = mk ? 'flex' : 'none';
          if (mk) (Array.from(markeReihe.current.children) as HTMLElement[]).forEach((r, i) => {
            r.style.display = i < Math.min(RAUTEN, mk.fassung) ? 'block' : 'none';
            r.style.background = i < Math.floor(mk.ladung + 1e-9) ? LADUNG : 'transparent';
          });
        }
        if (markeFortRahmen.current && markeFort.current) {
          const f = mk?.fortschritt;
          markeFortRahmen.current.style.opacity = f != null && (f > 0 || mk?.stufe === 'kanal') ? '1' : '0';
          markeFort.current.style.width = `${(Math.min(1, f ?? 0) * 100).toFixed(1)}%`;
        }
        if (markeHinweis.current) {
          const st = mk?.stufe ?? 'aus';
          markeHinweis.current.textContent = markenhinweis(st, eingabeart());
          markeHinweis.current.style.opacity = st === 'greifbar' || st === 'kanal' ? '0.95' : st === 'nah' ? '0.45' : '0';
        }
        if (hilfe.current && hilfe.current.dataset.art !== eingabeart()) {
          hilfe.current.dataset.art = eingabeart();
          hilfe.current.textContent = kampfhinweis(eingabeart(), greift);
        }
        if (zaehler.current) zaehler.current.textContent = `${s.gegnerUebrig}/${s.gegnerGesamt} · ${s.waffe}`;
        // Meldungszeit kommt aus der Canvas-Uhr, die Anzeige hat ihre eigene —
        // deshalb auf den Wechsel reagieren statt die Zeiten zu vergleichen.
        if (s.meldungSeit !== letzteMeldung) { letzteMeldung = s.meldungSeit; meldungAb = t; }
        if (meldung.current) {
          const alter = t - meldungAb;
          meldung.current.textContent = s.meldung;
          meldung.current.style.opacity = s.ruhig ? '1' : s.meldung && alter < MELDUNG_DAUER
            ? String(Math.min(1, (MELDUNG_DAUER - alter) / 0.4)) : '0';
        }
      }
      requestAnimationFrame(schritt);
    };
    const id = requestAnimationFrame(schritt);
    return () => { laeuft = false; cancelAnimationFrame(id); };
  }, [stand, wundAb, greift]);

  const text: React.CSSProperties = {
    font: OBERFLAECHE ? '450 var(--klein)/1.3 var(--schrift)' : '11px/1.2 system-ui, sans-serif',
    color: OBERFLAECHE ? 'var(--emaille)' : '#c9bfae', letterSpacing: 0.3,
    textShadow: OBERFLAECHE ? 'var(--schatten)' : '0 1px 2px #000',
  };

  return (
    <div ref={wurzel} data-kampf="" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 11 }}>
      <div ref={rand} style={{
        position: 'absolute', inset: 0, opacity: 0,
        background: 'radial-gradient(ellipse at center, transparent 55%, #7a1a12aa 100%)',
      }} />
      {LEBENSBALKEN && <Lebensbalken stand={stand} wundAb={wundAb} />}
      {/* Ziel oben mittig */}
      <div ref={zielHuelle} style={{
        position: 'absolute', top: 'calc(env(safe-area-inset-top, 8px) + 54px)', left: '50%',
        transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', gap: 3,
        alignItems: 'center', opacity: 0, transition: 'opacity 200ms ease',
      }}>
        <div style={{ position: 'relative', display: LEBENSBALKEN ? 'none' : undefined }}>
          <div style={balken(220, 6)}><div ref={zielLeben} style={{ ...fuellung, background: '#a0654f' }} /></div>
          {wundAb !== undefined && <div ref={wundstrich} data-wund="" style={{ position: 'absolute', left: `${wundAb * 100}%`, top: -2, width: 2, height: 12, opacity: 0 }} />}
        </div>
        <div style={{ ...balken(220, 3), display: LEBENSBALKEN ? 'none' : undefined }}><div ref={zielHaltung} style={{ ...fuellung, background: HALTUNG }} /></div>
        {/* Linienraute (D174): grau gedeckt, rot kommt (gelb im Paradefenster), weisser Rand eigene Linie */}
        <div ref={raute} style={{ position: 'relative', width: 46, height: 46, marginTop: 4, opacity: 0 }}>
          {([['oben', 16, 0], ['rechts', 32, 16], ['unten', 16, 32], ['links', 0, 16]] as const).map(([n, x, y]) => (
            <div key={n} data-linie={n} style={{
              position: 'absolute', left: x, top: y, width: 12, height: 12, transform: 'rotate(45deg)',
              border: '2px solid #2a3632', background: '#0d1210aa',
            }} />
          ))}
        </div>
      </div>
      {/* Meldung */}
      <div ref={meldung} style={{
        ...text, position: 'absolute', top: '38%', left: '50%', transform: 'translateX(-50%)',
        fontSize: 15, opacity: 0, transition: 'opacity 120ms linear',
      }} />
      {/* eigenes Leben unten links über der Ausdauer */}
      <div style={{
        position: 'absolute', left: '50%', transform: 'translateX(-50%)',
        bottom: 'calc(env(safe-area-inset-bottom, 8px) + 68px)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
      }}>
        {/* D417: Die Marke liegt über dem Lebensbalken, nicht in der Spalte — nichts Bestehendes verrutscht.
            Rauten rechts neben dem Balken (Ladungen), darüber Hinweis und Fortschritt des Griffs. Eine Farbe, nichts blinkt. */}
        <div style={{ position: 'relative' }}>
          {eigenesLeben ? <div style={balken(132, 5)}><div ref={eigen} style={{ ...fuellung, background: '#9c7d62' }} /></div>
            : <div style={{ width: 132, height: 5 }} />}
          <div ref={markeReihe} title="Marke — Ladungen; Rast füllt sie" style={{
            position: 'absolute', left: 'calc(100% + 9px)', top: -2, display: 'none', gap: 5, height: 9, alignItems: 'center',
          }}>
            {Array.from({ length: RAUTEN }, (_, i) => (
              <div key={i} style={{ width: 6, height: 6, transform: 'rotate(45deg)', border: `1px solid ${LADUNG}`, opacity: 0.85 }} />
            ))}
          </div>
          <div style={{
            position: 'absolute', bottom: 'calc(100% + 5px)', left: '50%', transform: 'translateX(-50%)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, whiteSpace: 'nowrap',
          }}>
            <div ref={markeHinweis} style={{ ...text, color: LADUNG, opacity: 0, transition: 'opacity 200ms ease' }} />
            <div ref={markeFortRahmen} style={{ ...balken(132, 3), opacity: 0, transition: 'opacity 200ms ease' }}><div ref={markeFort} style={{ ...fuellung, width: '0%', background: LADUNG }} /></div>
          </div>
        </div>
        {/* D188: Kernfunke — voll heisst: der nächste schwere Schlag (I) entlädt ihn */}
        <div ref={funkeRahmen} title={CONTROLLER ? 'Wasserfunke · Schwerer Schlag entlädt ihn' : 'Wasserfunke — voll: I entlädt ihn'} style={{ ...balken(132, 4), display: 'none' }}><div ref={funke} style={{ ...fuellung, background: '#3f86b8' }} /></div>
        <div className={OBERFLAECHE ? 'of-kampfhinweis' : undefined} style={{ ...text, opacity: OBERFLAECHE ? 1 : 0.7, display: OHNE_HILFE ? 'none' : undefined }}>
          <span ref={hilfe}>{kampfhinweis(CONTROLLER ? eingabeart() : 'tasten', greift)}</span> · <span ref={zaehler} />
        </div>
      </div>
    </div>
  );
}
