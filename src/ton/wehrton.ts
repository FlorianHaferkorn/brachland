/**
 * D1787 — Ton der alten Anlage am Wehr: Motorsirene und Pumpen, ganz aus WebAudio erzeugt (keine Datei, keine Lizenzfrage), über den Effekte-Bus.
 * Die Sirene ist eine Lochscheibe am Drehstrommotor: Tonhöhe = Löcher × Umdrehungen. Neun Öffnungen wie bei der Einheitssirene E57; ein zweipoliger
 * Motor am 50-Hz-Netz dreht rund 2800-mal je Minute, das gibt 420 Hz. An- und Auslaufzeit sind geschätzt, dafür fand sich keine Quelle.
 */
import { effekteAusgang } from './kampfton.js';
import { meldeUntertitel } from './untertitel.js';

export const SIRENE = { oeffnungen: 9, drehzahl: 2800 / 60, an: 1.6, aus: 3.4, /** Sekunden Strom und Pause im Wechsel. */ takt: [4, 4], /** Dauer des Signals. */ dauer: 60 } as const;

/** Drehzahl als Anteil nach `dt` Sekunden mit oder ohne Strom. */
export const laufrad = (n: number, dt: number, strom: boolean): number => strom ? 1 - (1 - n) * Math.exp(-dt / SIRENE.an) : n * Math.exp(-dt / SIRENE.aus);
/** Auf- und abschwellendes Signal: Hat der Motor `t` Sekunden nach Beginn Strom? */
export const sirenenstrom = (t: number): boolean => t >= 0 && t < SIRENE.dauer && t % (SIRENE.takt[0] + SIRENE.takt[1]) < SIRENE.takt[0];
export const sirenenton = (n: number): number => SIRENE.oeffnungen * SIRENE.drehzahl * n;

interface Klang { ctx: AudioContext; sirene: OscillatorNode; sirenenpegel: GainNode; pumpen: GainNode; quellen: AudioScheduledSourceNode[]; knoten: AudioNode[] }

/** Ein Klang je Kampfplatz. `takt` in jedem Spielbild; bleibt er aus (Pause), verstummt alles nach einer Viertelsekunde von selbst. */
export function wehrton() {
  let klang: Klang | null = null, n = 0;
  const baue = (): Klang | null => {
    const a = effekteAusgang(); if (!a) return null;
    const { ctx, bus } = a, sirene = ctx.createOscillator(), sirenenpegel = ctx.createGain(), fern = ctx.createBiquadFilter(), hall = ctx.createDelay(1), hallpegel = ctx.createGain(), pumpen = ctx.createGain();
    // Zerhackte Luft: Grundton mit kräftigen Obertönen. Die Entfernung nimmt die Höhen, der Hang gegenüber wirft den Ton zurück (340 m/s, 2 × 75 m).
    sirene.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, .52, .36, .2, .14, .08, .05, .03]))); sirene.frequency.value = 1;
    fern.type = 'lowpass'; fern.frequency.value = 1900; hall.delayTime.value = .44; hallpegel.gain.value = .3; sirenenpegel.gain.value = pumpen.gain.value = 0;
    sirene.connect(fern).connect(sirenenpegel).connect(bus); sirenenpegel.connect(hall).connect(hallpegel).connect(bus);
    // Pumpen unter Wasser: Brummen mit Drehzahl und Flügelzahl, dazu dumpfes Rauschen.
    const rausch = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = rausch.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const quellen: AudioScheduledSourceNode[] = [sirene], knoten: AudioNode[] = [sirene, sirenenpegel, fern, hall, hallpegel, pumpen];
    for (const [hz, laut] of [[24.5, .5], [49, .42], [98.6, .2], [147, .08]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = laut; o.connect(g).connect(pumpen); quellen.push(o); knoten.push(o, g); }
    const r = ctx.createBufferSource(), rf = ctx.createBiquadFilter(), rg = ctx.createGain(); r.buffer = rausch; r.loop = true; rf.type = 'lowpass'; rf.frequency.value = 210; rg.gain.value = .55; r.connect(rf).connect(rg).connect(pumpen); quellen.push(r); knoten.push(r, rf, rg);
    pumpen.connect(bus); for (const q of quellen) q.start(); return { ctx, sirene, sirenenpegel, pumpen, quellen, knoten };
  };
  const aus = () => { if (!klang) return; for (const q of klang.quellen) q.stop(); for (const k of klang.knoten) k.disconnect(); klang = null; };
  return {
    /** `strom`: Sekunden seit dem Einschalten oder −1; `sog` 0 bis 1; `abstand` zur Sirene in m. */
    takt(dt: number, strom: number, sog: number, abstand: number): void {
      n = laufrad(n, dt, sirenenstrom(strom)); if (n < .02 && strom < 0) n = 0;
      if (strom >= 0 && strom < SIRENE.dauer) meldeUntertitel('Am Wehr heult eine Sirene', 90);
      if (strom > 3) meldeUntertitel('Brummen unter Wasser: Pumpen laufen an', 90);
      if (!n && sog < .01) { aus(); return; }
      klang ??= baue(); if (!klang) return;
      const t = klang.ctx.currentTime, nah = 1 / (1 + Math.max(0, abstand - 6) / 16), setze = (g: GainNode, v: number) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, .05); g.gain.setTargetAtTime(0, t + .25, .08); };
      klang.sirene.frequency.setTargetAtTime(Math.max(1, sirenenton(n)), t, .03);
      // Die Schallleistung wächst etwa mit dem Quadrat der Drehzahl.
      setze(klang.sirenenpegel, .17 * nah * n * n); setze(klang.pumpen, .30 * nah * sog);
    },
    aus,
  };
}
