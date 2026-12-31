/** D1763: Nur der Raum, ohne Spielwelt, für `raumabgleich.ts aufnahme`. `?stube=<ort>&zeit=<0…1>&einrichtung=1`. */
import { createRoot } from 'react-dom/client';
import { Stube } from '../../src/ui/Stube.js';
const q = new URLSearchParams(location.search), id = q.get('stube')!;
const ort = await (await fetch(`/content/orte/${id}.json`)).json();
createRoot(document.getElementById('r')!).render(<Stube ort={ort} tageszeit={Number(q.get('zeit') ?? .79)} kalendertag={0} geheilt={false} spindOffen={id === 'schuppen-nordufer' ? false : undefined} />);
