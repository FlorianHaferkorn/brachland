/**
 * D821 — Was an einem Ort zu hören ist. Rein, ohne WebAudio: aus dem Biomraster um die Figur und der
 * Tageszeit folgen die Pegel der Schichten (`umwelt.ts` spielt sie). D1599 mischt im Freien den Wind und
 * das Rauschen des Regens aus dem Wetterlauf zu.
 */
import { WETTERWERTE, type Wetterzustand } from '../engine/wetter.js';
import { PHYSIK } from '../engine/physik.js';
import type { Biom } from '../world/osm.js';

export interface Klanglage {
  wind: number; blaetter: number; wasser: number; voegel: number; grillen: number; froesche: number;
  /** D824: Häuser ringsum (0…1) — Holzhacken, Hühner, Stimmen. */
  dorf: number;
}
export const STILL: Klanglage = { wind: 0, blaetter: 0, wasser: 0, voegel: 0, grillen: 0, froesche: 0, dorf: 0 };

/** Ab hier (m) ist Wasser nicht mehr zu hören. */
export const WASSER_WEITE = 70;
const RINGE = [4, 14, 30, 50, WASSER_WEITE];
const RICHTUNGEN = 8;

export interface Raster {
  biome: readonly (readonly Biom[])[];
  breite: number;
  tiefe: number;
}

export function biomBei(r: Raster, x: number, z: number): Biom {
  const n = r.biome.length;
  const i = (v: number, m: number) => Math.max(0, Math.min(n - 1, Math.round((v / m + 0.5) * (n - 1))));
  return r.biome[i(z, r.tiefe)][i(x, r.breite)];
}

/** Nacht wie in der Welt (`main.tsx` `istNacht`). */
export const nachtzeit = (t: number) => t >= 0.86 || t < 0.2;

export function klanglage(r: Raster, x: number, z: number, tageszeit: number, wetter?: Wetterzustand): Klanglage {
  const hier = biomBei(r, x, z);
  let wasserAbstand = hier === 'wasser' ? 0 : Infinity;
  let wald = 0, offen = 0, moor = 0, siedlung = 0, proben = 0;
  for (const radius of [0, ...RINGE]) {
    for (let k = 0; k < (radius ? RICHTUNGEN : 1); k++) {
      const w = (k / RICHTUNGEN) * Math.PI * 2;
      const b = biomBei(r, x + Math.cos(w) * radius, z + Math.sin(w) * radius);
      if (b === 'wasser') wasserAbstand = Math.min(wasserAbstand, radius);
      if (radius > 30) continue;
      proben++;
      if (b === 'wald' || b === 'gebuesch') wald++;
      else if (b === 'moor') moor++;
      else if (b === 'siedlung' || b === 'industrie' || b === 'ruine') siedlung++;
      else if (b === 'wiese' || b === 'acker' || b === 'fels') offen++;
    }
  }
  const anteil = (n: number) => (proben ? n / proben : 0);
  const nacht = nachtzeit(tageszeit);
  // Morgen und Abend: die Vögel rufen am meisten, um Mittag weniger, nachts nicht.
  const morgen = Math.max(0, 1 - Math.abs(tageszeit - 0.28) / 0.12);
  const abend = Math.max(0, 1 - Math.abs(tageszeit - 0.74) / 0.12);
  const vogelzeit = nacht ? 0 : 0.45 + 0.55 * Math.max(morgen, abend);
  const nah = wasserAbstand === Infinity ? 0 : Math.max(0, 1 - wasserAbstand / (WASSER_WEITE + 1));
  const lage = {
    wind: Math.min(1, 0.25 + 0.6 * anteil(offen) + 0.15 * (nacht || morgen > 0.3 ? 1 : 0) - 0.15 * anteil(siedlung)),
    blaetter: anteil(wald),
    wasser: nah * nah,
    voegel: vogelzeit * Math.min(1, anteil(wald) * 1.6 + anteil(offen) * 0.4),
    grillen: nacht || abend > 0.5 ? Math.min(1, anteil(offen) + anteil(wald) * 0.3) : 0,
    froesche: nacht || abend > 0.5 ? Math.min(1, anteil(moor) * 1.5 + nah * 0.5) : 0,
    dorf: Math.min(1, anteil(siedlung) * 2),
  };
  if (wetter) {
    const wind = wetter.windMs / PHYSIK.wind.tempo;
    const regen = Math.min(1, wetter.regenMmH / WETTERWERTE.elemente.regenVollMmH);
    lage.wind = Math.min(1, lage.wind * wind);
    lage.blaetter = Math.min(1, lage.blaetter * wind);
    lage.wasser += (1 - lage.wasser) * regen;
    lage.voegel *= 1 - regen;
    lage.grillen *= 1 - regen;
  }
  return lage;
}

/** Schrittfolge aus dem zurückgelegten Weg: eine Meldung je Schrittlänge, beim Rennen länger. */
export class Schrittzaehler {
  private weg = 0;
  private vorher?: [number, number];

  /** `true`, wenn ein Fuss aufsetzt. Sprünge (Reise, Aufwachen) zählen nicht. */
  schritt(x: number, z: number, dtS: number): boolean {
    const alt = this.vorher;
    this.vorher = [x, z];
    if (!alt || dtS <= 0) return false;
    const d = Math.hypot(x - alt[0], z - alt[1]);
    const tempo = d / dtS;
    if (d > 3 || tempo < 0.4) { this.weg = 0; return false; }
    this.weg += d;
    const laenge = tempo > 3.5 ? 1.35 : 0.75;
    if (this.weg < laenge) return false;
    this.weg %= laenge;
    return true;
  }
}

/** Die eine Zeile, die den Ort am deutlichsten beschreibt — für die Untertitel. */
export function klangbeschreibung(l: Klanglage): string | undefined {
  if (l.wasser > 0.25) return 'Wasser rauscht in der Nähe';
  if (l.dorf > 0.5) return 'Stimmen und Holzhacken im Dorf';
  if (l.froesche > 0.4) return 'Frösche quaken';
  if (l.grillen > 0.4) return 'Grillen zirpen';
  if (l.voegel > 0.5) return 'Vögel rufen';
  if (l.wind > 0.65) return 'Wind fegt über das offene Land';
  return undefined;
}

/** Laufzeit des Direktschalls in Sekunden. */
export const schalllaufzeit = (abstandM: number) => Math.max(0, abstandM) / PHYSIK.schalltempo;

/** Freifeld, WebAudio-Gain = relative Druckamplitude. Im Nahfeld auf Bezugspegel begrenzt. */
export const schallpegel = (abstandM: number, bezugM: number) => bezugM / Math.max(bezugM, abstandM);
