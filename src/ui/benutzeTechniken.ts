/** Anschluss der gelernten Techniken an die Anzeige (D909, `?techniken=1`): einmal je Sekunde Revier und Pflanze. */
import { useEffect, useRef } from 'react';
import { stellenIn } from '../spiel/kraeuter.js';
import { bekanntePflanze, faehrte, faehrtentext, kann } from '../spiel/techniken.js';
import { revierZustaende, type Revierregeln, type Revierwelt } from '../spiel/reviere.js';
import type { Spielstand } from '../spiel/spielstand.js';

export interface Spur { revier?: string; pflanze?: { name: string; x: number; z: number } }
const TAKT_MS = 1000;

export function benutzeTechniken(an: boolean, p: {
  /** Regent der Region: Steht er in `geheilt`, ist die Region geheilt. */
  regent: string; welt: Revierwelt; regeln: Revierregeln; stand: () => Spielstand | null; ort: () => { x: number; z: number } | undefined;
  nachWelt: (ort: [number, number]) => [number, number]; name: (gegenstand: string) => string;
  /** Pflanzen gibt es nur, wo man sie auch pflücken kann. */
  pflanzen: boolean;
}) {
  const jetzt = useRef(p); jetzt.current = p;
  const spur = useRef<Spur>({});
  useEffect(() => {
    if (!an) return;
    let fuer: Spielstand | null = null, zustaende: ReturnType<typeof revierZustaende> | undefined;
    const takt = setInterval(() => {
      const q = jetzt.current, s = q.stand(), o = q.ort();
      if (!s || !o) { spur.current = {}; return; }
      if (s !== fuer) { fuer = s; zustaende = undefined; }
      const f = kann('faehrte', s) ? faehrte(q.welt, q.regeln, s, o.x, o.z, s.geheilt.includes(q.regent), zustaende ??= revierZustaende(q.welt, s)) : null;
      const b = q.pflanzen && kann('sammlerblick', s) ? bekanntePflanze(stellenIn(s.region, q.nachWelt), s, o.x, o.z) : null;
      spur.current = { ...(f ? { revier: faehrtentext(f) } : {}), ...(b ? { pflanze: { name: q.name(b.stelle.gegenstand), x: b.stelle.x, z: b.stelle.z } } : {}) };
    }, TAKT_MS);
    return () => clearInterval(takt);
  }, [an]);
  return spur;
}
