/**
 * BRACHLAND — Das Heft als Kodex (D572, Quests v1 §2.3, A-27 (1); Aufbau nach D574)
 *
 * **Aufbau** (D574 erlaubt die Anlehnung an ein Vorbild in Aufbau, Anordnung, Hierarchie, Bedienung und Ton): links
 * die Liste nach Kategorien (Unterreiter Personen · Orte · Gesehenes · Gelesenes), rechts der gewählte Eintrag gross,
 * mit Bildfeld. Neues ist mit einem Punkt markiert — keine Zahl, kein Ziel, kein Fortschritt (A-27). Unterreiter mit
 * **Z / C**, Liste mit **↑ / ↓** (oder W / S); Q / E bleiben den Reitern des ganzen Menüs (D573). Das Gamepad
 * bedient das Heft noch nicht — das kommt mit der Menü-Runde D573.
 *
 * **Aussehen aus eigenen Mitteln** (ADR-0018, D574): Rahmen aus rostigem Blech mit Nieten (ambientCG Metal Plates 013,
 * CC0; Nieten gemalt), dunkel, viel Leerraum; die Seite ist Papier mit Knitter (Paper 003, CC0) mit gemalten
 * Wasserrändern und Eselsohr. Namen in Bleistift-Handschrift (Caveat), Wortlaut in EB Garamond (beide OFL, lokal unter
 * `public/schrift/`). **Eine** Akzentfarbe: Messing — nie die Signalfarbe des Befalls.
 *
 * Inhalt kommt fertig aus `spiel/notizbuch.ts` (`notizbuch` → `heftSeiten`), „schon gesehen“ aus `stand.heftGesehen`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { HEFT_KATEGORIEN, notizSchluessel, seiteNeu, type Heftkategorie, type Heftseite, type Notiz } from '../spiel/notizbuch.js';

const BASIS = import.meta.env.BASE_URL ?? '/';

/** Dämmerung: dunkles Blech, warmes Papier, Eisengallustinte, Graphit. Akzent Messing. */
const TON = {
  grund: '#12100d',
  blech: '#3b342d',
  listeText: '#b7ab96',
  listeMatt: '#7c725f',
  messing: '#c29a52',
  papier: '#cbbb96',
  tinte: '#272430',
  text: '#2f2a24',
  graphit: '#5b564f',
  blass: '#6a5c48',
  linie: 'rgba(92, 78, 58, 0.15)',
  rand: 'rgba(110, 72, 44, 0.26)',
};

/** Leere Kategorie: ein Satz im Ton des Hefts — knapp, ohne Aufforderung. */
const LEER: Record<Heftkategorie, string> = {
  personen: 'Noch hat keiner etwas gesagt, das sich zu behalten lohnt.',
  orte: 'Kein Dach bisher, unter dem man bleiben könnte.',
  gesehenes: 'Nichts, was man hätte aufschreiben müssen.',
  gelesenes: 'Noch nichts in der Hand gehabt, auf dem etwas stand.',
};

const STIL = `
@font-face { font-family: "EB Garamond"; font-style: normal; font-weight: 400; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-400-normal.woff2") format("woff2"); }
@font-face { font-family: "EB Garamond"; font-style: italic; font-weight: 400; font-display: swap;
  src: url("${BASIS}schrift/eb-garamond-latin-400-italic.woff2") format("woff2"); }
@font-face { font-family: "Heft Hand"; font-style: normal; font-weight: 500; font-display: swap;
  src: url("${BASIS}schrift/caveat-latin-500-normal.woff2") format("woff2"); }
.heft { position: relative; max-width: 1080px; margin: 6px auto 0; padding: 16px; border-radius: 3px;
  background: ${TON.blech} url(${BASIS}material/heft-blech.webp); background-size: 288px; background-blend-mode: multiply;
  box-shadow: 0 12px 32px rgba(0,0,0,.6), inset 0 0 0 1px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,230,200,.10), inset 0 0 26px rgba(0,0,0,.55);
  font-family: "EB Garamond", Garamond, Georgia, serif; }
.heft-niete { position: absolute; width: 9px; height: 9px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #8a7a66 0, #4d4136 45%, #241d17 75%, rgba(0,0,0,0) 78%);
  box-shadow: 0 1px 1px rgba(0,0,0,.6); }
.heft-innen { display: grid; grid-template-columns: minmax(240px, 340px) 1fr; gap: 16px; min-height: 420px; }
.heft-liste { background: ${TON.grund}; border-radius: 2px; padding: 12px 0 14px; box-shadow: inset 0 0 16px rgba(0,0,0,.6); }
.heft-reiter { display: flex; align-items: center; gap: 2px; padding: 0 8px 10px; border-bottom: 1px solid rgba(194,154,82,.18); flex-wrap: wrap; }
.heft-taste { font-size: 11px; color: ${TON.listeMatt}; border: 1px solid rgba(183,171,150,.28); border-radius: 3px; padding: 0 5px; line-height: 17px; }
.heft-reiter button { background: none; border: none; cursor: pointer; padding: 4px 5px; font: inherit; font-size: 14px; color: ${TON.listeMatt}; position: relative; }
.heft-reiter button[aria-selected="true"] { color: ${TON.listeText}; }
.heft-reiter button[aria-selected="true"]::after { content: ''; position: absolute; left: 6px; right: 6px; bottom: 0; height: 1px; background: ${TON.messing}; }
.heft-eintrag { display: flex; align-items: center; gap: 9px; width: 100%; text-align: left; background: none; border: none; cursor: pointer;
  padding: 8px 14px 8px 16px; font: inherit; font-size: 16px; color: ${TON.listeText}; border-left: 2px solid transparent; }
.heft-eintrag[aria-selected="true"] { background: rgba(194,154,82,.08); border-left-color: ${TON.messing}; color: #e4d8c0; }
.heft-eintrag:focus-visible { outline: 1px solid ${TON.messing}; outline-offset: -1px; }
.heft-neu { width: 6px; height: 6px; border-radius: 50%; background: ${TON.messing}; flex: none; box-shadow: 0 0 4px rgba(194,154,82,.45); }
.heft-neu-platz { width: 6px; flex: none; }
.heft-leerzeile { padding: 10px 16px; font-style: italic; font-size: 15px; color: ${TON.listeMatt}; }
.heft-seite { position: relative; box-sizing: border-box; height: 100%; padding: 24px 30px 30px 54px; border-radius: 1px; color: ${TON.text}; font-size: 17px; line-height: 1.5;
  background-color: ${TON.papier};
  background-image:
    radial-gradient(ellipse 130px 100px at 84% 22%, rgba(255,255,255,0) 62%, rgba(118,82,40,.20) 70%, rgba(118,82,40,.07) 76%, rgba(255,255,255,0) 82%),
    radial-gradient(ellipse 130px 100px at 84% 22%, rgba(140,100,52,.07), rgba(140,100,52,0) 66%),
    radial-gradient(ellipse 230px 160px at 4% 98%, rgba(105,72,36,.17), rgba(105,72,36,0) 70%),
    linear-gradient(90deg, rgba(0,0,0,0) 36px, ${TON.rand} 36px, ${TON.rand} 37px, rgba(0,0,0,0) 37px),
    repeating-linear-gradient(180deg, rgba(0,0,0,0) 0 24.5px, ${TON.linie} 24.5px 25.5px),
    url(${BASIS}material/heft-papier.webp);
  background-size: auto, auto, auto, auto, auto, 512px;
  background-blend-mode: normal, normal, normal, normal, normal, multiply;
  box-shadow: inset 0 0 40px rgba(96, 66, 30, .38), 0 2px 6px rgba(0,0,0,.5);
  clip-path: polygon(0 0, calc(100% - 28px) 0, 100% 28px, 100% 100%, 0 100%); }
.heft-ohr { position: absolute; top: 16px; right: 16px; width: 28px; height: 28px; pointer-events: none;
  background: linear-gradient(225deg, rgba(0,0,0,0) 50%, #b8a57d 50%, #a8936a 72%, #8f7a52 100%);
  filter: drop-shadow(-2px 2px 2px rgba(20,12,4,.55)); }
.heft-bild { float: right; width: 38%; max-width: 260px; aspect-ratio: 4 / 3; margin: 2px 0 12px 22px; position: relative;
  border: 1px solid rgba(60,52,44,.45); box-shadow: 1px 1px 0 rgba(60,52,44,.18);
  background: repeating-linear-gradient(135deg, rgba(70,62,52,.10) 0 1px, rgba(0,0,0,0) 1px 7px); }
.heft-bild span { position: absolute; left: 8px; bottom: 5px; font-family: "Heft Hand", cursive; font-size: 17px; color: ${TON.graphit}; }
.heft-name { font-family: "Heft Hand", "Caveat", cursive; font-weight: 500; font-size: 34px; line-height: 1.05; color: ${TON.tinte}; margin: 0 0 4px; }
.heft-art { font-size: 13px; letter-spacing: .6px; text-transform: uppercase; color: ${TON.blass}; margin-bottom: 14px; }
.heft-wo { font-style: italic; font-size: 15px; color: ${TON.blass}; margin-top: 12px; }
.heft-satz { margin: 2px 0 0; }
@media (max-width: 640px) {
  .heft { padding: 12px; }
  .heft-innen { grid-template-columns: 1fr; }
  .heft-seite { padding: 20px 18px 24px 44px; font-size: 16px; }
  .heft-bild { float: none; width: 100%; max-width: none; margin: 0 0 12px; aspect-ratio: 16 / 7; }
}
`;

const ART: Record<Heftkategorie, string> = { personen: 'gesagt', orte: 'gesehen, an einem Ort', gesehenes: 'gesehen', gelesenes: 'gelesen' };

/** Nieten am Rahmen — gemalt, gleichmässig gesetzt wie an einem Blechkasten der Alt-Tech. */
function Nieten() {
  const p: [string, string][] = [];
  for (const x of ['5px', 'calc(50% - 4px)', 'calc(100% - 14px)']) { p.push([x, '4px']); p.push([x, 'calc(100% - 13px)']); }
  for (const y of ['calc(33% - 4px)', 'calc(66% - 4px)']) { p.push(['4px', y]); p.push(['calc(100% - 13px)', y]); }
  return <>{p.map(([left, top], i) => <span key={i} className="heft-niete" style={{ left, top }} />)}</>;
}

/** Der gewählte Eintrag: Bildfeld, Name in Bleistift, darunter jede Notiz mit Ort in Worten oder Auftragstitel. */
function Eintrag({ seite, kategorie }: { seite: Heftseite; kategorie: Heftkategorie }) {
  const zeile = (n: Notiz) => n.auftrag ? `${n.auftrag}${n.erledigt ? ' — erledigt' : ''}` : n.wo;
  return (
    <article>
      {/* Bildfeld: Platz für die Skizze des Brachgängers. Skizzen gibt es noch nicht (A-59) — der Rahmen bleibt
          schraffiert und trägt den Ort in Worten, nie eine Marke. */}
      <div className="heft-bild" aria-hidden="true"><span>{seite.eintraege.find(n => n.wo)?.wo ?? 'ohne Skizze'}</span></div>
      <h2 className="heft-name">{seite.quelle}</h2>
      <div className="heft-art">{ART[kategorie]}</div>
      {seite.eintraege.map((n, i) => (
        <div key={i}>
          {zeile(n) && <div className="heft-wo">{zeile(n)}</div>}
          {/* Anführungszeichen nur beim Auftrag — er steht in den Worten des Gebers; Orts- und Stationssätze
              erzählen in der dritten Person. */}
          <p className="heft-satz">{n.auftrag ? `„${n.text}“` : n.text}</p>
        </div>
      ))}
    </article>
  );
}

export interface HeftBuchProps {
  seiten: Record<Heftkategorie, Heftseite[]>;
  /** Schlüssel schon gesehener Notizen (`stand.heftGesehen`). */
  gesehen?: readonly string[];
  /** Neue Schlüssel, sobald ein Eintrag aufgeschlagen ist. Ohne Rückruf merkt sich das Heft es nur bis zum Schliessen. */
  onGesehen?: (schluessel: string[]) => void;
}

const NICHTS: readonly string[] = [];

export function HeftBuch({ seiten, gesehen = NICHTS, onGesehen }: HeftBuchProps) {
  const [kat, setKat] = useState<Heftkategorie>(() => HEFT_KATEGORIEN.find(k => seiten[k.id].length)?.id ?? 'personen');
  const [wahl, setWahl] = useState(0);
  const [lokal, setLokal] = useState<string[]>([]);
  const schonGesehen = useMemo(() => new Set([...gesehen, ...lokal]), [gesehen, lokal]);
  // Die Neu-Punkte zeigen den Stand beim Aufschlagen; was jetzt gelesen wird, verliert seinen Punkt erst beim nächsten Wechsel.
  const liste = seiten[kat];
  const seite = liste[Math.min(wahl, liste.length - 1)];

  // Als Zeichenkette, damit ein neues Render (das Spiel läuft unter dem Menü weiter) den Zeitgeber nicht neu startet.
  const ungesehen = seite ? seite.eintraege.map(notizSchluessel).filter(k => !schonGesehen.has(k)).join('\n') : '';
  const rufe = useRef(onGesehen);
  rufe.current = onGesehen;
  useEffect(() => {
    if (!ungesehen) return;
    const neu = ungesehen.split('\n');
    const t = setTimeout(() => { setLokal(l => [...l, ...neu]); rufe.current?.(neu); }, 600);
    return () => clearTimeout(t);
  }, [ungesehen]);

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      const i = HEFT_KATEGORIEN.findIndex(k => k.id === kat);
      const n = HEFT_KATEGORIEN.length;
      if (e.code === 'KeyZ' || e.code === 'KeyC') {
        setKat(HEFT_KATEGORIEN[(i + (e.code === 'KeyC' ? 1 : n - 1)) % n].id); setWahl(0); e.preventDefault();
      } else if ((e.code === 'ArrowDown' || e.code === 'KeyS') && liste.length) { setWahl(w => Math.min(w + 1, liste.length - 1)); e.preventDefault(); }
      else if ((e.code === 'ArrowUp' || e.code === 'KeyW') && liste.length) { setWahl(w => Math.max(w - 1, 0)); e.preventDefault(); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [kat, liste.length]);

  const stil = useMemo(() => <style>{STIL}</style>, []);
  return (
    <div className="heft">
      {stil}
      <Nieten />
      <div className="heft-innen">
        <nav className="heft-liste" aria-label="Heft">
          <div className="heft-reiter" role="tablist">
            <span className="heft-taste" title="Taste Z">Z</span>
            {HEFT_KATEGORIEN.map(k => (
              <button key={k.id} role="tab" aria-selected={k.id === kat} onClick={() => { setKat(k.id); setWahl(0); }}>
                {k.name}{seiten[k.id].some(s => seiteNeu(s, schonGesehen)) && <span className="heft-neu" style={{ display: 'inline-block', marginLeft: 3, verticalAlign: 'super', width: 5, height: 5 }} />}
              </button>
            ))}
            <span className="heft-taste" title="Taste C">C</span>
          </div>
          <div role="listbox" aria-label={HEFT_KATEGORIEN.find(k => k.id === kat)?.name} style={{ paddingTop: 6 }}>
            {liste.length === 0 && <div className="heft-leerzeile">{LEER[kat]}</div>}
            {liste.map((s, i) => (
              <button key={s.quelle} role="option" className="heft-eintrag" aria-selected={s === seite} onClick={() => setWahl(i)}>
                {seiteNeu(s, schonGesehen) ? <span className="heft-neu" title="neu" /> : <span className="heft-neu-platz" />}
                {s.quelle}
              </button>
            ))}
          </div>
        </nav>
        <div style={{ position: 'relative' }}>
          <div className="heft-seite">
            {seite ? <Eintrag seite={seite} kategorie={kat} />
              : <p style={{ fontStyle: 'italic', color: TON.blass }}>Leere Seiten. Der Bleistift ist noch lang.</p>}
          </div>
          <div className="heft-ohr" style={{ top: 0, right: 0 }} />
        </div>
      </div>
    </div>
  );
}
