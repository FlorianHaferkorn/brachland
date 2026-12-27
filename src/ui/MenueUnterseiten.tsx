import { OBERFLAECHE } from './oberflaeche.js';
import { useEffect, useState, type CSSProperties } from 'react';
import { MenueSteuerung } from './MenueSteuerung.js';
import { KAMPFBILD, SCHLAGFLAECHE } from '../kampf/kampfbild.js';
import { EINSTELLUNGS_DATEN, einstellungen, type EinstellungsSpeicher } from '../spiel/einstellungen.js';
import type { PlatzUebersicht } from '../spiel/spielstand.js';
import { zeitangabe } from '../spiel/platzvorschau.js';
import type { Platz, PlatzKopf } from '../spiel/speicherformat.js';
import type { Platzwechsel } from '../spiel/spielplatz.js';

const FELD = 'linear-gradient(90deg, #0e1714cc, #151e19a8)';
const RAND = '#cfb48266';

export const MENUEKNOPF: CSSProperties = {
  minHeight: 36, padding: '4px 11px', borderRadius: 1, fontSize: '0.875rem',
  background: '#242c23ad', border: `1px solid ${RAND}`, color: '#eee4d0', outlineOffset: 2,
};

const ZEILE: CSSProperties = {
  background: FELD, borderBottom: `1px solid ${RAND}`, padding: 10,
  display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
};

// Nur Werte mit einem nachgewiesenen Leser in Steuerung, Szene oder Ton.
const SICHTBARE_WERTE = new Set([
  'lautstaerke-gesamt', 'lautstaerke-effekte', 'lautstaerke-umgebung', 'stumm-im-hintergrund', 'untertitel', 'mausempfindlichkeit',
  'blick-y-umkehren', 'rennen-modus', 'blocken-modus', 'gamepad-totzone-links',
  'gamepad-totzone-rechts', 'kamerawackeln',
]);

const GRUPPEN = ['Ton', 'Steuerung', 'Anzeige'] as const;
export type Gruppe = typeof GRUPPEN[number];

export function MenueEinstellungen({ speicher = einstellungen(), zurSteuerung, startgruppe, spielstaende, onFigur, onRichtung, richtung }: {
  speicher?: EinstellungsSpeicher;
  zurSteuerung?: boolean;
  startgruppe?: Gruppe;
  onFigur?: () => void;
  onRichtung?: (an: boolean) => void;
  richtung?: boolean;
  spielstaende?: (gruppe: Gruppe) => void;
}) {
  const [, aktualisiere] = useState(0);
  const [gruppe, setGruppe] = useState<Gruppe>(startgruppe ?? (zurSteuerung ? 'Steuerung' : 'Ton'));
  useEffect(() => speicher.abonniere('*', () => aktualisiere(n => n + 1)), [speicher]);

  const sichtbar = EINSTELLUNGS_DATEN.einstellungen.filter(e => SICHTBARE_WERTE.has(e.id) || (KAMPFBILD && e.id === SCHLAGFLAECHE));
  const werte = OBERFLAECHE ? sichtbar.filter(e => {
    if (e.gruppe === 'ton' || e.id === 'untertitel') return gruppe === 'Ton';
    return gruppe === (e.gruppe === 'steuerung' ? 'Steuerung' : 'Anzeige');
  }) : sichtbar;
  // Sicht- und Fokusfolge gemeinsam ändern, ohne in die Inhaltsdaten zu schreiben.
  if (OBERFLAECHE && gruppe === 'Ton') {
    const folge = ['lautstaerke-gesamt', 'lautstaerke-effekte', 'lautstaerke-umgebung', 'untertitel', 'stumm-im-hintergrund'];
    werte.sort((a, b) => folge.indexOf(a.id) - folge.indexOf(b.id));
  }
  const zeilen = werte.map(e => {
    const wert = speicher.wert(e.id);
    const fest = speicher.quelle(e.id) === 'adresse';
    let steuerung;
    if (e.art === 'regler') {
      const zahl = Number(wert);
      const schritt = (richtung: -1 | 1) => {
        const neu = Math.max(e.min, Math.min(e.max, Number((zahl + e.schritt * richtung).toFixed(8))));
        speicher.setze(e.id, neu);
      };
      steuerung = <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" style={MENUEKNOPF} aria-label={`${e.name} verringern`}
          aria-disabled={fest || zahl <= e.min} disabled={fest}
          onClick={() => { if (zahl > e.min) schritt(-1); }}>−</button>
        {OBERFLAECHE && <input type="range" data-menue-regler="" tabIndex={0} min={e.min} max={e.max} step={e.schritt}
          value={zahl} disabled={fest} aria-label={e.name} aria-valuetext={zahl.toLocaleString('de-DE') + (e.einheit ?? '')}
          onChange={ereignis => speicher.setze(e.id, ereignis.currentTarget.valueAsNumber)} />}
        <output aria-label={e.name}>{zahl.toLocaleString('de-DE')}{OBERFLAECHE && e.einheit === '%' ? null : e.einheit}</output>
        <button type="button" style={MENUEKNOPF} aria-label={`${e.name} erhöhen`}
          aria-disabled={fest || zahl >= e.max} disabled={fest}
          onClick={() => { if (zahl < e.max) schritt(1); }}>+</button>
      </div>;
    } else if (e.art === 'schalter') {
      steuerung = <button type="button" style={MENUEKNOPF} aria-label={e.name} aria-pressed={wert === true}
        disabled={fest} onClick={() => speicher.setze(e.id, wert !== true)}>{wert ? 'An' : 'Aus'}</button>;
    } else {
      const index = e.werte.findIndex(w => w.id === wert);
      const name = e.werte[index]?.name ?? String(wert);
      steuerung = <button type="button" style={MENUEKNOPF} aria-label={`${e.name}: ${name}`} disabled={fest}
        onClick={() => {
          const naechster = e.werte[(index + 1) % e.werte.length];
          if (naechster) speicher.setze(e.id, naechster.id);
        }}>{name}</button>;
    }
    const name = OBERFLAECHE && e.id === 'stumm-im-hintergrund' ? 'Stumm im Hintergrund'
      : OBERFLAECHE && e.id === 'untertitel' ? 'Untertitel' : e.name;
    return <div key={e.id} style={OBERFLAECHE ? undefined : ZEILE} className={OBERFLAECHE ? 'of-wert' : undefined}>
      <div className={OBERFLAECHE ? 'of-bezeichnung' : undefined}>{name}{fest && <small> · durch Adresse festgelegt</small>}</div>
      {steuerung}
    </div>;
  });
  if (!OBERFLAECHE) return <div style={{ display: 'grid', gap: 8, maxWidth: 620 }}>
    {zeilen}
    <MenueSteuerung speicher={speicher} />
  </div>;
  return <div className="of-einstellungen">
    <nav className="of-liste" aria-label="Einstellungen">
      {GRUPPEN.map(g => <button key={g} type="button" className="of-knopf" aria-pressed={gruppe === g}
        onClick={e => {
          const feld = e.currentTarget.closest('[data-menue-inhalt]');
          if (feld) feld.scrollTop = 0;
          setGruppe(g);
        }}>{g}</button>)}
      {onFigur && <button className="of-knopf" type="button" onClick={onFigur}>Figur</button>}
      {spielstaende && <button className="of-knopf" type="button" data-menue-fokus="platzliste" onClick={() => spielstaende(gruppe)}>Spielstände</button>}
    </nav>
    <div className="of-werte" data-gruppe={gruppe}>
      {zeilen}
      {gruppe === 'Steuerung' && onRichtung && <div className="of-wert">
        <div className="of-bezeichnung">Richtungskampf</div>
        <button type="button" aria-label="Richtungskampf" aria-pressed={richtung}
          onClick={() => onRichtung(!richtung)}>{richtung ? 'An' : 'Aus'}</button>
      </div>}
      {gruppe === 'Steuerung' && <MenueSteuerung speicher={speicher} />}
    </div>
    <button className="of-knopf of-reset" type="button" aria-label={gruppe + ' zurücksetzen'}
      onClick={() => {
        for (const { id } of werte) if (speicher.quelle(id) !== 'adresse') speicher.zuruecksetzen({ id });
      }}>Zurücksetzen</button>
  </div>;
}

type BestehendeStandAktion = 'neu' | 'loeschen';
export type SpielstandAktion = BestehendeStandAktion | 'fortsetzen';
/** Aufrufer übernehmen den sicheren Übergang und melden das Ergebnis der bereits vorhandenen Aktion. */
export type SpielstandAktionen = Partial<Record<BestehendeStandAktion, (platz: Platz, loeschbeleg?: string) => boolean | Promise<boolean>>>;

/** Erfolg bedeutet, dass der Host die Navigation zum neuen Spielstand angefordert hat. */
export type PlatzFortsetzen = (platz: Platz) => Promise<{ ok: true } | { ok: false; grund: string }>;
export type LeerenPlatzStarten = (platz: Platz) => Promise<Platzwechsel>;
export type MenuePlatzKopf = PlatzKopf & Partial<PlatzUebersicht>;

export type SpielstandFrage =
  | { platz: Platz; aktion: BestehendeStandAktion; stufe: 1 | 2; aktiv?: boolean }
  | { platz: Platz; aktion: 'fortsetzen'; quelle: Platz; region: string | null }
  | { platz: Platz; aktion: 'leerstart'; quelle: Platz };

export function istFortsetzbarerPlatz(p: PlatzKopf, aktiv: Platz): boolean {
  return p.belegt && p.platz !== aktiv;
}

export function istLeererZielplatz(p: MenuePlatzKopf, aktiv: Platz): boolean {
  return p.platz !== aktiv && p.belegt === false && p.wirklichLeer === true
    && p.region === null && p.version === null && p.geschrieben === null;
}

export function aktionsfokus(aktion: SpielstandFrage['aktion'], platz: Platz): string {
  return `${aktion}-${platz}`;
}

export function MenueSpielstaende({ plaetze, aktiv, aktionen, fortsetzen, regionname, frage, frageLeerstart, auswahl, waehle }: {
  auswahl?: Platz;
  waehle?: (platz: Platz) => void;
  plaetze: readonly MenuePlatzKopf[] | null;
  aktiv: Platz;
  aktionen?: SpielstandAktionen;
  fortsetzen: boolean;
  regionname: (id: string) => string;
  frage: (aktion: SpielstandAktion, platz: Platz) => void;
  frageLeerstart?: (platz: Platz) => void;
}) {
  if (!plaetze) return <p role="status">Spielstände werden gelesen …</p>;
  if (!plaetze.length) return <p role="alert">Spielstände sind gerade nicht lesbar.</p>;
  const handlungen = (p: MenuePlatzKopf) => ((fortsetzen && istFortsetzbarerPlatz(p, aktiv)) || aktionen?.neu || (aktionen?.loeschen && p.belegt)
        || (frageLeerstart && istLeererZielplatz(p, aktiv)))
        && <div style={{ display: 'flex', gap: 8 }} className={OBERFLAECHE ? 'of-plaetze' : undefined}>
        {fortsetzen && istFortsetzbarerPlatz(p, aktiv) && <button type="button" style={MENUEKNOPF}
          aria-label={`Platz ${p.platz} fortsetzen`} data-menue-fokus={aktionsfokus('fortsetzen', p.platz)}
          onClick={() => frage('fortsetzen', p.platz)}>{OBERFLAECHE ? 'Laden' : 'Fortsetzen'}</button>}
        {frageLeerstart && istLeererZielplatz(p, aktiv) && <button type="button" style={MENUEKNOPF}
          aria-label={`Auf Platz ${p.platz} neu starten`} data-menue-fokus={aktionsfokus('leerstart', p.platz)}
          onClick={() => frageLeerstart(p.platz)}>Neu starten</button>}
        {aktionen?.neu && !(frageLeerstart && istLeererZielplatz(p, aktiv))
          && <button type="button" style={MENUEKNOPF} aria-label={`Neu auf Platz ${p.platz}`}
          data-menue-fokus={aktionsfokus('neu', p.platz)} onClick={() => frage('neu', p.platz)}>{OBERFLAECHE ? 'Neu starten' : 'Neu'}</button>}
        {aktionen?.loeschen && p.belegt && <button type="button" style={MENUEKNOPF} aria-label={`Platz ${p.platz} löschen`}
          data-menue-fokus={aktionsfokus('loeschen', p.platz)} onClick={() => frage('loeschen', p.platz)}>Löschen</button>}
      </div>;
  if (OBERFLAECHE) {
    const ziel = plaetze.find(p => p.platz === (auswahl ?? aktiv)) ?? plaetze[0];
    return <>
      <ul className="of-plaetze">
        {plaetze.map(p => {
          const titel = p.belegt ? (p.region ? regionname(p.region) : 'Nicht lesbar')
            : p.platz === aktiv ? 'Noch nicht gespeichert' : 'Leer';
          return <li key={p.platz}>
            <div className="of-vorschau">
              {p.vorschau && <img alt="" src={p.vorschau} onError={e => { e.currentTarget.hidden = true; }} />}
            </div>
            <button type="button" aria-pressed={ziel === p} onClick={() => waehle?.(p.platz)}
              aria-label={`Platz ${p.platz} auswählen, ${titel}`}><span>{titel}</span></button>
            <div className="of-platzzeit">
              {p.spielzeitMs !== undefined && <span>{zeitangabe(p.spielzeitMs)}</span>}
              <span>Platz {p.platz}{p.platz === aktiv && ' · aktiv'}</span>
            </div>
            {p.geschrieben && Number.isFinite(Date.parse(p.geschrieben)) &&
              <time dateTime={p.geschrieben}>{new Date(p.geschrieben).toLocaleString('de-DE')}</time>}
          </li>;
        })}
      </ul>
      <div className="of-platzaktionen">{handlungen(ziel)}</div>
    </>;
  }
  return <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8, maxWidth: 620 }}>
    {plaetze.map(p => <li key={p.platz} style={ZEILE}>
      <div>
        <strong>Platz {p.platz}{p.platz === aktiv && ' · aktiv'}</strong>
        <div>{p.belegt ? (p.region ? regionname(p.region) : 'Belegt')
          : istLeererZielplatz(p, aktiv) ? 'Leer' : 'Kein aktueller Stand'}</div>
        {p.geschrieben && Number.isFinite(Date.parse(p.geschrieben)) &&
          <time dateTime={p.geschrieben}>{new Date(p.geschrieben).toLocaleString('de-DE')}</time>}
      </div>
      {handlungen(p)}
    </li>)}
  </ul>;
}

export function MenueSpielstandFrage({ frage, wartet, fehler, abbrechen, bestaetigen }: {
  frage: SpielstandFrage;
  wartet: boolean;
  fehler?: string;
  abbrechen: () => void;
  bestaetigen: () => void;
}) {
  const fortsetzen = frage.aktion === 'fortsetzen';
  const neu = frage.aktion === 'neu';
  const leerstart = frage.aktion === 'leerstart';
  const titel = fortsetzen ? `Platz ${frage.platz} fortsetzen`
    : neu || leerstart ? `Neues Spiel auf Platz ${frage.platz}` : `Spielstand auf Platz ${frage.platz} löschen`;
  return (
    <section className={OBERFLAECHE ? "of-frage" : undefined} style={OBERFLAECHE ? undefined : { ...ZEILE, display: 'block', maxWidth: 460, padding: 18 }}>
      <h2 id="spielstand-frage" style={{ marginTop: 0 }}>{titel}</h2>
      <p id="spielstand-folge">{fortsetzen
        ? `Sie wechseln von Platz ${frage.quelle} zu Platz ${frage.platz}.${frage.region ? ` Zuletzt angezeigt: ${frage.region}.` : ''}`
        : leerstart
          ? OBERFLAECHE ? `Spielstand auf Platz ${frage.quelle} bleibt erhalten.`
            : `Auf Platz ${frage.platz} ein neues Spiel beginnen? Ihr bisheriges Spiel bleibt auf Platz ${frage.quelle}.`
          : <>{neu ? 'Ist der Platz belegt, wird der bisherige Stand durch ein neues Spiel ersetzt.'
          : OBERFLAECHE ? (frage.aktiv ? 'Der Spielstand geht verloren. Das Spiel startet neu.' : 'Der Spielstand geht verloren.')
          : 'Dadurch wird der Spielstand auf diesem Platz gelöscht.'}{' '}
          {!OBERFLAECHE && (frage.stufe === 1 ? 'Möchten Sie fortfahren?' : 'Bestätigen Sie die Aktion für diesen Platz.')}</>}</p>
      {fehler && <p id="spielstand-fehler" role="alert" style={{ color: '#ffceb9' }}>{fehler}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" style={MENUEKNOPF} data-menue-fokus="abbrechen" disabled={wartet}
          onClick={abbrechen}>Abbrechen</button>
        <button type="button" style={MENUEKNOPF} disabled={wartet} onClick={bestaetigen}>
          {fortsetzen ? 'Fortsetzen' : leerstart ? 'Neues Spiel starten'
            : frage.stufe === 1 ? (OBERFLAECHE ? 'Fortfahren' : 'Weiter') : neu ? 'Neues Spiel starten' : 'Spielstand löschen'}
        </button>
      </div>
      {wartet && <p role="status" tabIndex={-1} data-menue-fokus="wartet">
        {fortsetzen ? 'Platzwechsel läuft …' : leerstart ? 'Neues Spiel wird vorbereitet …' : 'Aktion läuft …'}
      </p>}
    </section>
  );
}
