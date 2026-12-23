/**
 * BRACHLAND — Der volle Eimer im Spiel (D797), nur mit `?stueck=1`
 *
 * Anschluss für `main.tsx`: hält den Eimer je Bild außerhalb von React, sichert ihn in groben Schritten in den Stand und
 * sagt, was die Aktionstaste mit ihm täte. Regeln: `eimertragen.ts`; Bild: `scenes/Eimertraeger.tsx`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { STUECK } from '../data/inhalte.js';
import type { Eimerstand } from '../data/schema.js';
import { schoepfe, type Eimerregeln, type Punkt } from '../spiel/eimer.js';
import { abstellort, eimerangebot, sichernNoetig, tuEimer, type Eimerangebot } from './eimertragen.js';

export interface Eimeranschluss {
  regeln: Eimerregeln;
  lauf: RefObject<Eimerstand | undefined>;
  /** Steckt die Waffe weg, sobald die Hand den Eimer nimmt. */
  waffeWeg: RefObject<boolean>;
  /** Je Bild aus der Szene. `ruht`: Die Figur steht, dann wird auch ein kleiner Rest gesichert. */
  melde: (stand: Eimerstand | undefined, verschuettet: number, ort: Punkt, blick: number, ruht: boolean) => void;
}
export const EIMERWORT: Readonly<Record<Eimerangebot, string>> = { aufnehmen: 'Eimer nehmen', fuellen: 'Eimer füllen', abstellen: 'Eimer abstellen' };

export function benutzeEimer(p: {
  eimer: Eimerstand | undefined; fragmente: readonly string[] | undefined; auftrag: string | undefined;
  meter: ((ll: Punkt) => Punkt) | undefined; hiesig: boolean;
  sichere: (a: { eimer: Eimerstand }) => void; hinweis: (text: string) => void;
}) {
  const regeln = STUECK?.eimer, jetzt = useRef(p); jetzt.current = p;
  const lauf = useRef<Eimerstand | undefined>(p.eimer), gesichert = useRef<Eimerstand | undefined>(p.eimer);
  /** Was dieser Haken selbst geschrieben hat: Kommt es verspätet aus React zurück, ist es kein neuer Stand. */
  const eigene = useRef(new WeakSet<Eimerstand>());
  const waffeWeg = useRef(false), wo = useRef({ ort: [0, 0] as Punkt, blick: 0 }), gewarnt = useRef(false);
  const [angebot, setAngebot] = useState<Eimerangebot | null>(null);
  const becken = useMemo(() => (regeln && p.meter && p.hiesig ? p.meter(regeln.becken) : undefined), [regeln, p.meter, p.hiesig]);

  const setze = useCallback((e: Eimerstand) => {
    eigene.current.add(e); lauf.current = e; gesichert.current = e;
    jetzt.current.sichere({ eimer: e });
  }, []);
  // Von außen: abgegeben, ausgeschüttet oder ein anderer Spielstand.
  useEffect(() => {
    if (p.eimer === gesichert.current || (p.eimer && eigene.current.has(p.eimer))) return;
    lauf.current = p.eimer; gesichert.current = p.eimer;
  }, [p.eimer]);
  // Wer am Becken liest, was dort steht, hat den Eimer gefüllt in der Hand. Ist der Auftrag vorbei, nicht mehr.
  const gelesen = !!STUECK && STUECK.auftrag.ziel.art === 'finde' && !!p.fragmente?.includes(STUECK.auftrag.ziel.fragment);
  useEffect(() => {
    if (!regeln || !becken || !gelesen || lauf.current || p.eimer || p.auftrag !== 'angenommen') return;
    waffeWeg.current = true;
    setze(schoepfe(regeln, undefined, becken, becken)!);
  }, [regeln, becken, gelesen, p.eimer, p.auftrag, setze]);

  const melde = useCallback<Eimeranschluss['melde']>((stand, verschuettet, ort, blick, ruht) => {
    if (!regeln || !becken) return;
    wo.current = { ort, blick }; lauf.current = stand;
    if (stand && (sichernNoetig(gesichert.current, stand) || (ruht && gesichert.current?.fuellung !== stand.fuellung))) setze(stand);
    if (verschuettet > 0 && !gewarnt.current && stand?.wo === 'hand') {
      gewarnt.current = true;
      jetzt.current.hinweis('Es schwappt über. Im Gehen bleibt das Wasser drin.');
    }
    setAngebot(eimerangebot(regeln, stand, ort, becken));
  }, [regeln, becken, setze]);
  const tu = useCallback((was: Eimerangebot) => {
    const e = lauf.current, { ort, blick } = wo.current;
    if (!regeln || !becken || !e || eimerangebot(regeln, e, ort, becken) !== was) return;
    if (was !== 'abstellen') { waffeWeg.current = true; gewarnt.current = false; }
    setze(tuEimer(regeln, e, was, ort, becken, abstellort(ort[0], ort[1], blick)));
  }, [regeln, becken, setze]);
  const anschluss = useMemo<Eimeranschluss | undefined>(() => (regeln && becken ? { regeln, lauf, waffeWeg, melde } : undefined), [regeln, becken, melde]);
  return { anschluss, angebot, tu };
}
