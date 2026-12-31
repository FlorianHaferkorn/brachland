/** Anschluss an die Zeile unter der Witterung, einmal je Sekunde: Revier und Pflanze (D909, `?techniken=1`), Bündel (D911, `?buendel=1`), Fundwaffe (D912). */
import { useEffect, useRef } from 'react';
import { naechstesBuendel } from '../spiel/buendel.js';
import { stellenIn } from '../spiel/kraeuter.js';
import { waffeInDerNaehe } from '../spiel/fundwaffen.js';
import { bekanntePflanze, faehrte, faehrtentext, kann } from '../spiel/techniken.js';
import { revierZustaende, type Revierregeln, type Revierwelt } from '../spiel/reviere.js';
import type { Spielstand } from '../spiel/spielstand.js';

export interface Spur { revier?: string; /** Wohin der Pfeil zeigt. */ ziel?: { name: string; x: number; z: number } }
/** So weit weiß man noch, wo man gefallen ist. */
const BUENDEL_BIS = 400;
/** So weit fällt eine Waffe auf, die irgendwo lehnt. */
const WAFFE_BIS = 25;
const TAKT_MS = 1000;

export function benutzeTechniken(an: boolean, p: {
  /** Regent der Region: Steht er in `geheilt`, ist die Region geheilt. */
  regent: string; welt: Revierwelt; regeln: Revierregeln; stand: () => Spielstand | null; ort: () => { x: number; z: number } | undefined;
  nachWelt: (ort: [number, number]) => [number, number]; name: (gegenstand: string) => string;
  /** Pflanzen gibt es nur, wo man sie auch pflücken kann. */
  pflanzen: boolean;
  techniken: boolean; buendel: boolean; fundwaffen: boolean;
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
      const f = q.techniken && kann('faehrte', s) ? faehrte(q.welt, q.regeln, s, o.x, o.z, s.geheilt.includes(q.regent), zustaende ??= revierZustaende(q.welt, s)) : null;
      const d = q.buendel ? naechstesBuendel(s, { region: s.region, x: o.x, z: o.z }, BUENDEL_BIS)?.buendel : undefined;
      const w = q.fundwaffen ? waffeInDerNaehe(s, s.region, o, q.nachWelt, WAFFE_BIS) : null;
      const b = !d && !w && q.techniken && q.pflanzen && kann('sammlerblick', s) ? bekanntePflanze(stellenIn(s.region, q.nachWelt), s, o.x, o.z) : null;
      spur.current = { ...(f ? { revier: faehrtentext(f) } : {}), ...(w ? { ziel: { name: q.name(w.gegenstand), x: w.x, z: w.z } } : d ? { ziel: { name: 'Dein Bündel', x: d.x, z: d.z } } : b ? { ziel: { name: q.name(b.stelle.gegenstand), x: b.stelle.x, z: b.stelle.z } } : {}) };
    }, TAKT_MS);
    return () => clearInterval(takt);
  }, [an]);
  return spur;
}
