/**
 * BRACHLAND — Das Heft als Kodex (D572, Quests v1 §2.3, A-27 (1); Aufbau nach D574)
 *
 * **Aufbau** (D574 erlaubt die Anlehnung an ein Vorbild in Aufbau, Anordnung, Hierarchie, Bedienung und Ton): links
 * die Liste nach Kategorien (Unterreiter Personen · Orte · Gesehenes · Gelesenes), rechts der gewählte Eintrag gross,
 * mit Bildfeld. Neues ist mit einem Punkt markiert — keine Zahl, kein Ziel, kein Fortschritt (A-27). Unterreiter mit
 * **Z / C** (Gamepad LT / RT), Liste mit **↑ / ↓** (W / S, Steuerkreuz); Q / E (LB / RB) gehören den Reitern des
 * ganzen Menüs. Seit D573 ist das Heft ein Reiter von `Menue.tsx`: Die Tasten nimmt das Menü an einer Stelle an
 * (`menueTaste`), das Heft meldet nur, wie die Unterreiter weiterblättern (`unter`).
 *
 * **Aussehen aus eigenen Mitteln** (ADR-0018, D574): Liste und Blechkante aus `menueStil.tsx` (rostiges Blech,
 * ambientCG Metal Plates 013, CC0; Nieten gemalt); die Seite ist Papier mit Knitter (Paper 003, CC0) mit gemalten
 * Wasserrändern und Eselsohr. Namen in Bleistift-Handschrift (Caveat), Wortlaut in EB Garamond (beide OFL, lokal unter
 * `public/schrift/`). **Eine** Akzentfarbe: Messing — nie die Signalfarbe des Befalls.
 *
 * Inhalt kommt fertig aus `spiel/notizbuch.ts` (`notizbuch` → `heftSeiten`), „schon gesehen“ aus `stand.heftGesehen`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Liste } from './menueStil.js';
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
.heft-seite { position: relative; box-sizing: border-box; min-height: 100%; padding: 24px 30px 30px 54px; border-radius: 1px; color: ${TON.text}; font-size: 18px; line-height: 1.5;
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
  box-shadow: inset 0 0 40px rgba(96, 66, 30, .38), 0 8px 26px rgba(0,0,0,.5);
  clip-path: polygon(0 0, calc(100% - 28px) 0, 100% 28px, 100% 100%, 0 100%); }
.heft-ohr { position: absolute; top: 0; right: 0; width: 28px; height: 28px; pointer-events: none;
  background: linear-gradient(225deg, rgba(0,0,0,0) 50%, #b8a57d 50%, #a8936a 72%, #8f7a52 100%);
  filter: drop-shadow(-2px 2px 2px rgba(20,12,4,.55)); }
.heft-bild { float: right; width: 38%; max-width: 260px; aspect-ratio: 4 / 3; margin: 2px 0 12px 22px; position: relative;
  border: 1px solid rgba(60,52,44,.45); box-shadow: 1px 1px 0 rgba(60,52,44,.18);
  background: repeating-linear-gradient(135deg, rgba(70,62,52,.10) 0 1px, rgba(0,0,0,0) 1px 7px); }
.heft-bild span { position: absolute; left: 8px; bottom: 5px; font-family: "Heft Hand", cursive; font-size: 18px; color: ${TON.graphit}; }
.heft-name { font-family: "Heft Hand", "Caveat", cursive; font-weight: 500; font-size: 36px; line-height: 1.05; color: ${TON.tinte}; margin: 0 0 4px; }
.heft-art { font-size: 14px; letter-spacing: .6px; text-transform: uppercase; color: ${TON.blass}; margin-bottom: 14px; }
.heft-wo { font-style: italic; font-size: 16px; color: ${TON.blass}; margin-top: 12px; }
.heft-satz { margin: 2px 0 0; }
@media (max-width: 720px) {
  .heft-seite { padding: 20px 18px 24px 44px; font-size: 17px; }
  .heft-bild { float: none; width: 100%; max-width: none; margin: 0 0 12px; aspect-ratio: 16 / 7; }
}
`;

const ART: Record<Heftkategorie, string> = { personen: 'gesagt', orte: 'gesehen, an einem Ort', gesehenes: 'gesehen', gelesenes: 'gelesen' };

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
  /** D573: Hier meldet das Heft, wie Z/C (LT/RT) die Unterreiter weiterblättern — das Menü nimmt die Tasten an. */
  unter?: React.MutableRefObject<((schritt: 1 | -1) => void) | null>;
}

const NICHTS: readonly string[] = [];

export function HeftBuch({ seiten, gesehen = NICHTS, onGesehen, unter }: HeftBuchProps) {
  const [kat, setKat] = useState<Heftkategorie>(() => HEFT_KATEGORIEN.find(k => seiten[k.id].length)?.id ?? 'personen');
  const [wahl, setWahl] = useState<string | null>(null);
  const [lokal, setLokal] = useState<string[]>([]);
  const schonGesehen = useMemo(() => new Set([...gesehen, ...lokal]), [gesehen, lokal]);
  // Die Neu-Punkte zeigen den Stand beim Aufschlagen; was jetzt gelesen wird, verliert seinen Punkt erst beim nächsten Wechsel.
  const liste = seiten[kat];
  const seite = liste.find(s => s.quelle === wahl) ?? liste[0];

  // Als Zeichenkette, damit ein neues Render den Zeitgeber nicht neu startet.
  const ungesehen = seite ? seite.eintraege.map(notizSchluessel).filter(k => !schonGesehen.has(k)).join('\n') : '';
  const rufe = useRef(onGesehen);
  rufe.current = onGesehen;
  useEffect(() => {
    if (!ungesehen) return;
    const neu = ungesehen.split('\n');
    const t = setTimeout(() => { setLokal(l => [...l, ...neu]); rufe.current?.(neu); }, 600);
    return () => clearTimeout(t);
  }, [ungesehen]);

  const wechsle = (k: Heftkategorie) => { setKat(k); setWahl(null); };
  useEffect(() => {
    if (!unter) return;
    unter.current = schritt => {
      const n = HEFT_KATEGORIEN.length;
      const i = HEFT_KATEGORIEN.findIndex(k => k.id === kat);
      wechsle(HEFT_KATEGORIEN[(i + schritt + n) % n].id);
    };
    return () => { unter.current = null; };
  }, [kat, unter]);

  const stil = useMemo(() => <style>{STIL}</style>, []);
  const kopf = (
    <div className="mn-unter" role="tablist">
      <span className="mn-taste" title="Taste Z, Gamepad LT">Z</span>
      {HEFT_KATEGORIEN.map(k => (
        <button key={k.id} role="tab" aria-selected={k.id === kat} tabIndex={-1} onClick={() => wechsle(k.id)}>
          {k.name}{seiten[k.id].some(s => seiteNeu(s, schonGesehen)) && <span className="mn-neu" style={{ display: 'inline-block', marginLeft: 3, verticalAlign: 'super', width: 5, height: 5 }} />}
        </button>
      ))}
      <span className="mn-taste" title="Taste C, Gamepad RT">C</span>
    </div>
  );
  return (
    <div className="mn-koerper">
      {stil}
      <Liste name={HEFT_KATEGORIEN.find(k => k.id === kat)?.name ?? 'Heft'} kopf={kopf} leer={LEER[kat]}
        eintraege={liste.map(s => ({ id: s.quelle, text: s.quelle, neu: seiteNeu(s, schonGesehen) }))}
        wahl={seite?.quelle ?? null} onWahl={setWahl} />
      <div className="mn-seite" data-zone="seite" tabIndex={-1}>
        <div className="heft-seite">
          {seite ? <Eintrag seite={seite} kategorie={kat} />
            : <p style={{ fontStyle: 'italic', color: TON.blass }}>Leere Seiten. Der Bleistift ist noch lang.</p>}
        </div>
        <div className="heft-ohr" />
      </div>
    </div>
  );
}
