/**
 * BRACHLAND — Zuflucht und Bewohner
 *
 * Ein Fenster für beide Ortsarten, weil beide dasselbe leisten sollen: **einmal
 * hinsehen und wissen, was hier zu holen ist.**
 *
 * Kein Dialogbaum. Die Story-Struktur hat den bewusst ausgeschlossen, und das
 * Argument gilt hier genauso: Ein Dialogsystem ist die teuerste Art, Text
 * auszuliefern — Zustandsmaschine, Portraits, Vertonungserwartung, Lokalisierung.
 * Was ein NPC in BRACHLAND kann, ist einen Satz sagen und eine Liste zeigen.
 *
 * Die Reihenfolge der Liste ist die Botschaft: abholbereit oben, laufend in der
 * Mitte, neu unten. Wer vor jemandem steht, will zuerst wissen, was fertig ist.
 */
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import { lazy, Suspense, useRef, useState, type CSSProperties, type Ref } from 'react';
import { Ortsfuss } from './Gespraech.js';
import { Stubenspalte, type Stubenthema } from './Stubenspalte.js';
import { hatStubenbild, OBERFLAECHE } from './oberflaeche.js';
import type { Warteziel } from '../bewohner/uhr.js';
import { FLASCHE_AN } from '../spiel/sudflasche.js';
import type { Ort, Auftrag } from '../data/schema.js';
import { angebot, bezahlbar, materialangebot, waehleAngebot, type WaffenStufen, WAFFENNAME } from '../spiel/schmiede.js';
import { GEGENSTAENDE, KREATUREN } from '../data/inhalte.js';
import { AUSRUESTUNG_AN } from '../spiel/region.js';
import { arbeiten, baukasten, FAMILIEN, werkvergleich, werkstueck, type Umbau } from '../spiel/waffenbau.js';
import { zielText, type Fortschritt, type Lage } from '../spiel/auftraege.js';
import type { Tauschzeile } from '../spiel/tausch.js';
import type { Spindansicht } from '../spiel/tauchzeug-spind.js';
import { FIGURENEDITOR } from '../spieler/figurenwahl.js';
import { useHeldWahl } from '../spieler/held.js';

const Figurenbilder = FIGURENEDITOR ? lazy(() => import('./Figurenbilder.js').then(m => ({ default: m.Figurenbilder }))) : null;

/** Im Ortsfenster bleibt das Gegenüber im Raum. Der eigene Name trägt das Spielerporträt. Name und Fläche stehen sofort in ihrer
 * Endgröße, das Porträt erscheint später in derselben Fläche, nichts springt (D1801). */
function Ortsfigur() {
  const wahl = useHeldWahl();
  if (!wahl || !Figurenbilder) return null;
  return <div className="ortsfigur">
    <div aria-hidden="true"><Suspense fallback={null}><Figurenbilder wahl={wahl} /></Suspense></div>
    <span>{wahl.name}</span>
  </div>;
}

export interface Auftragszeile {
  auftrag: Auftrag;
  lage: Lage;
  fortschritt: Fortschritt;
}

// Dieselben Aktionen und dieselbe Tastenfolge in beiden Fassungen.
const ansicht = (className: string, style: CSSProperties) => OBERFLAECHE ? { className } : { style };

const LINIE = '#665b45';
const GOLD = '#dfc58e';
const TEXT = '#e6dfce';
const NEBENTEXT = '#c5bda9';
const AKTION = {
  minHeight: 44, padding: '6px 12px', fontSize: 13, outlineOffset: 3,
  background: 'transparent', border: `1px solid ${LINIE}`, color: TEXT,
} as const;

export function Ortsfenster({ ref, ort, erstsatz, innen, auftraege, onRasten, onAnnehmen, onAbholen, onSchliessen, beutel, waffenStufen, fehlt, onSchmiede, onUmbau, abends, kopfgeld, spind, onSpindOeffnen, tausche, onTausch }: {
  ref?: Ref<HTMLDivElement>;
  ort: Ort;
  /** Ersetzt beim ersten Ansprechen auch die Abendzeile. */
  erstsatz?: string;
  /** Hinter dem Fenster steht der Raum (D242): Lesefläche rechts neben dem sichtbaren Raum. */
  innen?: boolean;
  /** Abends spricht man die Bewohner im Wirtshaus an (D178). */
  abends?: boolean;
  /** Kopfgeld-Brett des Wirts (D178). */
  kopfgeld?: { name: string; stand: string; beute: string }[];
  /** Schmiede (D177). */
  beutel?: Record<string, number>;
  waffenStufen?: WaffenStufen;
  /** D912: noch nicht gefundene Waffen, die Schmiedin bietet sie nicht an. */
  fehlt?: readonly string[];
  onUmbau?: (auftrag: Umbau) => void;
  onSchmiede?: (waffe: 'klinge' | 'axt' | 'speer') => void;
  auftraege: Auftragszeile[];
  onRasten: (bis?: Warteziel) => void;
  spind?: Spindansicht;
  onSpindOeffnen?: () => void;
  /** Tausch bei diesem Bewohner (D899). */
  tausche?: Tauschzeile[];
  onTausch?: (id: string) => void;
  onAnnehmen: (id: string) => void;
  onAbholen: (id: string) => void;
  onSchliessen: () => void;
}) {
  // Nach Annahme oder Abgabe verschwindet der Knopf. Der Fokus bleibt auf einer
  // sicheren Aktion im Dialog, auch wenn dadurch gleich ein Folgeauftrag erscheint.
  const pad = usePadHinweise();
  const schliessen = useRef<HTMLButtonElement>(null);
  function erledige(aktion: () => void) {
    schliessen.current?.focus();
    aktion();
  }
  const satz = ort.schmied && onUmbau ? baukasten().werkstatt.erstsatz : erstsatz ?? (abends && ort.textAbend ? ort.textAbend : ort.text);
  const liste = (was: Tauschzeile['gibt'], mitBestand: boolean) => Object.entries(was)
    .map(([g, n]) => `${GEGENSTAENDE.get(g)?.name ?? g} ×${n}${mitBestand ? ` (${beutel?.[g] ?? 0})` : ''}`).join(', ');
  function verbFuer(t: Tauschzeile) {
    return ort.art === 'zuflucht' ? 'Lernen' : t.id.startsWith(t.bei + ':sud-') ? 'Kochen'
      : t.id.startsWith(t.bei + ':flasche-') ? 'Verbessern' : 'Tauschen';
  }
  function aufwertung(w: 'klinge' | 'axt' | 'speer') {
    const stufe = waffenStufen?.[w] ?? 0;
    const a = angebot(w, stufe);
    return {
      a, kann: !!waehleAngebot(w, stufe, beutel ?? {}),
      preis: (AUSRUESTUNG_AN ? [materialangebot(w, stufe)] : [a, materialangebot(w, stufe)]).flatMap(x => x ? [liste(x.preis, true)] : []).join(' oder '),
    };
  }
  if (hatStubenbild(ort.id)) {
    const themen: Stubenthema[] = auftraege.map(({ auftrag: a, lage, fortschritt }) => ({
      id: a.id, titel: a.titel, text: a.text,
      zeile: (lage === 'angenommen' ? 'läuft · ' : '') + zielText(a.ziel, fortschritt, a.zielsatz, KREATUREN),
      ...(lage === 'offen' ? { amFuss: 'Annehmen', aktion: () => onAnnehmen(a.id) }
        : lage === 'erfuellt' ? { amFuss: 'Abschließen', aktion: () => onAbholen(a.id) } : {}),
    }));
    if (kopfgeld?.length) themen.push({
      id: 'brett', titel: 'Kopfgeld am Brett',
      zeile: kopfgeld.map(k => <span key={k.name}>{k.name} · {k.stand} · {k.beute}</span>),
    });
    if (ort.art === 'zuflucht') {
      const zeile = (FLASCHE_AN ? 'Füllt Leben und Sudflasche.' : 'Füllt Leben.') + ' Speichert den Spielstand.';
      themen.push(
        { id: 'rast', titel: 'Rasten', zeile, aktion: () => onRasten() },
        { id: 'morgen', titel: 'Bis Morgen warten', zeile, aktion: () => onRasten('morgen') },
        { id: 'abend', titel: 'Bis Abend warten', zeile, aktion: () => onRasten('abend') },
      );
    }
    if (ort.schmied && beutel && waffenStufen && onUmbau) {
      const einsaetze = baukasten().werkstatt.stufen;
      for (const w of FAMILIEN) {
        if (fehlt?.includes(w)) continue;
        const jetzt = werkstueck(waffenStufen, w);
        // Der nächste Schliff steht vorn und ist damit vorgewählt.
        const liste = arbeiten(waffenStufen, w).sort((a, b) => Number(b.stufe > jetzt.bezahlt) - Number(a.stufe > jetzt.bezahlt));
        for (const a of liste) {
          const kann = bezahlbar(a, beutel);
          themen.push({
            id: `umbau-${w}-${a.name}`, gruppe: `${WAFFENNAME[w]}: ${einsaetze[jetzt.aktiv].name}`, titel: a.name,
            inhalt: <><p>„{a.text}“</p><Vorschau zeilen={werkvergleich(w, jetzt, a.danach)} /><Umbaupreis angebot={a} beutel={beutel} /></>,
            amFuss: kann ? 'Umbauen' : 'Material fehlt', gesperrt: !kann, aktion: () => onUmbau(a),
          });
        }
      }
    }
    if (ort.schmied && beutel && waffenStufen && onSchmiede) {
      for (const w of ['klinge', 'axt', 'speer'] as const) {
        if (fehlt?.includes(w)) continue;
        const { a, kann, preis } = aufwertung(w);
        themen.push({
          id: w, gruppe: 'Aufwertungen', titel: WAFFENNAME[w] + (a ? ' verbessern' : ' meisterlich'),
          zeile: a && <>{a.name} · Stufe {a.stufe - 1} → {a.stufe}<br />{preis}</>,
          gesperrt: !kann, ausgeschoepft: !a, aktion: () => onSchmiede(w),
        });
      }
    }
    if (tausche && beutel && onTausch) {
      for (const t of tausche) themen.push({
        id: t.id, gruppe: ort.art === 'zuflucht' ? 'Lernen' : 'Angebote',
        titel: t.name ?? liste(t.gibt, false),
        zeile: t.ruht ? 'Wieder nach der nächsten Rast' : verbFuer(t) + ' für ' + liste(t.nimmt, true),
        gesperrt: !t.kann, aktion: () => onTausch(t.id),
      });
    }
    if (spind) themen.push({ id: 'spind', titel: spind.aktion ?? 'Spind', zeile: spind.text,
      aktion: spind.aktion ? onSpindOeffnen : undefined });
    return <Stubenspalte ref={ref} key={ort.id} name={ort.name} satz={satz} zuflucht={ort.art === 'zuflucht'}
      themen={themen} pad={pad} onSchliessen={onSchliessen} />;
  }
  const brett = kopfgeld && kopfgeld.length > 0 && (
    <div {...ansicht('of-liste ort-brett', { marginBottom: 14 })}>
      <div {...ansicht('of-rubrik', { color: GOLD, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 })}>Kopfgeld am Brett</div>
      {kopfgeld.map(k => (
        <div key={k.name} {...ansicht('ort-beute', { borderLeft: `2px solid ${LINIE}`, padding: '4px 10px', marginBottom: 6, fontSize: 13, color: TEXT })}>
          {k.name}<div {...ansicht('ort-detail', { fontSize: 11, color: NEBENTEXT })}>{k.stand} · {k.beute}</div>
        </div>
      ))}
    </div>
  );
  return (
    <div className={OBERFLAECHE ? 'ort-bild' : 'brach-schleier'} onClick={onSchliessen} style={OBERFLAECHE ? undefined : {
      position: 'fixed', inset: 0, zIndex: 30, display: 'grid',
      placeItems: innen ? 'center end' : 'center',
      boxSizing: 'border-box', padding: 'clamp(12px, 3vw, 24px)',
    }}>
      <div ref={ref} className={OBERFLAECHE ? 'ort-spalte' : 'brach-dialog'} role="dialog" aria-modal="true" aria-labelledby="ort-dialog-titel" aria-describedby="ort-dialog-text"
        onClick={e => e.stopPropagation()} style={OBERFLAECHE ? undefined : {
        width: 'min(100%, 480px)', boxSizing: 'border-box', maxHeight: 'calc(100dvh - clamp(24px, 6vw, 48px))',
        overflowY: 'auto', padding: 'clamp(16px, 3vw, 28px)', overflowWrap: 'anywhere',
      }}>
        {OBERFLAECHE && ort.art === 'zuflucht' && <div className="of-rubrik">Zuflucht</div>}
        <h2 id="ort-dialog-titel" {...ansicht('of-titel', { color: '#f0e5ca', font: '400 clamp(22px, 3vw, 30px)/1.15 Georgia, serif', margin: '0 0 12px' })}>
          {ort.name}
        </h2>
        <div id="ort-dialog-text" {...ansicht('ort-satz', { color: TEXT, fontSize: 14, lineHeight: 1.6, marginBottom: 16 })}>
          {satz}
        </div>

        <Ortsfigur />
        {!OBERFLAECHE && brett}

        {ort.schmied && beutel && waffenStufen && onUmbau && <Werkstatt
          stufen={waffenStufen} beutel={beutel} fehlt={fehlt} onUmbau={onUmbau} />}

        {ort.schmied && beutel && waffenStufen && onSchmiede && (
          <div {...ansicht('of-liste ort-angebote', { display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 })}>
            {(['klinge', 'axt', 'speer'] as const).filter(w => !fehlt?.includes(w)).map(w => {
              const { a, kann, preis } = aufwertung(w);
              return (
                <button key={w} disabled={!kann} onClick={() => OBERFLAECHE ? erledige(() => onSchmiede(w)) : onSchmiede(w)}
                  {...ansicht('of-knopf', {
                  ...AKTION, textAlign: 'left',
                  color: kann ? GOLD : NEBENTEXT, cursor: kann ? 'pointer' : 'default',
                })}>
                  {a ? <>{OBERFLAECHE ? `${WAFFENNAME[w]} verbessern` : a.name}
                    <div {...ansicht('ort-preis', { fontSize: 11, opacity: 0.8 })}>
                      {OBERFLAECHE && <>{a.name} · Stufe {a.stufe - 1} → {a.stufe}<br /></>}{preis}
                    </div></>
                     : OBERFLAECHE ? `${WAFFENNAME[w]} meisterlich`
                     : `${WAFFENNAME[w]}: meisterlich — mehr geht nicht`}
                </button>
              );
            })}
          </div>
        )}

        {tausche && tausche.length > 0 && beutel && onTausch && (
          <div {...ansicht('of-liste ort-angebote', { display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 })}>
            <div {...ansicht('of-rubrik', { color: GOLD, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' })}>{ort.art === 'zuflucht' ? 'Lernen' : OBERFLAECHE ? 'Angebote' : 'Tausch'}</div>
            {tausche.map(t => {
              // Die Aktionen teilen sich das Datenformat, nicht den Wortlaut.
              const verb = verbFuer(t);
              return (
                <button key={t.id} type="button" disabled={!t.kann} onClick={() => erledige(() => onTausch(t.id))} {...ansicht('of-knopf', {
                  ...AKTION, textAlign: 'left', color: t.kann ? GOLD : NEBENTEXT, cursor: t.kann ? 'pointer' : 'default',
                })}>{OBERFLAECHE && verb}
                  {OBERFLAECHE
                    ? <div className="ort-preis">{t.name ?? liste(t.gibt, false)}</div>
                    : t.name ?? liste(t.gibt, false)}
                  <div {...ansicht('ort-preis', { fontSize: 11, opacity: 0.8 })}>
                  {t.ruht ? 'Wieder nach der nächsten Rast' : `für ${liste(t.nimmt, true)}`}</div></button>
              );
            })}
          </div>
        )}

        {ort.art === 'zuflucht' && (
          <button type="button" data-ort-fokus="anfang" onClick={() => onRasten()} {...ansicht('of-knopf ort-rasten', {
            ...AKTION, width: '100%', fontSize: 14, color: GOLD, background: '#ae8b4416',
          })}>Rasten</button>
        )}
        {OBERFLAECHE && ort.art === 'zuflucht' && (
          <>
            <button type="button" className="of-knopf ort-rasten" onClick={() => onRasten('morgen')}>Bis Morgen warten</button>
            <button type="button" className="of-knopf ort-rasten" onClick={() => onRasten('abend')}>Bis Abend warten</button>
            <div className="ort-detail">{FLASCHE_AN ? 'Füllt Leben und Sudflasche.' : 'Füllt Leben.'} Speichert den Spielstand.</div>
          </>
        )}

        {spind && (
          <div {...ansicht('ort-spind', { marginTop: 16, color: NEBENTEXT, fontSize: 13, lineHeight: 1.6 })}>
            <div>{spind.text}</div>
            {spind.aktion && onSpindOeffnen && (
              <button type="button" onClick={() => erledige(onSpindOeffnen)} {...ansicht('of-knopf', {
                ...AKTION, marginTop: 8, color: GOLD,
              })}>{spind.aktion}</button>
            )}
          </div>
        )}

        {ort.art === 'bewohner' && !(ort.schmied && onUmbau && !auftraege.length) && (
          auftraege.length === 0 ? (
            <div {...ansicht('ort-detail', { color: NEBENTEXT, fontSize: 12, fontStyle: 'italic' })}>
              {OBERFLAECHE ? 'Keine Aufträge.' : 'Nichts weiter. Kommen Sie wieder, wenn Sie mehr gesehen haben.'}
            </div>
          ) : (
            <div {...ansicht('of-liste ort-auftraege', { display: 'flex', flexDirection: 'column', gap: 10 })}>
              {auftraege.map(({ auftrag: a, lage, fortschritt }) => (
                <div key={a.id} {...ansicht('ort-auftrag', {
                  borderTop: `1px solid ${LINIE}`, padding: '10px 0 2px',
                })}>
                  <div {...ansicht('of-rubrik', {
                    color: lage === 'erfuellt' ? GOLD : TEXT,
                    fontSize: 13, fontWeight: 600, marginBottom: 4,
                  })}>{a.titel}</div>

                  {/* Der Auftragstext steht nur, solange man ihn braucht. Wer den
                      Auftrag laufen hat, will die Zahl sehen, nicht die Erzählung. */}
                  {lage === 'offen' && (
                    <div {...ansicht('ort-detail', { color: NEBENTEXT, fontSize: 12, lineHeight: 1.55, marginBottom: 8 })}>
                      {a.text}
                    </div>
                  )}

                  <div {...ansicht('ort-ziel', {
                    fontFamily: 'ui-monospace, monospace', fontSize: 11,
                    color: fortschritt.erfuellt ? GOLD : NEBENTEXT, marginBottom: 8,
                  })}>{zielText(a.ziel, fortschritt, a.zielsatz, OBERFLAECHE ? KREATUREN : undefined)}</div>

                  {lage === 'offen' && (
                    <button onClick={() => erledige(() => onAnnehmen(a.id))} {...ansicht('of-knopf', AKTION)}>Annehmen</button>
                  )}
                  {lage === 'erfuellt' && (
                    <button onClick={() => erledige(() => onAbholen(a.id))} {...ansicht('of-knopf', {
                      ...AKTION, color: GOLD, background: '#ae8b4416',
                    })}>Abschließen</button>
                  )}
                  {lage === 'angenommen' && (
                    <div {...ansicht('ort-detail', { color: NEBENTEXT, fontSize: 11 })}>läuft</div>
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {OBERFLAECHE && brett}
        {OBERFLAECHE ? (
          <Ortsfuss ref={schliessen} pad={pad} onSchliessen={onSchliessen} />
        ) : (
          <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: NEBENTEXT, fontSize: 11 }}>{pad ? PAD_WAHL : 'Tab / Steuerkreuz wählen · Eingabe / Pad A bestätigen'}</span>
            <button ref={schliessen} type="button" onClick={onSchliessen} style={AKTION}>{pad ? 'B schließen' : ort.schmied && onUmbau ? 'Schließen (Esc / Start)' : 'Schließen · Esc / Start'}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Vorschau({ zeilen }: { zeilen: ReturnType<typeof werkvergleich> }) {
  const balken = (wert: number, maximum: number, farbe: string) =>
    <div style={{ background: farbe, width: `${100 * wert / maximum}%`, height: 4 }} />;
  return <table style={{ width: '100%', textAlign: 'right', fontVariantNumeric: 'tabular-nums', lineHeight: 1.65 }}>
    <thead><tr style={{ fontSize: 12 }}>
      <th scope="col" style={{ textAlign: 'left' }}>Erster leichter Schlag</th>
      <th scope="col" style={{ color: NEBENTEXT }}>Vorher</th>
      <th aria-hidden="true" style={{ width: '25%' }} />
      <th scope="col" style={{ color: GOLD }}>Nachher</th>
    </tr></thead>
    <tbody>{zeilen.map(({ name, vorher, nachher, einheit }) => {
      const maximum = Math.max(vorher, nachher);
      return <tr key={name}>
        <th scope="row" style={{ textAlign: 'left', fontWeight: 400 }}>{name}</th>
        <td style={{ color: NEBENTEXT }}>{vorher} {einheit}</td>
        <td aria-hidden="true" style={{ padding: '0 6px' }}>
          <div style={{ background: LINIE, display: 'grid', gap: 2 }}>
            {balken(vorher, maximum, NEBENTEXT)}
            {balken(nachher, maximum, GOLD)}
          </div>
        </td>
        <td style={{ color: GOLD }}>{nachher} {einheit}</td>
      </tr>;
    })}</tbody>
  </table>;
}

/** Was der Umbau kostet, was davon im Beutel liegt und wo der Rest zu finden ist. */
function Umbaupreis({ angebot, beutel }: { angebot: Umbau; beutel: Record<string, number> }) {
  const fund: Record<string, string> = baukasten().werkstatt.fundhinweis;
  return <div style={{ margin: '12px 0', lineHeight: 1.55 }}>
    {Object.keys(angebot.preis).length === 0 && 'Kein Material nötig'}
    {Object.entries(angebot.preis).map(([id, n]) => {
      const bestand = beutel[id] ?? 0;
      return <div key={id}>
        {GEGENSTAENDE.get(id)?.name ?? id} ×{n} (Beutel {bestand})
        {bestand < n && <div style={{ color: NEBENTEXT, fontSize: 12 }}>{fund[id]}</div>}
      </div>;
    })}
  </div>;
}

function Werkstatt({ stufen, beutel, fehlt, onUmbau }: {
  stufen: WaffenStufen; beutel: Record<string, number>; fehlt?: readonly string[]; onUmbau: (auftrag: Umbau) => void;
}) {
  const [art, setArt] = useState<typeof FAMILIEN[number]>('klinge');
  const aktiv = useRef<HTMLButtonElement>(null);
  const [wahl, setWahl] = useState<Umbau | undefined>(() =>
    arbeiten(stufen, art).find(a => a.stufe > werkstueck(stufen, art).bezahlt));
  const k = baukasten(), f = k.familien[art], jetzt = werkstueck(stufen, art);
  const optionen = arbeiten(stufen, art);
  const angebot = optionen.find(a => a.name === wahl?.name && a.waffe === wahl.waffe);
  const kann = angebot && bezahlbar(angebot, beutel);
  const taste = (aktiv: boolean) => ({ ...AKTION, color: aktiv ? GOLD : TEXT, borderColor: aktiv ? GOLD : LINIE });
  const titel = (['kopf', 'schaft'] as const).map(ort => f[ort].find(t => t.id === jetzt[ort])!.name).join(', ');
  return <section aria-label="Waffen umbauen" style={{ color: TEXT, fontSize: 13, marginBottom: 16 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {FAMILIEN.filter(w => !fehlt?.includes(w)).map(w =>
        <button type="button" key={w} ref={art === w ? aktiv : undefined} aria-pressed={art === w} style={taste(art === w)}
          onClick={() => { setWahl(undefined); setArt(w); }}>{WAFFENNAME[w]}</button>)}
    </div>
    <p role="status">{titel}<br />{k.werkstatt.stufen[jetzt.aktiv].name} (Stufe {jetzt.aktiv})</p>
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {optionen.map(a => <button key={a.name} type="button" aria-pressed={a === angebot} style={taste(a === angebot)}
        onClick={() => setWahl(a)}>{a.name}
        <small style={{ display: 'block', color: NEBENTEXT }}>Stufe {a.stufe}</small>
      </button>)}
    </div>
    {angebot && <div aria-live="polite">
      <p style={{ lineHeight: 1.5 }}>„{angebot.text}“</p>
      <Vorschau zeilen={werkvergleich(art, jetzt, angebot.danach)} />
      <Umbaupreis angebot={angebot} beutel={beutel} />
      <button type="button" style={taste(!!kann)} disabled={!kann}
        onClick={() => { aktiv.current?.focus(); onUmbau(angebot); setWahl(undefined); }}>{kann ? 'Umbauen' : 'Material fehlt'}</button>
    </div>}
  </section>;
}
