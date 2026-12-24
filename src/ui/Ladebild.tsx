import { useEffect, useState } from 'react';
import { LADEBILD_AN, LADEHINWEIS_AB_MS, bauteile, gelaendeGeladen, ladestand, ladezeit } from '../scenes/ladezeit.js';
import { programmwache } from '../world/programmwache.js';

/** D1067: Dunkle Fläche beim Laden, mit gezähltem Stand. Unter den Anzeigen wie die Ankunftsblende, damit Menüs erreichbar bleiben. */
export function Ladebild() {
  const [bild, setBild] = useState({ offen: false, weg: !LADEBILD_AN, lange: false, ...ladestand(false, bauteile, programmwache) });
  useEffect(() => {
    if (!LADEBILD_AN) return;
    const beginn = performance.now();
    const uhr = setInterval(() => {
      const offen = ladezeit() !== null;
      setBild({ offen, weg: false, lange: performance.now() - beginn > LADEHINWEIS_AB_MS, ...ladestand(gelaendeGeladen(), bauteile, programmwache) });
      if (offen) { clearInterval(uhr); setTimeout(() => setBild(b => ({ ...b, weg: true })), 800); }
    }, 150);
    return () => clearInterval(uhr);
  }, []);
  if (bild.weg) return null;
  return <div data-ladebild role="status" style={{ position: 'fixed', inset: 0, zIndex: 5, pointerEvents: 'none', background: '#0b0f0d', color: '#b9b3a2',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: '14vh', gap: 10, fontSize: 15,
    opacity: bild.offen ? 0 : 1, transition: 'opacity 700ms ease-out' }}>
    <div>{bild.text}{bild.von > 0 && <span style={{ fontVariantNumeric: 'tabular-nums' }}>: {bild.da} von {bild.von}</span>}</div>
    <div style={{ width: 220, height: 2, background: '#b9b3a226' }}>
      <div style={{ width: `${bild.von > 0 ? 100 * bild.da / bild.von : 0}%`, height: 2, background: '#b9b3a2' }} />
    </div>
    <div style={{ fontSize: 13, opacity: bild.lange ? .7 : 0 }}>Beim ersten Start nach einer neuen Fassung dauert das länger.</div>
  </div>;
}
