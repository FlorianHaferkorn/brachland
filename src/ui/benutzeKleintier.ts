/** Anschluss der Kleintiere an die Szene (D901, Vorgabe seit D1363): sammelt, was sie als nah meldet, und führt den Griff. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { KEINE_ANNAEHERUNG, naehere, type Annaeherung, type Nahtier } from '../spiel/kleintiere.js';

const TAKT_MS = 100;
/** So lange gilt ein Tier noch als nah, wenn die Szene gerade kein Bild liefert. */
const NACHSICHT_S = 0.5;
/** Über so viele Millisekunden wird das Tempo gemittelt: Ein einzelnes langsames Bild machte sonst aus Gehen Rennen (D904). */
const TEMPO_MS = 500;
/** Ein Satz über so viele Meter in einem Takt ist ein Versetzen, kein Rennen. */
const VERSETZT_M = 6;

export function benutzeKleintier(an: boolean, p: {
  spieler: RefObject<{ position: { x: number; z: number } } | null>;
  /** Darf gerade gegriffen werden? Offene Fenster, Kampf und Rast sperren. */
  frei: () => boolean; ladung: () => number; fertig: (tier: Nahtier) => void; vertrieben: (tier: Nahtier) => void;
}) {
  const jetzt = useRef(p); jetzt.current = p;
  const gemeldet = useRef<Nahtier | null>(null), lauf = useRef<Annaeherung>(KEINE_ANNAEHERUNG), greift = useRef(false);
  /** Gerade gereinigt oder verscheucht: Der neue Stand kommt erst mit dem nächsten Bild in der Szene an. */
  const erledigt = useRef('');
  const [anzeige, setAnzeige] = useState<Annaeherung>(KEINE_ANNAEHERUNG);
  /** Je Bild aus der Szene für jedes Kleintier in Begegnungsnähe. */
  const melde = useCallback((id: string, kreatur: string, x: number, z: number, auftrag?: Pick<Nahtier, 'jagd' | 'gesund' | 'mutation'>) => {
    const s = jetzt.current.spieler.current?.position;
    if (!s || id === erledigt.current) return;
    const abstand = Math.hypot(x - s.x, z - s.z);
    // Wer schon gehalten wird, bleibt gemeint, auch wenn ein zweites Tier näher kommt.
    const gehalten = lauf.current.lage === 'haelt' ? lauf.current.tier?.id : undefined;
    const bisher = gemeldet.current;
    if (!bisher || id === gehalten || (bisher.id !== gehalten && abstand < bisher.abstand)) gemeldet.current = { id, kreatur, x, z, abstand, ...auftrag };
  }, []);
  const greife = useCallback(() => { greift.current = true; }, []);
  useEffect(() => {
    if (!an) return;
    let vor = performance.now(), fort = 0, spur: { t: number; x: number; z: number }[] = [];
    const takt = setInterval(() => {
      const nun = performance.now(), dt = Math.min(0.5, (nun - vor) / 1000), s = jetzt.current.spieler.current?.position;
      vor = nun;
      const letzte = spur.at(-1);
      if (!s || (letzte && Math.hypot(s.x - letzte.x, s.z - letzte.z) > VERSETZT_M)) spur = [];
      if (s) spur.push({ t: nun, x: s.x, z: s.z });
      // Ein Punkt jenseits des Fensters bleibt, sonst wäre bei sehr langsamen Bildern nichts zu messen.
      while (spur.length > 2 && nun - spur[1].t >= TEMPO_MS) spur.shift();
      const von = spur[0], spanne = von ? (nun - von.t) / 1000 : 0;
      const tempo = s && spanne >= 0.25 ? Math.hypot(s.x - von.x, s.z - von.z) / spanne : 0;
      let tier = jetzt.current.frei() ? gemeldet.current : null;
      gemeldet.current = null;
      // Ein langsames Bild ist noch kein Weggehen: Erst wenn eine Weile nichts kommt, ist das Tier fort.
      if (tier) fort = 0; else if (jetzt.current.frei() && (fort += dt) <= NACHSICHT_S) tier = lauf.current.tier;
      const neu = naehere(lauf.current, tier, tempo, dt, jetzt.current.ladung(), greift.current);
      greift.current = false;
      const alt = lauf.current;
      const ende = neu.lage === 'fertig' || neu.lage === 'vertrieben';
      lauf.current = ende ? KEINE_ANNAEHERUNG : neu;
      if (ende && neu.tier) { erledigt.current = neu.tier.id; jetzt.current[neu.lage as 'fertig' | 'vertrieben'](neu.tier); }
      // Nur bei neuer Lage: Der Zustand hängt an der ganzen Oberfläche, zehnmal je Sekunde wäre teuer.
      if (alt.lage !== lauf.current.lage) setAnzeige(lauf.current);
    }, TAKT_MS);
    return () => clearInterval(takt);
  }, [an]);
  return { melde, greife, anzeige };
}
