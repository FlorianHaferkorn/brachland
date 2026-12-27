/** D1646–D1655 · Der Titel und der Fuß bleiben stehen. Nur der Mittelteil darf rollen. */
import { Fragment, useLayoutEffect, useRef, useState, type Ref, type ReactNode } from 'react';

export interface Stubenthema {
  id: string;
  titel: string;
  gruppe?: string;
  zeile?: ReactNode;
  text?: string;
  /** Steht unter der gewählten Zeile, zum Beispiel der Vergleich beim Waffenumbau. */
  inhalt?: ReactNode;
  /** Aufträge werden erst mit der Aktion am Fuß bestätigt. */
  amFuss?: string;
  aktion?: () => void;
  gesperrt?: boolean;
  ausgeschoepft?: boolean;
}

/** Satzanfang und Seiten lassen sich verlustfrei wieder zusammensetzen.
 * 108 Zeichen als Setzung für etwa drei Zeilen, die Wortgrenze hat Vorrang. */
export function auftragsseiten(text: string): string[] {
  const seiten: string[] = [];
  while (text.length > 108) {
    const ende = text.lastIndexOf(' ', 107) + 1 || 108;
    seiten.push(text.slice(0, ende));
    text = text.slice(ende);
  }
  return [...seiten, text];
}

function Leseseiten({ text, pad }: { text: string; pad: boolean }) {
  const seiten = auftragsseiten(text);
  // Seite null lässt nur die Zielzeile stehen.
  const [seite, setSeite] = useState(0);
  const leser = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (seite > 0) leser.current?.parentElement?.scrollIntoView?.({ block: 'nearest' });
  }, [seite]);
  return (
    <div ref={leser} className="stuben-leser">
      <div aria-live="polite">
        {seiten.map((satz, i) => <span key={i} hidden={i + 1 !== seite}>{satz}</span>)}
      </div>
      <div className="stuben-seiten" onMouseDown={e => e.preventDefault()}>
        {seite > 0 && <button type="button" data-ort-seite="-1" tabIndex={-1}
          onClick={() => setSeite(seite - 1)} aria-label="Zurückblättern">{pad ? 'LT' : '←'}</button>}
        <button type="button" data-ort-seite="1" tabIndex={-1}
          onClick={() => setSeite((seite + 1) % (seiten.length + 1))}>
          {seite === 0 ? 'Auftrag lesen' : seite + ' / ' + seiten.length}
          {' '}{seite === seiten.length ? 'Schließen' : pad ? 'RT' : '→'}
        </button>
      </div>
    </div>
  );
}

export function Stubenspalte({ ref, name, satz, zuflucht, themen, pad, onSchliessen }: {
  ref?: Ref<HTMLDivElement>; name: string; satz: string; zuflucht: boolean;
  themen: Stubenthema[]; pad: boolean; onSchliessen: () => void;
}) {
  const [wahl, setWahl] = useState<string>();
  const schluss = useRef<HTMLButtonElement>(null);
  const anfang = themen.find(t => !t.ausgeschoepft);
  const aktiv = themen.find(t => t.id === wahl && !t.ausgeschoepft) ?? anfang;
  const rasthinweis = zuflucht && aktiv && ['rast', 'morgen', 'abend'].includes(aktiv.id) ? aktiv.zeile : null;
  const einzeln = themen.length === 1 && !!anfang?.amFuss;
  const abschnitt = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    abschnitt.current?.scrollIntoView?.({ block: 'nearest' });
  }, [aktiv?.id]);
  // Ortszusatz am Rubriktitel belassen, damit der vollständige Name auch
  // bei der schmaleren Rastspalte lesbar ist.
  const zusatz = zuflucht ? name.match(/ am .+$/)?.[0] ?? '' : '';
  const erster = satz.match(/^.*?[.!?][“»"]?(?=\s|$)/u)?.[0] ?? satz;
  function erledige(t: Stubenthema) {
    if (!t.aktion || t.gesperrt) return;
    if (!zuflucht || t.gruppe) schluss.current?.focus();
    t.aktion();
  }
  return (
    <div className="ort-bild" data-stube="" data-zuflucht={zuflucht || undefined} onClick={onSchliessen}>
      <div ref={ref} className="ort-spalte" role="dialog" aria-modal="true" aria-labelledby="ort-dialog-titel"
        aria-describedby="ort-dialog-text" onClick={e => e.stopPropagation()}>
        <header>
          {zuflucht && <div className="of-rubrik">Zuflucht{zusatz}</div>}
          <h2 className="of-titel" id="ort-dialog-titel" aria-label={zusatz ? name : undefined}>{name.slice(0, name.length - zusatz.length)}</h2>
        </header>
        <div className="stuben-mitte">
          <div id="ort-dialog-text">
            {erster === satz ? satz : <details>
              <summary data-stubensatz="">{erster}</summary>{satz.slice(erster.length)}
            </details>}
          </div>
          {themen.map((t, i) => {
            const gewaehlt = aktiv === t;
            return <Fragment key={t.id}>
              {t.gruppe && t.gruppe !== themen[i - 1]?.gruppe && <h3 className="of-rubrik">{t.gruppe}</h3>}
              <div ref={gewaehlt ? abschnitt : undefined} className="stuben-eintrag">
                <button type="button" className="stuben-wahl" aria-pressed={gewaehlt}
                  data-ort-fokus={t === anfang && !einzeln ? 'anfang' : undefined}
                  data-ort-thema={t.amFuss ? t.id : undefined}
                  disabled={t.ausgeschoepft} aria-disabled={t.gesperrt}
                  onMouseDown={e => e.preventDefault()}
                  onFocus={() => setWahl(t.id)}
                  onClick={e => {
                    setWahl(t.id);
                    e.currentTarget.focus();
                    // Beim ersten Klick auf ein Angebot erst den Preis zeigen.
                    if (!t.amFuss && (!t.gruppe || gewaehlt)) erledige(t);
                  }}>
                  <span>{t.titel}</span>
                  {gewaehlt && t.zeile && !rasthinweis && <span className="stuben-zeile">{t.zeile}</span>}
                </button>
                {gewaehlt && t.inhalt && <div className="stuben-zeile" aria-live="polite">{t.inhalt}</div>}
                {gewaehlt && t.text && <Leseseiten text={t.text} pad={pad} />}
              </div>
              {t.id === 'abend' && rasthinweis &&
                <div className="stuben-zeile" aria-live="polite">{rasthinweis}</div>}
            </Fragment>;
          })}
          {!themen.length && <div className="ort-detail">Keine Aufträge.</div>}
        </div>
        <footer className="stuben-fuss">
          <span>{pad ? '↕ · A · B' : '↕ · Enter · Esc'}</span>
          {aktiv?.amFuss && <button type="button" data-ort-annahme={aktiv.id}
            data-ort-fokus={einzeln ? 'anfang' : undefined} aria-disabled={aktiv.gesperrt} onClick={() => erledige(aktiv)}>{aktiv.amFuss}</button>}
          <button type="button" ref={schluss} data-ort-fokus={!anfang ? 'anfang' : undefined}
            onClick={onSchliessen}>Gehen</button>
        </footer>
      </div>
    </div>
  );
}
