/**
 * Kirchen mit Schiff, Chor und Turm (D751).
 *
 * Das amtliche Modell nennt je Gebäude eine Firsthöhe. Bei einer Kirche ist das die Turmspitze; der allgemeine
 * Hausbau zog deshalb ein einziges Satteldach vom Boden bis auf 47 m. Der Grundriss trennt Schiff, Chor, Anbau und
 * Turm eindeutig, die Zuordnung der Ecken steht in `content/kirchen.json`.
 *
 * Gemessen sind Grundriss und Gesamthöhe, belegt ist die Turmform (Bauwelt-Tabelle). Wandhöhe, Dachneigung und die
 * Teilung des Turms sind Rekonstruktion nach üblichen Verhältnissen.
 */
import { Color } from 'three';
import daten from '../../content/kirchen.json';
import type { HausQuad } from './hausbauteil.js';

type Lage = readonly [number, number];
type Punkt = [number, number, number];
export type Kirchendaten = (typeof daten.kirchen)[number];
export interface Kirchenfarben { wand: Color; dach: Color; helm: Color; sockel: Color; glas: Color; holz: Color; stein: Color }

/** Steiler als 50° trägt kein Haus im Tal sein Satteldach. */
const STEILSTE = Math.tan(50 * Math.PI / 180);

/** Kirche zu diesem Grundriss, falls Schiff und Turm zugeordnet sind. */
export function kirchendaten(art: string | undefined, punkte: readonly Lage[]): Kirchendaten | undefined {
  if (art !== 'church' || !punkte.length) return undefined;
  return daten.kirchen.find(k => k.osmEcke[0] === punkte[0][0] && k.osmEcke[1] === punkte[0][1]);
}

/**
 * Traufe eines Hauses, dessen amtlicher First für ein Satteldach zu hoch ist: Was über 50° hinausgeht, gehört zur
 * Wand. Bei Kirchen ohne Zuordnung zählt die Gesamthöhe zum Turm, dort gilt ein übliches Schiff.
 */
export function plausiblesDach(t: number, f: number, spannweite: number, kirche: boolean): { t: number; f: number } {
  const halb = spannweite / 2, hub = halb * STEILSTE;
  if (f - t <= hub) return { t, f };
  if (kirche) { const wand = Math.max(t, Math.min(9, spannweite * .6)); return { t: wand, f: Math.min(f, wand + halb * 1.05) }; }
  return { t: f - hub, f };
}

const mitte = (a: Lage, b: Lage): Lage => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const abstand = (a: Lage, b: Lage) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function baueKirche(k: Kirchendaten, ring: readonly Lage[], fuss: number, boden: number, hoehe: number,
  hoeheAn: (x: number, z: number) => number, quad: HausQuad, f: Kirchenfarben): void {
  const P = (p: Lage, y: number): Punkt => [p[0], y, p[1]];
  const dreieck = (a: Punkt, b: Punkt, c: Punkt, farbe: Color, n: Punkt) => quad(a, b, c, a, farbe, n);
  const schwerpunkt = (ps: readonly Lage[]): Lage => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];

  /** Wandscheibe mit Sockel; Fenster und Türen sitzen als eingetiefte Felder in der Wand. */
  interface Feld { u: number; unten: number; halb: number; hoch: number; bogen: boolean; farbe: Color; tief: number }
  const wand = (a: Lage, b: Lage, innen: Lage, oben: number, felder: readonly Feld[] = [], von = fuss) => {
    const l = abstand(a, b);
    if (l < .05) return;
    const t: Lage = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const m = mitte(a, b), s = (m[0] - innen[0]) * t[1] - (m[1] - innen[1]) * t[0] > 0 ? 1 : -1;
    const n: Punkt = [t[1] * s, 0, -t[0] * s];
    const W = (u: number, y: number, v = 0): Punkt => [a[0] + t[0] * u + n[0] * v, y, a[1] + t[1] * u + n[2] * v];
    let u0 = 0;
    for (const w of [...felder].sort((x, y) => x.u - y.u)) {
      const li = w.u - w.halb, re = w.u + w.halb, sturz = w.unten + w.hoch;
      quad(W(u0, von), W(li, von), W(li, oben), W(u0, oben), f.wand, n);
      quad(W(li, von), W(re, von), W(re, w.unten), W(li, w.unten), f.wand, n);
      // Rundbogen in sechs Stücken; die Wand darüber schließt an dieselben Punkte an.
      const bogen = Array.from({ length: w.bogen ? 7 : 2 }, (_, i, ) => {
        const q = w.bogen ? Math.PI * (1 - i / 6) : 0;
        return w.bogen ? [w.u + Math.cos(q) * w.halb, sturz - w.halb + Math.sin(q) * w.halb] as const : [i ? re : li, sturz] as const;
      });
      for (let i = 0; i + 1 < bogen.length; i++) {
        const [ua, ya] = bogen[i], [ub, yb] = bogen[i + 1];
        quad(W(ua, ya), W(ub, yb), W(ub, oben), W(ua, oben), f.wand, n);
        quad(W(ua, w.unten, -w.tief), W(ub, w.unten, -w.tief), W(ub, yb, -w.tief), W(ua, ya, -w.tief), w.farbe, n);
        const nachInnen: Punkt = [t[0] * (w.u - (ua + ub) / 2), -1, t[1] * (w.u - (ua + ub) / 2)];
        quad(W(ua, ya), W(ub, yb), W(ub, yb, -w.tief), W(ua, ya, -w.tief), f.stein, nachInnen);
      }
      const kaempfer = bogen[0][1];
      for (const [u, r] of [[li, 1], [re, -1]] as const)
        quad(W(u, w.unten), W(u, kaempfer), W(u, kaempfer, -w.tief), W(u, w.unten, -w.tief), f.stein, [t[0] * r, 0, t[1] * r]);
      quad(W(li, w.unten), W(re, w.unten), W(re, w.unten, -w.tief), W(li, w.unten, -w.tief), f.stein, [0, 1, 0]);
      if (w.farbe === f.glas) quad(W(w.u - .03, w.unten, .02 - w.tief), W(w.u + .03, w.unten, .02 - w.tief),
        W(w.u + .03, sturz, .02 - w.tief), W(w.u - .03, sturz, .02 - w.tief), f.stein, n);
      u0 = re;
    }
    quad(W(u0, von), W(l, von), W(l, oben), W(u0, oben), f.wand, n);
    if (von > fuss) return;
    // Sockel aus Bruchstein, 6 cm vor dem Putz. Vor Türen bleibt er offen.
    let s0 = 0;
    const tueren = felder.filter(w => w.farbe === f.holz).sort((x, y) => x.u - y.u);
    for (const ende of [...tueren.map(w => w.u - w.halb), l]) {
      quad(W(s0, fuss, .06), W(ende, fuss, .06), W(ende, boden + .55, .06), W(s0, boden + .55, .06), f.sockel, n);
      quad(W(s0, boden + .55, .06), W(ende, boden + .55, .06), W(ende, boden + .6, 0), W(s0, boden + .6, 0), f.sockel, [n[0], 1, n[2]]);
      s0 = (tueren.find(w => w.u - w.halb === ende)?.u ?? ende) + (tueren.find(w => w.u - w.halb === ende)?.halb ?? 0);
    }
  };
  const fensterreihe = (l: number, breite: number, unten: number, hoch: number, abstandJe: number): Feld[] => {
    const zahl = Math.floor((l - 1.2) / abstandJe);
    return Array.from({ length: Math.max(0, zahl) }, (_, i) => ({ u: l * (i + .5) / zahl, unten, halb: breite / 2, hoch, bogen: true, farbe: f.glas, tief: .32 }));
  };

  // Schiff und Chor
  const { giebel: [g0, g1], ende: [e0, e1], chor, wand: wandhoehe, neigung } = k.schiff;
  const A = ring[g0], B = ring[g1], C = ring[e0], D = ring[e1], polygon = chor.map(i => ring[i]);
  // `giebel[1]` und `ende[0]` liegen auf derselben Längsseite, `ende[1]` und `giebel[0]` auf der anderen.
  const traufe = boden + wandhoehe, spannweite = abstand(A, B);
  const first = traufe + spannweite / 2 * Math.tan(neigung * Math.PI / 180);
  const F0 = mitte(A, B), F1 = mitte(C, D), kern = schwerpunkt([A, B, C, D]);
  const hoch = Math.min(4.4, wandhoehe * .48), brust = boden + wandhoehe * .3;
  const tuerSeite = !k.turm.portal;
  const saum = [B, C, ...polygon, D, A];
  for (let i = 0; i + 1 < saum.length; i++) {
    const l = abstand(saum[i], saum[i + 1]), seite = i === 0 || i === saum.length - 2;
    wand(saum[i], saum[i + 1], kern, traufe, seite ? fensterreihe(l, 1.25, brust, hoch, 4.6)
      : l > 2.6 ? [{ u: l / 2, unten: brust, halb: .55, hoch, bogen: true, farbe: f.glas, tief: .32 }] : []);
  }
  wand(A, B, kern, traufe, tuerSeite ? [{ u: spannweite / 2, unten: boden, halb: .85, hoch: 2.9, bogen: true, farbe: f.holz, tief: .4 }] : []);
  const laengs: Lage = [(F0[0] - F1[0]) / abstand(F0, F1), (F0[1] - F1[1]) / abstand(F0, F1)];
  dreieck(P(A, traufe), P(B, traufe), P(F0, first), f.wand, [laengs[0], 0, laengs[1]]);
  if (!polygon.length) dreieck(P(C, traufe), P(D, traufe), P(F1, first), f.wand, [-laengs[0], 0, -laengs[1]]);

  // Dach: Überstand 45 cm in derselben Ebene, am Giebel 20 cm. Der Chor läuft als Walm zum Firstende.
  const UEBER = .45, fall = UEBER * Math.tan(neigung * Math.PI / 180), dick = .2;
  const quer: Lage = [(B[0] - A[0]) / spannweite, (B[1] - A[1]) / spannweite];
  const raus = (p: Lage, l: number, q: number): Lage => [p[0] + laengs[0] * l + quer[0] * q, p[1] + laengs[1] * l + quer[1] * q];
  const hinten = polygon.length ? 0 : -.2;
  const dachflaeche = (a: Lage, b: Lage, oben: readonly Lage[], n: Punkt) => {
    const [x, y] = oben, ta = traufe - fall;
    if (y) quad(P(a, ta), P(b, ta), P(y, first), P(x, first), f.dach, n);
    else dreieck(P(a, ta), P(b, ta), P(x, first), f.dach, n);
    // Traufbrett und Untersicht
    quad(P(a, ta), P(b, ta), P(b, ta - dick), P(a, ta - dick), f.holz, [n[0], 0, n[2]]);
  };
  for (const [s, a, b] of [[1, B, C], [-1, A, D]] as const) {
    const a1 = raus(a, .2, s * UEBER), b1 = raus(b, hinten, s * UEBER);
    dachflaeche(a1, b1, [raus(F0, .2, 0), raus(F1, hinten, 0)], [quer[0] * s, 1, quer[1] * s]);
    quad(P(a1, traufe - fall - dick), P(b1, traufe - fall - dick), P(b, traufe - fall - dick), P(a, traufe - fall - dick), f.holz, [0, -1, 0]);
    for (const [ecke, spitze, r] of [[a1, raus(F0, .2, 0), 1], ...(polygon.length ? [] : [[b1, raus(F1, hinten, 0), -1] as const])] as const)
      quad(P(ecke, traufe - fall), P(spitze, first), P(spitze, first - dick), P(ecke, traufe - fall - dick), f.holz, [laengs[0] * r, 0, laengs[1] * r]);
  }
  if (polygon.length) {
    const kante = [C, ...polygon, D], aussen = kante.map((p, i): Lage => {
      if (i === 0) return raus(p, 0, UEBER);
      if (i === kante.length - 1) return raus(p, 0, -UEBER);
      const l = abstand(F1, p);
      return [p[0] + (p[0] - F1[0]) / l * UEBER, p[1] + (p[1] - F1[1]) / l * UEBER];
    });
    for (let i = 0; i + 1 < aussen.length; i++) {
      const m = mitte(aussen[i], aussen[i + 1]);
      dachflaeche(aussen[i], aussen[i + 1], [F1], [m[0] - F1[0], 1, m[1] - F1[1]]);
    }
  }

  // Anbauten (Sakristei): niedriger, Pultdach zur Schiffswand hinauf.
  for (const indizes of k.anbauten) {
    const [a, b, c, d] = indizes.map(i => ring[i]);
    const innen = schwerpunkt([a, b, c, d]), unten = boden + wandhoehe * .5, oben = boden + wandhoehe * .5 + abstand(a, b) * .75;
    const lBc = abstand(b, c), lAb = abstand(a, b);
    wand(b, c, innen, unten, [{ u: lBc / 2, unten: boden + 1.5, halb: .45, hoch: 1.3, bogen: true, farbe: f.glas, tief: .3 }]);
    const hoeher = Math.min(oben, traufe - .3);
    for (const [p, q] of [[a, b], [d, c]] as const) {
      wand(p, q, innen, unten);
      const m = mitte(p, q);
      dreieck(P(p, unten), P(q, unten), P(p, hoeher), f.wand, [m[0] - innen[0], 0, m[1] - innen[1]]);
    }
    const r: Lage = [(b[0] - a[0]) / lAb, (b[1] - a[1]) / lAb], q: Lage = [(c[0] - b[0]) / lBc, (c[1] - b[1]) / lBc];
    const steig = (hoeher - unten) / lAb;
    const dachecke = (p: Lage, vor: number, seit: number, y: number): Punkt => [p[0] + r[0] * vor + q[0] * seit, y - vor * steig + .08, p[1] + r[1] * vor + q[1] * seit];
    const e = [dachecke(a, 0, -.2, hoeher), dachecke(b, .3, -.2, unten), dachecke(c, .3, .2, unten), dachecke(d, 0, .2, hoeher)] as const;
    quad(e[0], e[1], e[2], e[3], f.dach, [r[0], 1, r[1]]);
    quad(e[1], e[2], [e[2][0], e[2][1] - dick, e[2][2]], [e[1][0], e[1][1] - dick, e[1][2]], f.holz, [r[0], 0, r[1]]);
  }

  // Turm auf quadratischem Grundriss: außen die gemessene Kante, nach innen gleich tief. Der Dachreiter sitzt am First.
  const spitze = boden + hoehe;
  let ecken: Lage[], turmfuss = fuss;
  if (k.turm.kante) {
    const [a, b] = k.turm.kante.map(i => ring[i]), l = abstand(a, b), m = mitte(a, b);
    let r: Lage = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    if ((kern[0] - m[0]) * r[0] + (kern[1] - m[1]) * r[1] < 0) r = [-r[0], -r[1]];
    ecken = [a, b, [b[0] + r[0] * l, b[1] + r[1] * l], [a[0] + r[0] * l, a[1] + r[1] * l]];
  } else {
    const halb = k.turm.reiter! / 2, m = raus(F1, halb + .5, 0);
    ecken = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([p, q]): Lage =>
      [m[0] + (laengs[0] * p + quer[0] * q) * halb, m[1] + (laengs[1] * p + quer[1] * q) * halb]);
    turmfuss = first - spannweite * .2;
  }
  const tm = schwerpunkt(ecken), seite = abstand(ecken[0], ecken[1]);
  const schaft = boden + hoehe * k.turm.schaft, schall = Math.min(3.2, seite * .52);
  for (let i = 0; i < 4; i++) {
    const a = ecken[i], b = ecken[(i + 1) % 4], u = seite / 2;
    const felder: Feld[] = [{ u, unten: schaft - schall - seite * .16, halb: seite * .13, hoch: schall, bogen: true, farbe: f.holz, tief: .3 }];
    // Portal und Schallöffnung liegen übereinander; die Wand wird dafür waagerecht geteilt.
    const teilung = k.turm.reiter ? turmfuss : boden + (schaft - boden) * .55;
    if (!k.turm.reiter) wand(a, b, tm, teilung, i === 0 && k.turm.portal
      ? [{ u, unten: boden, halb: 1.05, hoch: 3.6, bogen: true, farbe: f.holz, tief: .5 }] : []);
    wand(a, b, tm, schaft, felder, teilung);
    // Gesimse: an der Teilung und unter dem Helm, 14 und 24 cm vor der Wand.
    const m = mitte(a, b), n: Lage = [(m[0] - tm[0]) / u, (m[1] - tm[1]) / u], t: Lage = [(b[0] - a[0]) / seite, (b[1] - a[1]) / seite];
    for (const [y, vor, dicke] of k.turm.reiter ? [[schaft, .1, .14]] as const : [[teilung, .14, .24], [schaft, .24, .34]] as const) {
      const G = (p: Lage, s: number, v: number, h: number): Punkt => [p[0] + n[0] * v + t[0] * s * v, h, p[1] + n[1] * v + t[1] * s * v];
      quad(G(a, -1, vor, y - dicke), G(b, 1, vor, y - dicke), G(b, 1, vor, y), G(a, -1, vor, y), f.stein, [n[0], 0, n[1]]);
      quad(G(a, -1, vor, y), G(b, 1, vor, y), G(b, 1, 0, y + .06), G(a, -1, 0, y + .06), f.stein, [0, 1, 0]);
      quad(G(a, -1, vor, y - dicke), G(b, 1, vor, y - dicke), G(b, 1, 0, y - dicke), G(a, -1, 0, y - dicke), f.stein, [0, -1, 0]);
    }
  }
  const kreuz = Math.min(1.8, seite * .4), helmspitze = spitze - kreuz;
  if (k.turm.helm === 'spitz') {
    // Vom Quadrat ins Achteck, darüber ein schlanker achtseitiger Helm.
    const r = seite / 2 + .28, uebergang = schaft + (helmspitze - schaft) * .16, r8 = seite * .43;
    const x: Lage = [(ecken[1][0] - ecken[0][0]) / seite, (ecken[1][1] - ecken[0][1]) / seite], z: Lage = [-x[1], x[0]];
    const Q = (radius: number, w: number, y: number, quadrat = false): Punkt => {
      const c = Math.cos(w), s = Math.sin(w), q = quadrat ? radius / Math.max(Math.abs(c), Math.abs(s)) : radius / Math.cos(Math.PI / 8);
      return [tm[0] + (x[0] * c + z[0] * s) * q, y, tm[1] + (x[1] * c + z[1] * s) * q];
    };
    for (let i = 0; i < 8; i++) {
      const w0 = (i - .5) * Math.PI / 4, w1 = (i + .5) * Math.PI / 4, wm = i * Math.PI / 4;
      const p = Q(1, wm, 0), n: Punkt = [p[0] - tm[0], .3, p[2] - tm[1]];
      if (i % 2) { // Eckzwickel: vom Achteck hinunter zur Turmecke
        const ecke = Q(r, wm, schaft, true);
        quad(Q(r, w0, schaft, true), ecke, Q(r8, w1, uebergang), Q(r8, w0, uebergang), f.helm, n);
        dreieck(ecke, Q(r, w1, schaft, true), Q(r8, w1, uebergang), f.helm, n);
      } else quad(Q(r, w0, schaft, true), Q(r, w1, schaft, true), Q(r8, w1, uebergang), Q(r8, w0, uebergang), f.helm, n);
      dreieck(Q(r8, w0, uebergang), Q(r8, w1, uebergang), [tm[0], helmspitze, tm[1]], f.helm, n);
    }
  } else {
    // Satteldach zwischen zwei Treppengiebeln, der First quer zur Außenkante.
    const [a, b, c, d] = ecken, hubGiebel = helmspitze - schaft - .5, stufen = 4;
    const V = mitte(a, b), H = mitte(d, c);
    for (const [p, q, s] of [[a, d, -1], [b, c, 1]] as const)
      quad(P(p, schaft), P(q, schaft), P(H, schaft + hubGiebel), P(V, schaft + hubGiebel), f.dach, [(b[0] - a[0]) * s, seite, (b[1] - a[1]) * s]);
    for (const [p, q] of [[a, b], [d, c]] as const) {
      const m = mitte(p, q), n: Lage = [(m[0] - tm[0]) / (seite / 2), (m[1] - tm[1]) / (seite / 2)], t: Lage = [(q[0] - p[0]) / seite, (q[1] - p[1]) / seite];
      for (let i = 0; i < stufen; i++) {
        const halb = seite / 2 * (1 - i / stufen), u = schaft + hubGiebel * i / stufen, o = schaft + hubGiebel * (i + 1) / stufen + .5;
        const T = (s: number, y: number, v: number): Punkt => [m[0] + t[0] * s - n[0] * v, y, m[1] + t[1] * s - n[1] * v];
        quad(T(-halb, u, 0), T(halb, u, 0), T(halb, o, 0), T(-halb, o, 0), f.wand, [n[0], 0, n[1]]);
        quad(T(-halb, u, .4), T(halb, u, .4), T(halb, o, .4), T(-halb, o, .4), f.wand, [-n[0], 0, -n[1]]);
        quad(T(-halb, o, 0), T(halb, o, 0), T(halb, o, .4), T(-halb, o, .4), f.stein, [0, 1, 0]);
        for (const s of [-1, 1]) quad(T(s * halb, u, 0), T(s * halb, o, 0), T(s * halb, o, .4), T(s * halb, u, .4), f.wand, [t[0] * s, 0, t[1] * s]);
      }
    }
  }
  // Turmkreuz
  const balken = (halbX: number, y0: number, y1: number) => {
    const x: Lage = [(ecken[1][0] - ecken[0][0]) / seite, (ecken[1][1] - ecken[0][1]) / seite];
    for (const s of [-1, 1]) {
      const n: Punkt = [-x[1] * s, 0, x[0] * s], K = (u: number, y: number): Punkt => [tm[0] + x[0] * u + n[0] * .04, y, tm[1] + x[1] * u + n[2] * .04];
      quad(K(-halbX, y0), K(halbX, y0), K(halbX, y1), K(-halbX, y1), f.holz, n);
    }
  };
  balken(.05, helmspitze - .3, spitze); balken(kreuz * .28, spitze - kreuz * .42, spitze - kreuz * .42 + .1);

  // Stufe vor der Tür, bündig zur Schwelle.
  const [ta, tb] = k.turm.portal && k.turm.kante ? [ecken[0], ecken[1]] : [A, B];
  const m = mitte(ta, tb), lt = abstand(ta, tb), t: Lage = [(tb[0] - ta[0]) / lt, (tb[1] - ta[1]) / lt];
  const weg = k.turm.portal && k.turm.kante ? tm : kern;
  let n: Lage = [t[1], -t[0]];
  if ((m[0] - weg[0]) * n[0] + (m[1] - weg[1]) * n[1] < 0) n = [-n[0], -n[1]];
  const S = (u: number, v: number, y: number): Punkt => [m[0] + t[0] * u + n[0] * v, y, m[1] + t[1] * u + n[1] * v];
  const tritt = hoeheAn(m[0] + n[0], m[1] + n[1]), zahl = Math.max(1, Math.min(8, Math.ceil((boden - tritt) / .17)));
  for (let i = 0; i < zahl; i++) {
    const y = boden - i * .17, v0 = i ? .9 + (i - 1) * .32 : 0, v1 = .9 + i * .32, b = 1.5 + i * .12;
    const unten = Math.min(y - .17, hoeheAn(m[0] + n[0] * v1, m[1] + n[1] * v1) - .1);
    quad(S(-b, v0, y), S(b, v0, y), S(b, v1, y), S(-b, v1, y), f.sockel, [0, 1, 0]);
    quad(S(-b, v1, y), S(b, v1, y), S(b, v1, unten), S(-b, v1, unten), f.sockel, [n[0], 0, n[1]]);
    for (const s of [-1, 1]) quad(S(s * b, 0, y), S(s * b, v1, y), S(s * b, v1, unten), S(s * b, 0, unten), f.sockel, [t[0] * s, 0, t[1] * s]);
  }
}
