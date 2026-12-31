/** D1763: Nur der Raum, ohne Spielwelt, für `raumabgleich.ts aufnahme`. `?stube=<ort>&zeit=<0…1>&einrichtung=1`.
 * D1782: `&wirtsstube=1&blick=weit` hält den weiten Blick an, `blick=fahrt` fährt heran. */
import { createRoot } from 'react-dom/client';
import { Stube } from '../../src/ui/Stube.js';
import { Einblick } from '../../src/ui/einblick.js';
const q = new URLSearchParams(location.search), id = q.get('stube')!;
const ort = await (await fetch(`/content/orte/${id}.json`)).json();
const blick = q.get('blick'), einblick = blick ? new Einblick() : undefined;
einblick?.beginne(0, false);
if (blick === 'weit') einblick!.bereit = () => {};
createRoot(document.getElementById('r')!).render(<Stube ort={ort} tageszeit={Number(q.get('zeit') ?? .79)} kalendertag={0} geheilt={false} spindOffen={id === 'schuppen-nordufer' ? false : undefined} einblick={einblick} />);
