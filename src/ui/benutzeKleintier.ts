/** Anschluss der Kleintiere an die Szene (D901, `?kleintiere=1`): sammelt, was sie als nah meldet, und führt den Griff. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { KEINE_ANNAEHERUNG, naehere, type Annaeherung, type Nahtier } from '../spiel/kleintiere.js';

const TAKT_MS = 100;
/** So lange gilt ein Tier noch als nah, wenn die Szene gerade kein Bild liefert. */
const NACHSICHT_S = 0.5;

export function benutzeKleintier(an: boolean, p: {
  spieler: RefObject<{ position: { x: number; z: number } } | null>;
  /** Darf gerade gegriffen werden? Offene Fenster, Kampf und Rast sperren. */
  frei: () => boolean; ladung: () => number; fertig: (tier: Nahtier) => void;
}) {
  const jetzt = useRef(p); jetzt.current = p;
  const gemeldet = useRef<Nahtier | null>(null), lauf = useRef<Annaeherung>(KEINE_ANNAEHERUNG), greift = useRef(false);
  /** Gerade gereinigt: Der neue Stand kommt erst mit dem nächsten Bild in der Szene an. */
  const erledigt = useRef('');
  const [anzeige, setAnzeige] = useState<Annaeherung>(KEINE_ANNAEHERUNG);
  /** Je Bild aus der Szene für jedes Kleintier in Begegnungsnähe. */
  const melde = useCallback((id: string, kreatur: string, x: number, z: number) => {
    const s = jetzt.current.spieler.current?.position;
    if (!s || id === erledigt.current) return;
    const abstand = Math.hypot(x - s.x, z - s.z);
    // Wer schon gehalten wird, bleibt gemeint, auch wenn ein zweites Tier näher kommt.
    const gehalten = lauf.current.lage === 'haelt' ? lauf.current.tier?.id : undefined;
    const bisher = gemeldet.current;
    if (!bisher || id === gehalten || (bisher.id !== gehalten && abstand < bisher.abstand)) gemeldet.current = { id, kreatur, x, z, abstand };
  }, []);
  const greife = useCallback(() => { greift.current = true; }, []);
  useEffect(() => {
    if (!an) return;
    let vor = performance.now(), ort: { x: number; z: number } | null = null, fort = 0;
    const takt = setInterval(() => {
      const nun = performance.now(), dt = Math.min(0.5, (nun - vor) / 1000), s = jetzt.current.spieler.current?.position;
      vor = nun;
      const tempo = s && ort && dt > 0 ? Math.hypot(s.x - ort.x, s.z - ort.z) / dt : 0;
      ort = s ? { x: s.x, z: s.z } : null;
      let tier = jetzt.current.frei() ? gemeldet.current : null;
      gemeldet.current = null;
      // Ein langsames Bild ist noch kein Weggehen: Erst wenn eine Weile nichts kommt, ist das Tier fort.
      if (tier) fort = 0; else if (jetzt.current.frei() && (fort += dt) <= NACHSICHT_S) tier = lauf.current.tier;
      const neu = naehere(lauf.current, tier, tempo, dt, jetzt.current.ladung(), greift.current);
      greift.current = false;
      const alt = lauf.current;
      lauf.current = neu.lage === 'fertig' ? KEINE_ANNAEHERUNG : neu;
      if (neu.lage === 'fertig' && neu.tier) { erledigt.current = neu.tier.id; jetzt.current.fertig(neu.tier); }
      // Nur bei neuer Lage: Der Zustand hängt an der ganzen Oberfläche, zehnmal je Sekunde wäre teuer.
      if (alt.lage !== lauf.current.lage) setAnzeige(lauf.current);
    }, TAKT_MS);
    return () => clearInterval(takt);
  }, [an]);
  return { melde, greife, anzeige };
}
