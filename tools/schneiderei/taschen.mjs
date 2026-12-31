/** D1739 · Taschenleisten der Weste des Wirts nach g150-wirt-ganz-01: Brusttasche und zwei Hüfttaschen, abgesteppt.
 * Ecken als Bildpunkte der Vorlage (oben innen, oben außen, unten außen, unten innen), je 1,73 mm. Eine Leiste ist
 * doppelt gelegtes Tuch, 2 mm über der Weste. Bindung und Kreuzform kommen gemischt aus dem Stoff darunter. */
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const LEISTEN = [
  ['weste-p', [[515, 383.5], [548.5, 371.5], [548.5, 391.3], [515, 397]]],
  ['weste-p', [[527.8, 501], [552, 488], [552, 504.3], [527.8, 516.2]]],
  ['weste-m', [[336.2, 499.7], [313.5, 488.4], [313.5, 504.2], [336.2, 515.7]]],
];
const HOCH = .002, v = () => new T.Vector3();

/** `ort(teil, x, y)`: Bildpunkt → Lage (x, y) im Stand. `hell(x, y)`: weiche Abnutzung der Vorlage gegen ihr Mittel. */
export function taschen({ P, G, kreuz, bahnen, ort, hell }) {
  const punkte = [], I = [];
  for (const [teil, ecken] of LEISTEN) {
    const seite = teil.slice(-1), feld = bahnen['weste-vorderteil-' + seite], baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex([...feld])), F = baum.geometry.index.array;
    const bild = (u, w) => [0, 1].map(k => (1 - w) * ((1 - u) * ecken[0][k] + u * ecken[1][k]) + w * ((1 - u) * ecken[3][k] + u * ecken[2][k]));
    const auf = (u, w) => { const b = bild(u, w), [x, y] = ort(teil, ...b); return { b, t: baum.raycastFirst(new T.Ray(v().set(x, y, -.6), v().set(0, 0, 1)), T.DoubleSide) ?? baum.closestPointToPoint(v().set(x, y, -.1)) }; };
    // Länge auf dem Stoff, nicht im Bild: An der Hüfte läuft die Leiste um den Körper.
    const messe = f => { const q = Array.from({ length: 25 }, (_, k) => f(k / 24).t.point), l = [0]; for (let k = 1; k < 25; k++) l.push(l.at(-1) + q[k].distanceTo(q[k - 1])); return l; };
    const lx = messe(u => auf(u, .5)), ly = messe(w => auf(.5, w)), lang = lx.at(-1), hoch = ly.at(-1);
    const anteil = (l, d) => { let k = 1; while (k < 24 && l[k] < d) k++; return (k - 1 + T.MathUtils.clamp((d - l[k - 1]) / (l[k] - l[k - 1]), 0, 1)) / 24; };
    // Reihen an Bruch, Wulst und Steppnaht, damit der Abstand zum Rand dazwischen linear läuft.
    const teilung = l => { const n = Math.max(1, Math.round((l - .016) / .007)); return [0, 0, .003, .008, ...Array.from({ length: n - 1 }, (_, k) => .008 + (l - .016) * (k + 1) / n), l - .008, l - .003, l, l]; };
    const xs = teilung(lang), ys = teilung(hoch), nx = xs.length, ny = ys.length, start = punkte.length;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const fuss = i === 0 || j === 0 || i === nx - 1 || j === ny - 1, { b, t } = auf(anteil(lx, xs[i]), anteil(ly, ys[j]));
      const e = [0, 1, 2].map(k => F[3 * t.faceIndex + k]), d = new T.Triangle(...e.map(k => P[k])), n = d.getNormal(v()); if (n.z > 0) n.negate();
      const w = d.getBarycoord(t.point, v()).toArray(), last = new Map(), delta = [0, 0, 0];
      e.forEach((k, m) => { for (const [knochen, g] of G[k]) last.set(knochen, (last.get(knochen) ?? 0) + g * w[m]); const q = kreuz(k); for (let c = 0; c < 3; c++) delta[c] += q[c] * Math.abs(q[3]) * w[m]; });
      const g = [...last].filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), summe = g.reduce((s, [, x]) => s + x, 0);
      const rand = Math.min(xs[i], lang - xs[i], ys[j], hoch - ys[j]);
      punkte.push({ von: e[w.indexOf(Math.max(...w))], p: t.point.clone().addScaledVector(n, fuss ? -.0004 : HOCH), n, g: g.map(([k, x]) => [k, x / summe]), delta, faden: [ys[j] < hoch / 2 === true && rand === Math.min(ys[j], hoch - ys[j]) ? xs[i] : rand === Math.min(xs[i], lang - xs[i]) ? ys[j] : xs[i], 1 - rand], hell: hell(...b) });
      if (i && j) { const a = start + j * nx + i, q = [a - nx - 1, a - nx, a, a - 1]; I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    }
    // Normale aus der glatten Leiste, Umlauf nach vorn.
    const ab = I.length - 6 * (nx - 1) * (ny - 1);
    for (let k = ab; k < I.length; k += 3) { const [a, b, c] = [0, 1, 2].map(m => punkte[I[k + m]].p), n = new T.Triangle(a, b, c).getNormal(v()); if (n.z > 0) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; }
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const at = (x, y) => punkte[start + Math.min(ny - 2, Math.max(1, y)) * nx + Math.min(nx - 2, Math.max(1, x))].p, n = v().crossVectors(at(i + 1, j).clone().sub(at(i - 1, j)), at(i, j + 1).clone().sub(at(i, j - 1))).normalize(); if (n.z > 0) n.negate(); punkte[start + j * nx + i].n = n; }
  }
  return { punkte, I };
}
