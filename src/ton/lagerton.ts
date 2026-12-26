/**
 * Lagerton (D181): Knistern und gedämpftes Murmeln an besetzten Wegelagern — nachts hörbar,
 * bevor man das Feuer sieht. Ganz aus WebAudio erzeugt, keine Tondateien (CC0-Frage entfällt).
 *
 * Knistern: kurze Rauschimpulse mit zufälligem Abstand, hochpassgefiltert. Murmeln: Rauschen durch
 * zwei Formantfilter (≈ 500 / 1500 Hz) mit langsam wanderndem Pegel — liest sich als Stimmen hinter
 * einer Wand, nicht als Sprache. Lautstärke fällt mit dem Abstand (voll bei 8 m, still ab 45 m).
 * Der AudioContext wird ohne Ton im Leerlauf vorbereitet. Der Klanggraph und
 * `resume()` entstehen erst bei einer expliziten Eingabe (Autoplay-Regel).
 */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { FELS_BILDTAKT_AN, HOF_BILDRUHE_AN } from '../world/echt.js';

import { einstellungen } from '../spiel/einstellungen.js';
import { audiogeraet } from './audiogeraet.js';
import { schalllaufzeit, schallpegel } from './klanglage.js';
import { meldeUntertitel } from './untertitel.js';

const VOLL = 8, STILL = 45;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let schallweg: DelayNode | null = null;
let letzteLaufzeit: number | undefined;
let knisterPegel: GainNode | null = null;
let murmelPegel: GainNode | null = null;
let rauschen: AudioBuffer | null = null;
let naechsterKnack = 0;
let gesteGesehen = false;
let graphGeplant = false;
let lagerHoerbar = false;

/** Nur den Kontext vorbereiten; ohne verbundene Quellen kann kein Ton entstehen. */
function bereiteVor(): AudioContext | null {
  ctx ??= audiogeraet();
  return ctx;
}

function starte(): void {
  if (master) return;
  // Falls die Leerlaufvorbereitung verweigert wurde oder noch nicht lief,
  // wird die Anlage direkt innerhalb der aktuellen Eingabegeste wiederholt.
  if (!bereiteVor() || !ctx) return;
  const quellen: AudioScheduledSourceNode[] = [];
  try {
    master = ctx.createGain(); master.gain.value = 0;
    if (PHYSIK_AKTIV) {
      schallweg = ctx.createDelay(1);
      schallweg.connect(master);
    }
    master.connect(ctx.destination);
    rauschen = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    knisterPegel = ctx.createGain(); knisterPegel.gain.value = 0.9; knisterPegel.connect(schallweg ?? master);

    // Murmeln: Dauerrauschen → zwei Formanten → langsam modulierter Pegel.
    murmelPegel = ctx.createGain(); murmelPegel.gain.value = 0.0; murmelPegel.connect(schallweg ?? master);
    const quelle = ctx.createBufferSource(); quelle.buffer = rauschen; quelle.loop = true;
    for (const [f, q] of [[520, 6], [1450, 8]] as const) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.7 + Math.random();
      const tiefe = ctx.createGain(); tiefe.gain.value = f * 0.12;
      lfo.connect(tiefe).connect(bp.frequency); lfo.start(); quellen.push(lfo);
      quelle.connect(bp).connect(murmelPegel);
    }
    quelle.start(); quellen.push(quelle);
  } catch {
    // Ein partieller Graph bleibt stumm und wird bei der naechsten Geste neu versucht.
    for (const quelle of quellen) { try { quelle.stop(); } catch { /* Bereits beendet. */ } quelle.disconnect(); }
    schallweg?.disconnect(); schallweg = null;
    master?.disconnect(); knisterPegel?.disconnect(); murmelPegel?.disconnect();
    master = null; knisterPegel = null; murmelPegel = null; rauschen = null;
  }
}

function knack(): void {
  if (!ctx || !rauschen || !knisterPegel) return;
  const t = ctx.currentTime;
  const q = ctx.createBufferSource(); q.buffer = rauschen;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800 + Math.random() * 2500;
  const g = ctx.createGain();
  const laut = 0.15 + Math.random() * 0.5;
  g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.02 + Math.random() * 0.05);
  q.connect(hp).connect(g).connect(knisterPegel);
  q.start(t, Math.random() * 1.5, 0.08);
}

// Der Entfernungspegel ändert sich pro Bild. Lautstärke und Tabstatus
// auch bei stehender Bildschleife nachführen, ohne das Menü je Bild abzufragen.
let entfernung = 0, gesamt = 1;
function stelleLagerpegel(): void {
  const regler = einstellungen();
  const stumm = typeof document !== 'undefined' && document.hidden && regler.wert('stumm-im-hintergrund') === true;
  gesamt = stumm ? 0 : Number(regler.wert('lautstaerke-gesamt')) / 100;
  if (master && ctx) master.gain.setTargetAtTime(entfernung * gesamt, ctx.currentTime, .02);
}

if (typeof window !== 'undefined') {
  stelleLagerpegel();
  einstellungen().abonniere('lautstaerke-gesamt', stelleLagerpegel);
  einstellungen().abonniere('stumm-im-hintergrund', stelleLagerpegel);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', stelleLagerpegel);
  // Die teure Konstruktion faellt in den Leerlauf statt auf die erste Bewegung.
  // Es wird nichts verbunden oder abgespielt; ausstehende Vorbereitung und
  // mehrere Gesten teilen dank bereiteVor() denselben Kontext.
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => { bereiteVor(); }, { timeout: 1500 });
  else window.setTimeout(() => { bereiteVor(); }, 0);
  const an = () => {
    if (HOF_BILDRUHE_AN || FELS_BILDTAKT_AN) {
      gesteGesehen = true;
      bereiteVor();
      if (ctx?.state === 'running') return;
    } else starte();
    try { void ctx?.resume().catch(() => { /* Naechste Geste darf erneut entsperren. */ }); }
    catch { /* Ein Browser kann resume auch synchron verweigern. */ }
  };
  window.addEventListener('pointerdown', an, { passive: true });
  window.addEventListener('keydown', an);
}

/** Pro Bild: Abstand zum nächsten besetzten Lager (m) und ob es Nacht ist. `Infinity` = kein Lager. */
export function lagerTon(abstand: number, nacht: boolean): void {
  if ((HOF_BILDRUHE_AN || FELS_BILDTAKT_AN) && !master) {
    // Entsperren bleibt in der Eingabegeste. Der Klanggraph wird erst am hörbaren Lager gebraucht.
    lagerHoerbar = abstand < STILL;
    if (gesteGesehen && ctx?.state === 'running' && lagerHoerbar && !graphGeplant) {
      graphGeplant = true;
      const fuelleGraph = () => {
        graphGeplant = false;
        if (lagerHoerbar && ctx?.state === 'running') starte();
      };
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fuelleGraph, { timeout: 150 });
      else window.setTimeout(fuelleGraph, 0);
    }
  }
  if (!ctx || !master || !murmelPegel) return;
  const t = ctx.currentTime;
  const nah = Math.max(0, Math.min(1, (STILL - abstand) / (STILL - VOLL)));
  if (nah > 0.3) meldeUntertitel(nacht ? 'Stimmen und Feuerknistern' : 'Ein Feuer knistert', 60);
  // Pegel als Schalldruck. In den letzten 8 m sanft bis zur bisherigen Hörgrenze ausblenden.
  const faktor = PHYSIK_AKTIV ? schallpegel(abstand, VOLL) * Math.max(0, Math.min(1, (STILL - abstand) / VOLL)) : nah * nah;
  if (schallweg) {
    const laufzeit = schalllaufzeit(Math.min(STILL, abstand));
    if (letzteLaufzeit === undefined) schallweg.delayTime.value = laufzeit;
    else if (laufzeit !== letzteLaufzeit) schallweg.delayTime.setTargetAtTime(laufzeit, t, .02);
    letzteLaufzeit = laufzeit;
  }
  const ziel = faktor * (nacht ? 0.35 : 0.12);
  if (ziel !== entfernung) {
    entfernung = ziel;
    master.gain.setTargetAtTime(ziel * gesamt, t, gesamt === 0 ? .02 : .3);
  }
  // Stimmen nur nachts; tags sitzt man stumm am kalten Feuer.
  const wandel = 0.5 + 0.5 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1);
  murmelPegel.gain.setTargetAtTime(nacht ? 0.25 + 0.35 * wandel : 0, t, 0.15);
  if (nacht && t >= naechsterKnack) {
    knack();
    naechsterKnack = t + (Math.random() < 0.2 ? 0.02 : 0.05 + Math.random() * 0.35);
  }
}
