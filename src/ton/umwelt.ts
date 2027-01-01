/**
 * D821 — Umgebungston je Ort, Tageszeit und Schritt, ganz aus WebAudio erzeugt (keine Dateien, keine
 * Lizenzfrage, offline ohne Zusatzgewicht). Rauschen läuft als eine Schleife, die Schichten sind Filter mit
 * Pegeln; Vögel, Grillen und Frösche sind kurze Töne. Kein Bildtakt: `taktUmwelt` wird alle 60 ms gerufen,
 * das Mischen läuft im Audiofaden.
 */
import { WETTER } from '../spiel/wetter.js';
import { BACHFEIN, bachstand } from '../spiel/bachfein.js';
import { BACHWERTE } from '../engine/bachfein.js';
import { einstellungen } from '../spiel/einstellungen.js';
import { audiogeraet } from './audiogeraet.js';
import type { Wildbach } from '../world/wildbach.js';
import { schallpegel, WASSER_WEITE, klangbeschreibung, klanglage, STILL, Schrittzaehler, biomBei, nachtzeit, type Klanglage, type Raster } from './klanglage.js';
import { UNTERGRUND_AN } from '../spiel/fussspuren.js';
import { spieleKampfton } from './kampfton.js';
import { echo, holzschlag, huhn, stimmen, tropfen } from './stueckklang.js';
import { muldenNaehe } from './stuecklage.js';
import { tiereSchweigen } from './stueckton.js';
import { meldeUntertitel } from './untertitel.js';

interface Graph {
  bus: GainNode;
  schicht: Record<'wind' | 'blaetter' | 'wasser', GainNode>;
  bach?: { fall: GainNode; lauf: GainNode };
  rauschen: AudioBuffer;
  /** D824: Hall der Felsmulde. */
  wand: GainNode;
}
let graph: Graph | null = null;
let lage: Klanglage = STILL;
let lagezeit = 0;
let naechster = { vogel: 0, grille: 0, frosch: 0, holz: 0, huhn: 0, stimme: 0, tropfen: 0 };
let mulde = 0;
let wildbach: Wildbach | undefined;
export function fallrauschen(bach: Wildbach, p: { x:number; z:number }) {
  // Unkorrelierte Quellen: Leistungen addieren. Bezugsleistung je Fall
  // proportional zu rho g Q h, normiert auf die ganze Kaskade.
  let anteil=0;
  for (const [i,k] of bach.faelle.entries()) {
    const ort=bach.aufprall[i], d=Math.hypot(p.x-ort.x,p.z-ort.z);
    const druck=schallpegel(d,bach.plan.tonBezug)*Math.max(0,1-d/WASSER_WEITE);
    anteil+=druck**2*(k.krone-k.ziel)/(bach.oben-bach.unten);
  }
  return anteil;
}

/** D1708. Schallleistung als fester Anteil der Fallleistung ρ g Q h,
 * bezogen auf die höchste Stufe bei Grundabfluss. Der helle Nahklang
 * des nächsten flachen Abschnitts wird am Aufprall überdeckt.
 * Setzung für diese Maskierung ist der stärkste einzelne Fall am Hörort. */
export function bachklang(bach: Wildbach, p: { x: number; z: number }, faktor: number) {
  if (!bach.umfasst(p.x, p.z, WASSER_WEITE)) return { fall: 0, lauf: 0 };
  const { bezugMeter } = bach.plan.fein.ton;
  const druck = (d: number) => schallpegel(d, bezugMeter) * Math.max(0, 1 - d / WASSER_WEITE);
  const hub = bach.faelle.reduce((h, k) => Math.max(h, k.krone - k.ziel), 0);
  let leistung = 0, deckung = 0, abstand = Infinity;
  for (const [i, k] of bach.faelle.entries()) {
    const ort = bach.aufprall[i];
    const anteil = druck(Math.hypot(p.x - ort.x, p.z - ort.z)) ** 2 * (k.krone - k.ziel) / hub;
    leistung += anteil;
    deckung = Math.max(deckung, anteil);
  }
  for (const ort of bach.reihe) {
    if (!ort.flug) abstand = Math.min(abstand, (p.x - ort.x) ** 2 + (p.z - ort.z) ** 2);
  }
  return {
    fall: Math.sqrt(faktor * leistung),
    lauf: druck(Math.sqrt(abstand)) * Math.sqrt(faktor * (1 - deckung)),
  };
}

export function meldeWildbach(bach: Wildbach) {
  wildbach=bach;
  return () => { if (wildbach===bach) wildbach=undefined; };
}
/** Die montierte Spielfigur besitzt die Schrittfolge, auch während
 * Flug und Rolle. Nach Modellwechsel nie alten Restweg nachholen. */
export function schrittquelle(an: boolean) {
  let zaehler = new Schrittzaehler(), sohlen = 0;
  return {
    anmelden() {
      if (!an) return;
      sohlen++;
      return () => { if (--sohlen === 0) zaehler = new Schrittzaehler(); };
    },
    mitSohle: () => sohlen > 0,
    schritt: (x: number, z: number, dt: number) => !sohlen && zaehler.schritt(x, z, dt),
  };
}
export const spielerschritte = schrittquelle(UNTERGRUND_AN);

function baue(ctx: AudioContext): Graph {
  const rauschen = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = rauschen.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(ctx.destination);
  const quelle = ctx.createBufferSource(); quelle.buffer = rauschen; quelle.loop = true; quelle.start();
  const zweig = (art: BiquadFilterType, hz: number, q: number, lfoHz: number, tiefe: number) => {
    const f = ctx.createBiquadFilter(); f.type = art; f.frequency.value = hz; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    // Langsames Atmen: die Grenzfrequenz wandert, sonst klingt Rauschen wie ein Gerät.
    const lfo = ctx.createOscillator(); lfo.frequency.value = lfoHz;
    const hub = ctx.createGain(); hub.gain.value = hz * tiefe;
    lfo.connect(hub).connect(f.frequency); lfo.start();
    quelle.connect(f).connect(g).connect(bus);
    return g;
  };
  const { fallHz, laufHz } = BACHWERTE.fein.ton;
  return {
    bus, rauschen, wand: echo(ctx, bus),
    // Beide Filter nutzen die vorhandene Rauschschleife. Regen und
    // übrige Gewässer behalten ihren eigenen Zweig.
    bach: BACHFEIN.ton ? {
      fall: zweig('lowpass', fallHz, 0.8, 0.11, 0.2),
      lauf: zweig('bandpass', laufHz, 0.7, 1.7, 0.2),
    } : undefined,
    schicht: {
      wind: zweig('lowpass', 420, 0.8, 0.11, 0.45),
      blaetter: zweig('bandpass', 3200, 0.7, 0.23, 0.25),
      wasser: zweig('bandpass', 850, 0.5, 1.7, 0.2),
    },
  };
}

/** Ein kurzer Ton mit Hüllkurve: Pfiff (Vogel), Zirpen (Grille), Quaken (Frosch). */
function ton(ctx: AudioContext, ziel: AudioNode, o: { hz: number; bis?: number; dauer: number; laut: number; art?: OscillatorType; in?: number }) {
  const t = ctx.currentTime + (o.in ?? 0);
  const q = ctx.createOscillator(); q.type = o.art ?? 'sine';
  q.frequency.setValueAtTime(o.hz, t);
  if (o.bis) q.frequency.exponentialRampToValueAtTime(o.bis, t + o.dauer);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.laut, t + Math.min(0.012, o.dauer / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dauer);
  q.connect(g).connect(ziel);
  q.onended = () => { q.disconnect(); g.disconnect(); };
  q.start(t); q.stop(t + o.dauer + 0.02);
}

function rufe(ctx: AudioContext, g: Graph, jetzt: number, tag: boolean): void {
  // D824: Dorfgeräusche und Tropfen laufen auch, wenn die Tiere schweigen.
  if (tag && lage.dorf > 0.2) {
    if (jetzt >= naechster.holz) {
      for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) holzschlag(ctx, g.bus, ctx.currentTime + i * 1.1, lage.dorf);
      naechster.holz = jetzt + 7 + Math.random() * 12;
    }
    if (jetzt >= naechster.huhn) { huhn(ctx, g.bus, ctx.currentTime, lage.dorf * 0.8); naechster.huhn = jetzt + 6 + Math.random() * 14; }
    if (jetzt >= naechster.stimme) { stimmen(ctx, g.bus, ctx.currentTime, lage.dorf * 0.7); naechster.stimme = jetzt + 3 + Math.random() * 8; }
  }
  if (mulde > 0.1 && jetzt >= naechster.tropfen) {
    tropfen(ctx, g.wand, ctx.currentTime, mulde);
    naechster.tropfen = jetzt + 0.9 + Math.random() * 3.5;
  }
  if (tiereSchweigen()) return;
  if (lage.voegel > 0.05 && jetzt >= naechster.vogel) {
    const hz = 2200 + Math.random() * 2200, n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) ton(ctx, g.bus, { hz, bis: hz * (0.75 + Math.random() * 0.6), dauer: 0.09 + Math.random() * 0.08, laut: 0.035 * lage.voegel, in: i * 0.16 });
    naechster.vogel = jetzt + 1.2 + Math.random() * 6 / Math.max(0.2, lage.voegel);
  }
  if (lage.grillen > 0.05 && jetzt >= naechster.grille) {
    for (let i = 0; i < 3; i++) ton(ctx, g.bus, { hz: 4300, dauer: 0.035, laut: 0.018 * lage.grillen, in: i * 0.055 });
    naechster.grille = jetzt + 0.45 + Math.random() * 0.5;
  }
  if (lage.froesche > 0.05 && jetzt >= naechster.frosch) {
    const hz = 160 + Math.random() * 90;
    for (let i = 0; i < 2; i++) ton(ctx, g.bus, { hz, bis: hz * 1.35, dauer: 0.13, laut: 0.07 * lage.froesche, art: 'sawtooth', in: i * 0.22 });
    naechster.frosch = jetzt + 1.5 + Math.random() * 5;
  }
}

/** Waten: ein kurzer Spritzer statt des trockenen Schritts. */
function spritzer(ctx: AudioContext, g: Graph): void {
  const q = ctx.createBufferSource(); q.buffer = g.rauschen;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 700; f.Q.value = 0.9;
  const v = ctx.createGain(); const t = ctx.currentTime;
  v.gain.setValueAtTime(0.28, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  q.connect(f).connect(v).connect(g.bus);
  q.onended = () => { q.disconnect(); f.disconnect(); v.disconnect(); };
  q.start(t, Math.random() * 2, 0.25);
}

export interface Umweltstand {
  raster: Raster;
  /** Figur in Weltmetern, `undefined` solange sie nicht steht. */
  position?: { x: number; z: number };
  tageszeit: number;
  /** Menü, Kampfbild, Kamerafahrt: Umgebung gedämpft, keine Schritte. */
  still: boolean;
  dtS: number;
  /** D824: Regions-Id, für Orte mit eigenem Klang. */
  region?: string;
}

export function umweltPegel(gesamt: number, umgebung: number, stumm: boolean): number {
  return stumm ? 0 : Math.max(0, Math.min(1, gesamt / 100)) * Math.max(0, Math.min(1, umgebung / 100));
}

/** D1786: In einem Raum unter der Erde kommt weniger von draußen an. 1 ist der Pegel hinter einem Menü, gilt nur bei `still`. */
let raumanteil = 1;
export const stelleRaumanteil = (anteil: number): void => { raumanteil = anteil; };

export function taktUmwelt(s: Umweltstand): void {
  const ctx = audiogeraet();
  if (!ctx || ctx.state !== 'running') return;
  graph ??= baue(ctx);
  const g = graph, e = einstellungen(), t = ctx.currentTime;
  const stumm = typeof document !== 'undefined' && document.hidden && e.wert('stumm-im-hintergrund') === true;
  const pegel = umweltPegel(Number(e.wert('lautstaerke-gesamt')), Number(e.wert('lautstaerke-umgebung')), stumm);
  g.bus.gain.setTargetAtTime(pegel * (s.still ? 0.35 * raumanteil : 1), t, 0.4);
  const p = s.position;
  if (!p || pegel === 0) return;
  // Die Nahzone ist in wenigen Schritten durchquert. Die zwei Zweige
  // folgen dem 60-ms-Takt, die übrigen Zweige wechseln alle 0,5 s.
  let bachDruck = 0;
  if (g.bach) {
    const klang = wildbach && s.region === wildbach.plan.region
      ? bachklang(wildbach, p, bachstand().faktor) : undefined;
    const fall = klang?.fall ?? 0, lauf = klang?.lauf ?? 0;
    bachDruck = Math.hypot(fall, lauf);
    // Bei weißem Rauschen steigt der Effektivdruck mit der Wurzel der
    // Bandbreite. Näherung relativ zum bisherigen Wasserfilter (850 Hz, Q 0,5).
    const { fallHz, laufHz, gleitSekunden } = BACHWERTE.fein.ton;
    g.bach.fall.gain.setTargetAtTime(fall * 0.28 * Math.sqrt(1700 / fallHz), t, gleitSekunden);
    g.bach.lauf.gain.setTargetAtTime(lauf * 0.28 * Math.sqrt(1700 * 0.7 / laufHz), t, gleitSekunden);
  }
  if (t - lagezeit > 0.5) {
    lagezeit = t;
    lage = klanglage(s.raster, p.x, p.z, s.tageszeit, WETTER.aktuell);
    if (!g.bach && wildbach && s.region === wildbach.plan.region) {
      const anteil=fallrauschen(wildbach,p);
      if (anteil>0) lage.wasser=Math.sqrt(lage.wasser**2+anteil);
    }
    // In der Mulde steht die Luft: weniger Wind und Vögel, dafür Tropfen mit Hall.
    mulde = muldenNaehe(s.region, p.x, p.z);
    if (mulde > 0) lage = { ...lage, wind: lage.wind * (1 - 0.6 * mulde), voegel: lage.voegel * (1 - 0.8 * mulde) };
    g.schicht.wind.gain.setTargetAtTime(lage.wind * 0.22, t, 1.5);
    g.schicht.blaetter.gain.setTargetAtTime(lage.blaetter * 0.045, t, 1.5);
    g.schicht.wasser.gain.setTargetAtTime(lage.wasser * 0.28, t, 0.8);
    // Für den Untertitel zählen alle drei Wasserzweige zusammen.
    if (bachDruck > 0) lage.wasser = Math.hypot(lage.wasser, bachDruck);
    const zeile = !s.still && (mulde > 0.6 ? 'Wasser tropft vom Fels' : WETTER.aktuell?.schutzSuchen ? 'Regen rauscht' : klangbeschreibung(lage));
    if (zeile) meldeUntertitel(zeile, 90);
  }
  rufe(ctx, g, t, !nachtzeit(s.tageszeit));
  if (!spielerschritte.schritt(p.x, p.z, s.dtS) || s.still) return;
  if (!UNTERGRUND_AN && biomBei(s.raster, p.x, p.z) === 'wasser') spritzer(ctx, g);
  else spieleKampfton({ art: 'schritt' });
}
