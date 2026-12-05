/**
 * BRACHLAND — Pausenbildschirm (D571, Doc `BRACHLAND_Menue-und-Einstellungen_v1.md` §4 Bildschirm 5, §3.1)
 *
 * **Fortsetzen · Einstellungen · Steuerung**, oben klein Ort, Tageszeit und „zuletzt gesichert vor …“,
 * darunter der Hinweis, wie gespeichert wird (automatisch, Doc §7). Das Spielbild bleibt stehen und liegt
 * gedimmt und weich dahinter — die Welt läuft nicht (`spiel/spielphase.ts`, `frameloop: 'never'`).
 *
 * **Aussehen (Flo 05.12.2026, ADR-0018):** kein flaches Overlay, sondern ein Stück aus der Welt — ein
 * abgegriffener Lederdeckel mit Naht, darin ein geknittertes, vergilbtes Blatt, Tinte statt Leuchtschrift.
 * Stoffe sind echte Fotos (ambientCG, CC0: `material/pause-leder-farbe.webp`, `material/pause-papier-farbe.webp`,
 * je 512², zusammen ~20 KB), die Schrift ist EB Garamond (OFL, lokal unter `public/schrift/`). Farben aus
 * der Dämmerung: warmes Braun, Tinte, Rost für Warnungen; die Signalfarbe kommt nicht vor (sie gehört dem
 * Befall). Kein Mikrorauschen: Die Papierkarte ist auf 512² verkleinert, nur grobe Knitter bleiben.
 *
 * Nicht gebaut, weil es das Ziel noch nicht gibt: **Zum Titel** (kein Titelbildschirm, Doc §9.2 1.1) und
 * **Fotomodus** (K, optional). Kein „Beenden“ — im Browser schliesst man den Tab (Doc §4 Bildschirm 1).
 *
 * Bedienung: Esc/Start schliesst (aus einer Unterseite zurück), B tippen zurück, A bestätigt, Pfeile/WASD
 * und Steuerkreuz wählen, Enter/Leertaste/Klick lösen aus. Solange der Bildschirm offen ist, erreicht
 * **kein** Tastendruck das Spiel (Erfassungsphase am `window`, `stopImmediatePropagation`) — sonst läge
 * ein Schlag, in der Pause gedrückt, beim Fortsetzen im Puffer des Kampfs. Loslassen geht durch, damit
 * keine Taste „hängen“ bleibt.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fortsetzbar, gesichertText, PAUSEN_EINSTELLUNGEN, pausenTaste, type PhasenZustand } from '../spiel/spielphase.js';
import { EINSTELLUNGS_DATEN, einstellungen, type Wert } from '../spiel/einstellungen.js';
import { aktionenVon, aktuelleBelegung, BELEGUNG_DATEN, tastenName } from '../spieler/eingabe.js';
import { zuletztGesichert } from '../spiel/spielstand.js';
import type { Einstellung } from '../data/schema.js';

const BASIS = import.meta.env.BASE_URL;

/** Tinte auf vergilbtem Papier; Kontrast Tinte/Papier rund 11 : 1, „matt“ rund 5 : 1 (WCAG AA). */
const FARBE = {
  tinte: '#2a1f15',
  matt: '#5a4733',
  aus: '#8a7760',
  rost: '#8a3b22',
  strich: 'rgba(60, 40, 22, 0.35)',
  wahl: 'rgba(110, 78, 40, 0.14)',
  naht: '#a08562',
};

const SCHRIFT = '"EB Garamond", Garamond, "Times New Roman", serif';

/** Schrift und Zustände einmal je Seite; Fokus als Bleistiftstrich, nie in der Signalfarbe. */
const STIL = `
@font-face { font-family: "EB Garamond"; font-style: normal; font-weight: 400; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-400-normal.woff2") format("woff2"); }
@font-face { font-family: "EB Garamond"; font-style: normal; font-weight: 500; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-500-normal.woff2") format("woff2"); }
@font-face { font-family: "EB Garamond"; font-style: italic; font-weight: 400; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-400-italic.woff2") format("woff2"); }
.pause-eintrag { transition: background-color 120ms; }
.pause-eintrag:hover:not(:disabled), .pause-eintrag:focus-visible {
  background: ${FARBE.wahl} !important; outline: none; text-decoration: underline;
  text-decoration-thickness: 1px; text-underline-offset: 5px; }
.pause-wert:focus-visible { outline: 1.5px solid ${FARBE.tinte}; outline-offset: 2px; }
`;

/** Anzeigenamen der Einstellungsgruppen (Doc §6, sieben Gruppen). */
const GRUPPEN: Record<string, string> = {
  grafik: 'Grafik', anzeige: 'Anzeige', ton: 'Ton', steuerung: 'Steuerung', spiel: 'Spiel',
  zugaenglichkeit: 'Zugänglichkeit', daten: 'Daten',
};

type Seite = 'haupt' | 'einstellungen' | 'steuerung';

export function Pausenbildschirm({ zustand, ort, tageszeit, imKampf, onFortsetzen }: {
  zustand: PhasenZustand;
  /** Region und, wenn man an einem steht, der Ort. */
  ort: string;
  /** Name der Tageszeit (`tageszeitName`). */
  tageszeit: string;
  /** Läuft ein Kampf? Dann wird nicht gesichert (Doc §7.1). */
  imKampf: boolean;
  onFortsetzen: () => void;
}) {
  const [seite, setSeite] = useState<Seite>('haupt');
  const huelle = useRef<HTMLDivElement>(null);
  const kann = fortsetzbar(zustand);

  // Tasten: alles abfangen, was das Spiel sonst sähe.
  const lage = useRef({ seite, kann, onFortsetzen });
  lage.current = { seite, kann, onFortsetzen };
  useEffect(() => {
    const runter = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      const t = pausenTaste(e.code, e.key, aktionenVon(e.code));
      const { seite: s, kann: k, onFortsetzen: fort } = lage.current;
      if (t === 'umschalten' || t === 'zurueck') {
        if (s !== 'haupt') setSeite('haupt');
        else if (k) fort();
        e.preventDefault();
      } else if (t === 'bestaetigen') {
        const a = document.activeElement;
        if (a instanceof HTMLElement && huelle.current?.contains(a)) a.click();
      } else if (t === 'hoch' || t === 'runter') {
        const a = document.activeElement;
        // Ein Regler nimmt die Pfeile selbst (Wert ändern); nur das Steuerkreuz springt weiter.
        if (a instanceof HTMLInputElement && a.type === 'range' && !e.code.startsWith('Pad:')) return;
        const wahl = [...(huelle.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])') ?? [])];
        if (!wahl.length) return;
        const i = wahl.indexOf(a as HTMLElement);
        const n = t === 'hoch' ? (i <= 0 ? wahl.length - 1 : i - 1) : (i + 1) % wahl.length;
        wahl[n].focus();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', runter, true);
    return () => window.removeEventListener('keydown', runter, true);
  }, []);

  // Erster Knopf jeder Seite bekommt den Fokus — Enter oder A setzt sofort fort.
  useEffect(() => {
    huelle.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
  }, [seite]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Pause" style={{
      position: 'fixed', inset: 0, zIndex: 70,
      // Die Welt bleibt dahinter sichtbar: gedimmt, zum Rand dunkler wie Dämmerung, leicht unscharf.
      background: 'radial-gradient(ellipse at 62% 45%, rgba(24, 16, 8, 0.18) 0%, rgba(14, 10, 6, 0.55) 55%, rgba(6, 4, 2, 0.82) 100%)',
      backdropFilter: 'blur(3px) saturate(0.8) brightness(0.85)', WebkitBackdropFilter: 'blur(3px) saturate(0.8) brightness(0.85)',
      display: 'flex', alignItems: 'center',
      padding: 'max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))',
      fontFamily: SCHRIFT, color: FARBE.tinte,
    }}>
      <style>{STIL}</style>
      {/* Lederdeckel mit Naht */}
      <div style={{
        width: 'min(440px, 100%)', maxHeight: '100%', display: 'flex', marginLeft: 'min(8vw, 72px)',
        padding: 11, borderRadius: 9, position: 'relative',
        background: `#3a271c url("${BASIS}material/pause-leder-farbe.webp") 0 0 / 256px 256px`,
        boxShadow: '0 18px 50px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,230,200,0.06), inset 0 0 26px rgba(0,0,0,0.55)',
      }}>
        <div aria-hidden style={{
          position: 'absolute', inset: 5, borderRadius: 6, pointerEvents: 'none',
          border: `1.5px dashed ${FARBE.naht}`, opacity: 0.55,
        }} />
        {/* Das Blatt: geknittert, vergilbt, an den Rändern abgegriffen */}
        <div ref={huelle} style={{
          flex: 1, overflowY: 'auto', padding: '18px 22px 20px', borderRadius: 2,
          background: `#e3d6bd url("${BASIS}material/pause-papier-farbe.webp") 0 0 / 256px 256px`,
          boxShadow: 'inset 0 0 34px rgba(110, 72, 30, 0.38), inset 0 0 4px rgba(80, 50, 20, 0.35), 0 2px 6px rgba(0,0,0,0.45)',
        }}>
          {seite === 'haupt' && <Haupt zustand={zustand} kann={kann} ort={ort} tageszeit={tageszeit} imKampf={imKampf}
            onFortsetzen={onFortsetzen} onSeite={setSeite} />}
          {seite === 'einstellungen' && <Einstellungen onZurueck={() => setSeite('haupt')} />}
          {seite === 'steuerung' && <Steuerung onZurueck={() => setSeite('haupt')} />}
        </div>
      </div>
    </div>
  );
}

function Eintrag({ text, onClick, disabled, leise }: { text: string; onClick: () => void; disabled?: boolean; leise?: string }) {
  return (
    <button onClick={onClick} disabled={disabled} className="pause-eintrag" style={{
      display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', width: '100%',
      minHeight: 44, padding: '6px 8px', borderRadius: 3, textAlign: 'left',
      background: 'transparent', border: 'none', borderBottom: `1px solid ${FARBE.strich}`,
      fontFamily: SCHRIFT, fontSize: 22, fontWeight: 500,
      color: disabled ? FARBE.aus : FARBE.tinte, cursor: disabled ? 'default' : 'pointer',
    }}>
      <span>{text}</span>
      {leise && <span style={{ fontSize: 14, fontWeight: 400, fontStyle: 'italic', color: FARBE.matt }}>{leise}</span>}
    </button>
  );
}

function Haupt({ zustand, kann, ort, tageszeit, imKampf, onFortsetzen, onSeite }: {
  zustand: PhasenZustand; kann: boolean; ort: string; tageszeit: string; imKampf: boolean;
  onFortsetzen: () => void; onSeite: (s: Seite) => void;
}) {
  // Beim Öffnen einmal gelesen: Während der Pause wird nur auf Wunsch gesichert, und das gibt es nicht.
  const [gesichert] = useState(() => gesichertText(zuletztGesichert, Date.now()));
  return (
    <>
      <div style={{ fontSize: 15, fontStyle: 'italic', color: FARBE.matt, lineHeight: 1.35 }}>
        {ort} · {tageszeit}<br />{imKampf ? 'im Kampf — hier wird nicht gesichert' : gesichert}
      </div>
      <div style={{
        fontSize: 30, fontWeight: 500, letterSpacing: 6, textTransform: 'uppercase',
        margin: '10px 0 8px', paddingBottom: 6, borderBottom: `1.5px solid ${FARBE.tinte}`,
      }}>Pause</div>
      {zustand.meldung && (
        <div role="status" style={{ fontSize: 16, color: kann ? FARBE.tinte : FARBE.rost, margin: '6px 0', lineHeight: 1.4 }}>
          {zustand.meldung}
        </div>
      )}
      <Eintrag text="Fortsetzen" onClick={onFortsetzen} disabled={!kann} leise="Esc" />
      <Eintrag text="Einstellungen" onClick={() => onSeite('einstellungen')} />
      <Eintrag text="Steuerung" onClick={() => onSeite('steuerung')} leise="Belegung auf einen Blick" />
      <div style={{ fontSize: 15, color: FARBE.matt, marginTop: 14, lineHeight: 1.4 }}>
        Gespeichert wird von selbst: bei jedem Fund, Sieg und Auftrag, an jeder Rast und wenn der Tab in den
        Hintergrund geht — im Kampf nie. Die Welt steht, solange dieses Blatt offen ist.
      </div>
    </>
  );
}

function Kopf({ titel, onZurueck }: { titel: string; onZurueck: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, paddingBottom: 6, borderBottom: `1.5px solid ${FARBE.tinte}` }}>
      <button onClick={onZurueck} aria-label="Zurück" className="pause-eintrag" style={{
        minHeight: 40, minWidth: 44, borderRadius: 3, background: 'transparent', border: 'none',
        color: FARBE.tinte, fontFamily: SCHRIFT, fontSize: 26, lineHeight: 1,
      }}>‹</button>
      <div style={{ fontSize: 24, fontWeight: 500, letterSpacing: 3, textTransform: 'uppercase' }}>{titel}</div>
    </div>
  );
}

/** Abonnement auf den Einstellungs-Speicher für `useSyncExternalStore`: jede Änderung zählt hoch. */
let fassung = 0;
const abonniereAlles = (fn: () => void) => einstellungen().abonniere('*', () => { fassung++; fn(); });
const leseFassung = () => fassung;

function Einstellungen({ onZurueck }: { onZurueck: () => void }) {
  useSyncExternalStore(abonniereAlles, leseFassung);
  const speicher = einstellungen();
  const eintraege = PAUSEN_EINSTELLUNGEN
    .map(id => EINSTELLUNGS_DATEN.einstellungen.find(e => e.id === id))
    .filter((e): e is Einstellung => !!e);
  const gruppen = [...new Set(eintraege.map(e => e.gruppe))];
  return (
    <>
      <Kopf titel="Einstellungen" onZurueck={onZurueck} />
      <div style={{ fontSize: 14, fontStyle: 'italic', color: FARBE.matt, marginBottom: 4, lineHeight: 1.35 }}>
        Hier steht, was das Spiel heute schon liest. Gilt sofort und bleibt in diesem Browser.
      </div>
      {gruppen.map(g => (
        <div key={g} style={{ marginTop: 10 }}>
          <div style={{ fontSize: 14, letterSpacing: 2, color: FARBE.matt, textTransform: 'uppercase', marginBottom: 2 }}>{GRUPPEN[g] ?? g}</div>
          {eintraege.filter(e => e.gruppe === g).map(e => (
            <Zeile key={e.id} e={e} wert={speicher.wert(e.id)} gesperrt={speicher.quelle(e.id) === 'adresse'}
              onSetze={w => speicher.setze(e.id, w)} />
          ))}
        </div>
      ))}
      <button className="pause-eintrag" onClick={() => { for (const id of PAUSEN_EINSTELLUNGEN) speicher.zuruecksetzen({ id }); }} style={{
        marginTop: 14, minHeight: 36, padding: '4px 10px', borderRadius: 3, fontFamily: SCHRIFT, fontSize: 16,
        fontStyle: 'italic', background: 'transparent', border: `1px solid ${FARBE.strich}`, color: FARBE.matt,
      }}>Alle auf Standard</button>
    </>
  );
}

function Zeile({ e, wert, gesperrt, onSetze }: { e: Einstellung; wert: Wert; gesperrt: boolean; onSetze: (w: Wert) => void }) {
  // Gewählt = mit Tinte umkringelt; nicht gewählt = blass. Keine Farbe trägt die Bedeutung allein.
  const knopf = (aktiv: boolean) => ({
    minHeight: 32, padding: '2px 10px', borderRadius: 14, fontFamily: SCHRIFT, fontSize: 16,
    background: 'transparent', border: `1.5px solid ${aktiv ? FARBE.tinte : 'transparent'}`,
    color: aktiv ? FARBE.tinte : FARBE.matt, fontWeight: aktiv ? 500 : 400,
  });
  return (
    <div style={{ padding: '6px 0', borderTop: `1px solid ${FARBE.strich}` }} title={e.hilfe}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 17 }}>
        <span>{e.name}</span>
        {gesperrt && <span style={{ fontSize: 13, fontStyle: 'italic', color: FARBE.rost }}>durch Adresse gesetzt</span>}
      </div>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 3, flexWrap: 'wrap' }}>
        {e.art === 'schalter' && (['An', 'Aus'] as const).map(t => (
          <button key={t} className="pause-wert" disabled={gesperrt} aria-pressed={(wert === true) === (t === 'An')}
            onClick={() => onSetze(t === 'An')} style={knopf((wert === true) === (t === 'An'))}>{t}</button>
        ))}
        {e.art === 'auswahl' && e.werte?.map(w => (
          <button key={w.id} className="pause-wert" disabled={gesperrt} aria-pressed={wert === w.id}
            onClick={() => onSetze(w.id)} style={knopf(wert === w.id)}>{w.name}</button>
        ))}
        {e.art === 'regler' && (
          <>
            <input type="range" className="pause-wert" disabled={gesperrt} aria-label={e.name}
              min={e.min} max={e.max} step={e.schritt} value={Number(wert)}
              onChange={ev => onSetze(Number(ev.target.value))}
              style={{ flex: 1, minWidth: 120, accentColor: '#5b4630' }} />
            <span style={{ fontSize: 16, minWidth: 54, textAlign: 'right' }}>{Number(wert).toLocaleString('de-DE')} {e.einheit ?? ''}</span>
          </>
        )}
      </div>
    </div>
  );
}

function Steuerung({ onZurueck }: { onZurueck: () => void }) {
  const karte = aktuelleBelegung();
  const zeilen = BELEGUNG_DATEN.aktionen.filter(a => a.verdrahtet);
  const zelle = { padding: '3px 6px 3px 0', verticalAlign: 'top' as const };
  return (
    <>
      <Kopf titel="Steuerung" onZurueck={onZurueck} />
      <div style={{ fontSize: 14, fontStyle: 'italic', color: FARBE.matt, marginBottom: 4, lineHeight: 1.35 }}>
        Belegung auf einen Blick. Ändern kommt mit dem Belegungs-Bildschirm.
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
        <thead>
          <tr style={{ color: FARBE.matt, textAlign: 'left', fontStyle: 'italic' }}>
            <th style={{ ...zelle, fontWeight: 400 }}>Handlung</th>
            <th style={{ ...zelle, fontWeight: 400 }}>Tastatur</th>
            <th style={{ ...zelle, fontWeight: 400 }}>Gamepad</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map(a => (
            <tr key={a.id} style={{ borderTop: `1px solid ${FARBE.strich}` }}>
              <td style={zelle}>{a.name}</td>
              <td style={{ ...zelle, fontWeight: 500 }}>{(karte[a.id] ?? a.tasten).map(tastenName).join(', ') || '–'}</td>
              <td style={{ ...zelle, fontWeight: 500 }}>{a.pad.map(tastenName).join(', ') || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
