/**
 * D841: Bausteine für Befall aus einem Guss. Kein Aufruf für sich.
 *   waben(p, weite)        Hohlräume und Grate einer löchrigen Kruste (Abstände zu gestreuten Zellmitten)
 *   platte(net, …)         dicke, unregelmässige Porlingsplatte mit wulstigem Saum; `col` trägt (Abstand zum Ansatz, Unterseite, Zufall)
 *   band(net, …)           flacher Faserzug, an beiden Enden verbreitert, für gespannte Gewebefächer
 *   gewebe(net, …)         gespannte Haut zwischen zwei Ansätzen, in der Mitte eingeschnürt
 *   schiene(net, …)        Flachstahl mit Fase entlang einer Bahn, dazu `bolzen`
 *   mitStreifen, mitFasern hängt einen Faserstreifen unter gebackene Bildfelder und liefert die UV-Umrechnung
 */
import { klemme, misch, mischF, streu } from './formnetz.mjs';
import { anliegend, eckeUV, einheit, felder, normalen, quer, rau3, rauP } from './hautbau.mjs';

export function waben([x, y, z], weite) {
  const q = [x / weite, y / weite, z / weite], c = q.map(Math.floor); let a = 9, b = 9, nr = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const [X, Y, Z] = [c[0] + i, c[1] + j, c[2] + k], s = X * 73 + Y * 179 + Z * 283, d = Math.hypot(X + streu(s, 3, 1) - q[0], Y + streu(s, 5, 2) - q[1], Z + streu(s, 7, 3) - q[2]); if (d < a) { b = a; a = d; nr = streu(s, 11, 4); } else if (d < b) b = d; }
  return { mitte: a, grat: klemme(1 - (b - a) * 2.6), nr };
}
/** Zellmuster im Bild, in beiden Richtungen periodisch: `nu` × `nv` Zellen je Kachel. */
export function waben2(u, v, nu, nv, saat = 0) {
  const x = u * nu, y = v * nv, X0 = Math.floor(x), Y0 = Math.floor(y); let a = 9, b = 9, nr = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const X = X0 + i, Y = Y0 + j, s = ((X % nu) + nu) % nu * 73 + ((Y % nv) + nv) % nv * 179 + saat * 311, d = Math.hypot(X + .1 + .8 * streu(s, 3, 1) - x, Y + .1 + .8 * streu(s, 5, 2) - y); if (d < a) { b = a; a = d; nr = streu(s, 11, 4); } else if (d < b) b = d; }
  return { mitte: a, grat: klemme(1 - (b - a) * 2.6), nr };
}
/** `aus` zeigt vom Tier weg, `kipp` rollt die Ansatzlinie, `steil` hebt den Saum. D1047: `kraus` (m) wellt den Saum auf und ab, `riss` (0 bis 1) zieht Kerben hinein. D1303: Dicke Platten (über 28 mm) wellen sich weiter und ohne Zähne. */
export function platte(net, m, aus, breit, lang, g, saat, { kipp = 0, steil = .2, haengt = .25, dicke = .02, U = 20, lappig = .30, voll = .55, meter = .42, beid = false, kraus = 0, riss = 0 } = {}) {
  const A = einheit(aus), q0 = einheit(quer([0, 1, 0], A)), h0 = quer(A, q0), c = Math.cos(kipp), s = Math.sin(kipp), Q = q0.map((v, i) => v * c + h0[i] * s), H = quer(A, Q), ab = net.pos.length / 3, zufall = (saat * .37) % 1;
  const REIHEN = [[0, 1], [.3, 1], [.58, 1], [.8, 1], [.95, .85], [1, .1], [1, -.1], [.94, -.85], [.65, -1], [.25, -1.6]];
  const falte = w => rau3(w * breit * (dicke > .028 ? 13 : 21) + 3, saat * 1.9, 2) + (.55 - .35 * (dicke > .028)) * rau3(w * breit * 47, saat * 2.3, 5), kerbe = w => klemme((rau3(w * breit * 16 + 9, saat * 4.1, 7) - .28) / .3);
  REIHEN.forEach(([t, seite]) => { for (let i = 0; i <= U; i++) {
    const w = i / U * 2 - 1, lappen = 1 + lappig * rau3(w * 1.9, saat * 3.7, 1) + .08 * rau3(w * breit * 15, saat * 1.3, 4) + (dicke > .028 ? .035 : .07) * (Math.abs(Math.sin(w * breit * 44 + saat * 9 + 1.4 * rau3(w * 4, saat, 6))) - .6), bogen = Math.max(0, 1 - Math.abs(w) ** 2.4) ** voll, l = lang * t * bogen * lappen * (1 - riss * .34 * kerbe(w) * t * t);
    const welle = breit * (.17 * rau3(w * 1.5, saat * 2.1, t * .8) * t + .035 * rau3(w * breit * 13, saat, t * 2) * t), knolle = .004 * rau3(w * breit * 26, t * 3, saat * 5), d = dicke * misch(1.25, .95, t) * (.45 + .55 * bogen) * (1 + .3 * rau3(w * breit * 30, t * 3, saat + 2));
    const y = steil * l - haengt * l * t * t + welle + (seite > 0 ? knolle : 0) + seite * d * .5 + kraus * falte(w) * t ** 2.5 * bogen ** .5;
    eckeUV(net, [0, 1, 2].map(k => m[k] + A[k] * l + Q[k] * w * breit * (1 - .12 * t) + H[k] * y), [0, 1, 0], [1, seite < 0 && !beid ? 1 : 0, zufall], g, [w * breit * misch(.8, 1, t) / meter + zufall * 3, 1 - (1 - klemme(t * bogen ** .3)) * Math.min(1, lang / .15)]);
  } });
  for (let j = 0; j < REIHEN.length - 1; j++) for (let i = 0; i < U; i++) { const e = ab + j * (U + 1) + i; net.idx.push(e, e + U + 1, e + 1, e + 1, e + U + 1, e + U + 2); }
}
export function band(net, bahn, breite, hoch, gew, [v0, v1], { farbe = [1, 1, 1], meter = .3, versatz = 0 } = {}) {
  const ab = net.pos.length / 3, L = bahn.length; let lang = versatz;
  bahn.forEach((p, i) => {
    const a = bahn[Math.max(0, i - 1)], b = bahn[Math.min(L - 1, i + 1)], t = einheit([0, 1, 2].map(k => b[k] - a[k])), n = anliegend(hoch(i / (L - 1), p), t), q = quer(n, t), B = breite(i / (L - 1)) / 2, g = gew(p); if (i) lang += Math.hypot(...[0, 1, 2].map(k => p[k] - bahn[i - 1][k]));
    for (const e of [-1, 0, 1]) eckeUV(net, [0, 1, 2].map(k => p[k] + q[k] * e * B + n[k] * (e ? 0 : B * .35)), einheit([0, 1, 2].map(k => n[k] + q[k] * e * .7)), farbe, g, [lang / meter, misch(v0, v1, .5 + e * .5)]);
    if (i < L - 1) for (const e of [0, 1]) { const k = ab + i * 3 + e; net.idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
  });
}
/** `ort(t, q)` liefert Punkt und Aussenrichtung [p, n] zu Länge t (0–1) und Querlage q (−1 bis 1); `taille` ist die Breite in der Mitte. */
export function gewebe(net, ort, gew, [v0, v1], { L = 7, Q = 6, taille = .4, farbe = [1, 1, 1], meter = .3, laenge = .2, versatz = 0, saat = 1, faecher = 0, franse = 0 } = {}) {
  const ab = net.pos.length / 3, P = [];
  // `faecher` rückt die Engstelle ans Ende (−1 Anfang, 1 Schluss); `franse` zieht die Enden ungleich weit über t = 0 und 1 hinaus, `ort` senkt sie dort ins Gewebe.
  const mitte = .5 + .34 * faecher, zack = (j, s) => franse * (.25 + .75 * klemme(.5 + 1.2 * rau3(j * 1.7, s * 5, saat * 2)));
  for (let i = 0; i <= L; i++) for (let j = 0; j <= Q; j++) { const t = i === 0 ? -zack(j, 1) : i === L ? 1 + zack(j, 2) : i / L, e = j / Q * 2 - 1, ab2 = klemme(Math.abs(t - mitte) / (t < mitte ? mitte : 1 - mitte)), eng = misch(taille, 1, ab2 ** 1.7) * (1 + .07 * rau3(e * 1.3, t * 2, saat * 3)); P.push(ort(t, e * eng + .05 * rau3(t * 2, e, saat))); }
  const an = (i, j) => P[Math.max(0, Math.min(L, i)) * (Q + 1) + Math.max(0, Math.min(Q, j))][0];
  for (let i = 0; i <= L; i++) for (let j = 0; j <= Q; j++) { const [p, n] = P[i * (Q + 1) + j], a = an(i + 1, j).map((v, k) => v - an(i - 1, j)[k]), b = an(i, j + 1).map((v, k) => v - an(i, j - 1)[k]); let m = einheit(quer(a, b)); if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0) m = m.map(v => -v); const enden = misch(.42, 1, Math.sin(Math.PI * i / L) ** .6); eckeUV(net, p, m, farbe.map(x => x * enden), gew(p), [versatz + i / L * laenge / meter, misch(v0, v1, j / Q)]); }
  for (let i = 0; i < L; i++) for (let j = 0; j < Q; j++) { const e = ab + i * (Q + 1) + j; net.idx.push(e, e + 1, e + Q + 1, e + 1, e + Q + 2, e + Q + 1); }
}
/** Flachstahl: `bahn` Punkte, `hoch(p)` Aussenrichtung. Zwei Fasen oben, Unterseite offen gelassen (liegt innen). */
export function schiene(net, bahn, hoch, gew, [v0, v1], { breite = .036, dick = .013, meter = .2 } = {}) {
  const B = breite / 2, F = dick * .30, RING = [[-B, -dick], [-B, dick - F], [-B + F, dick], [B - F, dick], [B, dick - F], [B, -dick]], VB = [0, .16, .3, .7, .84, 1], L = bahn.length; let lang = 0;
  const rahmen = bahn.map((p, i) => { const t = einheit([0, 1, 2].map(k => bahn[Math.min(L - 1, i + 1)][k] - bahn[Math.max(0, i - 1)][k])), n = anliegend(hoch(p), t); return [n, quer(n, t), t]; });
  const kappe = (i, r) => { const ab = net.pos.length / 3, [n, q, t] = rahmen[i]; for (const [x, y] of RING) eckeUV(net, [0, 1, 2].map(k => bahn[i][k] + q[k] * x + n[k] * y), t.map(v => v * r), [1, 1, 1], gew(bahn[i]), [.02, misch(v0, v1, .5 + x / breite * .2)]); for (let k = 1; k < 5; k++) net.idx.push(ab, r < 0 ? ab + k : ab + k + 1, r < 0 ? ab + k + 1 : ab + k); };
  for (let k = 0; k < 5; k++) { const ab = net.pos.length / 3, [a, b] = [RING[k], RING[k + 1]]; lang = 0; bahn.forEach((p, i) => { if (i) lang += Math.hypot(...[0, 1, 2].map(j => p[j] - bahn[i - 1][j])); const [n, q] = rahmen[i], N = einheit([0, 1, 2].map(j => q[j] * -(b[1] - a[1]) + n[j] * (b[0] - a[0]))); for (const [e, [x, y]] of [[0, a], [1, b]]) eckeUV(net, [0, 1, 2].map(j => p[j] + q[j] * x + n[j] * y), N, [1, 1, 1], gew(p), [lang / meter, misch(v0, v1, VB[k + e])]); if (i < L - 1) { const o = ab + i * 2; net.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }); }
  kappe(0, -1); kappe(L - 1, 1);
}
/** Runder Bolzenkopf mit Scheibe an `m`, Achse `n`. */
export function bolzen(net, m, n, r, gew, [v0, v1]) {
  const u = anliegend([.3, 1, .2], n), w = quer(n, u), g = gew(m), P = [[1, 0], [1, .45], [.72, .55], [.62, .95], [0, 1.05]], N = 10, ab = net.pos.length / 3;
  P.forEach(([a, h], i) => { for (let k = 0; k <= N; k++) { const c = Math.cos(k / N * 2 * Math.PI), s = Math.sin(k / N * 2 * Math.PI), d = u.map((v, j) => v * c + w[j] * s); eckeUV(net, m.map((v, j) => v + d[j] * r * a + n[j] * r * h), einheit(n.map((v, j) => v * [.2, .7, .6, .8, 1][i] + d[j] * [1, .6, .5, .5, 0][i])), [1, 1, 1], g, [k / N * .3 + .4, misch(v0, v1, .15 + a * .4)]); } });
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < N; k++) { const e = ab + i * (N + 1) + k; net.idx.push(e, e + 1, e + N + 1, e + 1, e + N + 2, e + N + 1); }
}
/** Hängt gemalte Bahnen an: `liste` aus [Höhe in Bildpunkten, male(u, v) → { f, r, h, a? }, rund?]. `a` ist die Deckung, ohne sie bleibt die Bahn geschlossen. */
export function bahnen(f, liste) {
  const B = f.B, H = f.H + liste.reduce((s, l) => s + l[0], 0), o = felder(B, H), h = new Float32Array(B * H), grenzen = [[0, f.H, false]]; o.alpha = new Float32Array(B * H).fill(1); o.farbe.set(f.farbe); o.rau.set(f.rau); let y0 = f.H;
  for (const [hoch, male, rund = false] of liste) { grenzen.push([y0, y0 + hoch, rund]); for (let y = 0; y < hoch; y++) for (let x = 0; x < B; x++) { const s = (y + y0) * B + x, a = male((x + .5) / B, (y + .5) / hoch); h[s] = a.h; o.farbe.set(a.f, s * 3); o.rau[s] = a.r; o.alpha[s] = a.a ?? 1; } y0 += hoch; }
  normalen(o, h, y => grenzen.find(g => y < g[1])); o.norm.set(f.norm);
  return { felder: o, v: t => t * f.H / H, streifen: grenzen.slice(1).map(([a, b]) => [(a + 1.5) / H, (b - 1.5) / H]) };
}
/** Hängt einen gemalten Streifen an: `male(u, v)` → { f, r, h: Höhe in Bildpunkten }. */
export function mitStreifen(f, hoch, male) {
  const B = f.B, H = f.H + hoch, o = felder(B, H), h = new Float32Array(B * H); o.farbe.set(f.farbe); o.rau.set(f.rau);
  for (let y = 0; y < hoch; y++) for (let x = 0; x < B; x++) { const s = (y + f.H) * B + x, a = male((x + .5) / B, (y + .5) / hoch); h[s] = a.h; o.farbe.set(a.f, s * 3); o.rau[s] = a.r; }
  normalen(o, h, y => (y < f.H ? [0, f.H, false] : [f.H, H, false])); o.norm.set(f.norm);
  return { felder: o, v: t => t * f.H / H, streifen: [(f.H + 1.5) / H, 1 - 1.5 / H] };
}
export function mitFasern(f, hoch, F) {
  const B = f.B, H = f.H + hoch, o = felder(B, H), h = new Float32Array(B * H); o.farbe.set(f.farbe); o.rau.set(f.rau);
  for (let y = 0; y < hoch; y++) for (let x = 0; x < B; x++) {
    const u = x / B, v = y / hoch, s = (y + f.H) * B + x, k = v + .03 * rauP(u * 5, v * 3, 5, 3, 7), fein = .5 + .5 * rauP(u * 12, k * 40, 12, 40, 3), grob = .5 + .5 * rauP(u * 5, k * 12, 5, 12, 5), w = klemme(.55 * fein + .6 * grob - .08);
    h[s] = w * 7; o.farbe.set(mischF(mischF(F.tief, F.mitte, klemme(w * 1.7)), F.hell, klemme((w - .55) * 2.4)), s * 3); o.rau[s] = misch(.8, .55, w);
  }
  normalen(o, h, y => (y < f.H ? [0, f.H, false] : [f.H, H, true])); o.norm.set(f.norm);
  return { felder: o, v: t => t * f.H / H, streifen: [f.H / H + 1.5 / H, 1 - 1.5 / H] };
}
