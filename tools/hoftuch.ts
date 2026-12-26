/**
 * BRACHLAND — Plane und Handtuch am Wirtshaus fallen lassen (D1413)
 *
 *   npx tsx tools/hoftuch.ts
 *
 * Lagegebundene Rechnung (XPBD) wie `stofffall.mjs`, dort aber fest an Kleiderteile und Figur gebunden. Hier liegt das Tuch auf
 * den Scheiten des Holzstapels und auf dem Brett der Bierbank, beide aus `src/world/hofsachen.ts`, dazu Boden, Wand und das Tuch
 * selbst. Die Endlage wird ausgedünnt und als `src/world/hoftuch.json` abgelegt; im Spiel steht sie still.
 */
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { bankbrett, handtuchstreifen, stapelscheite } from '../src/world/hofsachen.js';
import { BIERBANK, HOLZSTAPEL } from '../src/world/wirtshof.js';
import { mulberry, wertrauschen } from '../src/world/wandschaden.js';

/** Abstand zur festen Fläche (negativ innen) und deren Richtung, in `aus`: nx, ny, nz, Abstand. */
type Koerper = (x: number, y: number, z: number, aus: Float64Array) => void;
interface Stoff { nx: number; ny: number; weite: number; masse: number; schraeg: number; bieg: number; reib: number; dick: number; sekunden: number; selbst: number }

/** Zylinder längs z mit runder Stirn: Scheit. */
export function scheitkoerper(liste: readonly { x: number; y: number; r: number; z0: number; z1: number }[]): Koerper {
  return (x, y, z, aus) => {
    let best = Infinity;
    for (const s of liste) {
      const dx = x - s.x, dy = y - s.y, q = Math.hypot(dx, dy) || 1e-9;
      if (q - s.r > best) continue;
      const seite = q - s.r, mitte = (s.z0 + s.z1) / 2, dz = z - mitte, stirn = Math.abs(dz) - (s.z1 - s.z0) / 2;
      if (seite > 0 && stirn > 0) { const d = Math.hypot(seite, stirn); if (d < best) { best = d; aus[0] = dx / q * seite / d; aus[1] = dy / q * seite / d; aus[2] = Math.sign(dz) * stirn / d; } }
      else { const d = Math.max(seite, stirn); if (d < best) { best = d; if (seite > stirn) { aus[0] = dx / q; aus[1] = dy / q; aus[2] = 0; } else { aus[0] = aus[1] = 0; aus[2] = Math.sign(dz); } } }
    }
    aus[3] = best;
  };
}
/** Quader mit gerundeten Kanten. */
export function brettkoerper(m: readonly [number, number, number], halb: readonly [number, number, number], rund: number): Koerper {
  return (x, y, z, aus) => {
    const p = [x - m[0], y - m[1], z - m[2]], d = p.map((v, k) => Math.abs(v) - halb[k] + rund), a = d.map(v => Math.max(0, v)), l = Math.hypot(...a);
    if (l > 1e-9) { for (let k = 0; k < 3; k++) aus[k] = a[k] / l * Math.sign(p[k]); aus[3] = l - rund; return; }
    const k = d.indexOf(Math.max(...d)); aus[0] = aus[1] = aus[2] = 0; aus[k] = Math.sign(p[k]) || 1; aus[3] = d[k] - rund;
  };
}

export function falle(s: Stoff, start: (u: number, v: number) => readonly [number, number, number], koerper: Koerper, boden: number, wand: number): Float64Array {
  const { nx, ny, weite } = s, z = (nx + 1) * (ny + 1), P = new Float64Array(z * 3), A = new Float64Array(z * 3), V = new Float64Array(z * 3), k = (i: number, j: number) => j * (nx + 1) + i;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.set(start((i - nx / 2) * weite, (j - ny / 2) * weite), k(i, j) * 3);
  const w = 1 / (s.masse * weite * weite), dt = 1 / 720, h2 = dt * dt;
  const zug: number[][] = [], schraeg: number[][] = [], bieg: number[][] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    if (i < nx) zug.push([k(i, j), k(i + 1, j), weite]); if (j < ny) zug.push([k(i, j), k(i, j + 1), weite]);
    if (i < nx && j < ny) schraeg.push([k(i, j), k(i + 1, j + 1), weite * Math.SQRT2], [k(i + 1, j), k(i, j + 1), weite * Math.SQRT2]);
    if (i + 2 <= nx) bieg.push([k(i, j), k(i + 2, j), weite * 2]); if (j + 2 <= ny) bieg.push([k(i, j), k(i, j + 2), weite * 2]);
  }
  const wurf = mulberry(9);
  for (const f of [zug, schraeg, bieg]) for (let i = f.length - 1; i > 0; i--) { const j = Math.floor(wurf() * (i + 1)); [f[i], f[j]] = [f[j], f[i]]; }
  const zieh = (f: number[][], nachgabe: number, nurZug = false) => {
    for (const [a, b, l] of f) {
      const i = a * 3, j = b * 3, x = P[i] - P[j], y = P[i + 1] - P[j + 1], q = P[i + 2] - P[j + 2], d = Math.hypot(x, y, q) || 1e-9, c = d - l;
      if (nurZug && c < 0) continue;
      const g = c / (2 * w + nachgabe / h2) * w / d;
      P[i] -= x * g; P[i + 1] -= y * g; P[i + 2] -= q * g; P[j] += x * g; P[j + 1] += y * g; P[j + 2] += q * g;
    }
  };
  const aus = new Float64Array(4), schritte = Math.round(s.sekunden / dt), nahe: number[] = [];
  /** Kontakt: aus dem Körper heraus, dann Reibung nach Coulomb gegen den Weg längs der Fläche. */
  const stoss = (i: number, nX: number, nY: number, nZ: number, tief: number) => {
    P[i] += nX * tief; P[i + 1] += nY * tief; P[i + 2] += nZ * tief;
    const vx = P[i] - A[i], vy = P[i + 1] - A[i + 1], vz = P[i + 2] - A[i + 2], vn = vx * nX + vy * nY + vz * nZ, tx = vx - vn * nX, ty = vy - vn * nY, tz = vz - vn * nZ, t = Math.hypot(tx, ty, tz) || 1e-12, f = Math.min(1, s.reib * tief / t);
    P[i] -= tx * f; P[i + 1] -= ty * f; P[i + 2] -= tz * f;
  };
  for (let t = 0; t < schritte; t++) {
    const ruhe = t > schritte * .7 ? .97 : .998;
    for (let i = 0; i < z * 3; i++) { if (i % 3 === 1) V[i] -= 9.81 * dt; V[i] *= ruhe; A[i] = P[i]; P[i] += V[i] * dt; }
    for (let r = 0; r < 4; r++) { zieh(zug, 1e-7); zieh(schraeg, s.schraeg); zieh(bieg, s.bieg); }
    if (t % 4 === 0) {
      // Das Tuch gegen sich selbst: Punkte, die im Netz weit auseinander, im Raum aber dicht beieinander liegen.
      nahe.length = 0; const gitter = new Map<number, number[]>(), c = s.selbst, zelle = (x: number, y: number, q: number) => ((Math.floor(x / c) + 512) * 1024 + Math.floor(y / c) + 512) * 1024 + Math.floor(q / c) + 512;
      for (let i = 0; i < z; i++) { const g = zelle(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), l = gitter.get(g); if (l) l.push(i); else gitter.set(g, [i]); }
      for (let i = 0; i < z; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) for (const j of gitter.get(zelle(P[i * 3] + a * c, P[i * 3 + 1] + b * c, P[i * 3 + 2] + d * c)) ?? []) {
        if (j <= i) continue; const di = Math.abs(i % (nx + 1) - j % (nx + 1)), dj = Math.abs(Math.floor(i / (nx + 1)) - Math.floor(j / (nx + 1))); if (Math.max(di, dj) * weite > c * 1.5) nahe.push(i, j);
      }
    }
    for (let n = 0; n < nahe.length; n += 2) { const i = nahe[n] * 3, j = nahe[n + 1] * 3, x = P[i] - P[j], y = P[i + 1] - P[j + 1], q = P[i + 2] - P[j + 2], d = Math.hypot(x, y, q) || 1e-9; if (d >= s.selbst) continue; const g = (s.selbst - d) / 2 / d; P[i] += x * g; P[i + 1] += y * g; P[i + 2] += q * g; P[j] -= x * g; P[j + 1] -= y * g; P[j + 2] -= q * g; }
    for (let i = 0; i < z * 3; i += 3) {
      koerper(P[i], P[i + 1], P[i + 2], aus);
      if (aus[3] < s.dick) stoss(i, aus[0], aus[1], aus[2], s.dick - aus[3]);
      if (P[i + 1] < boden + s.dick) stoss(i, 0, 1, 0, boden + s.dick - P[i + 1]);
      if (P[i + 2] < wand + s.dick) stoss(i, 0, 0, 1, wand + s.dick - P[i + 2]);
    }
    for (let i = 0; i < z * 3; i++) V[i] = Math.max(-3, Math.min(3, (P[i] - A[i]) / dt));
  }
  return P;
}

/** Ausdünnen auf höchstens `ziel` Dreiecke; Säume und Falten bleiben, weil der Fehler in Metern begrenzt ist. */
async function duenneAus(P: Float64Array, s: Stoff, ziel: number, fehler: number, muster?: (u: number, v: number) => boolean) {
  await MeshoptSimplifier.ready;
  const { nx, ny } = s, index: number[] = [], ort = new Float32Array(P);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; index.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
  const mass = MeshoptSimplifier.getScale(ort, 3), merkmal = new Float32Array(P.length / 3).map((_, i) => muster?.(i % (nx + 1) / nx, Math.floor(i / (nx + 1)) / ny) ? 1 : 0),
    [neu, rest] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), ort, 3, merkmal, 1, [muster ? .02 / mass : 0], null, ziel * 3, fehler / mass);
  // Normalen aus dem feinen Netz: Das dünne Netz behält so den Schatten jeder Falte.
  const N = new Float64Array(P.length);
  for (let q = 0; q < index.length; q += 3) {
    const [a, b, c] = [index[q] * 3, index[q + 1] * 3, index[q + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const e of [a, b, c]) for (let k = 0; k < 3; k++) N[e + k] += n[k];
  }
  const platz = new Map<number, number>(), o: number[] = [], n: number[] = [], uv: number[] = [], ind: number[] = [];
  for (const i of neu) {
    let p = platz.get(i);
    if (p === undefined) { p = platz.size; platz.set(i, p); const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) { o.push(Math.round(P[i * 3 + k] * 1e4) / 1e4); n.push(Math.round(N[i * 3 + k] / l * 1e3) / 1e3); } uv.push(Math.round(i % (nx + 1) / nx * 1e3) / 1e3, Math.round(Math.floor(i / (nx + 1)) / ny * 1e3) / 1e3); }
    ind.push(p);
  }
  return { netz: { ort: o, normale: n, uv, index: ind }, vorher: index.length / 3, nachher: neu.length / 3, fehler: rest * mass };
}

const PLANE: Stoff = { nx: 92, ny: 30, weite: .032, masse: .45, schraeg: 3e-4, bieg: 1.2e-3, reib: .55, dick: .007, sekunden: 4, selbst: .02 };
const TUCH: Stoff = { nx: 34, ny: 68, weite: .0105, masse: .30, schraeg: 6e-4, bieg: 4e-3, reib: .45, dick: .003, sekunden: 3, selbst: .008 };

if (process.argv[1]?.endsWith('hoftuch.ts')) {
  const scheite = stapelscheite();
  // Schief und mit leichter Knitterung aufgelegt, wie von Hand übergeworfen: sonst fallen die Seiten spiegelgleich.
  const plane = falle(PLANE, (u, v) => { const w = .07, x = u * Math.cos(w) - v * Math.sin(w), z = u * Math.sin(w) + v * Math.cos(w); return [x + .06, HOLZSTAPEL.hoch + .16 + .05 * wertrauschen(u * 4 + 20, v * 4 + 20, 3), z + HOLZSTAPEL.tief / 2 + .20]; }, scheitkoerper(scheite), 0, -HOLZSTAPEL.b0);
  const brett = bankbrett(), tuch = falle(TUCH, (u, v) => { const w = .10, x = u * Math.cos(w) - v * Math.sin(w), z = u * Math.sin(w) + v * Math.cos(w); return [x + .42, BIERBANK.hoch + .05 + .010 * Math.sin(u * 38 + v * 5) + .008 * wertrauschen(u * 20 + 9, v * 20 + 9, 4), z + .045]; }, brettkoerper(brett.mitte, brett.halb, .006), 0, -BIERBANK.b);
  const a = await duenneAus(plane, PLANE, 1500, .006), b = await duenneAus(tuch, TUCH, 900, .0025, handtuchstreifen);
  for (const [name, e] of [['Plane', a], ['Handtuch', b]] as const) console.log(name, e.vorher, '→', e.nachher, 'Dreiecke, Abweichung höchstens', (e.fehler * 1000).toFixed(1), 'mm');
  writeFileSync('src/world/hoftuch.json', JSON.stringify({ plane: a.netz, handtuch: b.netz }));
}
