/**
 * BRACHLAND: Klang unter der Hütte am Wehr (D1786, D1808)
 *
 * Oben rauscht das Wasser von draußen herein, unten bleiben Dröhnen und Tropfen. Alles aus WebAudio und den vorhandenen Schritten,
 * keine neuen Dateien. Der Umgebungston selbst gehört `umwelt.ts` und wird hier nur nach unten hin leiser gestellt.
 */
import { effekteAusgang, spieleKampfton } from './kampfton.js';
import { echo, rauschen, tropfen } from './stueckklang.js';
import { stelleRaumanteil } from './umwelt.js';
import { meldeUntertitel } from './untertitel.js';

export type Klangraum = 'huette' | 'vorraum' | 'kammer';
/** `aussen`: Anteil des Umgebungstons, 1 ist der Pegel hinter einem Menü. `droehnen`: Pegel. `pause`: mittlere Zeit zwischen zwei Tropfen in s, 0 heisst keine. */
export const RAUMKLANG: Readonly<Record<Klangraum, { aussen: number; droehnen: number; dumpf: number; pause: number }>> = {
  huette: { aussen: 1.7, droehnen: 0, dumpf: 400, pause: 0 }, vorraum: { aussen: .45, droehnen: .05, dumpf: 160, pause: 2.6 }, kammer: { aussen: .08, droehnen: .085, dumpf: 95, pause: 4.2 },
};

/** Drücker, Blatt, Anschlag. `schwer`: die Stahltür. */
function tuer(schwer: boolean) {
  const a = effekteAusgang(); if (!a) return; const { ctx, bus } = a, t = ctx.currentTime, stoss = (wann: number, dauer: number, hz: number, q: number, laut: number, art: BiquadFilterType = 'bandpass') => {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = rauschen(ctx); f.type = art; f.frequency.value = hz; f.Q.value = q;
    g.gain.setValueAtTime(.0001, t + wann); g.gain.exponentialRampToValueAtTime(laut, t + wann + .006); g.gain.exponentialRampToValueAtTime(.0001, t + wann + dauer); n.connect(f).connect(g).connect(bus); n.onended = () => { n.disconnect(); f.disconnect(); g.disconnect(); }; n.start(t + wann, Math.random() * 2, dauer + .05); };
  stoss(0, .05, 2400, 6, .22); stoss(.07, .06, 1500, 5, .16); stoss(.12, .42, schwer ? 310 : 620, 9, schwer ? .16 : .1); stoss(.5, schwer ? .5 : .22, schwer ? 90 : 190, 1, schwer ? .55 : .28, 'lowpass'); if (schwer) stoss(.52, .3, 720, 12, .09);
}
const schritte = (zahl: number, ab: number, je: number) => { for (let i = 0; i < zahl; i++) spieleKampfton({ art: 'schritt' }, ab + i * je); };

/** Geräusch zum Übergang: hinein und hinaus durch die Hüttentür, über die Treppe, durch die Stahltür. */
export function uebergangston(von: Klangraum | 'draussen', nach: Klangraum | 'draussen') {
  const wege = [von, nach]; if (wege.includes('draussen')) { tuer(false); schritte(2, .3, .3); } else if (wege.includes('kammer')) { tuer(true); schritte(2, .42, .3); } else schritte(4, .04, .22);
}

/** Grundklang des Raums, bis `aus` gerufen wird. */
export class Raumton {
  private kette?: { ctx: AudioContext; g: GainNode; f: BiquadFilterNode; hall: GainNode; quellen: AudioScheduledSourceNode[] };
  private uhr?: ReturnType<typeof setTimeout>;
  private raum: Klangraum = 'huette';
  stelle(raum: Klangraum) {
    const k = RAUMKLANG[raum]; this.raum = raum; stelleRaumanteil(k.aussen); if (k.pause) meldeUntertitel('Wasser tropft, dahinter dröhnt es dumpf', 90);
    if (!this.kette) { const a = effekteAusgang(); if (a) { const { ctx, bus } = a, g = ctx.createGain(), f = ctx.createBiquadFilter(), n = ctx.createBufferSource(), o = ctx.createOscillator(), og = ctx.createGain(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = k.dumpf; n.buffer = rauschen(ctx); n.loop = true; o.frequency.value = 47; og.gain.value = .5; n.connect(f).connect(g); o.connect(og).connect(g); g.connect(bus); n.start(); o.start(); this.kette = { ctx, g, f, hall: echo(ctx, bus), quellen: [n, o] }; } }
    if (this.kette) { const { ctx, g, f } = this.kette; g.gain.setTargetAtTime(k.droehnen, ctx.currentTime, .35); f.frequency.setTargetAtTime(k.dumpf, ctx.currentTime, .35); }
    clearTimeout(this.uhr); this.tropfe();
  }
  private tropfe() {
    const { pause } = RAUMKLANG[this.raum]; if (!pause) return;
    this.uhr = setTimeout(() => { if (this.kette && !document.hidden) tropfen(this.kette.ctx, this.kette.hall, this.kette.ctx.currentTime, this.raum === 'kammer' ? .8 : 1.1); this.tropfe(); }, 1000 * pause * (.45 + 1.1 * Math.random()));
  }
  aus() {
    clearTimeout(this.uhr); stelleRaumanteil(1); const k = this.kette; this.kette = undefined; if (!k) return;
    k.g.gain.setTargetAtTime(0, k.ctx.currentTime, .12); setTimeout(() => { for (const q of k.quellen) q.stop(); k.g.disconnect(); k.hall.disconnect(); }, 700);
  }
}
