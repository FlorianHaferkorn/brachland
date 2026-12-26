/**
 * Getretener Boden als Kachel (D1436): Höhe, Neigung und Fasern von weichem, betretenem Torf. Kein three.js.
 *
 * Eine Kachel misst 2,4 m, damit ein Schuhabdruck seine wirkliche Größe behält. Das Material schichtet sie zweimal
 * gegeneinander verdreht, sonst wäre die Wiederholung auf dem Weg zu sehen.
 */
import type { Fussspuren } from '../data/schema.js';
import { mulberry, wertrauschen } from './wandschaden.js';

/** Kantenlänge in Metern und Höhenspanne der Kachel: 0 bis 255 stehen für −`SPANNE`/2 bis +`SPANNE`/2. */
export const KACHEL = 2.4, SPANNE = .06;
/** Schuh der Größe 43: Sohle 29,5 cm lang, Ballen 10,4 cm, Absatz 7,2 cm breit. */
export const SCHUH = { lang: .295, ballen: .104, absatz: .072 };

const stufe = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Tiefe eines Abdrucks an der Stelle (l längs, q quer, in Metern): Absatz und Ballen drücken tiefer als das Gewölbe, am Rand quillt der Boden auf. */
export function abdruck(l: number, q: number): number {
  if (Math.abs(l) > .2 || Math.abs(q) > .1) return 0;
  // Abstand zum Umriss aus zwei Ellipsen, dazwischen ein schmaler Steg; weicher Torf rutscht an den Kanten nach.
  const e = (m: number, a: number, b: number, v: number) => { const x = (l - m) / a, y = (q - v) / b, r = Math.hypot(x, y); return (r - 1) * Math.min(a, b); };
  const absatz = e(-.103, .046, SCHUH.absatz / 2, 0), ballen = e(.058, .092, SCHUH.ballen / 2, .004), steg = Math.max(Math.abs(l + .035) - .05, Math.abs(q + .008) - .026);
  const d = Math.min(absatz, ballen, steg), druck = absatz < 0 ? 1 : ballen < 0 ? .85 : .5;
  return -druck * (1 - stufe(-.017, .007, d)) + .26 * stufe(.000, .010, d) * (1 - stufe(.012, .040, d));
}

/** Kachel mit `n`² Bildpunkten: Rot und Grün tragen die Neigung, Blau die Höhe, Alpha die Fasern. Läuft an allen Kanten nahtlos weiter. */
export function trittkachel(n = 512, saat = 1436): Uint8Array {
  const wurf = mulberry(saat), h = new Float32Array(n * n), faser = new Float32Array(n * n), px = KACHEL / n;
  // Krume: gitterförmiges Rauschen, dessen Zellen in der Kachel aufgehen.
  for (const [zellen, hub] of [[5, .011], [13, .008], [37, .0055], [97, .0032]] as const) {
    const g = Float32Array.from({ length: zellen * zellen }, () => wurf() - .5);
    for (let j = 0; j < n; j++) { const v = j / n * zellen, b = Math.floor(v), fb = v - b, sb = fb * fb * (3 - 2 * fb), r0 = b % zellen * zellen, r1 = (b + 1) % zellen * zellen;
      for (let i = 0; i < n; i++) { const u = i / n * zellen, a = Math.floor(u), fa = u - a, sa = fa * fa * (3 - 2 * fa), c = a % zellen, d = (a + 1) % zellen;
        h[j * n + i] += 2 * hub * ((g[r0 + c] * (1 - sa) + g[r0 + d] * sa) * (1 - sb) + (g[r1 + c] * (1 - sa) + g[r1 + d] * sa) * sb); } }
  }
  const um = (x: number, z: number, r: number, tu: (k: number, dx: number, dz: number) => void) => {
    const i0 = Math.floor((x - r) / px), i1 = Math.ceil((x + r) / px), j0 = Math.floor((z - r) / px), j1 = Math.ceil((z + r) / px);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) tu(((j % n + n) % n) * n + (i % n + n) % n, i * px - x, j * px - z);
  };
  // Vier Gänge von Kante zu Kante, abwechselnd links und rechts, 68 cm Schritt; ältere Abdrücke sind flacher.
  for (const [x0, z0, w, frisch] of [[.3, .2, 1.35, .45], [1.6, .4, 1.75, .6], [.9, 1.9, -1.2, .8], [2.1, 1.3, 1.52, 1]] as const) for (let s = 0; s < 4; s++) {
    const seite = s % 2 ? 1 : -1, l = s * .68 + .06 * wurf(), a = w + .14 * (wurf() - .5) + seite * .1, x = x0 + Math.cos(w) * l - Math.sin(w) * seite * .085, z = z0 + Math.sin(w) * l + Math.cos(w) * seite * .085, C = Math.cos(a), S = Math.sin(a), tief = .019 * frisch * (.8 + .4 * wurf());
    um(x, z, .20, (k, dx, dz) => { const d = abdruck(dx * C + dz * S, (dz * C - dx * S) * seite); if (d) h[k] = h[k] * (d < 0 ? 1 + .35 * d : 1) + tief * d; });
  }
  // Fasern und Halmstücke, 3 bis 13 cm lang, obenauf oder halb eingetreten.
  for (let f = 0; f < 300; f++) {
    const x = wurf() * KACHEL, z = wurf() * KACHEL, a = wurf() * 3.1416, C = Math.cos(a), S = Math.sin(a), lang = .015 + .05 * wurf() ** 2, dick = .0024 + .0018 * wurf(), krumm = (wurf() - .5) * 9, hell = .35 + .65 * wurf();
    um(x, z, lang + .01, (k, dx, dz) => { const l = dx * C + dz * S, q = dz * C - dx * S - krumm * l * l; if (Math.abs(l) > lang) return; const m = (1 - stufe(dick * .5, dick + px * .7, Math.abs(q))) * hell; if (m > faser[k]) { faser[k] = m; h[k] += .0022 * m; } });
  }
  const aus = new Uint8Array(n * n * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, dx = (h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n]) / (2 * px), dz = (h[(j + 1) % n * n + i] - h[(j + n - 1) % n * n + i]) / (2 * px);
    // Neigung bis ±1,25 (51°).
    aus.set([byte(127.5 - dx * 102), byte(127.5 - dz * 102), byte((h[k] / SPANNE + .5) * 255), byte(faser[k] * 255)], k * 4);
  }
  return aus;
}

/** Nur für frische Tritte. Maße aus D1436, Stollen und Krume als Formsetzung.
 * Positiv ist die Tiefe. Hinten an den beiden Lastflächen schiebt sich Torf hoch. */
function stiefel(r: Fussspuren['relief'], q: number, l: number, wand: number) {
  const x = Math.abs(q) - SCHUH.absatz / 2 + .019, y = Math.abs(l + .107) - .040 + .019;
  const absatz = Math.hypot(Math.max(0, x), Math.max(0, y)) + Math.min(0, Math.max(x, y)) - .019;
  const ballen = (Math.hypot((q - .004) / (SCHUH.ballen / 2), (l - .060) / .088) - 1) * SCHUH.ballen / 2;
  const hinten = absatz < ballen;
  const korn = wertrauschen(q / .013, l / .013, r.saat);
  const d = Math.min(absatz, ballen) + (korn - .5) * .006;
  const steg = (1 - stufe(.016, .027, Math.abs(q + .007))) * (1 - stufe(.020, .034, Math.abs(l + .047)));
  // Versetzte Querstege mit schrägen Rillen, unter dem Gewölbe kaum Druck.
  const reihe = (l + .103 - .39 * Math.abs(q)) / r.profilabstandM;
  const stollen = 1 - stufe(.25, .42, Math.abs(reihe - Math.round(reihe)));
  const druck = (hinten ? 1 : .86) * (.48 + .52 * stollen) * (1 - stufe(.001 - wand, .001, d));
  const breite = r.wulstBreiteM * (.65 + .35 * korn);
  const hintenAmFuss = 1 - stufe(-.6, .35, hinten ? (l + .107) / .040 : (l - .060) / .088);
  const wulst = r.wulstAnteil * stufe(.33, .71, korn) * (.18 + .82 * hintenAmFuss)
    * stufe(0, .4 * breite, d) * (1 - stufe(.4 * breite, breite, d));
  return Math.max(.10 * steg, druck) - wulst;
}

/** Koordinaten in Fußlängen, vorn positiv. Schuh aus D1436, Pfote aus dem Schlammfleck in „Der Eimer“. */
export function profil(w: Fussspuren, form: Fussspuren['arten'][string]['form'], q: number, l: number,
  wand = w.relief.wandTrockenM): number {
  if (form === 'schuh') return stiefel(w.relief, q * SCHUH.lang, l * SCHUH.lang, wand);
  const ei = (x: number, z: number, b: number, h: number) =>
    stufe(-.12, .25, 1 - Math.hypot((q-x)/b, (l-z)/h));
  let druck = 0;
  if (form === 'pfote') {
    const lang = w.arten['k7-wolf'].langM;
    for (const [x, z, b, h] of w.pfote) druck = Math.max(druck, ei(x/lang, z/lang, b/lang, h/lang));
  } else if (form === 'schale') {
    // Zwei getrennte Schalen, nach vorn spitzer.
    const b = .15 - .09 * l;
    druck = ei(Math.sign(q) * (b + .035), 0, b, .5);
    if (!q) return 0;
  } else {
    const molch = form === 'faecher';
    druck = molch ? ei(0, -.2, .26, .21) : ei(0, -.27, .06, .23);
    for (let i = -1; i <= 1; i += molch ? .5 : 1) {
      const t = Math.min(1, Math.max(0, (l + .15) / (.63 - .22 * Math.abs(i))));
      const d = Math.hypot(q - i * .47 * t, l + .15 - t * (.63 - .22 * Math.abs(i)));
      druck = Math.max(druck, 1 - stufe(.015, molch ? .082 : .056, d));
    }
  }
  return druck;
}
