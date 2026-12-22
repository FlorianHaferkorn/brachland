/**
 * D772: Hautfarbe aus dem eigenen Zielbild auf die UV des Kopfs. Das Licht des Zielbilds wird herausgerechnet: Die Flächenrichtung ist an
 * jeder Stelle bekannt, neun Kugelfunktionen beschreiben das weiche Studiolicht. Das Zielbild trägt nur 1,2 Punkte je Millimeter,
 * Poren und feine Zeichnung kommen deshalb weiter aus dem Hautbild der Studie.
 */
import sharp from 'sharp';
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, srgb = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055), hell = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const PIXEL = 1.21, KAMERA = 1300;
/** Ansichten im Zielbild G-150: Bildort zu einem Punkt (mm) und Vertrauen aus Blickwinkel und Lage. Haarsträhnen bleiben draussen. */
const ANSICHTEN = {
  vorn: { ort: ([x, y, z]) => { const f = KAMERA / (KAMERA - z) * PIXEL; return [176.5 + x * f, 743.5 - y * f]; }, gewicht: ([x, y], n) => stufe(.3, .72, n[2]) * stufe(0, 7, 60 - 1.1 * Math.max(0, Math.abs(x) - 26) - y) * stufe(-114, -104, y) * (1 - stufe(-6, 6, y) * stufe(53, 59, Math.abs(x))) },
  seite: { ort: ([, y, z]) => [588.6 + z * .86 * PIXEL, 733.2 - y * .86 * PIXEL], gewicht: ([, y, z], n) => .9 * stufe(.45, .82, Math.abs(n[0])) * stufe(0, 12, z + 44 - 1.1 * Math.max(0, y - 2) - .55 * Math.max(0, -58 - y)) * stufe(-104, -92, y) * stufe(34, 22, y) * (1 - stufe(-42, -34, z) * stufe(15, 10, Math.abs(y - 1))) }, // Auge und Wimpern des Profils lägen sonst als Fleck am Augenwinkel
};
/** Mittellinie der Brauen im Zielbild: Abstand zur Gesichtsmitte und Höhe über den Pupillen, mm. */
export const BRAUE = [[8, 9.7], [20, 11.1], [32, 12.3], [41, 14.2], [50, 13.1], [58, 9.8]];
export const brauenhoehe = x => { const s = klemme(Math.abs(x), BRAUE[0][0], BRAUE.at(-1)[0]), i = Math.max(1, BRAUE.findIndex(b => b[0] >= s)), [a, b] = [BRAUE[i - 1], BRAUE[i]]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); };
/** Anteil brauchbarer Haut: Das offene Auge läge sonst als dunkler Fleck auf dem geschlossenen Lid, die gemalte Braue doppelt hinter den Karten. */
const hautrein = ([x, y]) => {
  const s = Math.abs(x), auge = Math.hypot((s - 32.5) / 19, (y - .8) / (y > .8 ? 7.4 : 5.6)), braue = Math.max(0, 6 - s, s - 63) / 4 + Math.abs(y - .8 - brauenhoehe(x)) / 6.9;
  return stufe(.86, 1.12, auge) * stufe(.8, 1.25, braue);
};
/** Weicher Haarschatten auf der Haut unter den Brauenkarten, 0–1. */
const brauenton = ([x, y]) => { const s = Math.abs(x); return stufe(3.4, .8, Math.abs(y - brauenhoehe(x)) * (1 + .5 * stufe(36, 58, s))) * stufe(8, 14, s) * stufe(60, 48, s); };
const kugel = ([x, y, z]) => [1, x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
/** Kleinste Quadrate über die Normalgleichungen, leicht gedämpft. */
function loese(A, b) { const n = b.length, M = A.map((z, i) => [...z, b[i]]); for (let i = 0; i < n; i++) { M[i][i] *= 1.002; } for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < n; j++) { if (j === i) continue; const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } } return M.map((z, i) => z[n] / z[i]); }
/** Weichzeichnen mit Maske: Leere Punkte zählen nicht mit. `ch` Kanäle, `r` Halbmesser, drei Kastenläufe. */
export function weich(feld, maske, B, H, ch, r) {
  let a = new Float32Array(feld.length), m = Float32Array.from(maske); for (let i = 0; i < B * H; i++) for (let k = 0; k < ch; k++) a[ch * i + k] = feld[ch * i + k] * m[i];
  const lauf = (q, c, n, schritt, zeilen, zs) => { const z = new Float32Array(q.length); for (let y = 0; y < zeilen; y++) for (let k = 0; k < c; k++) { let s = 0; const o = i => (y * zs + i * schritt) * c + k; for (let i = -r; i < n; i++) { if (i + r < n) s += q[o(i + r)]; if (i - r - 1 >= 0) s -= q[o(i - r - 1)]; if (i >= 0) z[o(i)] = s / (2 * r + 1); } } return z; };
  for (let l = 0; l < 3; l++) { a = lauf(lauf(a, ch, B, 1, H, B), ch, H, B, B, 1); m = lauf(lauf(m, 1, B, 1, H, B), 1, H, B, B, 1); }
  for (let i = 0; i < B * H; i++) for (let k = 0; k < ch; k++) a[ch * i + k] = m[i] > 1e-5 ? a[ch * i + k] / m[i] : 0; return { feld: a, maske: m };
}
/** Ausgleich zum Tonwert des Spiels, gemessen an zwölf Gesichtspunkten gegen das Zielbild (D773): Ohne ihn wirkte die Haut blass, Grün und Blau lagen meist 15–40 % zu hoch. */
const STICH = [.97, .81, .74];
/** Wimpernlinie am Oberlid und Lidfalte darüber, je 0–1, aus der wirklichen Lidkante (mm im Zielbildmass, eine Liste je Seite). Beides liess `hautrein` mit dem offenen Auge weg (D775). */
export function lidstrich(kanten) {
  const oben = kanten.map(k => { const q = k.map(([x, y]) => [Math.abs(x), y]).sort((a, b) => a[0] - b[0]), a = q[0], e = q.at(-1); return [a, ...q.filter(([x, y]) => y > a[1] + (e[1] - a[1]) * (x - a[0]) / (e[0] - a[0]) + .4), e]; });
  return ([x, y]) => {
    const q = oben[x < 0 ? 0 : 1], s = Math.abs(x); if (s < q[0][0] - 2 || s > q.at(-1)[0] + 3 || Math.abs(y) > 14) return [0, 0];
    let i = 1; while (i < q.length - 1 && q[i][0] < s) i++; const [a, b] = [q[i - 1], q[i]], kante = a[1] + (b[1] - a[1]) * klemme((s - a[0]) / Math.max(.01, b[0] - a[0]), 0, 1.4), t = klemme((s - q[0][0]) / (q.at(-1)[0] - q[0][0])), d = y - kante;
    const rand = stufe(-.06, .06, t) * stufe(1.05, .96, t), weit = .8 + 1.1 * Math.sin(Math.PI * klemme(t, .02, .95)) ** .7;
    return [stufe(1.15 + .5 * t, .35, d) * stufe(-1.6, -.5, d) * rand * (.6 + .4 * stufe(.1, .4, t)), stufe(.9, .15, Math.abs(d - weit)) * rand];
  };
}
/** Gesichtsinsel in Anteilen der UV. Nur dieser Ausschnitt wird gerechnet, das Zielbild in halber Auflösung: Feiner ist es nicht. */
const FELD = [.63, .16, 1, .86], HALB = 2;
/** `netz` in Metern (vorn −z), `studie` RGB-Rohbild B × H über die ganze UV. Liefert das neue Rohbild. */
export async function zielhaut(netz, studie, B, H, kanten = null, datei = 'docs/bilder/zielbild/g150-brachgaengerin-studie-01.png') {
  const { data, info } = await sharp(datei).removeAlpha().raw().toBuffer({ resolveWithObject: true }), LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
  const pix = (x, y) => { x = klemme(x - .5, 0, info.width - 1.01); y = klemme(y - .5, 0, info.height - 1.01); const X = x | 0, Y = y | 0, a = x - X, b = y - Y, o = (i, j, k) => LIN[data[3 * ((Y + j) * info.width + X + i) + k]]; return [0, 1, 2].map(k => (o(0, 0, k) * (1 - a) + o(1, 0, k) * a) * (1 - b) + (o(0, 1, k) * (1 - a) + o(1, 1, k) * a) * b); };
  const x0 = Math.floor(FELD[0] * B / HALB), y0 = Math.floor(FELD[1] * H / HALB), b = Math.floor(FELD[2] * B / HALB) - x0, h = Math.floor(FELD[3] * H / HALB) - y0, z = b * h;
  const da = new Uint8Array(z), bt = new Float32Array(z), lt = new Float32Array(z), ft = new Float32Array(z), strich = kanten && lidstrich(kanten), P = i => [-1000 * netz.pos[3 * i], 1000 * (netz.pos[3 * i + 1] - 1.6524), -1000 * (netz.pos[3 * i + 2] + .076)], N = i => [-netz.nor[3 * i], netz.nor[3 * i + 1], -netz.nor[3 * i + 2]];
  const schichten = Object.entries(ANSICHTEN).map(([name, a]) => ({ name, ...a, farbe: new Float32Array(z * 3), w: new Float32Array(z), nor: new Float32Array(z * 3) }));
  for (let t = 0; t < netz.idx.length; t += 3) {
    const e = [0, 1, 2].map(k => netz.idx[t + k]), s = e.map(i => [netz.uv[2 * i] * B / HALB - x0, netz.uv[2 * i + 1] * H / HALB - y0]), A = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (!A || s.some(p => p[0] < 0 || p[1] < 0 || p[0] >= b || p[1] >= h)) continue;
    const Q = e.map(P), M = e.map(N), xs = s.map(p => p[0]), ys = s.map(p => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(b - 1, Math.max(...xs)); x++) {
      const v = ((x + .5 - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (y + .5 - s[0][1])) / A, c = ((s[1][0] - s[0][0]) * (y + .5 - s[0][1]) - (x + .5 - s[0][0]) * (s[1][1] - s[0][1])) / A, a = 1 - v - c, o = y * b + x; if (a < -.05 || v < -.05 || c < -.05 || da[o]) continue; da[o] = 1;
      const p = [0, 1, 2].map(k => a * Q[0][k] + v * Q[1][k] + c * Q[2][k]), n = [0, 1, 2].map(k => a * M[0][k] + v * M[1][k] + c * M[2][k]), l = Math.hypot(...n); for (let k = 0; k < 3; k++) n[k] /= l;
      bt[o] = brauenton(p); if (strich) [lt[o], ft[o]] = strich(p);
      for (const q of schichten) { const w = q.gewicht(p, n) * hautrein(p); if (w < .004) continue; const f = pix(...q.ort(p)); q.w[o] = w; for (let k = 0; k < 3; k++) { q.farbe[3 * o + k] = f[k]; q.nor[3 * o + k] = n[k]; } }
    }
  }
  // Licht je Ansicht: Helligkeit gegen Kugelfunktionen der Normalen, nur helle Haut (ohne Brauen, Lippen, Nasenlöcher).
  for (const v of schichten) {
    const A = Array.from({ length: 9 }, () => new Array(9).fill(0)), r = new Array(9).fill(0); let mittel = 0, W = 0;
    for (let o = 0; o < z; o++) { const w = v.w[o]; if (w < .2) continue; const c = v.farbe.subarray(3 * o, 3 * o + 3), l = hell(c); if (l < .06 || c[0] < 1.2 * c[1]) continue; const k = kugel(v.nor.subarray(3 * o, 3 * o + 3)); for (let i = 0; i < 9; i++) { r[i] += w * k[i] * l; for (let j = 0; j < 9; j++) A[i][j] += w * k[i] * k[j]; } mittel += w * l; W += w; }
    const s = loese(A, r); mittel /= W; v.licht = [9, 0];
    for (let o = 0; o < z; o++) { if (!v.w[o]) continue; const l = klemme(kugel(v.nor.subarray(3 * o, 3 * o + 3)).reduce((a, x, i) => a + x * s[i], 0) / mittel, .5, 1.6), f = l ** -.85; v.licht = [Math.min(v.licht[0], l), Math.max(v.licht[1], l)]; for (let q = 0; q < 3; q++) v.farbe[3 * o + q] *= f; }
  }
  // Farbabgleich der Seite an die Vorderansicht, wo beide sehen.
  const [vorn, seite] = schichten, sv = [0, 0, 0], ss = [0, 0, 0]; for (let o = 0; o < z; o++) { const w = Math.min(vorn.w[o], seite.w[o]); if (w > .05) for (let k = 0; k < 3; k++) { sv[k] += w * vorn.farbe[3 * o + k]; ss[k] += w * seite.farbe[3 * o + k]; } }
  const gleich = sv.map((v, k) => v / ss[k]), ziel = new Float32Array(z * 3), W = new Float32Array(z); console.log('Zielhaut: Licht vorn', vorn.licht.map(v => v.toFixed(2)).join('..'), 'Seite', seite.licht.map(v => v.toFixed(2)).join('..'), 'Abgleich', gleich.map(v => v.toFixed(2)).join('/'));
  for (let o = 0; o < z; o++) { const p = vorn.w[o] ** 2, q = seite.w[o] ** 2, s = p + q; if (!s) continue; W[o] = Math.max(vorn.w[o], seite.w[o]); for (let k = 0; k < 3; k++) ziel[3 * o + k] = (p * vorn.farbe[3 * o + k] + q * seite.farbe[3 * o + k] * gleich[k]) / s; }
  // Wo das Zielbild nichts zeigt, bekommt das Studienbild dessen Grundfarbe.
  const HB = b * HALB, HH = h * HALB, voll = new Float32Array(HB * HH * 3), alt = new Float32Array(z * 3); for (let y = 0; y < HH; y++) for (let x = 0; x < HB; x++) for (let k = 0; k < 3; k++) { const v = LIN[studie[3 * ((y + y0 * HALB) * B + x + x0 * HALB) + k]]; voll[3 * (y * HB + x) + k] = v; alt[3 * ((y / HALB | 0) * b + (x / HALB | 0)) + k] += v / HALB ** 2; }
  const mm = B / HALB / 2048 * 4.6, grob = Math.round(7 * mm), mask = Float32Array.from(da), a = weich(alt, mask, b, h, 3, grob).feld, zg = weich(ziel, W, b, h, 3, grob), fern = weich(ziel, W, b, h, 3, 6 * grob).feld, fein = weich(voll, new Float32Array(HB * HH).fill(1), HB, HH, 3, Math.round(1.1 * mm * HALB)).feld;
  const g0 = [0, 0, 0], z0 = [0, 0, 0]; let n0 = 0; for (let o = 0; o < z; o++) if (W[o] > .5) { n0++; for (let k = 0; k < 3; k++) { g0[k] += alt[3 * o + k]; z0[k] += ziel[3 * o + k]; } }
  // Je halbem Bildpunkt: Zielfarbe und Grundton, danach auf voller Auflösung mit den Poren verrechnet. Mittlere Zeichnung der Studie bleibt weg, sie trägt gemalte Strähnen.
  const zf = new Float32Array(z * 3), sf = new Float32Array(z * 3), wf = new Float32Array(z);
  for (let o = 0; o < z; o++) { const nah = klemme(zg.maske[o] * 6); wf[o] = stufe(.05, .6, W[o]); for (let k = 0; k < 3; k++) { const i = 3 * o + k, grund = nah * zg.feld[i] + (1 - nah) * (fern[i] || z0[k] / n0); zf[i] = W[o] ? ziel[i] : grund; sf[i] = .5 * grund + .5 * a[i] * z0[k] / g0[k]; } }
  const aus = Buffer.from(studie);
  for (let y = 0; y < HH; y++) for (let x = 0; x < HB; x++) {
    const X = klemme((x + .5) / HALB - .5, 0, b - 1.01), Y = klemme((y + .5) / HALB - .5, 0, h - 1.01), i = X | 0, j = Y | 0, p = X - i, q = Y - j, o = j * b + i, m = [(1 - p) * (1 - q), p * (1 - q), (1 - p) * q, p * q], e = [o, o + 1, o + b, o + b + 1], n = 3 * (y * HB + x), nach = 3 * ((y + y0 * HALB) * B + x + x0 * HALB); let w = 0, br = 0, li = 0, fa = 0; for (let c = 0; c < 4; c++) { w += m[c] * wf[e[c]]; br += m[c] * bt[e[c]]; li += m[c] * lt[e[c]]; fa += m[c] * ft[e[c]]; }
    for (let k = 0; k < 3; k++) { let zi = 0, st = 0; for (let c = 0; c < 4; c++) { zi += m[c] * zf[3 * e[c] + k]; st += m[c] * sf[3 * e[c] + k]; } const pore = klemme(voll[n + k] / Math.max(.004, fein[n + k]), .75, 1.3); aus[nach + k] = Math.round(klemme(srgb((w * zi + (1 - w) * st) * pore * STICH[k] * (1 - [.5, .54, .56][k] * br) * (1 - [.86, .9, .92][k] * li) * (1 - [.62, .7, .73][k] * fa)), 0, 255)); }
  }
  return aus;
}

/** Iris, Limbus, Lederhaut und Glanz als Bild von `n` Punkten, `mm` Punkte je Millimeter, Mitte = Pupille. sRGB, rechtes und linkes Auge teilen es. */
export function augenbild(n, mm, ton = { innen: [84, 60, 39], aussen: [76, 56, 40], leder: [138, 122, 113] }) {
  const aus = Buffer.alloc(n * n * 3), wurf = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }, glatt = t => t * t * (3 - 2 * t);
  const ring = (w, zahl, s) => { const t = (w / (2 * Math.PI) + 1) * zahl, i = Math.floor(t); return wurf(i % zahl, s) * (1 - glatt(t - i)) + wurf((i + 1) % zahl, s) * glatt(t - i); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + .5 - n / 2) / mm, dy = (n / 2 - y - .5) / mm, l = Math.hypot(dx, dy), w = Math.atan2(dy, dx), r = l / 5.8, faser = .5 * ring(w + .05 * Math.sin(l * 3), 90, 1) + .3 * ring(w, 210, 2) + .2 * ring(w - .04 * l, 37, 3), krause = stufe(.66, .36, r + .08 * (ring(w, 31, 5) - .5));
    // Iris: Fasern strahlen aus, am Pupillenrand die hellere Krause, aussen der dunkle Limbus. Oben liegt der Schatten des Lids.
    const iris = ton.innen.map((c, k) => { const g = c * krause + ton.aussen[k] * (1 - krause); return g * (.74 + .52 * faser) * (1 - .42 * stufe(.74, 1.04, r)) * (.34 + .66 * stufe(4.2, .4, dy)) * (1 + .2 * stufe(1, -5, dy)); });
    const ader = Math.max(0, 1 - Math.abs(ring(w + .13 * Math.sin(l * 1.7) + .05 * Math.sin(l * 4.1), 44, 7) - .5) * 26) * stufe(7.5, 12, l), rosa = stufe(8, 13.5, l), leder = ton.leder.map((c, k) => c * (1 - [.05, .15, .17][k] * rosa) * (1 - [.06, .24, .24][k] * ader) * (.84 + .16 * stufe(5.6, 7.2, l)) * (.5 + .5 * stufe(4.2, .2, dy)));
    const p = stufe(2.25, 1.95, l), i = stufe(6.15, 5.25, l), o = 3 * (y * n + x); for (let k = 0; k < 3; k++) aus[o + k] = Math.round(klemme((leder[k] * (1 - i) + iris[k] * i) * (1 - p) + [9, 8, 8][k] * p, 0, 255));
  }
  return aus;
}
