/**
 * BRACHLAND — „Zum Titel“ und „Beenden“ (D592, A-62 (6)); Doc `BRACHLAND_Menue-und-Einstellungen_v1.md` §4
 * Bildschirm 1 (Titel) und 5 (Pause → Zum Titel).
 *
 * Soulframe (D592): ein Online-Spiel ohne eigenen Einzelspielermodus — die Oberfläche hat Abmelden/Beenden und eine
 * Titelkarte beim Anmelden (Patchnotes Preludes 12: „logging out“, „title card“); Menüeinträge im Wortlaut sind
 * nicht öffentlich belegt. Gebaut nach Aufbau, nicht nach Wortlaut (D574):
 *
 * - **Titel** (`Titel`): Die Welt lädt dahinter weiter (Doc §4 Bildschirm 1: „die Welt lädt dahinter bereits“), steht
 *   aber (Phase `menue`). Ein Eintrag: **Fortsetzen** (vorgewählt, mit Ort und Tageszeit). Neues Spiel, Spielstände,
 *   Einstellungen und Mitwirkende fehlen noch (Doc §4) — Laden und Herkunft liegen im Reiter System. Erreicht über
 *   System → Zum Titel (sichert, lädt neu mit Merker in `sessionStorage`) oder `?titel=1`.
 * - **Beenden** (`Schluss`): Ein Browser-Tab lässt sich vom Spiel aus meist nicht schliessen (nur Fenster, die ein
 *   Skript selbst geöffnet hat). Also: sichern (im Kampf nicht, Doc §7.1), Schlussbild und ein Versuch
 *   `window.close()`; „Doch weiter“ führt zurück ins Menü.
 */
import { useEffect, useRef } from 'react';
import { SCHRIFT, TON } from './menueStil.js';

const FLAECHE: React.CSSProperties = {
  position: 'fixed', inset: 0, fontFamily: SCHRIFT, color: TON.text,
  display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', padding: 'clamp(24px, 7vw, 96px)',
};
const KNOPF: React.CSSProperties = {
  background: 'none', border: 'none', borderLeft: `2px solid ${TON.messing}`, color: TON.text, font: 'inherit',
  fontSize: 24, textAlign: 'left', padding: '6px 14px', cursor: 'pointer', alignSelf: 'flex-start',
};

export function Titel({ ort, stand, laedt, onFortsetzen }: { ort: string; stand: string; laedt: boolean; onFortsetzen: () => void }) {
  const knopf = useRef<HTMLButtonElement>(null);
  const weiter = useRef(onFortsetzen); weiter.current = onFortsetzen;
  useEffect(() => { knopf.current?.focus(); }, [laedt]);
  // Enter, Leertaste, Esc und Gamepad A/Start setzen fort — vor dem Spiel abgefangen.
  useEffect(() => {
    const runter = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (!laedt && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape' || e.code === 'Pad:A' || e.code === 'Pad:Start')) {
        e.preventDefault(); weiter.current();
      }
    };
    window.addEventListener('keydown', runter, true);
    return () => window.removeEventListener('keydown', runter, true);
  }, [laedt]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Titel" style={{ ...FLAECHE, zIndex: 80,
      background: 'linear-gradient(90deg, rgba(8,6,5,0.86) 0%, rgba(8,6,5,0.55) 45%, rgba(8,6,5,0.15) 100%)' }}>
      <h1 style={{ margin: '0 0 28px', fontWeight: 500, fontSize: 'clamp(40px, 6vw, 72px)', letterSpacing: 6, textTransform: 'uppercase' }}>Brachland</h1>
      <button ref={knopf} style={{ ...KNOPF, opacity: laedt ? 0.5 : 1 }} disabled={laedt} onClick={() => weiter.current()}>Fortsetzen</button>
      <p style={{ margin: '8px 0 0 16px', color: TON.matt, fontStyle: 'italic', fontSize: 17 }}>
        {laedt ? 'Das Tal lädt …' : `${ort} · ${stand}`}
      </p>
      <p style={{ margin: '40px 0 0', color: TON.aus, fontSize: 15, maxWidth: 520 }}>
        Die Stände liegen in diesem Browser.
      </p>
    </div>
  );
}

export function Schluss({ gesichert, onWeiter }: { gesichert: boolean; onWeiter: () => void }) {
  useEffect(() => {
    // Gelingt nur bei Fenstern, die ein Skript geöffnet hat — sonst bleibt das Schlussbild stehen.
    try { window.close(); } catch { /* nichts */ }
    const runter = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); onWeiter(); } };
    window.addEventListener('keydown', runter, true);
    return () => window.removeEventListener('keydown', runter, true);
  }, [onWeiter]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Beendet" style={{ ...FLAECHE, zIndex: 90, justifyContent: 'center', alignItems: 'center',
      background: 'rgba(6,5,4,0.96)', textAlign: 'center' }}>
      <p style={{ fontSize: 26, margin: '0 0 8px' }}>{gesichert ? 'Gesichert. Das Fenster kann zu.' : 'Mitten im Kampf ist nichts gesichert.'}</p>
      <p style={{ color: TON.matt, fontStyle: 'italic', margin: '0 0 28px' }}>
        {gesichert ? 'Beim nächsten Mal geht es hier weiter.' : 'Wer jetzt geht, kommt beim letzten Stand wieder heraus.'}
      </p>
      <button style={{ ...KNOPF, alignSelf: 'center', fontSize: 19 }} onClick={onWeiter}>Doch weiter</button>
    </div>
  );
}
