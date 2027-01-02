/**
 * BRACHLAND — Stoff fallen lassen, ohne Blender (D923)
 *
 *   node tools/stofffall.mjs foerster [blender]    D1575, bewegter Körper und Nähte
 *   node tools/stofffall.mjs <ordner> [sekunden=2]
 *
 * Liest, was `kleidbau.mjs vor` schreibt (Körper und Teile in der Standhaltung, Schnitt, Halt), und schreibt je Teil
 * `<teil>-aus.f32` wie `kleidbau.py`. Lagegebundene Rechnung (XPBD): Fäden, Schräge und Biegung auf zwei Weiten, Schwerkraft,
 * Reibung am Körper. Die Teile fallen nacheinander, jedes liegt auf den fertigen darunter.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { teile } from './menschkopf.mjs';

const [ordner, ...rest] = process.argv.slice(2), wahl = Object.fromEntries(rest.map(r => r.split('=')));
/** Nachgiebigkeit in m/N je Faden: Zug, Druck, Schräge, Biegung nah und weit. Gewicht kg/m². `dick`: Abstand zur Lage darunter.
 * `imStand`: Zugeschnitten für hängende Arme statt für die T-Haltung, mit dieser Zugabe.
 * `fein`: Zweiter Gang auf vierfach geteilten Flächen, das Tuch dabei um `laenge` länger: Es wirft Falten, die das grobe Netz nicht tragen kann. */
export const STOFF = {
  feldjacke: { masse: .52, zug: 2e-6, druck: 2e-4, schraeg: 6e-4, bieg: 4e-3, biegweit: 3e-3, reib: .35, dick: .006, imStand: 1.02, fein: { laenge: 1.015, druck: 3e-5, bieg: 4e-3, biegweit: 3e-2, dauer: .6, selbst: .005 } },
  schultertuch: { masse: .4, zug: 2e-6, druck: 6e-4, schraeg: 2e-3, bieg: .03, biegweit: .1, reib: .3, dick: .007, imStand: 1.03, fein: { laenge: 1.03, druck: 3e-5, bieg: 4e-3, biegweit: 2e-2, dauer: .5 } },
  kapuze: { masse: .45, zug: 2e-6, druck: 2e-3, schraeg: 6e-3, bieg: .05, biegweit: .3, reib: .3, dick: .009, selbst: .008, imStand: 1.05, fein: { laenge: 1.12, druck: 1e-5, bieg: 3e-3, biegweit: 1e-2, dauer: .8, selbst: .006 } },
};
for (const [k, v] of Object.entries(wahl)) if (STOFF[k]) Object.assign(STOFF[k], JSON.parse(v)); // Für Versuche: feldjacke={"zwickel":.1}
const SEK = Number(wahl.sekunden ?? 2), SCHRITT = 1 / 600, GEWICHT = 9.81;
const lies = n => { const info = JSON.parse(readFileSync(join(ordner, n + '.json'))), b = readFileSync(join(ordner, n + '.f32')), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4); return { info, P: Float64Array.from(a.subarray(a.length - info.z * 3)) }; };

function normalen(F, P) {
  const N = new Float64Array(P.length);
  for (const q of F) { const [a, b, c, d = q[0]] = q, u = [0, 1, 2].map(k => P[3 * c + k] - P[3 * a + k]), v = [0, 1, 2].map(k => P[3 * (q.length > 3 ? d : c) + k] - P[3 * b + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of q) for (let k = 0; k < 3; k++) N[3 * i + k] += n[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
/** Grund, auf dem ein Teil liegt: verdichtete Punkte mit Normale in einem Gitter. */
export class Grund {
  constructor(zelle = .025) { this.zelle = zelle; this.gitter = new Map(); this.p = []; this.n = []; }
  key(x, y, z) { const c = this.zelle; return (Math.floor(x / c) + 512) * 1048576 + (Math.floor(y / c) + 512) * 1024 + Math.floor(z / c) + 512; }
  dazu(F, P) {
    const N = normalen(F, P), setze = (p, n) => { const i = this.p.length / 3, k = this.key(...p); this.p.push(...p); this.n.push(...n); if (!this.gitter.has(k)) this.gitter.set(k, []); this.gitter.get(k).push(i); };
    for (const q of F) { const m = q.length, mitte = [0, 1, 2].map(k => q.reduce((s, i) => s + P[3 * i + k], 0) / m), nm = [0, 1, 2].map(k => q.reduce((s, i) => s + N[3 * i + k], 0) / m), l = Math.hypot(...nm) || 1; setze(mitte, nm.map(v => v / l)); }
    for (let i = 0; i < P.length; i += 3) setze([P[i], P[i + 1], P[i + 2]], [N[i], N[i + 1], N[i + 2]]);
  }
  /** Nächste Stelle als Ebene: gewichteter Ort und Normale der nahen Punkte. Schreibt in `aus` ab 6·i, sonst NaN. */
  ebene(x, y, z, aus, o) {
    const c = this.zelle; let s = 0; const e = [0, 0, 0, 0, 0, 0]; let best = 1e9;
    const nah = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { const l = this.gitter.get(this.key(x + a * c, y + b * c, z + d * c)); if (l) for (const i of l) { const w = (this.p[3 * i] - x) ** 2 + (this.p[3 * i + 1] - y) ** 2 + (this.p[3 * i + 2] - z) ** 2; nah.push(i, w); if (w < best) best = w; } }
    if (!nah.length) { aus[o] = NaN; return; }
    const br = Math.max(best, 4e-5); for (let j = 0; j < nah.length; j += 2) { const w = Math.exp(-(nah[j + 1] - best) / br); if (w < .01) continue; const i = nah[j]; s += w; for (let k = 0; k < 3; k++) { e[k] += w * this.p[3 * i + k]; e[3 + k] += w * this.n[3 * i + k]; } }
    const l = Math.hypot(e[3], e[4], e[5]) || 1; for (let k = 0; k < 3; k++) { aus[o + k] = e[k] / s; aus[o + 3 + k] = e[3 + k] / l; }
  }
}
export function faeden(F, R, z, flach) {
  const kante = new Map(), nachbar = Array.from({ length: z }, () => new Set()), feind = Array.from({ length: z }, () => new Set()), zug = [], schraeg = [], bieg = [], weit = [], l = (a, b) => Math.hypot(R[a][0] - R[b][0], R[a][1] - R[b][1], R[a][2] - R[b][2]);
  for (const q of F) { q.forEach((a, j) => { const b = q[(j + 1) % q.length]; if (a === b) return; nachbar[a].add(b); nachbar[b].add(a); kante.set(a < b ? a * 1e6 + b : b * 1e6 + a, [a, b]); }); if (q.length === 4) { schraeg.push([q[0], q[2]], [q[1], q[3]]); feind[q[0]].add(q[2]); feind[q[2]].add(q[0]); feind[q[1]].add(q[3]); feind[q[3]].add(q[1]); } }
  zug.push(...kante.values());
  // Gegenüber: der Nachbar, der mit dem Ausgang kein Viereck teilt. Zweimal weitergegangen ergibt die weite Biegung.
  const gegen = (von, durch) => { let b = -1, best = -.6; for (const n of nachbar[durch]) { if (n === von || feind[von].has(n) || nachbar[von].has(n)) continue; const u = [0, 1, 2].map(k => R[durch][k] - R[von][k]), v = [0, 1, 2].map(k => R[n][k] - R[durch][k]), c = -(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1); if (-c > -best && -c > (b < 0 ? .3 : -best)) { best = c; b = n; } } return b; };
  for (let a = 0; a < z; a++) for (const m of nachbar[a]) { const c = gegen(a, m); if (c < 0) continue; if (a < c) bieg.push([a, c]); let v = m, w = c, laenge = 2; while (laenge < 5) { const n = gegen(v, w); if (n < 0) break; v = w; w = n; laenge++; } if (laenge === 5 && a < w) weit.push([a, w]); }
  const packe = (liste, bogen) => { const I = new Uint32Array(liste.length * 2), L = new Float64Array(liste.length); liste.forEach(([a, b], i) => { I[2 * i] = a; I[2 * i + 1] = b; L[i] = l(a, b) * bogen; if (flach) L[i] = Math.max(L[i], .75 * Math.hypot(...[0, 1, 2].map(k => flach[a][k] - flach[b][k]))); }); return { I, L }; };
  // Reihenfolge mischen, sonst zieht der Löser in eine Richtung.
  const mische = f => { let s = 7; for (let i = f.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [f[i], f[j]] = [f[j], f[i]]; } return f; };
  return { zug: packe(mische(zug), 1), schraeg: packe(mische(schraeg), 1), bieg: packe(mische(bieg), 1), weit: packe(mische(weit), 1), nachbar };
}
export function falle(name, teil, grund, s = STOFF[name], sek = SEK) {
  const { info: { F, schnitt, halt, z }, P } = teil, f = faeden(F, s.imStand ? Array.from({ length: z }, (_, i) => [0, 1, 2].map(k => P[3 * i + k] * s.imStand)) : schnitt, z, s.imStand && schnitt), start = Float64Array.from(P), V = new Float64Array(P.length), A = new Float64Array(P.length), E = new Float64Array(6 * z).fill(NaN), W = new Float64Array(z);
  let flaeche = 0; for (const q of F) { const [a, b, c, d = q[2]] = q.map(i => schnitt[i]), u = [0, 1, 2].map(k => c[k] - a[k]), v = [0, 1, 2].map(k => d[k] - b[k]); flaeche += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; }
  const m = s.masse * flaeche / z; for (let i = 0; i < z; i++) W[i] = halt[i] > .95 ? 0 : 1 / m;
  const n = Math.round(sek / SCHRITT), h2 = SCHRITT ** 2, zieh = ({ I, L }, an, ab) => { for (let i = 0; i < L.length; i++) { const a = 3 * I[2 * i], b = 3 * I[2 * i + 1], wa = W[I[2 * i]], wb = W[I[2 * i + 1]], w = wa + wb; if (!w) continue; const x = P[a] - P[b], y = P[a + 1] - P[b + 1], q = P[a + 2] - P[b + 2], l = Math.sqrt(x * x + y * y + q * q) || 1e-9, c = l - L[i], k = c / (w + (c > 0 ? an : ab) / h2) / l; P[a] -= wa * k * x; P[a + 1] -= wa * k * y; P[a + 2] -= wa * k * q; P[b] += wb * k * x; P[b + 1] += wb * k * y; P[b + 2] += wb * k * q; } };
  for (let t = 0; t < n; t++) {
    const ruhe = t > n * .7 ? .985 : .9985;
    for (let i = 0; i < z; i++) if (W[i]) for (let k = 0; k < 3; k++) { const o = 3 * i + k; if (k === 1) V[o] -= GEWICHT * SCHRITT; V[o] *= ruhe; A[o] = P[o]; P[o] += V[o] * SCHRITT; } else for (let k = 0; k < 3; k++) A[3 * i + k] = P[3 * i + k];
    zieh(f.zug, s.zug, s.druck); zieh(f.schraeg, s.schraeg, s.schraeg); zieh(f.bieg, 1, s.bieg); zieh(f.weit, 1, s.biegweit);
    for (let i = 0; i < z; i++) { const g = halt[i]; if (g > .01 && W[i]) for (let k = 0; k < 3; k++) P[3 * i + k] += (start[3 * i + k] - P[3 * i + k]) * g * .05; }
    if (t % 5 === 0) for (let i = 0; i < z; i++) if (W[i]) grund.ebene(P[3 * i], P[3 * i + 1], P[3 * i + 2], E, 6 * i);
    if (s.selbst && t % 5 === 0) selbst(P, W, z, schnitt, s.selbst);
    for (let i = 0; i < z; i++) { const e = 6 * i, o = 3 * i; if (!W[i] || !(E[e] === E[e])) continue; const d = (P[o] - E[e]) * E[e + 3] + (P[o + 1] - E[e + 1]) * E[e + 4] + (P[o + 2] - E[e + 2]) * E[e + 5] - s.dick; if (d >= 0) continue;
      const tief = Math.min(-d, .004); for (let k = 0; k < 3; k++) P[o + k] += tief * E[e + 3 + k];
      // Reibung: der Weg längs der Fläche schrumpft um höchstens `reib` mal Eindringtiefe.
      let vx = P[o] - A[o], vy = P[o + 1] - A[o + 1], vz = P[o + 2] - A[o + 2]; const vn = vx * E[e + 3] + vy * E[e + 4] + vz * E[e + 5]; vx -= vn * E[e + 3]; vy -= vn * E[e + 4]; vz -= vn * E[e + 5]; const v = Math.hypot(vx, vy, vz), r = v ? Math.min(1, s.reib * tief / v) : 0; P[o] -= r * vx; P[o + 1] -= r * vy; P[o + 2] -= r * vz; }
    for (let o = 0; o < P.length; o++) { V[o] = (P[o] - A[o]) / SCHRITT; if (V[o] > 3) V[o] = 3; else if (V[o] < -3) V[o] = -3; }
  }
  let lo = 9, hi = -9, v = 0, dehn = 0, wo = 0; for (let i = 0; i < z; i++) { lo = Math.min(lo, P[3 * i + 1]); hi = Math.max(hi, P[3 * i + 1]); v += Math.hypot(V[3 * i], V[3 * i + 1], V[3 * i + 2]) / z; } f.zug.L.forEach((l, i) => { const a = 3 * f.zug.I[2 * i], b = 3 * f.zug.I[2 * i + 1]; const d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / l; if (d > dehn) { dehn = d; wo = a; } });
  console.log(`${name}: ${z} Ecken, Fäden ${f.zug.L.length}/${f.schraeg.L.length}/${f.bieg.L.length}/${f.weit.L.length}, Höhe ${lo.toFixed(3)}..${hi.toFixed(3)}, Restbewegung ${(v * 100).toFixed(1)} cm/s, grösste Dehnung ${dehn.toFixed(2)} bei ${[0, 1, 2].map(k => P[wo + k].toFixed(2))}`);
  return P;
}
/** Lagen desselben Teils auseinanderhalten: Punkte, die im Schnitt weit weg sind, kommen sich nicht näher als `r`. */
function selbst(P, W, z, R, r) {
  const g = new Map(), key = (a, b, c) => (a + 2048) * 16777216 + (b + 2048) * 4096 + c + 2048, c = i => [0, 1, 2].map(k => Math.floor(P[3 * i + k] / r));
  for (let i = 0; i < z; i++) { const k = key(...c(i)); if (!g.has(k)) g.set(k, []); g.get(k).push(i); }
  for (let i = 0; i < z; i++) { const [a, b, d] = c(i); for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let w = -1; w <= 1; w++) for (const j of g.get(key(a + x, b + y, d + w)) ?? []) { if (j <= i || !(W[i] + W[j])) continue; const u = P[3 * i] - P[3 * j], v = P[3 * i + 1] - P[3 * j + 1], q = P[3 * i + 2] - P[3 * j + 2], l = Math.hypot(u, v, q); if (l >= r || l < 1e-7 || Math.hypot(R[i][0] - R[j][0], R[i][1] - R[j][1], R[i][2] - R[j][2]) < 2.2 * r) continue; const k = (r - l) / l * .5 / (W[i] + W[j]); for (const [e, n] of [[0, u], [1, v], [2, q]]) { P[3 * i + e] += W[i] * k * n; P[3 * j + e] -= W[j] * k * n; } } }
}
if (process.argv[1]?.endsWith('/stofffall.mjs')) {
  if (ordner === 'foerster') {
    const { berechne } = await import('./foersterfall.mjs');
    await berechne(faeden, rest[0]);
  } else bisher();
}

function bisher() {
  const t0 = performance.now(), koerper = lies('koerper'), grund = new Grund(); grund.dazu(koerper.info.F, koerper.P);
  for (const name of (wahl.teile ?? Object.keys(STOFF).join(',')).split(',')) { if (!existsSync(join(ordner, name + '.json'))) continue; const teil = lies(name), ruhe = Float64Array.from(teil.P), P = falle(name, teil, grund), { fein, ...s } = STOFF[name]; writeFileSync(join(ordner, name + '-aus.f32'), Float32Array.from(P)); let F = teil.info.F, Q = P;
    if (fein) { // Ruheform: der geteilte Zuschnitt. Reihenfolge der Ecken wie in `verfeinere` (kleidbau.mjs).
      const drei = A => Array.from({ length: A.length / 3 }, (_, i) => [A[3 * i], A[3 * i + 1], A[3 * i + 2]]), t = teile(F, drei(P)), r = teile(F, drei(ruhe)).X, h = teile(F, teil.info.halt.map(v => [v, 0, 0])).X.map(p => p[0]), g = fein.laenge * s.imStand;
      let saat = 5; const zufall = () => (saat = (saat * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - .5; F = t.F; Q = falle(name, { info: { F, schnitt: r.map(p => p.map(v => v * g)), halt: h, z: r.length }, P: Float64Array.from(t.X.flat().map(v => v + .001 * zufall())) }, grund, { ...s, ...fein, imStand: 0 }, fein.dauer); writeFileSync(join(ordner, name + '-fein.f32'), Float32Array.from(Q)); }
    grund.dazu(F, Q); }
  console.log(((performance.now() - t0) / 1000).toFixed(1) + ' s');
}
