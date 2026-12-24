import type { Wanderfigur } from '../data/schema.js';
import { notizbuch } from '../spiel/notizbuch.js';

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
