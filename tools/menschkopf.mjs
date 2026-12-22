/**
 * D772: Menschenkopf auf dem Grundnetz von MPFB (CC0), nach Messpunkten geformt. Saubere Vierecke um Augen, Nase und Mund statt der
 * Splitter der verringerten Studie. Studie und Grundnetz teilen dieselbe UV-Aufteilung: Darüber findet jede Ecke ihren alten Ort,
 * Hals, Gewichte, Porenrelief, Haar und Brauen wandern mit.
 * `formeKopf` rechnet in mm (x rechts, y hoch, z vorn, Ursprung zwischen den Hornhäuten), `baueKopf` liefert Meter mit vorn −z.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { homedir } from 'node:os';
import { join } from 'node:path';

const MPFB = process.env.MPFB ?? join(homedir(), 'Library/Application Support/Blender/5.2/extensions/user_default/mpfb/data');
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- Grundnetz und Formziele
function lade() {
  const V = [], T = [], F = [], FT = [], G = []; let g = '';
  for (const z of readFileSync(join(MPFB, '3dobjs/base.obj'), 'utf8').split('\n')) {
    const w = z.trim().split(/\s+/);
    if (w[0] === 'v') V.push(w.slice(1, 4).map(Number)); else if (w[0] === 'vt') T.push(w.slice(1, 3).map(Number)); else if (w[0] === 'g') g = w[1];
    else if (w[0] === 'f') { const e = w.slice(1).map(x => x.split('/').map(v => +v - 1)); F.push(e.map(x => x[0])); FT.push(e.map(x => x[1])); G.push(g); }
  }
  return { V, T, F, FT, G };
}
const puffer = new Map();
function ziel(name) {
  if (!puffer.has(name)) puffer.set(name, new Map(gunzipSync(readFileSync(join(MPFB, 'targets', name + '.target.gz'))).toString().split('\n').map(z => z.trim().split(/\s+/)).filter(w => w.length === 4 && w[0][0] !== '#').map(w => [+w[0], w.slice(1).map(Number)])));
  return puffer.get(name);
}
const namen = ordner => readdirSync(join(MPFB, 'targets', ordner)).filter(n => n.endsWith('.target.gz')).map(n => ordner + '/' + n.replace('.target.gz', ''));
const plus = (V, name, t) => { for (const [i, d] of ziel(name)) for (let k = 0; k < 3; k++) V[i][k] += t * d[k]; };

/** Messpunkte der Brachgängerin (G-150): [Ort im Grundnetz, Soll]. `null` lässt eine Achse frei, die andere Gesichtshälfte folgt gespiegelt. */
export const BRACHGAENGERIN = {
  alt: .55, geschlecht: 'female', kraft: 'averagemuscle', gewicht: 'averageweight', ohr: { y: 6, z: -8 }, lippenlinie: -70,
  punkte: {
    lidAussen: [[44, -1], [46.5, -1, null]], lidInnen: [[14.6, -4.6], [15.2, -4.8, null]], lidOben: [[31, 3.6], [31.5, 4.6, null]], lidUnten: [[31, -6.2], [31, -6.9, null]], lidOben2: [[23, 1.6], [23, 2.4, null]], lidOben3: [[39, 2.4], [40, 2.8, null]],
    fluegel: [[17, -38], [18, -42, null]], mundwinkel: [[25.5, -67.5], [25.5, -69.8, null]], amorbogen: [[5, -59.8], [5, -63, null]],
  },
  /** Mittellinie: y im Grundnetz → [y, z] im Zielbild; z aus dem Profil, umgerechnet auf den Massstab der Frontansicht (0,86). */
  mitte: {
    stirnOben: [66, [66, 5]], stirn: [53, [53, 10.5]], glabella: [19, [19, 18.6]], nasion: [1, [1, 17]], ruecken: [-15, [-16, 27.5]], spitze: [-31, [-34, 38.5]], subnasal: [-49.5, [-49, 21.5]],
    oberlippe: [-60.5, [-63.6, 22.5]], unterlippe: [-74, [-74, 19.5]], lippenrand: [-76.5, [-79.5, 16.5]], kinnfurche: [-84, [-86, 11.8]], kinn: [-97, [-99, 15.7]], kinnUnten: [-110, [-111, 3]],
  },
  /** Halbe Breiten der Umrisslinie von vorn, 5 % aufgeschlagen: Die Schläfen liegen rund 7 cm hinter der Hornhaut, die Kamera schätzungsweise 1,3 m davor. */
  breite: { 20: 65, 0: 66.5, '-20': 68, '-40': 65.5, '-60': 63, '-70': 61, '-80': 57.5, '-90': 51, '-100': 39.5 },
};
/** Erst Formziele (nichtnegative Ausgleichsrechnung, beide Hälften gekoppelt), dann der Rest als weiche Verformung. */
function passe(n, plan) {
  const P0 = n.P, s = n.massstab, sicht = [...new Set(n.koerper.flatMap(i => n.F[i]))].filter(i => P0[i][1] > -125 && P0[i][2] > -75), RUNDEN = 10, STEIF = 9, zeilen = [];
  const spiegel = i => { const p = P0[i]; let b = -1, d = 9e9; for (const j of sicht) { const q = Math.hypot(P0[j][0] + p[0], P0[j][1] - p[1], P0[j][2] - p[2]); if (q < d) { d = q; b = j; } } return b; };
  const finde = ([x, y]) => { let b = -1, d = 9e9; for (const i of sicht) { const p = P0[i]; if (p[2] < -25) continue; const q = Math.hypot(p[0] - x, p[1] - y) - .02 * p[2]; if (q < d) { d = q; b = i; } } return b; };
  for (const [nn, [o, z]] of Object.entries(plan.punkte)) { const i = finde(o), j = spiegel(i); z.forEach((v, k) => { if (v !== null) zeilen.push([i, k, v, 1.5, nn], [j, k, k ? v : -v, 1.5, nn]); }); }
  const mittig = sicht.filter(i => Math.abs(P0[i][0]) < .05 && P0[i][2] > -40), vorn = y => { let b = -1, w = 9e9; for (const i of mittig) { const p = P0[i], q = Math.abs(p[1] - y) - .12 * p[2]; if (q < w) { w = q; b = i; } } return b; };
  for (const [nn, [y, z]] of Object.entries(plan.mitte)) { const i = vorn(y); zeilen.push([i, 1, z[0], .8, nn], [i, 2, z[1], 1.2, nn]); }
  const alle = ['nose', 'chin', 'cheek', 'head', 'eyes', 'mouth', 'forehead', 'eyebrows'].flatMap(namen).filter(q => !/head-age|asym|septum|\/r-/.test(q));
  const basis = alle.map(q => ({ q, d: (/\/l-/.test(q) ? [q, q.replace('/l-', '/r-')] : [q]).map(ziel) })), wert = (b, i, k) => b.d.reduce((a, m) => a + (m.get(i)?.[k] ?? 0), 0) * s, w = new Float64Array(basis.length);
  const ohrlos = sicht.filter(i => P0[i][2] > -68 && P0[i][0] > 0); let P = P0.map(p => [...p]), Z;
  for (let r = 0; r < RUNDEN; r++) {
    Z = [...zeilen]; for (const [y, b] of Object.entries(plan.breite)) { let e = -1, m = -1; for (const i of ohrlos) { const p = P[i], v = p[0] - .9 * Math.max(0, Math.abs(p[1] - y) - 1.5); if (v > m) { m = v; e = i; } } Z.push([e, 0, b, .8, 'breite' + y], [spiegel(e), 0, -b, .8, 'breite' + y]); }
    const A = basis.map(b => Float64Array.from(Z, ([i, k, , g]) => g * wert(b, i, k))), rest = Float64Array.from(Z, ([i, k, v, g]) => g * (v - P0[i][k]));
    basis.forEach((_, j) => { if (w[j]) for (let q = 0; q < Z.length; q++) rest[q] -= w[j] * A[j][q]; });
    for (let u = 0; u < 60; u++) for (let j = 0; j < basis.length; j++) { let c = 0, m = STEIF; for (let q = 0; q < Z.length; q++) { c += A[j][q] * rest[q]; m += A[j][q] ** 2; } const neu = klemme((c + w[j] * (m - STEIF)) / m), dw = neu - w[j]; if (dw) { for (let q = 0; q < Z.length; q++) rest[q] -= dw * A[j][q]; w[j] = neu; } }
    P = P0.map(p => [...p]); basis.forEach((b, j) => { if (w[j] > 1e-4) for (const m of b.d) for (const [i, d] of m) for (let k = 0; k < 3; k++) P[i][k] += w[j] * d[k] * s; });
  }
  for (let r = 0; r < 4; r++) {
    const stoss = new Map(); for (const [i, k, v, , nn] of Z) { const o = stoss.get(i) ?? stoss.set(i, { p: [...P[i]], d: [0, 0, 0], r: nn.startsWith('breite') ? 13.2 : /lid/.test(nn) ? 3.6 : 7.8 }).get(i); o.d[k] = v - P[i][k]; }
    P = P.map(p => { let W = 1e-9, stark = 0; const d = [0, 0, 0]; for (const o of stoss.values()) { const g = Math.exp(-((p[0] - o.p[0]) ** 2 + (p[1] - o.p[1]) ** 2 + (p[2] - o.p[2]) ** 2) / (2 * o.r ** 2)); W += g; stark = Math.max(stark, g); for (let k = 0; k < 3; k++) d[k] += g * o.d[k]; } return p.map((v, k) => v + .8 * stark * d[k] / W); });
  }
  n.P = P.map(p => { const g = Math.exp(-(((p[1] + 24) / 40) ** 4) - (((p[2] + 88) / 32) ** 4)) * klemme((Math.abs(p[0]) - 45) / 20); return [p[0], p[1] + plan.ohr.y * g, p[2] + plan.ohr.z * g]; });
  n.rest = Math.max(...Z.map(([i, k, v]) => Math.abs(P[i][k] - v)));
}
/** Ecken, an denen zwei Bildinseln zusammenstossen: Lidkante (Gesicht/Lidtasche) und Lippenlinie (Gesicht/Mundhöhle). */
function saum(n) {
  const wo = u => u[0] > .63 && u[1] > .14 ? 'gesicht' : u[0] > .7 ? 'mund' : u[0] < .16 ? 'lid' : 'hals', an = new Map();
  for (const f of n.koerper) n.F[f].forEach((i, j) => (an.get(i) ?? an.set(i, new Set()).get(i)).add(wo(n.T[n.FT[f][j]])));
  const mit = (a, b) => [...an].filter(([, s]) => s.has(a) && s.has(b)).map(([i]) => i); n.insel = f => wo(n.T[n.FT[f][0]]);
  n.lidkante = mit('gesicht', 'lid'); n.lippen = mit('gesicht', 'mund'); assert(n.lidkante.length > 40 && n.lippen.length > 20, 'Säume im Grundnetz');
}
/** Beide Lippen treffen sich auf der Lippenlinie. Das Grundnetz lässt nach der Streckung einen Spalt. */
function schliesseMund(n, hoehe) {
  const P = n.P, ob = [], un = [], mitte = n.lippen.reduce((a, i) => a + P[i][1], 0) / n.lippen.length; for (const i of n.lippen) (P[i][1] > mitte ? ob : un).push(i);
  const wert = (l, x, k) => { let s = 0, w = 0; for (const i of l) { const q = Math.exp(-(((P[i][0] - x) / 2) ** 2)); s += q * P[i][k]; w += q; } return s / w; };
  const lippe = new Set(), nach = P.map(p => [...p]); for (let i = 0; i < P.length; i++) { const p = P[i]; if (p[1] < -50 && p[1] > -95 && Math.abs(p[0]) < 32 && p[2] > -25) lippe.add(i); }
  for (const i of lippe) { const p = P[i], x = p[0], a = wert(ob, x, 1), b = wert(un, x, 1), soll = hoehe + .8 * stufe(8, 25, Math.abs(x)) - .5 * Math.exp(-((x / 5) ** 2)), oben = Math.abs(p[1] - a) + (p[1] > (a + b) / 2 ? 0 : 1) < Math.abs(p[1] - b) + (p[1] > (a + b) / 2 ? 1 : 0), y = oben ? a : b, g = Math.exp(-(((p[1] - y) / 6) ** 2)) * stufe(31, 25, Math.abs(x)); nach[i][1] += g * (soll + (oben ? -.15 : .15) - y); }
  n.P = nach;
}
/** Kopfform für einen Plan. Ergebnis: `P` in mm, `koerper` die Flächennummern von Kopf, Hals und Ausschnitt. */
export function formeKopf(plan = BRACHGAENGERIN) {
  const n = lade(); for (const [a, t] of [['young', 1 - plan.alt], ['old', plan.alt]]) { plus(n.V, `macrodetails/caucasian-${plan.geschlecht}-${a}`, t); plus(n.V, `macrodetails/universal-${plan.geschlecht}-${a}-${plan.kraft}-${plan.gewicht}`, t); }
  const e = new Set(n.F.filter((_, i) => n.G[i] === 'joint-l-eye').flat()), L = [0, 0, 0]; for (const i of e) for (let k = 0; k < 3; k++) L[k] += n.V[i][k] / e.size;
  const s = n.massstab = 31 / Math.abs(L[0]); n.P = n.V.map(v => [v[0] * s, (v[1] - L[1]) * s, (v[2] - L[2] - .12) * s]);
  n.koerper = n.F.map((_, i) => i).filter(i => n.G[i] === 'body' && n.F[i].every(j => n.P[j][1] > -262 && Math.abs(n.P[j][0]) < 125));
  passe(n, plan); saum(n); schliesseMund(n, plan.lippenlinie); return n;
}

// ---- Unterteilung nach Catmull und Clark. Alte Ecken behalten ihre Nummer, dann folgen Kanten- und Flächenmitten.
function teile(F, X, weich = true) {
  const d = X[0].length, K = new Map(), sl = (a, b) => a < b ? a * 1e6 + b : b * 1e6 + a, mitte = F.map(q => Array.from({ length: d }, (_, k) => q.reduce((s, i) => s + X[i][k], 0) / q.length));
  F.forEach((q, f) => q.forEach((a, j) => { const b = q[(j + 1) % q.length], k = sl(a, b); (K.get(k) ?? K.set(k, { a, b, f: [] }).get(k)).f.push(f); }));
  const aus = X.map(p => [...p]), kid = new Map(), grad = new Map(), an = i => grad.get(i) ?? grad.set(i, { r: [], e: [], f: [] }).get(i);
  F.forEach((q, f) => q.forEach(i => an(i).f.push(f)));
  for (const [k, e] of K) {
    an(e.a).e.push(e); an(e.b).e.push(e); if (e.f.length === 1) { an(e.a).r.push(e.b); an(e.b).r.push(e.a); }
    kid.set(k, aus.length); aus.push(X[e.a].map((v, j) => weich && e.f.length === 2 ? (v + X[e.b][j] + mitte[e.f[0]][j] + mitte[e.f[1]][j]) / 4 : (v + X[e.b][j]) / 2));
  }
  if (weich) for (const [i, g] of grad) {
    const p = X[i], n = g.f.length; if (g.r.length) { if (g.r.length === 2) aus[i] = p.map((v, j) => .75 * v + .125 * (X[g.r[0]][j] + X[g.r[1]][j])); continue; }
    aus[i] = p.map((v, j) => (g.f.reduce((s, f) => s + mitte[f][j], 0) / n + 2 * g.e.reduce((s, e) => s + (X[e.a][j] + X[e.b][j]) / 2, 0) / g.e.length + (n - 3) * v) / n);
  }
  const ab = aus.length; aus.push(...mitte); const kante = (a, b) => kid.get(sl(a, b)), neu = F.flatMap((q, f) => q.map((a, j) => [a, kante(a, q[(j + 1) % q.length]), ab + f, kante(q[(j + q.length - 1) % q.length], a)]));
  return { X: aus, F: neu, kante, ab };
}
const eckennormalen = (F, P) => { const N = P.map(() => [0, 0, 0]); for (const q of F) { const n = kreuz(sub(P[q[2]], P[q[0]]), sub(P[q[3]], P[q[1]])); for (const i of q) for (let k = 0; k < 3; k++) N[i][k] += n[k]; } return N; };

/** Kugel, auf der die Lidkanten liegen: kleinste Quadrate, Mitte seitlich fest. */
function augapfel(n, seite) {
  const r = n.lidkante.map(i => n.P[i]).filter(p => p[0] * seite > 0), cx = 31 * seite; let best = [9e9];
  for (let z = -18; z <= -8; z += .25) for (let y = -3; y <= 2; y += .5) { const d = r.map(p => Math.hypot(p[0] - cx, p[1] - y, p[2] - z)), m = d.reduce((a, b) => a + b, 0) / d.length, v = d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length + .15 * (m - 12.6) ** 2; if (v < best[0]) best = [v, [cx, y, z], m]; }
  return { mitte: best[1], radius: best[2] - .5, streuung: Math.sqrt(best[0]) };
}
/** Weitere Formen im Kopfnetz neben `Lidschluss`: Blick (Ausschlag `BLICK` Grad) und Ausdrücke aus den Mimikzielen von MPFB, Anteile je Ziel. */
export const MIMIK = ['BlickSeite', 'BlickHoch', 'Laecheln', 'Ernst', 'Sorge'], BLICK = 12;
const AUSDRUCK = {
  Laecheln: { 'mouth-corner-puller': .5, 'eye-left-slit': .18, 'eye-right-slit': .18 },
  Ernst: { 'eyebrows-left-down': .6, 'eyebrows-right-down': .6, 'mouth-compression': .3, 'eye-left-slit': .15, 'eye-right-slit': .15 },
  Sorge: { 'eyebrows-left-inner-up': .7, 'eyebrows-right-inner-up': .7, 'mouth-depression': .25 },
};
export const SPIELORT = p => [-p[0] / 1000, 1.6524 + p[1] / 1000, -.076 - p[2] / 1000];

/** Findet zu einer UV-Stelle Ort und Gewichte im alten Netz gleicher Aufteilung. */
function nachUv(alt) {
  const R = 160, gitter = new Map(); for (let t = 0; t < alt.idx.length; t += 3) { const u = [0, 1, 2].map(k => [alt.uv[2 * alt.idx[t + k]], alt.uv[2 * alt.idx[t + k] + 1]]), lo = [0, 1].map(k => Math.floor(R * Math.min(...u.map(v => v[k])))), hi = [0, 1].map(k => Math.floor(R * Math.max(...u.map(v => v[k])))); if (hi[0] - lo[0] > 20 || hi[1] - lo[1] > 20) continue; for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) (gitter.get(x * 1000 + y) ?? gitter.set(x * 1000 + y, []).get(x * 1000 + y)).push(t); }
  return ([u, v]) => {
    let best = null; const X = Math.floor(u * R), Y = Math.floor(v * R); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of gitter.get((X + i) * 1000 + Y + j) ?? []) {
      const e = [0, 1, 2].map(k => alt.idx[t + k]), [a, b, c] = e.map(q => [alt.uv[2 * q], alt.uv[2 * q + 1]]), D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-14) continue;
      const p = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / D, q = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / D, fehl = Math.max(0, -p, -q, p + q - 1); if (!best || fehl < best.fehl) best = { fehl, e, w: [1 - p - q, p, q] }; if (!fehl) return best;
    }
    return best && best.fehl < 1.5 ? best : null;
  };
}

/**
 * Baut den Kopf an die Stelle des alten. `alt` ist das Kopfnetz der Studie (Meter, vorn −z).
 * `verschiebe(p)` trägt Haar und Brauen der Studie auf den neuen Kopf.
 */
export function baueKopf(alt, plan = BRACHGAENGERIN) {
  const n = formeKopf(plan), suche = nachUv(alt), uv = i => [n.T[i][0], 1 - n.T[i][1]], altort = b => [0, 1, 2].map(k => b.e.reduce((s, e, j) => s + b.w[j] * alt.pos[3 * e + k], 0));
  // Je Ecke der alte Ort über die UV; unterhalb des Kiefers geht der neue Hals in den alten über, an dem Jacke und Kapuze sitzen.
  const uvVon = new Map(); for (const f of n.koerper) n.F[f].forEach((i, j) => { if (!uvVon.has(i) || n.insel(f) === 'gesicht') uvVon.set(i, uv(n.FT[f][j])); });
  const P = n.P.map(SPIELORT), daheim = new Map(); let ohne = 0;
  for (const [i, u] of uvVon) { const b = suche(u); if (!b) { ohne++; continue; } const q = altort(b), hinten = stufe(-20, -70, n.P[i][2]); daheim.set(i, { q, b }); const w = stufe(1.548 + .02 * hinten, 1.512, P[i][1]); P[i] = P[i].map((v, k) => v + w * (q[k] - v)); }
  assert(ohne < 20, 'Ecken ohne Gegenstück in der Studie: ' + ohne);
  const augen = [-1, 1].map(s => augapfel(n, s)), zuPlan = P.map(p => [...p]);
  // Lidschluss aus den Ausdruckszielen, danach auf die Kugel gelegt: Ein geschlossenes Lid liegt dem Auge an.
  const lidweg = new Map(); for (const s of ['left', 'right']) for (const [i, d] of ziel(`expression/units/caucasian/eye-${s}-closure`)) lidweg.set(i, d.map(v => v * n.massstab));
  const kugel = (p, luft) => { for (const a of augen) { const d = sub(p, a.mitte), l = laenge(d); if (l < a.radius + luft && d[2] > -4) return a.mitte.map((v, k) => v + d[k] / l * (a.radius + luft)); } return p; };
  const RUHE = .1; // Ruhelage: Das Oberlid deckt den oberen Rand der Iris, sonst starrt die Figur.
  for (const [i, d] of lidweg) { const zu = kugel(n.P[i].map((v, k) => v + d[k]), .45), off = kugel(n.P[i].map((v, k) => v + RUHE * d[k]), .3), w = SPIELORT(off).map((v, k) => v - SPIELORT(n.P[i])[k]); if (!uvVon.has(i)) continue; P[i] = P[i].map((v, k) => v + w[k]); zuPlan[i] = SPIELORT(zu); }
  const formen = MIMIK.map(name => { const X = P.map(p => [...p]); if (name === 'BlickHoch') for (const i of lidweg.keys()) X[i] = X[i].map((v, k) => v - .25 * (zuPlan[i][k] - v)); // Das Oberlid folgt dem Blick.
    for (const [z, t] of Object.entries(AUSDRUCK[name] ?? {})) for (const [i, d] of ziel('expression/units/caucasian/' + z)) { const w = t * n.massstab / 1000; X[i][0] -= w * d[0]; X[i][1] += w * d[1]; X[i][2] -= w * d[2]; } return X; });
  // Unnötiges fällt weg: tiefe Lidtaschen und die Mundhöhle hinter den Lippen.
  const lippenZ = Math.min(...n.lippen.map(i => n.P[i][2])), flaechen = n.koerper.filter(f => { const z = Math.min(...n.F[f].map(i => n.P[i][2])), art = n.insel(f); return art === 'lid' ? n.F[f].some(i => n.lidkante.some(j => laenge(sub(n.P[i], n.P[j])) < 2.4)) : art === 'mund' ? z > lippenZ - 3 : !n.F[f].every(i => { const [, y, t] = n.P[i]; return y > 88 || t < -95 && y > 5; }); }); // Scheitel und Hinterkopf liegen unter der Haarkappe
  const F = flaechen.map(f => n.F[f]), FU = flaechen.map(f => n.FT[f]), U = n.T.map((_, i) => uv(i)), a1 = teile(F, P), z1 = teile(F, zuPlan), u1 = teile(FU, U, false), a2 = teile(a1.F, a1.X), z2 = teile(z1.F, z1.X), N = eckennormalen(a2.F, a2.X), NZ = eckennormalen(z2.F, z2.X), F2 = formen.map(X => { const a = teile(F, X), b = teile(a.F, a.X); return { X: b.X, N: eckennormalen(b.F, b.X) }; });
  // Fein nur, wo die Kante es braucht: sichtbares Gesicht und Ohr mit Kanten über 3 mm.
  const fein = flaechen.map((f, q) => { const p = n.F[f].map(i => n.P[i]), m = [0, 1, 2].map(k => p.reduce((s, v) => s + v[k] / 4, 0)), kante = Math.max(...p.map((v, j) => laenge(sub(v, p[(j + 1) % 4])))); return n.insel(f) === 'gesicht' && m[2] > -62 && m[1] < 74 && m[1] > -122 && kante > (Math.abs(m[0]) < 34 && m[1] > -95 && m[1] < 26 ? 3.2 : 5.4); });
  const kantenfein = new Set(); F.forEach((q, f) => { if (fein[f]) q.forEach((a, j) => kantenfein.add(a1.kante(a, q[(j + 1) % 4]))); });
  const aus = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [], lid: [], lidn: [], mimik: [], mimikn: [] }, merk = new Map(), gewicht = i => daheim.get(i)?.b;
  const quelle = new Map(); F.forEach(q => q.forEach(i => quelle.set(i, [i]))); F.forEach((q, f) => { q.forEach((a, j) => quelle.set(a1.kante(a, q[(j + 1) % 4]), [a, q[(j + 1) % 4]])); quelle.set(a1.ab + f, q); });
  const ecke = (i, u) => {
    const s = i + '/' + u; if (merk.has(s)) return merk.get(s); const nr = aus.pos.length / 3; merk.set(s, nr);
    const p = a2.X[i], z = z2.X[i], no = eins(N[i]), nz = eins(NZ[i]), g = new Map(); aus.pos.push(...p); aus.nor.push(...no); aus.uv.push(...u1.X[u]); aus.far.push(1, 1, 1); aus.lid.push(...sub(z, p)); aus.lidn.push(...sub(nz, no)); for (const f of F2) { aus.mimik.push(...sub(f.X[i], p)); aus.mimikn.push(...sub(eins(f.N[i]), no)); }
    for (const q of quelle.get(i)) { const b = gewicht(q); if (!b) continue; b.e.forEach((e, j) => { for (let k = 0; k < 4; k++) g.set(alt.gel[4 * e + k], (g.get(alt.gel[4 * e + k]) ?? 0) + Math.max(0, b.w[j]) * alt.gew[4 * e + k]); }); }
    const v = [...g].sort((a, b) => b[1] - a[1]).slice(0, 4), su = v.reduce((a, b) => a + b[1], 0); assert(su > 0, 'Ecke ohne Gewicht'); for (let k = 0; k < 4; k++) { aus.gel.push(v[k]?.[0] ?? 0); aus.gew.push((v[k]?.[1] ?? 0) / su); } return nr;
  };
  F.forEach((q, f) => {
    const w = FU[f], m = [a1.ab + f, u1.ab + f]; if (fein[f]) { q.forEach((a, j) => { const v = (j + 3) % 4, k1 = [a1.kante(a, q[(j + 1) % 4]), u1.kante(w[j], w[(j + 1) % 4])], k0 = [a1.kante(q[v], a), u1.kante(w[v], w[j])], e = [ecke(a, w[j]), ecke(...k1), ecke(...m), ecke(...k0)]; aus.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]); }); return; }
    const ring = []; q.forEach((a, j) => { ring.push(ecke(a, w[j])); const k = a1.kante(a, q[(j + 1) % 4]); if (kantenfein.has(k)) ring.push(ecke(k, u1.kante(w[j], w[(j + 1) % 4]))); });
    if (ring.length === 4) aus.idx.push(ring[0], ring[1], ring[2], ring[0], ring[2], ring[3]); else { const c = ecke(...m); ring.forEach((a, j) => aus.idx.push(c, a, ring[(j + 1) % ring.length])); }
  });
  // Verschiebung alter Punkte: gewichtetes Mittel über die nächsten Ecken des alten Kopfs, am Hals null.
  const paare = [...daheim].filter(([i]) => n.P[i][1] > -150).map(([i, { q }]) => ({ q, d: sub(a2.X[i], q), z: [z2, ...F2].flatMap(f => sub(f.X[i], a2.X[i])) }));
  const ZELLE = .008, zelle = v => Math.floor(v / ZELLE) + 256, gitter = new Map(); for (const o of paare) { const k = (zelle(o.q[0]) * 512 + zelle(o.q[1])) * 512 + zelle(o.q[2]); (gitter.get(k) ?? gitter.set(k, []).get(k)).push(o); }
  const verschiebe = p => {
    const nah = [], nimm = o => { const d = Math.hypot(o.q[0] - p[0], o.q[1] - p[1], o.q[2] - p[2]); if (nah.length < 8 || d < nah[nah.length - 1][0]) { let i = nah.length; while (i && nah[i - 1][0] > d) i--; nah.splice(i, 0, [d, o]); if (nah.length > 8) nah.pop(); } }, g = p.map(zelle);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const o of gitter.get(((g[0] + a) * 512 + g[1] + b) * 512 + g[2] + c) ?? []) nimm(o);
    if (nah.length < 8 || nah[7][0] > ZELLE) { nah.length = 0; paare.forEach(nimm); } // weit vom Kopf oder Rand der Zelle: alle prüfen
    let W = 0; const d = [0, 0, 0], z = new Array(3 + 3 * MIMIK.length).fill(0), r = nah[0][0] + .0015; for (const [l, o] of nah) { const g = Math.exp(-((l / r) ** 2)); W += g; for (let k = 0; k < 3; k++) d[k] += g * o.d[k]; for (let k = 0; k < z.length; k++) z[k] += g * o.z[k]; } const m = z.map(v => v / W); return { ort: p.map((v, k) => v + d[k] / W), lid: m.slice(0, 3), mimik: m.slice(3) }; };
  return { netz: aus, augen: augen.map(a => ({ mitte: SPIELORT(a.mitte), radius: a.radius / 1000, streuung: a.streuung })), verschiebe, plan: n, lidkante: n.lidkante.map(i => ({ i, p: a2.X[i], zu: z2.X[i] })), rest: n.rest };
}

/**
 * Beide Augäpfel als Netz: vordere Kugelschale mit vorgewölbter Hornhaut, dazu der Tränenfilm auf der Unterlidkante. UV 0 … 1 deckt `2 · halb` mm um die Pupille,
 * der Tränenfilm liest den Punkt `nass`. `gelenk` ist das Gewicht des Kopfs.
 */
const drehe = ([x, y, z], seite, hoch) => { const a = seite * Math.PI / 180, b = hoch * Math.PI / 180, z1 = z * Math.cos(b) + y * Math.sin(b), y1 = y * Math.cos(b) - z * Math.sin(b); return [x * Math.cos(a) + z1 * Math.sin(a), y1, z1 * Math.cos(a) - x * Math.sin(a)]; };
export function baueAugen(kopf, gelenk, { halb = 13, nass = [.02, .02] } = {}) {
  const aus = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [], lid: [], lidn: [], mimik: [], mimikn: [] }, leer = new Array(3 * MIMIK.length).fill(0), setze = (p, n, uv, lid = [0, 0, 0], mimik = leer, mimikn = leer) => { aus.mimik.push(...mimik); aus.mimikn.push(...mimikn); aus.pos.push(...p); aus.nor.push(...n); aus.uv.push(...uv); aus.far.push(1, 1, 1); aus.gel.push(gelenk, 0, 0, 0); aus.gew.push(1, 0, 0, 0); aus.lid.push(...lid); aus.lidn.push(0, 0, 0); return aus.pos.length / 3 - 1; };
  for (const a of kopf.augen) {
    const R = a.radius, RINGE = [0, .08, .16, .24, .32, .4, .46, .52, .6, .72, .9, 1.12, 1.35], SEG = 24, rand = .0061, H = Math.sqrt(R * R - rand * rand), r0 = .0081, z0 = H - Math.sqrt(r0 * r0 - rand * rand), ab = aus.pos.length / 3;
    // Hornhaut: engere Kugel (8,1 mm) durch den Rand der Iris, weich in die Lederhaut überführt.
    const profil = w => { const x = R * Math.sin(w), z = R * Math.cos(w), t = stufe(rand + .0007, rand - .0009, x), zc = z0 + Math.sqrt(Math.max(0, r0 * r0 - x * x)); return [x, z + t * (zc - z)]; };
    RINGE.forEach((w, i) => { const [x, z] = profil(w), [x1, z1] = profil(w + .004), [x2, z2] = profil(Math.max(0, w - .004)), n = eins([-(z1 - z2), x1 - x2]); for (let j = 0; j <= SEG; j++) { const v = j / SEG * 2 * Math.PI, c = Math.cos(v), s = Math.sin(v); const o = [-x * c, x * s, -z], no = [-n[0] * c, n[0] * s, -n[1]], weg = q => [...sub(drehe(q, BLICK, 0), q), ...sub(drehe(q, 0, BLICK), q), ...leer.slice(6)]; setze(o.map((v, k) => v + a.mitte[k]), no, [.5 + x * c * 1000 / (2 * halb), .5 - x * s * 1000 / (2 * halb)], undefined, weg(o), weg(no)); if (i && j) { const q = ab + i * (SEG + 1) + j, o = q - SEG - 1; if (i > 1) aus.idx.push(q, o, o - 1); aus.idx.push(q, o - 1, q - 1); } } });
    // Tränenfilm: schmales Band zwischen Unterlidkante und Augapfel, nach aussen gewölbt.
    const lid = kopf.lidkante.filter(l => (l.p[0] - a.mitte[0]) * 1 < .02 && Math.abs(l.p[0] - a.mitte[0]) < .02), mitteY = p => p[1] < a.mitte[1] - .0012, unten = lid.filter(l => mitteY(l.p) && Math.abs(l.p[0] - a.mitte[0]) < .0125).sort((x, y) => x.p[0] - y.p[0]); let vor = -1;
    unten.forEach((l, q) => { const d = sub(l.p, a.mitte), hoch = eins([d[0], d[1] + .0011, d[2]]), auf = a.mitte.map((v, k) => v + hoch[k] * (R + .00012)), vorn = l.p.map((v, k) => v + (k === 2 ? -.00005 : 0)), n = eins([d[0] * .4, .0052, d[2]]), breit = stufe(0, 2, Math.min(q, unten.length - 1 - q)), oben = auf.map((v, k) => vorn[k] + breit * (v - vorn[k])), i = setze(vorn, eins([d[0], .002, d[2]]), nass, sub(l.zu, l.p)); setze(oben, n, nass); if (vor >= 0) aus.idx.push(vor, i, i + 1, vor, i + 1, vor + 1); vor = i; });
    assert(unten.length > 8, 'Unterlid ohne Kante');
  }
  return aus;
}
