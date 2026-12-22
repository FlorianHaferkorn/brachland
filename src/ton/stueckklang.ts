/**
 * D824 — Die eigenen Klänge des Stücks, ganz aus WebAudio erzeugt (keine Dateien, keine Lizenzfrage).
 * Jede Funktion nimmt Kontext und Ziel entgegen, damit sie auch in einem `OfflineAudioContext`
 * gerendert und abgehört werden kann (`tools/ton-probe.mjs`). Kein Spielzustand hier.
 */

const rauschpuffer = new WeakMap<BaseAudioContext, AudioBuffer>();

export function rauschen(ctx: BaseAudioContext): AudioBuffer {
  let p = rauschpuffer.get(ctx);
  if (!p) {
    p = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = p.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    rauschpuffer.set(ctx, p);
  }
  return p;
}

/** Hüllkurve: ansteigen bis `laut`, dann bis `ende` abklingen. */
function huelle(ctx: BaseAudioContext, ziel: AudioNode, t: number, anstieg: number, ende: number, laut: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, laut), t + anstieg);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ende);
  g.connect(ziel);
  return g;
}

function stimme(ctx: BaseAudioContext, ziel: AudioNode, t: number, dauer: number, art: OscillatorType, verlauf: [number, number][]): OscillatorNode {
  const q = ctx.createOscillator(); q.type = art;
  q.frequency.setValueAtTime(verlauf[0][1], t);
  for (const [wann, hz] of verlauf.slice(1)) q.frequency.exponentialRampToValueAtTime(hz, t + wann);
  q.connect(ziel); q.start(t); q.stop(t + dauer + 0.05);
  q.onended = () => q.disconnect();
  return q;
}

function stoss(ctx: BaseAudioContext, ziel: AudioNode, t: number, dauer: number, art: BiquadFilterType, hz: number, q: number): void {
  const n = ctx.createBufferSource(); n.buffer = rauschen(ctx);
  const f = ctx.createBiquadFilter(); f.type = art; f.frequency.value = hz; f.Q.value = q;
  n.connect(f).connect(ziel); n.start(t, Math.random() * 2, dauer + 0.05);
  n.onended = () => { n.disconnect(); f.disconnect(); };
}

/** Kurzes Echo an der Felswand. */
export function echo(ctx: BaseAudioContext, ziel: AudioNode): GainNode {
  const ein = ctx.createGain(); ein.connect(ziel);
  const weg = ctx.createDelay(1); weg.delayTime.value = 0.19;
  const rueck = ctx.createGain(); rueck.gain.value = 0.38;
  const dumpf = ctx.createBiquadFilter(); dumpf.type = 'lowpass'; dumpf.frequency.value = 2400;
  ein.connect(weg); weg.connect(dumpf).connect(rueck).connect(weg); dumpf.connect(ziel);
  return ein;
}

// ---- Wolf --------------------------------------------------------------------------------------------

/** Knurren: tiefer Sägezahn, mit rund 28 Hz gerüttelt — die Ansage vor dem Biss (0,55 s). */
export function knurren(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  const g = huelle(ctx, ziel, t, 0.12, 0.55, 0.32 * laut);
  const tief = ctx.createBiquadFilter(); tief.type = 'lowpass'; tief.frequency.value = 620; tief.Q.value = 3; tief.connect(g);
  const rassel = ctx.createGain(); rassel.gain.value = 0.55; rassel.connect(tief);
  const hub = ctx.createGain(); hub.gain.value = 0.45; hub.connect(rassel.gain);
  stimme(ctx, hub, t, 0.55, 'square', [[0, 24], [0.55, 33]]);
  stimme(ctx, rassel, t, 0.55, 'sawtooth', [[0, 82], [0.4, 108], [0.55, 70]]);
  stoss(ctx, rassel, t, 0.55, 'bandpass', 420, 1.2);
}

/** Fernes Heulen, zweistimmig, mit Nachhall (3 s). */
export function heulen(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  const hall = echo(ctx, ziel);
  for (const [versatz, ton, pegel] of [[0, 1, 1], [0.35, 1.19, 0.5]] as const) {
    const g = huelle(ctx, hall, t + versatz, 0.5, 2.4, 0.11 * laut * pegel);
    const q = stimme(ctx, g, t + versatz, 2.4, 'triangle', [[0, 300 * ton], [0.5, 520 * ton], [1.6, 500 * ton], [2.4, 360 * ton]]);
    const zittern = ctx.createGain(); zittern.gain.value = 7; zittern.connect(q.frequency);
    stimme(ctx, zittern, t + versatz, 2.4, 'sine', [[0, 5.5]]);
  }
}

/** Zwei kurze Atemzüge: er ist angeschlagen. */
export function hecheln(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  for (let i = 0; i < 4; i++) {
    const at = t + i * 0.22;
    stoss(ctx, huelle(ctx, ziel, at, 0.05, 0.17, (i % 2 ? 0.09 : 0.14) * laut), at, 0.18, 'bandpass', i % 2 ? 900 : 1300, 1.4);
  }
}

// ---- Reinigen und Tod --------------------------------------------------------------------------------

export interface GriffKlang {
  /** Fortschritt 0…1 melden; ohne weitere Meldung verklingt er in 0,3 s von selbst. */
  setze(fortschritt: number, t: number): void;
}

/** Solange der Griff hält: ein Ton, der mit dem Fortschritt steigt und heller wird. */
export function griffKlang(ctx: BaseAudioContext, ziel: AudioNode): GriffKlang {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(ziel);
  const stimmen = [1, 1.5, 2.005].map((faktor, i) => {
    const q = ctx.createOscillator(); q.type = i === 2 ? 'triangle' : 'sine'; q.frequency.value = 130 * faktor;
    const v = ctx.createGain(); v.gain.value = [0.5, 0.28, 0.16][i];
    q.connect(v).connect(g); q.start();
    return { q, faktor };
  });
  const atem = ctx.createBufferSource(); atem.buffer = rauschen(ctx); atem.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 4; f.frequency.value = 500;
  const av = ctx.createGain(); av.gain.value = 0.35;
  atem.connect(f).connect(av).connect(g); atem.start();
  return {
    setze(fortschritt, t) {
      const p = Math.max(0, Math.min(1, fortschritt));
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.1 + 0.16 * p, t, 0.08);
      g.gain.setTargetAtTime(0, t + 0.2, 0.07);
      for (const s of stimmen) s.q.frequency.setTargetAtTime(130 * s.faktor * (1 + p), t, 0.1);
      f.frequency.setTargetAtTime(500 + 2200 * p, t, 0.1);
    },
  };
}

/** Gereinigt: ein offener Dreiklang, nacheinander, und ein Ausatmen (3,5 s). */
export function befreit(ctx: BaseAudioContext, ziel: AudioNode, t: number): void {
  const hall = echo(ctx, ziel);
  [392, 494, 587, 784].forEach((hz, i) => {
    stimme(ctx, huelle(ctx, hall, t + i * 0.14, 0.04, 3 - i * 0.3, 0.12), t + i * 0.14, 3, 'sine', [[0, hz]]);
  });
  stoss(ctx, huelle(ctx, ziel, t, 0.3, 1.4, 0.08), t, 1.5, 'lowpass', 700, 0.7);
}

/** Getötet: ein dumpfer Fall und ein tiefer Ton, der nach unten geht. Danach Stille. */
export function verstummt(ctx: BaseAudioContext, ziel: AudioNode, t: number): void {
  stoss(ctx, huelle(ctx, ziel, t, 0.01, 0.5, 0.35), t, 0.5, 'lowpass', 180, 0.8);
  stimme(ctx, huelle(ctx, ziel, t, 0.08, 2.6, 0.2), t, 2.6, 'sine', [[0, 98], [2.6, 49]]);
}

// ---- Dorf und Mulde ----------------------------------------------------------------------------------

/** Holzhacken: heller Spaltklang über dumpfem Schlag, zwei- bis dreimal. */
export function holzschlag(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  stoss(ctx, huelle(ctx, ziel, t, 0.004, 0.09, 0.22 * laut), t, 0.1, 'bandpass', 1400, 3);
  stimme(ctx, huelle(ctx, ziel, t, 0.004, 0.16, 0.16 * laut), t, 0.16, 'triangle', [[0, 190], [0.16, 120]]);
}

/** Ein Huhn: drei bis fünf kurze Gacker. */
export function huhn(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  const n = 3 + Math.floor(Math.random() * 3);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2; f.connect(ziel);
  for (let i = 0; i < n; i++) {
    const at = t + i * 0.17, hz = 420 + Math.random() * 120, lang = i === n - 1 ? 0.18 : 0.07;
    stimme(ctx, huelle(ctx, f, at, 0.01, lang, 0.12 * laut), at, lang, 'sawtooth', [[0, hz], [lang, hz * 1.5]]);
  }
}

/** Gedämpfte Stimmen hinter einer Wand: Silben durch zwei Formanten, keine Worte. */
export function stimmen(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  const grund = 105 + Math.random() * 110;
  const formanten = [[560, 6], [1250, 8]].map(([hz, q]) => {
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; f.connect(ziel); return f;
  });
  let at = t;
  for (let i = 0, n = 4 + Math.floor(Math.random() * 6); i < n; i++) {
    const lang = 0.09 + Math.random() * 0.12, hz = grund * (0.9 + Math.random() * 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.14 * laut, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + lang);
    for (const f of formanten) g.connect(f);
    stimme(ctx, g, at, lang, 'sawtooth', [[0, hz], [lang, hz * 0.92]]);
    at += lang + 0.02 + Math.random() * 0.05;
  }
}

/** Ein Wassertropfen am Fels; `ziel` ist meist ein `echo`. */
export function tropfen(ctx: BaseAudioContext, ziel: AudioNode, t: number, laut: number): void {
  const hz = 900 + Math.random() * 800;
  stimme(ctx, huelle(ctx, ziel, t, 0.003, 0.11, 0.09 * laut), t, 0.11, 'sine', [[0, hz], [0.07, hz * 1.9]]);
}
