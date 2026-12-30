import { useState, type ReactNode } from 'react';
import { Heftbild } from './Heftbild.js';
import type { Auftrag, Fragment, Ort, Wanderfigur } from '../data/schema.js';
import { notizbuch, type Notiz } from '../spiel/notizbuch.js';

interface Gespraech {
  kennung: string;
  ort?: string;
  text: string;
}

export function HeftGespraeche({ orte, figuren }: {
  orte: readonly string[];
  figuren: readonly Wanderfigur[];
}) {
  const notizen = notizbuch(
    { orte, fragmente: [], auftraege: {} },
    { figuren, fragmente: [], orte: [], auftraege: [] },
  );
  const gruppen = new Map<string, { name: string; gespraeche: Gespraech[] }>();
  for (const { station, quelle, wo, text } of notizen) {
    if (!station) continue;
    const gruppe = gruppen.get(station.figur) ?? { name: quelle, gespraeche: [] };
    gruppe.gespraeche.push({ kennung: `${station.nummer}${station.danach ? 'n' : ''}`, ort: wo, text });
    gruppen.set(station.figur, gruppe);
  }
  if (!gruppen.size) return null;

  return (
    <section aria-labelledby="heft-gespraeche-titel" style={{ display: 'grid', gap: 6, marginBlockStart: 12 }}>
      <h2 id="heft-gespraeche-titel" className="feldbuch-lesetitel">Gehörte Gespräche</h2>
      {[...gruppen].map(([id, { name, gespraeche }]) => (
        <details key={id} style={{ border: '1px solid var(--kante)', borderRadius: 8, padding: '7px 9px' }}>
          <summary tabIndex={0}>{name}</summary>
          {gespraeche.map(({ kennung, ort, text }) => (
            <div key={kennung} style={{ marginBlockStart: 8 }}>
              <p style={{ margin: 0, color: 'var(--matt)' }}>{ort}</p>
              <p className="feldbuch-hefttext">{text}</p>
            </div>
          ))}
        </details>
      ))}
    </section>
  );
}

/** Eine Person kann mehrere Aufträge und Gesprächsorte haben. Nur bekannte Einträge zeigen. */
export function OffenesHeft({ orte, figuren, ortsdaten, auftraege, auftragsdaten, funde, anzahl, herkunft }: {
  orte: readonly string[];
  figuren: readonly Wanderfigur[];
  ortsdaten: readonly Ort[];
  auftraege: Readonly<Record<string, string>>;
  auftragsdaten: readonly Auftrag[];
  funde: readonly Pick<Fragment, 'id' | 'titel' | 'text'>[];
  anzahl: number;
  herkunft: ReactNode;
}) {
  const [wahl, waehle] = useState(0);
  const bekannt = notizbuch({ orte, auftraege, fragmente: [] },
    { figuren, orte: ortsdaten, auftraege: auftragsdaten, fragmente: [] });
  const personen = new Map<string, Notiz[]>();
  for (const n of bekannt) {
    if (n.art !== 'gesagt') continue;
    const eintraege = personen.get(n.quelle) ?? [];
    eintraege.push(n);
    personen.set(n.quelle, eintraege);
  }
  const reihe = [...personen, ['Fundstücke', []] as const, ['Modellquellen', []] as const];
  const [name, notizen] = reihe[wahl] ?? reihe[0];
  const fundseite = wahl === personen.size;
  return <div className="of-heft">
    <nav className="of-liste" aria-label="Einträge" data-menue-scrollziel="liste">
      {reihe.map(([titel], i) => <button key={i} type="button" className="of-knopf"
        aria-pressed={i === wahl} onClick={() => waehle(i)}><span>{titel}</span></button>)}
    </nav>
    <Heftbild eintrag={fundseite ? funde.map(f => f.text).join(' ') : notizen.map(n => n.text).join(' ')} />
    <article key={wahl} aria-label={name} data-menue-scrollziel="detail" data-menue-leseziel tabIndex={0}>
      {fundseite ? <>
        <p className="of-rubrik">Fundstücke</p>
        <h2 className="of-titel">{funde.length} von {anzahl}</h2>
        {funde.map(f => <details key={f.id}>
          <summary className="of-knopf" tabIndex={0}>{f.titel}</summary>
          <p>{f.text}</p>
        </details>)}
      </> : wahl > personen.size ? <>
        <h2 className="of-titel">{name}</h2>
        <div className="of-nachweise">{herkunft}</div>
      </> : [...notizen].sort((a,b) => Number(!!b.auftrag) - Number(!!a.auftrag)).map((n,i) =>
        <section key={i}>
          <p className="of-rubrik">{n.auftrag ? 'Auftrag' : 'Gespräch'}</p>
          <h2 className="of-titel">{n.auftrag ?? n.wo ?? n.quelle}</h2>
          <p>{n.text}</p>
          {n.auftrag && <p>{n.erledigt ? 'Abgeholt' : 'Offen'}</p>}
        </section>)}
    </article>
  </div>;
}
