/**
 * BRACHLAND — gemeinsames Aussehen des Menüs (D573, nach D572 und D574)
 *
 * **Herkunft in der Welt** (D578): Die Liste ist Leder — der Umschlag, in dem Heft und Karte stecken —, mit einer
 * Kante aus rostigem Blech der Alt-Tech; gelesen wird auf Papier. Die dunklen, halbdurchsichtigen Seiten für System
 * und Beutel haben **keine** Herkunft in der Welt (Bedienung, kein Gegenstand) — offen als A-61.
 *
 * **Wenig Rahmen, viel Welt** (Zusatz Flo 05.12.2026): Das Menü liegt links neben der Figur, halbtransparent dunkel
 * über der Welt, die hinter ihm weiterlebt (`Menuewelt.tsx`); zum Menü hin wird sie unscharf und dunkel, um die Figur
 * bleibt sie klar. **Papier nur, wo gelesen wird** (Heft, Karte), sonst dunkle Seite mit heller Schrift. Rostiges
 * Blech der Alt-Tech nur als schmale Kante mit Nieten an der Liste, nicht als Kasten um alles.
 *
 * Aussehen aus eigenen Mitteln (ADR-0018, D574): Blech ambientCG Metal Plates 013 und Papier Paper 003 (beide CC0,
 * schon seit D572 im Bestand), EB Garamond und Caveat (OFL, lokal). **Eine** Akzentfarbe Messing `#c29a52` — nie die
 * Signalfarbe des Befalls. Fliesstext mindestens 16 px (bei 1080p), Kontrast hell auf dunkel rund 11 : 1.
 */
import type { ReactNode } from 'react';

const BASIS = import.meta.env.BASE_URL ?? '/';

/** Dämmerung: dunkle Fläche, warmes Hell, Messing als einziger Akzent; Rost für Warnungen. */
export const TON = {
  flaeche: 'rgba(13, 10, 8, 0.74)',
  text: '#e6dcc6',
  matt: '#b9ad97',
  aus: '#8c8170',
  messing: '#c29a52',
  rost: '#d0865e',
  strich: 'rgba(194, 154, 82, 0.20)',
  wahl: 'rgba(194, 154, 82, 0.12)',
};

export const SCHRIFT = '"EB Garamond", Garamond, Georgia, serif';

/** Einmal je Menü: Schriften, Fläche, Liste, Seiten, Übergänge. */
export const MENUE_STIL = `
@font-face { font-family: "EB Garamond"; font-style: normal; font-weight: 400; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-400-normal.woff2") format("woff2"); }
@font-face { font-family: "EB Garamond"; font-style: normal; font-weight: 500; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-500-normal.woff2") format("woff2"); }
@font-face { font-family: "EB Garamond"; font-style: italic; font-weight: 400; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-400-italic.woff2") format("woff2"); }
@font-face { font-family: "Heft Hand"; font-style: normal; font-weight: 500; font-display: swap;
  src: url("${BASIS}schrift/caveat-latin-500-normal.woff2") format("woff2"); }

.mn { position: fixed; inset: 0; z-index: 70; font-family: ${SCHRIFT}; color: ${TON.text};
  animation: mn-auf 260ms ease-out both; }
.mn[data-schliesst="1"] { animation: mn-zu 200ms ease-in both; pointer-events: none; }
@keyframes mn-auf { from { opacity: 0; } to { opacity: 1; } }
@keyframes mn-zu { from { opacity: 1; } to { opacity: 0; } }
/* Welt dahinter: zum Menü hin unscharf und dunkel, um die Figur klar (Tiefenunschärfe als Bildschirmeffekt). */
.mn-unschaerfe { position: absolute; inset: 0; pointer-events: none;
  backdrop-filter: blur(7px) saturate(.8); -webkit-backdrop-filter: blur(7px) saturate(.8);
  -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 38%, rgba(0,0,0,0) 72%);
  mask-image: linear-gradient(90deg, #000 0%, #000 38%, rgba(0,0,0,0) 72%); }
.mn-dunkel { position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(90deg, rgba(8,6,4,.86) 0%, rgba(8,6,4,.62) 42%, rgba(8,6,4,.10) 74%, rgba(8,6,4,.30) 100%),
    radial-gradient(ellipse 70% 80% at 72% 50%, rgba(0,0,0,0) 40%, rgba(0,0,0,.55) 100%); }
.mn-spalte { position: absolute; top: 0; bottom: 0; left: 0; width: min(980px, max(700px, 60vw), 100%); box-sizing: border-box;
  padding: max(18px, env(safe-area-inset-top)) 18px max(14px, env(safe-area-inset-bottom)) max(18px, 3.2vw);
  display: flex; flex-direction: column; gap: 10px; }
.mn-kopf { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; }
.mn-reiter { display: flex; align-items: baseline; gap: 4px; }
.mn-reiter button { background: none; border: none; cursor: pointer; font: inherit; font-size: 20px; letter-spacing: 2.5px;
  text-transform: uppercase; color: ${TON.aus}; padding: 4px 9px 6px; position: relative; min-height: 40px; }
.mn-reiter button:hover { color: ${TON.matt}; }
.mn-reiter button[aria-selected="true"] { color: ${TON.text}; }
.mn-reiter button[aria-selected="true"]::after { content: ''; position: absolute; left: 9px; right: 11px; bottom: 2px; height: 1.5px; background: ${TON.messing}; }
.mn-taste { font-size: 13px; line-height: 19px; min-width: 13px; text-align: center; color: ${TON.matt};
  border: 1px solid rgba(185,173,151,.38); border-radius: 3px; padding: 0 5px; font-style: normal; letter-spacing: 0; }
.mn-lage { margin-left: auto; font-size: 16px; font-style: italic; color: ${TON.matt}; text-align: right; }
.mn-zu { background: none; border: 1px solid rgba(185,173,151,.3); border-radius: 3px; color: ${TON.matt}; cursor: pointer;
  font: inherit; font-size: 16px; min-height: 36px; padding: 2px 10px; }
.mn-zu:hover, .mn-zu:focus-visible { color: ${TON.text}; border-color: ${TON.messing}; outline: none; }
.mn-strich { height: 1px; background: linear-gradient(90deg, ${TON.strich}, rgba(194,154,82,0)); }
.mn-koerper { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(230px, 300px) minmax(0, 1fr); gap: 16px; }
.mn-gleit { animation: mn-gleit 220ms ease-out both; }
.mn-gleit[data-von="-1"] { animation-name: mn-gleit-l; }
@keyframes mn-gleit { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: none; } }
@keyframes mn-gleit-l { from { opacity: 0; transform: translateX(-26px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .mn, .mn-gleit { animation: none !important; } }

/* Liste: dunkles, abgegriffenes Leder (der Umschlag, in dem Heft und Karte stecken; ambientCG Leather 030, CC0, seit
   D571), links eine schmale Kante aus rostigem Blech mit Nieten (Alt-Tech). */
.mn-liste { position: relative; min-height: 0; overflow-y: auto; padding: 10px 0 14px 12px;
  background: rgba(24, 16, 11, .9) url(${BASIS}material/pause-leder-farbe.webp) 0 0 / 256px; background-blend-mode: multiply;
  box-shadow: 0 10px 30px rgba(0,0,0,.35); }
.mn-blech { position: absolute; left: 0; top: 0; bottom: 0; width: 8px;
  background: #3b342d url(${BASIS}material/heft-blech.webp); background-size: 160px; background-blend-mode: multiply;
  box-shadow: inset -1px 0 0 rgba(0,0,0,.6), inset 1px 0 0 rgba(255,230,200,.08); }
.mn-niete { position: absolute; left: 1px; width: 6px; height: 6px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #8a7a66 0, #4d4136 45%, #241d17 75%, rgba(0,0,0,0) 78%); }
.mn-unter { display: flex; align-items: baseline; gap: 2px; padding: 0 8px 8px 6px; border-bottom: 1px solid ${TON.strich}; flex-wrap: wrap; margin-bottom: 6px; }
.mn-unter button { background: none; border: none; cursor: pointer; padding: 4px 5px; font: inherit; font-size: 16px; color: ${TON.aus}; position: relative; }
.mn-unter button[aria-selected="true"] { color: ${TON.text}; }
.mn-unter button[aria-selected="true"]::after { content: ''; position: absolute; left: 5px; right: 5px; bottom: 0; height: 1px; background: ${TON.messing}; }
.mn-eintrag { display: flex; align-items: baseline; gap: 9px; width: 100%; text-align: left; background: none; border: none; cursor: pointer;
  padding: 8px 14px 8px 12px; font: inherit; font-size: 18px; color: ${TON.matt}; border-left: 2px solid transparent; min-height: 40px; }
.mn-eintrag:hover { color: ${TON.text}; }
.mn-eintrag[aria-selected="true"] { background: ${TON.wahl}; border-left-color: ${TON.messing}; color: ${TON.text}; }
.mn-eintrag:focus-visible { outline: 1px solid ${TON.messing}; outline-offset: -1px; }
.mn-eintrag:disabled { color: ${TON.aus}; cursor: default; }
.mn-eintrag .mn-leise { margin-left: auto; font-size: 15px; font-style: italic; color: ${TON.aus}; }
.mn-neu { width: 6px; height: 6px; border-radius: 50%; background: ${TON.messing}; flex: none; align-self: center; box-shadow: 0 0 4px rgba(194,154,82,.45); }
.mn-neu-platz { width: 6px; flex: none; }
.mn-leerzeile { padding: 10px 14px; font-style: italic; font-size: 17px; color: ${TON.matt}; }

/* Seite: dunkel für Bedienung, Papier nur fürs Lesen (Heft, Karte, eigene Klasse dort). */
.mn-seite { position: relative; min-height: 0; overflow-y: auto; box-sizing: border-box; outline: none; }
.mn-dunkelseite { background: ${TON.flaeche}; padding: 18px 24px 22px; box-shadow: 0 10px 30px rgba(0,0,0,.35); font-size: 18px; line-height: 1.45; }
.mn-titel { font-size: 26px; font-weight: 500; letter-spacing: 3px; text-transform: uppercase; margin: 0 0 4px; color: ${TON.text}; }
.mn-vorwort { font-size: 17px; font-style: italic; color: ${TON.matt}; margin: 0 0 12px; line-height: 1.4; }
.mn-gruppe { font-size: 15px; letter-spacing: 2px; text-transform: uppercase; color: ${TON.messing}; margin: 16px 0 2px; }
.mn-zeile { padding: 7px 0; border-top: 1px solid ${TON.strich}; }
.mn-wahl { display: flex; gap: 4px; align-items: center; margin-top: 4px; flex-wrap: wrap; }
.mn-wert { min-height: 34px; padding: 2px 12px; border-radius: 15px; font: inherit; font-size: 17px; cursor: pointer;
  background: transparent; border: 1.5px solid transparent; color: ${TON.aus}; }
.mn-wert[aria-pressed="true"] { border-color: ${TON.messing}; color: ${TON.text}; }
.mn-wert:focus-visible { outline: 1.5px dashed ${TON.text}; outline-offset: 2px; }
.mn-wert:disabled { cursor: default; opacity: .6; }
.mn-knopf { min-height: 40px; padding: 4px 14px; font: inherit; font-size: 18px; cursor: pointer; background: ${TON.wahl};
  border: 1px solid ${TON.strich}; color: ${TON.text}; }
.mn-knopf:hover, .mn-knopf:focus-visible { border-color: ${TON.messing}; outline: none; }
.mn-knopf:disabled { color: ${TON.aus}; cursor: default; }
.mn-fuss { display: flex; gap: 16px; flex-wrap: wrap; font-size: 15px; color: ${TON.aus}; }
.mn-fuss span { display: inline-flex; gap: 6px; align-items: baseline; }
input[type="range"].mn-regler { flex: 1; min-width: 140px; accent-color: ${TON.messing}; }
input[type="range"].mn-regler:focus-visible { outline: 1.5px dashed ${TON.text}; outline-offset: 3px; }

@media (max-width: 720px) {
  .mn-spalte { width: 100%; padding-left: 12px; padding-right: 12px; }
  .mn-koerper { grid-template-columns: 1fr; grid-template-rows: auto 1fr; overflow-y: auto; }
  .mn-liste { max-height: 34vh; }
  .mn-seite { overflow-y: visible; }
  .mn-reiter button { font-size: 16px; letter-spacing: 1.5px; padding: 4px 6px 6px; }
  .mn-lage { display: none; }
  .mn-dunkel { background: rgba(8,6,4,.62); }
  .mn-unschaerfe { -webkit-mask-image: none; mask-image: none; }
}
`;

/** Die Blechkante links an der Liste, mit drei gemalten Nieten. */
export function Blechkante() {
  return (
    <span className="mn-blech" aria-hidden="true">
      {['6px', 'calc(50% - 3px)', 'calc(100% - 12px)'].map(top => <span key={top} className="mn-niete" style={{ top }} />)}
    </span>
  );
}

export interface Listeneintrag { id: string; text: ReactNode; leise?: string; neu?: boolean; aus?: boolean }

/**
 * Die Liste links: ein Knopf je Eintrag. **Fokus wählt** (Pfeile, Steuerkreuz, Tab), **Klick oder A löst aus**
 * (`onAktiv`); Safari fokussiert Knöpfe beim Klick nicht, darum wählt der Klick zusätzlich.
 */
export function Liste({ name, eintraege, wahl, onWahl, onAktiv, leer, kopf }: {
  name: string; eintraege: Listeneintrag[]; wahl: string | null; onWahl: (id: string) => void;
  onAktiv?: (id: string) => void; leer?: string; kopf?: ReactNode;
}) {
  return (
    <nav className="mn-liste" data-zone="liste" aria-label={name}>
      <Blechkante />
      {kopf}
      <div role="listbox" aria-label={name}>
        {eintraege.length === 0 && leer && <div className="mn-leerzeile">{leer}</div>}
        {eintraege.map(e => (
          <button key={e.id} role="option" className="mn-eintrag" aria-selected={e.id === wahl} disabled={e.aus}
            onFocus={() => onWahl(e.id)} onClick={() => { onWahl(e.id); onAktiv?.(e.id); }}>
            {e.neu !== undefined && (e.neu ? <span className="mn-neu" title="neu" /> : <span className="mn-neu-platz" />)}
            <span>{e.text}</span>
            {e.leise && <span className="mn-leise">{e.leise}</span>}
          </button>
        ))}
      </div>
    </nav>
  );
}
