import { OBERFLAECHE } from './oberflaeche.js';
import { CONTROLLER } from '../spieler/controller.js';
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { aktionenVon } from '../spieler/eingabe.js';
import type { Platz } from '../spiel/speicherformat.js';
import { bindeMenueeingabe, menueFokusindex, menueScrollschritt, type Menueeingabe } from './karte.js';
import { bindeMenueRueckweg, leiteMenueeingabe } from './menueSchalter.js';
import { liesRegentenPad } from './regentenPad.js';
import { aktionsfokus, istFortsetzbarerPlatz, istLeererZielplatz, MenueEinstellungen, MenueSpielstandFrage, MenueSpielstaende,
  type Gruppe, type LeerenPlatzStarten, type MenuePlatzKopf, type PlatzFortsetzen, type SpielstandAktion, type SpielstandAktionen, type SpielstandFrage } from './MenueUnterseiten.js';

import { FELDBUCH_CSS } from './menueGestaltung.js';

export type Reiter = 'karte' | 'beutel' | 'heft';
type Unterseite = 'einstellungen' | 'spielstaende';

const REITER: [Reiter, string][] = [['karte', 'Karte'], ['beutel', 'Beutel'], ['heft', 'Heft']];
export const INNENABSTAND = 10;
const BEDIENBAR = 'button:not(:disabled), summary, a[href], [data-menue-inhalt], [data-menue-leseziel]'
  + (OBERFLAECHE ? ', input[data-menue-regler]:not(:disabled)' : '');
const SCHNELLWAHL = { einstellungen: 'Einstellungen', spielstaende: 'Spielstände' };

export const MENUEFARBE = {
  grund: '#171712', feld: '#10191487', rand: '#cfb48266', akzent: '#efd09a',
  text: '#eee4d0', matt: '#cfc0a7', aus: '#b8aa91',
};

interface MenueRahmenProps {
  kinder: (reiter: Reiter) => ReactNode;
  onSchliessen: () => void;
  schalterImSpiel?: boolean;
  /** D1282: Pause im Kampf. Kein Beutel, keine Heilung, kein Wechsel von Figur oder Spielstand. */
  nurPause?: boolean;
  onFigur?: () => void;
  richtung?: boolean;
  onRichtung?: (an: boolean) => void;
  aktiverPlatz: () => Platz;
  ladePlaetze: () => Promise<MenuePlatzKopf[]>;
  regionname: (id: string) => string;
  aktuelleRegion?: string;
  spielstandAktionen?: SpielstandAktionen;
  onPlatzFortsetzen?: PlatzFortsetzen;
  onLeerenPlatzStarten?: LeerenPlatzStarten;
}

export function MenueRahmen(p: MenueRahmenProps) {
  const padHinweise = usePadHinweise();
  const [reiter, setReiter] = useState<Reiter>('karte');
  const [unterseite, setUnterseite] = useState<Unterseite>();
  const [frage, setFrage] = useState<SpielstandFrage>();
  const [warte, setWarte] = useState(false);
  const [fokusVersion, setFokusVersion] = useState(0);
  const [fortsetzFehler, setFortsetzFehler] = useState<string>();
  const [leerstartFehler, setLeerstartFehler] = useState<string>();
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string }>();
  const [plaetze, setPlaetze] = useState<MenuePlatzKopf[] | null>(null);
  const [standVersion, setStandVersion] = useState(0);
  const rahmen = useRef<HTMLDivElement>(null);
  const inhalt = useRef<HTMLDivElement>(null);
  const callback = useRef(p.onSchliessen);
  const geschlossen = useRef(false);
  const wechselt = useRef(false);
  const schreibend = useRef(false);
  const fokusziel = useRef<string | undefined>(undefined);
  const ausEinstellungen = useRef(false);
  const letzteGruppe = useRef<Gruppe | undefined>(undefined);
  const unterseitenAusloeser = useRef<string | undefined>(undefined);
  const bVonVorher = useRef(false);
  const aktuell = useRef<{
    zurueck: () => boolean;
    eingabe: (art: Menueeingabe, frisch: boolean, ereignis: KeyboardEvent) => void;
  } | undefined>(undefined);

  useLayoutEffect(() => { callback.current = p.onSchliessen; }, [p.onSchliessen]);
  const schliessen = useCallback(() => {
    if (geschlossen.current || schreibend.current) return;
    geschlossen.current = true;
    callback.current();
  }, []);
  const planeFokus = (ziel: string) => {
    fokusziel.current = ziel;
    setFokusVersion(n => n + 1);
    wechselt.current = true;
    bVonVorher.current = liesRegentenPad().b;
  };

  function zeigeUnterseite(seite: Unterseite, fokus = 'zurueck') {
    if (wechselt.current || schreibend.current) return;
    ausEinstellungen.current = unterseite === 'einstellungen' && seite === 'spielstaende';
    if (!ausEinstellungen.current) letzteGruppe.current = undefined;
    if (!ausEinstellungen.current) unterseitenAusloeser.current = fokus === 'steuerung' ? 'steuerung' : seite;
    planeFokus(fokus);
    setMeldung(undefined);
    if (seite === 'spielstaende') setPlaetze(null);
    setUnterseite(seite);
  }

  function zurueck() {
    // Im Hauptregister gehört Schließen wieder dem Spielschalter, auch während die Fokus-Sperre ausläuft.
    if (wechselt.current || schreibend.current) return !!(frage || unterseite);
    if (frage) {
      if (frage.aktion === 'leerstart' && leerstartFehler) {
        setPlaetze(null);
        setStandVersion(n => n + 1);
        planeFokus('zurueck');
      } else {
        planeFokus(aktionsfokus(frage.aktion, frage.platz));
      }
      setFrage(undefined);
      return true;
    }
    if (!unterseite) return false;
    if (ausEinstellungen.current) {
      ausEinstellungen.current = false;
      setUnterseite('einstellungen');
      planeFokus('platzliste');
      return true;
    }
    planeFokus(unterseitenAusloeser.current ?? unterseite);
    setUnterseite(undefined);
    return true;
  }

  function frageSpielstand(aktion: SpielstandAktion, platz: Platz) {
    if (wechselt.current || schreibend.current) return;
    if (aktion === 'fortsetzen') {
      const quelle = p.aktiverPlatz();
      const ziel = plaetze?.find(k => k.platz === platz && istFortsetzbarerPlatz(k, quelle));
      if (!ziel || !p.onPlatzFortsetzen) return;
      setFortsetzFehler(undefined);
      setFrage({ platz, quelle, aktion, region: ziel.region && p.regionname(ziel.region) });
    } else {
      if (!p.spielstandAktionen?.[aktion]) return;
      setFrage({ platz, aktion, stufe: 1 });
    }
    planeFokus('abbrechen');
    setMeldung(undefined);
  }

  async function setzePlatzFort(ziel: Extract<SpielstandFrage, { aktion: 'fortsetzen' }>) {
    const fortsetzen = p.onPlatzFortsetzen;
    if (!fortsetzen || p.aktiverPlatz() !== ziel.quelle) {
      setMeldung({ ok: false, text: 'Die Platzwahl hat sich geändert. Wählen Sie den Zielplatz erneut.' });
      setPlaetze(null);
      setStandVersion(n => n + 1);
      planeFokus('zurueck');
      setFrage(undefined);
      return;
    }
    schreibend.current = true;
    setFortsetzFehler(undefined);
    setWarte(true);
    let grund = `Platz ${ziel.platz} konnte nicht geladen werden. Versuchen Sie es erneut.`;
    try {
      const ergebnis = await fortsetzen(ziel.platz);
      if (ergebnis.ok) return; // Der Host navigiert. Die alte Ansicht bleibt bis dahin gesperrt.
      grund = ergebnis.grund.trim() || grund;
    } catch { /* Auch abgelehnte Promises führen zur sichtbaren Rückmeldung. */ }
    if (!rahmen.current) return;
    schreibend.current = false;
    planeFokus('abbrechen');
    setWarte(false);
    setFortsetzFehler(grund);
  }

  function frageLeerstart(platz: Platz) {
    if (wechselt.current || schreibend.current || !p.onLeerenPlatzStarten) return;
    const quelle = p.aktiverPlatz();
    if (!plaetze?.some(k => k.platz === platz && istLeererZielplatz(k, quelle))) return;
    planeFokus('abbrechen');
    setMeldung(undefined);
    setLeerstartFehler(undefined);
    setFrage({ platz, quelle, aktion: 'leerstart' });
  }

  async function starteLeer(ziel: Extract<SpielstandFrage, { aktion: 'leerstart' }>) {
    const starten = p.onLeerenPlatzStarten;
    const quelle = p.aktiverPlatz();
    if (!starten || quelle !== ziel.quelle
      || !plaetze?.some(k => k.platz === ziel.platz && istLeererZielplatz(k, quelle))) {
      setMeldung({ ok: false, text: 'Die Platzwahl hat sich geändert. Wählen Sie den Zielplatz erneut.' });
      setPlaetze(null);
      setStandVersion(n => n + 1);
      planeFokus('zurueck');
      setFrage(undefined);
      return;
    }
    schreibend.current = true;
    setLeerstartFehler(undefined);
    setWarte(true);
    let grund = `Auf Platz ${ziel.platz} konnte kein neues Spiel gestartet werden. Versuchen Sie es erneut.`;
    try {
      const ergebnis = await starten(ziel.platz);
      if (ergebnis.ok) return; // Der Host navigiert. Die alte Ansicht bleibt bis dahin gesperrt.
      grund = ergebnis.grund.trim() || grund;
    } catch { /* Auch abgelehnte Promises führen zur sichtbaren Rückmeldung. */ }
    if (!rahmen.current) return;
    schreibend.current = false;
    planeFokus('abbrechen');
    setWarte(false);
    setLeerstartFehler(grund);
  }

  async function bestaetigeSpielstand() {
    if (!frage || wechselt.current || schreibend.current) return;
    if (frage.aktion === 'fortsetzen') return setzePlatzFort(frage);
    if (frage.aktion === 'leerstart') return starteLeer(frage);
    if (frage.stufe === 1) {
      planeFokus('abbrechen');
      setFrage({ ...frage, stufe: 2 });
      return;
    }
    const aktion = p.spielstandAktionen?.[frage.aktion];
    if (!aktion) return;
    schreibend.current = true;
    setWarte(true);
    let ok = false;
    try {
      ok = await aktion(frage.platz);
    } catch { /* Die Ansicht zeigt den Fehler und gibt die Auswahl wieder frei. */ }
    if (!rahmen.current) return;
    schreibend.current = false;
    setWarte(false);
    setMeldung(ok
      ? { ok, text: frage.aktion === 'neu' ? 'Neues Spiel vorbereitet.' : 'Spielstand gelöscht.' }
      : { ok, text: 'Aktion fehlgeschlagen. Sie können es erneut versuchen.' });
    if (ok) {
      setPlaetze(null);
      setStandVersion(n => n + 1);
    }
    planeFokus(ok ? 'zurueck' : aktionsfokus(frage.aktion, frage.platz));
    setFrage(undefined);
  }

  useEffect(() => {
    if (unterseite !== 'spielstaende') return;
    let aktiv = true;
    void p.ladePlaetze().then(
      liste => { if (aktiv) setPlaetze(liste); },
      () => { if (aktiv) setPlaetze([]); },
    );
    return () => { aktiv = false; };
  }, [unterseite, standVersion, p.ladePlaetze]);

  useLayoutEffect(() => {
    const menue = rahmen.current;
    const vorher = document.activeElement;
    bVonVorher.current = liesRegentenPad().b;
    menue?.querySelector<HTMLElement>('[data-menue-reiter], [data-menue-fokus="einstellungen"]')?.focus({ preventScroll: true });
    if (p.schalterImSpiel) return;
    return () => {
      requestAnimationFrame(() => {
        if (menue?.isConnected || document.activeElement !== document.body) return;
        const ziel = vorher instanceof HTMLElement && vorher.isConnected && vorher !== document.body
          ? vorher : document.querySelector<HTMLElement>('button[aria-label="Menü"]');
        ziel?.focus({ preventScroll: true });
      });
    };
  }, [p.schalterImSpiel]);

  useLayoutEffect(() => {
    if (!fokusziel.current) return;
    const menue = rahmen.current;
    const ziel = menue?.querySelector<HTMLElement>(`[data-menue-fokus="${fokusziel.current}"]`)
      ?? menue?.querySelector<HTMLElement>('[data-menue-fokus="zurueck"]');
    fokusziel.current = undefined;
    if (inhalt.current) inhalt.current.scrollTop = 0;
    ziel?.focus();
    // Gemeinsamer Pad-Abfrageframe oder gehaltene Eingabe darf keine zweite Ebene betätigen.
    let bild = requestAnimationFrame(() => {
      bild = requestAnimationFrame(() => { wechselt.current = false; });
    });
    return () => cancelAnimationFrame(bild);
  }, [fokusVersion]);

  useLayoutEffect(() => {
    if (warte) rahmen.current?.querySelector<HTMLElement>('[data-menue-fokus="wartet"]')?.focus({ preventScroll: true });
  }, [warte]);

  useLayoutEffect(() => {
    aktuell.current = {
      zurueck,
      eingabe: (art, frisch, ereignis) => {
        if (geschlossen.current || art === 'sperren' || wechselt.current || schreibend.current) return;
        if (art === 'abbrechen' || art === 'schliessen') {
          if (frisch && (art !== 'abbrechen' || !bVonVorher.current) && !zurueck()) schliessen();
          return;
        }
        const aktiv = document.activeElement;
        const menue = rahmen.current;
        const panel = inhalt.current;
        if (art === 'bestaetigen') {
          if (!frisch) return;
          if (ereignis.code === 'Pad:A') {
            const pad = liesRegentenPad();
            // Der Poller meldet A vor Start und vor dem Steuerkreuz.
            if (pad.b || (frage && pad.andere)) return;
          }
          if (aktiv instanceof HTMLElement && menue?.contains(aktiv)
            && aktiv.matches('button:not(:disabled), summary, a[href]')) aktiv.click();
          return;
        }
        // Die Pfeile am Regler ändern den Wert, Tab und Hoch/Runter verlassen ihn.
        if (OBERFLAECHE && aktiv?.matches('input[data-menue-regler]') && menue?.contains(aktiv)
          && ['ArrowLeft', 'ArrowRight', 'Pad:Links', 'Pad:Rechts'].includes(ereignis.code)) {
          if (frisch || !ereignis.code.startsWith('Pad:')) {
            // Gleiche Schrittweite und Grenzen wie bei den beiden Tasten neben dem Regler.
            const tasten = aktiv.parentElement?.querySelectorAll('button');
            tasten?.[art === 'vor' ? 1 : 0]?.click();
          }
          return;
        }
        const nurReiter = art === 'reiterVor' || art === 'reiterZurueck';
        const fokusRichtung = art === 'vor' || art === 'zurueck' || nurReiter
          || ((!!unterseite || (CONTROLLER && ereignis.code.startsWith('Pad:'))) && (art === 'hoch' || art === 'runter'));
        if (fokusRichtung) {
          if (!frisch || (nurReiter && unterseite)) return;
          const knoepfe = Array.from(menue?.querySelectorAll<HTMLElement>(nurReiter ? '[data-menue-reiter]' : BEDIENBAR) ?? [])
            .filter(el => el.tabIndex >= 0 && !el.closest('[hidden], [inert]'));
          const index = knoepfe.findIndex(el => nurReiter ? el.getAttribute('aria-pressed') === 'true' : el === aktiv);
          const schritt = art === 'zurueck' || art === 'reiterZurueck' || art === 'hoch' ? -1 : 1;
          const ziel = knoepfe[menueFokusindex(index, knoepfe.length, schritt)];
          ziel?.focus();
          if (nurReiter) ziel?.click();
          return;
        }
        if (!panel) return;
        if (!panel.contains(aktiv)) panel.focus({ preventScroll: true });
        // Bei sehr geringer Fensterhöhe kann der Rahmen selbst scrollen.
        if (menue && menue.scrollHeight > menue.clientHeight) panel.scrollIntoView({ block: 'nearest' });
        const scrollziel = (panel.contains(aktiv) ? aktiv?.closest<HTMLElement>('[data-menue-scrollziel]') : null)
          ?? panel.querySelector<HTMLElement>('[data-menue-scrollziel="detail"]')
          ?? panel;
        // Beim Blättern nie einen aus dem Bild gerollten Knopf mit A auslösen.
        if (CONTROLLER && ereignis.code.startsWith('Pad:')) {
          if (scrollziel !== panel && scrollziel.tabIndex < 0) scrollziel.setAttribute('tabindex', '-1');
          scrollziel.focus({ preventScroll: true });
        }
        if (art === 'anfang') scrollziel.scrollTop = 0;
        else if (art === 'ende') scrollziel.scrollTop = scrollziel.scrollHeight;
        else {
          const seite = art === 'seiteHoch' || art === 'seiteRunter';
          const schritt = menueScrollschritt(scrollziel.clientHeight - 2 * INNENABSTAND, seite);
          scrollziel.scrollTop += art === 'hoch' || art === 'seiteHoch' ? -schritt : schritt;
        }
      },
    };
  });

  useLayoutEffect(() => {
    const entferneRueckweg = bindeMenueRueckweg(window, () => aktuell.current?.zurueck() ?? false);
    const verarbeite = (art: Menueeingabe, frisch: boolean, ereignis: KeyboardEvent) =>
      aktuell.current?.eingabe(art, frisch, ereignis);
    const entferneEingabe = p.schalterImSpiel
      ? leiteMenueeingabe(window, verarbeite)
      : bindeMenueeingabe(window, aktionenVon, verarbeite);
    const bLos = (e: KeyboardEvent) => {
      if (e.code === 'Pad:B:tippen' || e.code === 'Pad:B:halten') bVonVorher.current = false;
    };
    window.addEventListener('keyup', bLos);
    return () => {
      entferneRueckweg();
      entferneEingabe();
      window.removeEventListener('keyup', bLos);
    };
  }, [p.schalterImSpiel]);

  const frageFehler = frage?.aktion === 'leerstart' ? leerstartFehler
    : frage?.aktion === 'fortsetzen' ? fortsetzFehler : undefined;

  return (
    <div ref={rahmen} role={frage ? 'alertdialog' : 'dialog'} aria-modal="true"
      aria-label={frage || unterseite ? undefined : 'Spielmenü'}
      aria-labelledby={frage ? 'spielstand-frage' : unterseite ? 'menue-unterseite' : undefined}
      aria-describedby={frage
        ? (frageFehler ? 'spielstand-folge spielstand-fehler' : 'spielstand-folge')
        : undefined} className={OBERFLAECHE ? 'of-rahmen brach-schleier' : 'feldbuch brach-schleier'} style={{ overflowY: 'auto' }}>
      {!OBERFLAECHE && <style>{FELDBUCH_CSS}</style>}
      <div className="feldbuch-band" data-feldbuch-seite={unterseite ?? (p.nurPause ? 'pause' : reiter)}>
        {!frage && OBERFLAECHE && <header className="of-kopf">
          {unterseite && <button className="of-knopf of-zurueck" type="button" data-menue-fokus="zurueck"
            onClick={zurueck}>Zurück</button>}
          {p.nurPause ? <h2 className="of-rubrik">Pause</h2> :
            <nav aria-label="Feldbuchregister">
              {REITER.map(([id, name]) => <button key={id} type="button" className="of-knopf"
                data-menue-reiter={id} aria-pressed={!unterseite && reiter === id}
                onClick={() => {
                  if (unterseite) setUnterseite(undefined);
                  if (inhalt.current && (unterseite || reiter !== id)) inhalt.current.scrollTop = 0;
                  setReiter(id);
                }}>{name}</button>)}
            </nav>}
          {!unterseite && !p.nurPause && <button type="button" className="of-knopf of-stand"
            data-menue-fokus="spielstaende" onClick={() => zeigeUnterseite('spielstaende')}>Spielstände</button>}
          <button type="button" className="of-knopf" data-menue-fokus="einstellungen"
            aria-pressed={!!unterseite} onClick={() => unterseite === 'einstellungen' ? zurueck() : zeigeUnterseite('einstellungen')}>
            Einstellungen
          </button>
          {!unterseite && !p.nurPause && <div className="of-kurzwege">
            {p.onRichtung && <button className="of-knopf" type="button" onClick={() => p.onRichtung?.(!p.richtung)}>
              Richtung {p.richtung ? 'an' : 'aus'}
            </button>}
            {p.onFigur && <button className="of-knopf" type="button" onClick={p.onFigur}>Figur</button>}
          </div>}
          <button type="button" className="of-knopf of-schliessen" onClick={schliessen} aria-label="Menü schließen">
            {p.nurPause ? 'Fortsetzen' : 'Schließen'}
          </button>
        </header>}
        {!frage && !OBERFLAECHE && (unterseite ? (
          <header className="feldbuch-unterkopf">
            <button type="button" data-menue-fokus="zurueck" onClick={zurueck}>Zurück</button>
            <h2 id="menue-unterseite">{SCHNELLWAHL[unterseite]}</h2>
          </header>
        ) : (
          <header className="feldbuch-kopf">
            <div className="feldbuch-titel">
              <h2>{p.nurPause ? 'Pause' : 'Feldbuch'}</h2>
              {p.aktuelleRegion && <span>{p.aktuelleRegion}</span>}
            </div>
            {!p.nurPause && <nav className="feldbuch-register" aria-label="Feldbuchregister">
              {REITER.map(([id, text]) => <button key={id} type="button" data-menue-reiter={id}
                aria-pressed={reiter === id} onClick={() => {
                  if (reiter !== id) {
                    if (inhalt.current) inhalt.current.scrollTop = 0;
                    if (rahmen.current) rahmen.current.scrollTop = 0;
                  }
                  setReiter(id);
                }}>{text}</button>)}
            </nav>}
            <div className="feldbuch-aktionen" role="group" aria-label="Spieloptionen">
              {!p.nurPause && <button type="button" data-menue-fokus="spielstaende" onClick={() => zeigeUnterseite('spielstaende')}>Spielstände</button>}
              <button type="button" data-menue-fokus="einstellungen" onClick={() => zeigeUnterseite('einstellungen')}>Einstellungen</button>
              {!p.nurPause && p.onRichtung && <button type="button" onClick={() => p.onRichtung?.(!p.richtung)}>
                Richtung {p.richtung ? 'an' : 'aus'}
              </button>}
              {!p.nurPause && p.onFigur && <button type="button" onClick={p.onFigur}>Figur</button>}
            </div>
            <button className="feldbuch-schliessen" type="button" onClick={schliessen} aria-label="Menü schließen">×</button>
          </header>
        ))}
        <div ref={inhalt} data-menue-inhalt tabIndex={unterseite ? -1 : 0} role="region" aria-label="Menüinhalt"
          className="feldbuch-inhalt" style={{ minHeight: 96, padding: OBERFLAECHE ? 0 : INNENABSTAND }}>
          {OBERFLAECHE && unterseite && !frage && <h2 id="menue-unterseite" className={unterseite === 'spielstaende' ? 'of-titel' : 'of-vorlesen'}>{SCHNELLWAHL[unterseite]}</h2>}
          {frage ? <MenueSpielstandFrage frage={frage} wartet={warte}
            fehler={frageFehler} abbrechen={zurueck} bestaetigen={bestaetigeSpielstand} />
            : unterseite === 'einstellungen' ? <MenueEinstellungen zurSteuerung={unterseitenAusloeser.current === 'steuerung'}
                startgruppe={letzteGruppe.current} spielstaende={p.nurPause ? undefined : gruppe => {
                  letzteGruppe.current = gruppe;
                  zeigeUnterseite('spielstaende');
                }} />
              : unterseite === 'spielstaende' ? <>
                {meldung && <p role={meldung.ok ? 'status' : 'alert'}>{meldung.text}</p>}
                <MenueSpielstaende plaetze={plaetze} aktiv={p.aktiverPlatz()} aktionen={p.spielstandAktionen}
                  fortsetzen={!!p.onPlatzFortsetzen} regionname={p.regionname} frage={frageSpielstand}
                  frageLeerstart={p.onLeerenPlatzStarten ? frageLeerstart : undefined} />
              </> : p.nurPause && OBERFLAECHE ? <section className="of-pause">
                <h2 className="of-titel">{p.aktuelleRegion ?? 'Kampfpause'}</h2>
                <p>Beutel und Heilung sind nach dem Kampf wieder verfügbar.</p>
              </section> : p.nurPause ? <p>Der Kampf steht still. Beutel und Heilung sind erst danach wieder offen.</p> : p.kinder(reiter)}
        </div>
        {OBERFLAECHE ? <footer className="of-hilfe of-taste">
          <span>{padHinweise ? PAD_WAHL : 'Tab wählen · Eingabe bestätigen'}</span>
          <span>{padHinweise ? 'LT / RT blättern' : 'Bild ↑ / ↓ blättern'}</span>
          <span>{padHinweise ? 'B' : 'Esc'} {unterseite ? 'zurück' : 'schließen'}</span>
          {!unterseite && <button className="of-knopf" type="button" data-menue-fokus="steuerung"
            onClick={() => zeigeUnterseite('einstellungen', 'steuerung')}>Steuerung</button>}
        </footer> : <footer className="feldbuch-hilfe">
          {padHinweise ? <>
            <span>{PAD_WAHL}</span>
            {!unterseite && !p.nurPause && <span>LB / RB Register</span>}
            <span>LT / RT blättern</span>
            <span>{unterseite ? 'B zurück' : 'B / Start schließen'}</span>
          </> : <>
            <span>{unterseite ? 'Tab / Steuerkreuz wählen' : 'Tab / Steuerkreuz ← → wählen'}</span>
            {!unterseite && !p.nurPause && <span>↑ ↓ scrollen · LB / RB Register</span>}
            <span>Eingabe / A bestätigen</span>
            <span>{unterseite ? 'Esc / B zurück' : 'Esc / B / Start schließen'}</span>
          </>}
          {!unterseite && <button type="button" className="feldbuch-steuerung-hilfe" data-menue-fokus="steuerung"
            onClick={() => zeigeUnterseite('einstellungen', 'steuerung')}>Steuerung</button>}
        </footer>}
      </div>
    </div>
  );
}
