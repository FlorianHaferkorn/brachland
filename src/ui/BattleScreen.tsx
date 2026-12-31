import { OBERFLAECHE } from './oberflaeche.js';
/**
 * BRACHLAND — Kampfbildschirm
 *
 * Reine Darstellungsschicht über der Engine. Die Engine kennt keine UI, die UI
 * enthält keine Regeln — alle Zahlen kommen aus src/engine/battle.ts.
 *
 * Bewusst für Handy gebaut: Daumenreichweite unten, große Trefferflächen,
 * kein Hover. Farbgebung folgt der Art Direction (gedämpft + eine Signalfarbe).
 */
import { useState, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { BAND } from '../data/schema.js';
import {
  REGELN, schaden, schlag, waehleMove, elementFaktor, rng,
  fangbarImZustand, iniEff, wendeWirkungenAn, tickeWirkungen, darfWechseln, phaseBei,
  type Kaempfer, type Team, type MoveDef,
} from '../engine/battle.js';
import { Kampfbuehne, type KaempferBild, type Buehnenzug } from './Kampfbuehne.js';
import { bindeKampfmenue, kampfKnoepfe } from './kampfmenueEingabe.js';
import { fokussiereSpielfeld } from './menueSchalter.js';
import { GEGENSTAENDE } from '../data/inhalte.js';
import { wendeAn, wirktAuf } from '../spiel/gegenstaende.js';
import { WETTER } from '../spiel/wetter.js';
import { stromBonus, zunderFokus } from '../engine/wetterelemente.js';
import type { Gegenstand, NarbenArt } from '../data/schema.js';

const FARBE = OBERFLAECHE ? {
  hintergrund: 'var(--anthrazit)', flaeche: '#1e2023', rand: 'var(--linie)', text: 'var(--emaille)',
  gedaempft: 'var(--zink)', signal: 'var(--emaille)', gefahr: 'var(--warnung)', kp: 'var(--emaille)',
} : {
  hintergrund: '#0d1210',
  flaeche:     '#161d1a',
  rand:        '#2a3632',
  text:        '#e4e8e4',
  gedaempft:   '#7d8b85',
  signal:      '#3fd9a0',   // Befall / Biolumineszenz — die eine Signalfarbe
  gefahr:      '#c4553f',
  kp:          '#6fb98a',
} as const;

/** Für Meldungen in ganzen Sätzen — der Phasenwechsel nennt das neue Element beim Namen. */
const ELEMENT_NAME: Record<string, string> = {
  holz: 'Holz', stein: 'Stein', 'alt-tech': 'Alt-Tech', sporen: 'Sporen',
  wasser: 'Wasser', brand: 'Brand', frost: 'Frost', faeulnis: 'Fäulnis',
};

/** So lange steht die Auftakt-Karte eines Regenten (D244), bevor man handeln kann. */
const AUFTAKT_MS = 2600;

const ELEMENT_KURZ: Record<string, string> = {
  holz: 'HLZ', stein: 'STN', 'alt-tech': 'TEC', sporen: 'SPO',
  wasser: 'WSR', brand: 'BRD', frost: 'FRS', faeulnis: 'FÄU',
};

function Balken({ wert, max, farbe, hoehe = 6 }: { wert: number; max: number; farbe: string; hoehe?: number }) {
  const anteil = Math.max(0, Math.min(1, wert / max));
  return (
    <div style={{ background: FARBE.rand, borderRadius: hoehe, height: hoehe, overflow: 'hidden' }}>
      <div style={{
        width: `${anteil * 100}%`, height: '100%', background: farbe,
        transition: 'width 260ms ease-out',
      }} />
    </div>
  );
}

function KaempferKarte({ k, gegner, oben }: { k: Kaempfer; gegner: Kaempfer; oben?: boolean }) {
  const faktor = useMemo(
    () => Math.max(...k.elemente.map(e => elementFaktor(e, gegner.elemente))),
    [k.elemente, gegner.elemente],
  );
  return (
    <div style={{
      background: FARBE.flaeche, border: `1px solid ${FARBE.rand}`,
      borderRadius: 10, padding: '10px 12px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ color: FARBE.text, fontWeight: 600, fontSize: 15 }}>{k.name}</span>
        <span style={{ display: 'flex', gap: 4 }}>
          {k.elemente.map(e => (
            <span key={e} style={{
              color: FARBE.gedaempft, fontSize: 10, letterSpacing: 0.5,
              border: `1px solid ${FARBE.rand}`, borderRadius: 4, padding: '1px 4px',
            }}>{ELEMENT_KURZ[e] ?? e}</span>
          ))}
          {k.zustand === 'befallen' && (
            <span style={{ color: OBERFLAECHE ? '#3fd9a0' : FARBE.signal, fontSize: 10, border: `1px solid ${OBERFLAECHE ? '#3fd9a0' : FARBE.signal}`,
                           borderRadius: 4, padding: '1px 4px' }}>BEFALLEN</span>
          )}
        </span>
      </div>

      <div style={{ marginTop: 6 }}>
        <Balken wert={k.kp} max={k.maxKp} farbe={k.kp / k.maxKp < 0.25 ? FARBE.gefahr : FARBE.kp} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11, color: FARBE.gedaempft }}>
        <span>{Math.max(0, k.kp)} / {k.maxKp}</span>
        {/* Der Elementvorteil ist die wichtigste Information im Kampf — deshalb sichtbar,
            nicht versteckt. Der Spieler soll planen, nicht raten. */}
        {!oben && (
          <span style={{ color: faktor > 1 ? FARBE.signal : faktor < 1 ? FARBE.gefahr : FARBE.gedaempft }}>
            {faktor > 1 ? `stark gegen (×${faktor})` : faktor < 1 ? `schwach (×${faktor})` : 'neutral'}
          </span>
        )}
      </div>

      {!oben && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 10, color: FARBE.gedaempft, marginBottom: 3 }}>
            FOKUS {k.fokus} / {REGELN.FOKUS_MAX}
          </div>
          <div style={{ display: 'flex', gap: 3 }}>
            {Array.from({ length: REGELN.FOKUS_MAX }, (_, i) => (
              <div key={i} style={{
                flex: 1, height: 4, borderRadius: 2,
                background: i < k.fokus ? FARBE.signal : FARBE.rand,
              }} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Fangchance.
 *
 * Bei voller KP 20 %, bei 10 % Rest-KP rund 74 %. Der Verlauf ist bewusst linear:
 * Der Spieler soll abschaetzen koennen, ob sich noch ein Schlag lohnt oder ob der
 * Wurf jetzt richtig ist. Eine versteckte Kurve macht daraus Gluecksspiel.
 *
 * Ein Fangversuch kostet den Zug — der Gegner greift trotzdem an. Sonst waere
 * Fangen die dominante Handlung in jeder Runde.
 */
export const FANG_BASIS = 0.20;
export const FANG_SPANNE = 0.60;

export function fangchance(gegner: Kaempfer): number {
  // Verhärtet heißt: gar nicht. Das Endstadium lässt sich nicht mehr zurückführen
  // (Creature Design Bible v1.1) — die Chance ist nicht klein, sie ist null.
  if (!fangbarImZustand(gegner.zustand)) return 0;
  const anteil = Math.max(0, gegner.kp) / gegner.maxKp;
  const bonus = gegner.zustand === 'befallen' ? 0.1 : 0;
  return Math.min(0.95, FANG_BASIS + FANG_SPANNE * (1 - anteil) + bonus);
}

export type KampfEnde = 'sieg' | 'niederlage' | 'gefangen' | 'flucht';

export interface KampfProps {
  team: Team;
  gegner: Kaempfer;
  seed?: number;
  /** Fangbar? Verwachsene und Regenten sind es nicht. */
  fangbar?: boolean;
  /** D881: Auftragstier. Der Fang reinigt es und lässt es frei, auch bei vollem Team. */
  reinigt?: boolean;
  /** D1802: Dieses Tier rettet nichts mehr. Erlösen kennt nur der Echtzeitkampf, hier bleibt der Sieg. */
  nurErloesen?: boolean;
  /** Aussehen je Kämpfer-ID. Fehlt es, bleibt die Bühne leer und es gibt nur Text. */
  bild?: (kaempferId: string) => KaempferBild | null;
  /** Beutel: Gegenstand-ID zu Anzahl. Ohne Beutel gibt es keinen Gegenstand-Knopf. */
  beutel?: Record<string, number>;
  /** Wird gerufen, wenn ein Gegenstand verbraucht wurde. */
  onVerbraucht?: (id: string) => void;
  /**
   * Narbe je Kämpfer-ID — für die Reinigung.
   *
   * Die Engine kennt die Herkunft nicht, und der Kampfbildschirm soll sie nicht
   * kennen müssen. `main` weiß sie aus den Inhalten und gibt sie als Funktion herein.
   */
  narbeFuer?: (kaempferId: string) => { art: NarbenArt; wert: number } | undefined;
  onEnde?: (ende: KampfEnde, feldplatz: number) => void;
}

export function Kampfbildschirm({
  team: einstieg, gegner, seed = 1, fangbar: insTeam = true, reinigt = false, nurErloesen = false, bild, beutel, onVerbraucht, narbeFuer, onEnde,
}: KampfProps) {
  // Beim Öffnen zählt das erste lebende Tier. Danach gehört der aktive Platz
  // diesem Kampf, auch wenn ein Beutelzug die übergeordnete Szene neu zeichnet.
  const [team] = useState(einstieg);
  const fangbar = !nurErloesen && (insTeam || reinigt);
  const [, neuZeichnen] = useState(0);
  const rahmen = useRef<HTMLDivElement>(null);
  const rueckfokus = useRef<'wechsel' | 'beutel' | null>(null);
  const abgeschlossen = useRef(false);
  const mittelBenutzt = useRef(false);
  const ergebnisId = useId();
  const regent = !!gegner.phasen?.length;
  // Für die Dauer des Rundenkampfs gelten die Bedingungen beim Eintritt.
  const [wetter] = useState(() => regent ? undefined : WETTER.aktuell);
  const [meldungen, setMeldungen] = useState<string[]>([regent && gegner.phasen![0].verhalten
    ? `${gegner.name} ${gegner.phasen![0].verhalten}.` : `${gegner.name} stellt sich.`]);
  /**
   * Auftakt (D244): Ein Regent ist kein Wildling, der aus dem Gras springt. Sein Name steht einen
   * Moment allein, bevor die Knöpfe kommen — die Pause ist der Auftritt.
   */
  const [auftakt, setAuftakt] = useState(regent);
  useEffect(() => {
    if (!auftakt) return;
    const t = setTimeout(() => setAuftakt(false), AUFTAKT_MS);
    return () => clearTimeout(t);
  }, [auftakt]);
  /** Laufende Phase. Die Regel steht in der Engine (`phaseBei`), hier nur das Erkennen des Wechsels. */
  const phase = useRef(regent ? phaseBei(gegner) : 0);
  const [wechselOffen, setWechselOffen] = useState(false);
  const [beutelOffen, setBeutelOffen] = useState(false);
  /** Zuschlag aus einer ausgelegten Fanghilfe. Gilt für diesen Kampf. */
  const [fangBonus, setFangBonus] = useState(0);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [ende, setEnde] = useState<KampfEnde | null>(null);
  const zufall = useMemo(() => rng(seed), [seed]);
  // Zeitstempel des letzten Treffers je Seite. Als Ref, nicht als State: Die Bühne
  // liest sie in ihrer eigenen Bildschleife — ein Re-Render je Treffer wäre unnötig.
  const trefferSpieler = useRef(0);
  const trefferGegner = useRef(0);
  const zug = useRef<Buehnenzug>({ zeit: 0, seite: 0 });

  /**
   * Einen Zug an die Bühne melden: Ausfallschritt, Kamerafahrt und Einschlag hängen
   * daran. Element und Faktor gehen mit, damit der Einschlag zeigt, **womit**
   * getroffen wurde — und ob es gesessen hat.
   */
  const inszeniere = (angreiferIstSpieler: boolean, move?: MoveDef, faktor = 1, kritisch = false) => {
    zug.current = {
      zeit: performance.now() / 1000,
      seite: angreiferIstSpieler ? -1 : 1,
      element: move?.element,
      faktor,
      kritisch,
    };
  };

  const aktiv = team.kaempfer[team.aktiv];
  const melde = (t: string) => setMeldungen(m => [...m.slice(-3), t]);

  /** Eine Runde: Spielerzug, Gegnerzug, Zehrung, Fokus. Reihenfolge nach Initiative. */
  const runde = useCallback((spielerMove: MoveDef | null, gewechselt: boolean) => {
    setBeschaeftigt(true);
    const ich = team.kaempfer[team.aktiv];

    if (gewechselt) {
      const gm = waehleMove(gegner, ich);
      const roh = gm ? schaden(gegner, ich, gm, zufall, wetter) : 0;
      const d = Math.round(roh * REGELN.SHIELD_DR);
      ich.kp -= d;
      inszeniere(false, gm ?? undefined);
      trefferSpieler.current = performance.now() / 1000;
      melde(`${ich.name} tritt ein und fängt ${d} Schaden ab (Schild).`);
    } else if (spielerMove) {
      const zuerst = iniEff(gegner) > iniEff(ich) ? 'gegner' : 'ich';
      const zug = (a: Kaempfer, d: Kaempfer, m: MoveDef | null) => {
        if (!m || a.kp <= 0 || d.kp <= 0) return;
        a.fokus -= BAND[m.band].fokus;
        // Wirkungen zuerst: Ein Move, der die Verteidigung senkt, soll das im
        // eigenen Zug tun, nicht erst im nächsten.
        const wirkungen = wendeWirkungenAn(a, d, m, zufall, narbeFuer?.(a.id));
        const t = schlag(a, d, m, zufall, wetter);
        d.kp -= t.wert;
        const f = elementFaktor(m.element, d.elemente);
        // Fehlschlag zeigt keinen Einschlag — sonst sieht "daneben" aus wie ein Treffer.
        if (!t.fehlschlag) inszeniere(a !== gegner, m, f, t.kritisch);
        (d === gegner ? trefferGegner : trefferSpieler).current = performance.now() / 1000;
        if (t.fehlschlag) melde(`${a.name}: ${m.name} — daneben.`);
        else melde(`${a.name}: ${m.name} → ${t.wert}`
          + (t.kritisch ? ' — Volltreffer!' : '')
          + (f > 1 ? ' (sehr effektiv)' : f < 1 ? ' (kaum wirksam)' : ''));
        for (const w of wirkungen) melde(w);
      };
      if (zuerst === 'ich') { zug(ich, gegner, spielerMove); zug(gegner, ich, waehleMove(gegner, ich)); }
      else { zug(gegner, ich, waehleMove(gegner, ich)); zug(ich, gegner, spielerMove); }
    }

    for (const k of [ich, gegner]) {
      for (const m of tickeWirkungen(k)) melde(m);
      if (k.zustand === 'befallen' && k.kp > 0) {
        const z = Math.round(k.maxKp * REGELN.ZEHRUNG);
        k.kp -= z;
        melde(`${k.name} zehrt an sich selbst (−${z}).`);
      }
      k.fokus = Math.min(REGELN.FOKUS_MAX, k.fokus + REGELN.FOKUS_REGEN);
    }

    // Phasenwechsel (D244): Element wechselt, die Bühne schlägt einmal in der neuen Farbe aus,
    // und der Satz aus dem Inhalt sagt, was er jetzt tut. Vorher wechselte nur die Simulation.
    if (regent && gegner.kp > 0) {
      const neu = phaseBei(gegner);
      if (neu !== phase.current) {
        phase.current = neu;
        const ph = gegner.phasen![neu];
        gegner.elemente = [...ph.elemente];
        zug.current = { zeit: performance.now() / 1000, seite: -1, element: ph.elemente[0], phase: true };
        melde(`${gegner.name} ${ph.verhalten ?? 'verändert sich'} — jetzt ${ph.elemente.map(e => ELEMENT_NAME[e] ?? e).join(' und ')}.`);
      }
    }

    if (gegner.kp <= 0) { melde(`${gegner.name} ist besiegt.`); setEnde('sieg'); }
    else if (ich.kp <= 0) {
      melde(`${ich.name} ist ausgefallen.`);
      const naechster = team.kaempfer.findIndex(k => k.kp > 0);
      if (naechster === -1) { melde('Kein Kämpfer mehr einsatzbereit.'); setEnde('niederlage'); }
      else { team.aktiv = naechster; team.kaempfer[naechster].fokus = REGELN.FOKUS_START; setWechselOffen(false); }
    }
    neuZeichnen(x => x + 1);
    setBeschaeftigt(false);
  }, [team, gegner, zufall, wetter]);

  /**
   * Gegenstand benutzen. Kostet den Zug — der Gegner greift danach an.
   *
   * Ohne diese Kosten wäre Heilen in jeder Runde die dominante Handlung und der
   * Kampf ein Abnutzungsrennen, das man nur durch Vorratshaltung gewinnt.
   */
  const benutze = useCallback((g: Gegenstand, ziel: Kaempfer) => {
    if (mittelBenutzt.current || beschaeftigt || ende !== null || !((beutel?.[g.id] ?? 0) > 0)) return;
    const w = wendeAn(g, ziel, narbeFuer?.(ziel.id), wetter?.regenMmH);
    melde(w.meldung);
    if (!w.gewirkt) { neuZeichnen(x => x + 1); return; }
    mittelBenutzt.current = true;
    setBeutelOffen(false);
    if (w.fangBonus) setFangBonus(b => Math.max(b, w.fangBonus!));

    // Der Gegnerzug als Preis. Bei einer Fanghilfe ebenso: Auslegen dauert.
    setBeschaeftigt(true);
    const ich = team.kaempfer[team.aktiv];
    const gm = waehleMove(gegner, ich);
    if (gm && ich.kp > 0) {
      const s = schaden(gegner, ich, gm, zufall, wetter);
      ich.kp -= s;
      inszeniere(false, gm, elementFaktor(gm.element, ich.elemente));
      trefferSpieler.current = performance.now() / 1000;
      melde(`${gegner.name}: ${gm.name} → ${s}`);
      if (ich.kp <= 0) {
        const naechster = team.kaempfer.findIndex(k => k.kp > 0);
        if (naechster === -1) { melde('Kein Kämpfer mehr einsatzbereit.'); setEnde('niederlage'); }
        else { team.aktiv = naechster; team.kaempfer[naechster].fokus = REGELN.FOKUS_START; }
      }
    }
    for (const k of [ich, gegner]) k.fokus = Math.min(REGELN.FOKUS_MAX, k.fokus + REGELN.FOKUS_REGEN);
    onVerbraucht?.(g.id);
    neuZeichnen(x => x + 1);
    setBeschaeftigt(false);
  }, [team, gegner, zufall, onVerbraucht, beutel, beschaeftigt, ende, narbeFuer, wetter]);

  /** Fangversuch. Schlaegt er fehl, hat der Gegner trotzdem seinen Zug. */
  const fangen = useCallback(() => {
    setBeschaeftigt(true);
    const ich = team.kaempfer[team.aktiv];
    const chance = Math.min(0.95, fangchance(gegner) + fangBonus);
    if (zufall() < chance) {
      melde(`${gegner.name} laesst sich fangen.`);
      setEnde('gefangen');
      setBeschaeftigt(false);
      neuZeichnen(x => x + 1);
      return;
    }
    melde(`${gegner.name} entwindet sich (${Math.round(chance * 100)} %).`);
    const gm = waehleMove(gegner, ich);
    if (gm) {
      const s = schaden(gegner, ich, gm, zufall, wetter);
      ich.kp -= s;
      inszeniere(false, gm, elementFaktor(gm.element, ich.elemente));
      trefferSpieler.current = performance.now() / 1000;
      melde(`${gegner.name}: ${gm.name} → ${s}`);
      if (ich.kp <= 0) {
        const naechster = team.kaempfer.findIndex(k => k.kp > 0);
        if (naechster === -1) { melde('Kein Kämpfer mehr einsatzbereit.'); setEnde('niederlage'); }
        else { team.aktiv = naechster; team.kaempfer[naechster].fokus = REGELN.FOKUS_START; }
      }
    }
    for (const k of [ich, gegner]) k.fokus = Math.min(REGELN.FOKUS_MAX, k.fokus + REGELN.FOKUS_REGEN);
    neuZeichnen(x => x + 1);
    setBeschaeftigt(false);
  }, [team, gegner, zufall, fangBonus, wetter]);

  const vorbei = ende !== null;
  const schnellmittel = GEGENSTAENDE.get('kraeutersud');
  const schnellvorrat = schnellmittel ? beutel?.[schnellmittel.id] ?? 0 : 0;

  useLayoutEffect(() => {
    const kampf = rahmen.current;
    if (!kampf) return;
    const loese = bindeKampfmenue(window, kampf);
    return () => {
      loese();
      const dokument = kampf.ownerDocument;
      if (!kampf.contains(dokument.activeElement)) return;
      const spielfeld = kampf.closest<HTMLElement>('main[aria-label="Spielfeld"]');
      if (spielfeld) requestAnimationFrame(() => {
        if (!kampf.isConnected) fokussiereSpielfeld(dokument, spielfeld);
      });
    };
  }, []);

  useLayoutEffect(() => {
    mittelBenutzt.current = false;
    const kampf = rahmen.current;
    if (!kampf) return;
    const knoepfe = kampfKnoepfe(kampf);
    if (knoepfe.some(knopf => knopf === kampf.ownerDocument.activeElement)) return;
    const zurueck = rueckfokus.current;
    rueckfokus.current = null;
    const ziel = (zurueck ? knoepfe.find(knopf => knopf.getAttribute('data-kampf-ausloeser') === zurueck) : undefined)
      ?? knoepfe.find(knopf => knopf.hasAttribute('data-kampf-zurueck'))
      ?? knoepfe[0];
    ziel?.focus();
    if (vorbei) ziel?.parentElement?.scrollIntoView({ block: 'nearest' });
  });

  function schliesseUntermenue(art: 'wechsel' | 'beutel') {
    rueckfokus.current = art;
    if (art === 'wechsel') setWechselOffen(false);
    else setBeutelOffen(false);
  }

  const spielerBild = bild?.(aktiv.id) ?? null;
  const gegnerRoh = bild?.(gegner.id) ?? null;
  // Das Bild trägt das Element der laufenden Phase, nicht das aus den Inhalten.
  const gegnerBild = gegnerRoh && regent ? { ...gegnerRoh, elemente: [...gegner.elemente] } : gegnerRoh;

  return (
    <div ref={rahmen} data-kampfmenue role="dialog" aria-modal="true" aria-label={`Kampf gegen ${gegner.name}`}
      style={{
        background: FARBE.hintergrund, color: FARBE.text, minHeight: '100dvh', boxSizing: 'border-box',
        display: 'flex', flexDirection: 'column', gap: 10, padding: 12, overflowWrap: 'anywhere',
        fontFamily: 'system-ui, sans-serif',
      }}>
      {auftakt && (
        // Tippen überspringt — wer den Regenten zum dritten Mal stellt, will nicht warten.
        <button type="button" aria-label="Auftakt überspringen" onClick={() => setAuftakt(false)} style={{
          position: 'fixed', inset: 0, zIndex: 5, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer',
          width: '100%', border: 0, fontFamily: 'inherit',
          background: 'radial-gradient(ellipse at center, #0d1210cc 0%, #0d1210f2 70%)',
          animation: `auftakt ${AUFTAKT_MS}ms ease-in forwards`,
        }}>
          <span style={{ fontSize: 11, letterSpacing: 3, color: FARBE.gedaempft }}>REGENT</span>
          <span style={{ fontSize: 30, fontWeight: 600, color: FARBE.text, letterSpacing: 1 }}>{gegner.name}</span>
          {gegner.phasen![0].verhalten && (
            <span style={{ fontSize: 13, color: FARBE.gedaempft }}>{gegner.phasen![0].verhalten}</span>
          )}
        </button>
      )}
      <KaempferKarte k={gegner} gegner={aktiv} oben />

      {/* Bühne: feste Höhe statt flex.
          `flex: 1` gab dem Canvas keine auflösbare Höhe — er blieb auf seiner
          Mindesthöhe stehen, während der Kasten darum herum wuchs. Ein Anteil der
          Sichthöhe ist auf dem Handy ohnehin das richtige Maß: Er hängt an der
          Bildschirmhöhe, nicht daran, wie viele Zeilen gerade im Protokoll stehen. */}
      {spielerBild && gegnerBild && (
        <div style={{
          height: 'clamp(170px, 30dvh, 320px)', flexShrink: 0,
          background: FARBE.flaeche, border: `1px solid ${FARBE.rand}`,
          borderRadius: 10, overflow: 'hidden',
        }}>
          <Kampfbuehne
            spieler={spielerBild} gegner={gegnerBild}
            trefferSpieler={trefferSpieler} trefferGegner={trefferGegner} zug={zug}
            hintergrund={FARBE.flaeche}
          />
        </div>
      )}

      <div style={{
        flex: 1, minHeight: 64, background: FARBE.flaeche,
        border: `1px solid ${FARBE.rand}`, borderRadius: 10,
        padding: 10, fontSize: 13, color: FARBE.gedaempft,
        display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 3,
      }}>
        {meldungen.map((m, i) => (
          <div key={i} style={{ opacity: 0.4 + 0.2 * i }}>{m}</div>
        ))}
      </div>

      <KaempferKarte k={aktiv} gegner={gegner} />

      {/* Bedienung unten — Daumenreichweite. Trefferflächen mindestens 44 px. */}
      {!vorbei && !wechselOffen && !beutelOffen && !auftakt && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {aktiv.moves.map(m => {
            const kosten = BAND[m.band].fokus;
            const bezahlbar = aktiv.fokus >= kosten;
            const f = elementFaktor(m.element, gegner.elemente);
            return (
              <button key={m.id} disabled={!bezahlbar || beschaeftigt}
                onClick={() => runde(m, false)}
                style={{
                  minHeight: 56, borderRadius: 10, padding: '8px 10px', textAlign: 'left',
                  background: bezahlbar ? FARBE.flaeche : 'transparent',
                  border: `1px solid ${bezahlbar ? FARBE.rand : '#1d2522'}`,
                  color: bezahlbar ? FARBE.text : OBERFLAECHE ? 'var(--zink)' : '#4a544f',
                  opacity: beschaeftigt ? 0.5 : 1,
                }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{m.name}</div>
                <div style={{ fontSize: 10, color: FARBE.gedaempft, marginTop: 2 }}>
                  {ELEMENT_KURZ[m.element]} · {kosten} Fokus
                  {wetter && Math.round(100 * stromBonus(m.id, wetter)) > 0 && ' · Nasser Boden leitet'}
                  {f > 1 && <span style={{ color: FARBE.signal }}> · ×{f}</span>}
                  {f < 1 && <span style={{ color: FARBE.gefahr }}> · ×{f}</span>}
                </div>
              </button>
            );
          })}
          {/* Wechselsperre: Der Knopf sagt, WARUM er nicht geht. Ein grauer Knopf
              ohne Grund liest sich als Fehler. */}
          <button data-kampf-ausloeser="wechsel" onClick={() => setWechselOffen(true)}
            disabled={beschaeftigt || !darfWechseln(aktiv)}
            style={{
              gridColumn: '1 / -1', minHeight: 48, borderRadius: 10,
              background: 'transparent',
              border: `1px solid ${darfWechseln(aktiv) ? FARBE.rand : FARBE.gefahr}`,
              color: darfWechseln(aktiv) ? FARBE.gedaempft : FARBE.gefahr,
            }}>
            {darfWechseln(aktiv)
              ? `Wechseln — kostet den Zug, Schild ${Math.round(REGELN.SHIELD_DR * 100)} %`
              : 'Wechseln gesperrt — festgehalten'}
          </button>
          <button onClick={fangen} disabled={beschaeftigt || !fangbar}
            style={{
              minHeight: 48, borderRadius: 10, background: 'transparent',
              border: `1px solid ${fangbar ? FARBE.signal : FARBE.rand}`,
              color: fangbar ? FARBE.signal : OBERFLAECHE ? 'var(--zink)' : '#4a544f',
            }}>
            {fangbar
              ? `${reinigt ? 'Reinigen' : 'Fangen'} — ${Math.round(Math.min(0.95, fangchance(gegner) + fangBonus) * 100)} %`
              : 'nicht fangbar'}
          </button>
          <button data-kampf-ausloeser="beutel" onClick={() => setBeutelOffen(true)}
            disabled={beschaeftigt || !beutel || Object.values(beutel).every(n => n <= 0)}
            style={{
              minHeight: 48, borderRadius: 10, background: 'transparent',
              border: `1px solid ${FARBE.rand}`, color: FARBE.gedaempft,
            }}>
            Beutel
          </button>
          {schnellmittel?.imKampf && schnellvorrat > 0 && (
            <button type="button" onClick={() => benutze(schnellmittel, aktiv)}
              disabled={beschaeftigt || !wirktAuf(schnellmittel, aktiv)}
              style={{
                minHeight: 48, borderRadius: 10, background: FARBE.flaeche, color: FARBE.text,
                border: `1px solid ${FARBE.rand}`, opacity: wirktAuf(schnellmittel, aktiv) ? 1 : .55,
              }}>
              <span>{schnellmittel.name} ×{schnellvorrat}</span>
              <span style={{ display: 'block', fontSize: 11 }}>Heilt den aktiven Kämpfer · kostet den Zug</span>
            </button>
          )}
          <button onClick={() => setEnde('flucht')} disabled={beschaeftigt}
            style={{
              minHeight: 48, borderRadius: 10, background: 'transparent',
              border: `1px solid ${FARBE.rand}`, color: FARBE.gedaempft,
            }}>
            Zurückziehen
          </button>
        </div>
      )}

      {/* Beutel: ein Gegenstand, ein Ziel, ein Zug. Ziel ist immer der aktive
          Kämpfer — wer einen anderen versorgen will, wechselt erst. Das hält die
          Entscheidung im Kampf bei „womit", nicht bei „auf wen". */}
      {beutelOffen && beutel && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(beutel).filter(([, n]) => n > 0).map(([id, n]) => {
            const g = GEGENSTAENDE.get(id);
            if (!g) return null;
            const sinnvoll = wirktAuf(g, aktiv);
            return (
              <button key={id} disabled={!sinnvoll || beschaeftigt}
                onClick={() => benutze(g, aktiv)}
                style={{
                  minHeight: 52, borderRadius: 10, padding: '8px 12px', textAlign: 'left',
                  background: FARBE.flaeche, border: `1px solid ${FARBE.rand}`,
                  color: sinnvoll ? FARBE.text : OBERFLAECHE ? 'var(--zink)' : '#4a544f',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                }}>
                <span>
                  {g.name}
                  <span style={{ color: FARBE.gedaempft, fontSize: 11, display: 'block' }}>
                    {wetter && g.id === 'zunder' && g.wirkung.art === 'fokus' && zunderFokus(g.wirkung.punkte, wetter) < g.wirkung.punkte
                      ? `Feuchter Zunder · nur ${zunderFokus(g.wirkung.punkte, wetter)} Fokus` : g.beschreibung}
                  </span>
                </span>
                <span style={{ color: FARBE.gedaempft, fontSize: 12 }}>×{n}</span>
              </button>
            );
          })}
          <button data-kampf-zurueck onClick={() => schliesseUntermenue('beutel')}
            style={{ minHeight: 44, borderRadius: 10, background: 'transparent',
                     border: `1px solid ${FARBE.rand}`, color: FARBE.gedaempft }}>
            Zurück
          </button>
        </div>
      )}

      {wechselOffen && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {team.kaempfer.map((k, i) => {
            const faktor = Math.max(...k.elemente.map(e => elementFaktor(e, gegner.elemente)));
            const waehlbar = k.kp > 0 && i !== team.aktiv;
            return (
              <button key={k.id} disabled={!waehlbar}
                onClick={() => { team.aktiv = i; setWechselOffen(false); runde(null, true); }}
                style={{
                  minHeight: 52, borderRadius: 10, padding: '8px 12px', textAlign: 'left',
                  background: FARBE.flaeche, border: `1px solid ${FARBE.rand}`,
                  color: waehlbar ? FARBE.text : OBERFLAECHE ? 'var(--zink)' : '#4a544f',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                <span>{k.name} <span style={{ color: FARBE.gedaempft, fontSize: 11 }}>
                  {Math.max(0, k.kp)}/{k.maxKp}</span></span>
                <span style={{ fontSize: 11, color: faktor > 1 ? FARBE.signal : faktor < 1 ? FARBE.gefahr : FARBE.gedaempft }}>
                  ×{faktor}
                </span>
              </button>
            );
          })}
          <button data-kampf-zurueck onClick={() => schliesseUntermenue('wechsel')}
            style={{ minHeight: 44, borderRadius: 10, background: 'transparent',
                     border: `1px solid ${FARBE.rand}`, color: FARBE.gedaempft }}>
            Zurück
          </button>
        </div>
      )}

      {vorbei && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 0' }}>
          <div id={ergebnisId} role="status" style={{
            textAlign: 'center', color: ende === 'niederlage' ? FARBE.gefahr : FARBE.signal,
            fontSize: 18, fontWeight: 600,
          }}>
            {ende === 'sieg' ? 'Gegner besiegt'
              : ende === 'gefangen' ? reinigt ? `${gegner.name} ist wieder rein` : `${gegner.name} ist jetzt bei Ihnen`
              : ende === 'flucht' ? 'Zurückgezogen'
              : 'Niederlage'}
          </div>
          {/* Der Kampf endet nicht von selbst: Ohne Bestaetigung springt man aus dem
              Ergebnis heraus, bevor man es gelesen hat. */}
          <button aria-describedby={ergebnisId} onClick={() => {
            if (abgeschlossen.current) return;
            abgeschlossen.current = true;
            onEnde?.(ende, team.aktiv);
          }}
            style={{
              minHeight: 52, borderRadius: 10, background: FARBE.flaeche,
              border: `1px solid ${FARBE.rand}`, color: FARBE.text, fontSize: 15,
            }}>
            Weiter
          </button>
        </div>
      )}
      <style>{`
        [data-kampfmenue] button:focus { outline: 2px solid ${FARBE.signal}; outline-offset: -2px; }
        @keyframes auftakt { 0% { opacity: 0 } 15% { opacity: 1 } 80% { opacity: 1 } 100% { opacity: 0 } }
      `}</style>
    </div>
  );
}
