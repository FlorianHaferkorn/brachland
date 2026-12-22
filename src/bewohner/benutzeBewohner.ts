/**
 * BRACHLAND — Bewohner im Spiel (D864), hinter `?bewohner=1` (oder `?stueck=1`), Vorgabe aus
 *
 * Der einzige Anschluss für `main.tsx`: Uhr, Tagesgänge, Gespräch und Bemerkungen. Die Regeln liegen in den anderen
 * Dateien dieses Ordners, die Texte in `content/`. Ohne Schalter bleibt alles beim Alten und der Spielstand unberührt.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AUFTRAEGE, BEWOHNER, GESPRAECHE, ORTE, STUECK } from '../data/inhalte.js';
import type { Fassung, Gespraechsantwort } from '../data/schema.js';
import { lage as auftragslage, type Taten } from '../spiel/auftraege.js';
import { getrunken, gibAb, schuetteAus, wasserlage } from '../spiel/eimer.js';
import type { Spielstand } from '../spiel/spielstand.js';
import type { Augenblick } from './bedingungen.js';
import { bemerkung } from './bemerkungen.js';
import { BEWOHNER_AN, LAGE, Tagesgang } from './gang.js';
import { hoere, mitBewohner, vonBewohner } from './gedaechtnis.js';
import { antworte, beende, beginne, type Gespraechslauf, type Schritt } from './gespraech.js';
import type { Punkt } from './tageslauf.js';
import { Spieluhr } from './uhr.js';

/** Näher als so viele Meter fällt eine Bemerkung; weiter weg hört man sie nicht. */
const HOERWEITE = 7;
const ANZEIGE_MS = 6500;
/** Aufwachen nach der Rast: in der Dämmerung, wenn die Ersten hinausgehen. */
const MORGEN = 0.26;

/** Eine Uhr je Seite. Sie gehört zum Spielstand, nicht zu einer Ansicht. */
export const UHR = new Spieluhr(MORGEN);

/** Uhrzeit in den Stand, sobald er geschrieben wird. Ohne Schalter kommt er unverändert zurück. */
export const mitUhr = (s: Spielstand): Spielstand =>
  (BEWOHNER_AN ? { ...s, bewohner: { ...s.bewohner, uhr: UHR.stand, je: s.bewohner?.je ?? {} } } : s);

export interface OffenesGespraech { id: string; name: string; lauf: Gespraechslauf }

export function benutzeBewohner(p: {
  stand: Spielstand | null;
  standRef: RefObject<Spielstand | null>;
  taten: Taten;
  region: string;
  meter: ((ll: Punkt) => Punkt) | undefined;
  spieler: RefObject<{ position: { x: number; z: number } } | null>;
  still: boolean;
  sichere: (a: Partial<Spielstand>) => void;
  nimmAuftrag: (id: string) => void;
  holeAuftrag: (id: string) => void;
  onEnde: () => void;
}) {
  const jetzt = useRef(p); jetzt.current = p;
  const [offen, setOffen] = useState<OffenesGespraech | null>(null);
  const offenRef = useRef(offen); offenRef.current = offen;
  const [satz, setSatz] = useState<{ name: string; zeile: Fassung['zeilen'][number] } | null>(null);
  const letzte = useRef(new Map<string, number>());

  const augenblick = useCallback((id: string): Augenblick => {
    const { standRef, taten } = jetzt.current, s = standRef.current;
    const ort = LAGE.figuren.get(id), tag = UHR.jetzt(performance.now()), eimer = STUECK?.eimer;
    return {
      ...(eimer && { wasser: { lage: wasserlage(eimer, s?.eimer), getrunken: getrunken(eimer, s?.eimer, tag) } }),
      welt: { fragmente: s?.fragmente ?? [], regenten: s?.regenten ?? [], geheilt: s?.geheilt ?? [], auftraege: s?.auftraege ?? {},
        besiegt: s?.besiegt ?? [], gereinigt: s?.gereinigt ?? [], begegnungen: s?.begegnungen ?? [] },
      auftrag: a => { const x = AUFTRAEGE.find(y => y.id === a); return x && s ? auftragslage(x, s.auftraege, taten) : 'gesperrt'; },
      gedaechtnis: vonBewohner(s?.bewohner, id), andere: x => vonBewohner(standRef.current?.bewohner, x),
      tag, jetztMs: Date.now(), waffe: LAGE.waffe, tut: ort?.tut ?? 'stehen', platz: ort?.platz,
    };
  }, []);

  const schreibe = useCallback((id: string, s: Schritt) => {
    const { standRef, sichere, nimmAuftrag, holeAuftrag } = jetzt.current;
    sichere({ bewohner: mitBewohner(standRef.current?.bewohner, UHR.stand, id, s.gedaechtnis) });
    for (const w of s.wirkungen) {
      if (w.art === 'gib') {
        const beutel = { ...standRef.current?.beutel };
        beutel[w.gegenstand] = (beutel[w.gegenstand] ?? 0) + w.anzahl;
        sichere({ beutel });
      } else if (w.art === 'wasser') {
        const e = standRef.current?.eimer;
        if (STUECK?.eimer && e) sichere({ eimer: w.tat === 'abgeben' ? gibAb(STUECK.eimer, e, UHR.stand) : schuetteAus(e, UHR.stand) });
      } else if (w.tat === 'annehmen') nimmAuftrag(w.auftrag);
      else if (w.tat === 'beenden') sichere({ auftraege: { ...standRef.current?.auftraege, [w.auftrag]: 'abgeholt' } });
      else if (standRef.current?.auftraege[w.auftrag] !== 'abgeholt') holeAuftrag(w.auftrag);
    }
  }, []);
  /** Das Gedächtnis läuft im Fenster mit; der Stand im Zustand von React kommt erst ein Bild später nach. */
  const setze = useCallback((id: string, name: string, s: Schritt) => {
    schreibe(id, s);
    const neu = s.lauf ? { id, name, lauf: s.lauf } : null;
    offenRef.current = neu;
    LAGE.gespraech = neu && id;
    setOffen(neu);
    if (!neu) jetzt.current.onEnde();
  }, [schreibe]);

  /** Ansprechen. Falsch, wenn dieser Ort kein Gespräch hat — dann gilt das alte Ortsfenster. */
  const sprichAn = useCallback((id: string): boolean => {
    const d = BEWOHNER_AN ? GESPRAECHE.get(BEWOHNER.get(id)?.gespraech ?? '') : undefined;
    if (!d) return false;
    setSatz(null);
    setze(id, ORTE.get(BEWOHNER.get(id)!.ort)?.name ?? id, beginne(d, augenblick(id)));
    return true;
  }, [augenblick, setze]);
  const waehle = useCallback((wahl: Gespraechsantwort) => {
    const o = offenRef.current, d = o && GESPRAECHE.get(BEWOHNER.get(o.id)?.gespraech ?? '');
    if (o && d) setze(o.id, o.name, antworte(d, wahl, { ...augenblick(o.id), gedaechtnis: o.lauf.gedaechtnis }));
  }, [augenblick, setze]);
  /** Weggehen ist immer möglich und gilt als Antwort (ADR-0022). */
  const schliesse = useCallback(() => {
    const o = offenRef.current;
    if (!o) return;
    schreibe(o.id, beende({ ...augenblick(o.id), gedaechtnis: o.lauf.gedaechtnis }));
    offenRef.current = null; LAGE.gespraech = null;
    setOffen(null);
  }, [augenblick, schreibe]);

  const gaenge = useMemo(() => {
    const m = new Map<string, Tagesgang>();
    if (BEWOHNER_AN && p.meter) for (const b of BEWOHNER.values()) {
      if (b.ablaeufe.length && ORTE.get(b.ort)?.region === p.region) m.set(b.ort, new Tagesgang(b, UHR, p.meter, () => augenblick(b.id)));
    }
    return m;
  }, [p.meter, p.region, augenblick]);

  useEffect(() => {
    if (!BEWOHNER_AN || p.still || !p.stand) return;
    const uhr = window.setInterval(() => {
      const s = jetzt.current.spieler.current?.position;
      if (!s || offenRef.current || document.hidden) return;
      let naechster: string | undefined, beste = HOERWEITE;
      for (const [id, f] of LAGE.figuren) {
        const d = Math.hypot(f.x - s.x, f.z - s.z);
        if (d < beste && BEWOHNER.has(id)) { naechster = id; beste = d; }
      }
      if (!naechster) return;
      const b = BEWOHNER.get(naechster)!, a = augenblick(naechster), f = bemerkung(b, a, letzte.current.get(naechster));
      if (!f) return;
      letzte.current.set(naechster, a.tag);
      jetzt.current.sichere({ bewohner: mitBewohner(jetzt.current.standRef.current?.bewohner, UHR.stand, naechster, hoere(a.gedaechtnis, f, a.tag)) });
      setSatz({ name: ORTE.get(b.ort)?.name ?? naechster, zeile: f.zeilen[0] });
    }, 1000);
    return () => window.clearInterval(uhr);
  }, [p.still, !p.stand, augenblick]);
  useEffect(() => {
    if (!satz) return;
    const t = window.setTimeout(() => setSatz(null), ANZEIGE_MS);
    return () => window.clearTimeout(t);
  }, [satz]);

  return { offen, satz, sprichAn, waehle, schliesse, gaenge };
}

/** Nach dem Laden: Uhr aus dem Stand. Gibt die Tageszeit zurück. */
export function stelleUhr(s: Spielstand): number {
  UHR.stelle(s.bewohner?.uhr ?? MORGEN);
  return UHR.tageszeit;
}
/** Nach der Rast ist es Morgen. */
export function schlafe(): number {
  UHR.stelleTageszeit(MORGEN);
  return UHR.tageszeit;
}
