/**
 * BRACHLAND — Bewohner im Spiel (D864), hinter `?bewohner=1` (oder `?stueck=1`), Vorgabe aus
 *
 * Der einzige Anschluss für `main.tsx`: Uhr, Tagesgänge, Gespräch und Bemerkungen. Die Regeln liegen in den anderen
 * Dateien dieses Ordners, die Texte in `content/`. Ohne Schalter bleibt alles beim Alten und der Spielstand unberührt.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AUFTRAEGE, BEWOHNER, GESPRAECHE, ORTE, STUECK } from '../data/inhalte.js';
import type { Fassung, Gespraechsantwort } from '../data/schema.js';
import { WETTERWERTE } from '../engine/wetter.js';
import { WETTER_AN } from '../spiel/region.js';
import { WETTER } from '../spiel/wetter.js';
import { lage as auftragslage, werteZiel, type Taten } from '../spiel/auftraege.js';
import { getrunken, schuetteAus, stelleHin, wasserlage, weichtVor } from '../spiel/eimer.js';
import { erwartetSpieler, stehtBeimWolf, stueckausgang, uebergabeziel, wolfUnterwegs, wolfWeichtVor, type Muldenstand } from '../spiel/stueck.js';
import type { Spielstand } from '../spiel/spielstand.js';
import type { Augenblick } from './bedingungen.js';
import { bemerkung } from './bemerkungen.js';
import { Abendgang, baueGeleitgang, Standgang } from './fuehrung.js';
import { BEWOHNER_AN, LAGE, Tagesgang, type Gang } from './gang.js';
import { hoere, merke, mitBewohner, vonBewohner } from './gedaechtnis.js';
import { antworte, beende, beginne, hatAnliegen, type Gespraechslauf, type Schritt } from './gespraech.js';
import { platzwechsel } from './nachlauf.js';
import { letzterAbendweg, type Aufenthalt, type Punkt } from './tageslauf.js';
import { Spieluhr } from './uhr.js';
import { OBERFLAECHE } from '../ui/oberflaeche.js';

/** Näher als so viele Meter fällt eine Bemerkung; weiter weg hört man sie nicht. */
const HOERWEITE = 7;
const ANZEIGE_MS = 6500;
/** Aufwachen nach der Rast: in der Dämmerung, wenn die Ersten hinausgehen. */
const MORGEN = 0.26;
const DACH: Readonly<Record<string, string>> = WETTERWERTE.schutz.dach;

/** Ab so vielen Metern hat sie den Wolf auf dem Weg im Blick. */
const SIEHT_IHN = 45;

/** Wer ein Stück mitgegangen ist, tut es nicht noch einmal. Vermerk unter den Merkern wie `einstieg:…`. */
const MITGEGANGEN = 'geleit:vorbei';
/** So lange nach dem Gespräch gilt die Zusage noch (Spieltage): Nach dem Laden am nächsten Tag läuft niemand los. */
const ZUSAGE = .1;

/** Eine Uhr je Seite. Sie gehört zum Spielstand, nicht zu einer Ansicht. */
export const UHR = new Spieluhr(MORGEN);
/** Auch ohne Tagesgänge braucht das Warten dieselbe gespeicherte Uhr wie das Licht. */
export const SPIELUHR_AN = BEWOHNER_AN || OBERFLAECHE || WETTER_AN;

/** Uhrzeit in den Stand, sobald er geschrieben wird. Ohne Schalter kommt er unverändert zurück. */
export const mitUhr = (s: Spielstand): Spielstand =>
  (SPIELUHR_AN ? { ...s, bewohner: { ...s.bewohner, uhr: UHR.stand, je: s.bewohner?.je ?? {} } } : s);

/** D1108: Eine Wanderfigur, wie sie gerade steht. Schlüssel ist ihre Orts-ID `wanderfigur-<id>`, `platz` ihre Station. */
export interface Wanderpartner { name: string; gespraech?: string; platz: string }

export interface OffenesGespraech { id: string; name: string; lauf: Gespraechslauf; /** Fenster rechts: Links im Bild geschieht gerade etwas (D868). */ rechts?: boolean }

export function benutzeBewohner(p: {
  stand: Spielstand | null;
  standRef: RefObject<Spielstand | null>;
  taten: Taten;
  region: string;
  meter: ((ll: Punkt) => Punkt) | undefined;
  spieler: RefObject<{ position: { x: number; z: number } } | null>;
  still: boolean;
  imKampf: boolean;
  /** Der Spieler hat die Mulde verlassen, der Gereinigte ist am Bach (D871). */
  mulde: Muldenstand;
  sichere: (a: Partial<Spielstand>) => void;
  nimmAuftrag: (id: string) => void;
  holeAuftrag: (id: string) => void;
  onEnde: () => void;
  wanderer: ReadonlyMap<string, Wanderpartner>;
}) {
  const jetzt = useRef(p); jetzt.current = p;
  const [offen, setOffen] = useState<OffenesGespraech | null>(null);
  const offenRef = useRef(offen); offenRef.current = offen;
  const [satz, setSatz] = useState<{ name: string; zeile: Fassung['zeilen'][number] } | null>(null);
  const letzte = useRef(new Map<string, number>());
  /** Zwei Schritte bei der Übergabe (D868). */
  const schritte = useRef(new Map<string, Aufenthalt>());

  const augenblick = useCallback((id: string): Augenblick => {
    const { standRef, taten, mulde } = jetzt.current, s = standRef.current;
    const ort = LAGE.figuren.get(id), tag = UHR.jetzt(performance.now()), eimer = STUECK?.eimer;
    return {
      ...(eimer && { wasser: { lage: wasserlage(eimer, s?.eimer), getrunken: getrunken(eimer, s?.eimer, tag) } }),
      wolfUnterwegs: !!STUECK && !!s && wolfUnterwegs(STUECK, s, mulde.wolfDa),
      welt: { fragmente: s?.fragmente ?? [], regenten: s?.regenten ?? [], geheilt: s?.geheilt ?? [], auftraege: s?.auftraege ?? {},
        besiegt: s?.besiegt ?? [], gereinigt: s?.gereinigt ?? [], begegnungen: s?.begegnungen ?? [] },
      auftrag: a => { const x = AUFTRAEGE.find(y => y.id === a); return x && s ? auftragslage(x, s.auftraege, taten) : 'gesperrt'; },
      erreicht: a => { const x = AUFTRAEGE.find(y => y.id === a); return !!x && werteZiel(x.ziel, taten).erfuellt; },
      lager: l => s?.lagerSieg?.[l] !== undefined || !!s?.besiegt.includes(l), // Bis D177 stand ein Sieg in `besiegt`.
      gedaechtnis: vonBewohner(s?.bewohner, id), andere: x => vonBewohner(standRef.current?.bewohner, x),
      tag, jetztMs: Date.now(), waffe: LAGE.waffe, tut: ort?.tut ?? 'stehen', platz: ort?.platz ?? jetzt.current.wanderer.get(id)?.platz,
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
        const f = LAGE.figuren.get(id), sp = jetzt.current.spieler.current?.position;
        const wo: Punkt = f && sp ? [(f.x + sp.x) / 2, (f.z + sp.z) / 2] : [sp?.x ?? 0, sp?.z ?? 0];
        if (STUECK?.eimer && e) sichere({ eimer: w.tat === 'abgeben' ? stelleHin(STUECK.eimer, e, wo, UHR.stand) : schuetteAus(e, UHR.stand) });
      } else if (w.tat === 'annehmen') nimmAuftrag(w.auftrag);
      else if (w.tat === 'beenden') sichere({ auftraege: { ...standRef.current?.auftraege, [w.auftrag]: 'abgeholt' } });
      else if (standRef.current?.auftraege[w.auftrag] !== 'abgeholt') holeAuftrag(w.auftrag);
    }
  }, []);
  /** Das Gedächtnis läuft im Fenster mit; der Stand im Zustand von React kommt erst ein Bild später nach. */
  const setze = useCallback((id: string, name: string, s: Schritt) => {
    schreibe(id, s);
    const neu: OffenesGespraech | null = s.lauf ? { id, name, lauf: s.lauf, rechts: offenRef.current?.rechts } : null, { spieler, meter } = jetzt.current;
    const f = LAGE.figuren.get(id), sp = spieler.current?.position, u = STUECK?.uebergabe;
    if (!neu) schritte.current.delete(id);
    else if (STUECK && u && f && sp && meter && id === u.wer && neu.lauf.knoten === u.knoten) {
      const wolf = meter(STUECK.wolf.bach.ort), [x, z] = uebergabeziel(STUECK, [f.x, f.z], [sp.x, sp.z], wolf);
      // Vom Spieler zur Magd gesehen sitzt der Wolf links: Dann gehört das Fenster nach rechts, sonst verdeckt es ihn.
      neu.rechts = (f.x - sp.x) * (wolf[1] - sp.z) - (f.z - sp.z) * (wolf[0] - sp.x) < 0;
      schritte.current.set(id, { x, z, drehung: 0, tut: 'gehen', last: 'keine', platz: 'uebergabe', tempo: u.tempo, gefuehrt: true });
    }
    offenRef.current = neu;
    LAGE.gespraech = neu && id;
    setOffen(neu);
    if (!neu) jetzt.current.onEnde();
  }, [schreibe]);

  /** Ansprechen. Falsch, wenn dieser Ort kein Gespräch hat — dann gilt das alte Ortsfenster. */
  const sprichAn = useCallback((id: string): boolean => {
    // Im Stück bleiben die Wanderfiguren bei ihrem einen Satz (D1108).
    const w = BEWOHNER_AN && !STUECK ? jetzt.current.wanderer.get(id) : undefined;
    const b = BEWOHNER_AN ? BEWOHNER.get(id) : undefined, d = GESPRAECHE.get(b?.gespraech ?? w?.gespraech ?? '');
    if (!d) return false;
    // D919: Sonst wären seine übrigen Aufträge, Tausch und Schmiede nicht mehr erreichbar.
    if (b?.fenster && (STUECK || !hatAnliegen(d, augenblick(id)))) return false;
    setSatz(null);
    setze(id, (b ? ORTE.get(b.ort)?.name : w?.name) ?? id, beginne(d, augenblick(id)));
    return true;
  }, [augenblick, setze]);
  const waehle = useCallback((wahl: Gespraechsantwort) => {
    const o = offenRef.current, d = o && GESPRAECHE.get(BEWOHNER.get(o.id)?.gespraech ?? jetzt.current.wanderer.get(o.id)?.gespraech ?? '');
    if (o && d) setze(o.id, o.name, antworte(d, wahl, { ...augenblick(o.id), gedaechtnis: o.lauf.gedaechtnis }));
  }, [augenblick, setze]);
  /** Weggehen ist immer möglich und gilt als Antwort (ADR-0022). */
  const schliesse = useCallback(() => {
    const o = offenRef.current;
    if (!o) return;
    schreibe(o.id, beende({ ...augenblick(o.id), gedaechtnis: o.lauf.gedaechtnis }));
    schritte.current.delete(o.id);
    offenRef.current = null; LAGE.gespraech = null;
    setOffen(null);
  }, [augenblick, schreibe]);

  const gaenge = useMemo(() => {
    const m = new Map<string, Gang>();
    if (BEWOHNER_AN && p.meter) for (const b of BEWOHNER.values()) {
      if (b.ablaeufe.length && ORTE.get(b.ort)?.region === p.region) m.set(b.ort, new Tagesgang(b, UHR, p.meter, () => augenblick(b.id),
        WETTER_AN ? DACH[b.id] : undefined, () => !!WETTER.aktuell?.schutzSuchen));
    }
    // Im Stück stehen die anderen am Bach. Kommt der Gereinigte nach, treten sie an ihn heran (D868).
    if (STUECK && p.meter && STUECK.region === p.region) for (const [id, { platz, beimWolf, abend, tritt }] of Object.entries(STUECK.plaetze)) {
      const b = BEWOHNER.get(id);
      if (!b || m.has(id)) continue;
      const stueck = STUECK, wo = (name: string, tritt: number) => {
        const { ort, blick } = b.plaetze[name];
        return { ort: p.meter!(ort), drehung: blick * Math.PI / 180, platz: name, tritt };
      };
      const sonst = wo(platz, tritt), beim = beimWolf && wo(beimWolf, tritt);
      const wohin = () => {
        const { standRef, mulde } = jetzt.current, s = standRef.current;
        return beim && s && stehtBeimWolf(stueck, s, mulde.verlassen, id, weichtVor(stueck, s, UHR.stand), UHR.stand) ? beim : sonst;
      }, stand = new Standgang(wohin, m.size * 9);
      const gang: Gang = abend ? new Abendgang(b, abend, UHR, p.meter, () => wohin().platz, stand) : stand;
      const nach = beimWolf ?? (stueck.uebergabe.wer === id ? stueck.uebergabe.platz : undefined);
      if (nach) gang.wechsel = platzwechsel(b, platz, nach, p.meter);
      m.set(id, gang);
    }
    return m;
  }, [p.meter, p.region, augenblick]);

  /** Wer ein Stück mitgeht: der Bursche aus dem Stück, die Magd aus ihren eigenen Daten (D869, D870). */
  useEffect(() => {
    const meter = p.meter;
    if (!BEWOHNER_AN || !meter) return;
    const geleite = [...(STUECK?.geleit && STUECK.region === p.region ? [STUECK.geleit] : []),
      ...[...BEWOHNER.values()].flatMap(b => (b.geleit && gaenge.has(b.ort) ? [b.geleit] : []))];
    const wo = (id: string): Punkt | undefined => { const f = LAGE.figuren.get(id); return f && [f.x, f.z]; };
    const je = new Map(geleite.map(g => [g.wer, baueGeleitgang(g, g.weg.map(meter), {
      spieler: () => { const s = jetzt.current.spieler.current?.position; return s && [s.x, s.z]; },
      figur: wo,
      imKampf: () => jetzt.current.imKampf,
      ruht: () => offenRef.current !== null || (jetzt.current.still && !jetzt.current.imKampf),
      bereit: () => {
        const s = jetzt.current.standRef.current, m = vonBewohner(s?.bewohner, g.wer).merker;
        if (!s || m[MITGEGANGEN] !== undefined || gaenge.get(g.wer)?.heim?.(performance.now())) return false;
        if (g.nachMerker) return m[g.nachMerker] !== undefined && UHR.stand - m[g.nachMerker] < ZUSAGE;
        return !!STUECK && s.auftraege[STUECK.auftrag.id] === 'angenommen' && !stueckausgang(STUECK, s);
      },
      sagt: text => setSatz({ name: ORTE.get(BEWOHNER.get(g.wer)!.ort)?.name ?? g.wer, zeile: { sagt: text } }),
      vorbei: () => {
        const alt = jetzt.current.standRef.current?.bewohner;
        jetzt.current.sichere({ bewohner: mitBewohner(alt, UHR.stand, g.wer, merke(vonBewohner(alt, g.wer), MITGEGANGEN, UHR.stand)) });
      },
    })]));
    const wer = new Set([...je.keys(), ...(STUECK ? [STUECK.uebergabe.wer] : [])]);
    // Bis zur Übergabe bleibt sie mit den Eimern am Bach. Abends geht sie ihren gewohnten Weg ins Haus (D876).
    const u = STUECK?.uebergabe, platz = u && BEWOHNER.get(u.wer)?.plaetze[u.platz];
    const warte = (ms: number): Aufenthalt | undefined => {
      const { standRef, mulde } = jetzt.current, s = standRef.current;
      if (!STUECK || !u || !platz || !s || !erwartetSpieler(STUECK, s, mulde.verlassen) || gaenge.get(u.wer)?.heim?.(ms)) return undefined;
      const [x, z] = meter(platz.ort), wolf = LAGE.tiere.get(STUECK.wolf.id);
      const da: Aufenthalt = { x, z, drehung: platz.blick * Math.PI / 180, tut: 'schoepfen', last: 'leer', platz: u.platz, tempo: 1.2 };
      // Kommt der Wolf den Weg herunter, sieht sie ihm entgegen, auch am Spieler vorbei (D872). Die Eimer bleiben stehen.
      return wolf && !mulde.wolfDa && Math.hypot(wolf.x - x, wolf.z - z) < SIEHT_IHN
        ? { ...da, drehung: Math.atan2(-(wolf.x - x), -(wolf.z - z)), blickt: true } : da;
    };
    for (const id of wer) LAGE.fuehrung.set(id, ms => schritte.current.get(id) ?? je.get(id)?.(ms) ?? (id === u?.wer ? warte(ms) : undefined));
    if (STUECK && STUECK.region === p.region) {
      const stueck = STUECK, wolf = meter(stueck.wolf.bach.ort);
      LAGE.scheu.set(stueck.wolf.id, { unter: stueck.wolf.weicht.unter, wen: () => {
        const s = jetzt.current.standRef.current;
        return s && wolfWeichtVor(stueck, weichtVor(stueck, s, UHR.stand), wolf, LAGE.figuren, Infinity);
      } });
    }
    return () => { for (const id of wer) LAGE.fuehrung.delete(id); if (STUECK) LAGE.scheu.delete(STUECK.wolf.id); };
  }, [p.meter, p.region, gaenge]);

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
      if (!naechster || LAGE.figuren.get(naechster)?.platz === 'geleit') return;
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
export function stelleUhr(s: Spielstand, wartebeginn?: number): number {
  UHR.stelle(s.bewohner?.uhr ?? MORGEN);
  if (OBERFLAECHE) LAGE.wartezeit = wartebeginn === undefined
    ? letzterAbendweg(UHR.stand) : { von: wartebeginn, bis: UHR.stand };
  return UHR.tageszeit;
}
/** Nach der Rast ist es Morgen. */
export function schlafe(): number {
  UHR.stelleTageszeit(MORGEN);
  return UHR.tageszeit;
}
