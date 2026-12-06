/**
 * BRACHLAND — das Menü in einem Guss (D573, nach D574): Heft · Karte · Beutel · System
 *
 * **Ein Menü statt zwei.** Bis D573 gab es das Menü (Karte/Beutel/Heft, flache Kopfleiste) und daneben den
 * Pausenbildschirm (D571). Jetzt ist die Pause der Reiter **System** (`Pausenbildschirm.tsx`). Esc/Start öffnet das
 * Menü auf System, der Menüknopf auf der Karte; die echte Pause aus D571 bleibt, wie sie ist (`spiel/spielphase.ts`).
 *
 * **Bedienung** an einer Stelle (`menueTaste`): Reiter mit **Q / E** (Gamepad LB / RB), Unterreiter mit **Z / C**
 * (LT / RT, nur das Heft hat welche), Liste mit ↑ / ↓ (W / S, Steuerkreuz) — der Fokus wählt, A/Enter löst aus, → geht
 * in die Seite (Einstellungen), ← / B / Esc zurück zur Liste, Esc / B aus der Liste schliesst. Solange das Menü offen
 * ist, erreicht **kein** Tastendruck das Spiel (Erfassungsphase am `window`, wie D571), Loslassen geht durch.
 *
 * **Aussehen** (`menueStil.tsx`, Zusatz Flo 05.12.2026): wenig Rahmen, viel Welt. Das Menü liegt links, die Welt lebt
 * dahinter weiter (`Menuewelt.tsx`, Kamera an der Figur, Spielzeit steht), zum Menü hin unscharf und dunkel. Papier nur
 * zum Lesen (Heft, Karte). Öffnen und Schliessen blenden (0,26 / 0,2 s), Reiterwechsel gleitet aus der Richtung des
 * Blätterns. Töne beim Blättern gibt es nicht — es liegt kein passender freier Ton im Bestand (A-62).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Weltdaten } from '../world/osm.js';
import { GEGENSTAENDE, FRAGMENTE, ORTE, AUFTRAEGE, WANDERFIGUREN, FIGURENLINIEN, nachMetern }
  from '../data/inhalte.js';
import { heftSeiten, notizbuch } from '../spiel/notizbuch.js';
import { menueTaste, naechsterReiter, MENUE_REITER, type MenueReiter, type PhasenZustand } from '../spiel/spielphase.js';
import { aktionenVon } from '../spieler/eingabe.js';
import { ladeMenueton, spieleMenueton } from '../ton/menueton.js';
import { HeftBuch } from './HeftBuch.js';
import { SystemReiter } from './Pausenbildschirm.js';
import { zeichneFlurkarte, zeichneFlurmarken } from './flurkarte.js';
import type { Kartenmarke } from './karte.js';
import { Liste, MENUE_STIL } from './menueStil.js';

export type Reiter = MenueReiter;

export interface MenueProps {
  welt: Weltdaten;
  /** Region (Name steht über der Karte). */
  region: string;
  beutel: Record<string, number>;
  /** Gelesene Fundstücke — die Leseliste. */
  fragmente: string[];
  besuchteOrte: string[];
  /** D572 (Heft): Aufträge mit Stand — ein angenommener steht unter seinem Geber. */
  auftraege?: Readonly<Record<string, string>>;
  /** D572 (Heft): festgehaltene Zweige der Figurenlinien (`stand.linien`). */
  linien?: Readonly<Record<string, string>>;
  /** D572 (Heft): schon aufgeschlagene Notizen (`stand.heftGesehen`) und der Rückruf, der neue dazuschreibt. */
  heftGesehen?: readonly string[];
  onHeftGesehen?: (schluessel: string[]) => void;
  /** Weltposition des Spielers. */
  spieler: [number, number];
  /** Verfolgtes Auftragsziel, falls eines gesetzt ist. */
  ziel?: { x: number; z: number; name: string };
  /** Mit welchem Reiter das Menü aufgeht (Esc/Start: System, Menüknopf: Karte). */
  start: Reiter;
  /** Spielphase (D571) — für „Fortsetzen“, Meldungen und ob es wirken kann. */
  zustand: PhasenZustand;
  kann: boolean;
  /** Ort · Tageszeit für Kopf und System. */
  ort: string;
  tageszeit: string;
  imKampf: boolean;
  /** Schliessen = Fortsetzen (nach der Blende). */
  onSchliessen: () => void;
  /** Charakter-Editor öffnen (D175) — System → Figur. */
  onFigur?: () => void;
  /** D592: System → Zum Titel / Beenden. */
  onZumTitel?: () => void;
  onBeenden?: () => void;
  /** D355: Richtungskampf an oder aus — System → Einstellungen. */
  richtung?: boolean;
  onRichtung?: (an: boolean) => void;
}

const REITER_NAME: Record<Reiter, string> = { heft: 'Heft', karte: 'Karte', beutel: 'Beutel', system: 'System' };

/** Fokussierbares in der Seite, in Lesereihenfolge. */
const BEDIENBAR = 'button:not([disabled]), input:not([disabled]), select:not([disabled])';

export function Menue(p: MenueProps) {
  const [reiter, setReiter] = useState<Reiter>(p.start);
  const [richtung, setRichtung] = useState<1 | -1>(1);
  const [schliesst, setSchliesst] = useState(false);
  const wurzel = useRef<HTMLDivElement>(null);
  const unter = useRef<((schritt: 1 | -1) => void) | null>(null);

  const schliesse = useCallback(() => {
    if (!p.kann && p.zustand.phase === 'pausiert') return;
    setSchliesst(true);
  }, [p.kann, p.zustand.phase]);
  // Blende zu Ende, dann wirklich zu (Fortsetzen); ohne Bewegung (reduzierte Bewegung) sofort.
  const zu = useRef(p.onSchliessen); zu.current = p.onSchliessen;
  // D592: Töne (A-62 (3), `ton/menueton.ts`) — Öffnen beim Aufbau, Schliessen mit der Blende, Blättern je Reiterwechsel.
  useEffect(() => { ladeMenueton(); spieleMenueton('oeffnen'); }, []);
  const ersterReiter = useRef(true);
  useEffect(() => { if (ersterReiter.current) { ersterReiter.current = false; return; } spieleMenueton('reiter'); }, [reiter]);
  useEffect(() => {
    if (!schliesst) return;
    spieleMenueton('schliessen');
    const ruhig = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => zu.current(), ruhig ? 0 : 200);
    return () => clearTimeout(t);
  }, [schliesst]);
  const blaettere = (schritt: 1 | -1) => { setRichtung(schritt); setReiter(r => naechsterReiter(r, schritt)); };

  // Nach jedem Reiterwechsel steht der Fokus auf dem gewählten Eintrag der Liste.
  useEffect(() => {
    const t = requestAnimationFrame(() => {
      const w = wurzel.current;
      const ziel = w?.querySelector<HTMLElement>('[data-zone="liste"] .mn-eintrag[aria-selected="true"]:not([disabled])')
        ?? w?.querySelector<HTMLElement>('[data-zone="liste"] .mn-eintrag:not([disabled])');
      ziel?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(t);
  }, [reiter]);

  // Tasten: alles abfangen, was das Spiel sonst sähe; eine Stelle für Reiter, Liste und Seite.
  const lage = useRef({ schliesse, schliesst });
  lage.current = { schliesse, schliesst };
  useEffect(() => {
    const runter = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      const w = wurzel.current;
      if (!w || lage.current.schliesst) return;
      const t = menueTaste(e.code, e.key, aktionenVon(e.code));
      if (!t) return;
      const a = document.activeElement instanceof HTMLElement && w.contains(document.activeElement) ? document.activeElement : null;
      const seite = w.querySelector<HTMLElement>('[data-zone="seite"]');
      const inSeite = !!a && !!seite?.contains(a);
      const listenEintraege = [...w.querySelectorAll<HTMLElement>('[data-zone="liste"] .mn-eintrag:not([disabled])')];
      const gewaehlt = () => w.querySelector<HTMLElement>('[data-zone="liste"] .mn-eintrag[aria-selected="true"]:not([disabled])') ?? listenEintraege[0];
      const pad = e.code.startsWith('Pad:');
      const regler = a instanceof HTMLInputElement && a.type === 'range' ? a : null;
      const fertig = () => e.preventDefault();

      if (t === 'reiterVor' || t === 'reiterZurueck') { blaettere(t === 'reiterVor' ? 1 : -1); fertig(); return; }
      if (t === 'unterVor' || t === 'unterZurueck') { unter.current?.(t === 'unterVor' ? 1 : -1); spieleMenueton('reiter'); fertig(); return; }
      if (t === 'umschalten' || t === 'zurueck') {
        if (inSeite) gewaehlt()?.focus(); else lage.current.schliesse();
        fertig(); return;
      }
      if (t === 'bestaetigen') { (a ?? gewaehlt())?.click(); spieleMenueton('bestaetigen'); fertig(); return; }
      if (regler && (t === 'links' || t === 'rechts')) {
        // Tastaturpfeile ändert der Regler selbst; das Steuerkreuz schiebt ihn hier um einen Schritt.
        if (!pad) return;
        const schritt = Number(regler.step) || 1;
        const neu = Math.min(Number(regler.max), Math.max(Number(regler.min), Number(regler.value) + (t === 'rechts' ? schritt : -schritt)));
        // React hört auf das native `input`-Ereignis; der Wert muss am Prototyp gesetzt werden.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(regler, String(neu));
        regler.dispatchEvent(new Event('input', { bubbles: true }));
        fertig(); return;
      }
      if (t === 'hoch' || t === 'runter') {
        if (regler && !pad) return;
        const schritt = t === 'runter' ? 1 : -1;
        spieleMenueton('wandern');
        if (inSeite && seite) {
          const bedienbar = [...seite.querySelectorAll<HTMLElement>(BEDIENBAR)];
          // Eine Zeile mit mehreren Knöpfen (An/Aus) zählt als ein Halt: zur nächsten Zeile springen.
          const zeile = (el: HTMLElement) => el.closest('.mn-wahl') ?? el;
          const halte = bedienbar.filter((el, i) => i === 0 || zeile(el) !== zeile(bedienbar[i - 1]));
          const i = halte.findIndex(el => zeile(el) === zeile(a!));
          const ziel = halte[i + schritt];
          if (ziel) (ziel.closest('.mn-wahl')?.querySelector<HTMLElement>('[aria-pressed="true"]:not([disabled])') ?? ziel).focus();
          else if (a === seite || !halte.length) seite.scrollBy({ top: schritt * 90 });
        } else if (listenEintraege.length) {
          const i = a ? listenEintraege.indexOf(a) : listenEintraege.indexOf(gewaehlt());
          listenEintraege[Math.max(0, Math.min(listenEintraege.length - 1, (i < 0 ? 0 : i + schritt)))].focus();
        }
        fertig(); return;
      }
      if (t === 'rechts') {
        if (inSeite) {
          const zeile = a!.closest('.mn-wahl');
          const knoepfe = zeile ? [...zeile.querySelectorAll<HTMLElement>(BEDIENBAR)] : [];
          knoepfe[knoepfe.indexOf(a!) + 1]?.focus();
        } else if (seite) (seite.querySelector<HTMLElement>(BEDIENBAR) ?? seite).focus({ preventScroll: true });
        fertig(); return;
      }
      if (t === 'links') {
        if (inSeite) {
          const zeile = a!.closest('.mn-wahl');
          const knoepfe = zeile ? [...zeile.querySelectorAll<HTMLElement>(BEDIENBAR)] : [];
          const i = knoepfe.indexOf(a!);
          if (i > 0) knoepfe[i - 1].focus(); else gewaehlt()?.focus();
        }
        fertig(); return;
      }
    };
    window.addEventListener('keydown', runter, true);
    return () => window.removeEventListener('keydown', runter, true);
  }, []);

  const stil = useMemo(() => <style>{MENUE_STIL}</style>, []);
  return (
    <div ref={wurzel} className="mn" role="dialog" aria-modal="true" aria-label="Menü" data-schliesst={schliesst ? '1' : '0'}>
      {stil}
      <div className="mn-unschaerfe" />
      <div className="mn-dunkel" />
      <div className="mn-spalte">
        <div className="mn-kopf">
          <div className="mn-reiter" role="tablist" aria-label="Reiter">
            <span className="mn-taste" title="Taste Q, Gamepad LB">Q</span>
            {MENUE_REITER.map(r => (
              <button key={r} role="tab" aria-selected={r === reiter} tabIndex={-1}
                onClick={() => { setRichtung(MENUE_REITER.indexOf(r) >= MENUE_REITER.indexOf(reiter) ? 1 : -1); setReiter(r); }}>
                {REITER_NAME[r]}
              </button>
            ))}
            <span className="mn-taste" title="Taste E, Gamepad RB">E</span>
          </div>
          <div className="mn-lage">{p.ort} · {p.tageszeit}</div>
        </div>
        <div className="mn-strich" />
        <div key={reiter} className="mn-gleit" data-von={richtung} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {reiter === 'heft' && <Heft {...p} unter={unter} />}
          {reiter === 'karte' && <KartenReiter {...p} />}
          {reiter === 'beutel' && <BeutelReiter {...p} />}
          {reiter === 'system' && <SystemReiter zustand={p.zustand} kann={p.kann} ort={p.ort} tageszeit={p.tageszeit}
            imKampf={p.imKampf} onFortsetzen={schliesse} richtung={p.richtung} onRichtung={p.onRichtung} onFigur={p.onFigur}
            onZumTitel={p.onZumTitel} onBeenden={p.onBeenden} />}
        </div>
        <div className="mn-fuss">
          <span><span className="mn-taste">↑</span><span className="mn-taste">↓</span> wählen</span>
          <span><span className="mn-taste">Enter</span> öffnen</span>
          <span><span className="mn-taste">Esc</span> zurück</span>
          <button className="mn-zu" onClick={schliesse} disabled={!p.kann && p.zustand.phase === 'pausiert'} style={{ marginLeft: 'auto' }}>
            Schliessen
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Karte

/**
 * Karte als alte Flurkarte in Tinte mit Nachträgen in Bleistift (`flurkarte.ts`, D578) auf Papier. Links die Liste dessen, was eingezeichnet ist — wählen
 * legt einen Messingring auf die Stelle. Nur Selbstgefundenes (wie seit D83): besuchte Orte, gelesene Fundstücke,
 * das verfolgte Ziel, der eigene Standort ohne Blickrichtung.
 */
function KartenReiter(p: MenueProps) {
  const blatt = useRef<HTMLCanvasElement>(null);
  const grund = useRef<{ canvas: HTMLCanvasElement; px: number; breite: number; tiefe: number } | null>(null);
  const huelle = useRef<HTMLDivElement>(null);
  const [kante, setKante] = useState(0);
  const [wahl, setWahl] = useState<string>('du');
  const [schrift, setSchrift] = useState(0);

  const marken = useMemo(() => {
    const m: (Kartenmarke & { id: string })[] = [{ id: 'du', x: p.spieler[0], z: p.spieler[1], art: 'spieler', name: 'Ich' }];
    // Nur **besuchte** Orte und **gelesene** Fundstücke. Eine Karte, die alles verrät, ersetzt das Suchen.
    for (const id of p.besuchteOrte) {
      const o = ORTE.get(id);
      if (!o) continue;
      const [x, z] = nachMetern(o.ort, p.welt.bbox);
      m.push({ id: `ort:${id}`, x, z, art: o.art === 'zuflucht' ? 'zuflucht' : 'ort', name: o.name });
    }
    if (p.ziel) m.push({ id: 'ziel', x: p.ziel.x, z: p.ziel.z, art: 'ziel', name: p.ziel.name });
    for (const id of p.fragmente) {
      const f = FRAGMENTE.get(id);
      if (!f) continue;
      const [x, z] = nachMetern(f.ort, p.welt.bbox);
      m.push({ id: `fund:${id}`, x, z, art: 'fund', name: f.titel });
    }
    return m;
  }, [p.besuchteOrte, p.fragmente, p.ziel, p.spieler, p.welt.bbox]);

  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    const messe = () => setKante(Math.max(200, Math.floor(Math.min(el.clientWidth - 36, Math.max(260, el.clientHeight - 120), 900))));
    messe();
    const ro = new ResizeObserver(messe);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Handschrift erst nach dem Laden der Schrift richtig — dann neu zeichnen.
  useEffect(() => { let an = true; void document.fonts?.ready.then(() => { if (an) setSchrift(s => s + 1); }); return () => { an = false; }; }, []);

  useEffect(() => {
    const c = blatt.current;
    if (!c || !kante) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(kante * dpr);
    // Grundblatt einmal je Grösse (Höhenlinien kosten), Marken jedes Mal darüber.
    if (!grund.current || grund.current.px !== px) {
      const g = document.createElement('canvas');
      g.width = px; g.height = px;
      const gctx = g.getContext('2d');
      if (!gctx) return;
      const m = zeichneFlurkarte(gctx, p.welt, px);
      grund.current = { canvas: g, px, breite: m.breiteMeter, tiefe: m.tiefeMeter };
    }
    c.width = px; c.height = px;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const gr = grund.current;
    ctx.drawImage(gr.canvas, 0, 0);
    const i = marken.findIndex(m => m.id === wahl);
    zeichneFlurmarken(ctx, marken, px, gr.breite, gr.tiefe, i < 0 ? null : i);
  }, [p.welt, marken, kante, wahl, schrift]);

  const eintraege = marken.map(m => ({
    id: m.id, text: m.name ?? '',
    leise: m.art === 'spieler' ? 'hier' : m.art === 'zuflucht' ? 'Zuflucht' : m.art === 'ziel' ? 'Ziel' : m.art === 'fund' ? 'gelesen' : 'Ort',
  }));
  return (
    <div className="mn-koerper">
      <Liste name="Auf der Karte" eintraege={eintraege} wahl={wahl} onWahl={setWahl} />
      <div ref={huelle} className="mn-seite" data-zone="seite" tabIndex={-1} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="mn-papierblatt" style={{
          padding: '12px 18px 16px', boxSizing: 'border-box', color: '#2f2a24',
          background: `#cbbb96 url(${import.meta.env.BASE_URL ?? '/'}material/heft-papier.webp) 0 0 / 512px`, backgroundBlendMode: 'multiply',
          boxShadow: 'inset 0 0 40px rgba(96, 66, 30, .38), 0 8px 26px rgba(0,0,0,.5)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, width: kante || undefined }}>
            {/* Gedruckt: der Blattkopf der alten Flurkarte. In Bleistift darüber: der Name, den das Tal heute trägt. */}
            <span style={{ fontSize: 15, letterSpacing: 3, textTransform: 'uppercase', color: '#3a3226' }}>Flurkarte</span>
            <span style={{ fontFamily: '"Heft Hand", "Caveat", cursive', fontWeight: 500, fontSize: 30, color: '#47464a' }}>{p.region}</span>
          </div>
          <canvas ref={blatt} style={{ width: kante || 1, height: kante || 1, display: 'block', marginTop: 4 }} />
          <div style={{ fontSize: 16, fontStyle: 'italic', color: '#6a5c48', marginTop: 6, width: kante || undefined }}>
            Gedruckt ist, wie es war. Mit Bleistift dazu, was ich selbst gesehen habe — der Rest stimmt nicht mehr überall.
          </div>
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- Beutel

function BeutelReiter(p: MenueProps) {
  const vorrat = Object.entries(p.beutel).filter(([id, n]) => n > 0 && GEGENSTAENDE.has(id));
  const [wahl, setWahl] = useState<string | null>(vorrat[0]?.[0] ?? null);
  const g = wahl ? GEGENSTAENDE.get(wahl) : undefined;
  return (
    <div className="mn-koerper">
      <Liste name="Beutel" leer="Leer. Ein Faden, ein paar Krümel."
        eintraege={vorrat.map(([id, n]) => ({ id, text: GEGENSTAENDE.get(id)!.name, leise: `×${n}` }))}
        wahl={wahl} onWahl={setWahl} />
      <div className="mn-seite mn-dunkelseite" data-zone="seite" tabIndex={-1}>
        {g ? (
          <>
            <h2 className="mn-titel" style={{ textTransform: 'none', letterSpacing: 0.5, fontSize: 30 }}>{g.name}</h2>
            <p className="mn-vorwort">{p.beutel[wahl!]} Stück im Beutel</p>
            <p style={{ margin: 0 }}>{g.beschreibung}</p>
          </>
        ) : <p className="mn-vorwort">Was man trägt, steht hier. Im Moment trägt man nichts.</p>}
      </div>
    </div>
  );
}

/**
 * Das Heft (D572, Quests v1 §2.3, A-27 (1)): wörtlich, was gesagt, gesehen und gelesen wurde — nach Person, Ort und
 * Fundstück (`spiel/notizbuch.ts` `heftSeiten`), gezeigt als Notizbuch der Welt (`HeftBuch.tsx`). Kein Ziel, keine
 * Zählung, keine Marke. Die Herkunft der Modelle steht seit D573 unter System.
 */
function Heft(p: MenueProps & { unter: React.MutableRefObject<((schritt: 1 | -1) => void) | null> }) {
  const seiten = useMemo(() => heftSeiten(notizbuch(
    { fragmente: p.fragmente, orte: p.besuchteOrte, auftraege: p.auftraege ?? {}, linien: p.linien ?? {} },
    { fragmente: [...FRAGMENTE.values()], orte: [...ORTE.values()], auftraege: AUFTRAEGE, figuren: WANDERFIGUREN, linien: FIGURENLINIEN },
  )), [p.fragmente, p.besuchteOrte, p.auftraege, p.linien]);
  return <HeftBuch seiten={seiten} gesehen={p.heftGesehen} onGesehen={p.onHeftGesehen} unter={p.unter} />;
}

