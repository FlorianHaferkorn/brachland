/** D821 — Geräusch-Untertitel: eine Zeile unten mittig, nur wenn die Einstellung an ist. */
import { useEffect, useState } from 'react';
import { OBERFLAECHE } from './oberflaeche.js';
import { einstellungen } from '../spiel/einstellungen.js';
import { hoereUntertitel, type Untertitel as Zeile } from '../ton/untertitel.js';

export function Untertitel() {
  const [an, setAn] = useState(() => einstellungen().wert('untertitel') === true);
  const [zeile, setZeile] = useState<Zeile>();
  useEffect(() => einstellungen().abonniere('untertitel', (_, w) => setAn(w === true)), []);
  useEffect(() => (an ? hoereUntertitel(setZeile) : undefined), [an]);
  useEffect(() => {
    if (!zeile) return;
    const t = window.setTimeout(() => setZeile(undefined), 3500);
    return () => window.clearTimeout(t);
  }, [zeile]);
  if (!an || !zeile) return null;
  return (
    <div role="status" className={OBERFLAECHE ? 'brach-untertitel ort-geraeusch' : 'brach-tafel brach-untertitel'}>{zeile.text}</div>
  );
}
