/**
 * D920: Kleidung und Hände der Magd für `heldfein.mjs`. Jacke und Schürze kommen fertig simuliert aus `assets/kleid`, der Rest aus `magdteile.mjs`.
 * Ein Netz, sechs gekachelte Stoffe als Bildlagen; die Farbe trägt die Eckfarbe, das Bild nur Struktur um den Mittelwert `GRUND`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { ladeSkelett, mische, normalen, raster, TAILLE, traeger, verdichte } from './kleidbau.mjs';
import { MPFB } from './menschkopf.mjs';
import { filz, knitter, tweed } from './stoffarten.mjs';
import { baender, band, gewichteVon, hemdbrust, hemdkragen, netz, richteAus, stiefel, verbinde } from './magdteile.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
/** Mittlerer Bildwert der Stoffkacheln in sRGB; Eckfarbe = Zielfarbe ÷ Bildmittel. */
export const GRUND = 200, zu = hex => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16)) / linear(GRUND));
/** Weiches Rauschen im Raum, 0 … 1, `m` = Fleckgrösse in Metern. */
export function krume(p, m, saat) {
  const g = p.map(v => Math.floor(v / m)), f = p.map((v, k) => { const t = v / m - g[k]; return t * t * (3 - 2 * t); }); let s = 0;
  for (let e = 0; e < 8; e++) { const o = [e & 1, e >> 1 & 1, e >> 2], h = Math.sin((g[0] + o[0]) * 127.1 + (g[1] + o[1]) * 311.7 + (g[2] + o[2]) * 74.7 + saat) * 43758.5453; s += (h - Math.floor(h)) * o.reduce((a, v, k) => a * (v ? f[k] : 1 - f[k]), 1); }
  return s;
}
export const mischeFarbe = (a, b, t) => a.map((v, k) => v * (1 - t) + b[k] * t), LEHM = zu('#6b563f');

// ---- Stoffe. Kachel in Metern: Maschen 5 mm, Fäden 1,3 mm, wie echt.
export const LAGEN = [['Strick', .12], ['Rippe', .12], ['Leinen', .16], ['Hemd', .1], ['Gummi', .3], ['Hose', .14]];
export function stoffbild(art, b, { wolken, gewebe, flachs = false }) {
  const h = new Float32Array(b * b), ton = new Float32Array(b * b).fill(1), farbe = Buffer.alloc(b * b * 3), normale = Buffer.alloc(b * b * 3), rau = Buffer.alloc(b * b * 3);
  if (art === 'Filz' || art === 'Knitter' || art === 'Tweed') { // D1406
    const e = art === 'Filz' ? filz(b, wolken) : art === 'Tweed' ? tweed(b, wolken) : knitter(b, flachs); let m = 0; for (const t of e.ton) m += t / e.ton.length;
    for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
      const i = y * b + x, o = 3 * i, g = (a, c) => e.h[((y + c + b) % b) * b + (x + a + b) % b], n = eins([(g(-1, 0) - g(1, 0)) * e.steil, (g(0, 1) - g(0, -1)) * e.steil, 1]);
      for (let q = 0; q < 3; q++) { farbe[o + q] = klemme(Math.round(e.grund * e.ton[i] / m), 0, 255); normale[o + q] = Math.round((n[q] + 1) * 127.5); } rau.set([Math.round(255 * (1 - e.flaum)) /* Flaum, siehe `lagenstoff.ts` */, Math.round(255 * e.rau), 0], o);
    }
    return { farbe, normale, rau };
  }
  const strick = art === 'Strick' || art === 'Rippe', tuch = art === 'Leinen' ? gewebe(b, 124) : art === 'Hemd' ? gewebe(b, 100) : null, SP = 24, RE = 32;
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const i = y * b + x, u = x / b, v = y / b, w = wolken(u, v, 7), fein = wolken(u, v, 13, 14);
    if (strick) { // Rechte Maschen: zwei Schenkel je Masche, unten zusammengeführt, dazu lose Fasern.
      const U = u * SP + .16 * wolken(u, v, 41, 6), V = v * RE + .22 * wolken(u, v, 43, 6), c = U - Math.floor(U), links = c < .5, q = links ? c * 2 : 2 - c * 2, d = (V - .95 * q) - Math.floor(V - .95 * q);
      const quer = Math.sqrt(Math.max(0, 1 - ((q - .5) * 2 / 1.02) ** 2)), laengs = Math.sqrt(Math.max(0, 1 - ((d - .5) * 2 / 1.12) ** 2)), faser = .1 * Math.sin(40 * (d + 1.4 * q)) * quer;
      const spalte = Math.floor(U) % 4, tief = art === 'Rippe' && (spalte + 4) % 4 > 1 ? .45 : 1; h[i] = (.72 * quer * laengs + faser * .5 + .1 * fein) * tief; ton[i] = (.62 + .5 * h[i] / tief) * (1 + .1 * w + .16 * fein) * (tief < 1 ? .86 : 1);
    } else if (tuch) { h[i] = tuch.hoehe[i]; ton[i] = (.7 + .6 * tuch.hoehe[i]) * (.9 + .2 * tuch.wolke[i]); }
    else if (art === 'Leder') { // Narben, dazu lange Gehfalten und Schürfstellen
      const riss = Math.min(1, Math.abs(wolken(u, v, 23, 9)) * 7), narbe = Math.min(1, Math.abs(wolken(u, v, 37, 34)) * 3.4), k = Math.max(0, wolken(u, v, 31, 6)); h[i] = .5 + .2 * riss + .3 * narbe; ton[i] = .74 + .1 * w + .3 * k + .12 * riss + .12 * narbe; }
    else if (art === 'Metall') { h[i] = .6 + .2 * fein; ton[i] = .85 + .2 * w + .15 * fein; }
    else if (art === 'Gummi') { const riss = Math.min(1, Math.abs(wolken(u, v, 23, 5)) * 9), k = Math.max(0, wolken(u, v, 31, 9)); h[i] = .7 + .12 * riss + .05 * fein; ton[i] = .9 + .14 * w + .1 * k + .06 * riss; }
    else { h[i] = .5 + .3 * Math.sin(2 * Math.PI * 64 * (u + v)) + .14 * wolken(u, v, 5, 10); ton[i] = .92 + .16 * (h[i] - .5) + .12 * w; }
  }
  let m = 0; for (const t of ton) m += t / ton.length; const k = strick ? .8 : tuch ? .55 : art === 'Gummi' || art === 'Metall' ? .5 : art === 'Leder' ? .7 : .34;
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const i = y * b + x, o = 3 * i, g = (a, c) => h[((y + c + b) % b) * b + (x + a + b) % b], n = eins([(g(-1, 0) - g(1, 0)) * k, (g(0, 1) - g(0, -1)) * k, 1]);
    for (let q = 0; q < 3; q++) { farbe[o + q] = klemme(Math.round(GRUND * ton[i] / m), 0, 255); normale[o + q] = Math.round((n[q] + 1) * 127.5); }
    rau.set([255, Math.round(255 * klemme(art === 'Gummi' ? .5 + .16 * wolken(x / b, y / b, 3) + .1 * (1 - h[i]) : strick ? .95 : art === 'Leder' ? .62 + .2 * wolken(x / b, y / b, 3) + .16 * (1 - h[i]) : art === 'Metall' ? .42 + .2 * h[i] : .9 - .06 * (h[i] - .5))), art === 'Metall' ? 230 : 0], o);
  }
  return { farbe, normale, rau };
}

// ---- Farben je Stelle (linear, relativ zu `GRUND`)
const WOLLE = zu('#6e5f4c'), LEINEN = zu('#97907f'), HEMD = zu('#2d2b28'), GUMMI = zu('#33352c'), HOSE = zu('#4a4238'), FLICKEN = [zu('#6a6d68'), zu('#7d6a4e')];
const fWolle = p => { const f = .84 + .34 * krume(p, .05, 5), alt = stufe(.55, .8, krume(p, .11, 9)); return mischeFarbe(WOLLE.map(v => v * f), [WOLLE[0] * 1.22, WOLLE[1] * 1.2, WOLLE[2] * 1.12], .5 * alt); };
/** Schürze: ausgewaschen, unten nass und lehmig, wo sie die Hände abwischt grau. */
const fLeinen = p => {
  const f = .88 + .22 * krume(p, .07, 3), saum = stufe(.62, .46, p[1] + .07 * krume(p, .05, 21)), wisch = stufe(.16, .06, Math.hypot((Math.abs(p[0]) - .12) * 1.1, p[1] - .93)) * stufe(.3, .62, krume(p, .035, 17)), fleck = stufe(.7, .82, krume(p, .055, 29));
  let c = LEINEN.map(v => v * f); c = mischeFarbe(c, LEHM.map(v => v * .8), .62 * saum * (.5 + .5 * krume(p, .02, 8))); c = mischeFarbe(c, zu('#5b5449'), .55 * wisch); return mischeFarbe(c, zu('#75684f'), .35 * fleck);
};
const fHemd = p => HEMD.map(v => v * (.85 + .3 * krume(p, .04, 6)));
const fGummi = p => { const lehm = stufe(.55, .8, .55 * krume(p, .04, 3) + .45 * krume(p, .014, 9) + .55 * stufe(.13, .0, p[1]) + .1 * stufe(.3, .1, p[1])); return mischeFarbe(GUMMI.map(v => v * (.85 + .3 * krume(p, .06, 5))), LEHM, .8 * lehm); };
const fHose = p => { const nass = stufe(.6, .42, p[1]); return mischeFarbe(HOSE.map(v => v * (.82 + .34 * krume(p, .06, 5))), LEHM.map(v => v * .7), .55 * nass * krume(p, .03, 12)); };

/** Offene Kanten einer Fläche als geordnete Ringe von Eckennummern. */
export function raender(F) {
  const folge = new Map(), da = new Set(); for (const q of F) q.forEach((a, j) => da.add(a + ',' + q[(j + 1) % q.length])); for (const s of da) { const [a, b] = s.split(',').map(Number); if (!da.has(b + ',' + a)) folge.set(a, b); }
  const aus = []; while (folge.size) { const [a] = folge.keys(), r = [a]; let b = folge.get(a); folge.delete(a); while (b !== a && b !== undefined) { r.push(b); const c = folge.get(b); folge.delete(b); b = c; } aus.push(r); } return aus;
}
/** Glättet die offenen Kanten, die beim Zuschnitt aus dem Körpernetz Treppen bilden. */
export function glatterRand(k, runden) { const P = [...k.P]; for (const r of raender(k.F)) for (let n = 0; n < runden; n++) { const q = r.map((e, i) => P[e].map((v, c) => .4 * v + .3 * (P[r.at(i - 1)][c] + P[r[(i + 1) % r.length]][c]))); r.forEach((e, i) => { P[e] = q[i]; }); } return { ...k, P }; }
/** Umgeschlagene Kante: Der Stoff biegt `dick` nach innen und läuft `tief` weit zurück. Sonst sieht jede Kante nach Papier aus. */
export function saum(k, dick, tief) {
  const nah = raster(k.P), N = normalen(k.F, k.P), // Der Umschlag bleibt innen: Wo der Stoff hinter der Kante einsinkt, stiesse er sonst als dunkler Schlitz hindurch.
    innenlage = p => { for (let r = 0; r < 4; r++) { const g = nah(p, 5); let s = 0, t = 0, n = [0, 0, 0]; for (const [d, i] of g) { const w = 1 / (d + .002); s += w; t += w * dot(sub(p, k.P[i]), N[i]); n = plus(n, N[i], w); } if (t / s < -.7 * dick) break; p = plus(p, eins(n), -(t / s + .7 * dick)); } return p; }, nach = k.P.map(() => new Set()); for (const q of k.F) for (const a of q) for (const b of q) if (a !== b) nach[a].add(b);
  const P = [...k.P], F = [...k.F], G = [...k.G], karte = [...k.karte], ort = new Map(); k.F.forEach((q, f) => q.forEach((e, j) => { if (!ort.has(e)) ort.set(e, k.karte[f][j]); }));
  for (const r of raender(k.F)) { const am = new Set(r), ab = P.length, zeilen = [[dick * .55, -dick * .4], [dick, 0], [dick, tief]];
    const innen = r.map(e => { const g = [...nach[e]].filter(i => !am.has(i)), m = g.length ? [0, 1, 2].map(q => g.reduce((s, i) => s + k.P[i][q], 0) / g.length) : k.P[e], d = sub(m, k.P[e]); return eins(sub(d, N[e].map(v => v * dot(d, N[e])))); });
    for (const [t, l] of zeilen) r.forEach((e, i) => { const p = plus(plus(k.P[e], N[e], -t), innen[i], l); P.push(l > 0 ? innenlage(p) : p); G.push(k.G[e]); });
    const n = r.length, zeile = (z, i) => z < 0 ? r[i % n] : ab + z * n + i % n; for (let z = -1; z < 2; z++) for (let i = 0; i < n; i++) { F.push([zeile(z, i + 1), zeile(z, i), zeile(z + 1, i), zeile(z + 1, i + 1)]); const u = [ort.get(r[(i + 1) % n]), ort.get(r[i])], v = (z + 1) * .006; karte.push([[u[0][0], u[0][1] + v], [u[1][0], u[1][1] + v], [u[1][0], u[1][1] + v + .006], Math.abs(u[0][0] - u[1][0]) > .1 ? [u[1][0], u[1][1] + v + .006] : [u[0][0], u[0][1] + v + .006]]); } }
  return { P, F, G, karte };
}
/**
 * Legt den Latz an: Festes Leinen überspannt die Brust wie ein gezogenes Tuch, also entlang der konvexen Hülle der Jacke, 5 mm davor. In der Simulation
 * hielten ihn die Ecken wie einen Kasten auf Abstand. Kleine Falten der Simulation bleiben. Bildkarte: [Meter von der Mitte, Höhe].
 */
function legeLatz(k, jacke) {
  const y0 = TAILLE - .02, Z = 28, R = 41, MU = .2, tafel = Array.from({ length: Z }, (_, i) => { const y = y0 + i * .01, L = jacke.filter(p => Math.abs(p[1] - y) < .013 && Math.abs(p[0]) < .21 && p[2] < .06).map(p => [p[0], p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [];
    for (const p of L) { while (H.length > 1) { const [a, b] = H.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) H.pop(); else break; } H.push(p); } // untere Hülle = vorn (−z)
    const j = Math.max(1, H.findIndex(p => p[0] >= 0)), mitte = [0, H[j - 1][1] + (H[j][1] - H[j - 1][1]) * (0 - H[j - 1][0]) / (H[j][0] - H[j - 1][0] || 1)];
    const lauf = v => { const K = [mitte, ...(v > 0 ? H.slice(j) : H.slice(0, j).reverse())]; return u => { for (let q = 0; q + 1 < K.length; q++) { const l = Math.hypot(K[q + 1][0] - K[q][0], K[q + 1][1] - K[q][1]); if (u <= l || q + 2 === K.length) { const t = l ? Math.min(1, u / l) : 0; return [K[q][0] + (K[q + 1][0] - K[q][0]) * t, K[q][1] + (K[q + 1][1] - K[q][1]) * t]; } u -= l; } return K[0]; }; }, a = lauf(-1), b = lauf(1);
    return Array.from({ length: R }, (_, q) => { const u = (q / (R - 1) * 2 - 1) * MU; return u < 0 ? a(-u) : b(u); }); });
  for (let r = 0; r < 4; r++) { const alt = tafel.map(z => z.map(p => [...p])); for (let i = 0; i < Z; i++) for (let q = 0; q < R; q++) for (const c of [0, 1]) tafel[i][q][c] = .4 * alt[i][q][c] + .15 * (alt[Math.max(0, i - 1)][q][c] + alt[Math.min(Z - 1, i + 1)][q][c] + alt[i][Math.max(0, q - 1)][c] + alt[i][Math.min(R - 1, q + 1)][c]); }
  // Auch von oben nach unten: Festes Tuch fällt von der Brust gerade zum Bund, statt der Figur zu folgen.
  for (let q = 0; q < R; q++) { const H = []; for (let i = 0; i < Z; i++) { const p = [i, tafel[i][q][1]]; while (H.length > 1) { const [a, b] = H.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) H.pop(); else break; } H.push(p); } for (let i = 0, h = 0; i < Z; i++) { while (H[h + 1] && H[h + 1][0] < i) h++; const [a, b] = [H[h], H[h + 1] ?? H[h]], z = a[1] + (b[1] - a[1]) * (i - a[0]) / (b[0] - a[0] || 1); tafel[i][q][1] += .85 * (z - tafel[i][q][1]); } }
  const an = (y, u) => { const a = klemme((y - y0) / .01, 0, Z - 1.001), b = klemme((u / MU + 1) / 2 * (R - 1), 0, R - 1.001), i = a | 0, q = b | 0, f = a - i, g = b - q; return [0, 1].map(c => (tafel[i][q][c] * (1 - g) + tafel[i][q + 1][c] * g) * (1 - f) + (tafel[i + 1][q][c] * (1 - g) + tafel[i + 1][q + 1][c] * g) * f); };
  const nach = k.P.map(() => new Set()), uv = []; k.F.forEach((q, f) => q.forEach((e, j) => { uv[e] = k.karte[f][j]; for (const b of q) if (b !== e) nach[e].add(b); })); let S = k.P; for (let r = 0; r < 14; r++) S = S.map((p, i) => { const n = [...nach[i]]; return p.map((v, c) => .4 * v + .6 * n.reduce((x, b) => x + S[b][c], 0) / n.length); });
  const N = normalen(k.F, k.P), P = k.P.map((p, i) => { const [u, v] = uv[i], t = stufe(TAILLE + .005, TAILLE + .075, v); if (!t) return p; const [x, z] = an(p[1], u), [x1, z1] = an(p[1], u + .008), [x2, z2] = an(p[1], u - .008), n = eins([z1 - z2, 0, -(x1 - x2)]), falte = klemme(dot(sub(p, S[i]), N[i]), -.004, .007), ab = .0055 + Math.max(-.002, falte); return mischeFarbe(p, [x + n[0] * ab, p[1], z + n[2] * ab], t); });
  return { ...k, P };
}
/** Bügelt Knicke aus, in denen sich das Tuch selbst durchstösst: Kein Punkt liegt weiter als `weit` von der geglätteten Fläche. Falten darunter bleiben unberührt. */
export function buegle(k, weit) {
  const nach = k.P.map(() => new Set()); for (const q of k.F) q.forEach((e, j) => { nach[e].add(q[(j + 1) % q.length]); nach[e].add(q.at(j - 1)); });
  const rand = new Set(raender(k.F).flat()); let S = k.P; for (let r = 0; r < 14; r++) S = S.map((p, i) => { const n = [...nach[i]].filter(b => !rand.has(i) || rand.has(b)); return p.map((v, c) => .4 * v + .6 * n.reduce((x, b) => x + S[b][c], 0) / n.length); });
  return { ...k, P: k.P.map((p, i) => { const d = sub(p, S[i]), l = Math.hypot(...d); return l <= weit ? p : S[i].map((v, c) => v + d[c] * (weit + (l - weit) * .15) / l); }) };
}
/** Liest ein simuliertes Teil und dreht die Flächen so, dass die Normalen vom Körper weg zeigen. */
export const lade = (ordner, name) => { const d = JSON.parse(gunzipSync(readFileSync(join(ordner, name + '.json.gz')))), N = normalen(d.F, d.P); let s = 0; d.P.forEach((p, i) => { if (Math.abs(p[0]) < .2) s += Math.sign(dot(N[i], [p[0], 0, p[2] - .02])); }); if (s < 0) { d.F = d.F.map(q => [...q].reverse()); d.karte = d.karte.map(q => [...q].reverse()); } return d; };
/** Gerippter Halsbund: folgt der Ausschnittkante, 24 mm breit, 3 mm aufgetragen und nach innen umgelegt. */
function halsbund(k) {
  const N = normalen(k.F, k.P), r = raender(k.F).map(r => ({ r, y: r.reduce((s, i) => s + k.P[i][1], 0) / r.length, x: Math.max(...r.map(i => Math.abs(k.P[i][0]))) })).filter(e => e.y > 1.36 && e.x < .3)[0].r;
  let L = r.map(i => k.P[i]), M = r.map(i => N[i]); for (let n = 0; n < 6; n++) { L = L.map((p, i) => p.map((v, q) => .5 * v + .25 * (L.at(i - 1)[q] + L[(i + 1) % L.length][q]))); M = M.map((p, i) => eins(p.map((v, q) => .5 * v + .25 * (M.at(i - 1)[q] + M[(i + 1) % M.length][q])))); }
  const mitte = [0, 1, 2].map(q => L.reduce((s, p) => s + p[q], 0) / L.length), P = [], F = [], karte = [], n = L.length, prof = [[-.012, -.004], [.004, -.002], [.007, .0015], [.004, .005], [-.006, .006], [-.016, .0055], [-.022, .004], [-.024, .0005]]; let lauf = 0;
  L.forEach((p, i) => { const t = eins(sub(L[(i + 1) % n], L.at(i - 1))); let d = kreuz(t, M[i]); if (dot(d, sub(mitte, p)) < 0) d = d.map(v => -v); if (i) lauf += laenge(sub(p, L[i - 1])); for (const [a, h] of prof) P.push(plus(plus(p, d, a), M[i], h)); karte.push(lauf); });
  const uv = karte, b = prof.length, K = []; for (let i = 0; i < n; i++) for (let j = 0; j + 1 < b; j++) { const e = (i + 1) % n, x = [uv[i], i + 1 < n ? uv[i + 1] : uv[i] + .01]; F.push([i * b + j, e * b + j, e * b + j + 1, i * b + j + 1]); K.push([[x[0], j * .006], [x[1], j * .006], [x[1], j * .006 + .006], [x[0], j * .006 + .006]]); }
  return { P, F, karte: K, tief: L.reduce((a, p) => p[2] < -.02 && p[1] < a[1] ? p : a, [0, 9, 0]) };
}
/** Knopf aus Horn: gewölbte Scheibe mit Randwulst, 17 mm. */
export function knopf(p, n) {
  const t = eins(kreuz([0, 1, 0], n)), q = kreuz(n, t), P = [], F = [], R = [[.0085, 0], [.0085, .002], [.007, .0032], [.0045, .0022], [0, .0022]], B = 14; for (const [r, h] of R) for (let j = 0; j < B; j++) { const w = j / B * 2 * Math.PI; P.push(p.map((v, k) => v + t[k] * Math.cos(w) * r + q[k] * Math.sin(w) * r + n[k] * h)); }
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < B; j++) F.push([i * B + j, i * B + (j + 1) % B, (i + 1) * B + (j + 1) % B, (i + 1) * B + j]); return richteAus({ P, F, karte: F.map(f => f.map(i => [P[i][0], P[i][1]])) }, plus(p, n, -.01));
}
/** Aufgesetzter Flicken: die Flächen der Schürze in einem Rechteck der Bildkarte, 1,6 mm davor, mit eigener Kante. */
export function flicken(k, N, [x0, y0, x1, y1], dreh) {
  const f = k.F.map((_, i) => i).filter(i => { const m = [0, 1].map(a => k.karte[i].reduce((s, e) => s + e[a], 0) / 4); return m[0] > x0 && m[0] < x1 && m[1] > y0 && m[1] < y1; }), von = [...new Set(f.flatMap(i => k.F[i]))], nr = new Map(von.map((e, i) => [e, i])), c = Math.cos(dreh), s = Math.sin(dreh);
  return saum({ P: von.map(e => plus(k.P[e], N[e], .0022)), F: f.map(i => k.F[i].map(e => nr.get(e))), G: von.map(e => k.G[e]), karte: f.map(i => k.karte[i].map(([u, v]) => [u * c - v * s, u * s + v * c])) }, .0018, .004);
}

/** Alle Teile als Netze (`pos nor uv far gel gew idx lage`), dazu die Hautteile mit Ort im Hautbild. `hose`: Hosennetz der Studie. */
export async function magdkleid(hose, ordner = 'assets/kleid') {
  assertOrdner(ordner); const s = await ladeSkelett(), t = traeger(s.orte), nr = s.nr, teile = new Map(), roh = { jacke: glatterRand(buegle(lade(ordner, 'jacke'), .012), 12) }; { const { P, F, karte } = roh.jacke; F.forEach((q, f) => { if (karte[f][0][0] > .8) return; const m = [0, 1, 2].map(k => q.reduce((s, i) => s + P[i][k], 0) / q.length), n = eins(kreuz(sub(P[q[2]], P[q[0]]), sub(P[q[3] ?? q[0]], P[q[1]]))); if (m[1] > 1.36 && Math.abs(m[0]) > .07 && n[1] > .6) karte[f] = q.map(i => [P[i][0], 1.3 + P[i][2]]); }); } // Oben auf der Schulter zöge die Karte aus Winkel und Höhe den Strick zu Streifen, dort von oben gelegt.
  // Das Tuch fiel in der Standhaltung. Dort werden Kanten, Falten, Normalen und Netzverringerung gerechnet: In der Bindepose liegt die Mitte zwischen den Beinen auf einen Bruchteil zusammengeschoben.
  const stand = s.haltung('Idle', .92), dreh = (m, p, w) => { const e = m.elements; return [0, 1, 2].map(k => e[k] * p[0] + e[4 + k] * p[1] + e[8 + k] * p[2] + e[12 + k] * w); }, hin = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr), p, 1)) }), her = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr).invert(), p, 1)) });
  // Zwischen den Beinen geht das Tuch gleichmässig vom linken zum rechten über, sonst reisst es beim Schritt in der Mitte zu einer steilen Wand auf.
  const weich = k => { const uv = []; k.F.forEach((q, f) => q.forEach((e, j) => { uv[e] = k.karte[f][j]; })); return { ...k, G: k.G.map((g, i) => { const [u, v] = uv[i]; if (v > 1.07) return g; const bein = stufe(.97, .72, v), r = klemme((u + .1) / .2), oben = stufe(.97, 1.07, v), alle = new Map([['pelvis', (1 - bein) * (1 - oben)], ['thigh_l', bein * (1 - r)], ['thigh_r', bein * r]]);
    // D1739: Darüber gelten die Gewichte der Simulation. Ohne Übergang sprang der Beckenanteil bei 0,97 m von 0,95 auf 0,68, das Tuch klappte dort um und zeigte schwarze Schlitze.
    for (const [k, w] of g) alle.set(k, (alle.get(k) ?? 0) + w * oben); return [...alle].filter(e => e[1] > 1e-3).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, w], _, l) => [k, w / l.reduce((x, e) => x + e[1], 0)]); }) }; };
  const tuch = glatterRand(hin(legeLatz(her(weich(buegle(hin(lade(ordner, 'schuerze')), .009))), roh.jacke.P)), 6); roh.schuerze = her(tuch);
 
  const lege = (name, g, G, lage, farbe, art) => { const steh = /^(Jacke|Schuerze|Flicken)/.test(name) && { P: hin({ P: g.P, G }).P, zurueck: (v, i) => eins(dreh(mische(G[i], stand, nr).invert(), v, 0)) }, n = netz(g.P, g.F, g.karte, G, nr, farbe, steh || undefined), z = n.pos.length / 3; n.lage = Array.from({ length: z }, (_, i) => art ? art(n.uv.slice(2 * i, 2 * i + 2), n.pos.slice(3 * i, 3 * i + 3)) : lage); teile.set(name, n); };
  const von = P => gewichteVon(P, t), NJ = normalen(roh.jacke.F, roh.jacke.P), jackenstoff = { P: roh.jacke.P, N: NJ };
  // Vorne offen getragen, geknöpft: Leiste und Bund gerippt, zwei Knöpfe über dem Latz.
  const J = saum(roh.jacke, .0035, .014), istBund = ([u, v]) => u > .8 ? v > .592 : v < .952; lege('Jacke', J, J.G, 0, fWolle, uv => istBund(uv) ? 1 : 0);
  const hals = halsbund(roh.jacke), nah = raster(roh.jacke.P), oben = hals.tief[1] - .012, leiste = Array.from({ length: 22 }, (_, i) => [.002, oben - i * .0095, -.2]).map(p => { let q = p; for (let r = 0; r < 4; r++) { const g = nah([p[0], p[1], q[2]], 5); q = [p[0], p[1], g.reduce((s, e) => s + roh.jacke.P[e[1]][2], 0) / 5]; } const g = nah(q, 5); return { p: plus(q, eins(g.reduce((s, e) => plus(s, NJ[e[1]]), [0, 0, 0])), .0035), n: eins(g.reduce((s, e) => plus(s, NJ[e[1]]), [0, 0, 0])) }; });
  const bund = verbinde([hals, band(leiste, .03)]); lege('Halsbund', bund, von(bund.P), 1, p => fWolle(p).map(v => v * .86));
  const knoepfe = verbinde([3, 11].map(i => knopf(plus(leiste[i].p, leiste[i].n, .0018), leiste[i].n))); lege('Knoepfe', knoepfe, von(knoepfe.P), 4, () => zu('#4b3a28'));
  const S = her(saum(tuch, .0018, .009)), NS = normalen(roh.schuerze.F, roh.schuerze.P), NT = normalen(tuch.F, tuch.P); // D1350: Der umgeschlagene Saum liegt nur 1,8 mm hinter dem Tuch. Nach dem Ausdünnen stach er am unteren Rand als dunkler Riss hindurch, deshalb rückt er in der Tiefe 6 mm nach hinten.
  const vorderseite = new Set(S.P.slice(0, tuch.P.length).map(p => p.join())); lege('Schuerze', S, S.G, 2, fLeinen, (_, p) => vorderseite.has(p.join()) ? 2 : 2.03);
  const fl = [[[-.13, .80, -.035, .915], .3, 3, FLICKEN[0]], [[.07, .60, .165, .69], 1.2, 5, FLICKEN[1]]]; fl.forEach(([feld, winkel, lage, ton], i) => { const f = her(flicken(tuch, NT, feld, winkel)); lege('Flicken' + i, f, f.G, lage, p => mischeFarbe(ton.map(v => v * (.85 + .3 * krume(p, .03, 7))), LEHM, .2 * stufe(.75, .5, p[1]))); });
  const ecke = v => { let b = null; roh.schuerze.P.forEach(p => { const w = p[1] * 2 + v * p[0]; if (p[2] < -.02 && (!b || w > b[0])) b = [w, p]; }); return b[1]; }, B = baender({ P: roh.jacke.P, N: NJ }, { P: roh.schuerze.P, N: NS }, [ecke(-1), ecke(1)]); lege('Baender', B, von(B.P), 2, p => fLeinen([p[0], Math.max(.8, p[1]), p[2]]).map(v => v * .92));
  // Der Hemdkragen liegt über Jacke, Bund und Trägern; seine Auflage sind nur deren Aussenseiten.
  const aussen = g => { const N = normalen(g.F, g.P), k = g.P.map((_, i) => i).filter(i => dot(N[i], NJ[nah(g.P[i], 1)[0][1]]) > .3); return { P: k.map(i => g.P[i]), N: k.map(i => N[i]) }; };
  const hb = saum(glatterRand(hemdbrust(t), 24), .0014, .006), brust = { P: hb.P, N: normalen(hb.F, hb.P) }, kr = hemdkragen([jackenstoff, brust, aussen(hals), aussen(B)], brust); lege('Hemdkragen', kr, von(kr.P), 3, fHemd); lege('Hemdbrust', hb, hb.G, 3, fHemd);
  const st = verbinde([-1, 1].map(v => richteAus(stiefel(v), [.111 * v, .1, 0]))), seite = p => p[0] < 0 ? '_l' : '_r';
  lege('Stiefel', st, st.P.map(p => { const f = stufe(.17, .07, p[1]), b = f * stufe(-.075, -.125, p[2]); return [['calf' + seite(p), 1 - f], ['foot' + seite(p), f - b], ['ball' + seite(p), b]].filter(e => e[1] > 1e-3).sort((a, c) => c[1] - a[1]); }), 4, fGummi);
  { // Die Hose steckt in den Stiefeln: unter dem Knie gesammelt, darüber bauscht sie.
    const n = hose, idx = []; for (let i = 0; i < n.pos.length; i += 3) { const p = n.pos.slice(i, i + 3), x0 = Math.sign(p[0]) * .121, e = stufe(.5, .405, p[1]); if (!e) continue; const d = [p[0] - x0, p[2] - .078], r = Math.hypot(...d) || 1, z = r * (1 - e) + Math.min(r, .061 + .003 * Math.sin(9 * Math.atan2(d[0], d[1]))) * e; n.pos[i] = x0 + d[0] / r * z; n.pos[i + 2] = .078 + d[1] / r * z; }
    for (let q = 0; q < n.idx.length; q += 3) if ([0, 1, 2].some(k => n.pos[3 * n.idx[q + k] + 1] > .36)) idx.push(...n.idx.slice(q, q + 3)); n.idx = idx; for (let i = 0; i < n.pos.length; i += 3) fHose(n.pos.slice(i, i + 3)).forEach((v, k) => { n.far[i + k] = v; }); n.lage = new Array(n.pos.length / 3).fill(5); teile.set('Hose', n); }
  /** Orte und Normalen eines Teils in der Standhaltung. */
  const posiere = n => { const aus = { pos: [], nor: [], idx: n.idx }; for (let i = 0; i < n.pos.length / 3; i++) { const m = new Array(16).fill(0); for (let k = 0; k < 4; k++) { const w = n.gew[4 * i + k]; if (w) stand[n.gel[4 * i + k]].elements.forEach((v, e) => { m[e] += v * w; }); } const f = { elements: m }; aus.pos.push(...dreh(f, n.pos.slice(3 * i, 3 * i + 3), 1)); aus.nor.push(...eins(dreh(f, n.nor.slice(3 * i, 3 * i + 3), 0))); } return aus; };
  return { teile, haende: haende(t.koerper, s), orte: s.orte, posiere };
}
function assertOrdner(o) { if (!existsSync(join(o, 'jacke.json.gz'))) throw new Error('Kleidung fehlt: erst tools/kleidbau.mjs nach … ' + o); }

// ---- Hände und Unterarme
/** Hautflächen ab der Ärmelmitte, je Seite zwei Bildinseln (Hand, Unterarm). `uv` bleibt die des Grundnetzes, `insel` nennt den Ausschnitt. */
export function haende(k, s, ab = .43) {
  const F = [], FT = []; k.F.forEach((q, i) => { if (k.gruppe[i] === 'body' && q.every(e => Math.abs(k.P[e][0]) > ab)) { F.push(q); FT.push(k.FT[i]); } }); const v = verdichte(F, k.P), G = v.von.map(i => k.G[i]);
  const inseln = [-1, 1].flatMap(seite => [0, 1].map(arm => { let a = [9, 9, -9, -9]; F.forEach((q, i) => { if (Math.sign(k.P[q[0]][0]) !== seite) return; const u = FT[i].map(t => k.T[t]); if ((u[0][1] > .5 ? 1 : 0) !== arm) return; for (const [x, y] of u) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; }); return { seite, arm, feld: a }; }));
  return { g: { P: v.P, F: v.F, karte: FT.map(q => q.map(t => k.T[t])) }, G, nr: s.nr, inseln };
}
/** Knochenlinien einer Hand für das Bemalen. */
function knochen(orte, s) { const o = n => orte.get(n + (s < 0 ? '_l' : '_r')), L = []; for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) { const K = [o(f + '_01'), o(f + '_02'), o(f + '_03'), orte.get(`${f}_04_leaf_${s < 0 ? 'l' : 'r'}`)]; for (let i = 0; i < 3; i++) L.push({ f, i, a: K[i], b: K[i + 1] }); } return { L, hand: o('hand') }; }
function handebene(K) {
  const gelenk = (f, i = 0) => K.L.find(q => q.f === f && q.i === i).a;
  const laengs = eins(sub(gelenk('middle'), K.hand));
  const oben = eins(kreuz(laengs, sub(gelenk('index'), gelenk('pinky'))));
  const seite = dot(oben, sub(gelenk('thumb', 1), gelenk('index'))) > 0 ? -1 : 1;
  const quer = kreuz(oben, laengs);
  // D1575: Oberflächliche Venen zwischen den Strecksehnen. Sie laufen
  // aus den Zwischenräumen der Grundknöchel zum Handgelenk zusammen.
  // Setzungen in der Bindepose, 1,6 bis 2,1 mm halbe Reliefbreite.
  const finger = ['index', 'middle', 'ring', 'pinky'].map(f => sub(gelenk(f), K.hand));
  const adern = finger.slice(1).map((p, i) => {
    const mitte = plus(p, finger[i]).map(v => v / 2);
    return { ende: dot(mitte, laengs), ziel: dot(mitte, quer), wurzel: i === 2 ? -.017 : .011 };
  });
  return { laengs, quer, oben: oben.map(v => v * seite), adern };
}
function handader(p, ursprung, achsen) {
  const d = sub(p, ursprung), x = dot(d, achsen.laengs), y = dot(d, achsen.quer);
  const bogen = .004 * (krume(p, .017, 36) - .5);
  let ader = 0;
  for (const { ende, ziel, wurzel } of achsen.adern) {
    const t = stufe(.022, ende, x);
    const abstand = y - (wurzel + (ziel - wurzel) * t + bogen);
    const form = Math.exp(-((abstand / (.0021 - .0005 * t)) ** 2));
    ader = Math.max(ader, form * stufe(.002, .023, x) * stufe(ende, ende - .025, x));
  }
  return ader;
}
/**
 * Malt die Hände: gerötete Knöchel und Finger, Querfalten über den Gelenken, Risse, Adern, kurze Nägel mit Rand. Arbeit in kaltem Wasser, keine Krankheit.
 * `arbeit` senkt Rötung und Risse (Brachgängerin .4). `alter` 0 bis 1 (D1407, Förster): dünne Haut über Sehnen und Adern, Querfältchen, Flecken; 0 lässt das Bild, wie es war. `felder` ist der Atlas (`farbe normale rau`, Breite `AB`), `grund` der Hautton des Gesichts in sRGB; je Insel steht in `platz` [x, y, Massstab in Bildpunkten je UV].
 */
export async function maleHaende({ g, inseln }, orte, felder, AB, grund, platz, arbeit = 1, alter = 0, foerster = false) {
  const roh = await sharp(join(MPFB, 'textures/mpfb_fingernails.jpg')).extractChannel(0).raw().toBuffer({ resolveWithObject: true }), NB = roh.info.width, naegel = [];
  { const frei = Uint8Array.from(roh.data, v => v > 128 ? 1 : 0); for (let i = 0; i < frei.length; i++) if (frei[i]) { const F = [i], a = [0, 0, 0, 0, 0]; frei[i] = 0; for (let q = 0; q < F.length; q++) for (const d of [1, -1, NB, -NB]) if (frei[F[q] + d]) { frei[F[q] + d] = 0; F.push(F[q] + d); } if (F.length < 30) continue; for (const e of F) { a[0] += e % NB / F.length; a[1] += Math.floor(e / NB) / F.length; } for (const e of F) { const x = e % NB - a[0], y = Math.floor(e / NB) - a[1]; a[2] += x * x / F.length; a[3] += x * y / F.length; a[4] += y * y / F.length; }
    // Die Maske ist etwas knapp: 1,22-fach. Aus den zweiten Momenten folgt die Ellipse, `d` = 1 am Rand.
    const D = (a[2] * a[4] - a[3] * a[3]) * 4 * 1.22 ** 2, uv = [(a[0] + .5) / NB, 1 - (a[1] + .5) / NB]; let ort = null; g.F.forEach((q, f) => { const K = g.karte[f], w = K.map(k => 1 / (1e-7 + (k[0] - uv[0]) ** 2 + (k[1] - uv[1]) ** 2)), s = w.reduce((x, y) => x + y); let n = 0; K.forEach((k, j) => { const l = K[(j + 1) % 4]; if ((l[0] - k[0]) * (uv[1] - k[1]) - (l[1] - k[1]) * (uv[0] - k[0]) > 0) n++; }); if (n === 4 || n === 0) ort = [0, 1, 2].map(c => q.reduce((x, e, j) => x + g.P[e][c] * w[j], 0) / s); }); if (ort) naegel.push({ uv, m: [a[4] / D, -a[3] / D, a[2] / D], ort }); } }
  const nagel = (u, v) => { let b = null; for (const e of naegel) { const x = (u - e.uv[0]) * NB, y = (e.uv[1] - v) * NB, d = Math.sqrt(e.m[0] * x * x + 2 * e.m[1] * x * y + e.m[2] * y * y); if (d < 1.4 && (!b || d < b.d)) b = { d, e }; } return b; };
  const N = normalen(g.F, g.P), zufall = i => { const x = Math.sin(i * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
  for (const [nr, insel] of inseln.entries()) {
    const { seite, arm, feld } = insel, [X, Y, M] = platz[nr], b = Math.ceil((feld[2] - feld[0]) * M) + 12, h = Math.ceil((feld[3] - feld[1]) * M) + 12, hoehe = new Float32Array(b * h), farbe = new Float32Array(b * h * 3), rauh = new Float32Array(b * h), voll = new Uint8Array(b * h), K = knochen(orte, seite), ort = ([u, v]) => [(u - feld[0]) * M + 6, (feld[3] - v) * M + 6];
    // D1573: Handebene aus dem Skelett, unabhängig von der Drehung
    // der Hand. Der Daumen liegt auf der Hohlhandseite (wie RUHEHAND).
    const achsen = foerster && !arm ? handebene(K) : null;
    const flaechen = g.F.map((_, i) => i).filter(i => Math.sign(g.P[g.F[i][0]][0]) === seite && (g.karte[i][0][1] > .5 ? 1 : 0) === arm);
    // Risse quer zur Faser: an Fingerkuppen, Gelenken und am Daumenballen.
    const risse = []; if (!arm) for (let i = 0; i < 46 * arbeit; i++) { const l = K.L[Math.floor(zufall(i + 90 * nr) * 15)], t = zufall(i + 200 + nr) < .5 ? zufall(i + 300) * .25 : .55 + .4 * zufall(i + 400), d = eins(sub(l.b, l.a)), q = eins(kreuz(d, [zufall(i + 7) - .5, zufall(i + 8) - .5, zufall(i + 9) - .5])), p = plus(plus(l.a, sub(l.b, l.a), t), kreuz(d, q), .008); risse.push({ p, q, l: .002 + .0035 * zufall(i + 500), t: .6 + .4 * zufall(i + 600) }); }
    const adern = arm ? [] : (alter ? [[-.017, .1], [-.008, -.06], [.004, .09], [.012, -.12], [.019, .04]] : [[-.012, .02], [.004, .028], [.014, .016]]).map(([quer, bog]) => ({ quer, bog }));
    for (const f of flaechen) for (const e of g.F[f].length > 3 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) {
      const U = e.map(j => ort(g.karte[f][j])), I = e.map(j => g.F[f][j]), A = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (!A) continue;
      for (let y = Math.max(0, Math.floor(Math.min(...U.map(u => u[1])))); y <= Math.min(h - 1, Math.max(...U.map(u => u[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(...U.map(u => u[0])))); x <= Math.min(b - 1, Math.max(...U.map(u => u[0]))); x++) {
        const B = ((x + .5 - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (y + .5 - U[0][1])) / A, C = ((U[1][0] - U[0][0]) * (y + .5 - U[0][1]) - (x + .5 - U[0][0]) * (U[1][1] - U[0][1])) / A, a = 1 - B - C; if (a < -.02 || B < -.02 || C < -.02) continue;
        const p = [0, 1, 2].map(k => a * g.P[I[0]][k] + B * g.P[I[1]][k] + C * g.P[I[2]][k]), n = eins([0, 1, 2].map(k => a * N[I[0]][k] + B * N[I[1]][k] + C * N[I[2]][k])), i = y * b + x, ruecken = stufe(-.15, .35, achsen ? dot(n, achsen.oben) : n[1]);
        const u = feld[0] + (x + .5 - 6) / M, v = feld[3] - (y + .5 - 6) / M, nag = arm ? null : nagel(u, v); let ader = 0, H = .5 * krume(p, .0011, 3) + .4 * krume(p, .0024, 7) + .5 * krume(p, .007, 4), rot = .08, dunkel = 0, best = [9, null, 0];
        if (!arm) { for (const l of K.L) { const d = sub(l.b, l.a), t = klemme(dot(sub(p, l.a), d) / dot(d, d), -.15, 1), w = laenge(sub(p, plus(l.a, d, t))); if (w < best[0]) best = [w, l, t]; }
          const [, l, t] = best, finger = l.i || t > .5; rot += .16 * stufe(.63, .72, Math.abs(p[0])) + (l.i === 2 ? .14 * stufe(.3, 1, t) : 0);
          for (const q of K.L) { const r = laenge(sub(p, q.a)), weit = q.i ? .010 : .014; rot += (q.i ? .42 : .5) * ruecken * Math.exp(-((r / weit) ** 2)) * (q.f === 'thumb' && !q.i ? .3 : 1); }
          if (achsen && ruecken > 0) for (const q of K.L) {
            if (q.i || q.f === 'thumb') continue;
            // Grundknöchel und zwei Querfalten. Setzungen 8 mm
            // Halbmesser und 2,8 mm Abstand auf der Haut.
            const d = sub(p, q.a), u = dot(d, achsen.laengs), v = dot(d, achsen.quer);
            const knochen = ruecken * Math.exp(-((u / .01) ** 2 + (v / .008) ** 2));
            const quer = u + .18 * v + .0007 * (krume(p, .003, 8) - .5);
            const falte = o => Math.exp(-(((quer - o) / .00076) ** 2));
            const rille = 1.3 * falte(.002) + .96 * falte(-.0008);
            H += knochen * (2.6 - rille);
            dunkel += knochen * (.12 * rille - .045);
            rot += .31 * knochen;
          }
          // Querfalten über den Gelenken: auf dem Handrücken mehrere, innen eine Beugefalte.
          for (const q of K.L) if (q.i) { const d = eins(sub(q.b, q.a)), s = dot(sub(p, q.a), d) + .0012 * (krume(p, .004, 11) - .5), r = laenge(sub(p, q.a)); if (r > .016) continue; const nahe = stufe(.0155, .008, r); for (const [o, st] of ruecken > .5 ? [[-.0052, .5], [-.0032, .8], [-.0012, 1], [.001, .9], [.003, .7]] : [[0, 1.2], [.002, .4]]) { const z = Math.exp(-(((s - o) / (.00042 + .00018 * alter)) ** 2)) * st * nahe * (1 + .6 * alter); H -= 1.1 * z; dunkel += .34 * z; } }
          for (const q of risse) { const d = sub(p, q.p), s = dot(d, q.q); if (laenge(d) > .008 || Math.abs(s) > q.l) continue; const quer = laenge(sub(d, q.q.map(v => v * s))), tief = Math.abs(quer); if (tief > .006) continue; const f1 = eins(sub(l.b, l.a)), z = Math.exp(-((dot(d, f1) / .00038) ** 2)) * q.t * stufe(q.l, q.l * .5, Math.abs(s)); H -= 1.4 * z; dunkel += .62 * z; rot += .5 * z; }
          if (achsen && ruecken > 0) {
            const w = handader(p, K.hand, achsen) * ruecken;
            H += (1.1 + 1.5 * alter) * w;
            // Die blaugraue Färbung unter der Haut ist breiter und
            // schwächer als das Relief der Vene (optische Setzung).
            ader = .038 * Math.sqrt(w);
          }
          if (ruecken > .3 && !finger) {
            if (!achsen) {
              const L = sub(p, K.hand), l1 = Math.abs(L[0]), z = L[2];
              for (const q of adern) { const m = q.quer + q.bog * (l1 - .03) + .0035 * Math.sin(l1 * 90 + q.quer * 400), w = Math.exp(-(((z - m) / .0022) ** 2)) * stufe(.004, .02, l1) * stufe(.085, .06, l1); H += (1.1 + 1.5 * alter) * w; ader = Math.max(ader, (.05 - .02 * alter) * w); }
            }
            // Strecksehnen vom Handgelenk zu den Grundgelenken, dazwischen fällt die Haut ein.
            if (alter) for (const q of K.L) if (!q.i && q.f !== 'thumb') { const d = sub(q.a, K.hand), t = klemme(dot(sub(p, K.hand), d) / dot(d, d)), r = laenge(sub(p, plus(K.hand, d, t))), seit = sub(p, plus(K.hand, d, t)), neben = achsen ? Math.hypot(dot(seit, achsen.laengs), dot(seit, achsen.quer)) : Math.hypot(seit[0], seit[2]); if (r < .03) { const w = Math.exp(-((neben / .0026) ** 2)) * stufe(.25, .5, t) * stufe(1, .88, t); H += 1.7 * alter * w; dunkel -= .05 * alter * w; } } }
          if (alter && ruecken > .1) { // Querfältchen: Rauschen, in Richtung der Finger gestaucht; darüber ein feineres schräges Netz.
            const a1 = krume([p[0] * 3.2, p[1], p[2]], .0062, 51), a2 = krume([(p[0] + .6 * p[2]) * 3, p[1], (p[2] - .6 * p[0])], .0036, 52), z = stufe(.56, .8, a1), z2 = stufe(.58, .82, a2); H -= alter * ruecken * (.8 * z + .3 * z2); dunkel += alter * ruecken * .03 * z; /* nur Relief: Mit Farbe sahen die Fältchen wie Ausschlag aus */ }
          if (ruecken < .5) { rot += .12; const L = sub(p, K.hand), l1 = Math.abs(L[0]); for (const [x0, bog] of [[.068, 2.2], [.054, -1.4], [.036, 9]]) { const z = Math.exp(-(((l1 - x0 - bog * (L[2] + .01) ** 2 * 6) / .0006) ** 2)); H -= .8 * z * stufe(.55, .3, ruecken); dunkel += .2 * z * stufe(.55, .3, ruecken); } }
        }
        const fl = krume(p, .012, 21) - .5, sommer = (stufe(.8, .9, krume(p, .0035, 33)) + .5 * alter * stufe(.7, .85, krume(p, .0045, 34))) * ruecken; rot += alter * ruecken * (.06 + .16 * (krume(p, .014, 35) - .5)); rot = klemme(rot * (.3 + .7 * arbeit) + .22 * fl, 0, .95);
        // D1575: Der Grundton aus Wange und Kiefer enthält schon die
        // Hautröte. Zusätzliche Rötung nur an stark beanspruchten Stellen.
        if (foerster) rot *= .42 * stufe(.18, .56, rot);
        let c = [grund[0] * (1 + .02 * rot), grund[1] * (1 - .3 * rot), grund[2] * (1 - .3 * rot)].map(v => v * (.95 + .1 * krume(p, .005, 2)) * (1 - .55 * klemme(dunkel)) * (1 - .1 * sommer)); c = [c[0] * (1 - 2.2 * ader), c[1] * (1 - .4 * ader), c[2] * (1 + .6 * ader)];
        let r = .62 - .06 * rot + .1 * krume(p, .003, 5); if (nag) { // Nagel: heller als die gerötete Haut, vorn kurz und sauber geschrubbt mit hellem Rand, am Falz eine dunkle Rille und ein rauer Wulst.
          const l = best[1], frei = l ? dot(sub(p, nag.e.ort), eins(sub(l.b, l.a))) : 0, w = stufe(1.04, .94, nag.d), falz = Math.exp(-(((nag.d - 1.03) / .07) ** 2)), kante = stufe(.0014, .0028, frei) * stufe(.86, .94, nag.d) * stufe(1.1, 1.02, nag.d);
          c = mischeFarbe(c, [grund[0] * 1.12, grund[1] * 1.22, grund[2] * 1.4].map(v => v * (.955 + .015 * Math.sin(u * NB * 2.1)) /* D1401: Die Rillen standen nah als Zebrastreifen auf dem Daumennagel */), .85 * w); c = mischeFarbe(c, [96, 60, 42], .4 * falz); c = mischeFarbe(c, [214, 196, 172], .5 * kante); r = r * (1 - w) + .4 * w; H = H * (1 - w) + 1.2 * w - .8 * falz; }
        voll[i] = 1; hoehe[i] = H; farbe.set(c, 3 * i); rauh[i] = r;
      }
    }
    // Rand gegen Ausbluten: acht Punkte nach aussen fortsetzen.
    for (let r = 0; r < 8; r++) { const neu = []; for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { const i = y * b + x; if (voll[i]) continue; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X1 = x + a, Y1 = y + c; if (X1 < 0 || Y1 < 0 || X1 >= b || Y1 >= h || !voll[Y1 * b + X1]) continue; neu.push([i, Y1 * b + X1]); break; } } for (const [i, j] of neu) { voll[i] = 1; hoehe[i] = hoehe[j]; rauh[i] = rauh[j]; for (let k = 0; k < 3; k++) farbe[3 * i + k] = farbe[3 * j + k]; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { const i = y * b + x; if (!voll[i]) continue; const o = 3 * ((Y + y) * AB + X + x), q = (a, c) => { const j = klemme(y + c, 0, h - 1) * b + klemme(x + a, 0, b - 1); return voll[j] ? hoehe[j] : hoehe[i]; }, n = eins([(q(-1, 0) - q(1, 0)) * .42, (q(0, 1) - q(0, -1)) * .42, 1]); for (let k = 0; k < 3; k++) { felder.farbe[o + k] = klemme(Math.round(farbe[3 * i + k]), 0, 255); felder.normale[o + k] = Math.round((n[k] + 1) * 127.5); } felder.rau.set([255, Math.round(255 * klemme(rauh[i])), 0], o); }
  }
}
/** Hautnetz mit Atlasorten; Gewichte vom Grundnetz. */
export function handnetz({ g, G, nr, inseln }, AB, AH, platz) {
  const karte = g.F.map((q, f) => { const s = Math.sign(g.P[q[0]][0]), arm = g.karte[f][0][1] > .5 ? 1 : 0, i = inseln.findIndex(e => e.seite === s && e.arm === arm), { feld } = inseln[i], [X, Y, M] = platz[i]; return g.karte[f].map(([u, v]) => [(X + 6 + (u - feld[0]) * M) / AB, (Y + 6 + (feld[3] - v) * M) / AH]); });
  return netz(g.P, g.F, karte, G, nr);
}
