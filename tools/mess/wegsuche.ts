/**
 * Fußwege zwischen beliebigen Punkten einer Region, gesucht auf denselben Weltabfragen wie die Wegproben
 * (`oental-antritt-probe.ts`, `moorweg-probe.ts`). Liefert Stützpunkte für `spielweg.mjs`.
 *
 *   node --import tsx tools/mess/wegsuche.ts oental halte.json wege.json
 *
 * `halte.json`: [{ "id": "…", "von": [x, z], "nach": [x, z], "radius": 4 }, …]. Der Weg endet im Radius um `nach`.
 * Gesucht wird mit A* auf 2 m, Wege werden bevorzugt, tiefes Wasser, Steilhang und bekannte Wildtiere gemieden.
 * Danach fällt jeder Zwischenpunkt weg, der auf gerader Linie frei gangbar ist. Kein Nachweis für den Browser:
 * Den liefert erst `kapitelreise.mjs`.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { Kollisionsfeld } from '../../src/spieler/kollision.js';

type Punkt = readonly [number, number];
export interface Gehwelt {
  /** Hindernisse in ihrer wirklichen Höhe, für Sichtfragen. */
  trifftKugel: Kollisionsfeld['trifftKugel'];
  schub(p: Punkt): number;
  hoehe(p: Punkt): number;
  tiefe(p: Punkt): number;
  aufWeg(p: Punkt): boolean;
  tiere: readonly Punkt[];
  halbB: number;
  halbT: number;
}
export interface Halt { id: string; von: Punkt; nach: Punkt; radius: number }

const ZELLE = 2;
const RAND = 0.7;
const TIEFE_MAX = 1.1;
const GEFAELLE_MAX = 0.68; // Spiel sperrt ab tan 40° = 0,839; Abstand für schräge Schritte.
const TIERABSTAND = 19;
const d2 = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export async function ladeGehwelt(region: string): Promise<Gehwelt> {
  if (region === 'oental') {
    const { ladeOentalAntritt } = await import('./oental-antritt-probe.js');
    const w = await ladeOentalAntritt();
    return { trifftKugel: w.trifftKugel, schub: w.schub, hoehe: w.basisHoehe, tiefe: w.wasserTiefe, aufWeg: w.istWeg,
      tiere: w.wildpunkte, halbB: w.halbB, halbT: w.halbT };
  }
  if (region === 'aschefeld') return (await (await import('./aschefeldweg-probe.js')).ladeAschefeld()).gehwelt;
  assert.equal(region, 'fahlmoos', 'Unbekannte Region ' + region);
  const { ladeMoorweg } = await import('./moorweg-probe.js');
  const w = await ladeMoorweg();
  return {
    trifftKugel: w.kollision.trifftKugel, schub: p => d2(p, w.kollision.schiebeRaus(...p)), hoehe: w.hoehe,
    tiefe: p => Math.max(w.bettTiefe(p), w.wasser(p)), aufWeg: w.aufWeg,
    tiere: w.molche.map(m => m.punkt), halbB: w.breite / 2, halbT: w.tiefe / 2,
  };
}

/** Freie gerade Strecke mit drei Spuren. */
export function frei(w: Gehwelt, a: Punkt, b: Punkt): boolean {
  const m = d2(a, b);
  if (m === 0) return true;
  const dx = (b[0] - a[0]) / m, dz = (b[1] - a[1]) / m;
  const n = Math.ceil(m / 0.5);
  for (let i = 0; i <= n; i++) {
    const s = m * i / n;
    for (const r of [-RAND, 0, RAND]) {
      const p: Punkt = [a[0] + dx * s - dz * r, a[1] + dz * s + dx * r];
      if (w.schub(p) > 1e-4 || w.tiefe(p) > TIEFE_MAX) return false;
      if (r === 0 && s + 1.4 <= m) {
        const v: Punkt = [p[0] + dx * 1.4, p[1] + dz * 1.4];
        if ((w.hoehe(v) - w.hoehe(p)) / 1.4 > GEFAELLE_MAX) return false;
      }
    }
  }
  return true;
}

class Halde {
  private k: number[] = []; private f: number[] = [];
  get leer() { return this.k.length === 0; }
  rein(k: number, f: number) {
    let i = this.k.length; this.k.push(k); this.f.push(f);
    while (i > 0) { const e = (i - 1) >> 1; if (this.f[e] <= f) break; this.k[i] = this.k[e]; this.f[i] = this.f[e]; i = e; }
    this.k[i] = k; this.f[i] = f;
  }
  raus(): number {
    const k0 = this.k[0], k = this.k.pop()!, f = this.f.pop()!, n = this.k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && this.f[c + 1] < this.f[c]) c++;
        if (this.f[c] >= f) break;
        this.k[i] = this.k[c]; this.f[i] = this.f[c]; i = c;
      }
      this.k[i] = k; this.f[i] = f;
    }
    return k0;
  }
}

export function sucheWeg(w: Gehwelt, von: Punkt, nach: Punkt, radius: number): Punkt[] {
  const nx = Math.floor(2 * w.halbB / ZELLE), nz = Math.floor(2 * w.halbT / ZELLE);
  const mitte = (k: number): Punkt => [((k % nx) + .5) * ZELLE - w.halbB, (Math.floor(k / nx) + .5) * ZELLE - w.halbT];
  const zelle = (p: Punkt) => Math.floor((p[1] + w.halbT) / ZELLE) * nx + Math.floor((p[0] + w.halbB) / ZELLE);
  const g = new Float32Array(nx * nz).fill(Infinity), her = new Int32Array(nx * nz).fill(-1);
  const kosten = new Float32Array(nx * nz).fill(-1), hoch = new Float32Array(nx * nz);
  const zu = new Uint8Array(nx * nz);
  // Wer schon schwimmt, darf bis zum nächsten Ufer weiterschwimmen. Im Spiel ertrinkt niemand.
  const schwimmt = w.tiefe(von) > TIEFE_MAX;
  const nahe = w.tiere.filter(t => d2(t, von) > 6);
  const pruefe = (k: number) => {
    if (kosten[k] >= 0) return kosten[k];
    const p = mitte(k);
    let c = 1;
    const tiefe = w.tiefe(p);
    if (Math.abs(p[0]) > w.halbB - 6 || Math.abs(p[1]) > w.halbT - 6
      || (tiefe > TIEFE_MAX && !(schwimmt && d2(p, von) < 40))) c = Infinity;
    else {
      for (const [ox, oz] of [[0, 0], [RAND, 0], [-RAND, 0], [0, RAND], [0, -RAND]])
        if (w.schub([p[0] + ox, p[1] + oz]) > 1e-4) { c = Infinity; break; }
      if (c < Infinity) {
        if (!w.aufWeg(p)) c += .5;
        if (tiefe > .25) c += tiefe > TIEFE_MAX ? 12 : 2;
        for (const t of nahe) if (Math.abs(t[0] - p[0]) < TIERABSTAND && Math.abs(t[1] - p[1]) < TIERABSTAND && d2(t, p) < TIERABSTAND) c += 6;
      }
    }
    hoch[k] = w.hoehe(p); kosten[k] = c;
    return c;
  };
  /** D879: Eine dünne Mauer (D944) steht zwischen zwei Zellmitten und fällt bei `pruefe` durchs Raster. */
  const dazwischen = (a: Punkt, b: Punkt) => [.1, .2, .3, .4, .5, .6, .7, .8, .9].some(t => w.schub([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) > 1e-4);
  const start = zelle(von), halde = new Halde();
  g[start] = 0; pruefe(start); halde.rein(start, d2(von, nach));
  let ziel = -1;
  while (!halde.leer) {
    const k = halde.raus();
    if (zu[k]) continue;
    zu[k] = 1;
    const p = mitte(k);
    if (d2(p, nach) <= radius) { ziel = k; break; }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const x = k % nx + dx, z = Math.floor(k / nx) + dz;
      if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
      const n = z * nx + x;
      if (zu[n]) continue;
      const c = pruefe(n);
      if (c === Infinity) continue;
      const weit = ZELLE * Math.hypot(dx, dz), steil = (hoch[n] - hoch[k]) / weit;
      if (steil > GEFAELLE_MAX || steil < -1.1) continue;
      const neu = g[k] + weit * (c + 2 * Math.max(0, Math.abs(steil) - .25));
      if (neu < g[n] && !dazwischen(k === start ? von : p, mitte(n))) { g[n] = neu; her[n] = k; halde.rein(n, neu + d2(mitte(n), nach)); }
    }
  }
  assert(ziel >= 0, 'Kein Fußweg von ' + von + ' nach ' + nach);
  const roh: Punkt[] = [];
  // Ohne die Mitte der Startzelle: Sie kann in einer Mauer liegen, an der die Figur steht.
  for (let k = ziel; k >= 0 && (k !== start || k === ziel); k = her[k]) roh.push(mitte(k));
  roh.push(von);
  roh.reverse();
  // Nur so weit glätten, wie die Kosten gleich bleiben: höchstens 40 m je Strecke, Tierabstand erhalten.
  const erlaubt = (a: Punkt, b: Punkt) => {
    if (!frei(w, a, b)) return false;
    const m = d2(a, b);
    for (const t of nahe) {
      const s = Math.max(0, Math.min(1, ((t[0] - a[0]) * (b[0] - a[0]) + (t[1] - a[1]) * (b[1] - a[1])) / (m * m || 1)));
      if (d2(t, [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])]) < TIERABSTAND - 2) return false;
    }
    return true;
  };
  const glatt: Punkt[] = [roh[0]];
  for (let i = 0; i < roh.length - 1;) {
    let j = i + 1;
    for (let n = Math.min(roh.length - 1, i + 20); n > i + 1; n--) if (erlaubt(roh[i], roh[n])) { j = n; break; }
    glatt.push(roh[j]); i = j;
  }
  return glatt.filter((p, i) => i === 0 || d2(p, glatt[i - 1]) > .3).map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]);
}

export const laenge = (p: readonly Punkt[]) => p.slice(1).reduce((s, q, i) => s + d2(q, p[i]), 0);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [region, ein, aus] = process.argv.slice(2);
  const halte = JSON.parse(readFileSync(ein, 'utf8')) as Halt[];
  const welt = await ladeGehwelt(region);
  const wege: Record<string, { meter: number; punkte: Punkt[] }> = {};
  let letzter: Punkt | undefined;
  for (const h of halte) {
    const von = h.von ?? letzter;
    assert(von, 'Der erste Halt braucht einen Start');
    const t = performance.now();
    try {
      const punkte = sucheWeg(welt, von, h.nach, h.radius);
      wege[h.id] = { meter: Math.round(laenge(punkte)), punkte };
      letzter = punkte.at(-1);
      console.log(h.id, wege[h.id].meter + ' m', punkte.length + ' Punkte', Math.round(performance.now() - t) + ' ms');
    } catch (fehler) {
      console.log(h.id, (fehler as Error).message);
      letzter = h.nach;
    }
  }
  writeFileSync(aus, JSON.stringify(wege) + '\n');
}
