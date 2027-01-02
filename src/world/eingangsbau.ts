/**
 * D1859 · Bauteile am Eingang und an der Wand, die Last oder Wasser ableiten: Vordach mit Tragwerk, Stufe vor der Schwelle,
 * Geländer am Podest, Sockelkante und Standrohr. Alles im Hausnetz. Maße aus `content/hausfuss.json`.
 */
import type { Color } from 'three';
import daten from '../../content/hausfuss.json';
import type { Bauzeit } from './dorfheute.js';
import { ausAnteil } from './hausfuss.js';
import { fassadenKasten, type HausQuad } from './hausbauteil.js';
import { AUFTRITT, PODEST } from './freitreppe.js';
import { rohrgelaender } from './rohrgelaender.js';

type Lage = readonly [number, number];
type P3 = [number, number, number];
export type Vordachart = 'holz' | 'beton' | 'stahl';
export interface Vordachstoff { dach: Color; holz: Color; schalung: Color; beton: Color; blech: Color; stahl: Color }

/** Örtlicher Rahmen an der Wand: u entlang, y hoch, v nach außen. */
function rahmen(quad: HausQuad, ort: Lage, t: Lage, n: Lage) {
  const P = (u: number, y: number, v: number): P3 => [ort[0] + t[0] * u + n[0] * v, y, ort[1] + t[1] * u + n[1] * v];
  const N = (u: number, y: number, v: number): P3 => [t[0] * u + n[0] * v, y, t[1] * u + n[1] * v];
  /** Balken mit vollem Querschnitt in der Ebene quer zur Wand. `stark` misst rechtwinklig zur Achse. */
  const stab = (u: number, a: Lage, b: Lage, breit: number, stark: number, farbe: Color) => {
    const dy = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(dy, dv), qy = dv / l, qv = -dy / l, h = stark / 2, c = breit / 2;
    const e = (s: number, [y, v]: Lage, o: number) => P(u + s * c, y + qy * h * o, v + qv * h * o);
    for (const o of [-1, 1]) quad(e(-1, a, o), e(1, a, o), e(1, b, o), e(-1, b, o), farbe, N(0, qy * o, qv * o));
    for (const s of [-1, 1]) quad(e(s, a, -1), e(s, b, -1), e(s, b, 1), e(s, a, 1), farbe, N(s, 0, 0));
    quad(e(-1, a, -1), e(1, a, -1), e(1, a, 1), e(-1, a, 1), farbe, N(0, -dy, -dv));
    quad(e(-1, b, -1), e(1, b, -1), e(1, b, 1), e(-1, b, 1), farbe, N(0, dy, dv));
  };
  return { P, N, stab, K: fassadenKasten(quad, ort, t, n) };
}

/** Bauarten der Bauzeit in der Reihenfolge, in der sie versucht werden: erst die geloste, dann die übrigen. */
export function vordachfolge(zeit: Bauzeit, wurf: number): Vordachart[] {
  const anteil: Partial<Record<Vordachart, number>> = daten.vordach.anteil[zeit], erste = ausAnteil(anteil, wurf);
  return [...new Set([...(erste ? [erste] : []), ...Object.keys(anteil) as Vordachart[]])];
}

/**
 * Vordach mit Kraftfluss. Holz: Dachlast → Sparren → Fußpfette → Kragholz → Kopfband → Wandstiel. Beton: eingespannte
 * Kragplatte mit Tropfkante. Stahl: Träger, an der Wand gelagert und vorn von zwei Zugstangen gehalten.
 * Gibt `false` zurück, wenn die Wand darüber zu niedrig ist.
 */
export function baueVordach(quad: HausQuad, ort: Lage, t: Lage, n: Lage, art: Vordachart, tuerBreite: number, sturz: number, oben: number, f: Vordachstoff): boolean {
  const { stab, K, P, N } = rahmen(quad, ort, t, n), { tiefeM: vt, seiteM } = daten.vordach, b = tuerBreite / 2 + seiteM;
  if (art === 'beton') {
    const u = sturz + .2, o = u + .14;
    if (o + .15 > oben) return false;
    K(-b, b, u, o, 0, vt, f.beton);
    // Wassernase unter der Vorderkante, Blechabschluss oben auf drei Seiten.
    K(-b + .03, b - .03, u - .014, u, vt - .06, vt - .04, f.beton);
    K(-b - .012, b + .012, o - .035, o + .02, vt - .012, vt + .014, f.blech);
    for (const s of [-1, 1]) K(s < 0 ? -b - .014 : b - .012, s < 0 ? -b + .012 : b + .014, o - .035, o + .02, 0, vt - .012, f.blech);
    return true;
  }
  if (art === 'stahl') {
    const y = sturz + .24, hinten = y + .1, a = b - .05;
    if (hinten + .72 > oben) return false;
    for (const s of [-1, 0, 1]) stab(s * a, [hinten, 0], [y, vt], .05, .08, f.stahl);
    K(-b + .025, b - .025, y - .04, y + .04, vt - .03, vt + .02, f.stahl);
    stab(0, [hinten + .05, 0], [y + .05, vt + .05], 2 * b, .014, f.blech);
    K(-b, b, hinten + .04, hinten + .15, 0, .014, f.blech);
    for (const s of [-1, 1]) {
      stab(s * a, [hinten + .58, .01], [y + .06, vt - .12], .018, .018, f.stahl);
      K(s * a - .05, s * a + .05, hinten + .51, hinten + .65, 0, .014, f.stahl);
    }
    return true;
  }
  const traufe = sturz + .31, first = traufe + .4, steig = (first - traufe) / vt, lage = (v: number) => first - steig * v;
  if (first + .1 > oben) return false;
  const a = b - .15, pv = vt - .2, pfette = lage(pv) - .145, krag = pfette - .1, stiel = .1, dach = (v: number, ab: number): Lage => [lage(v) - ab, v];
  // Deckung, Schalung darunter, Traufblech und Wandanschluss aus Blech.
  const q = (v: number, hub: number, s: number) => P(s * (b + .02), lage(v) + hub, v);
  quad(q(vt + .03, 0, -1), q(vt + .03, 0, 1), q(0, 0, 1), q(0, 0, -1), f.dach, N(0, 1, steig));
  for (const s of [-1, 1]) quad(q(0, 0, s), q(vt + .03, 0, s), q(vt + .03, -.055, s), q(0, -.055, s), f.holz, N(s, 0, 0));
  quad(q(vt + .03, 0, -1), q(vt + .03, 0, 1), q(vt + .03, -.055, 1), q(vt + .03, -.055, -1), f.holz, N(0, 0, 1));
  quad(q(vt + .03, -.055, -1), q(vt + .03, -.055, 1), q(0, -.055, 1), q(0, -.055, -1), f.schalung, N(0, -1, 0));
  K(-b - .02, b + .02, lage(0) - .005, lage(0) + .11, 0, .016, f.blech);
  K(-b - .02, b + .02, lage(vt + .03) - .05, lage(vt + .03) + .008, vt + .028, vt + .04, f.blech);
  const sparren = Math.max(3, Math.round(2 * b / .45));
  for (let i = 0; i < sparren; i++) stab(-b + .06 + (2 * b - .12) * i / (sparren - 1), dach(.01, .1), dach(vt - .02, .1), .06, .09, f.holz);
  K(-b + .02, b - .02, pfette - .1, pfette, pv - .05, pv + .05, f.holz);
  K(-b + .02, b - .02, lage(.05) - .245, lage(.05) - .145, 0, .08, f.holz);
  for (const s of [-1, 1]) {
    const u = s * a;
    K(u - .05, u + .05, krag - .82, lage(.05) - .245, 0, stiel, f.holz);
    K(u - .045, u + .045, krag - .11, krag, stiel, pv + .11, f.holz);
    // Kopfband unter 45°, oben und unten in die Hölzer eingelassen.
    stab(u, [krag - .11 - (pv - .1 - stiel) - .02, stiel - .03], [krag - .08, pv - .1 + .03], .07, .09, f.holz);
  }
  return true;
}

/** Eine massive Stufe vor der Schwelle: zurückgesetzter Block, überstehende Trittplatte mit gebrochener Kante. */
export function baueStufe(quad: HausQuad, ort: Lage, t: Lage, n: Lage, tuerBreite: number, schwelle: number,
  grund: (x: number, z: number) => number, farbe: Color, fuge: Color): readonly P3[] | undefined {
  const s = daten.stufe, { P, N, K } = rahmen(quad, ort, t, n), a = tuerBreite / 2 + s.ueberM, oben = schwelle - .012;
  const boden = [-a, 0, a].flatMap(u => [.05, s.tiefeM].map(v => { const q = P(u, 0, v); return grund(q[0], q[2]); }));
  const tief = Math.min(...boden);
  if (oben - tief < s.abM || oben - Math.max(...boden) < .01) return undefined;
  const v = s.tiefeM, f = s.faseM, dick = Math.min(s.plattenM, oben - tief - .01);
  K(-a + .02, a - .02, tief - .15, oben - dick, 0, v - s.vorM, farbe);
  const rand: P3[] = [P(-a + f, oben, 0), P(a - f, oben, 0), P(a - f, oben, v - f), P(-a + f, oben, v - f)];
  quad(rand[0], rand[1], rand[2], rand[3], farbe, [0, 1, 0]);
  quad(rand[3], rand[2], P(a, oben - f, v), P(-a, oben - f, v), farbe, N(0, 1, 1));
  quad(P(-a, oben - f, v), P(a, oben - f, v), P(a, oben - dick, v), P(-a, oben - dick, v), farbe, N(0, 0, 1));
  quad(P(-a, oben - dick, 0), P(a, oben - dick, 0), P(a, oben - dick, v), P(-a, oben - dick, v), farbe, [0, -1, 0]);
  for (const r of [-1, 1]) {
    quad(P(r * (a - f), oben, 0), P(r * (a - f), oben, v - f), P(r * a, oben - f, v), P(r * a, oben - f, 0), farbe, N(r, 1, 0));
    quad(P(r * a, oben - f, 0), P(r * a, oben - f, v), P(r * a, oben - dick, v), P(r * a, oben - dick, 0), farbe, N(r, 0, 0));
    K(r < 0 ? -a + .01 : tuerBreite / 2, r < 0 ? -tuerBreite / 2 : a - .01, oben - .002, oben + .007, 0, .016, fuge);
  }
  return rand;
}

/** Beidseitiges Geländer am Podest: das Stammstück vom Wehr, der Podestkante und den Stufen nachgeführt, samt Alter aus der Saat. */
export function sicherePodest(quad: HausQuad, ort: Lage, t: Lage, n: Lage, halb: number, oben: number, stufen: number,
  grund: (u: number, v: number) => number, farbe: Color, saat: number): void {
  const { P, N } = rahmen(quad, ort, t, n), ende = PODEST + (stufen - 1) * AUFTRITT, knick = PODEST - .06;
  const unten = stufen > 1 ? oben - (oben - grund(0, ende)) * (stufen - 1) / stufen : oben;
  const netz = { rohr(punkte: readonly P3[], r: number) {
    for (let i = 1; i < punkte.length; i++) {
      const a = punkte[i - 1]!, b = punkte[i]!, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, [x, y, z] = d.map(w => w / l) as P3;
      // Zwei Achsen quer zum Rohr; senkrechte Pfosten nehmen die Wandrichtung.
      const q: P3 = Math.abs(y) > .9 ? [1, 0, 0] : [-z / Math.hypot(x, z), 0, x / Math.hypot(x, z)], s: P3 = [y * q[2] - z * q[1], z * q[0] - x * q[2], x * q[1] - y * q[0]];
      const k = (e: P3, w: number) => { const f = Math.cos(w) * r, g = Math.sin(w) * r; return P(e[0] + q[0] * f + s[0] * g, e[1] + q[1] * f + s[1] * g, e[2] + q[2] * f + s[2] * g); };
      for (let m = 0; m < 4; m++) { const w = m * Math.PI / 2, v = w + Math.PI / 2, h = w + Math.PI / 4, f = Math.cos(h), g = Math.sin(h);
        quad(k(a, w), k(b, w), k(b, v), k(a, v), farbe, N(q[0] * f + s[0] * g, q[1] * f + s[1] * g, q[2] * f + s[2] * g)); }
    }
  } };
  for (const s of [-1, 1]) {
    const u = s * (halb - .05);
    rohrgelaender(netz, u, .06, knick, () => oben, saat + s);
    if (stufen > 1) rohrgelaender(netz, u, knick, ende - .08, z => oben + (unten - oben) * (z - knick) / (ende - .08 - knick), saat + 7 + s);
  }
}

/** Sockelkante: bei gedämmten Häusern ein Tropfprofil unter dem vorstehenden Putz, bei älteren ein vorgesetzter Putzsockel mit Schräge. */
export function baueSockelkante(quad: HausQuad, ort: Lage, t: Lage, n: Lage, laenge: number, luecke: Lage | undefined,
  fuss: number, kante: number, gedaemmt: boolean, putz: Color, blech: Color): void {
  const { K, P, N } = rahmen(quad, ort, t, n), { vorM: d, profilM } = daten.sockel;
  for (const [a, b] of luecke ? [[0, luecke[0]], [luecke[1], laenge]] : [[0, laenge]]) {
    if (b - a < .06) continue;
    if (gedaemmt) { K(a, b, kante - .004, kante + .012, 0, profilM, blech); K(a, b, kante - .016, kante - .004, profilM - .005, profilM, blech); continue; }
    const von = a < .001 ? -d : a, bis = b > laenge - .001 ? b + d : b;
    quad(P(von, fuss, d), P(bis, fuss, d), P(bis, kante - d, d), P(von, kante - d, d), putz, N(0, 0, 1));
    quad(P(von, kante - d, d), P(bis, kante - d, d), P(b, kante, 0), P(a, kante, 0), putz, N(0, 1, 1));
    if (a > .001) quad(P(a, fuss, 0), P(a, fuss, d), P(a, kante - d, d), P(a, kante, 0), putz, N(-1, 0, 0));
    if (b < laenge - .001) quad(P(b, fuss, 0), P(b, fuss, d), P(b, kante - d, d), P(b, kante, 0), putz, N(1, 0, 0));
  }
}
