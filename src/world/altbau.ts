/**
 * Altbau-Baukasten (D1410): stellt ein Haus aus seinem Aufmaß (`hausaufnahme.ts`) in Nahqualität auf.
 *
 * Wände mit echten Öffnungen, Fenster mit Zarge, Flügeln und Steinbank, Pfannendach mit gewölbten Pfannen, Sparrenköpfe,
 * Rinne und Fallrohr. Er gilt für jedes Haus, das der Generator aufnimmt; eingeschaltet ist er bisher nur am Dorfwirtshaus.
 * Alles in Metern und fest je Saat.
 */
import type * as THREE from 'three';
import type { Hausmass, Oeffnung } from './hausaufnahme.js';
import { imRahmen, mal, Netzbau, ton, type P3, type Rahmen, type Ton } from './netzbau.js';
import { baueWinkeldach, dachhoehe, dachteile, type Dachteil, type Lage } from './winkeldach.js';
import { freieTraufe } from './winkeldetail.js';
import { maleSchaeden, mulberry, streueSchaeden, wertrauschen, type Schadenskarte, type Schadstelle, type Wandlage } from './wandschaden.js';

/** Pfanne: Deckbreite und sichtbare Länge. Gleich wie die Kachel `dorf-dach` in `tools/dorftexturen.py`. */
export const PFANNE = { breit: .25, lang: .35, jeKachel: [8, 6] as const };

export interface Altbauwunsch {
  saat: number;
  /** Zusätzliche Abbrüche neben den gestreuten; `streuung` 0 lässt nur diese übrig. */
  stellen?: readonly Schadstelle[];
  streuung?: number;
  wasserstand?: number;
  /** Dachflächen mit einzeln gewölbten Pfannen, sonst trägt die Kachel die Form. */
  nahdach?: (x: number, z: number, nx: number, nz: number) => boolean;
  /** Fallrohre stehen an der Wandstelle, die dem Punkt am nächsten liegt; ohne Angabe eines am Ende jeder Traufe. */
  fallrohre?: readonly (readonly [number, number])[];
  /** Anteil der Fenster mit Licht dahinter, und feste Fenster nach Lage. */
  scheinAnteil?: number;
  schein?: readonly (readonly [number, number])[];
  grund: (x: number, z: number) => number;
}
export interface Altbau {
  /** Putzwand; UV sind Meter entlang des Umrisses und über dem Boden. */
  wand: THREE.BufferGeometry; holz: THREE.BufferGeometry; stein: THREE.BufferGeometry; blech: THREE.BufferGeometry;
  glas: THREE.BufferGeometry; pfannen: THREE.BufferGeometry | null; dach: THREE.BufferGeometry;
  /** Einfacher geschlossener Dachkörper nur für den Schatten. */
  schatten: THREE.BufferGeometry;
  karte: Schadenskarte;
}

const FENSTERHOLZ = ton('#7d7e6c', 1), SPARREN = ton('#50443a'), BRETT = ton('#6d5a45'), TUERHOLZ = ton('#5b4c3a');
const BANK = ton('#8f8370'), ZINK = ton('#666b5e'), WEISS: Ton = [1, 1, 1];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const stufe = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Wand { a: readonly [number, number]; dx: number; dz: number; laenge: number; s: number; nx: number; nz: number }
export function wandfolge(m: Hausmass): Wand[] {
  let s = 0;
  return m.umriss.slice(0, -1).map((a, k) => {
    const b = m.umriss[k + 1], laenge = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / laenge, dz = (b[1] - a[1]) / laenge;
    const w = { a, dx, dz, laenge, s, nx: dz, nz: -dx };
    s += laenge;
    return w;
  }).filter(w => w.laenge > .02);
}
/** Lage eines Weltpunkts auf der Abwicklung: nächste Wand, deren Normale passt. */
export function aufAbwicklung(waende: readonly Wand[], x: number, z: number, nx: number, nz: number): { s: number; wand: Wand } {
  let beste = waende[0], wert = Infinity, s = 0;
  for (const w of waende) {
    const u = (x - w.a[0]) * w.dx + (z - w.a[1]) * w.dz, ab = Math.abs((x - w.a[0]) * w.nx + (z - w.a[1]) * w.nz);
    const g = ab + Math.max(0, -u, u - w.laenge) + 40 * (1 - (w.nx * nx + w.nz * nz));
    if (g < wert) { wert = g; beste = w; s = w.s + u; }
  }
  return { s, wand: beste };
}

const rahmenAn = (o: Oeffnung, y = o.unten): Rahmen => ({ x: o.x, y, z: o.z, nx: o.nx, nz: o.nz });

/** Kastenloses Sprossenfenster: Zarge vor und in der Laibung, zwei Flügel mit je einer Sprosse, Steinbank mit Gefälle. */
function baueFenster(o: Oeffnung, holz: Netzbau, stein: Netzbau, glas: Netzbau, saat: number, schein: number) {
  const r = rahmenAn(o), wurf = mulberry(saat), a = o.breite / 2, h = o.oben - o.unten, t = mal(FENSTERHOLZ, .82 + .3 * wurf());
  const K = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f = 1, seiten = 'vloru') => holz.kasten(r, x0, x1, y0, y1, z0, z1, mal(t, f), seiten);
  // Zarge: vier Bohlen, 2,5 cm vor dem Putz, damit die gebrochene Putzkante daneben Tiefe hat.
  K(-a - .095, -a, -.01, h + .02, -.03, .026); K(a, a + .095, -.01, h + .02, -.03, .026, .95);
  K(-a - .11, a + .11, h + .02, h + .12, -.03, .034, 1.04); K(-a - .095, a + .095, -.055, -.01, -.03, .022, .8, 'vlr');
  // Laibungsfutter, 15 cm tief.
  K(-a, -a + .022, 0, h, -.17, .0, .74, 'vr'); K(a - .022, a, 0, h, -.17, .0, .78, 'vl');
  K(-a, a, h - .022, h, -.17, .0, .55, 'vu'); K(-a, a, 0, .024, -.17, .012, .9, 'vo');
  const i = a - .022, z0 = -.150, z1 = -.098, st = .048, mitte = .56 * h;
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-i, -.004] : [.004, i], f = .94 + .1 * wurf(), z = z1 + (s > 0 ? .006 : 0);
    K(x0, x0 + st, .03, h - .03, z0, z, f, 'vlr'); K(x1 - st, x1, .03, h - .03, z0, z, f, 'vlr');
    K(x0 + st, x1 - st, .03, .10, z0, z - .003, f, 'vo'); K(x0 + st, x1 - st, h - .08, h - .03, z0, z - .003, f, 'vu');
    K(x0 + st, x1 - st, mitte - .013, mitte + .013, z0, z - .014, f * .96, 'vou');
  }
  // Schlagleiste über dem Stoß der Flügel, dahinter dunkler Raum, damit durch keine Fuge Licht fällt.
  K(-.017, .017, .03, h - .03, z1 - .01, z1 + .016, 1.02);
  holz.viereck([[-a, 0], [a, 0], [a, h], [-a, h]].map(([x, y]) => imRahmen(r, x, y, -.168)), [o.nx, 0, o.nz], [[0, 0], [1, 0], [1, 1], [0, 1]], [.004, .004, .004]);
  // Steinbank: 1,16 m breit, 9 cm Überstand, Gefälle nach vorn.
  stein.kasten(r, -a - .15, a + .15, -.150, -.052, -.02, .135, mal(BANK, .86 + .22 * wurf()), 'vlrou', .014);
  const zs = -.135, e = [[-i, .03], [i, .03], [i, h - .03], [-i, h - .03]] as const;
  glas.viereck(e.map(([x, y]) => imRahmen(r, x, y, zs)), [o.nx, 0, o.nz], e, [i, h, wurf()], undefined, e.map(() => [schein]));
}

function baueTuer(o: Oeffnung, holz: Netzbau, stein: Netzbau, blech: Netzbau, grund: number) {
  const r = rahmenAn(o), a = o.breite / 2, h = o.oben - o.unten;
  const K = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f = 1, seiten = 'vloru') => holz.kasten(r, x0, x1, y0, y1, z0, z1, mal(TUERHOLZ, f), seiten);
  K(-a - .13, -a, 0, h + .14, -.03, .035, 1.2); K(a, a + .13, 0, h + .14, -.03, .035, 1.15); K(-a - .15, a + .15, h, h + .15, -.03, .042, 1.25);
  K(-a, -a + .03, 0, h, -.24, .0, .7, 'vr'); K(a - .03, a, 0, h, -.24, .0, .7, 'vl'); K(-a, a, h - .03, h, -.24, .0, .5, 'vu');
  const bretter = Math.round(o.breite / .15), b = (o.breite - .06) / bretter;
  for (let i = 0; i < bretter; i++) K(-a + .03 + i * b + .003, -a + .03 + (i + 1) * b - .003, .01, h - .03, -.22, -.165 - .004 * (i % 3), .88 + .07 * (i * 7 % 4), 'vlr');
  for (const y of [.28, h - .45]) blech.kasten(r, -a + .04, a - .2, y, y + .05, -.17, -.158, ton('#3a3733'));
  blech.kasten(r, a - .15, a - .11, .98, 1.12, -.17, -.10, ton('#4a4640'));
  stein.kasten(r, -a - .2, a + .2, Math.min(-.2, grund - o.unten - .15), .0, -.22, .36, mal(BANK, .9), 'vlro', .012);
}

/** Vorderer Querschnitt der Hohlpfanne, wie `welle` in `tools/dorftexturen.py`. */
function welle(u: number): number {
  return u < .62 ? .10 * Math.cos(u / .62 * Math.PI) ** 2 * (u < .31 ? .9 : 1) : Math.sin(Math.max(0, Math.min(1, (u - .62) / .38)) * Math.PI) ** .9;
}
const STUETZEN = [0, .36, .62, .745, .875, 1] as const, WULST = .034;

/** Moos sitzt in Polstern, dichter in Schatten und Kehle. 0 kahl, 1 geschlossen. */
export const moosfeld = (x: number, z: number, saat: number): number =>
  stufe(.58, .90, .62 * wertrauschen(x * .55, z * .55, saat) + .26 * wertrauschen(x * 1.7, z * 1.7, saat + 3) + .20 * wertrauschen(x * 5, z * 5, saat + 7));

/** Eine Dachfläche von der Traufe bis zum First als Ebene: `a` läuft an der Traufe, `w` bergauf, `h` senkrecht zur Fläche. */
function dachflaeche(m: Hausmass, t: Dachteil, seite: -1 | 1) {
  const kante = seite < 0 ? t.q0 : t.q1, halb = Math.abs(t.m - kante), T = m.dach.traufe + m.dach.dick, hub = t.first - m.dach.traufe;
  const lang = Math.hypot(halb, hub), c = halb / lang, si = hub / lang, auf = Math.sign(t.m - kante);
  const P = (a: number, w: number, h: number): P3 => {
    const q = kante + auf * (w * c - h * si), p = t.f.laengsU ? m.welt(a, q) : m.welt(q, a);
    return [p[0], T + w * si + h * c, p[1]];
  };
  const d = (x: P3, y: P3): P3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], o = P(0, 0, 0);
  return { P, lang, A: d(P(1, 0, 0), o), W: d(P(0, 1, 0), o), N: d(P(0, 0, 1), o), spanne: (w: number) => [t.a0 + t.e0 * w / lang, t.a1 - t.e1 * w / lang] as const };
}

export function baueAltbau(m: Hausmass, wunsch: Altbauwunsch): Altbau {
  const { saat } = wunsch, wurf = mulberry(saat), waende = wandfolge(m), umfang = waende.reduce((s, w) => Math.max(s, w.s + w.laenge), 0);
  const wand = new Netzbau(), holz = new Netzbau(), stein = new Netzbau(), blech = new Netzbau(), glas = new Netzbau(), pfannen = new Netzbau(), fern = new Netzbau(), schatten = new Netzbau();
  const teile = dachteile(m.fluegel, m.dach), T = m.dach.traufe, oeffnungen = [...m.fenster, ...(m.tuer ? [m.tuer] : [])];

  // Wände bis zur Traufe, um die Öffnungen herum.
  const lagen: Wandlage[] = [], hoch = Math.max(...teile.map(t => t.first)) - m.boden + .4;
  for (const w of waende) {
    const loecher = oeffnungen.filter(o => o.nx * w.nx + o.nz * w.nz > .99 && Math.abs((o.x - w.a[0]) * w.nx + (o.z - w.a[1]) * w.nz) < .1)
      .map(o => ({ u: (o.x - w.a[0]) * w.dx + (o.z - w.a[1]) * w.dz, o })).filter(l => l.u > 0 && l.u < w.laenge).sort((p, q) => p.u - q.u);
    lagen.push({ s: w.s, laenge: w.laenge, oben: T - m.boden });
    const feld = (u0: number, u1: number, y0: number, y1: number) => {
      if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return;
      const e = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]] as const;
      wand.viereck(e.map(([u, y]) => [w.a[0] + w.dx * u, y, w.a[1] + w.dz * u] as const), [w.nx, 0, w.nz], e.map(([u, y]) => [w.s + u, y - m.boden] as const), WEISS);
    };
    let rand = 0;
    for (const { u, o } of loecher) {
      const l = u - o.breite / 2, r = u + o.breite / 2;
      feld(rand, l, m.fuss, T); feld(l, r, m.fuss, o.unten); feld(l, r, o.oben, T);
      rand = r;
    }
    feld(rand, w.laenge, m.fuss, T);
  }

  // Giebel, Untersicht und Stirnbretter kommen aus derselben Dachform wie im Generator; die Farbe dient nur als Fach.
  const fach = { deckung: {}, untersicht: {}, stirn: {}, wand: {} } as unknown as Record<'deckung' | 'untersicht' | 'stirn' | 'wand', THREE.Color>;
  baueWinkeldach(m.ring, m.fluegel, m.dach, m.welt, (a, b, c, d, farbe, n) => {
    const e = [a, b, c, d] as const, l = Math.hypot(...n) || 1, normal: P3 = [n[0] / l, n[1] / l, n[2] / l];
    if (farbe === fach.wand) {
      const { wand: w } = aufAbwicklung(waende, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2, normal[0], normal[2]);
      wand.viereck(e, normal, e.map(p => [w.s + (p[0] - w.a[0]) * w.dx + (p[2] - w.a[1]) * w.dz, p[1] - m.boden] as const), WEISS);
    } else if (farbe === fach.deckung) schatten.viereck(e, normal, e.map(() => [0, 0] as const), WEISS);
    else {
      const kx = b[0] - a[0], kz = b[2] - a[2], k = Math.hypot(kx, kz) || 1;
      const uv = e.map(p => { const lauf = ((p[0] - a[0]) * kx + (p[2] - a[2]) * kz) / k, quer = Math.hypot(p[0] - a[0] - kx / k * lauf, p[1] - a[1], p[2] - a[2] - kz / k * lauf); return [quer, lauf] as const; });
      holz.viereck(e, normal, uv, farbe === fach.stirn ? mal(SPARREN, .8) : mal(BRETT, .8));
      if (farbe === fach.stirn) schatten.viereck(e, normal, e.map(() => [0, 0] as const), WEISS);
    }
  }, fach);

  m.fenster.forEach((o, i) => {
    const fest = wunsch.schein?.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < 1), licht = fest || wurf() < (wunsch.scheinAnteil ?? .12);
    baueFenster(o, holz, stein, glas, saat * 31 + i, licht ? 1 : 0);
  });
  if (m.tuer) baueTuer(m.tuer, holz, stein, blech, wunsch.grund(m.tuer.x + m.tuer.nx * .4, m.tuer.z + m.tuer.nz * .4));

  // Dach. Verdeckt ist eine Stelle, über der ein anderer Flügel höher liegt.
  const verdeckt = (t: Dachteil, x: number, y: number, z: number, luft: number) => {
    const andere = teile.filter(o => o !== t);
    if (!andere.length) return false;
    const [u, v] = nachRing(m, x, z);
    return dachhoehe(andere, -1e9, u, v) + m.dach.dick > y + luft;
  };
  for (const t of teile) for (const seite of [-1, 1] as const) {
    if (m.dach.flach && seite > 0) continue;
    const f = dachflaeche(m, t, seite), mitte = f.P((t.a0 + t.a1) / 2, 0, 0), nah = !m.dach.flach && !!wunsch.nahdach?.(mitte[0], mitte[2], f.N[0], f.N[2]);
    const patina = (p: P3): Ton => { const g = .80 + .34 * wertrauschen(p[0] * .4, p[2] * .4, saat + 20), w = .94 + .14 * wertrauschen(p[0] * .9, p[2] * .9, saat + 21); return [g * w * 1.18, g * 1.58, g * (2 - w) * 1.95]; };
    if (!nah) {
      const nw = Math.max(1, Math.ceil(f.lang / 2)), na = Math.max(1, Math.ceil((t.a1 - t.a0) / 2));
      const punkt = (i: number, j: number) => { const w = -.05 + (f.lang + .05) * j / nw, [a0, a1] = f.spanne(Math.max(0, w)), a = lerp(a0, a1, i / na); return { p: f.P(a, w, .02), uv: [a / 2, w / 2.1] as const }; };
      for (let j = 0; j < nw; j++) for (let i = 0; i < na; i++) {
        const e = [punkt(i, j), punkt(i + 1, j), punkt(i + 1, j + 1), punkt(i, j + 1)];
        if (e.every(q => verdeckt(t, ...q.p, .3))) continue;
        fern.viereck(e.map(q => q.p), f.N, e.map(q => q.uv), e.map(q => patina(q.p)), undefined, e.map(q => [moosfeld(q.p[0], q.p[2], saat + 30)]));
      }
    } else {
      const reihen = Math.ceil(f.lang / PFANNE.lang);
      // Dunkle Lattung unter den Pfannen, sonst scheint zwischen ihnen der Himmel durch.
      const unten = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => f.P(lerp(...f.spanne(j * f.lang), i), j * f.lang, -.012));
      fern.viereck(unten, f.N, unten.map(() => [.03, .03] as const), mal(WEISS, .10), undefined, unten.map(() => [0]));
      for (let j = 0; j < reihen; j++) {
        const w0 = j * PFANNE.lang - .06, w1 = Math.min(f.lang, (j + 1) * PFANNE.lang - .01), [a0, a1] = f.spanne(Math.max(0, w0)), versatz = j * 3 + Math.floor(j / 6) * 5;
        for (let k = Math.ceil(a0 / PFANNE.breit); (k + 1) * PFANNE.breit <= a1 + .12; k++) {
          const ax = k * PFANNE.breit, probe = f.P(ax + .12, w1, .1);
          const wu = mulberry((k * 7919 + j * 104729 + saat) >>> 0);
          if (verdeckt(t, ...probe, .12)) continue;
          // Pfannen liegen nie ganz gleich: wenige Millimeter Hub, einzelne sind gerutscht.
          const hub = .004 * wu() + (wu() < .03 ? .012 : 0), kipp = (wu() - .5) * .010, rutsch = wu() < .02 ? -.05 : (wu() - .5) * .012, hell = .86 + .26 * wu();
          const reihe = (oben: boolean) => STUETZEN.map(u => {
            const w = (oben ? w1 : w0) + rutsch, h = (oben ? .008 : .034) + hub + kipp * (u - .5) + WULST * welle(u), d = .02, steig = WULST * (welle(Math.min(1, u + d)) - welle(Math.max(0, u - d))) / ((Math.min(1, u + d) - Math.max(0, u - d)) * PFANNE.breit);
            const p = f.P(ax + u * PFANNE.breit, w, h), n: P3 = [f.N[0] - f.A[0] * steig, f.N[1] - f.A[1] * steig, f.N[2] - f.A[2] * steig], l = Math.hypot(...n);
            const uv = [(k + versatz + .02 + u * .96) / 8, (j + (oben ? .97 : .02)) / 6] as const;
            return { p, n: [n[0] / l, n[1] / l, n[2] / l] as P3, uv, moos: moosfeld(p[0], p[2], saat + 30) };
          });
          const u = reihe(false), o = reihe(true), grund = patina(u[2].p), farbe: Ton = mal(grund, hell);
          for (let i = 0; i + 1 < STUETZEN.length; i++) {
            const e = [u[i], u[i + 1], o[i + 1], o[i]];
            pfannen.viereck(e.map(q => q.p), f.N, e.map(q => q.uv), farbe, e.map(q => q.n), e.map(q => [q.moos]));
            // Stirn der Pfanne: 2 cm gebrannter Ton, dunkler Spalt darunter.
            const s = [u[i], u[i + 1]], d = (p: P3, um: number): P3 => [p[0] - f.N[0] * um, p[1] - f.N[1] * um, p[2] - f.N[2] * um];
            const vorn: P3 = [-f.W[0], -f.W[1], -f.W[2]], tief = Math.min(.030 + hub, .03);
            pfannen.viereck([d(s[0].p, tief), d(s[1].p, tief), s[1].p, s[0].p], vorn, [s[0].uv, s[1].uv, s[1].uv, s[0].uv], [mal(farbe, .32), mal(farbe, .32), mal(farbe, .9), mal(farbe, .9)], undefined, s.concat(s).map(() => [0]));
          }
        }
      }
    }
  }
  // Firstziegel: halbrunde Kappen, je 38 cm.
  if (!m.dach.flach) for (const t of teile) {
    const F = t.first + m.dach.dick, von = t.a0 + t.e0, bis = t.a1 - t.e1, n = Math.floor((bis - von) / .38), g = mulberry(saat + 77);
    for (let i = 0; i < n; i++) {
      const a = von + i * .38, p = (d: number): P3 => { const q = t.f.laengsU ? m.welt(a + d, t.m) : m.welt(t.m, a + d); return [q[0], F - .035 + (d ? 0 : .014), q[1]]; };
      if (verdeckt(t, ...p(.2), .1)) continue;
      const f = mal([.62, .33, .23], .8 + .3 * g()), anfang = fern.ort.length / 3;
      fern.rohr([p(0), p(.40)], [.125, .110], 8, f, false, .5);
      for (let k = anfang; k < fern.ort.length / 3; k++) fern.mehr.push(0);
    }
  }

  // Traufe: Fußpfette, Sparrenköpfe, Rinne auf Haken, Fallrohr.
  for (const t of teile) for (const seite of [-1, 1] as const) {
    if (m.dach.flach) continue;
    const kante = seite < 0 ? t.q0 : t.q1, aussen = seite, wandq = kante - aussen * m.dach.ueber;
    const W = (a: number, q: number, y: number): P3 => { const p = t.f.laengsU ? m.welt(a, q) : m.welt(q, a); return [p[0], y, p[1]]; };
    const richtung = (() => { const o = W(0, 0, 0), p = W(0, aussen, 0), l = Math.hypot(p[0] - o[0], p[2] - o[2]); return [(p[0] - o[0]) / l, (p[2] - o[2]) / l] as const; })();
    const unter = (q: number) => T + Math.abs(q - kante) * t.steigung;
    for (const [von, bis] of freieTraufe(t, teile, m.ring, seite)) {
      const balken = (a: number, q0: number, q1: number, b: number, h0: number, h1: number, f: Ton) => {
        const [r0, r1] = [unter(q0), unter(q1)], S = (s: number, q: number, y: number) => W(a + s * b / 2, q, y), laengs = W(1, 0, 0), null0 = W(0, 0, 0), l: P3 = [laengs[0] - null0[0], 0, laengs[2] - null0[2]], lg = Math.abs(q1 - q0);
        for (const s of [-1, 1]) holz.viereck([S(s, q0, r0 - h0), S(s, q1, r1 - h1), S(s, q1, r1 - .005), S(s, q0, r0 - .005)], mal(l, s), [[0, 0], [0, lg], [h1, lg], [h0, 0]], f);
        holz.viereck([S(-1, q0, r0 - h0), S(1, q0, r0 - h0), S(1, q1, r1 - h1), S(-1, q1, r1 - h1)], [0, -1, 0], [[0, 0], [b, 0], [b, lg], [0, lg]], mal(f, .7));
        holz.viereck([S(-1, q1, r1 - h1), S(1, q1, r1 - h1), S(1, q1, r1 - .005), S(-1, q1, r1 - .005)], [richtung[0], 0, richtung[1]], [[0, 0], [b, 0], [b, h1], [0, h1]], mal(f, 1.35));
      };
      const zahl = Math.max(2, Math.round((bis - von) / 1.25));
      for (let i = 0; i < zahl; i++) balken(von + (bis - von) * (i + .5) / zahl, wandq - aussen * .05, kante - aussen * .20, .15, .30, .24, mal(SPARREN, .85 + .3 * wurf()));
      // Rinne: Halbrund mit umgebördelter Vorderkante. Die Achse liegt 9 cm vor der Traufkante.
      const q0 = kante + aussen * .075, y0 = T + m.dach.dick - .075, R = .082, n = 9, lg = bis - von;
      const profil = (k: number, r: number) => { const w = Math.PI * k / n; return [q0 - aussen * r * Math.cos(w), y0 - r * Math.sin(w)] as const; };
      const a0 = von - .03, a1 = bis + .03, st = Math.max(1, Math.round(lg / 1.6));
      for (let i = 0; i < st; i++) for (let k = 0; k < n; k++) for (const [r, um] of [[R, 1], [R - .006, -1]] as const) {
        const [p0, p1] = [profil(k, r), profil(k + 1, r)], A = lerp(a0, a1, i / st), B = lerp(a0, a1, (i + 1) / st), w = Math.PI * (k + .5) / n;
        const nk = (kk: number): P3 => { const q = Math.PI * kk / n, c = -Math.cos(q) * um, s = -Math.sin(q) * um; return [richtung[0] * c, s, richtung[1] * c]; };
        const normal: P3 = [richtung[0] * -Math.cos(w) * um, -Math.sin(w) * um, richtung[1] * -Math.cos(w) * um];
        blech.viereck([W(A, ...p0), W(B, ...p0), W(B, ...p1), W(A, ...p1)], normal, [[k * .029, A], [k * .029, B], [(k + 1) * .029, B], [(k + 1) * .029, A]], um < 0 ? mal(ZINK, .45) : mal(ZINK, .9 + .2 * wertrauschen(A, k, saat)), [nk(k), nk(k), nk(k + 1), nk(k + 1)]);
      }
      blech.rohr([W(a0, q0 + aussen * R, y0 + .004), W(a1, q0 + aussen * R, y0 + .004)], .011, 6, mal(ZINK, 1.1));
      for (const a of [a0, a1]) for (let k = 0; k < n; k++) blech.viereck([W(a, q0, y0), W(a, ...profil(k, R)), W(a, ...profil(k + 1, R)), W(a, q0, y0)], (() => { const o = W(0, 0, 0), p = W(a === a0 ? -1 : 1, 0, 0); return [p[0] - o[0], 0, p[2] - o[2]] as P3; })(), [[0, 0], [.1, 0], [.1, .1], [0, 0]], mal(ZINK, .8));
      for (let a = von + .45; a < bis; a += .92) blech.rohr(Array.from({ length: 8 }, (_, k) => W(a, ...profil(k / 7 * n, R + .008))), .012, 5, mal(ZINK, .62));

      // Fallrohr: Kessel, Schwanenhals zur Wand, drei Schellen, Auslauf über dem Boden.
      const lageA = (x: number, z: number) => { const [u, v] = nachRing(m, x, z); return t.f.laengsU ? [u, v] : [v, u]; };
      const plaetze = wunsch.fallrohre ? wunsch.fallrohre.map(([x, z]) => lageA(x, z)).filter(([a, q]) => a > von && a < bis && Math.abs(q - wandq) < 1).map(([a]) => a)
        : bis - von > 4 ? [bis - .5] : [];
      for (const a of plaetze) {
        const [wx, , wz] = W(a, wandq, 0), unten = wunsch.grund(wx + richtung[0] * .2, wz + richtung[1] * .2), an = wandq + aussen * .105, r = .052;
        const linie: P3[] = [W(a, q0, y0 - R + .01), W(a, q0, y0 - R - .10), W(a, q0, y0 - R - .20), W(a, lerp(q0, an, .06), y0 - R - .27), W(a, lerp(q0, an, .94), y0 - R - .27 - Math.abs(q0 - an) * .62), W(a, an, y0 - R - .36 - Math.abs(q0 - an) * .62),
          W(a, an, y0 - R - .52 - Math.abs(q0 - an) * .62), W(a, an, unten + 1.4), W(a, an, unten + .30), W(a, an + aussen * .025, unten + .22), W(a, an + aussen * .13, unten + .13)];
        blech.rohr(linie, [.105, .095, r, r, r, r, r, r, r, r, r * 1.04], 12, (i, k) => mal(ZINK, .86 + .22 * wertrauschen(i * 1.3, k * .7, saat + 5)));
        const oben = linie[6][1];
        for (const y of [oben - .06, lerp(oben, unten, .5), unten + .42]) {
          blech.rohr([W(a, an, y - .02), W(a, an, y + .02)], r + .008, 12, mal(ZINK, .6));
          blech.rohr([W(a, an, y), W(a, wandq - aussen * .02, y)], .009, 5, mal(ZINK, .5));
        }
      }
    }
  }

  // Schadenskarte über den ganzen Umriss.
  const loch = oeffnungen.map(o => ({ s: aufAbwicklung(waende, o.x, o.z, o.nx, o.nz).s, breite: o.breite, unten: o.unten - m.boden, oben: o.oben - m.boden }));
  const giebel = waende.map((w, i): Wandlage => ({ ...lagen[i], oben: Math.max(...[.1, .3, .5, .7, .9].map(q => dachhoehe(teile, T, ...nachRing(m, w.a[0] + w.dx * w.laenge * q, w.a[1] + w.dz * w.laenge * q)))) - m.boden }));
  const stellen = [...streueSchaeden(saat, giebel, loch, wunsch.streuung ?? 1), ...(wunsch.stellen ?? [])];
  const karte = maleSchaeden(saat, umfang, hoch, stellen, loch, lagen, wunsch.wasserstand);
  return { wand: wand.geometrie(), holz: holz.geometrie(), stein: stein.geometrie(), blech: blech.geometrie(), glas: glas.geometrie(['schein', 1]),
    pfannen: pfannen.ort.length ? pfannen.geometrie(['moos', 1]) : null, dach: fern.geometrie(['moos', 1]), schatten: schatten.geometrie(), karte };
}

/** Rückweg von der Welt in das System des Daches; `welt` ist eine Drehung mit Versatz. */
export function nachRing(m: Hausmass, x: number, z: number): Lage {
  const o = m.welt(0, 0), u = m.welt(1, 0), v = m.welt(0, 1), dx = x - o[0], dz = z - o[1];
  return [dx * (u[0] - o[0]) + dz * (u[1] - o[1]), dx * (v[0] - o[0]) + dz * (v[1] - o[1])];
}
