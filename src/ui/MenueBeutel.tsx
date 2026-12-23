import { useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { Gegenstand } from '../data/schema.js';
import { PEGELBUCH, ZEICHNUNGEN } from './kartenwissen.js';

const prozentFormat = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 2 });
const zahlenFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const gewichtFormat = new Intl.NumberFormat('de-DE', { style: 'unit', unit: 'kilogram', maximumFractionDigits: 2 });
const prozent = (anteil: number) => prozentFormat.format(anteil);
const ZEUGWERTE: Readonly<Record<string, string>> = {
  schadenErlitten: 'Erlittener Schaden', ausdauerErholung: 'Ausdauererholung',
  verwundbarImGriff: 'Verwundbarkeit im Griff', funkeLadezeit: 'Ladezeit des Funkens', bemerktAbstand: 'Erkennungsabstand',
};
const WERKZEUG = { tauchen: 'Tauchen', gleiten: 'Gleiten', klettern: 'Klettern', reiten: 'Reiten' };
const ZUTAT = { flasche: 'Flasche', reinkultur: 'Reinkultur', dauersud: 'Dauersud', beigabe: 'Sudbeigabe', geraet: 'Gerät' };
const WISSEN = { rezept: 'Rezept', karte: 'Karte', schrift: 'Schrift' };
const WAFFE = { klinge: 'Klinge', axt: 'Axt', speer: 'Speer' };
const VERSCHLUSS: Readonly<Record<string, string>> = { schieberhaus: 'Schieberhaus', stollenmauer: 'Stollenmauer', werksspind: 'Werksspind' };

// Im Feldbuch stehen bei diesen Funden nur die in dieser Fassung belegten Anwendungen.
const FUNDTEXTE: Readonly<Record<string, string>> = {
  herzfunke: 'Ein Akkuherz, halb entladen.',
  reinprobe: 'Ein Glas Erde aus einem Revier, das zur Ruhe gekommen ist.',
  halfter: 'Hing im Stall am Haken, seit es keine Pferde mehr gibt. Das letzte Tragtier des Hofs ist verwildert und befallen.',
  'schluessel-schieberhaus': 'Vierkant mit Blechmarke, Nummer 3. Gehört zum Schieberhaus am Wehr.',
  plombenzange: 'Werkseigentum. Eine Zange für Verschlüsse aus Draht und Blei.',
};

export function gegenstandsinfo(g: Gegenstand): { wirkung: string; kontext?: string } {
  const w = g.wirkung;
  const schmiede = ' Auch bei der Schmiedin für Waffenaufwertungen.';
  switch (w.art) {
    case 'heilung': return {
      wirkung: `Heilt bis zu ${prozent(w.anteil)} der maximalen KP.`,
      kontext: 'Im Rundenkampf für den aktiven, verletzten Gefährten. Kostet einen Zug.'
        + (g.id === 'harzverband' ? schmiede : ''),
    };
    case 'wiederbelebung': return g.id === 'herzfunke'
      ? { wirkung: 'Tauschgut für Waffenaufwertungen.', kontext: 'Bei der Schmiedin.' }
      : { wirkung: 'Rückholmittel.' };
    case 'reinigung': return {
      wirkung: 'Entfernt Befall im Rundenkampf.',
      kontext: 'Für den aktiven, befallenen Gefährten.'
        + (g.id === 'reinkultur' ? ' Auch Voraussetzung für den Markengriff an Verhärteten.' : ''),
    };
    case 'fanghilfe': return {
      wirkung: `Erhöht die Fangchance um bis zu ${zahlenFormat.format(w.bonus * 100)} Prozentpunkte.`,
      kontext: 'Beim Fangen während der Regentenvorbereitung.',
    };
    case 'fokus': return { wirkung: `Füllt bis zu ${w.punkte} Fokus auf.`, kontext: 'Im Rundenkampf für den aktiven Gefährten mit fehlendem Fokus.' };
    case 'komponente': return { wirkung: 'Teil eines Reinkultursatzes.', kontext: 'Am zugehörigen Regentenort' };
    // Stufe 4 (Kernschlacke) nimmt die Schmiedin noch nicht.
    case 'material': return w.stufe < 4
      ? { wirkung: 'Tauschgut für Waffenaufwertungen.', kontext: 'Bei der Schmiedin.' } : { wirkung: `Materialstufe ${w.stufe}.` };
    case 'werkzeug':
      if (g.id === 'tauchzeug') return { wirkung: WERKZEUG[w.faehigkeit], kontext: 'In der Welt durch Besitz verfügbar' };
      if (g.id === 'gleiter') return { wirkung: WERKZEUG[w.faehigkeit], kontext: 'Öffnet sich nach dem ersten Regentenabschluss bei einem tiefen Fall.' };
      return { wirkung: `Werkzeug · ${WERKZEUG[w.faehigkeit]}` };
    case 'marke': return { wirkung: 'Fund zur Marke.' };
    case 'zutat': return { wirkung: `Rohstoff · ${ZUTAT[w.fuer]}` };
    case 'erfahrung': return { wirkung: 'Aufzeichnung im Feldbuch.' };
    case 'zeug': {
      const werte = Object.entries(w.werte).flatMap(([id, wert]) =>
        ZEUGWERTE[id] ? [`${ZEUGWERTE[id]} ${wert > 0 ? '+' : ''}${prozent(wert)}`] : []);
      return { wirkung: werte.join(' · ') || 'Kleidungsstück', kontext: 'Entwurfswerte · Auswahl zur Ansicht' };
    }
    case 'waffe': return { wirkung: `Waffenfund · ${WAFFE[w.waffe]}.` };
    case 'wissen': return { wirkung: WISSEN[w.form], kontext: g.id === PEGELBUCH || ZEICHNUNGEN.some(z => z.gegenstand === g.id)
      ? 'Eingezeichnet auf der Karte.' : 'Wissen · Inhalt in der Beschreibung' };
    case 'zugang': return { wirkung: VERSCHLUSS[w.oeffnet] ? `Zugehöriger Ort: ${VERSCHLUSS[w.oeffnet]}.` : 'Fund zu einem Verschluss.' };
  }
}

/** Anfang und Ende auf die Lücke zwischen Schriftzeilen legen. Die Scrollfläche behält ihre Größe. */
export function beutelZeilenabstand(zeilen: readonly { top: number; bottom: number }[], kante: number,
  seite: 'anfang' | 'ende'): number {
  const schnitt = zeilen.find(z => z.top < kante && z.bottom > kante);
  if (!schnitt) return 0;
  return Math.ceil(seite === 'anfang' ? kante - schnitt.top : schnitt.bottom - kante);
}

function passeDetailzeilenAn(detail: HTMLElement, rahmen: HTMLDivElement) {
  const scroll = detail.scrollTop;
  const amEnde = scroll > 0 && detail.scrollHeight - detail.clientHeight - scroll < 1;
  const bloecke = Array.from(detail.children).filter((kind): kind is HTMLElement => kind instanceof HTMLElement);
  for (const block of bloecke) block.style.paddingBlockStart = '';
  rahmen.style.paddingBlockEnd = '';

  const leser = document.createRange();
  const liesZeilen = (block: HTMLElement) => {
    leser.selectNodeContents(block === rahmen ? rahmen.firstElementChild ?? rahmen : block);
    return Array.from(leser.getClientRects(), zeile => ({
      top: zeile.top + detail.scrollTop, bottom: zeile.bottom + detail.scrollTop,
    })).filter(z => z.bottom > z.top);
  };
  const oben = detail.getBoundingClientRect().top + detail.clientTop;
  const unten = oben + detail.clientHeight;
  for (const block of bloecke) {
    const davor = beutelZeilenabstand(liesZeilen(block), unten, 'anfang');
    if (davor) block.style.paddingBlockStart = `${davor}px`;
  }

  const bis = detail.scrollHeight - detail.clientHeight;
  const danach = bis > 0 ? beutelZeilenabstand(bloecke.flatMap(liesZeilen), oben + bis, 'ende') : 0;
  if (danach) rahmen.style.paddingBlockEnd = `${danach}px`;
  detail.scrollTop = amEnde ? detail.scrollHeight : scroll;
}

/** D902: Heilmittel direkt aus dem Beutel, `?flasche=1`. */
export interface Heilmittelgriff { /** Anteil am vollen Leben, 0…1. */ leben: number; nimm: (id: string) => void }

/** D907: ein Kraut in die volle Flasche geben, `?flasche=1`. `lage` ist `null`, wo es nichts zu tun gibt. */
export interface Krautgriff { lage: (id: string) => 'geht' | 'drin' | 'belegt' | 'angetrunken' | 'fehlt' | null; wirkung: (id: string) => string | undefined; gib: (id: string) => void }
const KRAUTWORT = { geht: 'In die Flasche geben', drin: 'Ist in der Flasche', belegt: 'Kein Platz mehr für ein Kraut', angetrunken: 'Erst nach der nächsten Rast', fehlt: '' };

/** D906: Kleidung an- und ausziehen, `?kleidung=1`. */
export interface Kleidungsgriff { getragen?: string; tragbar: (id: string) => boolean; ziehe: (id: string) => void }

export function BeutelReiter({ beutel, gegenstaende, auswahl, onAuswahl, heilmittel, kleidung, kraut }: {
  beutel: Readonly<Record<string, number>>;
  gegenstaende: ReadonlyMap<string, Gegenstand>;
  auswahl?: string;
  onAuswahl: (id: string | undefined) => void;
  heilmittel?: Heilmittelgriff;
  kleidung?: Kleidungsgriff;
  kraut?: Krautgriff;
}) {
  const titelId = useId();
  const liste = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const beschreibungsrahmen = useRef<HTMLDivElement>(null);
  const beschreibung = useRef<HTMLParagraphElement>(null);
  const zuletztFokussiert = useRef<string | null>(null);
  const vorrat = useMemo(() => Object.entries(beutel).flatMap(([id, n]) => {
    const g = gegenstaende.get(id);
    return g && Number.isFinite(n) && n > 0 ? [{ g, n }] : [];
  }), [beutel, gegenstaende]);
  const aktiv = vorrat.find(({ g }) => g.id === auswahl) ?? vorrat[0];
  const aktivId = aktiv?.g.id;
  useLayoutEffect(() => {
    if (auswahl !== aktivId) onAuswahl(aktivId);
    if (!zuletztFokussiert.current || vorrat.some(({ g }) => g.id === zuletztFokussiert.current)) return;
    zuletztFokussiert.current = null;
    if (document.activeElement === document.body) {
      (liste.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? liste.current)?.focus();
    }
  }, [auswahl, aktivId, onAuswahl, vorrat]);

  useLayoutEffect(() => {
    if (detail.current) detail.current.scrollTop = 0;
    const rollen = liste.current;
    const ausgewaehlt = rollen?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!rollen || !ausgewaehlt || !rollen.clientHeight) return;
    const oben = ausgewaehlt.offsetTop;
    const unten = oben + ausgewaehlt.offsetHeight;
    if (oben < rollen.scrollTop) rollen.scrollTop = oben;
    else if (unten > rollen.scrollTop + rollen.clientHeight) {
      rollen.scrollTop = Math.min(oben, unten - rollen.clientHeight);
    }
  }, [aktivId]);

  useLayoutEffect(() => {
    const feld = detail.current, rahmen = beschreibungsrahmen.current, text = beschreibung.current;
    if (!feld || !rahmen || !text || typeof document.createRange !== 'function') return;
    let aktiv = true;
    const anpassen = () => { if (aktiv) passeDetailzeilenAn(feld, rahmen); };
    anpassen();
    const beobachter = new ResizeObserver(anpassen);
    beobachter.observe(feld);
    beobachter.observe(text);
    void document.fonts?.ready.then(anpassen);
    return () => { aktiv = false; beobachter.disconnect(); };
  }, [aktivId]);

  // Verbraucht oder gesperrt verliert der Aktionsknopf den Fokus; ohne Rückweg stünde das Pad im Leeren.
  const knopfFokus = useRef(false);
  useLayoutEffect(() => {
    const jetzt = document.activeElement;
    if (!knopfFokus.current || !(jetzt === document.body || jetzt?.matches(':disabled'))) return;
    knopfFokus.current = false;
    liste.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  });

  if (!aktiv) return <div ref={liste} tabIndex={-1}>Der Beutel ist leer.</div>;
  const info = gegenstandsinfo(aktiv.g);
  const krautlage = kraut?.lage(aktiv.g.id);
  return (
    <div className="feldbuch-beutel">
      <div ref={liste} role="group" aria-label="Gegenstände" data-menue-scrollziel="" className="feldbuch-beutelliste">
        {vorrat.map(({ g, n }) => (
          <button key={g.id} type="button" aria-controls={titelId} aria-pressed={g.id === aktivId}
            onFocus={() => { zuletztFokussiert.current = g.id; }}
            onBlur={e => { if (e.relatedTarget) zuletztFokussiert.current = null; }}
            onClick={e => {
              e.currentTarget.focus({ preventScroll: true });
              // Am Pad liegt der Aktionsknopf hinter allen Einträgen: Wer den gewählten noch einmal bestätigt, springt hin.
              if (g.id === aktivId) detail.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
              onAuswahl(g.id);
            }}
            className="feldbuch-gegenstand">
            <span>{g.name}</span><span>×{n}</span>
          </button>
        ))}
      </div>
      <div className="feldbuch-beutelvorschau">
        {aktiv.g.id === 'kraeutersud'
          ? <img className="feldbuch-fundbild" src="/kraeutersud.webp" alt="" />
          : <dl className="feldbuch-bestand">
            <div><dt>Vorrat</dt><dd>{zahlenFormat.format(aktiv.n)}</dd></div>
            {aktiv.g.gewicht !== undefined && (
              <div><dt>Pro Stück</dt><dd>{gewichtFormat.format(aktiv.g.gewicht)}</dd></div>
            )}
          </dl>}
      </div>
      <section ref={detail} id={titelId} aria-label="Ausgewählter Gegenstand" data-menue-leseziel="" data-menue-scrollziel="detail" tabIndex={0}
        onFocus={e => { knopfFokus.current = e.target.tagName === 'BUTTON'; }}
        className="feldbuch-beuteldetail">
        <h2 className="feldbuch-lesetitel">{aktiv.g.name}</h2>
        <p className="feldbuch-wirkung">{krautlage && kraut!.wirkung(aktiv.g.id) || info.wirkung}</p>
        {info.kontext && <p className="feldbuch-kontext">
          {kleidung?.tragbar(aktiv.g.id) ? kleidung.getragen === aktiv.g.id ? 'Sie tragen es.' : 'Ein Kleidungsstück zur Zeit.' : heilmittel && aktiv.g.wirkung.art === 'heilung' ? `Für Sie, außerhalb des Kampfs. ${info.kontext}` : info.kontext}</p>}
        {heilmittel && aktiv.g.wirkung.art === 'heilung' && (
          <button type="button" className="brach-knopf haupt" style={{ marginTop: 8 }} disabled={heilmittel.leben >= 1} onClick={() => heilmittel.nimm(aktiv.g.id)}>
            {heilmittel.leben >= 1 ? 'Sie sind unverletzt' : `Selbst nehmen · Leben ${Math.round(heilmittel.leben * 100)} %`}
          </button>
        )}
        {krautlage && krautlage !== 'fehlt' && (
          <button type="button" className="brach-knopf haupt" style={{ marginTop: 8 }} disabled={krautlage !== 'geht'} onClick={() => kraut!.gib(aktiv.g.id)}>
            {KRAUTWORT[krautlage]}
          </button>
        )}
        {kleidung?.tragbar(aktiv.g.id) && (
          <button type="button" className="brach-knopf haupt" style={{ marginTop: 8 }} onClick={() => kleidung.ziehe(aktiv.g.id)}>
            {kleidung.getragen === aktiv.g.id ? 'Ausziehen' : 'Anziehen'}
          </button>
        )}
        <div ref={beschreibungsrahmen} className="feldbuch-beschreibungsrahmen">
          <p ref={beschreibung} className="feldbuch-beschreibung">{FUNDTEXTE[aktiv.g.id] ?? aktiv.g.beschreibung}</p>
        </div>
      </section>
    </div>
  );
}
