import { OBERFLAECHE } from './oberflaeche.js';
/** BRACHLAND — Karte, Beutel und Fundstücke des Brachgängers. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Wegtext } from '../spiel/oental-wegtext.js';
import type { Weltdaten } from '../world/osm.js';
// Im Bündel, nicht per fetch: Die Nennung muss auch im Flugmodus da sein, und
// `herkunft.json` liegt nicht im Precache (nur js/css/html/glb, D82).
import HERKUNFT from '../../public/herkunft.json';
import { AUFTRAEGE, GEGENSTAENDE, FRAGMENTE, FUNDTEXTE, ORTE, REGIONEN, REVIERWELT, WANDERFIGUREN, nachMetern, regionsMasse }
  from '../data/inhalte.js';
import { KARTENABSTAND, kartenlayout,
  zeichneKarte, zeichneMarken, type Kartenmarke } from './karte.js';
import { Wanderkarte } from './Wanderkarte.js';
import { kartenwissen, wissenslegende, zeichneKartenwissen } from './kartenwissen.js';
import { aktiverPlatz, plaetze, plaetzeMitVorschau } from '../spiel/spielstand.js';
import { INNENABSTAND, MENUEFARBE as FARBE, MenueRahmen, type Reiter } from './MenueRahmen.js';
import type { LeerenPlatzStarten, PlatzFortsetzen, SpielstandAktionen } from './MenueUnterseiten.js';
import { BeutelReiter, type Heilmittelgriff, type Kleidungsgriff, type Krautgriff } from './MenueBeutel.js';
import { HeftGespraeche, OffenesHeft } from './HeftGespraeche.js';
import { fahlmoosWegtext } from '../spiel/fahlmoos-wegtext.js';

export type { Reiter } from './MenueRahmen.js';

export interface MenueProps {
  welt: Weltdaten;
  /** Geladene Spielregion. Bei Messadressen gibt es keine Wegbeschreibung. */
  region?: string;
  wegtext?: Wegtext;
  beutel: Record<string, number>;
  heilmittel?: Heilmittelgriff;
  kleidung?: Kleidungsgriff;
  kraut?: Krautgriff;
  /** Gelesene Fundstücke — die Leseliste. */
  fragmente: string[];
  besuchteOrte: string[];
  auftraege?: Readonly<Record<string, string>>;
  /** Weltposition des Spielers. */
  spieler: [number, number];
  /** Verfolgtes Auftragsziel, falls eines gesetzt ist. */
  ziel?: { x: number; z: number; name: string };
  onSchliessen: () => void;
  /** Der Spielschalter besitzt die Menütaste und setzt den Rückgabefokus. */
  schalterImSpiel?: boolean;
  /** D1282: im Kampf nur Pause und Einstellungen. */
  nurPause?: boolean;
  /** Charakter-Editor öffnen (D175). */
  onFigur?: () => void;
  /** D355: Richtungskampf (vier Linien) an oder aus. */
  richtung?: boolean;
  onRichtung?: (an: boolean) => void;
  spielstandAktionen?: SpielstandAktionen;
  /** Prüft den Zielplatz und veranlasst bei Erfolg die Navigation. */
  onPlatzFortsetzen?: PlatzFortsetzen;
  /** Startet ausschließlich auf einem erneut als leer geprüften anderen Platz. */
  onLeerenPlatzStarten?: LeerenPlatzStarten;
}

export function Menue(p: MenueProps) {
  const [auswahl, setAuswahl] = useState<string>();
  function inhalt(reiter: Reiter) {
    if (reiter === 'karte') return <KartenReiter {...p} />;
    if (reiter === 'beutel') return <BeutelReiter beutel={p.beutel} gegenstaende={GEGENSTAENDE} auswahl={auswahl} onAuswahl={setAuswahl} heilmittel={p.heilmittel} kleidung={p.kleidung} kraut={p.kraut} />;
    return <Heft {...p} />;
  }

  return <MenueRahmen onSchliessen={p.onSchliessen} schalterImSpiel={p.schalterImSpiel} nurPause={p.nurPause}
    onFigur={p.onFigur} richtung={p.richtung} onRichtung={p.onRichtung} spielstandAktionen={p.spielstandAktionen}
    onPlatzFortsetzen={p.onPlatzFortsetzen} onLeerenPlatzStarten={p.onLeerenPlatzStarten}
    aktiverPlatz={aktiverPlatz} ladePlaetze={OBERFLAECHE ? plaetzeMitVorschau : plaetze}
    aktuelleRegion={p.region ? REGIONEN.get(p.region)?.name : undefined} regionname={id => REGIONEN.get(id)?.name ?? id} kinder={inhalt} />;
}

// ------------------------------------------------------------------ Karte

function KartenReiter(p: MenueProps) {
  // Auch bei einer Messadresse ohne Wegtext bleiben fremde Regionen außerhalb des Blatts.
  const region = p.region ?? (OBERFLAECHE
    ? [...REGIONEN.values()].find(r => r.bbox.every((v, i) => v === p.welt.bbox[i]))?.id : undefined);
  const marken = useMemo<Kartenmarke[]>(() => {
    const m: Kartenmarke[] = [];
    // Nur **besuchte** Orte und **gelesene** Fundstücke. Eine Karte, die alles
    // verrät, ersetzt das Suchen; eine, die nichts zeigt, ersetzt gar nichts.
    for (const id of p.besuchteOrte) {
      const o = ORTE.get(id);
      if (!o || (region && o.region !== region)) continue;
      const [x, z] = nachMetern(o.ort, p.welt.bbox);
      m.push({ x, z, art: o.art === 'zuflucht' ? 'zuflucht' : 'ort', name: o.name });
    }
    for (const id of p.fragmente) {
      const f = FRAGMENTE.get(id);
      if (!f || (region && f.region !== region)) continue;
      const [x, z] = nachMetern(f.ort, p.welt.bbox);
      m.push({ x, z, art: 'fund', name: f.titel });
    }
    if (p.ziel) m.push({ x: p.ziel.x, z: p.ziel.z, art: 'ziel', name: p.ziel.name });
    m.push({ x: p.spieler[0], z: p.spieler[1], art: 'spieler' });
    return m;
  }, [p.besuchteOrte, p.fragmente, p.ziel?.x, p.ziel?.z, p.ziel?.name,
    p.spieler[0], p.spieler[1], p.welt.bbox, region]);

  // D916: Flurkarte und Pegelbuch zeichnen ein, was auf ihnen steht.
  const wissen = useMemo(() => kartenwissen(p.beutel, region ? REGIONEN.get(region) : undefined, p.welt.hoeheMin),
    [p.beutel, region, p.welt]);

  const wegtext = p.wegtext ?? fahlmoosWegtext(p.region, p.besuchteOrte);
  if (OBERFLAECHE) return <Wanderkarte welt={p.welt} masse={regionsMasse(p.welt.bbox)} wegtext={wegtext}
    landschaft={region ? REVIERWELT.revierAn(region, p.spieler[0], p.spieler[1])?.name : undefined}
    wissen={wissen} marken={marken}
    fundzahl={[...FRAGMENTE.values()].filter(f => !region || f.region === region).length} />;
  return <Feldkarte welt={p.welt} region={p.region} ziel={p.ziel} wegtext={wegtext} wissen={wissen} marken={marken} />;
}

function Feldkarte(p: Pick<MenueProps, 'welt' | 'region' | 'ziel' | 'wegtext'> & {
  wissen: ReturnType<typeof kartenwissen>; marken: Kartenmarke[];
}) {
  const { wissen, marken, wegtext } = p;
  const canvas = useRef<HTMLCanvasElement>(null);
  const raster = useRef<HTMLDivElement>(null);
  const kartenfuss = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState(() => kartenlayout(320, 320, 0, false));
  const mitText = !!wegtext;
  const { kante, kartenspalte, nebeneinander, textbreite } = layout;
  useLayoutEffect(() => {
    const flaeche = raster.current, fuss = kartenfuss.current;
    const panel = flaeche?.closest<HTMLElement>('[data-menue-inhalt]');
    if (!flaeche || !panel || !fuss) return;
    const messen = () => {
      const neu = kartenlayout(flaeche.clientWidth, panel.clientHeight - 2 * INNENABSTAND, fuss.offsetHeight, mitText);
      setLayout(alt => alt.kante === neu.kante && alt.kartenspalte === neu.kartenspalte
        && alt.nebeneinander === neu.nebeneinander && alt.textbreite === neu.textbreite ? alt : neu);
    };
    messen();
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(flaeche);
    beobachter.observe(panel);
    beobachter.observe(fuss);
    return () => beobachter.disconnect();
  }, [mitText]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(kante * dpr);
    c.width = px; c.height = px;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const { breiteMeter, tiefeMeter } = zeichneKarte(ctx, p.welt, px, regionsMasse(p.welt.bbox));
    zeichneKartenwissen(ctx, p.welt, px, wissen);
    zeichneMarken(ctx, marken, px, breiteMeter, tiefeMeter);
  }, [p.welt, marken, kante, wissen]);

  return (
    <div ref={raster} style={{
      display: 'grid', alignItems: 'start', justifyContent: 'center', gap: mitText ? KARTENABSTAND : 8,
      gridTemplateColumns: nebeneinander ? `${kartenspalte}px ${textbreite}px` : `${kartenspalte}px`,
      gridTemplateAreas: nebeneinander ? '"karte weg"' : mitText ? '"weg" "karte"' : '"karte"',
    }}>
      {wegtext && (
        <section aria-labelledby="karten-wegtext" style={{
          gridArea: 'weg', minWidth: 0, boxSizing: 'border-box', padding: '9px 12px', overflowWrap: 'anywhere',
          background: 'linear-gradient(90deg, #0b130fb8, transparent)', borderTop: `1px solid ${FARBE.rand}`,
          alignSelf: nebeneinander ? 'center' : 'start',
        }}>
          <h2 id="karten-wegtext" aria-describedby="karten-wegbeschreibung" data-menue-leseziel tabIndex={0}
            className="feldbuch-lesetitel" style={{ margin: '0 0 .375rem' }}>{wegtext.titel}</h2>
          <p id="karten-wegbeschreibung" style={{ fontSize: '1rem', lineHeight: 1.55, color: FARBE.text, margin: 0 }}>{wegtext.text}</p>
          {wegtext.proben && (
            <ul aria-label="Reinkulturen am Wehr" style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
              {wegtext.proben.map(probe => (
                <li key={probe.name} data-menue-leseziel tabIndex={0} style={{
                  borderTop: '1px solid ' + FARBE.rand, padding: '5px 0', fontSize: 14, lineHeight: 1.4,
                  color: probe.vorhanden ? '#b9d1a1' : FARBE.text,
                }}>
                  <strong>{probe.name}</strong> · {probe.hinweis}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <div style={{ gridArea: 'karte', display: 'grid', justifyItems: 'center', minWidth: 0 }}>
        <canvas ref={canvas} role="img" aria-label="Regionskarte"
          aria-describedby={p.ziel ? 'karten-lesehinweis karten-auftragsziel' : 'karten-lesehinweis'} data-menue-leseziel tabIndex={0}
          style={{ width: kante, height: kante, border: `1px solid ${FARBE.rand}` }} />
        <div ref={kartenfuss} style={{
          display: 'grid', gap: 8, paddingTop: 8, width: '100%', overflowWrap: 'anywhere',
          textAlign: 'center', minWidth: 0,
        }}>
          <div style={{
            display: 'flex', gap: '6px 12px', flexWrap: 'wrap', justifyContent: 'center',
            fontSize: 12, color: FARBE.text, lineHeight: 1.4,
          }}>
            <Legende farbe="#3fd9a0" text="Sie" />
            <Legende farbe="#7fc8a0" text="Zuflucht" />
            <Legende farbe="#c8a86b" text="Ort" />
            <Legende farbe="#8a93c8" text={`Fundstück (${marken.filter(m => m.art === 'fund').length} von ${[...FRAGMENTE.values()].filter(f => !p.region || f.region === p.region).length})`} />
            {wissenslegende(wissen).map(l => <Legende key={l.text} {...l} />)}
            {p.ziel && <Legende id="karten-auftragsziel" farbe="#e0743f" text={p.ziel.name} lesefokus />}
          </div>
          <div id="karten-lesehinweis" className="feldbuch-kartenhinweis" style={{ fontSize: 11, color: FARBE.text, lineHeight: 1.4 }}>
            Eingezeichnet ist nur, was Sie selbst gefunden haben. Kein Schnellreisen —
            der Weg ist die Region.
          </div>
        </div>
      </div>
    </div>
  );
}

const Legende = ({ id, farbe, text, lesefokus }: { id?: string; farbe: string; text: string; lesefokus?: boolean }) => (
  <span id={id} tabIndex={lesefokus ? 0 : undefined} data-menue-leseziel={lesefokus ? '' : undefined}
    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, maxWidth: '100%', minWidth: 0 }}>
    <span aria-hidden="true" style={{ width: 8, height: 8, flexShrink: 0, borderRadius: 4, background: farbe }} />
    <span style={{ minWidth: 0 }}>{text}</span>
  </span>
);

function Heft(p: MenueProps) {
  if (OBERFLAECHE) return <OffenesHeft orte={p.besuchteOrte} figuren={WANDERFIGUREN}
    ortsdaten={[...ORTE.values()]} auftraege={p.auftraege ?? {}} auftragsdaten={AUFTRAEGE}
    funde={p.fragmente.flatMap(id => FUNDTEXTE.get(id) ?? [])} anzahl={FUNDTEXTE.size}
    herkunft={<Herkunft />} />;
  return (
    <div className="feldbuch-heft">
      <Abschnitt titel={`Fundstücke — ${p.fragmente.length} von ${FUNDTEXTE.size}`}>
        {p.fragmente.length === 0 && <Leer text="Noch nichts gefunden." />}
        {p.fragmente.map(id => {
          const f = FUNDTEXTE.get(id);
          if (!f) return null;
          return (
            <details key={id} style={{
              border: `1px solid ${FARBE.rand}`, borderRadius: 8,
              padding: '7px 9px', background: FARBE.feld,
            }}>
              <summary>{f.titel}</summary>
              <div className="feldbuch-hefttext">
                {f.text}
              </div>
            </details>
          );
        })}
      </Abschnitt>
      <HeftGespraeche orte={p.besuchteOrte} figuren={WANDERFIGUREN} />
      <Herkunft />
    </div>
  );
}

/** Lizenznachweise stehen offline im Heft bereit. */
function Herkunft() {
  const [offen, setOffen] = useState(OBERFLAECHE);
  const liste: { rolle: string; autor: string; lizenz: string; quelle: string }[] = HERKUNFT;
  return (
    <div style={{ marginTop: 10, borderTop: `1px solid ${FARBE.rand}`, paddingTop: 8 }}>
      {!OBERFLAECHE && <button onClick={() => setOffen(o => !o)} style={{
        background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', minHeight: 36,
        fontSize: '0.875rem', color: FARBE.aus,
      }}>
        {offen ? '▾' : '▸'} Herkunft der Modelle
      </button>}
      {offen && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 6, fontSize: 11, color: FARBE.matt }}>
          {liste.map(e => (
            <div key={e.rolle}>
              <span style={{ color: FARBE.text }}>{e.rolle}</span>{OBERFLAECHE ? ' · ' : ' — '}{e.autor}, {e.lizenz}
              <span style={{ color: FARBE.aus }}> · {e.quelle.split(',')[0]}</span>
            </div>
          ))}
          <div style={{ color: FARBE.aus, marginTop: 4 }}>
            Alle Modelle bearbeitet: Farbe an den Vertex, Leuchtdichte in die Palette, gedreht und genormt.
            Häuser, Pflanzen, Felsen und die Figur sind prozedural (BRACHLAND).
            CC BY 3.0: creativecommons.org/licenses/by/3.0 · CC BY 4.0: creativecommons.org/licenses/by/4.0
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- Bausteine

const Abschnitt = ({ titel, children }: { titel: string; children: React.ReactNode }) => (
  <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <h2 className="feldbuch-lesetitel">{titel}</h2>
    {children}
  </section>
);

const Leer = ({ text }: { text: string }) => (
  <div style={{ fontSize: '0.9375rem', color: FARBE.matt, padding: '4px 0' }}>{text}</div>
);
