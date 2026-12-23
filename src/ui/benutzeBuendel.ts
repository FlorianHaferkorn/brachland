/** Meldet, ob das eigene Bündel in Griffweite liegt (D911, `?buendel=1`). */
import { useEffect, useRef, useState } from 'react';
import { naechstesBuendel } from '../spiel/buendel.js';
import type { Spielstand } from '../spiel/spielstand.js';

export function benutzeBuendel(an: boolean, stand: () => Spielstand | null, ort: () => { x: number; z: number } | undefined): boolean {
  const jetzt = useRef({ stand, ort }); jetzt.current = { stand, ort };
  const [nah, setNah] = useState(false);
  useEffect(() => {
    if (!an) return;
    const takt = setInterval(() => {
      const s = jetzt.current.stand(), o = jetzt.current.ort();
      setNah(!!s?.buendel?.length && !!o && !!naechstesBuendel(s, { region: s.region, x: o.x, z: o.z }));
    }, 250);
    return () => clearInterval(takt);
  }, [an]);
  return nah;
}
