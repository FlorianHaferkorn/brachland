/**
 * D1759: Winkel- und Exponentialfunktionen nur aus Grundrechenarten, für Prüfsummen auf mehreren Prozessorarten.
 *
 * `Math.sin` und Verwandte dürfen je Prozessor in der letzten Stelle anders runden; +, −, ·, / und √ dürfen das nicht.
 * Nur für Tests und Werkzeuge, das Spiel rechnet weiter mit `Math`. `**` läuft an dieser Ersetzung vorbei.
 *
 * sin, cos, atan, atan2, exp und log sind nach fdlibm übertragen, Konstanten und Rechenweg unverändert:
 *
 *   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *   Developed at SunSoft, a Sun Microsystems, Inc. business.
 *   Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved.
 *
 * hypot rechnet mit Skalierung und Kahan-Summe. tan, tanh, asin, acos und pow sind daraus zusammengesetzt und nicht auf die
 * letzte Stelle genau, aber überall gleich.
 */
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
const hoch = (x: number) => { F[0] = x; return U[1]; };
const { abs, floor, sqrt } = Math;

/** Rest nach Vielfachen von π/2 als Summe zweier Zahlen. */
let r0 = 0, r1 = 0;
const PI_ZIFFERN = 314159265358979323846264338327950288419716939937510582097494459230781640628620899862803482534211706798n;
function viertel(x: number): number {
  const a = abs(x);
  if (a >= 8e5) {
    // Selten: ganzzahlig genau, mit π auf 102 Stellen.
    if (a >= 2 ** 80) throw new Error('festrechnen: Winkel zu groß');
    const BIT = 200n, halb = (PI_ZIFFERN << BIT) / (2n * 10n ** 101n);
    F[0] = a;
    const e = (U[1] >>> 20) - 1075, m = (BigInt(U[1] & 0xfffff | 0x100000) << 32n) + BigInt(U[0]);
    const fest = e < 0 ? (m << BIT) >> BigInt(-e) : m << (BIT + BigInt(e)), k = (fest + halb / 2n) / halb, rest = fest - k * halb;
    r0 = Number(rest) / 2 ** 200;
    r1 = Number(rest - BigInt(r0 * 2 ** 200)) / 2 ** 200;
    if (x < 0) { r0 = -r0; r1 = -r1; }
    return Number(x < 0 ? -k & 3n : k & 3n);
  }
  const n = floor(a * 6.36619772367581382433e-01 + .5);
  let r = a - n * 1.57079632673412561417e+00, w = n * 6.07710050650619224932e-11, y = r - w;
  const j = (hoch(a) >>> 20) & 2047;
  if (j - ((hoch(y) >>> 20) & 2047) > 16) {
    let t = r;
    w = n * 6.07710050630396597660e-11;
    r = t - w;
    w = n * 2.02226624879595063154e-21 - ((t - r) - w);
    y = r - w;
    if (j - ((hoch(y) >>> 20) & 2047) > 49) {
      t = r;
      w = n * 2.02226624871116645580e-21;
      r = t - w;
      w = n * 8.47842766036889956997e-32 - ((t - r) - w);
      y = r - w;
    }
  }
  r0 = y;
  r1 = (r - y) - w;
  if (x < 0) { r0 = -r0; r1 = -r1; return -n & 3; }
  return n & 3;
}
function kernSin(x: number, y: number): number {
  if (abs(x) < 7.450580596923828e-9) return x;
  const z = x * x, v = z * x;
  const r = 8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04 + z * (2.75573137070700676789e-06
    + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10)));
  return x - ((z * (.5 * y - v * r) - y) - v * -1.66666666666666324348e-01);
}
function kernCos(x: number, y: number): number {
  const a = abs(x);
  if (a < 7.450580596923828e-9) return 1;
  const z = x * x;
  const r = z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05
    + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11)))));
  if (a < .3) return 1 - (.5 * z - (z * r - x * y));
  let qx = .28125;
  if (a <= .78125) { U[1] = hoch(a) - 0x00200000; U[0] = 0; qx = F[0]; }
  const hz = .5 * z - qx;
  return (1 - qx) - (hz - (z * r - x * y));
}
function winkel(x: number, dazu: number): number {
  if (!Number.isFinite(x)) return NaN;
  let q = 0;
  if (abs(x) <= .7853981633974483) { r0 = x; r1 = 0; } else q = viertel(x);
  q = (q + dazu) & 3;
  const w = q & 1 ? kernCos(r0, r1) : kernSin(r0, r1);
  return q & 2 ? -w : w;
}
const sin = (x: number) => winkel(x, 0), cos = (x: number) => winkel(x, 1);

const AT_HOCH = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const AT_TIEF = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
function atan(x: number): number {
  if (x !== x) return x;
  const a = abs(x);
  if (a >= 2 ** 66) return x > 0 ? AT_HOCH[3] + AT_TIEF[3] : -AT_HOCH[3] - AT_TIEF[3];
  let id = -1, u = x;
  if (a < .4375) { if (a < 2 ** -27) return x; }
  else if (a < 1.1875) { if (a < .6875) { id = 0; u = (2 * a - 1) / (2 + a); } else { id = 1; u = (a - 1) / (a + 1); } }
  else if (a < 2.4375) { id = 2; u = (a - 1.5) / (1 + 1.5 * a); } else { id = 3; u = -1 / a; }
  const z = u * u, w = z * z;
  const s1 = z * (3.33333333333329318027e-01 + w * (1.42857142725034663711e-01 + w * (9.09088713343650656196e-02
    + w * (6.66107313738753120669e-02 + w * (4.97687799461593236017e-02 + w * 1.62858201153657823623e-02)))));
  const s2 = w * (-1.99999999998764832476e-01 + w * (-1.11111104054623557880e-01 + w * (-7.69187620504482999495e-02
    + w * (-5.83357013379057348645e-02 + w * -3.65315727442169155270e-02))));
  if (id < 0) return u - u * (s1 + s2);
  const r = AT_HOCH[id] - ((u * (s1 + s2) - AT_TIEF[id]) - u);
  return x < 0 ? -r : r;
}
const PI = 3.1415926535897931160, PI_TIEF = 1.2246467991473531772e-16;
function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN;
  const links = x < 0 || Object.is(x, -0), unten = y < 0 || Object.is(y, -0);
  if (y === 0) return links ? (unten ? -PI : PI) : y;
  if (x === 0) return unten ? -PI / 2 : PI / 2;
  if (!Number.isFinite(x)) {
    const w = Number.isFinite(y) ? (links ? PI : 0) : (links ? 3 * PI / 4 : PI / 4);
    return unten ? -w : w;
  }
  if (!Number.isFinite(y)) return unten ? -PI / 2 : PI / 2;
  const k = ((hoch(abs(y)) >>> 20) | 0) - ((hoch(abs(x)) >>> 20) | 0);
  const z = k > 60 ? PI / 2 + .5 * PI_TIEF : links && k < -60 ? 0 : atan(abs(y / x));
  if (!links) return unten ? -z : z;
  return unten ? (z - PI_TIEF) - PI : PI - (z - PI_TIEF);
}

const LN2_HOCH = 6.93147180369123816490e-01, LN2_TIEF = 1.90821492927058770002e-10;
function exp(x: number): number {
  if (x !== x) return x;
  if (x > 709.782712893383973096) return Infinity;
  if (x < -745.13321910194110842) return 0;
  const a = abs(x);
  if (a < 2 ** -28) return 1 + x;
  let k = 0, h = x, l = 0;
  if (a > .34657359027997264) {
    k = a < 1.0397207708399179 ? (x < 0 ? -1 : 1) : Math.trunc(1.44269504088896338700 * x + (x < 0 ? -.5 : .5));
    h = x - k * LN2_HOCH;
    l = k * LN2_TIEF;
  }
  const r = h - l, t = r * r;
  const c = r - t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05
    + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))));
  if (!k) return 1 - ((r * c) / (c - 2) - r);
  const y = 1 - ((l - (r * c) / (2 - c)) - h);
  // Zweierpotenz in zwei Schritten, damit auch sehr kleine Ergebnisse stimmen.
  const erst = k >> 1;
  return y * zwei(erst) * zwei(k - erst);
}
const zwei = (k: number) => { U[0] = 0; U[1] = (k + 1023) << 20; return F[0]; };
function log(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return x;
  let k = 0;
  if (x < 2 ** -1022) { x *= 2 ** 54; k = -54; }
  let h = hoch(x);
  const l = U[0];
  k += (h >>> 20) - 1023;
  h &= 0xfffff;
  const i = (h + 0x95f64) & 0x100000;
  U[1] = h | (i ^ 0x3ff00000);
  U[0] = l;
  k += i >>> 20;
  const f = F[0] - 1;
  if (f === 0) return k * LN2_HOCH + k * LN2_TIEF;
  const s = f / (2 + f), z = s * s, w = z * z;
  const r = w * (3.999999999940941908e-01 + w * (2.222219843214978396e-01 + w * 1.531383769920937332e-01))
    + z * (6.666666666666735130e-01 + w * (2.857142874366239149e-01 + w * (1.818357216161805012e-01 + w * 1.479819860511658591e-01)));
  if (((h - 0x6147a) | (0x6b851 - h)) > 0) {
    const hf = .5 * f * f;
    return k * LN2_HOCH - ((hf - (s * (hf + r) + k * LN2_TIEF)) - f);
  }
  return k * LN2_HOCH - ((s * (f - r) - k * LN2_TIEF) - f);
}

function hypot(...w: number[]): number;
function hypot(x: number, y: number): number {
  if (arguments.length !== 2) return hypotViele(Array.prototype.slice.call(arguments));
  // Derselbe Rechenweg ohne Feld, weil fast alle Aufrufe zwei Werte haben.
  const a = abs(x), b = abs(y);
  if (a === Infinity || b === Infinity) return Infinity;
  const m = a > b ? a : b;
  if (a !== a || b !== b) return NaN;
  if (m === 0) return 0;
  const p = a / m, q = b / m;
  return sqrt(p * p + q * q) * m;
}
function hypotViele(w: number[]): number {
  let m = 0;
  for (const x of w) { const a = abs(x); if (a === Infinity) return a; m = a > m || a !== a ? a : m; }
  if (m === 0 || m !== m) return m;
  let summe = 0, rest = 0;
  for (const x of w) {
    const n = abs(x) / m, s = n * n - rest, neu = summe + s;
    rest = (neu - summe) - s;
    summe = neu;
  }
  return sqrt(summe) * m;
}
function pow(x: number, y: number): number {
  if (y === 0) return 1;
  if (y === 1) return x;
  if (y === .5 && x >= 0) return sqrt(x);
  if (Number.isInteger(y) && abs(y) <= 64) {
    let p = 1, b = x;
    for (let n = abs(y); n; n = floor(n / 2)) { if (n % 2) p *= b; b *= b; }
    return y < 0 ? 1 / p : p;
  }
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x < 0) return NaN;
  return exp(y * log(x));
}
const tan = (x: number) => sin(x) / cos(x);
function tanh(x: number): number {
  if (abs(x) > 22) return x > 0 ? 1 : -1;
  const e = exp(2 * x);
  return abs(x) < 1e-5 ? x : (e - 1) / (e + 1);
}
const asin = (x: number) => atan2(x, sqrt((1 - x) * (1 + x)));
const acos = (x: number) => atan2(sqrt((1 - x) * (1 + x)), x);

export const FEST = { sin, cos, tan, atan, atan2, asin, acos, exp, log, pow, hypot, tanh };
/** Rundet ebenfalls je Prozessor, hier aber ohne eigene Fassung: lieber Abbruch als eine stille Lücke. */
const GESPERRT = ['acosh', 'asinh', 'atanh', 'cbrt', 'cosh', 'expm1', 'log10', 'log1p', 'log2', 'sinh'] as const;

/** Führt `tu` mit festen Rechenfunktionen aus. Danach gelten die ursprünglichen wieder, auch nach einem Fehler. */
export async function festGerechnet<T>(tu: () => T | Promise<T>): Promise<T> {
  const M = Math as unknown as Record<string, unknown>, vorher: Record<string, unknown> = {};
  for (const n of [...Object.keys(FEST), ...GESPERRT]) vorher[n] = M[n];
  try {
    Object.assign(M, FEST);
    for (const n of GESPERRT) M[n] = () => { throw new Error('festrechnen: Math.' + n + ' fehlt'); };
    return await tu();
  } finally {
    Object.assign(M, vorher);
  }
}
