/**
 * BRACHLAND — Reiter **System** des Menüs (D573; vorher der Pausenbildschirm aus D571, Doc
 * `BRACHLAND_Menue-und-Einstellungen_v1.md` §4 Bildschirm 5, §3.1)
 *
 * Seit D573 gibt es **ein** Menü (`Menue.tsx`: Heft · Karte · Beutel · System). Esc/Start öffnet es auf diesem
 * Reiter; die echte Pause aus D571 bleibt unverändert (`spiel/spielphase.ts`). Links die Liste, rechts die Seite:
 *
 * - **Fortsetzen** — Ort, Tageszeit, „zuletzt gesichert vor …“, wie gespeichert wird (automatisch, Doc §7).
 *   Gesperrt, solange der Grafikkontext fehlt (`fortsetzbar`), die Meldung steht dann oben.
 * - **Laden** — nur, wenn ein Platz belegt ist (`plaetze()`): wählt den Platz und lädt die Seite neu
 *   (`waehlePlatz`, Doc §7). Ein Speichern von Hand gibt es nicht.
 * - **Einstellungen** — genau die, die der Code liest (`PAUSEN_EINSTELLUNGEN`), dazu der Richtungskampf (bis D573
 *   der Knopf „Richtung an/aus“ in der Kopfleiste; er liegt im Spielstand, Name und Hilfe kommen aus den Daten).
 * - **Anzeigen** — jede Anzeige im Spiel einzeln (`ANZEIGE_EINSTELLUNGEN`, `spiel/anzeigen.ts`).
 * - **Steuerung** — Belegung auf einen Blick.
 * - **Figur** — der Charakter-Editor (bis D573 der Knopf „Figur“ in der Kopfleiste).
 * - **Herkunft** — Lizenznachweise der Modelle (bis D573 unten im Heft).
 *
 * - **Zum Titel** / **Beenden** (D592, A-62 (6)) — mit Ja/Nein; sichern (nie im Kampf), dann Titel (`Titel.tsx`, lädt neu)
 *   bzw. Schlussbild. Nicht gebaut: **Fotomodus**. Tasten nimmt `Menue.tsx` an (`menueTaste`).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { gesichertText, PAUSEN_EINSTELLUNGEN, type PhasenZustand } from '../spiel/spielphase.js';
import { ANZEIGE_EINSTELLUNGEN } from '../spiel/anzeigen.js';
import { EINSTELLUNGS_DATEN, einstellungen, type Wert } from '../spiel/einstellungen.js';
import { aktuelleBelegung, BELEGUNG_DATEN, tastenName } from '../spieler/eingabe.js';
import { plaetze, waehlePlatz, aktiverPlatz, zuletztGesichert } from '../spiel/spielstand.js';
import type { PlatzKopf } from '../spiel/speicherformat.js';
import { REGIONEN } from '../data/inhalte.js';
import type { Einstellung } from '../data/schema.js';
// Im Bündel, nicht per fetch: Die Nennung muss auch im Flugmodus da sein (D82).
import HERKUNFT from '../../public/herkunft.json';
import { Liste, TON } from './menueStil.js';

/** Anzeigenamen der Einstellungsgruppen (Doc §6, sieben Gruppen). */
const GRUPPEN: Record<string, string> = {
  grafik: 'Grafik', anzeige: 'Anzeige', ton: 'Ton', steuerung: 'Steuerung', spiel: 'Spiel',
  zugaenglichkeit: 'Zugänglichkeit', daten: 'Daten',
};

type Seite = 'fortsetzen' | 'laden' | 'einstellungen' | 'anzeigen' | 'steuerung' | 'figur' | 'herkunft' | 'titel' | 'beenden';

export interface SystemProps {
  zustand: PhasenZustand;
  /** Kann „Fortsetzen“ wirken? Nicht ohne Grafikkontext. */
  kann: boolean;
  /** Region und, wenn man an einem steht, der Ort. */
  ort: string;
  /** Name der Tageszeit (`tageszeitName`). */
  tageszeit: string;
  /** Läuft ein Kampf? Dann wird nicht gesichert (Doc §7.1). */
  imKampf: boolean;
  onFortsetzen: () => void;
  richtung?: boolean;
  onRichtung?: (an: boolean) => void;
  onFigur?: () => void;
  /** D592: sichern und zum Titel (lädt neu). */
  onZumTitel?: () => void;
  /** D592: sichern und Schlussbild. */
  onBeenden?: () => void;
}

export function SystemReiter(p: SystemProps) {
  const [seite, setSeite] = useState<Seite>('fortsetzen');
  const [belegt, setBelegt] = useState<PlatzKopf[]>([]);
  useEffect(() => { let an = true; void plaetze().then(l => { if (an) setBelegt(l.filter(k => k.belegt)); }); return () => { an = false; }; }, []);

  const eintraege = [
    { id: 'fortsetzen', text: 'Fortsetzen', leise: 'Esc', aus: !p.kann },
    ...(belegt.length ? [{ id: 'laden', text: 'Laden' }] : []),
    { id: 'einstellungen', text: 'Einstellungen' },
    { id: 'anzeigen', text: 'Anzeigen' },
    { id: 'steuerung', text: 'Steuerung' },
    ...(p.onFigur ? [{ id: 'figur', text: 'Figur' }] : []),
    { id: 'herkunft', text: 'Herkunft' },
    ...(p.onZumTitel ? [{ id: 'titel', text: 'Zum Titel' }] : []),
    ...(p.onBeenden ? [{ id: 'beenden', text: 'Beenden' }] : []),
  ];
  // „Fortsetzen“ löst aus; die anderen öffnen nur ihre Seite (die steht schon, sobald der Eintrag gewählt ist).
  const aktiv = (id: string) => { if (id === 'fortsetzen' && p.kann) p.onFortsetzen(); };
  return (
    <div className="mn-koerper">
      <Liste name="System" eintraege={eintraege} wahl={seite} onWahl={id => setSeite(id as Seite)} onAktiv={aktiv} />
      <div className="mn-seite mn-dunkelseite" data-zone="seite" tabIndex={-1}>
        {seite === 'fortsetzen' && <Fortsetzen {...p} />}
        {seite === 'laden' && <Laden belegt={belegt} />}
        {seite === 'einstellungen' && <Einstellungen ids={PAUSEN_EINSTELLUNGEN} titel="Einstellungen"
          vorwort="Hier steht, was das Spiel heute liest. Gilt sofort und bleibt in diesem Browser."
          richtung={p.richtung} onRichtung={p.onRichtung} />}
        {seite === 'anzeigen' && <Einstellungen ids={ANZEIGE_EINSTELLUNGEN} titel="Anzeigen" gruppenlos
          vorwort="Was beim Gehen im Bild steht, jedes für sich. Was aus ist, fehlt nur dir — gespielt wird gleich." />}
        {seite === 'steuerung' && <Steuerung />}
        {seite === 'figur' && <Figur onFigur={p.onFigur} />}
        {seite === 'herkunft' && <Herkunft />}
        {seite === 'titel' && p.onZumTitel && <Gehen titel="Zum Titel" imKampf={p.imKampf} ja="Ja, zum Titel" onJa={p.onZumTitel}
          vorwort="Zurück an den Anfang. Der Stand bleibt, von dort geht es weiter." />}
        {seite === 'beenden' && p.onBeenden && <Gehen titel="Beenden" imKampf={p.imKampf} ja="Ja, beenden" onJa={p.onBeenden}
          vorwort="Für heute Schluss. Gesichert wird vorher." />}
      </div>
    </div>
  );
}

function Fortsetzen({ zustand, kann, ort, tageszeit, imKampf, onFortsetzen }: SystemProps) {
  // Beim Öffnen einmal gelesen: Während der Pause wird nicht gesichert.
  const [gesichert] = useState(() => gesichertText(zuletztGesichert, Date.now()));
  return (
    <>
      <h2 className="mn-titel">Pause</h2>
      <p className="mn-vorwort">{ort} · {tageszeit}<br />{imKampf ? 'Im Kampf — hier wird nicht gesichert.' : `${gesichert[0].toUpperCase()}${gesichert.slice(1)}.`}</p>
      {zustand.meldung && <p role="status" style={{ color: kann ? TON.text : TON.rost, margin: '0 0 12px' }}>{zustand.meldung}</p>}
      <button className="mn-knopf" onClick={onFortsetzen} disabled={!kann}>Weiter</button>
      <p style={{ color: TON.matt, marginTop: 18 }}>
        Gesichert wird von selbst: bei jedem Fund, jedem Sieg, jedem Auftrag, an jeder Rast und wenn der Tab in den
        Hintergrund geht. Im Kampf nie.
      </p>
      <p style={{ color: TON.matt }}>Solange das Menü offen ist, steht die Welt. Nur du siehst dich um.</p>
    </>
  );
}

/** D592: Zum Titel / Beenden — einmal nachfragen; im Kampf steht dabei, dass nichts gesichert wird. */
function Gehen({ titel, vorwort, ja, imKampf, onJa }: { titel: string; vorwort: string; ja: string; imKampf: boolean; onJa: () => void }) {
  const [frage, setFrage] = useState(false);
  return (
    <>
      <h2 className="mn-titel">{titel}</h2>
      <p className="mn-vorwort">{imKampf ? 'Mitten im Kampf wird nicht gesichert — was seit dem letzten Stand war, ist dann nicht gewesen.' : vorwort}</p>
      <div className="mn-wahl">
        {frage
          ? <>
              <button className="mn-wert" aria-pressed="true" onClick={onJa}>{ja}</button>
              <button className="mn-wert" onClick={() => setFrage(false)}>Nein</button>
            </>
          : <button className="mn-wert" onClick={() => setFrage(true)}>{titel}</button>}
      </div>
    </>
  );
}

function Laden({ belegt }: { belegt: PlatzKopf[] }) {
  const [frage, setFrage] = useState<number | null>(null);
  const jetzt = aktiverPlatz();
  return (
    <>
      <h2 className="mn-titel">Laden</h2>
      <p className="mn-vorwort">Zurück auf einen geschriebenen Stand. Was seither war, ist dann nicht gewesen.</p>
      {belegt.map(k => (
        <div key={k.platz} className="mn-zeile">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span>Platz {k.platz}{k.platz === jetzt ? ' — dieser' : ''}</span>
            <span style={{ fontStyle: 'italic', color: TON.matt, fontSize: 16 }}>
              {[k.region ? REGIONEN.get(k.region)?.name ?? k.region : null,
                k.geschrieben ? new Date(k.geschrieben).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : null]
                .filter(Boolean).join(' · ')}
            </span>
          </div>
          <div className="mn-wahl">
            {frage === k.platz
              ? <>
                  <button className="mn-wert" aria-pressed="true" onClick={() => { waehlePlatz(k.platz); location.reload(); }}>Ja, laden</button>
                  <button className="mn-wert" onClick={() => setFrage(null)}>Nein</button>
                </>
              : <button className="mn-wert" onClick={() => setFrage(k.platz)}>Laden</button>}
          </div>
        </div>
      ))}
    </>
  );
}

/** Abonnement auf den Einstellungs-Speicher für `useSyncExternalStore`: jede Änderung zählt hoch. */
let fassung = 0;
const abonniereAlles = (fn: () => void) => einstellungen().abonniere('*', () => { fassung++; fn(); });
const leseFassung = () => fassung;

function Einstellungen({ ids, titel, vorwort, gruppenlos, richtung, onRichtung }: {
  ids: readonly string[]; titel: string; vorwort: string; gruppenlos?: boolean;
  richtung?: boolean; onRichtung?: (an: boolean) => void;
}) {
  useSyncExternalStore(abonniereAlles, leseFassung);
  const speicher = einstellungen();
  const eintraege = ids
    .map(id => EINSTELLUNGS_DATEN.einstellungen.find(e => e.id === id))
    .filter((e): e is Einstellung => !!e);
  const gruppen = gruppenlos ? [''] : [...new Set(eintraege.map(e => e.gruppe))];
  // Richtungskampf: liegt im Spielstand (Doc §1.3, Umzug wäre eine Migration), Name und Hilfe aus den Daten.
  const rk = onRichtung ? EINSTELLUNGS_DATEN.einstellungen.find(e => e.id === 'richtungskampf') : undefined;
  return (
    <>
      <h2 className="mn-titel">{titel}</h2>
      <p className="mn-vorwort">{vorwort}</p>
      {gruppen.map(g => (
        <div key={g}>
          {g && <div className="mn-gruppe">{GRUPPEN[g] ?? g}</div>}
          {eintraege.filter(e => gruppenlos || e.gruppe === g).map(e => (
            <Zeile key={e.id} e={e} wert={speicher.wert(e.id)} gesperrt={speicher.quelle(e.id) === 'adresse'}
              onSetze={w => speicher.setze(e.id, w)} />
          ))}
        </div>
      ))}
      {rk && onRichtung && (
        <div>
          <div className="mn-gruppe">Kampf</div>
          <Zeile e={rk} wert={richtung !== false} gesperrt={false} onSetze={w => onRichtung(w === true)} />
        </div>
      )}
      <button className="mn-knopf" style={{ marginTop: 16, fontSize: 16, fontStyle: 'italic' }}
        onClick={() => { for (const id of ids) speicher.zuruecksetzen({ id }); }}>
        {gruppenlos ? 'Alle wieder an' : 'Alle auf Standard'}
      </button>
    </>
  );
}

function Zeile({ e, wert, gesperrt, onSetze }: { e: Einstellung; wert: Wert; gesperrt: boolean; onSetze: (w: Wert) => void }) {
  // Gewählt = mit Messing umrandet und hell; nicht gewählt = matt. Keine Farbe trägt die Bedeutung allein.
  return (
    <div className="mn-zeile" title={e.hilfe}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <span>{e.name}</span>
        {gesperrt && <span style={{ fontSize: 15, fontStyle: 'italic', color: TON.rost }}>durch Adresse gesetzt</span>}
      </div>
      <div style={{ fontSize: 16, color: TON.aus, lineHeight: 1.35 }}>{e.hilfe}</div>
      <div className="mn-wahl">
        {e.art === 'schalter' && (['An', 'Aus'] as const).map(t => (
          <button key={t} className="mn-wert" disabled={gesperrt} aria-pressed={(wert === true) === (t === 'An')}
            onClick={() => onSetze(t === 'An')}>{t}</button>
        ))}
        {e.art === 'auswahl' && e.werte?.map(w => (
          <button key={w.id} className="mn-wert" disabled={gesperrt} aria-pressed={wert === w.id}
            onClick={() => onSetze(w.id)}>{w.name}</button>
        ))}
        {e.art === 'regler' && (
          <>
            <input type="range" className="mn-regler" disabled={gesperrt} aria-label={e.name}
              min={e.min} max={e.max} step={e.schritt} value={Number(wert)}
              onChange={ev => onSetze(Number(ev.target.value))} />
            <span style={{ minWidth: 60, textAlign: 'right' }}>{Number(wert).toLocaleString('de-DE')} {e.einheit ?? ''}</span>
          </>
        )}
      </div>
    </div>
  );
}

function Steuerung() {
  const karte = aktuelleBelegung();
  const zeilen = BELEGUNG_DATEN.aktionen.filter(a => a.verdrahtet);
  const zelle = { padding: '4px 8px 4px 0', verticalAlign: 'top' as const };
  return (
    <>
      <h2 className="mn-titel">Steuerung</h2>
      <p className="mn-vorwort">Belegung auf einen Blick. Ändern kommt mit dem Belegungs-Bildschirm.</p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 17 }}>
        <thead>
          <tr style={{ color: TON.matt, textAlign: 'left', fontStyle: 'italic' }}>
            <th style={{ ...zelle, fontWeight: 400 }}>Handlung</th>
            <th style={{ ...zelle, fontWeight: 400 }}>Tastatur</th>
            <th style={{ ...zelle, fontWeight: 400 }}>Gamepad</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map(a => (
            <tr key={a.id} style={{ borderTop: `1px solid ${TON.strich}` }}>
              <td style={zelle}>{a.name}</td>
              <td style={{ ...zelle, fontWeight: 500 }}>{(karte[a.id] ?? a.tasten).map(tastenName).join(', ') || '–'}</td>
              <td style={{ ...zelle, fontWeight: 500 }}>{a.pad.map(tastenName).join(', ') || '–'}</td>
            </tr>
          ))}
          <tr style={{ borderTop: `1px solid ${TON.strich}` }}>
            <td style={zelle}>Im Menü: Reiter · Unterreiter</td>
            <td style={{ ...zelle, fontWeight: 500 }}>Q / E · Z / C</td>
            <td style={{ ...zelle, fontWeight: 500 }}>LB / RB · LT / RT</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

function Figur({ onFigur }: { onFigur?: () => void }) {
  return (
    <>
      <h2 className="mn-titel">Figur</h2>
      <p className="mn-vorwort">Wer da geht. Ändern kostet nichts und ändert nichts an dem, was war.</p>
      <button className="mn-knopf" onClick={onFigur} disabled={!onFigur}>Figur ändern</button>
    </>
  );
}

/** Lizenznachweise, offline im Bündel. */
function Herkunft() {
  const liste: { rolle: string; autor: string; lizenz: string; quelle: string }[] = HERKUNFT;
  return (
    <>
      <h2 className="mn-titel">Herkunft</h2>
      <p className="mn-vorwort">Wem die Modelle gehören, die hier stehen.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 16, color: TON.matt }}>
        {liste.map(e => (
          <div key={e.rolle}>
            <span style={{ color: TON.text }}>{e.rolle}</span> — {e.autor}, {e.lizenz}
            <span style={{ color: TON.aus }}> · {e.quelle.split(',')[0]}</span>
          </div>
        ))}
        <div style={{ color: TON.aus, marginTop: 6 }}>
          Alle Modelle bearbeitet: Farbe an den Vertex, Leuchtdichte in die Palette, gedreht und genormt.
          Häuser, Pflanzen, Felsen und die Figur sind prozedural (BRACHLAND).
          CC BY 3.0: creativecommons.org/licenses/by/3.0
        </div>
      </div>
    </>
  );
}
