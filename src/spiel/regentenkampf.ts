/**
 * BRACHLAND — Regenten im Echtzeitkampf (D905, ADR-0007 §4 Schritt 5)
 *
 * Ein Regent ist kein größeres Tier. Er liegt oder steht an seinem Ort, dreht schwer, kündigt lange an und schaltet bei
 * zwei Schwellen sein Protokoll um. Welche Schläge er hat und wie schnell sie kommen, steht in `content/regentenkampf/`,
 * Elemente und Schwellen in `content/regenten/`. Treffer, Rolle, Parade und Ausdauer rechnet `src/kampf/echtzeit.ts`
 * unverändert: Hier steht nur, was er tut (`friedlich` schaltet das übliche Gegnerverhalten ab).
 *
 *   - Er wählt nach der Lage: Winkel zur Körperachse, Abstand, Phase. Nie zweimal denselben, wenn ein anderer passt.
 *   - Beim Phasenwechsel steht er `umschalten` Sekunden offen. Kein Hieb überspringt eine Phase.
 *   - Er lässt sich weder werfen noch schieben. Parade und Haltungsbruch öffnen ihn.
 *   - Körperachse und Zielrichtung sind zweierlei: Ein sechs Meter langer Wels schlägt zur Seite, ohne sich zu drehen.
 *
 * Reines Modul ohne three.js und React.
 */
import { SCHRITT, SPIELERIN, blickAuf, neuerKaempfer, setzeSchlagAn, simuliere, vorwaerts, winkelDiff,
  type Kaempfer, type Kampfwelt, type KampfWerte, type Schieber, type Treffer } from '../kampf/echtzeit.js';
import type { Regent, Regentenkampf } from '../data/schema.js';

/** Wassertiefe in m, oberhalb derer die Wasserangriffe treffen können. */
export const REGENT_WASSER = 0.15;
const GRAD = Math.PI / 180;
type Schlag = KampfWerte['schlag'];
type Hieb = Regentenkampf['schlaege'][number];
export interface Regentenschlag { daten: Hieb; schlag: Schlag; kette: Schlag[] }

export interface Regentenlauf {
  daten: Kampffassung;
  schlaege: Regentenschlag[];
  schwellen: number[];
  elemente: Regent['phasen'][number]['elemente'][];
  /** Ort, an dem er liegt, und Richtung seines Körpers. */
  x0: number; z0: number; achse: number;
  /** 0, 1, 2 … */
  phase: number;
  /** Sekunden bis zum nächsten Angriff. */
  pause: number;
  /** Wohin der laufende Schlag zielt (rad), und welcher es ist. */
  ziel: number; laufend: Regentenschlag | null; zuletzt: string;
  /** Zustand des Würfels: derselbe Kampf läuft bei jeder Bildrate gleich. */
  wuerfel: number;
  /** Nur die Bildprobe zählt mitlaufende Teilschritte und merkt die Zielrichtung bei der Ansage. */
  bildtakt?: { schritte: number; ansageziel?: number };
}
export interface Regentenumgebung { schiebe?: Schieber; /** Steht jemand an dieser Stelle im Wasser? */ imWasser?: (x: number, z: number) => boolean }
export type Regentenereignis = { art: 'phase'; phase: number } | { art: 'ansage'; move: string; dauer: number };

const schlagAus = ({ halbwinkelGrad, ...s }: Omit<Regentenkampf['schlaege'][number], 'move' | 'winkel' | 'phasen' | 'kette' | 'abstand' | 'nurImWasser'>, name: string): Schlag =>
  ({ ...s, name, halbwinkel: halbwinkelGrad * GRAD, kosten: 0 });

/** Kampfdaten mit dem Takt des Modells: `takt`-mal so lang wie die Bewegungen in der Modelldatei. */
export type Kampffassung = Regentenkampf & { takt?: number };
/**
 * D1313: Kampfdaten für das grosse Modell; ohne `gross` unverändert. D1318: Bei `m`-facher Länge fällt ein Arm √m-mal so lange (Froude). Alle Dauern wachsen
 * deshalb um `takt`, auch das Trefferfenster; das Nachdrehen wird um denselben Faktor langsamer, damit der Schlag gleich weit mitgeht.
 */
export function grosseFassung(d: Regentenkampf): Kampffassung {
  if (!d.gross) return d;
  const { koerper, reichweiten, takt, schaden, pausen } = d.gross;
  return { ...d, koerper, takt, pausen, betaeubt: d.betaeubt * takt, umschalten: d.umschalten * takt,
    schlaege: d.schlaege.map(s => ({ ...s, reichweite: reichweiten[s.move], vorlauf: s.vorlauf * takt, aktiv: s.aktiv * takt, erholung: s.erholung * takt, nachdrehen: s.nachdrehen / takt, schaden: Math.round(s.schaden * schaden) })) };
}

/** Kampfwelt und Lauf für einen Regenten an seinem Ort. `name` liefert den Anzeigenamen eines Moves. */
export function baueRegentenkampf(d: Kampffassung, r: Pick<Regent, 'phasen'>, ort: { x: number; z: number; achse: number },
  figur: { x: number; z: number; blick: number }, saat = 1, name: (move: string) => string = m => m): { welt: Kampfwelt; lauf: Regentenlauf } {
  const schlaege = d.schlaege.map(daten => {
    const { move, winkel: _w, phasen: _p, kette, abstand: _a, nurImWasser: _n, ...s } = daten;
    return { daten, schlag: schlagAus(s, name(move)), kette: (kette ?? []).map(k => schlagAus(k, name(move))) };
  });
  const werte: KampfWerte = {
    schlag: schlaege[0].schlag, elemente: r.phasen[0].elemente, rolle: { dauer: 0, unverwundbarVon: 0, unverwundbarBis: 0, strecke: 0, kosten: 0 },
    lebenMax: d.leben, haltungMax: d.haltung, haltungErholung: d.haltungErholung, haltungRuhe: d.haltungRuhe, betaeubt: d.betaeubt,
    radius: d.koerper.radius, hoehe: d.koerper.hoehe, halbLaenge: d.koerper.halbLaenge,
  };
  const g = neuerKaempfer(d.id, werte, ort.x, ort.z, ort.achse);
  return {
    welt: { spielerin: neuerKaempfer('spielerin', SPIELERIN, figur.x, figur.z, figur.blick), gegner: [g], ziel: d.id, friedlich: true },
    lauf: { daten: d, schlaege, schwellen: r.phasen.slice(1).map(p => p.abKpAnteil), elemente: r.phasen.map(p => p.elemente),
      x0: ort.x, z0: ort.z, achse: ort.achse, phase: 0, pause: d.pausen[0], ziel: ort.achse, laufend: null, zuletzt: '', wuerfel: saat >>> 0 },
  };
}

function wuerfle(l: Regentenlauf): number {
  l.wuerfel = (l.wuerfel + 0x6d2b79f5) >>> 0;
  let t = l.wuerfel;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Was die Darstellung vom Kampf wissen muss. D1311: `move`, `zeit` seit Beginn der Phase und `dauer` einer Betäubung kommen aus dem Kampf selbst,
 * damit eine Bewegung auf den Punkt trifft, auch nach einem Trefferstopp. D1318: Beide stehen im Takt des Modells, nicht in Sekunden des Kampfs.
 */
export interface Regentenbild {
  x: number; z: number; achse: number; ziel: number; phase: Kaempfer['phase']; anteil: number; move: string; zeit: number; dauer?: number;
  /** Nur mit regententakt. dt in Kampfsekunden, zeit und dauer weiter in Modellsekunden. */
  dt?: number; ansageziel?: number; hub?: number;
  /** D1787: Abschnitt des Kampfs, 0 bis 2. */ stufe: number;
}

/** D905, aus Regentenort: Höhe in m und Zug pro Sekunde der gemeinsamen Platzhalterbewegung. */
export const REGENTENHUB = .35, REGENTENZUG = 8;

/** Der Hub folgt beim Ausholen der vorhandenen Spannung. Der Rückweg behält den
 * Zug von 8/s bei, abgetastet im Kampfschritt und auf die beiden Endpunkte der Erholung
 * normiert. So schleppt der zweite Kesselschlag keinen Rest des ersten mit. */
function schlaghub(g: Kaempfer, anteil: number): number {
  if (g.phase === 'vorlauf') return REGENTENHUB * anteil;
  if (g.phase === 'aktiv') return REGENTENHUB;
  const rest = (t: number) => (1 - REGENTENZUG * SCHRITT) ** (t / SCHRITT);
  const ende = rest(g.schlag.erholung);
  return REGENTENHUB * (rest(g.zeit) - ende) / (1 - ende);
}

export function regentenbild(l: Regentenlauf, g: Kaempfer,
  anteil = g.phase === 'vorlauf' ? Math.min(1, g.zeit / g.schlag.vorlauf) : g.phase === 'aktiv' ? 1 : 0): Regentenbild {
  const takt = l.daten.takt ?? 1;
  const b: Regentenbild = {
    x: g.x, z: g.z, achse: l.achse, ziel: l.ziel, phase: g.phase, anteil, stufe: l.phase,
    move: l.laufend?.daten.move ?? '', zeit: g.zeit / takt,
    dauer: g.phase === 'betaeubt' ? (g.betaeubtFuer ?? g.werte.betaeubt) / takt : undefined,
  };
  if (l.bildtakt) {
    b.dt = l.bildtakt.schritte * SCHRITT;
    if (g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung') {
      if (l.daten.fest) b.ansageziel = l.bildtakt.ansageziel;
      else b.hub = schlaghub(g, anteil);
    } else b.move = '';
  }
  return b;
}

/** Abstand vom Körperrand und nächster Punkt der Körperachse. */
export function amKoerper(l: Regentenlauf, g: Pick<Kaempfer, 'x' | 'z'>, x: number, z: number): { rand: number; px: number; pz: number } {
  const [bx, bz] = vorwaerts(l.achse), h = l.daten.koerper.halbLaenge;
  const t = Math.max(-h, Math.min(h, (x - g.x) * bx + (z - g.z) * bz));
  const px = g.x + bx * t, pz = g.z + bz * t;
  return { rand: Math.hypot(x - px, z - pz) - l.daten.koerper.radius, px, pz };
}

/** Welche Schläge jetzt passen. Leer heißt: Er wartet oder rückt nach. */
export function moeglich(l: Regentenlauf, g: Kaempfer, s: Kaempfer, u: Regentenumgebung = {}): Regentenschlag[] {
  const d = Math.hypot(s.x - g.x, s.z - g.z), grad = Math.abs(winkelDiff(l.achse, blickAuf(g.x, g.z, s.x, s.z))) / GRAD;
  const { rand } = amKoerper(l, g, s.x, s.z), nr = l.phase + 1;
  return l.schlaege.filter(({ daten: h }) => h.phasen[0] <= nr && h.phasen[1] >= nr && grad >= h.winkel[0] && grad <= h.winkel[1]
    && d - s.werte.radius <= h.reichweite * 0.95 && rand >= (h.abstand ?? 0) && (!h.nurImWasser || !!u.imWasser?.(s.x, s.z)));
}

function denke(l: Regentenlauf, w: Kampfwelt, u: Regentenumgebung, h: number, raus: Regentenereignis[]): void {
  const g = w.gegner[0], s = w.spielerin, zuihr = blickAuf(g.x, g.z, s.x, s.z);
  if (g.phase === 'vorlauf') {
    const weit = g.schlag.nachdrehen * h, d = winkelDiff(l.ziel, zuihr);
    l.ziel += Math.max(-weit, Math.min(weit, d));
  }
  if (g.phase !== 'bereit') return;
  const abstand = Math.hypot(s.x - g.x, s.z - g.z);
  if (abstand > l.daten.wach) return;
  const dreh = winkelDiff(l.achse, zuihr), max = (l.daten.drehrate ?? 0) * h;
  l.achse += Math.max(-max, Math.min(max, dreh));
  l.pause = Math.max(0, l.pause - h);
  const passt = moeglich(l, g, s, u);
  if (l.pause <= 0 && passt.length) {
    const andere = passt.filter(p => p.daten.move !== l.zuletzt), wahl = andere.length ? andere : passt;
    const neu = wahl[Math.floor(wuerfle(l) * wahl.length)];
    g.werte = { ...g.werte, schlag: neu.schlag, kette: neu.kette.length ? neu.kette : undefined };
    if (!setzeSchlagAn(g)) return;
    l.laufend = neu; l.zuletzt = neu.daten.move; l.ziel = zuihr; l.pause = l.daten.pausen[l.phase];
    raus.push({ art: 'ansage', move: neu.daten.move, dauer: neu.schlag.vorlauf });
  } else if (!l.daten.fest && !passt.some(p => p.daten.winkel[1] < 180) && Math.abs(dreh) < 40 * GRAD) {
    const weit = Math.min(l.daten.tempo! * h, Math.max(0, amKoerper(l, g, s.x, s.z).rand - s.werte.radius - 0.6));
    const [fx, fz] = vorwaerts(l.achse);
    let nx = g.x + fx * weit, nz = g.z + fz * weit;
    if (u.schiebe) [nx, nz] = u.schiebe(nx, nz);
    if (Math.hypot(nx - l.x0, nz - l.z0) <= l.daten.leine!) { g.x = nx; g.z = nz; }
  }
}

/** Nach dem Teilschritt: Phasenwechsel und Körper. */
function folge(l: Regentenlauf, w: Kampfwelt, u: Regentenumgebung, h: number, raus: Regentenereignis[], neu: Treffer[]): void {
  const g = w.gegner[0], s = w.spielerin, schwelle = l.schwellen[l.phase];
  if (schwelle !== undefined && g.leben <= schwelle * l.daten.leben) {
    // Kein Hieb überspringt eine Phase, auch kein tödlicher.
    g.leben = schwelle * l.daten.leben;
    for (const e of neu) if (e.auf === g.id) e.toedlich = false;
    l.phase++; l.laufend = null; l.pause = l.daten.pausen[l.phase] / 2;
    g.werte = { ...g.werte, elemente: l.elemente[l.phase] };
    g.phase = 'betaeubt'; g.zeit = 0; g.betaeubtFuer = l.daten.umschalten; g.folge = []; g.haltung = l.daten.haltung;
    raus.push({ art: 'phase', phase: l.phase });
  }
  // Ein Bach voll Fisch: Niemand steht in ihm. Er weicht nicht, die Figur schon.
  if (s.phase === 'gefallen' || g.phase === 'gefallen') return;
  const { rand, px, pz } = amKoerper(l, g, s.x, s.z), tief = s.werte.radius - rand;
  if (tief <= 1e-6) return;
  const d = Math.hypot(s.x - px, s.z - pz), [qx, qz] = vorwaerts(l.achse + Math.PI / 2), weg = Math.min(tief, 8 * h);
  let nx = s.x + (d > 1e-4 ? (s.x - px) / d : qx) * weg, nz = s.z + (d > 1e-4 ? (s.z - pz) / d : qz) * weg;
  if (u.schiebe) [nx, nz] = u.schiebe(nx, nz);
  s.x = nx; s.z = nz;
}

/** Die Welt um `dt` weiterrechnen, in denselben festen Teilschritten wie `simuliere`. */
export function simuliereRegent(w: Kampfwelt, l: Regentenlauf, dt: number, u: Regentenumgebung = {}): { treffer: Treffer[]; ereignisse: Regentenereignis[] } {
  const treffer: Treffer[] = [], ereignisse: Regentenereignis[] = [];
  const bild = l.bildtakt;
  if (bild) bild.schritte = 0;
  let rest = (w.uebrig ?? 0) + Math.max(0, dt);
  w.uebrig = 0;
  while (rest >= SCHRITT - 1e-12) {
    rest -= SCHRITT;
    const g = w.gegner[0], s = w.spielerin;
    if ((w.stopp ?? 0) <= 1e-9) {
      if (s.phase !== 'gefallen' && g.phase !== 'gefallen') denke(l, w, u, SCHRITT, ereignisse);
      if (bild) {
        bild.schritte++;
        if (g.phase === 'vorlauf' && g.zeit === 0) bild.ansageziel = l.ziel;
      }
    }
    const { x, z } = g;
    // Zielen nur im Schlag. Sonst zeigt der Kämpfer die Körperachse, daran hängen Trefferfläche und Bild.
    const zielt = g.phase === 'aktiv' || (g.phase === 'vorlauf' && g.zeit + SCHRITT >= g.schlag.vorlauf);
    g.blick = zielt ? l.ziel : l.achse;
    g.seitWurf = 0;
    if (zielt && l.laufend?.daten.nurImWasser && !u.imWasser?.(s.x, s.z)) g.erreicht.add(s.id);
    const neu = simuliere(w, SCHRITT, u.schiebe);
    w.uebrig = 0;
    // Rückstoß und Vorschritt: Wer festliegt, bleibt liegen; geschoben wird keiner von ihnen.
    g.stoss = null;
    if (l.daten.fest) { g.x = x; g.z = z; }
    g.blick = l.achse;
    folge(l, w, u, SCHRITT, ereignisse, neu);
    treffer.push(...neu);
  }
  w.uebrig = rest;
  return { treffer, ereignisse };
}
