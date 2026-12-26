/**
 * D1381 — Ton des Breitbrenners, ganz aus WebAudio erzeugt wie der Lagerton (keine Datei, keine Lizenzfrage): Klick des Zünders, dumpfes Anspringen,
 * Rauschen des Gases (Zischen oben, Fauchen unten, unruhig wie eine Flamme), Prasseln am Getroffenen. Läuft über den Effekte-Bus des Kampftons.
 */
import { effekteAusgang } from './kampfton.js';
import { meldeUntertitel } from './untertitel.js';

let rauschen: AudioBuffer | null = null;
let laeuft: { quelle: AudioBufferSourceNode; pegel: GainNode; ctx: AudioContext } | null = null;
let knack = 0;

function puffer(ctx: AudioContext): AudioBuffer {
  if (rauschen) return rauschen;
  rauschen = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = rauschen.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return rauschen;
}
/** Ein kurzer Rauschstoss durch einen Filter. */
function stoss(art: BiquadFilterType, hz: number, laut: number, dauer: number, wann = 0): void {
  const a = effekteAusgang(); if (!a) return;
  const { ctx, bus } = a, t = ctx.currentTime + wann, q = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  q.buffer = puffer(ctx); f.type = art; f.frequency.value = hz; g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer);
  q.connect(f).connect(g).connect(bus); q.onended = () => { q.disconnect(); f.disconnect(); g.disconnect(); }; q.start(t, Math.random() * 1.5, dauer + 0.02);
}

/** Der Piezozünder, kurz bevor das Gas anspringt. */
export function flammeKlick(): void { stoss('highpass', 3800, 0.22, 0.025); stoss('bandpass', 1900, 0.14, 0.04, 0.01); }

/** Strahl an oder aus; mehrfacher Aufruf ist harmlos. */
export function flammeAn(an: boolean): void {
  if (!an) {
    if (!laeuft) return;
    const { quelle, pegel, ctx } = laeuft; laeuft = null;
    pegel.gain.cancelScheduledValues(ctx.currentTime); pegel.gain.setTargetAtTime(0, ctx.currentTime, 0.05); quelle.stop(ctx.currentTime + 0.4); return;
  }
  if (laeuft) return;
  meldeUntertitel('Fauchen — die Gasflamme brennt', 4);
  const a = effekteAusgang(); if (!a) return;
  const { ctx, bus } = a, t = ctx.currentTime, quelle = ctx.createBufferSource(), pegel = ctx.createGain();
  quelle.buffer = puffer(ctx); quelle.loop = true; pegel.gain.setValueAtTime(0, t); pegel.gain.linearRampToValueAtTime(1, t + 0.07);
  for (const [art, hz, guete, laut] of [['lowpass', 260, 0.7, 0.5], ['bandpass', 720, 0.6, 0.26], ['highpass', 4200, 0.5, 0.045]] as const) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = art; f.frequency.value = hz; f.Q.value = guete; g.gain.value = laut;
    // Unruhe: zwei langsame Schwingungen auf dem Pegel, sonst klingt es nach Dusche.
    for (const tempo of [7.3, 11.9]) { const o = ctx.createOscillator(), m = ctx.createGain(); o.frequency.value = tempo * (0.9 + Math.random() * 0.2); m.gain.value = laut * 0.17; o.connect(m).connect(g.gain); o.start(); quelle.addEventListener('ended', () => { o.stop(); o.disconnect(); m.disconnect(); }); }
    quelle.connect(f).connect(g).connect(pegel); quelle.addEventListener('ended', () => { f.disconnect(); g.disconnect(); });
  }
  pegel.connect(bus); quelle.addEventListener('ended', () => { quelle.disconnect(); pegel.disconnect(); }); quelle.start(t, Math.random());
  laeuft = { quelle, pegel, ctx };
  stoss('lowpass', 190, 0.75, 0.22);
}

/** Prasseln, solange jemand brennt: unregelmässige kurze Knacke. */
export function brandPrasseln(dt: number, staerke: number): void {
  if (staerke <= 0) return;
  if ((knack -= dt) > 0) return;
  knack = 0.03 + Math.random() * 0.12 / staerke; stoss('highpass', 1500 + Math.random() * 2500, 0.05 + 0.09 * Math.random() * staerke, 0.015 + Math.random() * 0.03);
}
