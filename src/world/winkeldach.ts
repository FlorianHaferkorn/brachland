/**
 * Dächer über winkligen Grundrissen (D752).
 *
 * Das gewöhnliche Hausdach deckt das umschließende Rechteck. Bei L-, T- und U-Häusern hing es dadurch über freiem
 * Boden, im Extrem 34 m weit. Hier wird der Grundriss in Rechtecke zerlegt; jeder Flügel trägt sein eigenes Dach mit
 * gleicher Traufe und Neigung und läuft bis zur Mitte des Nachbarflügels. Die Kehlen entstehen aus der Durchdringung.
 */
import { offeneDeckung, type Dachloch } from './dorfdeckung.js';
import { imPolygon } from './osm.js';
import type { Color } from 'three';
import type { HausQuad } from './hausbauteil.js';

export type Lage = readonly [number, number];
type Punkt = [number, number, number];

export interface Fluegel {
  u0: number; u1: number; v0: number; v1: number;
  /** Der First läuft entlang u. */
  laengsU: boolean;
  /** Dieses Ende (kleiner, großer Wert der Firstachse) steckt im Nachbarflügel. */
  innenA: boolean; innenB: boolean;
  /** Dieses Ende stößt an ein Nachbarhaus: Das Dach endet an der Wand (D1751). */
  stossA?: boolean; stossB?: boolean;
}

/** Weiter als so ragt kein Dach über die Wand hinaus. */
export const DACH_REICHWEITE = 2.6;
/** Vorsprünge bis zu dieser Tiefe deckt das Dach des Flügels mit. */
const VORSPRUNG = 1.9;

export function imRing(u: number, v: number, ring: readonly Lage[]): boolean {
  let innen = false;
  for (let k = 0; k < ring.length - 1; k++) {
    const [au, av] = ring[k], [bu, bv] = ring[k + 1];
    if ((av > v) !== (bv > v) && u < (bu - au) * (v - av) / (bv - av) + au) innen = !innen;
  }
  return innen;
}

function abstandAussen(u: number, v: number, ring: readonly Lage[]): number {
  if (imRing(u, v, ring)) return 0;
  let d = Infinity;
  for (let k = 0; k < ring.length - 1; k++) {
    const [au, av] = ring[k], [bu, bv] = ring[k + 1], du = bu - au, dv = bv - av, l2 = du * du + dv * dv;
    const t = l2 ? Math.max(0, Math.min(1, ((u - au) * du + (v - av) * dv) / l2)) : 0;
    d = Math.min(d, Math.hypot(u - au - du * t, v - av - dv * t));
  }
  return d;
}

/** Größter Abstand eines Rechtecks vom Grundriss, abgetastet im Meterraster. */
export function ueberhang(r: { u0: number; u1: number; v0: number; v1: number }, ring: readonly Lage[]): number {
  let d = 0;
  const nu = Math.max(2, Math.ceil((r.u1 - r.u0) / 1.5)), nv = Math.max(2, Math.ceil((r.v1 - r.v0) / 1.5));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++)
    d = Math.max(d, abstandAussen(r.u0 + (r.u1 - r.u0) * i / nu, r.v0 + (r.v1 - r.v0) * j / nv, ring));
  return d;
}

function stuetzen(werte: number[]): number[] {
  const s = [...werte].sort((a, b) => a - b), aus = [s[0]];
  for (const w of s) if (w - aus[aus.length - 1] > .7) aus.push(w);
  aus[aus.length - 1] = Math.max(aus[aus.length - 1], s[s.length - 1]);
  // Schräge Wände liefern kaum Stützen; große Felder werden deshalb geteilt.
  return aus.flatMap((w, i) => {
    const n = i + 1 < aus.length ? Math.max(1, Math.ceil((aus[i + 1] - w) / 4)) : 1;
    return Array.from({ length: n }, (_, j) => w + (i + 1 < aus.length ? (aus[i + 1] - w) * j / n : 0));
  });
}

/** Zerlegt einen Grundriss (Hüllenkoordinaten, geschlossener Ring) in Flügel, größter zuerst. */
export function zerlegeGrundriss(ring: readonly Lage[], firstLaengsU?: boolean, fest = false): Fluegel[] {
  const us = stuetzen(ring.map(p => p[0])), vs = stuetzen(ring.map(p => p[1]));
  const nu = us.length - 1, nv = vs.length - 1;
  if (nu < 1 || nv < 1) return [];
  const offen: boolean[] = [], belegt: boolean[] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    let treffer = 0;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++)
      if (imRing(us[i] + (us[i + 1] - us[i]) * (a + .5) / 5, vs[j] + (vs[j + 1] - vs[j]) * (b + .5) / 5, ring)) treffer++;
    belegt.push(treffer > 1); offen.push(treffer > 1);
  }
  const fluegel: Fluegel[] = [];
  while (offen.some(Boolean) && fluegel.length < 14) {
    let beste = 0, i0 = 0, i1 = 0, j0 = 0, j1 = 0;
    // Größtes Rechteck aus noch ungedeckten Feldern. Lange schmale Reste zählen weniger als kompakte Flügel.
    for (let a = 0; a < nu; a++) for (let c = 0; c < nv; c++) {
      let grenze = nu;
      for (let d = c; d < nv; d++) {
        let b = a;
        while (b < grenze && offen[d * nu + b]) b++;
        grenze = b;
        if (grenze === a) break;
        const bu = us[grenze] - us[a], bv = vs[d + 1] - vs[c], wert = bu * bv * Math.min(1, Math.min(bu, bv) / 4);
        if (wert > beste) { beste = wert; i0 = a; i1 = grenze; j0 = c; j1 = d + 1; }
      }
    }
    if (!beste) break;
    const frei = (a: number, b: number, c: number, d: number) => {
      for (let j = c; j < d; j++) for (let i = a; i < b; i++) if (offen[j * nu + i]) return true;
      return false;
    };
    // Kleine Vorsprünge nimmt der Flügel unter sein Dach.
    const [ku0, ku1, kv0, kv1] = [us[i0], us[i1], vs[j0], vs[j1]];
    for (let wuchs = true; wuchs;) {
      wuchs = false;
      if (i0 > 0 && ku0 - us[i0 - 1] <= VORSPRUNG && frei(i0 - 1, i0, j0, j1)) { i0--; wuchs = true; }
      if (i1 < nu && us[i1 + 1] - ku1 <= VORSPRUNG && frei(i1, i1 + 1, j0, j1)) { i1++; wuchs = true; }
      if (j0 > 0 && kv0 - vs[j0 - 1] <= VORSPRUNG && frei(i0, i1, j0 - 1, j0)) { j0--; wuchs = true; }
      if (j1 < nv && vs[j1 + 1] - kv1 <= VORSPRUNG && frei(i0, i1, j1, j1 + 1)) { j1++; wuchs = true; }
    }
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) offen[j * nu + i] = false;
    const r = { u0: us[i0], u1: us[i1], v0: vs[j0], v1: vs[j1] }, bu = r.u1 - r.u0, bv = r.v1 - r.v0;
    if (!fluegel.length) {
      const laengsU = firstLaengsU !== undefined && (fest || Math.min(bu, bv) / Math.max(bu, bv) > .6) ? firstLaengsU : bu >= bv;
      fluegel.push({ ...r, laengsU, innenA: false, innenB: false });
      continue;
    }
    // Der Flügel schließt mit seiner Stirn an den längsten berührten Nachbarn an.
    let seite = '', kante = 0, an: Fluegel | undefined;
    for (const n of fluegel) {
      const su = Math.min(r.u1, n.u1) - Math.max(r.u0, n.u0), sv = Math.min(r.v1, n.v1) - Math.max(r.v0, n.v0);
      for (const [name, liegt, laenge] of [
        ['u0', Math.abs(r.u0 - n.u1) < .8, sv], ['u1', Math.abs(r.u1 - n.u0) < .8, sv],
        ['v0', Math.abs(r.v0 - n.v1) < .8, su], ['v1', Math.abs(r.v1 - n.v0) < .8, su]] as const)
        if (liegt && laenge > kante) { kante = laenge; seite = name; an = n; }
    }
    const f: Fluegel = { ...r, laengsU: bu >= bv, innenA: false, innenB: false };
    if (an) {
      const quer = seite[0] === 'u', tiefe = quer ? bu : bv, breite = quer ? bv : bu;
      // Flache Anbauten längs der Traufe behalten ihren First in Längsrichtung, sonst stünde dort ein Quergiebel.
      if (tiefe > breite * .45) f.laengsU = quer;
      if (f.laengsU === quer) {
        const bis = quer ? (an.u0 + an.u1) / 2 : (an.v0 + an.v1) / 2;
        if (an.laengsU !== f.laengsU) {
          if (seite === 'u0') f.u0 = bis; else if (seite === 'u1') f.u1 = bis; else if (seite === 'v0') f.v0 = bis; else f.v1 = bis;
        }
        if (seite[1] === '0') f.innenA = true; else f.innenB = true;
      }
    }
    fluegel.push(f);
  }
  return fluegel;
}

/** Vorherrschende Wandrichtung im Bogenmaß, unter den vier rechtwinkligen die nächste zur gewünschten Firstrichtung. */
export function wandrichtung(ring: readonly Lage[], wunsch: number): number {
  let c = 0, s = 0;
  for (let k = 0; k < ring.length - 1; k++) {
    const du = ring[k + 1][0] - ring[k][0], dv = ring[k + 1][1] - ring[k][1], l = Math.hypot(du, dv), w = Math.atan2(dv, du) * 4;
    c += l * Math.cos(w); s += l * Math.sin(w);
  }
  const w = Math.atan2(s, c) / 4, viertel = Math.PI / 2;
  return w + Math.round((wunsch - w) / viertel) * viertel;
}

/** So weit reicht ein Dach über die gemeinsame Wand, damit keine Fuge aufgeht. */
export const STOSS = .01;
type Ring = [number, number][];
type Traufen = readonly ({ t: number } | null)[];
interface Nebenhaus { ring: Ring; traufe: number }
interface Reihenhaus { punkte: Ring; ebenen: number; art: string; lod2?: { t: number } | null }
const reihenringe = new WeakMap<object, (Nebenhaus & { x0: number; x1: number; z0: number; z1: number })[]>();
const reihentraufen = new WeakMap<object, Traufen>();
/** Vermessene Traufhöhen zur Gebäudeliste. Ohne sie zählen die Geschosse. */
export function merkeTraufen(liste: object, traufen: Traufen | undefined) {
  if (!traufen || reihentraufen.get(liste) === traufen) return;
  reihentraufen.set(liste, traufen); reihenringe.delete(liste);
}
const ANBAU = new Set(['garage', 'garages', 'carport', 'shed', 'hut', 'roof', 'greenhouse', 'service', 'transformer_tower']);
export const traufhoehe = (g: Reihenhaus, lod2 = g.lod2) => lod2?.t ?? (ANBAU.has(g.art) ? 2.4 : g.ebenen * 2.8);
/** Fremde Häuser nahe an `ring`, die mindestens bis `traufe` reichen. Über einen niedrigen Anbau darf ein Dach ragen. */
export function nebenhaeuser(liste: readonly Reihenhaus[], meter: (a: number, b: number) => [number, number], ring: Ring, traufe: number): Ring[] {
  let alle = reihenringe.get(liste);
  if (!alle) {
    const lod2 = reihentraufen.get(liste);
    reihenringe.set(liste, alle = liste.map((g, i) => {
      const r = g.punkte.map(([a, b]) => meter(a, b)), xs = r.map(p => p[0]), zs = r.map(p => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ring: r, traufe: traufhoehe(g, lod2?.[i] ?? g.lod2) };
    }));
  }
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
  const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1;
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  return alle.filter(g => g.x0 < x1 && g.x1 > x0 && g.z0 < z1 && g.z1 > z0 && g.traufe >= traufe - 1.2)
    // Das eigene Haus steht mit in der Liste, gleicher Rahmen heißt gleiches Haus.
    .filter(g => Math.abs((g.x0 + g.x1) / 2 - mx) + Math.abs((g.z0 + g.z1) / 2 - mz) > .05).map(g => g.ring);
}

/** Steht vor dieser Wand (von a nach b, Normale nach außen) auf mindestens zwei Dritteln ein Nachbarhaus? */
export function anNachbarwand(a: Lage, b: Lage, normale: Lage, nachbarn: readonly Ring[]): boolean {
  const treffer = [1 / 6, .5, 5 / 6].filter(t => nachbarn.some(r => imPolygon(
    [a[0] + (b[0] - a[0]) * t + normale[0] * .4, a[1] + (b[1] - a[1]) * t + normale[1] * .4], r)));
  return treffer.length >= 2;
}

export interface Winkeldach {
  schaden?: Dachloch;
  nebenschaden?: Dachloch;
  traufe: number; first: number; neigung: (spannweite: number) => number; ueber: number; ueberGiebel: number; dick: number; walm: boolean; flach: boolean;
}

export interface Dachteil { f: Fluegel; a0: number; a1: number; q0: number; q1: number; m: number; steigung: number; first: number; e0: number; e1: number }

/** Dachflächen je Flügel im eigenen System: a läuft am First entlang, q quer dazu. */
export function dachteile(fluegel: readonly Fluegel[], d: Winkeldach): Dachteil[] {
  return fluegel.map(f => {
    const [a, b, c, e] = f.laengsU ? [f.u0, f.u1, f.v0, f.v1] : [f.v0, f.v1, f.u0, f.u1];
    const halb = (e - c) / 2 + d.ueber, steigung = d.flach ? .15 / halb : Math.min(d.neigung(e - c), Math.max(.05, (d.first - d.traufe) / halb));
    const frei = d.walm ? d.ueber : d.ueberGiebel;
    const a0 = a - (f.innenA ? 0 : f.stossA ? STOSS : frei), a1 = b + (f.innenB ? 0 : f.stossB ? STOSS : frei);
    const einzug = d.walm && !d.flach ? Math.min((a1 - a0) / 2 - .05, halb) : 0;
    return { f, a0, a1, q0: c - d.ueber, q1: e + d.ueber, m: (c + e) / 2, steigung, first: d.traufe + halb * steigung,
      e0: f.innenA || f.stossA ? 0 : einzug, e1: f.innenB || f.stossB ? 0 : einzug };
  });
}

/** Höhe der Dachunterseite über einem Punkt, ohne Dach die Traufe. */
export function dachhoehe(teile: readonly Dachteil[], traufe: number, u: number, v: number): number {
  let h = traufe;
  for (const t of teile) {
    const a = t.f.laengsU ? u : v, q = t.f.laengsU ? v : u;
    if (a < t.a0 - .01 || a > t.a1 + .01 || q < t.q0 || q > t.q1) continue;
    const halb = t.m - t.q0;
    let w = halb - Math.abs(q - t.m);
    if (t.e0) w = Math.min(w, (a - t.a0) * halb / t.e0);
    if (t.e1) w = Math.min(w, (t.a1 - a) * halb / t.e1);
    h = Math.max(h, traufe + Math.max(0, w) * t.steigung);
  }
  return h;
}

/** Schnitt der Wand mit den Dachflächen. Die Neigung wechselt am First und
 * an den Graten. Bei mehreren Flügeln zählt an jeder Stelle das höchste Dach.
 * An der Stirn kann die Höhe springen, deshalb je Teilstück nur die dort
 * vorhandenen Flügel auf die beiden Endpunkte fortsetzen. */
export function wandprofil(teile: readonly Dachteil[], a: Lage, b: Lage, traufe: number) {
  const schnitte = [0, 1];
  const teileBei = (von: number, bis: number, wert: number) => {
    const s = (wert - von) / (bis - von);
    if (s > 0 && s < 1) schnitte.push(s);
  };
  const ebenen = teile.map(t => {
    const [u, v] = t.f.laengsU ? [0, 1] : [1, 0];
    for (const w of [t.a0, t.a1]) teileBei(a[u], b[u], w);
    for (const w of [t.q0, t.m, t.q1]) teileBei(a[v], b[v], w);
    const halb = t.m - t.q0;
    for (const [rand, einzug] of [[t.a0, t.e0], [t.a1, -t.e1]]) {
      if (!einzug) continue;
      for (const q of [t.q0, t.q1]) {
        const seite = (p: Lage) => (p[u] - rand) * (t.m - q) - (p[v] - q) * einzug;
        teileBei(seite(a), seite(b), 0);
      }
    }
    const ort = (i: number, s: number) => a[i] + (b[i] - a[i]) * s;
    return {
      trifft: (s: number) => ort(u,s) >= t.a0 && ort(u,s) <= t.a1 && ort(v,s) >= t.q0 && ort(v,s) <= t.q1,
      hoehe: (s: number) => traufe + t.steigung * Math.max(0, Math.min(halb - Math.abs(ort(v,s)-t.m),
        t.e0 ? (ort(u,s)-t.a0)*halb/t.e0 : Infinity, t.e1 ? (t.a1-ort(u,s))*halb/t.e1 : Infinity)),
    };
  });
  schnitte.sort((x, y) => x - y);
  const felder: { von: number; bis: number; h0: number; h1: number }[] = [];
  for (let i = 1; i < schnitte.length; i++) {
    const von = schnitte[i-1], bis = schnitte[i];
    if (bis - von < 1e-9) continue;
    const aktiv = ebenen.filter(e => e.trifft((von+bis)/2));
    // Zwischen zwei Schnitten ist jede Dachfläche eben. An der Kehle die
    // Schnittgerade zweier Flügel einfügen, sonst ragt die Wand übers Dach.
    const grenzen = [von, bis];
    for (let j = 0; j < aktiv.length; j++) for (let k = 0; k < j; k++) {
      const differenz = (s: number) => aktiv[j].hoehe(s) - aktiv[k].hoehe(s);
      const l = differenz(von), r = differenz(bis);
      if (l*r < 0) grenzen.push(von + (bis-von)*l/(l-r));
    }
    grenzen.sort((x, y) => x - y);
    const hoch = (s: number) => Math.max(traufe, ...aktiv.map(e => e.hoehe(s)));
    for (let j = 1; j < grenzen.length; j++) {
      const s = grenzen[j-1], e = grenzen[j];
      if (e-s > 1e-9) felder.push({ von: s, bis: e, h0: hoch(s), h1: hoch(e) });
    }
  }
  return felder;
}

/** Ein schräger Vorsprung kann wenige Zentimeter über das gerasterte
 * innere Flügelende hinausreichen. Nur bis zur tatsächlichen Wand ergänzen. */
function bisZurWand(teile: Dachteil[], ring: readonly Lage[], traufe: number) {
  const profile = ring.slice(1).map((b, i) => wandprofil(teile, ring[i], b, traufe));
  let geaendert = false;
  for (let k = 1; k < ring.length; k++) {
    const a = ring[k-1], b = ring[k];
    for (const { von, bis, h0, h1 } of profile[k-1]) {
      if (h0 > traufe || h1 > traufe) continue;
      const ort = (i: number, s: number) => a[i] + (b[i]-a[i])*s;
      let naechster = Infinity, ende: Dachteil | undefined, links = false;
      for (const t of teile) {
        const [u,v] = t.f.laengsU ? [0,1] : [1,0];
        const q = ort(v,(von+bis)/2), x = ort(u,(von+bis)/2);
        if (q < t.q0 || q > t.q1) continue;
        const l = x < t.a0;
        if (!(l ? t.f.innenA : t.f.innenB && x > t.a1)) continue;
        const d = l ? t.a0-x : x-t.a1;
        if (d < naechster) { naechster = d; ende = t; links = l; }
      }
      if (!ende || naechster > VORSPRUNG) continue;
      geaendert = true;
      const u = ende.f.laengsU ? 0 : 1;
      if (links) ende.a0 = Math.min(ende.a0, ort(u,von), ort(u,bis));
      else ende.a1 = Math.max(ende.a1, ort(u,von), ort(u,bis));
    }
  }
  return geaendert ? ring.slice(1).map((b, i) => wandprofil(teile, ring[i], b, traufe)) : profile;
}

export function baueHausfluegel(ring: readonly Lage[], fluegel: readonly Fluegel[], d: Winkeldach,
  welt: (u: number, v: number) => [number, number], quad: HausQuad,
  f: { deckung: Color; untersicht: Color; stirn: Color; wand: Color }): (u: number, v: number) => number {
  const teile = dachteile(fluegel, d);
  const profile = bisZurWand(teile, ring, d.traufe);
  dachschalen(teile, ring, d, welt, quad, f, f.stirn);
  for (let k = 1; k < ring.length; k++) {
    const a = ring[k-1], b = ring[k], du = b[0]-a[0], dv = b[1]-a[1];
    const o = welt(0, 0), p = welt(dv, -du);
    const n: Punkt = [p[0]-o[0], 0, p[1]-o[1]];
    const P = (s: number, y: number): Punkt => { const [x,z] = welt(a[0]+du*s, a[1]+dv*s); return [x,y,z]; };
    for (const { von, bis, h0, h1 } of profile[k-1]) {
      if (Math.max(h0,h1) <= d.traufe + 1e-6) continue;
      const A = P(von,d.traufe), B = P(bis,d.traufe), C = P(bis,h1), D = P(von,h0);
      if (h1 <= d.traufe + 1e-6) quad(A,B,D,A,f.wand,n);
      else quad(A,B,C,h0 <= d.traufe + 1e-6 ? A : D,f.wand,n);
    }
  }
  return (u, v) => dachhoehe(teile, d.traufe, u, v) + d.dick;
}

function dachschalen(teile: Dachteil[], ring: readonly Lage[], d: Winkeldach,
  welt: (u: number, v: number) => [number, number], quad: HausQuad,
  f: { deckung: Color; untersicht: Color; stirn: Color; wand: Color }, innenstirn?: Color) {
  const richtung = (laengs: boolean, a: number, y: number, q: number): Punkt => {
    const o = welt(0, 0), p = laengs ? welt(a, q) : welt(q, a);
    return [p[0] - o[0], y, p[1] - o[1]];
  };
  for (const t of teile) {
    const P = (a: number, q: number, y: number): Punkt => { const p = t.f.laengsU ? welt(a, q) : welt(q, a); return [p[0], y, p[1]]; };
    const N = (a: number, y: number, q: number) => richtung(t.f.laengsU, a, y, q);
    const f0 = t.a0 + t.e0, f1 = t.a1 - t.e1;
    for (const [hub, farbe, y] of [[d.dick, f.deckung, 1], [0, f.untersicht, -1]] as const) {
      const T = d.traufe + hub, F = t.first + hub;
      for (const q of [t.q0, t.q1]) {
        const bruch = t===teile[0] ? d.schaden : t===teile[1] ? d.nebenschaden : undefined;
        if (bruch && q===bruch.rand) {
          offeneDeckung(bruch,t.a0,t.a1,t.m,(a,v)=>P(a,v,T+Math.abs(v-q)*t.steigung),quad,farbe,y);
        } else quad(P(t.a0, q, T), P(t.a1, q, T), P(f1, t.m, F), P(f0, t.m, F), farbe, [0,y,0]);
      }
      for (const [a, spitze, e] of [[t.a0, f0, t.e0], [t.a1, f1, t.e1]] as const)
        if (e) { const A = P(a, t.q0, T); quad(A, P(a, t.q1, T), P(spitze, t.m, F), A, farbe, [0, y, 0]); }
    }
    for (const [q, s] of [[t.q0, -1], [t.q1, 1]] as const)
      quad(P(t.a0, q, d.traufe), P(t.a1, q, d.traufe), P(t.a1, q, d.traufe + d.dick), P(t.a0, q, d.traufe + d.dick), f.stirn, N(0, 0, s));
    for (const [a, innen, e, s] of [[t.a0, t.f.innenA, t.e0, -1], [t.a1, t.f.innenB, t.e1, 1]] as const) {
      if (e) quad(P(a, t.q0, d.traufe), P(a, t.q1, d.traufe), P(a, t.q1, d.traufe + d.dick), P(a, t.q0, d.traufe + d.dick), f.stirn, N(s, 0, 0));
      else if (innen) {
        if (innenstirn) for (const q of [t.q0,t.q1])
          quad(P(a,q,d.traufe), P(a,t.m,t.first), P(a,t.m,t.first+d.dick), P(a,q,d.traufe+d.dick), innenstirn, N(s,0,0));
        // Überragt der Flügel den Nachbarn, schließt eine Wand das Dach dahinter.
        // 4 cm hinter der Dachkante, damit zwei Flügel, die sich in der Mitte treffen, keine deckungsgleichen Wände bauen.
        const e = a - s * .04, A = P(e, t.q0, d.traufe + d.dick);
        quad(A, P(e, t.q1, d.traufe + d.dick), P(e, t.m, t.first + d.dick), A, f.wand, N(s, 0, 0));
      } else {
        for (const q of [t.q0, t.q1])
          quad(P(a, q, d.traufe), P(a, t.m, t.first), P(a, t.m, t.first + d.dick), P(a, q, d.traufe + d.dick), f.stirn, N(s, 0, 0));
        // Steht vor diesem Giebel ein niedrigerer Flügel, trägt keine Außenwand das Dreieck darüber.
        const wand = a - s * ((s < 0 ? t.f.stossA : t.f.stossB) ? STOSS : d.ueberGiebel), tiefe = t.q1 - t.q0;
        const verdeckt = [.12, .3, .5, .7, .88].some(q => {
          const u = wand + s * .4, v = t.q0 + tiefe * q;
          return t.f.laengsU ? imRing(u, v, ring) : imRing(v, u, ring);
        });
        if (verdeckt) { const A = P(wand, t.q0, d.traufe); quad(A, P(wand, t.q1, d.traufe), P(wand, t.m, t.first), A, f.wand, N(s, 0, 0)); }
      }
    }
  }
}

/** Bestehender Altbau-Baukasten mit seinem eigenen Wandaufmaß (D1410). */
export function baueWinkeldach(ring: readonly Lage[], fluegel: readonly Fluegel[], d: Winkeldach,
  welt: (u: number, v: number) => [number, number], quad: HausQuad,
  f: { deckung: Color; untersicht: Color; stirn: Color; wand: Color }): (u: number, v: number) => number {
  const teile = dachteile(fluegel, d);
  dachschalen(teile, ring, d, welt, quad, f);
  // Wandfelder von der Traufe bis zur Dachunterseite. Geteilt wird, wo ein Dach beginnt, endet oder seinen First hat.
  const umlauf = Math.sign(ring.slice(1).reduce((s, b, k) => s + ring[k][0] * b[1] - b[0] * ring[k][1], 0));
  for (let k = 0; k < ring.length - 1; k++) {
    const [au, av] = ring[k], [bu, bv] = ring[k + 1], l = Math.hypot(bu - au, bv - av);
    if (l < .05) continue;
    const schnitte = [0, 1];
    for (const t of teile) for (const [achse, wert] of [
      ...[t.a0, t.a1, ...(t.e0 ? [t.a0 + t.e0] : []), ...(t.e1 ? [t.a1 - t.e1] : [])].map(w => [t.f.laengsU, w] as const),
      ...[t.q0, t.m, t.q1].map(w => [!t.f.laengsU, w] as const)]) {
      const von = achse ? au : av, bis = achse ? bu : bv;
      const s = Math.abs(bis - von) > .01 ? (wert - von) / (bis - von) : -1;
      if (s > .001 && s < .999) schnitte.push(s);
    }
    schnitte.sort((x, y) => x - y);
    const n: Punkt = (() => {
      const o = welt(0, 0), p = welt((bv - av) / l * umlauf, -(bu - au) / l * umlauf);
      return [p[0] - o[0], 0, p[1] - o[1]];
    })();
    for (let i = 0; i + 1 < schnitte.length; i++) {
      const s = schnitte[i], e = schnitte[i + 1];
      if (e - s < .002) continue;
      const S = (q: number): Lage => [au + (bu - au) * q, av + (bv - av) * q];
      const [sa, ea] = [S(s + (e - s) * .002), S(e - (e - s) * .002)];
      const h0 = dachhoehe(teile, d.traufe, ...sa), h1 = dachhoehe(teile, d.traufe, ...ea);
      if (Math.max(h0, h1) - d.traufe < .02) continue;
      const [x0, z0] = welt(...S(s)), [x1, z1] = welt(...S(e));
      // Endet das Feld rechts an der Traufe, wäre das erste Dreieck flächenlos und ohne Seite.
      const A: Punkt = [x0, d.traufe, z0], B: Punkt = [x1, d.traufe, z1], C: Punkt = [x1, h1, z1], D: Punkt = [x0, h0, z0];
      if (h1 - d.traufe < .005) quad(A, B, D, A, f.wand, n); else if (h0 - d.traufe < .005) quad(A, B, C, A, f.wand, n); else quad(A, B, C, D, f.wand, n);
    }
  }
  return (u, v) => dachhoehe(teile, d.traufe, u, v) + d.dick;
}
