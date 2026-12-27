import { useEffect, useRef, useState } from 'react';
import type { Weltdaten } from '../world/osm.js';
import type { Wegtext } from '../spiel/oental-wegtext.js';
import type { Kartenmarke } from './karte.js';
import { wissenslegende, type Kartenwissen } from './kartenwissen.js';
import { naechsterOrt, aufBlatt, druckpunkt, HOEHE, KANTE, kartenausschnitt } from './kartenausschnitt.js';
import { begangen, TINTE, zeichneWanderkarte } from './kartendruck.js';

interface Blatt {
  welt: Weltdaten;
  masse: { breite: number; tiefe: number };
  wegtext?: Wegtext;
  landschaft?: string;
  wissen: Kartenwissen;
  marken: Kartenmarke[];
  fundzahl: number;
}

// Gleiche Zeichen auf dem Blatt und in der Legende. Keine Blickrichtung aus einer Position ableiten.
const ZEICHEN = {
  spieler: 'M12 4a8 8 0 1 0 .1 0 M12 11v2',
  zuflucht: 'M3 11 12 3 21 11 M6 9v11h12V9 M11 20v-6h3v6',
  ort: 'M11 3C2 4 0 18 10 20C22 23 25 3 11 3L8 4',
  fund: 'M4 5 10 10 20 20 M20 4 11 12 5 19',
  ziel: 'M12 2 22 12 12 22 2 12Z M12 11v2',
  weg: 'M1 15 6 13 9 13 16 10 22 9',
  blatt: 'M1 15 6 13 M11 12 15 11 M19 10 23 9',
  pegel: 'M1 9H23 M1 15H23',
};

function Zeichen({ art }: { art: keyof typeof ZEICHEN }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.7" className={'kartenzeichen ' + art}>
    <path d={ZEICHEN[art]} />
  </svg>;
}

const ART = { ort: 'Bewohner', zuflucht: 'Zuflucht', fund: 'Fundstück', spieler: 'Standort', ziel: 'Auftragsziel' };

export function Wanderkarte({ welt, marken, wissen, landschaft, wegtext, fundzahl, masse }: Blatt) {
  const blatt = useRef<HTMLCanvasElement>(null);
  const { breite, tiefe } = masse;
  const { punkte } = begangen(welt, marken);
  const a = kartenausschnitt(masse, punkte);
  const sichtbar = marken.filter(m => aufBlatt(m, punkte));
  const ziel = sichtbar.find(m => m.art === 'ziel');
  const [wahl, waehle] = useState<number>();
  const spieler = sichtbar.find(m => m.art === 'spieler');
  const naechster = naechsterOrt(sichtbar, spieler);
  const ort = (wahl === undefined ? undefined : sichtbar[wahl]) ?? naechster ?? spieler;
  const name = (m?: Kartenmarke) => m?.art === 'spieler' ? naechster?.name ?? landschaft : m?.name;
  const funde = marken.filter(m => m.art === 'fund').length;
  useEffect(() => {
    const stift = blatt.current?.getContext('2d');
    if (stift) zeichneWanderkarte(stift, welt, { breite, tiefe }, marken, wissen);
  }, [welt, marken, wissen, breite, tiefe]);

  return <div className="wanderkarte">
    <div className="kartenweg">
      <div aria-live="polite">
        <p className="of-rubrik">{ort ? ART[ort.art] : 'Gebiet'}</p>
        <h2 className="of-titel">{name(ort) ?? 'Umgebung'}</h2>
      </div>
      {wegtext && <section aria-labelledby="karten-wegtext">
        <h2 id="karten-wegtext" className="of-rubrik" aria-describedby="karten-wegbeschreibung"
          data-menue-leseziel tabIndex={0}>{wegtext.titel}</h2>
        <p id="karten-wegbeschreibung">{wegtext.text}</p>
        {wegtext.proben && <ul aria-label="Reinkulturen am Wehr">
          {wegtext.proben.map(probe => <li key={probe.name} data-menue-leseziel tabIndex={0}>
            <strong>{probe.name}</strong> · {probe.hinweis}
          </li>)}
        </ul>}
      </section>}
    </div>

    <div className="kartenblatt" style={{ aspectRatio: KANTE / HOEHE }}>
      <canvas ref={blatt} width={KANTE} height={HOEHE} role="img" aria-label="Regionskarte"
        aria-describedby={ziel ? 'karten-lesehinweis karten-auftragsziel' : 'karten-lesehinweis'}
        data-menue-leseziel tabIndex={0} />
      <div className="kartenfalz" aria-hidden="true"><i /><i /><i /><i /></div>
      {sichtbar.map((m, i) => {
        const [x, y] = druckpunkt(a, m);
        return <button type="button" className="kartenmarke" key={i}
          style={{ left: 100 * x / KANTE + '%', top: 100 * y / HOEHE + '%' }}
          aria-label={[ART[m.art], name(m)].filter(Boolean).join(' · ')}
          aria-pressed={ort === m} onClick={() => waehle(i)} onFocus={() => waehle(i)}>
          <Zeichen art={m.art} />
        </button>;
      })}
    </div>

    <div className="kartenlegende">
      <span><Zeichen art="spieler" />Standort</span>
      <span><Zeichen art="weg" />Weg</span>
      <span><Zeichen art="zuflucht" />Zuflucht</span>
      <span><Zeichen art="ort" />Bewohner</span>
      <span><Zeichen art="fund" />Fundstücke ({funde} von {fundzahl})</span>
      {wissenslegende(wissen, TINTE).map(l => <span key={l.text}>
        <Zeichen art={l.farbe === TINTE.blatt ? 'blatt' : 'pegel'} />{l.text}
      </span>)}
      {ziel && <span id="karten-auftragsziel" data-menue-leseziel tabIndex={0}><Zeichen art="ziel" />{ziel.name}</span>}
      <p id="karten-lesehinweis">Eigene Entdeckungen · Weg seit dem Laden</p>
    </div>
  </div>;
}
