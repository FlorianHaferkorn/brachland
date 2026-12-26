/** Anschluss der Kräuter an die Welt (D907, Vorgabe seit D1363): meldet die Stelle in Griffweite und lässt den Schluck wirken. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { naechsteStelle, type Stelle } from '../spiel/kraeuter.js';
import { krautwirkung, type Krautwirkung } from '../spiel/sudflasche.js';
import type { Spielstand } from '../spiel/spielstand.js';

const TAKT_MS = 200;

export function benutzeKraeuter(an: boolean, p: {
  stellen: readonly Stelle[]; ort: () => { x: number; z: number } | undefined; stand: () => Spielstand | null;
  /** Läuft die Zeit? Im Menü und bei offenen Fenstern steht sie, im Kampf läuft sie. */
  laeuft: () => boolean;
  /** Anteil am vollen Leben, außerhalb des Kampfs. Im Kampf heilt `kampf/echtzeit.ts` nach. */
  heile: (anteil: number) => void; imKampf: () => boolean;
}) {
  const jetzt = useRef(p); jetzt.current = p;
  const lauf = useRef<{ w: Krautwirkung; seit: number } | null>(null);
  const [nah, setNah] = useState<Stelle | null>(null);
  const [wirkt, setWirkt] = useState<Krautwirkung | null>(null);
  /** Ein Schluck mit Kräutern: Die Wirkung beginnt von vorn. */
  const trinke = useCallback((kraut: readonly string[] | undefined) => {
    const w = krautwirkung(kraut);
    if (!w) return;
    lauf.current = { w, seit: 0 };
    setWirkt(w);
  }, []);
  useEffect(() => {
    if (!an) return;
    let vor = performance.now();
    const takt = setInterval(() => {
      const nun = performance.now(), dt = Math.min(2, (nun - vor) / 1000), q = jetzt.current, l = lauf.current;
      vor = nun;
      if (l && q.laeuft()) {
        const alt = l.seit;
        l.seit += dt;
        if (l.w.nachheilung && alt < l.w.nachheilungS && !q.imKampf()) q.heile(l.w.nachheilung * (Math.min(l.seit, l.w.nachheilungS) - alt) / l.w.nachheilungS);
        if (l.seit >= l.w.dauerS) { lauf.current = null; setWirkt(null); }
      }
      const s = q.stand(), o = q.ort(), neu = s && o ? naechsteStelle(q.stellen, o.x, o.z, s) : null;
      setNah(alt => alt?.id === neu?.id ? alt : neu);
    }, TAKT_MS);
    return () => clearInterval(takt);
  }, [an]);
  return { nah, wirkt, trinke };
}
