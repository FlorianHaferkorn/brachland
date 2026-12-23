/**
 * BRACHLAND — Tierleben (D591): was ein Tier zwischen den Clips tut, rein, ohne three.js.
 *
 * Flo 06.12.2026: „Die Tiere müssen sich bewegen, Atmung muss man sehen. Der Schwanz ist nicht einfach immer
 * waagrecht.“ Diese Schicht liegt **über** den Clips der Zielbild-Tiere und rechnet nur Darstellung:
 *
 * - **Anstrengung** 0…1 aus Tempo und Kampf, mit Anstieg in Sekunden und Erholung über eine halbe Minute.
 * - **Atmung**: Rate und Tiefe je Art zwischen Ruhe und Last (Werte mit Quelle in `content/tierleben.json`).
 *   Einatmen kürzer als Ausatmen. Ausgabe ist der Hub in Metern für den Formschlüssel `atmen` am Netz.
 * - **Schwanz** als gedämpfte Federkette je Glied: Ruhewinkel hängt je Art, Erregung hebt ihn, Beschleunigung
 *   und Wende lenken ihn aus (Trägheit), der Gang schwingt ihn seitlich. Jedes Glied folgt dem vorigen — die
 *   Welle läuft zur Spitze.
 * - **Ohren** zucken einzeln (Leerlauf), stellen sich beim Sichern nach vorn, schwingen beim Halt nach.
 * - **Hals/Kopf** kommen beim Anhalten nach (Feder), und der Leerlauf hebt, senkt, sichert und verlagert Gewicht.
 *   Zufall mit Saat: dieselbe Saat, dieselbe Folge.
 * - **LOD** nach Bildhöhe des Tiers mit Hysterese (A-64, Punkt 4).
 *
 * Wirkt **nicht** auf Kampfwerte, Trefferkapseln oder Tempo: Die Eingabe wird nur gelesen, nichts geht zurück
 * in die Regel (`src/kampf/echtzeit.ts`).
 *
 * Winkel in Grad wie in `content/tierleben.json`. Schwanz-Nicken: Grad **unter** der Rückenlinie nach hinten
 * (0 = waagerecht, 90 = lotrecht hinab, negativ = über den Rücken). Schwanz-Gier positiv = Spitze nach links.
 * Kopf-Nicken positiv = Kopf senkt sich (wie `ansage.ts`), Gier positiv = nach links, Rollen positiv = links.
 */
import ROH from '../../content/tierleben.json';
import type { Tierleben, TierlebenArt } from '../data/schema.js';

/** Werte aus `content/tierleben.json`, geprüft von `npm run validate` (Schema `Tierleben`). */
export const TIERLEBEN = ROH as Tierleben;

/** Was die Schicht je Bild liest. Alles Messwerte des Rumpfs im Körperrahmen. */
export interface TierEingabe {
  dt: number;
  /** Tempo über Grund (m/s). */
  tempo: number;
  /** Beschleunigung längs (m/s², positiv = schneller werdend). */
  laengs: number;
  /** Querbeschleunigung (m/s², positiv = Kurve nach links, Zentripetal zeigt nach links). */
  quer: number;
  /** Kampf läuft (Vorlauf, Aktiv, Erholung) — hebt die Anstrengung. */
  kampf: boolean;
  /** Erregung 0…1 (Kampf, Flucht, Treffer). */
  erregung: number;
  /** Phase des Gangs 0…1 (ein Doppelschritt) oder null im Stand. */
  gangPhase: number | null;
}

export interface TierAusgabe {
  /** Atemhub in m (Spielmassstab, inkl. Lesbarkeit) — Gewicht des Formschlüssels `atmen` ist hub / 0,01. */
  atemHub: number;
  anstrengung: number;
  /** Absoluter Nickwinkel je Schwanzglied (Grad unter der Rückenlinie). */
  schwanzNick: number[];
  /** Seitlicher Winkel je Glied (Grad, gegen die Rückenlinie). */
  schwanzGier: number[];
  /** Zusatz-Nicken der Ohren (Grad, positiv = nach vorn gestellt). */
  ohrL: number; ohrR: number;
  /** Zusatz für Kopf und Rumpf (Grad). */
  kopfNick: number; kopfGier: number; rumpfRoll: number;
  /** Laufendes Leerlauf-Ereignis (zur Anzeige und für Tests). */
  ereignis: Ereignis | null;
}

export type Ereignis = 'gewicht' | 'kopfSenken' | 'kopfHeben' | 'ohr' | 'sichern';
const EREIGNISSE: Ereignis[] = ['gewicht', 'kopfSenken', 'kopfHeben', 'ohr', 'sichern'];

/** Reproduzierbarer Zufall (mulberry32). */
export function zufallMitSaat(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const klemme01 = (x: number) => Math.max(0, Math.min(1, x));
/** Exponentielle Annäherung mit Zeitkonstante tau. */
const naehere = (x: number, ziel: number, tau: number, dt: number) => x + (ziel - x) * (1 - Math.exp(-dt / Math.max(tau, 1e-6)));

/** Gedämpfte Feder auf ein Ziel, mit Fremdbeschleunigung; in Teilschritten stabil auch bei hohen Frequenzen. */
interface Zweig { x: number; v: number }
function federZiel(f: Zweig, ziel: number, hz: number, zeta: number, antrieb: number, dt: number): void {
  const w = 2 * Math.PI * hz;
  const n = Math.max(1, Math.ceil(dt * w / 0.5));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    const a = w * w * (ziel - f.x) - 2 * zeta * w * f.v + antrieb;
    f.v += a * h;
    f.x += f.v * h;
  }
}

/** Atemform 0…1 über eine Periode: Einatmen (Anteil `ein`) glatt hinauf, Ausatmen länger und weich hinab. */
export function atemForm(phase: number, ein: number): number {
  const p = phase - Math.floor(phase);
  if (p < ein) return 0.5 - 0.5 * Math.cos(Math.PI * p / ein);
  return 0.5 + 0.5 * Math.cos(Math.PI * (p - ein) / (1 - ein));
}


export class Tierschicht {
  readonly art: TierlebenArt;
  private readonly w: Tierleben;
  private zufall: () => number;
  private anstr = 0;
  private erreg = 0;
  private atemPhase = 0;
  private schwanzN: Zweig[];
  private schwanzG: Zweig[];
  private ohrL: Zweig = { x: 0, v: 0 };
  private ohrR: Zweig = { x: 0, v: 0 };
  private kopfN: Zweig = { x: 0, v: 0 };
  private kopfG: Zweig = { x: 0, v: 0 };
  private roll: Zweig = { x: 0, v: 0 };
  private bisNaechstes: number;
  private ereignis: Ereignis | null = null;
  private ereignisZeit = 0;
  private ereignisSeite = 1;

  constructor(werte: Tierleben, art: string, saat: number) {
    const a = werte.arten[art];
    if (!a) throw new Error(`tierleben: keine Art „${art}“`);
    this.w = werte; this.art = a;
    this.zufall = zufallMitSaat(saat);
    this.atemPhase = this.zufall();
    this.schwanzN = a.schwanz.ruheGrad.map(g => ({ x: g, v: 0 }));
    this.schwanzG = a.schwanz.ruheGrad.map(() => ({ x: 0, v: 0 }));
    this.bisNaechstes = this.pause();
  }

  private pause(): number { return this.art.leerlauf.pauseMittel * (0.5 + this.zufall()); }

  private waehle(): Ereignis | null {
    const g = this.art.leerlauf.gewichte;
    const erlaubt = EREIGNISSE.map(e => (e === 'ohr' && !this.art.ohren ? 0 : g[e]));
    const summe = erlaubt.reduce((s, x) => s + x, 0);
    if (summe <= 0) return null;
    let r = this.zufall() * summe;
    for (let i = 0; i < EREIGNISSE.length; i++) { r -= erlaubt[i]; if (r <= 0) return EREIGNISSE[i]; }
    return EREIGNISSE[EREIGNISSE.length - 1];
  }

  /** Ein Bild weiter. Liest nur die Eingabe; nichts geht zurück in die Regel. */
  schritt(e: TierEingabe): TierAusgabe {
    const dt = Math.max(0, Math.min(e.dt, 0.1));
    const A = this.w.anstrengung, art = this.art, R = this.w.regel, DAUER = R.dauer, KETTE = R.kette, TG = R.traegheitGrad;

    // Anstrengung: Ziel aus Tempo und Kampf; steigt rasch, klingt über die Erholung ab.
    const ziel = Math.max(klemme01((e.tempo - A.laufAb) / (A.vollBei - A.laufAb)), e.kampf ? A.kampf : 0);
    this.anstr = naehere(this.anstr, ziel, ziel > this.anstr ? A.anstieg : A.erholung, dt);
    this.erreg = naehere(this.erreg, klemme01(e.erregung), e.erregung > this.erreg ? 0.3 : 2.5, dt);

    // Atmung.
    const hz = art.atem.ruheHz + (art.atem.lastHz - art.atem.ruheHz) * this.anstr;
    this.atemPhase = (this.atemPhase + hz * dt) % 1;
    const tiefe = (art.atem.ruheTiefe + (art.atem.lastTiefe - art.atem.ruheTiefe) * this.anstr) * this.w.lesbarkeit;
    const atemHub = tiefe * atemForm(this.atemPhase, art.atem.einAnteil);

    // Leerlauf: nur, wenn das Tier ruhig steht.
    const ruhig = e.tempo < 0.25 && !e.kampf && this.erreg < 0.3;
    if (this.ereignis) {
      this.ereignisZeit += dt;
      if (this.ereignisZeit >= DAUER[this.ereignis] || !ruhig) { this.ereignis = null; this.bisNaechstes = this.pause(); }
    } else if (ruhig) {
      this.bisNaechstes -= dt;
      if (this.bisNaechstes <= 0) {
        this.ereignis = this.waehle(); this.ereignisZeit = 0; this.ereignisSeite = this.zufall() < 0.5 ? -1 : 1;
        if (!this.ereignis) this.bisNaechstes = this.pause();
      }
    } else this.bisNaechstes = Math.max(this.bisNaechstes, 1);
    // Hüllkurve: sanft hinein, halten, sanft heraus.
    const huelle = this.ereignis ? Math.sin(Math.PI * Math.min(1, this.ereignisZeit / DAUER[this.ereignis])) ** 0.6 : 0;
    const L = art.leerlauf;
    let kN = 0, kG = 0, rR = 0, oL = 0, oR = 0;
    switch (this.ereignis) {
      case 'gewicht': rR = L.gewichtGrad * this.ereignisSeite * huelle; break;
      case 'kopfSenken': kN = L.kopfSenkenGrad * huelle; break;
      case 'kopfHeben': kN = -L.kopfHebenGrad * huelle; break;
      case 'sichern': kN = -L.sichernGrad * huelle; kG = L.sichernGier * this.ereignisSeite * Math.sin(Math.PI * 2 * Math.min(1, this.ereignisZeit / DAUER.sichern)) * 0.8;
        if (art.ohren) { oL = oR = art.ohren.vornGrad * huelle; } break;
      case 'ohr': if (art.ohren) {
        const z = this.ereignisZeit < art.ohren.zuckDauer ? art.ohren.zuckGrad : 0;
        if (this.ereignisSeite > 0) oL = z; else oR = z;
      } break;
    }
    // Erregung: Ohren nach vorn, Kopf etwas hoch.
    if (art.ohren) { oL += art.ohren.vornGrad * this.erreg; oR += art.ohren.vornGrad * this.erreg; }
    kN -= L.kopfHebenGrad * 0.5 * this.erreg;

    // Hals/Kopf: Trägheit beim Bremsen (Kopf nickt vor, positiv = senkt sich) und in der Kurve (schwingt nach aussen).
    const H = art.hals;
    federZiel(this.kopfN, kN, H.hz, H.daempfung, -e.laengs * H.traegheit * TG, dt);
    federZiel(this.kopfG, kG, H.hz, H.daempfung, -e.quer * H.traegheit * TG, dt);
    federZiel(this.roll, rR, H.hz * 0.6, 0.8, 0, dt);
    if (art.ohren) {
      const O = art.ohren;
      federZiel(this.ohrL, oL, O.hz, O.daempfung, -e.laengs * O.traegheit * TG, dt);
      federZiel(this.ohrR, oR, O.hz, O.daempfung, -e.laengs * O.traegheit * TG, dt);
    }

    // Schwanz als Federkette.
    const S = art.schwanz, n = S.glieder.length;
    let gangSchwung = 0;
    if (e.gangPhase !== null) {
      // Seitlicher Schwung im Takt des Doppelschritts, mit dem Tempo bis zur vollen Weite.
      gangSchwung = S.gangGrad * Math.min(1, e.tempo / 2) * Math.sin(2 * Math.PI * e.gangPhase);
    }
    let vorN = 0, vorG = 0;
    for (let i = 0; i < n; i++) {
      const basis = S.ruheGrad[i] + (S.erregtGrad[i] - S.ruheGrad[i]) * this.erreg;
      // Im Lauf trägt die Fahrt den Schwanz Richtung waagerecht (Luftwiderstand, Steuer): je schneller, desto mehr.
      const fahrt = Math.min(1, e.tempo / 6) * 0.45;
      // Im Stand lebt die Wurzel mit: Einatmen hebt sie um bis zu 2° (der Rumpf weitet sich), verlagertes Gewicht
      // schwenkt sie zur Gegenseite (Becken kippt, ×3 der Rumpfneigung) — die Kette trägt es zur Spitze.
      const zielN = basis * (1 - fahrt) + KETTE * vorN - (i === 0 ? 2 * atemHub / Math.max(tiefe, 1e-9) : 0);
      const zielG = (i === 0 ? gangSchwung - 3 * this.roll.x : 0) + KETTE * vorG;
      const rang = (i + 1) / n;
      // Trägheit: beim Beschleunigen bleibt die Spitze zurück (hängt tiefer), beim Bremsen schlägt sie hoch.
      const traeg = S.traegheit * TG * rang;
      federZiel(this.schwanzN[i], zielN, S.hz[i], S.daempfung, e.laengs * traeg, dt);
      federZiel(this.schwanzG[i], zielG, S.hz[i], S.daempfung, -e.quer * traeg, dt);
      vorN = this.schwanzN[i].x - basis * (1 - fahrt);
      vorG = this.schwanzG[i].x;
      // Physik (D398): Gelenke haben Anschläge — kein Glied über 120° oder 90° über den Rücken, seitlich ±70°.
      this.schwanzN[i].x = Math.max(-90, Math.min(120, this.schwanzN[i].x));
      this.schwanzG[i].x = Math.max(-70, Math.min(70, this.schwanzG[i].x));
    }

    return {
      atemHub, anstrengung: this.anstr,
      schwanzNick: this.schwanzN.map(z => z.x), schwanzGier: this.schwanzG.map(z => z.x),
      ohrL: this.ohrL.x, ohrR: this.ohrR.x,
      kopfNick: this.kopfN.x, kopfGier: this.kopfG.x, rumpfRoll: this.roll.x,
      ereignis: this.ereignis,
    };
  }
}

/**
 * LOD nach Bildhöhe (A-64, Punkt 4): 0 = volles Netz, 1 = LOD1. Schaltet erst jenseits der Hysterese um, damit
 * es an der Schwelle nicht flackert.
 */
export function lodStufe(bisher: 0 | 1, hoehe: number, abstand: number, fovGrad: number, bildHoehePx: number, pixel: number, hysterese: number): 0 | 1 {
  const px = hoehe / (2 * Math.max(abstand, 1e-3) * Math.tan(fovGrad * Math.PI / 360)) * bildHoehePx;
  if (bisher === 0) return px < pixel * (1 - hysterese) ? 1 : 0;
  return px > pixel * (1 + hysterese) ? 0 : 1;
}

/** Bildhöhe eines Objekts in Pixeln (für Anzeige und Test). */
export function bildPixel(hoehe: number, abstand: number, fovGrad: number, bildHoehePx: number): number {
  return hoehe / (2 * Math.max(abstand, 1e-3) * Math.tan(fovGrad * Math.PI / 360)) * bildHoehePx;
}
